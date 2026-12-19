#!/usr/bin/env node
/**
 * QA-A2 批次 8 来院链路（A2-L-01～14）
 * 用法：
 *   node v3-handoff/qa-a2/qa-a2-l.mjs \
 *     --dev /trae/shared/.../a2-b8-dev/index.html \
 *     --out qa-shots/v3a/a2-g2
 *
 * 依赖 dev 钩子（?debug=1#yard）：debugArriveBeast / debugBeastTick / debugInteractBeast
 * 以及 __pkemmo.{state,beastState,beastCard,beastTick,arriveBeast,interactBeast,forceVisitor}。
 * 所有结论以实际执行读到的存档/内存态为准；未交付能力（合影）按 UNIMPL 记账，不代开发。
 */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const DEV = resolve(arg('dev', ''));
const OUT = resolve(arg('out', 'qa-shots/v3a/a2-g2'));
const CHROME = arg('chrome', '/opt/google/chrome/chrome');
if (!DEV || !existsSync(DEV)) {
  console.error('缺少 --dev <a2-b8-dev/index.html>');
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const record = (id, title, status, reason, detail = {}) => {
  results.push({ id, title, status, reason, detail });
  console.log(`[${status}] ${id} ${title} · ${reason}`);
  return status;
};
const pass = (id, t, r, d) => record(id, t, 'PASS', r, d);
const fail = (id, t, r, d) => record(id, t, 'FAIL', r, d);
const unimpl = (id, t, r, d) => record(id, t, 'UNIMPL', r, d);

/* ---------------- 包体静态数据 ---------------- */
const HTML = readFileSync(DEV, 'utf8');
const TAG_ID = { 花香: 'flower', 温暖: 'warm', 安静: 'quiet', 向阳: 'sun', 阴凉: 'shade', 湿润: 'damp' };
const CAT = (() => {
  const rows = [];
  const re = /\{id:"(FU-\d\d)",name:"([^"]*)",category:"[a-z]+",tags:\[([^\]]*)\],costs:\[([^\]]*)\]/g;
  let m;
  while ((m = re.exec(HTML))) {
    const tail = HTML.slice(m.index, m.index + 600);
    rows.push({
      id: m[1],
      name: m[2],
      tags: [...m[3].matchAll(/"([^"]+)"/g)].map((x) => TAG_ID[x[1]] ?? x[1]),
      footprint: Number((tail.match(/footprint:(\d)/) ?? [])[1] ?? 1),
    });
  }
  return rows;
})();
const oneByOne = (tag) => CAT.filter((r) => r.footprint === 1 && r.tags.includes(tag)).map((r) => r.id);
const FLOWER1 = oneByOne('flower');
const DAMP1 = oneByOne('damp');

// 重复来访台词[]（按 visits 轮换）与归因句{}：按内容定位，避免压缩改名导致空表
const LINES = (() => {
  const i = HTML.indexOf('它在你脚边转了一圈');
  if (i < 0) return [];
  const s = HTML.lastIndexOf('[', i);
  const e = HTML.indexOf(']', i);
  return [...HTML.slice(s, e + 1).matchAll(/"([^"]*)"/g)].map((x) => x[1]);
})();
const REASON = (() => {
  const m = HTML.match(/\{flower:"([^"]*。)",warm:"([^"]*。)",quiet:"([^"]*。)",sun:"([^"]*。)",shade:"([^"]*。)",damp:"([^"]*。)"\}/);
  return m ? { flower: m[1], warm: m[2], quiet: m[3], sun: m[4], shade: m[5], damp: m[6] } : {};
})();
if (!LINES.length || !REASON.flower) console.warn('[WARN] 台词/归因句解析为空，L-11／L-13 将按实测输出判读');

/* ---------------- 时间与存档夹具 ---------------- */
const DAY_MS = 86400000;
// 逻辑日 key：本地 06:00 为界（包内 B(t) = UTC 字段(now+2h)）
const dayKeyOf = (ms) => new Date(ms + 2 * 3600e3).toISOString().slice(0, 10);
const cst = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h - 8, mi, 0);

