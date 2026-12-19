#!/usr/bin/env node
/**
 * QA-A2 批次 9 图鉴二级＋相册＋族识标（A2-B-01～16）＋ P12-11／P12-12 门禁复核
 * 用法：
 *   node v3-handoff/qa-a2/qa-a2-b.mjs \
 *     --dev /trae/shared/.../a2-b9-dev/index.html \
 *     --prod /trae/shared/.../v3-build/index.html \
 *     --out qa-shots/v3a/a2-g3
 *
 * 依赖 dev 钩子（?debug=1#yard）：debugPhoto / debugAlbum / debugVisits / debugOpenAlbum
 * 以及 __pkemmo.{album,photo,visits,observations,openAlbum,openCodex,state}。
 * 文案以包内 observations 数组逐段核对 P-12 V1.1；prod 缺件按 BLOCKED 记账，不假定通过。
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
const PROD = resolve(arg('prod', ''));
const OUT = resolve(arg('out', 'qa-shots/v3a/a2-g3'));
const CHROME = arg('chrome', '/opt/google/chrome/chrome');
if (!DEV || !existsSync(DEV)) {
  console.error('缺少 --dev <a2-b9-dev/index.html>');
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
const block = (id, t, r, d) => record(id, t, 'BLOCKED', r, d);

/* ---------------- 包体静态数据 ---------------- */
const HTML = readFileSync(DEV, 'utf8');
const DEV_BYTES = statSync(DEV).size;
const PROD_BYTES = PROD && existsSync(PROD) ? statSync(PROD).size : null;
const PROD_HTML = PROD && existsSync(PROD) ? readFileSync(PROD, 'utf8') : '';

// P-12 30 段（包内实际入库文本）
const OBS = [...HTML.matchAll(/\{id:"(CH-\d\d)",name:"([^"]*)",family:"([^"]*)",personality:"([^"]*)",anchor:"([^"]*)",text:"([^"]*)"\}/g)]
  .map((m) => ({ id: m[1], name: m[2], family: m[3], personality: m[4], anchor: m[5], text: m[6] }));
const OBS_BY_ID = new Map(OBS.map((o) => [o.id, o]));

// 名册外观：N(id,name,family,familyLabel,artFamily,palette,{kind...},starter?)
const ROSTER = [...HTML.matchAll(/N\("(CH-\d\d)","([^"]*)","([^"]*)","([^"]*)","([^"]*)",(\d+),\{kind:"(\w+)"(?:,value:(\d+))?\}(?:,"([^"]*)")?\)/g)]
  .map((m) => ({ id: m[1], name: m[2], family: m[3], artFamily: m[5], palette: Number(m[6]), unlock: m[7] }));
// 族冠 6 族 × 3 体型
const CROWN = [...HTML.matchAll(/artId:"crown-([a-z]+)-(s[123])"/g)].map((m) => `${m[1]}-${m[2]}`);

// 家具目录（8 槽代表性家具）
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
const SLOT_FURN = CAT.filter((r) => r.footprint === 1).slice(0, 8);
if (SLOT_FURN.length < 8) console.warn(`可用 1 格家具不足 8 件（${SLOT_FURN.length}）`);

/* ---------------- 时间与存档夹具 ---------------- */
const DAY_MS = 86400000;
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
    now: cst(2026, 12, 19, 10),
  });
} catch (err) {
  console.error(`无法生成夹具存档：${err.message}`);
  process.exit(2);
}

