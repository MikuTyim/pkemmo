#!/usr/bin/env node
/**
 * QA-A2 批次 9 prod 运行时复核（相册序列化＋开页）
 * 用法：node v3-handoff/qa-a2/qa-a2-prod.mjs --prod <v3-build/index.html> --out qa-shots/v3a/a2-g3-prod
 *
 * prod 无 ?debug 钩子（P-11 §13），全程走 UI：注入存档→点「合影」5 次→读 localStorage→手帐→相册。
 * 只判 prod 自身读到的存档与 DOM，不复用 dev 结论。
 */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const arg = (n, d = '') => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const PROD = resolve(arg('prod', ''));
const OUT = resolve(arg('out', 'qa-shots/v3a/a2-g3-prod'));
const CHROME = arg('chrome', '/opt/google/chrome/chrome');
if (!PROD || !existsSync(PROD)) { console.error('缺少 --prod <v3-build/index.html>'); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400000;
const cst = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h - 8, mi, 0);
const T = cst(2026, 12, 19, 10, 0);
const dayKeyOf = (ms) => new Date(ms + 2 * 3600e3).toISOString().slice(0, 10);

const mod = await import(pathToFileURL(resolve('src/core/save.ts')).href);
const sv = mod.newSave({
  name: '苔团', species: 'bud', colorIndex: 0,
  appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
  stats: { vigor: 10, wit: 10, bond: 20 }, now: T,
});
sv.createdAt = T - 10 * DAY; sv.dayKey = dayKeyOf(T); sv.lastSeenAt = T;
const slots8 = Array.from({ length: 8 }, (_, i) => ({ furnitureId: `FU-${String(i + 1).padStart(2, '0')}`, cx: i % 6, cy: Math.floor(i / 6), rot: 0, color: i }));
sv.album = { entries: Array.from({ length: 30 }, (_, k) => ({
  id: `e${String(k + 1).padStart(2, '0')}`, subjectId: `CH-${String((k % 30) + 1).padStart(2, '0')}`,
  subjectKind: 'beast', dayKey: dayKeyOf(T - (k + 1) * DAY), at: T - (k + 1) * DAY,
  slots: k === 0 ? slots8 : [],
})) };
sv.beast = { lastJudgeDayKey: dayKeyOf(T), lastPick: null, missStreak: 0, lastBeastId: null, visits: { 'CH-01': 2 }, lastVisitDay: {}, current: { id: 'CH-01', arrivedAt: T, interacted: false } };
sv.visitors = { ...sv.visitors, judgeDay: dayKeyOf(T), current: null };
sv.codex = { ...sv.codex, creatures: ['CH-01', 'CH-06', 'CH-11'] };
sv.homestead = { ...sv.homestead, placed: Array.from({ length: 8 }, (_, i) => ({
  id: `p${i + 1}`, furnitureId: `FU-${String(i + 1).padStart(2, '0')}`, cx: i % 6, cy: Math.floor(i / 6) + 1,
  rot: 0, x: 100 + i * 10, y: 200 + i * 10, color: i,
})), owned: Array.from({ length: 8 }, (_, i) => `FU-${String(i + 1).padStart(2, '0')}`) };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  const f = join(PROD, '..', url === '/' ? 'index.html' : url);
  if (!existsSync(f) || statSync(f).isDirectory()) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
const port = 5500 + Math.floor(Math.random() * 300);
await new Promise((ok) => server.listen(port, '127.0.0.1', ok));

const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=9850', '--user-data-dir=/tmp/qa-a2-prod', 'about:blank'], { stdio: 'ignore', env: { ...process.env, TZ: 'Asia/Shanghai' } });
let wsUrl = '';
for (let i = 0; i < 100 && !wsUrl; i += 1) {
  try { const l = await (await fetch('http://127.0.0.1:9850/json')).json(); wsUrl = l.find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* 等 Chrome */ }
  if (!wsUrl) await sleep(120);
}
const ws = new WebSocket(wsUrl);
await new Promise((ok, bad) => { ws.addEventListener('open', ok); ws.addEventListener('error', bad); });
let id = 0; const pend = new Map();
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pend.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `Date.now = () => ${T};` });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('qishou.save.v3', ${JSON.stringify(JSON.stringify(sv))});}catch(e){}` });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html#yard` });
await sleep(2500);
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
const dismiss = async () => {
  await ev(`(() => { for (const b of document.querySelectorAll('button')) { if (['收下','跳过','知道了','关闭','继续','开始'].includes((b.textContent||'').trim())) { try { b.click(); } catch(e){} } } return 1; })()`);
  await sleep(150);
};
await dismiss();

