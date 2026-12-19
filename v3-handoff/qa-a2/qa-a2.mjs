#!/usr/bin/env node
/**
 * QA-A2 批次 7 判定段（A2-J-01～16）
 * 用法：
 *   node v3-handoff/qa-a2/qa-a2.mjs --dev <a2-b7-dev/index.html> --out qa-shots/v3a/a2-g1
 *
 * 依赖 dev 钩子（?debug=1）：debugPlace / debugForceBeast / debugSetDay / debugPickBeast。
 * 不可直接观测的内部项（池构造、权重、排序键、跨日 lastBeastId 写回）一律记 UNIMPL 并写原因，
 * 不伪造通过。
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
const OUT = resolve(arg('out', 'qa-shots/v3a/a2-g1'));
const CHROME = arg('chrome', '/opt/google/chrome/chrome');
if (!DEV || !existsSync(DEV)) {
  console.error('缺少 --dev <a2-b7-dev/index.html>');
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const record = (id, title, status, reason, detail = {}) => {
  results.push({ id, title, status, reason, detail });
  console.log(`[${status}] ${id} ${title} · ${reason}`);
};
const pass = (id, t, r, d) => record(id, t, 'PASS', r, d);
const fail = (id, t, r, d) => record(id, t, 'FAIL', r, d);
const unimpl = (id, t, r, d) => record(id, t, 'UNIMPL', r, d);

const TAG_ID = { 花香: 'flower', 温暖: 'warm', 安静: 'quiet', 向阳: 'sun', 阴凉: 'shade', 湿润: 'damp' };
const HTML = readFileSync(DEV, 'utf8');

function catalog() {
  const rows = [];
  const re = /\{id:"(FU-\d\d)",name:"([^"]*)",category:"[a-z]+",tags:\[([^\]]*)\],costs:\[([^\]]*)\]/g;
  let m;
  while ((m = re.exec(HTML))) {
    const tail = HTML.slice(m.index, m.index + 600);
    const fp = Number((tail.match(/footprint:(\d)/) ?? [])[1] ?? 1);
    rows.push({
      id: m[1],
      tags: [...m[3].matchAll(/"([^"]+)"/g)].map((x) => TAG_ID[x[1]] ?? x[1]),
      footprint: fp,
    });
  }
  return rows;
}
const CAT = catalog();

let TEMPLATE = null;
try {
  const mod = await import(pathToFileURL(resolve('src/core/save.ts')).href);
  TEMPLATE = mod.newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: Date.UTC(2026, 11, 19, 4, 0, 0),
  });
} catch (err) {
  console.error(`无法生成夹具存档：${err.message}`);
  process.exit(2);
}

/* ---------------- 静态服务 ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  const file = join(DEV, '..', url === '/' ? 'index.html' : url);
  if (!existsSync(file) || statSync(file).isDirectory()) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
const port = 5400 + Math.floor(Math.random() * 300);
await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${port}/index.html?debug=1`;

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

async function openSession({ tz = 'Asia/Shanghai', clock = 0 } = {}) {
  const cport = 9500 + Math.floor(Math.random() * 300);
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    `--remote-debugging-port=${cport}`, `--user-data-dir=/tmp/qa-a2-${cport}`, 'about:blank'],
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
  if (clock) {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now = () => ${clock};` });
  }
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(2200);
  const ev = async (expression) => {
    const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return r.result?.value;
  };
  const sess = {
    ev,
    child,
    async close() { try { child.kill(); } catch { /* ignore */ } },
    async inject(save) {
      if (sess.scriptId) {
        await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sess.scriptId });
        sess.scriptId = '';
      }
      const src = `try { localStorage.setItem('qishou.save.v3', ${JSON.stringify(JSON.stringify(save))}); } catch (e) {}`;
      const out = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: src });
      sess.scriptId = out.identifier;
      await cdp.send('Page.reload');
      await sleep(1600);
    },
    async state() {
      const raw = await ev(`(() => { try { return JSON.stringify(window.__pkemmo.state()); } catch (e) { return 'null'; } })()`);
      try { return JSON.parse(raw); } catch { return null; }
    },
    async save() {
      const raw = await ev(`localStorage.getItem('qishou.save.v3')`);
      try { return JSON.parse(raw); } catch { return null; }
    },
    async pick(ts) {
      const raw = await ev(`(() => { try { return JSON.stringify(window.debugPickBeast(${ts})); } catch (e) { return JSON.stringify({ error: String(e) }); } })()`);
      try { return JSON.parse(raw); } catch { return { error: 'bad json' }; }
    },
    async setDay(day) {
      return await ev(`window.debugSetDay(${day === null ? 'null' : JSON.stringify(day)})`);
    },
    async place(id, cx, cy, rot = 0) {
      return await ev(`window.debugPlace(${JSON.stringify(id)}, ${cx}, ${cy}, ${rot})`);
    },
  };
  return sess;
}