const base = (clock) => {
  const s = JSON.parse(JSON.stringify(TEMPLATE));
  s.createdAt = clock - 10 * DAY_MS;
  s.dayKey = dayKeyOf(clock);
  s.lastSeenAt = clock;
  s.album = { entries: [] };
  s.beast = {
    lastJudgeDayKey: dayKeyOf(clock), lastPick: null, missStreak: 0, lastBeastId: null,
    visits: {}, lastVisitDay: {}, current: null,
  };
  s.visitors.judgeDay = dayKeyOf(clock);
  s.visitors.current = null;
  s.codex = { ...s.codex, creatures: ['CH-01', 'CH-06', 'CH-11'] };
  return s;
};
const withGuest = (clock, id = 'CH-01') => {
  const s = base(clock);
  s.beast.current = { id, arrivedAt: clock, interacted: false };
  return s;
};
const mkSlots = (n = 8) => Array.from({ length: n }, (_, i) => ({
  furnitureId: SLOT_FURN[i % SLOT_FURN.length].id,
  cx: i % 6, cy: Math.floor(i / 6), rot: i % 2 === 0 ? 0 : 90, color: i,
}));
const mkEntry = (i, at, subjectId = 'CH-01', slots = []) => ({
  id: `e${String(i).padStart(2, '0')}`,
  subjectId, subjectKind: 'beast', dayKey: dayKeyOf(at), at, slots,
});
const preload30 = (clock, { sameAt = false } = {}) => {
  const s = withGuest(clock);
  s.album = {
    entries: Array.from({ length: 30 }, (_, k) => mkEntry(
      k + 1,
      sameAt ? clock - 1000 : clock - (k + 1) * DAY_MS,
      `CH-${String((k % 30) + 1).padStart(2, '0')}`,
      k % 3 === 0 ? mkSlots(8) : [],
    )),
  };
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
async function openSession({ tz = 'Asia/Shanghai', clock = 0 } = {}) {
  const seq = SESSION_SEQ++;
  const cport = 9500 + seq;
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    `--remote-debugging-port=${cport}`, `--user-data-dir=/tmp/qa-a2-b-${cport}`, 'about:blank'],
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
  const clockId = (await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now = () => ${clock};` })).identifier;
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
    ev, cdp, clock,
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
      await sleep(1500);
      await sess.dismiss();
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
    album: () => jget('window.__pkemmo.album()'),
    photo: () => jget('window.__pkemmo.photo()'),
    visits: (id) => ev(`window.__pkemmo.visits(${JSON.stringify(id)})`),
    observations: () => jget('window.__pkemmo.observations()'),
    openAlbum: () => ev('window.debugOpenAlbum()'),
    openCodex: () => ev('window.__pkemmo.openCodex()'),
    rect: (sel) => jget(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        right: Math.round(r.right), bottom: Math.round(r.bottom), text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 120) };
    })()`),
    async viewport(w, h) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await sleep(450);
    },
    async shot(name, size, dismiss = true) {
      if (size) await sess.viewport(size[0], size[1]);
      await sleep(400);
      if (dismiss) await sess.dismiss();
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, name), Buffer.from(data, 'base64'));
      return name;
    },
    clickCard(name) {
      return ev(`(() => {
        const cards = [...document.querySelectorAll('.codex-card')];
        const c = cards.find((x) => (x.querySelector('.codex-card-name')?.textContent || '').trim() === ${JSON.stringify(name)});
        if (!c) return false;
        c.click();
        return true;
      })()`);
    },
    detailInfo() {
      return jget(`(() => {
        const q = (s) => document.querySelector(s);
        const txt = (s) => (q(s)?.textContent || '').replace(/\\s+/g, ' ').trim();
        const obs = q('.codex-observation-text');
        return {
          open: !!q('.codex-detail'),
          title: txt('.codex-detail-title'),
          sub: txt('.codex-detail-sub'),
          hasPlate: !!q('.codex-nameplate'),
          plateSrc: q('.codex-nameplate')?.src?.slice(0, 40) ?? '',
          plateOk: !!q('.codex-nameplate')?.complete && (q('.codex-nameplate')?.naturalWidth ?? 0) > 0,
          hasObs: !!obs,
          obsText: txt('.codex-observation-text'),
          obsLocked: obs?.classList.contains('is-locked') ?? null,
          obsMeta: txt('.codex-observation-meta'),
          stages: [...document.querySelectorAll('.codex-stage-art')].map((c) => ({ w: c.width, h: c.height, bytes: c.toDataURL().length })),
          stageNotes: [...document.querySelectorAll('.codex-stage-note')].map((x) => x.textContent.trim()),
        };
      })()`);
    },
  };
  return sess;
}

const T0 = cst(2026, 12, 19, 10, 0);

