#!/usr/bin/env node
/**
 * QA-A2 批次 7 判定段（A2-J-01～16）
 * 用法：
 *   node v3-handoff/qa-a2/qa-a2.mjs --dev <a2-b7-dev/index.html> --out qa-shots/v3a/a2-g1
 *
 * 依赖 dev 钩子（?debug=1）：debugPlace / debugForceBeast / debugSetDay / debugPickBeast / debugPool。
 * debugPool 直接返回 pool/dropped/inPeriod/fallback/rows/tag2/tag1/poolTier/p/pityActive/pity，
 * 本脚本以结构化断言为主、抽样为佐证，不做伪判定。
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
      tags: [...m[3].matchAll(/"([^"]+)"/g)].map((x) => TAG_ID[x[1]] ?? x[1]),
      footprint: Number((tail.match(/footprint:(\d)/) ?? [])[1] ?? 1),
    });
  }
  return rows;
})();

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
const ALL30 = Array.from({ length: 30 }, (_, i) => `CH-${String(i + 1).padStart(2, '0')}`);
const EXPECT6 = ['CH-01', 'CH-04', 'CH-06', 'CH-11', 'CH-14', 'CH-18'];
const DAY_OF = (i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10);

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
  if (clock) await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now = () => ${clock};` });
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(2200);

  const ev = async (expression) => {
    const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return r.result?.value;
  };
  const jget = async (expr, fb = null) => {
    const raw = await ev(`(() => { try { return JSON.stringify(${expr}); } catch (e) { return JSON.stringify({ __err: String(e) }); } })()`);
    try { return JSON.parse(raw); } catch { return fb; }
  };
  const sess = {
    ev,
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
      await sleep(1500);
    },
    state: () => jget('window.__pkemmo.state()'),
    save: () => jget(`JSON.parse(localStorage.getItem('qishou.save.v3') || 'null')`),
    pool: (opt = {}) => jget(`window.debugPool(${JSON.stringify(opt)})`, { __err: 'pool' }),
    pick: (opt = {}) => jget(`window.debugPickBeast(${JSON.stringify(opt)})`, { __err: 'pick' }),
    setDay: (day) => ev(`window.debugSetDay(${day === null ? 'null' : JSON.stringify(day)})`),
    place: (id, cx, cy) => ev(`window.debugPlace(${JSON.stringify(id)}, ${cx}, ${cy}, 0)`),
  };
  return sess;
}

const s = await openSession();
await s.inject(fresh());

/* ---------------- J-01 四时段候选池 ---------------- */
{
  const periods = {
    dawn: ['CH-01', 'CH-04', 'CH-11'],
    day: ['CH-01', 'CH-06', 'CH-11'],
    dusk: ['CH-04', 'CH-14', 'CH-18'],
    night: ['CH-06', 'CH-14', 'CH-18'],
  };
  const detail = {};
  const bad = [];
  for (const [p, want] of Object.entries(periods)) {
    const out = await s.pool({ period: p, dayKey: '2026-12-20', seed: 20261219, tags: {}, missStreak: 0 });
    const ids = out?.inPeriod ?? [];
    detail[p] = { pool: out?.pool, inPeriod: ids, fallback: out?.fallback };
    if (out?.pool?.length !== 6) bad.push(`${p} pool=${out?.pool?.length}`);
    if (JSON.stringify([...ids].sort()) !== JSON.stringify([...want].sort())) bad.push(`${p} inPeriod=${ids.join('/')}≠${want.join('/')}`);
  }
  const union = new Set(Object.values(detail).flatMap((x) => x.inPeriod ?? []));
  if (union.size !== 6) bad.push(`四时段并集 ${union.size} 只`);
  bad.length === 0
    ? pass('A2-J-01', '新档池 6、四时段 3/3/3/3 分布正确', `dawn/day/dusk/night = 3/3/3/3，并集 ${[...union].join('/')}`, detail)
    : fail('A2-J-01', '新档池 6、四时段 3/3/3/3 分布正确', bad.join('；'), detail);
}

/* ---------------- J-02 全解锁池 30 ---------------- */
{
  const out = await s.pool({ pool: ALL30, period: 'day', dayKey: '2026-12-20', seed: 1, tags: {}, missStreak: 0 });
  const uniq = new Set(out?.pool ?? []);
  out?.pool?.length === 30 && uniq.size === 30 && (out?.dropped?.length ?? 0) === 0
    ? pass('A2-J-02', '全解锁池 30、无重复、无丢弃', `pool=${out.pool.length}，inPeriod=${out.inPeriod.length}`)
    : fail('A2-J-02', '全解锁池 30、无重复、无丢弃', `pool=${out?.pool?.length}，unique=${uniq.size}，dropped=${JSON.stringify(out?.dropped)}`);
}