let TEMPLATE = null;
try {
  const mod = await import(pathToFileURL(resolve('src/core/save.ts')).href);
  TEMPLATE = mod.newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: Date.UTC(2026, 11, 19, 4),
  });
} catch (err) {
  console.error(`无法生成夹具存档：${err.message}`);
  process.exit(2);
}
const fresh = () => JSON.parse(JSON.stringify(TEMPLATE));
const freshAt = (clock, patch = {}) => {
  const s = fresh();
  s.createdAt = clock - 10 * DAY_MS;
  s.dayKey = dayKeyOf(clock);
  s.lastSeenAt = clock;
  s.beast = {
    lastJudgeDayKey: dayKeyOf(clock), lastPick: null, missStreak: 0,
    lastBeastId: null, visits: {}, lastVisitDay: {}, current: null,
  };
  s.visitors.judgeDay = dayKeyOf(clock);
  s.visitors.current = null;
  if (patch.beast) s.beast = { ...s.beast, ...patch.beast };
  if (patch.visitors) s.visitors = { ...s.visitors, ...patch.visitors };
  if (patch.creature) s.creature = { ...s.creature, ...patch.creature };
  if (patch.inventory) s.inventory = { ...s.inventory, ...patch.inventory };
  return s;
};

/* ---------------- 静态服务 ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  const file = join(DEV, '..', url === '/' ? 'index.html' : url);
  if (!existsSync(file) || statSync(file).isDirectory()) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
const port = 5400 + Math.floor(Math.random() * 300);
await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${port}/index.html?debug=1#yard`;

/* ---------------- CDP ---------------- */
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) p.reject(new Error(m.error.message));
        else p.resolve(m.result);
      }
    });
  }
  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((ok, bad) => {
      this.pending.set(id, { resolve: ok, reject: bad });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

let SESSION_SEQ = 0;
async function openSession({ tz = 'Asia/Shanghai', clock = 0, profile = '' } = {}) {
  const seq = SESSION_SEQ++;
  const cport = 9500 + seq;
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    `--remote-debugging-port=${cport}`, `--user-data-dir=${profile || `/tmp/qa-a2-l-${cport}`}`, 'about:blank'],
  { stdio: 'ignore', env: { ...process.env, TZ: tz } });
  let wsUrl = '';
  for (let i = 0; i < 100 && !wsUrl; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${cport}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch { /* 等 Chrome */ }
    if (!wsUrl) await sleep(120);
  }
  if (!wsUrl) throw new Error('Chrome 未就绪');
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, bad) => { ws.addEventListener('open', ok); ws.addEventListener('error', bad); });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  let clockId = '';
  if (clock) {
    clockId = (await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now = () => ${clock};` })).identifier;
  }
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(2200);

  const ev = async (expression) => {
    const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return undefined;
    return r.result?.value;
  };
  const jget = async (expr, fb = null) => {
    const raw = await ev(`(() => { try { return JSON.stringify(${expr}); } catch (e) { return JSON.stringify({ __err: String(e) }); } })()`);
    try { return JSON.parse(raw); } catch { return fb; }
  };
  const sess = {
    ev,
    cdp,
    clock,
    get scriptId() { return sess._injectId ?? ''; },
    async close() {
      try { child.kill(); } catch { /* ignore */ }
      for (let i = 0; i < 40; i += 1) {
        try { await fetch(`http://127.0.0.1:${cport}/json/version`); } catch { return; }
        await sleep(100);
      }
    },
    async inject(save) {
      if (sess._injectId) {
        await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sess._injectId });
        sess._injectId = '';
      }
      const src = `try { localStorage.setItem('qishou.save.v3', ${JSON.stringify(JSON.stringify(save))}); } catch (e) {}`;
      const out = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: src });
      sess._injectId = out.identifier;
      await cdp.send('Page.reload');
      await sleep(1600);
      await sess.dismiss();
    },
    async dropInject() {
      if (!sess._injectId) return;
      await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sess._injectId });
      sess._injectId = '';
    },
    async reloadPersist() {
      await sess.dropInject();
      await cdp.send('Page.reload');
      await sleep(1600);
      await sess.dismiss();
    },
    async setClock(ms, { reload = false } = {}) {
      if (clockId) {
        await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: clockId });
        clockId = '';
      }
      clockId = (await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now = () => ${ms};` })).identifier;
      sess.clock = ms;
      if (reload) {
        await cdp.send('Page.reload');
        await sleep(1600);
        await sess.dismiss();
      } else {
        await ev(`Date.now = () => ${ms};`);
        await sleep(600);
      }
    },
    async dismiss() {
      await ev(`(() => {
        const words = ['收下', '跳过', '知道了', '关闭', '继续', '开始'];
        for (const b of document.querySelectorAll('button')) {
          const t = (b.textContent || '').trim();
          if (words.includes(t)) { try { b.click(); } catch (e) {} }
        }
        return true;
      })()`);
      await sleep(120);
    },
    state: () => jget('window.__pkemmo.state()'),
    save: () => jget(`JSON.parse(localStorage.getItem('qishou.save.v3') || 'null')`),
    beastState: () => jget('window.__pkemmo.beastState()'),
    card: () => jget('window.__pkemmo.beastCard()'),
    arrive: (id) => ev(`window.debugArriveBeast(${id === null ? 'null' : JSON.stringify(id)})`),
    tick: (allow = true) => ev(`window.debugBeastTick(${allow})`),
    interact: () => jget('window.debugInteractBeast()'),
    forceVisitor: (id) => ev(`window.__pkemmo.forceVisitor(${JSON.stringify(id)})`),
    place: (id, cx, cy) => ev(`window.debugPlace(${JSON.stringify(id)}, ${cx}, ${cy}, 0)`),
    rect: (sel) => jget(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        right: Math.round(r.right), bottom: Math.round(r.bottom), display: cs.display, text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 80) };
    })()`),
    async viewport(w, h) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await sleep(500);
    },
    async shot(name, size) {
      if (size) await sess.viewport(size[0], size[1]);
      await sleep(450);
      await sess.dismiss();
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, name), Buffer.from(data, 'base64'));
      return name;
    },
  };
  return sess;
}