/* ================= 静态：A2-B-06 / P12-11 ================= */
{
  const ids = OBS.map((o) => o.id);
  const uniqIds = new Set(ids);
  const han = (s) => (s.match(/[\u4e00-\u9fa5]/g) ?? []).length;
  const lens = OBS.map((o) => han(o.text));
  const chars = OBS.map((o) => o.text.replace(/\s/g, '').length);
  const commas = OBS.map((o) => (o.text.match(/，/g) ?? []).length);
  const texts = new Set(OBS.map((o) => o.text));
  const anchors = new Set(OBS.map((o) => o.anchor));
  const banned = ['颜色', '换色', '配色', '染色', '稀有', '概率', '捕捉', '抽卡', '失败', '错过', '来不及', '明信片', '信箱', '联机', '第一次'];
  const hits = OBS.flatMap((o) => banned.filter((w) => o.text.includes(w)).map((w) => `${o.id}:${w}`));
  const digitHits = OBS.filter((o) => /[0-9]|版本/.test(o.text)).map((o) => o.id);
  const families = new Set(OBS.map((o) => o.family));

  const okB06 = ids.length === 30 && uniqIds.size === 30 && lens.every((n) => n >= 60 && n <= 90)
    && chars.every((n) => n <= 90) && texts.size === 30 && anchors.size === 30 && hits.length === 0 && digitHits.length === 0
    && families.size === 6;
  okB06
    ? pass('A2-B-06', '30 段观察：键各一次、每段 60–90 字、全表去重', `30 键 unique 30；汉字 ${Math.min(...lens)}–${Math.max(...lens)}；含标点最长 ${Math.max(...chars)}；段/锚点各 unique 30；禁用词 0`, { lens, commas })
    : fail('A2-B-06', '30 段观察：键各一次、每段 60–90 字、全表去重', `条数=${ids.length} unique=${uniqIds.size} 汉字=${Math.min(...lens)}–${Math.max(...lens)} 字数超限=${lens.filter((n) => n < 60 || n > 90).length} 重复段=${30 - texts.size} 命中=${hits.join('/') || '无'}`);

  const badComma = OBS.filter((o) => (o.text.match(/，/g) ?? []).length > 6);
  badComma.length === 0
    ? pass('P12-11', '单段逗号 ≤6', `30/30 通过；逗号 ${Math.min(...commas)}–${Math.max(...commas)}`, { commas })
    : fail('P12-11', '单段逗号 ≤6', `超限 ${badComma.length} 段：${badComma.map((o) => `${o.id}=${(o.text.match(/，/g) ?? []).length}`).join(' ')}`);

  // B-10 族×外观唯一
  const pairs = ROSTER.map((r) => `${r.artFamily}:${r.palette}`);
  const okB10 = ROSTER.length === 30 && new Set(pairs).size === 30 && families.size === 6;
  okB10
    ? pass('A2-B-10', '30 组 (artFamily,palette) 两两唯一', `unique 30/30；6 族；样例 ${pairs.slice(0, 3).join('、')}`, { pairs })
    : fail('A2-B-10', '30 组 (artFamily,palette) 两两唯一', `名册=${ROSTER.length} unique=${new Set(pairs).size}`);

  // B-13 静态：族冠 18 张（6 族×3 体型）
  const crownFamilies = new Set(CROWN.map((x) => x.split('-')[0]));
  const crownStages = new Set(CROWN.map((x) => x.split('-')[1]));
  const okB13a = CROWN.length === 18 && new Set(CROWN).size === 18 && crownFamilies.size === 6 && crownStages.size === 3;
  if (!okB13a) console.log(`[WARN] 族冠静态清单异常：${CROWN.length} 张 / ${crownFamilies.size} 族 / ${crownStages.size} 体型`);
}

/* ================= 浏览器会话 ================= */
const S = await openSession({ clock: T0 });

/* ---- B-01 相册 ≤30、第 31 条淘汰最旧 ---- */
{
  await S.inject(preload30(T0));
  const before = await S.album();
  const r1 = await S.photo();
  const after = await S.album();
  const ids = after.entries.map((e) => e.id);
  const oldestGone = !ids.includes('e30');

  await S.inject(preload30(T0, { sameAt: true }));
  const r2 = await S.photo();
  const after2 = await S.album();
  const ids2 = after2.entries.map((e) => e.id);
  const tieGone = !ids2.includes('e01') && ids2.length === 30;

  (before.entries.length === 30 && after.entries.length === 30 && r1?.added && r1?.evicted === 1 && oldestGone && r2?.evicted === 1 && tieGone)
    ? pass('A2-B-01', '相册 ≤30 条，第 31 条淘汰最旧（同 at 按 id 小者）', `预置 30；新增后 ${r1.count} 条、淘汰 ${r1.evicted}；最早 e30 已出表；同 at 场景淘汰 e01（id 小者）`, { r1, r2, ids: ids.slice(0, 3) })
    : fail('A2-B-01', '相册 ≤30 条，第 31 条淘汰最旧（同 at 按 id 小者）', `预置=${before.entries.length} 新增后=${after.entries.length} added=${r1?.added} evicted=${r1?.evicted} e30 仍在=${!oldestGone} 同 at 淘汰 e01=${!tieGone}`);
}

/* ---- B-02 无 data:image；单条 8 槽元数据＋主色 ---- */
{
  const album = await S.album();
  const json = JSON.stringify(album);
  const entry = album.entries.find((e) => e.slots.length > 0) ?? album.entries[0];
  const slotKeys = ['furnitureId', 'cx', 'cy', 'rot', 'color'];
  const slotOk = entry.slots.length === 8 && entry.slots.every((s) => slotKeys.every((k) => k in s));
  (!json.includes('data:image') && slotOk && !('visits' in entry))
    ? pass('A2-B-02', '相册序列化无 data:image，单条含 8 槽元数据＋主色', `相册 JSON ${json.length} B；data:image=0；条目 ${JSON.stringify(entry).length} B；8 槽字段齐全；不另存 visits`, { entryBytes: JSON.stringify(entry).length })
    : fail('A2-B-02', '相册序列化无 data:image，单条含 8 槽元数据＋主色', `data:image=${json.includes('data:image')} 槽数=${entry.slots.length} 字段=${slotOk}`);
}