const results = [];
const record = (id, title, ok, reason, detail = {}) => {
  results.push({ id, title, status: ok ? 'PASS' : 'FAIL', reason, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} ${title} · ${reason}`);
};

// ① 合影 ×5（幂等）
const clicked = await ev(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === '合影');
  if (!b) return 'no-button';
  for (let i = 0; i < 5; i += 1) b.click();
  return 'ok';
})()`);
await sleep(600);
const save1 = JSON.parse(await ev(`localStorage.getItem('qishou.save.v3')`) || 'null');
const album = save1?.album ?? { entries: [] };
const entry = (album.entries ?? []).find((e) => (e.slots ?? []).length === 8) ?? album.entries?.[0] ?? null;
const keys = ['furnitureId', 'cx', 'cy', 'rot', 'color'];
const json = JSON.stringify(album);
const slotOk = !!entry && entry.slots.length === 8 && entry.slots.every((s) => keys.every((k) => k in s));
record('A2-B-11P', 'prod 合影幂等（满 30 连点 5 次仍 1 条新增）',
  clicked === 'ok' && album.entries?.length === 30 && save1?.touch?.counts?.photo === 1 && !album.entries.some((e) => e.id === 'e30'),
  `按钮=${clicked} 条目=${album.entries?.length} photo=${save1?.touch?.counts?.photo} e30 已淘汰=${!album.entries.some((e) => e.id === 'e30')}`);
record('A2-B-02P', 'prod 相册序列化无 data:image、单条 8 槽＋主色',
  album.entries?.length === 30 && !json.includes('data:image') && slotOk,
  `条目 ${entry ? JSON.stringify(entry).length : 0} B；data:image=${json.includes('data:image') ? 1 : 0}；8 槽=${slotOk}；槽数样本 ${JSON.stringify((album.entries ?? []).slice(0, 4).map((e) => e.slots?.length ?? -1))}；placed=${save1?.homestead?.placed?.length ?? -1}`,
  { keys: entry ? Object.keys(entry) : [], slotLens: (album.entries ?? []).slice(0, 4).map((e) => e.slots?.length ?? -1), placed: save1?.homestead?.placed?.length });

// ② 手帐 → 相册，量开页
await ev(`(() => { const n = [...document.querySelectorAll('button,a,[role=button]')].find((x) => (x.textContent||'').trim() === '手帐'); n?.click(); return !!n; })()`);
await sleep(500);
await dismiss();
const opened = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent||'').trim() === '相册'); if (!b) return false; b.click(); return true; })()`);
await sleep(400);
const m = JSON.parse(await ev(`(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const el = document.querySelector('.page-album');
  const cards = el ? [...el.querySelectorAll('.album-card')] : [];
  const c = el?.querySelector('canvas.album-thumb');
  return JSON.stringify({ cards: cards.length, thumbs: el?.querySelectorAll('canvas.album-thumb').length ?? 0,
    renderMs: Number(el?.dataset.renderMs ?? NaN), w: c?.width, h: c?.height, sw: c?.style.width, sh: c?.style.height,
    imgs: el?.querySelectorAll('img').length ?? 0, head: (el?.querySelector('.album-count')?.textContent || '').trim() });
})()`) || '{}');
writeFileSync(join(OUT, 'prod-album-390.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
record('A2-B-04P', 'prod 相册开页 ≤250ms、30 条可读、缩略图独立尺寸',
  opened === true && m.cards === 30 && m.renderMs <= 250 && m.w === 192 && m.sw === '96px' && m.imgs === 0,
  `开页=${opened} 卡片=${m.cards} 渲染=${m.renderMs}ms 缩略图=${m.w}×${m.h}/${m.sw} 计数「${m.head}」`, m);

const report = { at: new Date().toISOString(), prod: PROD, bytes: statSync(PROD).size, status: results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {}), results };
writeFileSync(join(OUT, 'a2-prod-report.json'), JSON.stringify(report, null, 2));
console.log(`汇总：${JSON.stringify(report.status)} → ${join(OUT, 'a2-prod-report.json')}`);
try { child.kill(); } catch { /* ignore */ }
server.close();
process.exit(0);