const T0 = cst(2026, 12, 19, 10, 0);

/* ================= L-01 停留：无 30 分钟倒计时，跨 06:00 才换天 ================= */
{
  const s = await openSession({ clock: T0 });
  await s.inject(freshAt(T0));
  await s.arrive('CH-01');
  const a = await s.beastState();
  await s.setClock(T0 + 5 * 60e3);
  const b = await s.beastState();
  const noCountdown = !/倒计时|30\s*分钟/.test(HTML)
    && (await s.ev(`!document.querySelector('[class*=countdown],[class*=timer]')`)) === true;
  await s.setClock(cst(2026, 12, 20, 6, 1));
  await sleep(500);
  const c = await s.beastState();
  const stay = a?.current?.id === 'CH-01' && b?.current?.id === 'CH-01';
  const rolled = c?.lastJudgeDayKey === '2026-12-20' && c?.current?.id !== 'CH-01';
  stay && rolled && noCountdown
    ? pass('A2-L-01', '停留到次日 06:00 或首次互动，无 30 分钟倒计时',
        `到院 ${a?.current?.id}；+5 分钟仍在院（${b?.current?.id}）；06:01 换天=${c?.lastJudgeDayKey}，旧客已离院，无倒计时文案`,
        { atArrive: a?.current, after5min: b?.current, after0601: { day: c?.lastJudgeDayKey, current: c?.current } })
    : fail('A2-L-01', '停留到次日 06:00 或首次互动，无 30 分钟倒计时',
        `5 分钟仍在=${stay}；06:01 换天=${rolled}；无倒计时=${noCountdown}`);
  await s.close();
}

/* ================= L-02 绒币 Δ0 ================= */
{
  const s = await openSession({ clock: T0 });
  const sv = freshAt(T0);
  await s.inject(sv);
  const st0 = await s.state();
  await s.arrive('CH-01');
  const st1 = await s.state();
  const r = await s.interact();
  const st2 = await s.state();
  await s.setClock(cst(2026, 12, 20, 6, 1));
  await sleep(500);
  const st3 = await s.state();
  const coins = [st0, st1, st2, st3].map((x) => x?.wallet?.coins);
  const same = coins.every((x) => typeof x === 'number' && x === coins[0]);
  same
    ? pass('A2-L-02', '来院前后绒币变化 ==0', `coins 全程 ${coins.join(' → ')}；互动结果 ${r?.ok ? 'ok' : JSON.stringify(r)}`)
    : fail('A2-L-02', '来院前后绒币变化 ==0', `coins 序列 ${coins.join(' → ')}`);
  await s.close();
}