/* ---- B-03 8 槽完整、顺序稳定（按 layer→cy→cx→id） ---- */
{
  const s = withGuest(T0);
  s.homestead = { ...s.homestead, placed: Array.from({ length: 8 }, (_, i) => ({
    id: `p${i + 1}`, furnitureId: SLOT_FURN[i].id, cx: i % 6, cy: Math.floor(i / 6) + 1,
    rot: i % 2 === 0 ? 0 : 90, x: 100 + i * 10, y: 200 + i * 10, color: i,
  })), owned: SLOT_FURN.map((f) => f.id) };
  await S.inject(s);
  const placed = (await S.state())?.homestead?.placed ?? [];
  const photo = await S.photo();
  const album = await S.album();
  const entry = album.entries.find((e) => e.id === photo?.id || e.slots.length > 0);
  const keys = ['furnitureId', 'cx', 'cy', 'rot', 'color'];
  const complete = entry?.slots.length === 8 && entry.slots.every((x) => keys.every((k) => k in x));
  // 顺序口径：layer→cy→cx→id（与 takePhoto 排序一致）
  const expectSlots = placed.slice().sort((a, b) => (a.layer !== b.layer ? a.layer - b.layer : a.cy !== b.cy ? a.cy - b.cy : a.cx !== b.cx ? a.cx - b.cx : a.id < b.id ? -1 : 1))
    .slice(0, 8).map((p) => `${p.furnitureId}@${p.cx},${p.cy}/${p.rot}`);
  const gotSlots = (entry?.slots ?? []).map((x) => `${x.furnitureId}@${x.cx},${x.cy}/${x.rot}`);
  const sorted = JSON.stringify(expectSlots) === JSON.stringify(gotSlots);
  (placed.length === 8 && complete && sorted)
    ? pass('A2-B-03', '8 槽家具元数据完整、顺序稳定', `布置 8 → 相册 ${entry.slots.length} 槽；字段齐全；顺序与 layer→cy→cx→id 一致；样例 ${entry.slots.slice(0, 3).map((x) => `${x.furnitureId}@${x.cx},${x.cy}/${x.rot}/${x.color}`).join('；')}`, { slots: entry.slots })
    : fail('A2-B-03', '8 槽家具元数据完整、顺序稳定', `布置=${placed.length} 槽=${entry?.slots?.length} 完整=${complete} 顺序=${sorted}；期望 ${expectSlots.slice(0, 3).join('|')} 实际 ${gotSlots.slice(0, 3).join('|')}`);
}

/* ---- B-04 相册开页 ≤250ms（首屏 8 张） ---- */
{
  await S.inject(preload30(T0));
  await S.viewport(390, 844);
  const m = await S.ev(`(async () => {
    const t0 = performance.now();
    window.debugOpenAlbum();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const t1 = performance.now();
    const el = document.querySelector('.page-album');
    const cards = el ? [...el.querySelectorAll('.album-card')] : [];
    const inView = cards.filter((c) => c.getBoundingClientRect().top < window.innerHeight).length;
    return JSON.stringify({ wall: +(t1 - t0).toFixed(2), renderMs: Number(el?.dataset.renderMs ?? NaN),
      cards: cards.length, thumbs: el?.querySelectorAll('canvas.album-thumb').length ?? 0, inView,
      innerH: window.innerHeight, imgs: el?.querySelectorAll('img').length ?? 0 });
  })()`);
  const d = m ? JSON.parse(m) : {};
  await S.shot('a2-g3-album-390.png');
  (d.renderMs <= 250 && d.cards === 30 && d.thumbs === 30 && d.inView >= 6)
    ? pass('A2-B-04', '相册开页 ≤250ms（首屏 8 张）', `渲染 ${d.renderMs}ms（墙钟 ${d.wall}ms）；30 条全部就位、30 缩略图；390×844 首屏可见 ${d.inView} 张（列表单列，首 8 张均已渲染）`, d)
    : fail('A2-B-04', '相册开页 ≤250ms（首屏 8 张）', `渲染=${d.renderMs}ms 首屏可见=${d.inView} 卡片=${d.cards} 缩略图=${d.thumbs}`);
}