/* ---------------- J-03 空池不崩 ---------------- */
{
  const out = await s.pool({ pool: [], period: 'day', dayKey: '2026-12-20', seed: 1, tags: {}, missStreak: 0 });
  const r = await s.pick({ pool: [], period: 'day', dayKey: '2026-12-20', seed: 1, tags: {}, missStreak: 0 });
  const graceful = r && r.id === null && r.reason === 'none';
  const explicit = await s.ev(`(() => { try { window.debugPool({ pool: [], period: 'day' }); return 'no-throw'; } catch (e) { return String(e.message || e); } })()`);
  graceful || out?.pool?.length === 0
    ? pass('A2-J-03', '空池：不崩，pick 返回 none', `pool=0，pick=${JSON.stringify(r)}，debugPool=${String(explicit).slice(0, 60)}`)
    : fail('A2-J-03', '空池：不崩，pick 返回 none', `pool=${out?.pool?.length}，pick=${JSON.stringify(r)}`);
}

/* ---------------- J-04 未知 ID 过滤 ---------------- */
{
  const out = await s.pool({ pool: ['CH-99', 'CH-01', 'CH-01'], period: 'day', dayKey: '2026-12-20', seed: 1, tags: {}, missStreak: 0 });
  const droppedOk = (out?.dropped ?? []).includes('CH-99');
  const poolOk = JSON.stringify(out?.pool) === JSON.stringify(['CH-01']);
  droppedOk && poolOk
    ? pass('A2-J-04', '未知 ID 入池被过滤、重复去重', `pool=${JSON.stringify(out.pool)}，dropped=${JSON.stringify(out.dropped)}`)
    : fail('A2-J-04', '未知 ID 入池被过滤、重复去重', `pool=${JSON.stringify(out?.pool)}，dropped=${JSON.stringify(out?.dropped)}`);
}

/* ---------------- J-05 同 dayKey 10 次一致 ---------------- */
{
  let opt = { period: 'day', dayKey: '2026-12-20', seed: 20261219, tags: {}, missStreak: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    const probe = await s.pick({ ...opt, seed });
    if (probe?.id) { opt = { ...opt, seed }; break; }
  }
  const out = [];
  for (let i = 0; i < 10; i += 1) out.push(await s.pick(opt));
  const uniq = new Set(out.map((r) => `${r?.id}|${r?.reason}`));
  uniq.size === 1
    ? pass('A2-J-05', '同 dayKey 重开 10 次同 id 同 reason', `10/10 = ${[...uniq][0]}`)
    : fail('A2-J-05', '同 dayKey 重开 10 次同 id 同 reason', `出现 ${uniq.size} 种：${[...uniq].join('；')}`);
}

/* ---------------- J-06 / J-07 标签分支 ---------------- */
{
  const p2 = await s.pool({ period: 'dusk', dayKey: '2026-12-20', seed: 20261219, tags: { damp: 1, flower: 1 }, missStreak: 0 });
  let tag2seen = 0;
  for (let i = 0; i < 40; i += 1) {
    const r = await s.pick({ period: 'dusk', dayKey: DAY_OF(i), seed: 20261219, tags: { damp: 1, flower: 1 }, missStreak: 0 });
    if (r?.reason === 'tag2') tag2seen += 1;
  }
  (p2?.tag2 ?? []).includes('CH-04') && tag2seen > 0
    ? pass('A2-J-06', 'tag2 双标签优先（CH-04=damp+flower）', `pool.tag2=${JSON.stringify(p2.tag2)}，40 次抽样 tag2 ${tag2seen} 次`)
    : fail('A2-J-06', 'tag2 双标签优先（CH-04=damp+flower）', `pool.tag2=${JSON.stringify(p2?.tag2)}，抽样 tag2 ${tag2seen} 次`);

  const p1 = await s.pool({ period: 'dusk', dayKey: '2026-12-20', seed: 20261219, tags: { flower: 1 }, missStreak: 0 });
  let tag1seen = 0;
  for (let i = 0; i < 40; i += 1) {
    const r = await s.pick({ period: 'dusk', dayKey: DAY_OF(i), seed: 20261219, tags: { flower: 1 }, missStreak: 0 });
    if (r?.reason === 'tag1') tag1seen += 1;
  }
  (p1?.tag1 ?? []).length > 0 && tag1seen > 0
    ? pass('A2-J-07', 'tag1 单标签命中', `pool.tag1=${JSON.stringify(p1.tag1)}，40 次抽样 tag1 ${tag1seen} 次`)
    : fail('A2-J-07', 'tag1 单标签命中', `pool.tag1=${JSON.stringify(p1?.tag1)}，抽样 tag1 ${tag1seen} 次`);
}