/* ================= L-03 材料 1–2、种类按最高命中标签 ================= */
{
  const s = await openSession({ clock: T0 });
  await s.inject(freshAt(T0));
  let placed = 0;
  for (let i = 0; i < 3 && i < FLOWER1.length; i += 1) if (await s.place(FLOWER1[i], i, 0)) placed += 1;
  for (let i = 0; i < 2 && i < DAMP1.length; i += 1) if (await s.place(DAMP1[i], 3 + i, 0)) placed += 1;
  const tags = (await s.state())?.homestead?.tags ?? {};
  const before = (await s.state())?.inventory ?? {};
  await s.arrive('CH-04'); // favTags: damp + flower
  const r = await s.interact();
  const after = (await s.state())?.inventory ?? {};
  const item = r?.material?.itemId;
  const n = r?.material?.count;
  const gained = (after[item] ?? 0) - (before[item] ?? 0);
  const ok = placed >= 5 && tags.flower >= 3 && n >= 1 && n <= 2 && item === 'fiber' && gained === n;
  ok
    ? pass('A2-L-03', '材料 ∈{1,2}、种类按最高命中标签',
        `摆放 ${placed} 件 → tags=${JSON.stringify(tags)}；CH-04 命中 flower(${tags.flower})>damp(${tags.damp}) → ${item}×${n}，入账 ${gained}`,
        { tags, before, after, material: r?.material })
    : fail('A2-L-03', '材料 ∈{1,2}、种类按最高命中标签',
        `摆放 ${placed}；tags=${JSON.stringify(tags)}；material=${JSON.stringify(r?.material)}；入账 ${gained}`);
  await s.close();
}

/* ================= L-04 羁绊 ================= */
{
  const s = await openSession({ clock: T0 });
  await s.inject(freshAt(T0));
  const bond0 = (await s.state())?.creature?.bond;
  await s.arrive('CH-01');
  const bond1 = (await s.state())?.creature?.bond;
  const r1 = await s.interact();
  const bond2 = (await s.state())?.creature?.bond;
  const r2 = await s.interact();
  const bond3 = (await s.state())?.creature?.bond;
  const arrive0 = bond1 === bond0;
  const first1 = r1?.bond === 1 && bond2 === bond0 + 1;
  // 首次互动后访客离院，第二次点击无对象（null）；注入 interacted 态可走 exhausted 分支。
  // 共同判定：不重复加羁绊（Δ=0）
  const second0 = (r2 === null || r2?.exhausted === true) && bond3 === bond2;
  // 上限：bond=100 时首次互动不突破
  await s.inject(freshAt(T0, { creature: { bond: 100 } }));
  await s.arrive('CH-01');
  const r3 = await s.interact();
  const bond100 = (await s.state())?.creature?.bond;
  const capped = r3?.bond === 0 && bond100 === 100;
  arrive0 && first1 && second0 && capped
    ? pass('A2-L-04', '羁绊：到院 0、首次 +1、第二次 0、不破上限',
        `到院 ${bond0}→${bond1}；首次 +${r1?.bond}（${bond2}）；二次 ${r2 === null ? 'null（已离院）' : `exhausted=${r2?.exhausted}`}，羁绊仍 ${bond3}；100 上限 +${r3?.bond}`,
        { bond0, bond1, bond2, bond3, r1, r2, capped })
    : fail('A2-L-04', '羁绊：到院 0、首次 +1、第二次 0、不破上限',
        `到院 Δ=${bond1 - bond0}；首次 Δ=${r1?.bond}；二次 ${JSON.stringify(r2)}；上限测试 ${JSON.stringify(r3)} / bond=${bond100}`);
  await s.close();
}

/* ================= L-05 首次互动后离开；合影不结束停留 ================= */
{
  const s = await openSession({ clock: T0 });
  await s.inject(freshAt(T0));
  await s.arrive('CH-04');
  const r1 = await s.interact();
  const left = !(await s.beastState())?.current;
  const r2 = await s.interact();
  const photoUi = await s.ev(`(() => {
    const t = (document.body.textContent || '');
    const btn = [...document.querySelectorAll('button')].some((b) => /合影|拍照/.test(b.textContent || ''));
    return { btn, text: /合影|相册/.test(t) };
  })()`);
  const photoShipped = !!photoUi?.btn;
  const interactOk = r1?.ok === true && left && r2 === null;
  interactOk && photoShipped
    ? pass('A2-L-05', '首次互动结算后离开；合影不结束停留', `互动 ${r1?.line}；再点=null；合影按钮存在`)
    : interactOk
      ? unimpl('A2-L-05', '首次互动结算后离开；合影不结束停留',
          `互动后离开已 PASS（${r1?.line}，二次 null）；合影入口未交付（包内「合影/相册」0 处），按 A2-G3/B-12 补测`,
          { r1, r2, photoUi })
      : fail('A2-L-05', '首次互动结算后离开；合影不结束停留', `互动=${JSON.stringify(r1)}，离开=${left}，二次=${JSON.stringify(r2)}`);
  await s.close();
}