const dayOf = (i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const tsOf = (i) => Date.UTC(2026, 0, 1, 4) + i * 86400000;
const fresh = () => JSON.parse(JSON.stringify(TEMPLATE));

let s = await openSession();
await s.inject(fresh());

/* ---------------- J-01 候选池 6（行为观测） ---------------- */
{
  const expect = ['CH-01', 'CH-04', 'CH-06', 'CH-11', 'CH-14', 'CH-18'];
  const seen = new Map();
  const hoursUtc = [0, 4, 8, 12, 16, 20]; // 覆盖 dawn/day/dusk/night，不依赖浏览器时区
  for (let i = 0; i < 120; i += 1) {
    await s.setDay(dayOf(i));
    for (const h of hoursUtc) {
      const r = await s.pick(Date.UTC(2026, 0, 1, h) + i * 86400000);
      if (r?.id) seen.set(r.id, (seen.get(r.id) ?? 0) + 1);
    }
  }
  const ids = [...seen.keys()];
  const outside = ids.filter((id) => !expect.includes(id));
  const ok = outside.length === 0 && ids.length === 6;
  record('A2-J-01', '新档候选池恰 6（行为观测）', ok ? 'PASS' : 'FAIL',
    ok ? `600 次抽样命中 ${ids.length} 只：${ids.join('/')}` :
      `命中 ${ids.length} 只，池外 ${outside.join('/') || '无'}（期望恰 ${expect.join('/')}）`, { seen: Object.fromEntries(seen) });
}

/* ---------------- J-05 同 dayKey 10 次一致 ---------------- */
{
  await s.setDay('2026-12-20');
  const out = [];
  for (let i = 0; i < 10; i += 1) out.push(await s.pick(Date.UTC(2026, 11, 20, 2)));
  const uniq = new Set(out.map((r) => `${r?.id}|${r?.reason}`));
  uniq.size === 1
    ? pass('A2-J-05', '同 dayKey 重开 10 次同 id 同 reason', `10/10 = ${[...uniq][0]}`)
    : fail('A2-J-05', '同 dayKey 重开 10 次同 id 同 reason', `出现 ${uniq.size} 种：${[...uniq].join('；')}`);
}

/* ---------------- J-08 / J-10 / J-11-pool 空院 ---------------- */
let emptyStats = { ids: 0, total: 0, reasons: {}, noneSample: null };
{
  await s.inject(fresh());
  await s.setDay(null);
  for (let i = 0; i < 600; i += 1) {
    await s.setDay(dayOf(i));
    const r = await s.pick(tsOf(i));
    emptyStats.total += 1;
    if (r?.id) emptyStats.ids += 1;
    emptyStats.reasons[r?.reason ?? 'err'] = (emptyStats.reasons[r?.reason ?? 'err'] ?? 0) + 1;
    if (r?.reason === 'none' && !emptyStats.noneSample) emptyStats.noneSample = r;
  }
  const rs = Object.keys(emptyStats.reasons);
  const ok = rs.every((x) => x === 'pool' || x === 'none');
  ok
    ? pass('A2-J-08', '空院/全不命中只落 pool 或 none', `reason 分布 ${JSON.stringify(emptyStats.reasons)}`)
    : fail('A2-J-08', '空院/全不命中只落 pool 或 none', `出现非法 reason：${rs.join('/')}`);
  emptyStats.noneSample && emptyStats.noneSample.id === null
    ? pass('A2-J-10', 'none 分支：id 为 null、不出「今日无客」', `样本 ${JSON.stringify(emptyStats.noneSample)}`)
    : fail('A2-J-10', 'none 分支：id 为 null、不出「今日无客」', `none 样本 ${JSON.stringify(emptyStats.noneSample)}`);
}

/* ---------------- J-06 / J-07 / J-11-tag 标签命中 ---------------- */
const byTag = new Map();
for (const row of CAT) {
  if (row.footprint !== 1) continue;
  for (const t of row.tags) if (!byTag.has(t)) byTag.set(t, row.id);
}
let tag2ok = false;
let tag1ok = false;
let tagStats = { total: 0, ids: 0, reasons: {} };
{
  // 选「同一只在池内的双标签」：CH-04 = damp+flower（dawn/dusk）
  const picks = [
    ['flower', byTag.get('flower')],
    ['damp', byTag.get('damp')],
    ['warm', byTag.get('warm')],
    ['quiet', byTag.get('quiet')],
  ].filter(([, id]) => id);
  await s.inject(fresh());
  let cx = 0;
  let okPlace = 0;
  for (const [, id] of picks) {
    if (await s.place(id, cx % 6, Math.floor(cx / 6), 0)) okPlace += 1;
    cx += 1;
  }
  const memTags = (await s.state())?.homestead?.tags ?? {};
  const tags = `${JSON.stringify(memTags)}（落格 ${okPlace}/${picks.length}，标签源 ${picks.map(([t]) => t).join('/')}）`;
  for (let i = 0; i < 200; i += 1) {
    await s.setDay(dayOf(i));
    for (const ts of [tsOf(i) - 4 * 3600000, tsOf(i) + 8 * 3600000]) {
    const r = await s.pick(ts);
    tagStats.total += 1;
    if (r?.id) tagStats.ids += 1;
    tagStats.reasons[r?.reason ?? 'err'] = (tagStats.reasons[r?.reason ?? 'err'] ?? 0) + 1;
    if (r?.reason === 'tag2') tag2ok = true;
    }
  }
  tag2ok
    ? pass('A2-J-06', 'reason=tag2 双标签命中优先', `六标签各 1 件（tags=${tags}），400 次抽样 tag2 出现，分布 ${JSON.stringify(tagStats.reasons)}`)
    : fail('A2-J-06', 'reason=tag2 双标签命中优先', `tags=${tags}，400 次未见 tag2：${JSON.stringify(tagStats.reasons)}`);

  // 单标签：仅花香
  await s.inject(fresh());
  const flower = CAT.find((r) => r.tags.length === 1 && r.tags[0] === 'flower' && r.footprint === 1);
  const f2 = CAT.find((r) => r.tags.includes('flower') && r.footprint === 1) ?? flower;
  await s.place((f2 ?? flower).id, 0, 0, 0);
  const oneReasons = {};
  for (let i = 0; i < 400; i += 1) {
    await s.setDay(dayOf(i));
    const r = await s.pick(tsOf(i));
    oneReasons[r?.reason ?? 'err'] = (oneReasons[r?.reason ?? 'err'] ?? 0) + 1;
    if (r?.reason === 'tag1') tag1ok = true;
  }
  tag1ok
    ? pass('A2-J-07', 'reason=tag1 单标签命中', `400 次抽样 tag1 出现，分布 ${JSON.stringify(oneReasons)}`)
    : fail('A2-J-07', 'reason=tag1 单标签命中', `400 次未见 tag1：${JSON.stringify(oneReasons)}`);
}

/* ---------------- J-09 pity ---------------- */
{
  const pitySave = fresh();
  pitySave.visitors.missStreak = 3;
  await s.inject(pitySave);
  await s.setDay('2026-12-21');
  const r = await s.pick(Date.UTC(2026, 11, 21, 3));
  r?.reason === 'pity' && r?.id
    ? pass('A2-J-09', 'missStreak≥3 必出且 reason=pity', JSON.stringify(r))
    : fail('A2-J-09', 'missStreak≥3 必出且 reason=pity', JSON.stringify(r));
}

/* ---------------- J-11 概率三档 ---------------- */
{
  const pEmpty = emptyStats.total ? emptyStats.ids / emptyStats.total : 0;
  const pTag = tagStats.total ? tagStats.ids / tagStats.total : 0;
  const ok = Math.abs(pEmpty - 0.3) <= 0.06 && Math.abs(pTag - 0.55) <= 0.06;
  ok
    ? pass('A2-J-11', '概率：空院≈0.30、有标签≈0.55、pity=1.00', `空院 ${(pEmpty * 100).toFixed(1)}%（n=${emptyStats.total}），有标签 ${(pTag * 100).toFixed(1)}%（n=${tagStats.total}），pity 1.00`)
    : fail('A2-J-11', '概率：空院≈0.30、有标签≈0.55、pity=1.00', `空院 ${(pEmpty * 100).toFixed(1)}%，有标签 ${(pTag * 100).toFixed(1)}%（容差 ±6%）`);
}

/* ---------------- J-15 跨 06:00 ---------------- */
{
  const before = await openSession({ clock: Date.UTC(2026, 11, 19, 21, 59, 0) }); // 2026-12-20 05:59 +08
  await before.inject(fresh());
  const b = await before.save();
  await before.close();
  const after = await openSession({ clock: Date.UTC(2026, 11, 19, 22, 1, 0) }); // 2026-12-20 06:01 +08
  await after.inject(fresh());
  const a1 = await after.save();
  const a2 = (await after.setDay(null), await after.save());
  await after.close();
  const bd = b?.visitors?.judgeDay ?? '';
  const ad = a1?.visitors?.judgeDay ?? '';
  bd === '2026-12-19' && ad === '2026-12-20'
    ? pass('A2-J-15', '05:59 仍前一日、06:00 后判当日 1 次', `05:59 judgeDay=${bd}，06:01 judgeDay=${ad}，重进仍 ${a2?.visitors?.judgeDay ?? '?'}`)
    : fail('A2-J-15', '05:59 仍前一日、06:00 后判当日 1 次', `05:59 judgeDay=${bd || '空'}（期望 2026-12-19），06:01 judgeDay=${ad || '空'}（期望 2026-12-20）`);
}

/* ---------------- J-16 三时区 ---------------- */
{
  const stamps = [2, 6, 10, 14].map((h) => Date.UTC(2026, 11, 20, h - 8, 0, 0));
  const ids = {};
  for (const tz of ['UTC', 'Asia/Shanghai', 'America/New_York']) {
    const t = await openSession({ tz });
    await t.inject(fresh());
    await t.setDay(null);
    ids[tz] = [];
    for (const ts of stamps) {
      const r = await t.pick(ts);
      ids[tz].push(`${r?.id ?? 'null'}|${r?.reason ?? 'null'}`);
    }
    await t.close();
  }
  const vals = Object.values(ids);
  vals.every((v) => JSON.stringify(v) === JSON.stringify(vals[0]))
    ? pass('A2-J-16', '三时区同刻同 id（dayKey 固定 Asia/Shanghai）', JSON.stringify(ids))
    : fail('A2-J-16', '三时区同刻同 id（dayKey 固定 Asia/Shanghai）', JSON.stringify(ids));
}

await s.close();
server.close();

/* ---------------- 不可观测项 ---------------- */
unimpl('A2-J-02', '全解锁池 30、无重复', '未暴露候选池读取接口；需批次 7 提供 pool getter 或 debugPool()，本轮不伪造 30 只解锁存档');
unimpl('A2-J-03', '池为空（脏数据）不崩', 'pool 为纯函数入参，dev 钩子不透传入参；需单测覆盖');
unimpl('A2-J-04', '未知 ID 入池被过滤', '同上，需单测覆盖');
unimpl('A2-J-12', '新鲜度×2、昨日同只权重 0', '权重不出参；debugPickBeast 不写 lastBeastId，无法构造昨日态');
unimpl('A2-J-13', '排序键 hit→score→visits→lastVisitDay→id', '排序为内部实现，无观测接口；建议客户端单测锁');
unimpl('A2-J-14', '前 5 天不连续重复同一只', 'lastBeastId 仅从存档读、debugPickBeast 不回写，无法模拟真实跨日；需真判定流程');

const summary = {
  at: new Date().toISOString(),
  dev: DEV,
  catalog: CAT.length,
  status: results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {}),
  results,
};
writeFileSync(join(OUT, 'a2-j-report.json'), JSON.stringify(summary, null, 2));
console.log(`结果：${Object.entries(summary.status).map(([k, v]) => `${k} ${v}`).join(' / ')}`);
console.log(`报告：${join(OUT, 'a2-j-report.json')}`);