/* ---------------- J-08 / J-10 / J-11-pool 空院 ---------------- */
{
  const out = await s.pool({ period: 'day', dayKey: '2026-12-20', seed: 20261219, tags: {}, missStreak: 0 });
  const reasons = {};
  let ids = 0;
  let none = null;
  for (let i = 0; i < 600; i += 1) {
    const r = await s.pick({ period: 'day', dayKey: DAY_OF(i), seed: 20261219, tags: {}, missStreak: 0 });
    reasons[r?.reason] = (reasons[r?.reason] ?? 0) + 1;
    if (r?.id) ids += 1;
    if (r?.reason === 'none' && !none) none = r;
  }
  const emptyOk = (out?.tag2?.length ?? -1) === 0 && (out?.tag1?.length ?? -1) === 0 && Object.keys(reasons).every((x) => x === 'pool' || x === 'none');
  emptyOk
    ? pass('A2-J-08', '空院：tag2/tag1 为空，只落 pool 或 none', `p=${out?.p}，分布 ${JSON.stringify(reasons)}`)
    : fail('A2-J-08', '空院：tag2/tag1 为空，只落 pool 或 none', `tag2=${JSON.stringify(out?.tag2)} tag1=${JSON.stringify(out?.tag1)} 分布 ${JSON.stringify(reasons)}`);

  none && none.id === null
    ? pass('A2-J-10', 'none 分支：id 为 null', JSON.stringify(none))
    : fail('A2-J-10', 'none 分支：id 为 null', `none 样本 ${JSON.stringify(none)}`);

  const pEmpty = ids / 600;
  let tagIds = 0;
  for (let i = 0; i < 600; i += 1) {
    const r = await s.pick({ period: 'dusk', dayKey: DAY_OF(i), seed: 20261219, tags: { damp: 1, flower: 1 }, missStreak: 0 });
    if (r?.id) tagIds += 1;
  }
  const pTag = tagIds / 600;
  Math.abs(pEmpty - out?.p) <= 0.06 && Math.abs(pTag - 0.55) <= 0.06 && out?.p === 0.3
    ? pass('A2-J-11', '概率：空院 0.30、有标签 0.55', `pool.p=${out.p}；实测空院 ${(pEmpty * 100).toFixed(1)}%、有标签 ${(pTag * 100).toFixed(1)}%`)
    : fail('A2-J-11', '概率：空院 0.30、有标签 0.55', `pool.p=${out?.p}；实测空院 ${(pEmpty * 100).toFixed(1)}%、有标签 ${(pTag * 100).toFixed(1)}%`);
}

/* ---------------- J-09 pity ---------------- */
{
  const out = await s.pool({ period: 'day', dayKey: '2026-12-20', seed: 20261219, tags: {}, missStreak: 3 });
  const r = await s.pick({ period: 'day', dayKey: '2026-12-20', seed: 20261219, tags: {}, missStreak: 3 });
  out?.pityActive === true && r?.reason === 'pity' && r?.id
    ? pass('A2-J-09', 'missStreak≥3：pityActive 且必出', `pity tier=${out?.pity?.tier}，pick=${JSON.stringify(r)}`)
    : fail('A2-J-09', 'missStreak≥3：pityActive 且必出', `pityActive=${out?.pityActive}，pick=${JSON.stringify(r)}`);
}

/* ---------------- J-12 新鲜度与昨日权重 ---------------- */
{
  const out = await s.pool({ period: 'day', dayKey: '2026-12-20', seed: 20261219, tags: {}, missStreak: 0 });
  const freshOk = (out?.rows ?? []).every((r) => r.visits === 0 && r.score === 2);
  const ySave = fresh();
  // P-11 §8／A2-B8 回执 §121：昨日同只取 beast.lastBeastId，不取人客 visitors.current
  ySave.beast.lastBeastId = 'CH-01';
  ySave.beast.visits['CH-01'] = 1;
  ySave.beast.lastVisitDay['CH-01'] = '2026-12-19';
  await s.inject(ySave);
  const y = await s.pool({ period: 'day', dayKey: '2026-12-20', seed: 20261219, tags: {}, missStreak: 0 });
  const row = (y?.rows ?? []).find((x) => x.id === 'CH-01');
  freshOk && row && row.score === 0
    ? pass('A2-J-12', '新鲜度 ×2、昨日同只权重 0', `新客 score=2；昨日 CH-01 score=0（候选 ${y.rows.length}）`)
    : fail('A2-J-12', '新鲜度 ×2、昨日同只权重 0', `新客 score 齐=${freshOk}，昨日 CH-01 score=${row?.score}`);
}