/* ================= L-06 跨 06:00 恰判 1 次 ================= */
{
  const s = await openSession({ clock: cst(2026, 12, 19, 23, 59) });
  const sv = freshAt(cst(2026, 12, 19, 23, 59), {
    beast: {
      lastJudgeDayKey: '2026-12-19', missStreak: 3, lastBeastId: 'CH-14',
      visits: { 'CH-14': 1 }, lastVisitDay: { 'CH-14': '2026-12-19' },
      current: { id: 'CH-14', arrivedAt: cst(2026, 12, 19, 22, 0), interacted: false },
    },
  });
  await s.inject(sv);
  const before = await s.beastState();
  const sum = (b) => Object.values(b?.visits ?? {}).reduce((a, x) => a + x, 0);
  await s.setClock(cst(2026, 12, 20, 6, 1));
  await sleep(600);
  const a1 = await s.beastState();
  await s.reloadPersist();
  const a2 = await s.beastState();
  await s.reloadPersist();
  const a3 = await s.beastState();
  const judgedOnce = a1?.lastJudgeDayKey === '2026-12-20';
  const visitsOnce = sum(a1) === sum(before) + 1;
  const stable = sum(a2) === sum(a1) && sum(a3) === sum(a1)
    && a2?.lastJudgeDayKey === '2026-12-20' && a3?.lastJudgeDayKey === '2026-12-20';
  judgedOnce && visitsOnce && stable
    ? pass('A2-L-06', '跨 06:00 恰判 1 次，不重复加 visits',
        `23:59 current=${before?.current?.id}；06:01 判 1 次=${a1?.lastJudgeDayKey}，visits ${sum(before)}→${sum(a1)}；重进 2 次仍 ${sum(a3)}`,
        { before: { day: before?.lastJudgeDayKey, visits: before?.visits }, a1: { day: a1?.lastJudgeDayKey, visits: a1?.visits, current: a1?.current }, a2: a2?.visits, a3: a3?.visits })
    : fail('A2-L-06', '跨 06:00 恰判 1 次，不重复加 visits',
        `判 1 次=${judgedOnce}；visits +1=${visitsOnce}（${sum(before)}→${sum(a1)}→${sum(a2)}→${sum(a3)}）；重进稳定=${stable}`);
  await s.close();
}

/* ================= L-07 离线 3 天只判 1 次 ================= */
{
  const clock = cst(2026, 12, 19, 12, 0);
  const old = clock - 3 * DAY_MS;
  const s = await openSession({ clock });
  const sv = freshAt(clock, {
    beast: { lastJudgeDayKey: '2026-12-16', missStreak: 0, visits: {}, lastVisitDay: {}, current: null },
  });
  sv.dayKey = '2026-12-16';
  sv.lastSeenAt = old;
  sv.visitors.judgeDay = '2026-12-16';
  await s.inject(sv);
  const sum = (b) => Object.values(b?.visits ?? {}).reduce((a, x) => a + x, 0);
  const a1 = await s.beastState();
  await s.reloadPersist();
  const a2 = await s.beastState();
  const judgedOnce = a1?.lastJudgeDayKey === '2026-12-19';
  const notBackfill = sum(a1) <= 1 && (a1?.missStreak ?? 0) <= 1;
  const stable = sum(a2) === sum(a1) && a2?.lastJudgeDayKey === '2026-12-19';
  judgedOnce && notBackfill && stable
    ? pass('A2-L-07', '离线 3 天只判当日 1 次，missStreak 最多 +1',
        `lastJudgeDayKey 2026-12-16→${a1?.lastJudgeDayKey}；visits=${sum(a1)}，missStreak=${a1?.missStreak}；重进不变`,
        { a1: { day: a1?.lastJudgeDayKey, visits: a1?.visits, missStreak: a1?.missStreak }, a2: a2?.visits })
    : fail('A2-L-07', '离线 3 天只判当日 1 次，missStreak 最多 +1',
        `判 1 次=${judgedOnce}；visits=${sum(a1)}；missStreak=${a1?.missStreak}；重进稳定=${stable}`);
  await s.close();
}