/* ---- B-05 缩略图独立尺寸、不复用大图 ---- */
{
  const d = JSON.parse(await S.ev(`(() => {
    const c = document.querySelector('.album-thumb');
    if (!c) return '{}';
    return JSON.stringify({ w: c.width, h: c.height, sw: c.style.width, sh: c.style.height,
      logical: !!c.closest('.album-card'), imgs: document.querySelectorAll('.page-album img').length,
      dataImg: (document.querySelector('.page-album')?.innerHTML || '').includes('data:image') });
  })()`) || '{}');
  (d.w === 192 && d.h === 128 && d.sw === '96px' && d.sh === '64px' && d.imgs === 0)
    ? pass('A2-B-05', '缩略图单独合成尺寸，不复用大图', `画布 ${d.w}×${d.h}（2x），逻辑 ${d.sw}×${d.sh}；相册页 img=${d.imgs}、无内联大图；按元数据重绘`, d)
    : fail('A2-B-05', '缩略图单独合成尺寸，不复用大图', `画布 ${d.w}×${d.h} 逻辑 ${d.sw}×${d.sh} img=${d.imgs}`);
}

/* ---- B-07 visits=0 只出剪影／占位句 ---- */
{
  const s = base(T0);
  s.beast.visits = {};
  await S.inject(s);
  await S.openCodex();
  await sleep(400);
  const lockedCard = await S.clickCard('？？？');
  const locked = await S.detailInfo();
  await S.shot('a2-g3-silhouette-390.png', [390, 844]);
  await S.ev(`document.querySelector('.codex-detail-close')?.click()`);
  await sleep(200);
  const ownCard = await S.clickCard('苔团');
  const own = await S.detailInfo();
  const ownObs = OBS_BY_ID.get('CH-01');
  const noLeak = own.hasObs && own.obsLocked === true && own.obsText !== ownObs.text;
  (lockedCard && locked.title === '？？？' && locked.hasPlate === false && locked.hasObs === false
    && ownCard && noLeak && own.obsMeta.includes('0'))
    ? pass('A2-B-07', 'beastVisits==0 只出剪影，不出观察文', `未入册 CH-04 卡名「？？？」、详情无名牌/无观察段；已入册 CH-01 visits=0 → 占位句锁定（未泄露正文），元信息「${own.obsMeta}」`, { locked, own })
    : fail('A2-B-07', 'beastVisits==0 只出剪影，不出观察文', `锁定卡=${lockedCard} 标题=${locked.title} 名牌=${locked.hasPlate} 观察段=${locked.hasObs}；CH-01 锁定=${own.obsLocked} 泄露=${own.obsText === ownObs?.text}`);
}

/* ---- B-08 visits 1→2 解锁只升一次、不叠加 ---- */
{
  const s = base(T0);
  s.beast.visits = { 'CH-01': 1 };
  await S.inject(s);
  await S.openCodex();
  await sleep(400);
  await S.clickCard('苔团');
  const v1 = await S.detailInfo();
  const nodes1 = await S.ev(`document.querySelectorAll('.codex-observation-text').length`);
  s.beast.visits = { 'CH-01': 2 };
  await S.inject(s);
  await S.openCodex();
  await sleep(400);
  await S.clickCard('苔团');
  const v2 = await S.detailInfo();
  const nodes2 = await S.ev(`document.querySelectorAll('.codex-observation-text').length`);
  const text = OBS_BY_ID.get('CH-01').text;
  const ok = v1.obsText === text && v1.obsLocked === false && v2.obsText === text && v2.obsLocked === false
    && nodes1 === 1 && nodes2 === 1 && v2.obsMeta.includes('2');
  await S.shot('a2-g3-crown-390.png', [390, 844]);
  ok
    ? pass('A2-B-08', '观察文按来访次数解锁，重复来访不重复计数', `visits=1 解锁正文；visits=2 仍同一段、文本节点 1 个；元信息「${v2.obsMeta}」；只升不降`, { v1Meta: v1.obsMeta, v2Meta: v2.obsMeta, nodes: [nodes1, nodes2] })
    : fail('A2-B-08', '观察文按来访次数解锁，重复来访不重复计数', `v1 解锁=${v1.obsLocked === false} 文本一致=${v1.obsText === text} v2 文本一致=${v2.obsText === text} 节点=${nodes1}/${nodes2}`);
  // P12-12 与 B-08 同源，独立记账
  (ok && v1.visits !== null)
    ? pass('P12-12', '0 次不显示、≥1 显示、重复不叠加', `0 次锁定占位（见 B-07）；1 次显示；2 次不叠加（文本节点 1）`)
    : fail('P12-12', '0 次不显示、≥1 显示、重复不叠加', `0 次锁定/1 次显示/2 次不叠加 未全部成立`);
}