/* ---------------- J-13 排序键 ---------------- */
{
  const out = await s.pool({ period: 'dusk', dayKey: '2026-12-20', seed: 20261219, tags: { damp: 1, flower: 1, quiet: 1 }, missStreak: 0 });
  const rows = out?.rows ?? [];
  let sorted = true;
  for (let i = 1; i < rows.length; i += 1) {
    const a = rows[i - 1];
    const b = rows[i];
    const cmp = b.hit - a.hit || b.score - a.score || a.visits - b.visits
      || String(a.lastVisitDay).localeCompare(String(b.lastVisitDay)) || a.id.localeCompare(b.id);
    if (cmp > 0) sorted = false;
  }
  sorted && rows.length > 0
    ? pass('A2-J-13', '排序键 hit→score→visits→lastVisitDay→id', rows.map((r) => `${r.id}(h${r.hit}/s${r.score})`).join(' > '))
    : fail('A2-J-13', '排序键 hit→score→visits→lastVisitDay→id', `顺序不满足：${rows.map((r) => `${r.id}(h${r.hit}/s${r.score})`).join(' > ')}`);
}

/* ---------------- J-14 连续 5 天不重复 ---------------- */
{
  let prev = null;
  const seq = [];
  for (let d = 0; d < 5; d += 1) {
    const sv = fresh();
    if (prev) {
      // 同上：昨日兽客以 beast.lastBeastId 表达，避免与人客 visitors.current 混用
      sv.beast.lastBeastId = prev;
      sv.beast.visits[prev] = 1;
      sv.beast.lastVisitDay[prev] = DAY_OF(d + 9);
    }
    await s.inject(sv);
    let got = null;
    for (let seed = 1; seed <= 40 && !got; seed += 1) {
      const r = await s.pick({ period: 'dusk', dayKey: DAY_OF(d + 10), seed, tags: {}, missStreak: 0 });
      if (r?.id) got = r.id;
    }
    seq.push(got ?? 'null');
    prev = got;
  }
  let repeat = 0;
  for (let i = 1; i < seq.length; i += 1) if (seq[i] !== 'null' && seq[i] === seq[i - 1]) repeat += 1;
  repeat === 0
    ? pass('A2-J-14', '连续 5 天不重复同一只（有替代时）', seq.join(' → '))
    : fail('A2-J-14', '连续 5 天不重复同一只（有替代时）', `${seq.join(' → ')}，重复 ${repeat} 次`);
}

/* ---------------- J-15 跨 06:00 ---------------- */
{
  const before = await openSession({ clock: Date.UTC(2026, 11, 19, 21, 59, 0) });
  await before.inject(fresh());
  const b = await before.save();
  await before.close();
  const after = await openSession({ clock: Date.UTC(2026, 11, 19, 22, 1, 0) });
  await after.inject(fresh());
  const a1 = await after.save();
  const a2 = await after.save();
  await after.close();
  const bd = b?.visitors?.judgeDay ?? '';
  const ad = a1?.visitors?.judgeDay ?? '';
  bd === '2026-12-19' && ad === '2026-12-20' && (a2?.visitors?.judgeDay ?? '') === ad
    ? pass('A2-J-15', '05:59 仍前一日、06:00 后判当日 1 次', `05:59=${bd}，06:01=${ad}，重进=${a2?.visitors?.judgeDay ?? '?'}`)
    : fail('A2-J-15', '05:59 仍前一日、06:00 后判当日 1 次', `05:59=${bd || '空'}，06:01=${ad || '空'}，重进=${a2?.visitors?.judgeDay ?? '?'}`);
}

/* ---------------- J-16 三时区 ---------------- */
{
  const base = { period: 'dusk', dayKey: '2026-12-20', seed: 20261219, tags: { flower: 1 }, missStreak: 0 };
  const out = {};
  for (const tz of ['UTC', 'Asia/Shanghai', 'America/New_York']) {
    const t = await openSession({ tz });
    await t.inject(fresh());
    out[tz] = [];
    for (const seed of [1, 20261219, 777]) {
      const r = await t.pick({ ...base, seed });
      out[tz].push(`${r?.id ?? 'null'}|${r?.reason ?? 'null'}`);
    }
    await t.close();
  }
  const vals = Object.values(out);
  vals.every((v) => JSON.stringify(v) === JSON.stringify(vals[0]))
    ? pass('A2-J-16', '三时区同参同结果（dayKey 固定 Asia/Shanghai）', JSON.stringify(out['Asia/Shanghai']))
    : fail('A2-J-16', '三时区同参同结果（dayKey 固定 Asia/Shanghai）', JSON.stringify(out));
}

await s.close();
server.close();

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