/* ================= L-08 回拨锁定期间不判、解除后不重判 ================= */
{
  const clock = cst(2026, 12, 19, 12, 0);
  const s = await openSession({ clock });
  await s.inject(freshAt(clock, {
    beast: { lastJudgeDayKey: '2026-12-19', missStreak: 2, visits: {}, lastVisitDay: {}, current: null },
  }));
  const base = await s.beastState();
  const baseSeen = (await s.state())?.lastSeenAt;
  const same = (x) => JSON.stringify(x ?? {}) === JSON.stringify(base?.visits ?? {});

  // ① 冷启动回拨 1 天（改系统时间后重进）
  await s.setClock(clock - DAY_MS, { reload: true });
  const bootBanner = await s.ev(`document.querySelector('.clock-banner')?.className`);
  const boot = await s.beastState();
  const bootSeen = (await s.state())?.lastSeenAt;

  // ② 恢复正常时间再进（同一 dayKey）→ 不重判
  await s.setClock(clock, { reload: true });
  const backBanner = await s.ev(`document.querySelector('.clock-banner')?.className`);
  const back = await s.beastState();

  // ③ 运行中回拨（改表后不重进，真机常见路径）
  await s.ev(`Date.now = () => ${clock - DAY_MS};`);
  await sleep(1500);
  const rtBanner = await s.ev(`document.querySelector('.clock-banner')?.className`);
  const rt = await s.beastState();
  const rtSeen = (await s.state())?.lastSeenAt;
  await s.ev(`Date.now = () => ${clock};`);
  await sleep(300);
  await s.close();

  const bootLocked = /is-visible/.test(bootBanner ?? '') && boot?.lastJudgeDayKey === base?.lastJudgeDayKey
    && boot?.missStreak === base?.missStreak && bootSeen === baseSeen && same(boot?.visits);
  const backOk = !/is-visible/.test(backBanner ?? '') && back?.lastJudgeDayKey === base?.lastJudgeDayKey
    && back?.missStreak === base?.missStreak && same(back?.visits);
  const rtLocked = /is-visible/.test(rtBanner ?? '') && rt?.lastJudgeDayKey === base?.lastJudgeDayKey
    && rt?.missStreak === base?.missStreak && rtSeen >= baseSeen;
  bootLocked && backOk && rtLocked
    ? pass('A2-L-08', '回拨锁定期间不判，解除后同一天不重判',
        `冷启动回拨：横幅 is-visible、judgeDay 仍 ${boot?.lastJudgeDayKey}、missStreak 仍 ${boot?.missStreak}；恢复后横幅收起且不重判；运行中回拨同样进锁`,
        { base: { day: base?.lastJudgeDayKey, miss: base?.missStreak, lastSeenAt: baseSeen }, boot: { day: boot?.lastJudgeDayKey, miss: boot?.missStreak, banner: bootBanner, lastSeenAt: bootSeen }, back: { day: back?.lastJudgeDayKey, miss: back?.missStreak, banner: backBanner }, runtime: { day: rt?.lastJudgeDayKey, miss: rt?.missStreak, banner: rtBanner, lastSeenAt: rtSeen } })
    : fail('A2-L-08', '回拨锁定期间不判，解除后同一天不重判',
        `冷启动回拨=${bootLocked ? 'PASS' : `FAIL（横幅=${bootBanner} day=${boot?.lastJudgeDayKey} miss=${boot?.missStreak}）`}；恢复=${backOk ? 'PASS' : `FAIL（day=${back?.lastJudgeDayKey} miss=${back?.missStreak} 横幅=${backBanner}）`}；运行中回拨=${rtLocked ? 'PASS' : `FAIL（横幅=${rtBanner} day=${rt?.lastJudgeDayKey} miss=${rt?.missStreak}）`}`,
        { base: { day: base?.lastJudgeDayKey, miss: base?.missStreak, lastSeenAt: baseSeen }, boot: { day: boot?.lastJudgeDayKey, miss: boot?.missStreak, banner: bootBanner, lastSeenAt: bootSeen }, back: { day: back?.lastJudgeDayKey, miss: back?.missStreak, banner: backBanner }, runtime: { day: rt?.lastJudgeDayKey, miss: rt?.missStreak, banner: rtBanner, lastSeenAt: rtSeen } });
}