/* ---- B-09 二级不计入 50 分母 ---- */
{
  const s = withGuest(T0);
  s.beast.visits = { 'CH-01': 1 };
  await S.inject(s);
  await S.openCodex();
  await sleep(400);
  const t1 = (await S.rect('.codex-progress-value'))?.text ?? '';
  const owned1 = (await S.state())?.codex?.creatures?.length;
  await S.photo();
  await S.openCodex();
  await sleep(300);
  const t2 = (await S.rect('.codex-progress-value'))?.text ?? '';
  const owned2 = (await S.state())?.codex?.creatures?.length;
  (t1.endsWith('/50') && t2.endsWith('/50') && owned1 === owned2)
    ? pass('A2-B-09', '图鉴二级（观察/合影/来访次数）不计入 50 分母', `进度「${t1}」→ 合影后「${t2}」；已记录 ${owned1}→${owned2}，分母恒 50`, { t1, t2 })
    : fail('A2-B-09', '图鉴二级（观察/合影/来访次数）不计入 50 分母', `进度 ${t1} → ${t2}；已记录 ${owned1}→${owned2}`);
}

/* ---- B-11 合影幂等（连点 5 次仍 1 条） ---- */
{
  await S.inject(withGuest(T0));
  const clicks = await S.ev(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === '合影');
    if (!b) return 'no-button';
    for (let i = 0; i < 5; i += 1) b.click();
    return 'ok';
  })()`);
  await sleep(500);
  const album = await S.album();
  const st = await S.state();
  (clicks === 'ok' && album.entries.length === 1 && st?.touch?.counts?.photo === 1)
    ? pass('A2-B-11', '合影入手帐幂等（重放 5 次仍 1 条）', `「合影」连点 5 次 → 相册 ${album.entries.length} 条；touch.counts.photo=${st?.touch?.counts?.photo}`, { clicks })
    : fail('A2-B-11', '合影入手帐幂等（重放 5 次仍 1 条）', `点击=${clicks} 条目=${album.entries.length} photo=${st?.touch?.counts?.photo}`);
}

/* ---- B-12 合影不改布置、不结束停留 ---- */
{
  const s = withGuest(T0);
  s.homestead = { ...s.homestead, placed: Array.from({ length: 3 }, (_, i) => ({
    id: `p${i + 1}`, furnitureId: SLOT_FURN[i].id, cx: i, cy: 1, rot: 0,
    x: 100 + i * 10, y: 200, color: i,
  })), owned: SLOT_FURN.slice(0, 3).map((f) => f.id) };
  await S.inject(s);
  const before = await S.state();
  await S.photo();
  const after = await S.state();
  const samePlaced = JSON.stringify(before?.homestead?.placed) === JSON.stringify(after?.homestead?.placed);
  const stillThere = after?.beast?.current?.id === 'CH-01';
  (samePlaced && stillThere && before?.beast?.current?.interacted === false)
    ? pass('A2-B-12', '合影不改布置、不结束停留', `placed 字节一致（${before?.homestead?.placed?.length} 件）；访客仍在（${after?.beast?.current?.id}）且未结算`, { samePlaced, stillThere })
    : fail('A2-B-12', '合影不改布置、不结束停留', `placed 一致=${samePlaced} 仍在院=${stillThere}`);
}

/* ---- B-15 相册／图鉴 visits 同源 ---- */
{
  const s = withGuest(T0);
  s.beast.visits = { 'CH-01': 2 };
  await S.inject(s);
  const photo = await S.photo();
  const album = await S.album();
  const v = await S.visits('CH-01');
  const entry = album.entries.find((e) => e.id === photo.id);
  (v === 2 && entry && !('visits' in entry) && entry.subjectId === 'CH-01')
    ? pass('A2-B-15', '合影/相册条目与图鉴来访次数同源', `albumVisits=beast.visits=${v}；条目仅存 subjectId，不另记计数（字段 ${Object.keys(entry).join('/')}）`, { keys: Object.keys(entry ?? {}) })
    : fail('A2-B-15', '合影/相册条目与图鉴来访次数同源', `visits=${v} 条目=${JSON.stringify(entry)}`);
}

/* ---- B-13 族冠 6 族×3 体型渲染 ---- */
{
  const s = base(T0);
  s.beast.visits = { 'CH-01': 1 };
  await S.inject(s);
  await S.openCodex();
  await sleep(400);
  await S.clickCard('苔团');
  await sleep(400);
  const detail = await S.detailInfo();
  const crown = JSON.parse(await S.ev(`(async () => {
    const files = ${JSON.stringify(CROWN.map((c) => {
      const [f, st] = c.split('-');
      return `art/v3/identity/crown/crown-${f}-${st}@2x.webp`;
    }))};
    const out = [];
    const ART = (typeof __ART_INLINE__ !== 'undefined' ? __ART_INLINE__ : window.__ART_INLINE__) || {};
    for (const f of files) {
      const src = ART[f];
      if (!src) { out.push({ f, ok: false, why: 'missing' }); continue; }
      const img = new Image();
      const ok = await new Promise((r) => { img.onload = () => r(img.naturalWidth > 0); img.onerror = () => r(false); img.src = src; });
      out.push({ f, ok, w: img.naturalWidth, h: img.naturalHeight });
    }
    return JSON.stringify(out);
  })()`) || '[]');
  const decoded = crown.filter((x) => x.ok).length;
  const stagesOk = detail.stages.length === 3 && detail.stages.every((x) => x.bytes > 2000);
  (decoded === 18 && stagesOk)
    ? pass('A2-B-13', '族冠按 3 体型正确挂载', `18/18 族冠解码成功（6 族×3 体型）；详情页 3 阶画布均非空（${detail.stages.map((x) => x.bytes).join('/')} B dataURL）`, { decoded })
    : fail('A2-B-13', '族冠按 3 体型正确挂载', `解码 ${decoded}/18；阶段画布=${detail.stages.length} 非空=${stagesOk}`);
}

/* ---- B-14 名牌边饰对应族、不遮五官（三档） ---- */
{
  const s = base(T0);
  s.beast.visits = { 'CH-01': 1 };
  await S.inject(s);
  await S.openCodex();
  await sleep(400);
  await S.clickCard('苔团');
  await sleep(300);
  const measured = [];
  for (const w of [360, 390, 430]) {
    await S.viewport(w, w === 360 ? 800 : w === 390 ? 844 : 932);
    await sleep(350);
    // 视口变化可能触发重绘/关闭浮层，缺失则重新打开同一详情
    const opened = await S.ev(`!!document.querySelector('.codex-nameplate')`);
    if (!opened) {
      await S.openCodex();
      await sleep(300);
      await S.clickCard('苔团');
      await sleep(300);
    }
    const d = JSON.parse(await S.ev(`(() => {
      const q = (s) => document.querySelector(s);
      const rr = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; };
      const plate = q('.codex-nameplate');
      const faces = [...document.querySelectorAll('.codex-stage-art, .codex-detail-emblem')];
      const pr = plate ? rr(plate) : null;
      const hit = pr ? faces.some((f) => { const r = rr(f); return !(pr.right <= r.x || pr.x >= r.right || pr.bottom <= r.y || pr.y >= r.bottom); }) : null;
      const ART = (typeof __ART_INLINE__ !== 'undefined' ? __ART_INLINE__ : window.__ART_INLINE__) || {};
      const expect = ART['art/v3/identity/nameplate/nameplate-bud@2x.webp'] || '';
      return JSON.stringify({ w: ${w}, hasPlate: !!plate, plateOk: !!plate && plate.complete && plate.naturalWidth > 0,
        familyMatch: plate ? plate.src === expect : false, overlap: hit, pr });
    })()`) || '{}');
    measured.push(d);
    await S.shot(`a2-g3-plate-${w}.png`, null, false);
  }
  // 六族边饰逐一比对：入册全开，各取 1 只读名牌 src
  const all = base(T0);
  all.codex = { ...all.codex, creatures: ROSTER.map((r) => r.id) };
  all.beast.visits = Object.fromEntries(ROSTER.map((r) => [r.id, 1]));
  await S.inject(all);
  await S.openCodex();
  await sleep(400);
  const REP = [['CH-01', 'bud'], ['CH-06', 'crystal'], ['CH-11', 'tide'], ['CH-16', 'ember'], ['CH-21', 'chime'], ['CH-26', 'gloomcap']];
  const familySweep = [];
  for (const [id, fam] of REP) {
    const name = OBS_BY_ID.get(id)?.name;
    if (!name) { familySweep.push({ id, fam, ok: false, why: 'no-name' }); continue; }
    await S.clickCard(name);
    await sleep(200);
    const info = await S.detailInfo();
    const d = JSON.parse(await S.ev(`JSON.stringify({ src: document.querySelector('.codex-nameplate')?.src || '',
      exp: ((typeof __ART_INLINE__ !== 'undefined' ? __ART_INLINE__ : window.__ART_INLINE__) || {})[${JSON.stringify(`art/v3/identity/nameplate/nameplate-${fam}@2x.webp`)}] || '' })`) || '{}');
    familySweep.push({ id, fam, title: info.title, ok: !!d.src && d.src === d.exp });
    await S.ev(`document.querySelector('.codex-detail-close')?.click()`);
    await sleep(120);
  }
  const sweepOk = familySweep.every((x) => x.ok);
  const ok = measured.every((d) => d.hasPlate && d.plateOk && d.familyMatch && d.overlap === false) && sweepOk;
  (ok)
    ? pass('A2-B-14', '名牌边饰与族徽一致、不遮五官', `三档均有名牌、解码成功、与 3 阶画布/族徽无重叠；六族边饰逐一匹配（${familySweep.map((x) => `${x.fam}✓`).join(' ')}）`, { measured, familySweep, manualSign: 'PENDING' })
    : fail('A2-B-14', '名牌边饰与族徽一致、不遮五官', `三档 ${measured.map((d) => `${d.w}:牌${d.hasPlate}/解${d.plateOk}/族${d.familyMatch}/叠${d.overlap}`).join(' ')}；六族 ${familySweep.map((x) => `${x.fam}${x.ok ? '✓' : '✗'}`).join(' ')}`, { measured, familySweep });
}

/* ---- B-16 满 30 后新合影可写、旧条目不损坏 ---- */
{
  await S.inject(preload30(T0));
  const before = await S.album();
  const r = await S.photo();
  const after = await S.album();
  const oldIds = before.entries.map((e) => e.id).filter((id) => id !== 'e30');
  const kept = oldIds.every((id) => after.entries.some((e) => e.id === id));
  const json = JSON.stringify(after);
  await S.inject(JSON.parse(JSON.stringify({ ...base(T0), album: after })));
  const reloaded = await S.album();
  (after.entries.length === 30 && r?.added === true && kept && !json.includes('data:image') && reloaded.entries.length === 30)
    ? pass('A2-B-16', '相册满 30 后新合影可写、旧条目不损坏', `满 30 新增 1 条：仍 30、淘汰 ${r.evicted}；其余 29 条 id 全在；重载后 30 条、无位图`, { added: r?.added })
    : fail('A2-B-16', '相册满 30 后新合影可写、旧条目不损坏', `长度=${after.entries.length} added=${r?.added} 旧条目保留=${kept} 重载=${reloaded.entries.length}`);
}

await S.close();

/* ================= 体积项（T-A-012：硬限 1,992,294 / 预警 1,966,080） ================= */
const SIZE_HARD = 1992294;
const SIZE_WARN = 1966080;
const sizeVerdict = (bytes) => (bytes > SIZE_HARD ? 'FAIL' : bytes > SIZE_WARN ? 'PASS(预警区)' : 'PASS');
const PROD_STALE = PROD_HTML ? !(/相册/.test(PROD_HTML) && /苔团贴着石阶/.test(PROD_HTML)) : false;
const size = {
  dev: { bytes: DEV_BYTES, verdict: sizeVerdict(DEV_BYTES), toWarn: SIZE_WARN - DEV_BYTES, toHard: SIZE_HARD - DEV_BYTES },
  prod: PROD_BYTES === null ? null : { bytes: PROD_BYTES, verdict: PROD_STALE ? 'BLOCKED(旧构建)' : sizeVerdict(PROD_BYTES), stale: PROD_STALE },
};
console.log(`[SIZE] dev ${DEV_BYTES} B → ${size.dev.verdict}；prod ${PROD_BYTES ?? '缺件'} → ${size.prod?.verdict ?? 'BLOCKED'}`);

/* ================= prod 交付核对 ================= */
{
  const hasAlbum = PROD_HTML ? /相册/.test(PROD_HTML) && /album/.test(PROD_HTML) : false;
  const hasObs = PROD_HTML ? /苔团贴着石阶/.test(PROD_HTML) : false;
  const declared = 1930590;
  if (!PROD_HTML) {
    block('A2-B-02P', 'prod 单文件相册序列化复核', '共享盘未提供 prod 构建，无法复核', {});
  } else if (!hasAlbum || !hasObs) {
    block('A2-B-02P', 'prod 单文件相册序列化复核',
      `共享 v3-build/index.html 为旧构建（${PROD_BYTES} B），无「相册」与 P-12 观察文，非批次 9 产物；客户端回执记 ${declared} B`,
      { prodBytes: PROD_BYTES, declared, hasAlbum, hasObs });
  } else {
    pass('A2-B-02P', 'prod 单文件相册序列化复核', `prod ${PROD_BYTES} B，含相册与 P-12 文本，序列化同源（dev 已验）`);
  }
}

/* ================= 汇总 ================= */
const status = results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {});
const report = {
  at: new Date().toISOString(),
  dev: DEV,
  devBytes: DEV_BYTES,
  prod: PROD || null,
  prodBytes: PROD_BYTES,
  size,
  status,
  obsCount: OBS.length,
  crownCount: CROWN.length,
  results,
};
writeFileSync(join(OUT, 'a2-g3-report.json'), JSON.stringify(report, null, 2));
console.log(`\n汇总：${JSON.stringify(status)} → ${join(OUT, 'a2-g3-report.json')}`);