/* ================= L-09 人客与兽客同日互不遮挡（三档） ================= */
{
  const s = await openSession({ clock: T0 });
  await s.inject(freshAt(T0));
  await s.forceVisitor('VS-01');
  await s.arrive('CH-14');
  await sleep(800);
  const sizes = [[360, 800], [390, 844], [430, 932]];
  const rows = [];
  for (const [w, h] of sizes) {
    await s.viewport(w, h);
    const v = await s.rect('.yard-visitor');
    const b = await s.rect('.yard-beast');
    const vn = await s.rect('.yard-visitor-name');
    const bc = await s.rect('.yard-beast-card');
    const overlap = !v || !b ? true
      : !(v.right <= b.x || b.right <= v.x || v.bottom <= b.y || b.bottom <= v.y);
    const cardOverlap = !vn || !bc ? true
      : !(vn.right <= bc.x || bc.right <= vn.x || vn.bottom <= bc.y || bc.bottom <= vn.y);
    const inView = !!v && !!b && v.right <= w && b.right <= w && v.x >= 0 && b.x >= 0;
    rows.push({ w, h, v, b, overlap, cardOverlap, inView });
    await s.shot(`a2-g2-both-${w}.png`);
  }
  const ok = rows.every((r) => r.v?.display === 'flex' && r.b?.display === 'flex' && !r.overlap && !r.cardOverlap && r.inView);
  ok
    ? pass('A2-L-09', '人客与兽客同日互不遮挡（三档）',
        rows.map((r) => `${r.w}: 人 ${r.v.x}-${r.v.right} / 兽 ${r.b.x}-${r.b.right}`).join('；'),
        rows.map((r) => ({ w: r.w, human: [r.v?.x, r.v?.right], beast: [r.b?.x, r.b?.right], overlap: r.overlap, cardOverlap: r.cardOverlap })))
    : fail('A2-L-09', '人客与兽客同日互不遮挡（三档）',
        rows.map((r) => `${r.w}: 人=${r.v?.display}/${r.v?.x}-${r.v?.right} 兽=${r.b?.display}/${r.b?.x}-${r.b?.right} 重叠=${r.overlap}/${r.cardOverlap}`).join('；'));
  await s.close();
}

/* ================= L-10 兽客无门口包裹、材料直接入账 ================= */
{
  const s = await openSession({ clock: T0 });
  const sv = freshAt(T0);
  sv.visitors.doorQueue = [{ from: 'VS-01', itemId: 'fiber', dayKey: '2026-12-18' }];
  sv.visitors.pendingGift = [];
  await s.inject(sv);
  const before = await s.state();
  await s.arrive('CH-14');
  const mid = await s.state();
  const r = await s.interact();
  const after = await s.state();
  const q = (x) => JSON.stringify(x?.visitors?.doorQueue ?? []);
  const same = q(before) === q(mid) && q(mid) === q(after)
    && JSON.stringify(before?.visitors?.pendingGift ?? []) === JSON.stringify(after?.visitors?.pendingGift ?? []);
  const invGain = (after?.inventory?.[r?.material?.itemId] ?? 0) - (mid?.inventory?.[r?.material?.itemId] ?? 0);
  same && r?.material && invGain === r.material.count
    ? pass('A2-L-10', '兽客不留门口包裹、材料互动时直接入账',
        `doorQueue ${q(after)} 不变；材料 ${r.material.itemId}×${r.material.count} 直接入账`,
        { before: before?.visitors?.doorQueue, after: after?.visitors?.doorQueue, material: r?.material })
    : fail('A2-L-10', '兽客不留门口包裹、材料互动时直接入账',
        `doorQueue before=${q(before)} mid=${q(mid)} after=${q(after)}；入账 ${invGain}/${r?.material?.count}`);
  await s.close();
}

/* ================= L-11 重复来访台词＋照发材料 ================= */
{
  const s = await openSession({ clock: T0 });
  const rows = [];
  const expectLines = LINES.slice(0, 3);
  for (let k = 1; k <= 4; k += 1) {
    await s.inject(freshAt(T0, {
      beast: { lastJudgeDayKey: dayKeyOf(T0), visits: { 'CH-04': k - 1 }, lastVisitDay: {}, lastBeastId: null, current: null },
    }));
    await s.arrive('CH-04');
    const card = await s.card();
    const r = await s.interact();
    const st = await s.beastState();
    rows.push({
      k,
      want: expectLines[(k - 1) % Math.max(1, expectLines.length)],
      line: card?.line,
      matLine: r?.line,
      mat: r?.material,
      visits: st?.visits?.['CH-04'],
    });
  }
  const ok = rows.every((r) => r.line === r.want && r.matLine === r.line
    && r.mat && r.mat.count >= 1 && r.mat.count <= 2 && r.visits === r.k);
  ok
    ? pass('A2-L-11', '重复来访换台词＋照发材料；第 4 次回第 1 条',
        rows.map((r) => `第${r.k}次「${r.line}」${r.mat?.itemId}×${r.mat?.count}`).join('；'),
        rows)
    : fail('A2-L-11', '重复来访换台词＋照发材料；第 4 次回第 1 条',
        JSON.stringify(rows));
  await s.close();
}

/* ================= L-12 来院卡三段 ================= */
{
  const s = await openSession({ clock: T0 });
  await s.inject(freshAt(T0));
  await s.arrive('CH-04');
  await sleep(500);
  const card = await s.card();
  const dom = {
    family: await s.rect('.yard-beast-family'),
    name: await s.rect('.yard-beast-name'),
    feature: await s.rect('.yard-beast-feature'),
  };
  const families = ['绒芽族', '棱晶族', '潮泡族', '焰穗族', '铃羽族', '夜蕈族'];
  const three = !!card?.familyLabel && families.includes(card.familyLabel)
    && card?.name === '露团' && /^喜欢.+和.+的角落。$/.test(card?.feature ?? '');
  const noNum = !/\d/.test(`${card?.familyLabel}${card?.name}${card?.feature}`)
    && !/概率|caught|%/.test(`${card?.feature}${card?.name}`);
  const domOk = dom.family?.text === card?.familyLabel && dom.name?.text === card?.name
    && dom.feature?.text === card?.feature;
  three && noNum && domOk
    ? pass('A2-L-12', '来院卡三段：族名＋本名＋一句特征',
        `${card.familyLabel}｜${card.name}｜${card.feature}`, { card, dom })
    : fail('A2-L-12', '来院卡三段：族名＋本名＋一句特征',
        `card=${JSON.stringify(card)}；dom=${JSON.stringify(dom)}`);
  await s.close();
}

/* ================= L-13 归因文案一句 ================= */
{
  const s = await openSession({ clock: T0 });
  await s.inject(freshAt(T0));
  for (const [i, id] of FLOWER1.slice(0, 3).entries()) await s.place(id, i, 0);
  await s.arrive('CH-04');
  const hit = await s.card();
  await s.inject(freshAt(T0));
  await s.arrive('CH-04');
  const fallback = await s.card();
  const sentences = (x) => ((x ?? '').match(/。/g) ?? []).length;
  const hitOk = hit?.reasonLine === REASON.flower && sentences(hit?.reasonLine) === 1;
  const fbOk = fallback?.reasonLine === `它循着${fallback?.familyLabel}的气息来了。` && sentences(fallback?.reasonLine) === 1;
  hitOk && fbOk
    ? pass('A2-L-13', '归因文案恰 1 句且与命中标签对应',
        `命中：${hit.reasonLine}；无命中：${fallback.reasonLine}`, { hit: hit?.reasonLine, fallback: fallback?.reasonLine })
    : fail('A2-L-13', '归因文案恰 1 句且与命中标签对应',
        `命中=${hit?.reasonLine}（期望 ${REASON.flower}）；无命中=${fallback?.reasonLine}`);
  await s.close();
}

/* ================= L-14 类型层无 caught、文案无禁用词 ================= */
{
  const banned = ['错过', '来不及', '失败', '没了', '捕捉', '稀有', '概率'];
  const hits = banned.filter((w) => HTML.includes(w));
  const caught = (HTML.match(/caught/g) ?? []).length;
  const log = [
    `dev: ${DEV}`,
    `bytes: ${statSync(DEV).size}`,
    `caught: ${caught}`,
    ...banned.map((w) => `${w}: ${(HTML.match(new RegExp(w, 'g')) ?? []).length}`),
  ].join('\n') + '\n';
  writeFileSync(join(OUT, 'a2-g2-copy.log'), log);
  caught === 0 && hits.length === 0
    ? pass('A2-L-14', '类型层无 caught；文案无禁用词', `caught=0；禁用词 0 命中（${banned.join('/')}）`)
    : fail('A2-L-14', '类型层无 caught；文案无禁用词', `caught=${caught}；命中 ${hits.join('/')}`);
}

server.close();

const summary = {
  at: new Date().toISOString(),
  dev: DEV,
  bytes: statSync(DEV).size,
  catalog: CAT.length,
  flowers: FLOWER1,
  damp: DAMP1,
  status: results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {}),
  results,
};
writeFileSync(join(OUT, 'a2-l-report.json'), JSON.stringify(summary, null, 2));
console.log(`结果：${Object.entries(summary.status).map(([k, v]) => `${k} ${v}`).join(' / ')}`);
console.log(`报告：${join(OUT, 'a2-l-report.json')}`);
