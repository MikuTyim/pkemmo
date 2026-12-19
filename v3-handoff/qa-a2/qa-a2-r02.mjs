#!/usr/bin/env node
/**
 * QA-A2 · A2-R-02 人工 30–33 屏三档截图（r2）
 * 用法：node v3-handoff/qa-a2/qa-a2-r02.mjs --dev <a2-b10-r2/index.html> --out qa-shots/v3a/b11/a2-g5-shots [--chrome ...]
 *
 * 11 个状态 × 3 档 = 33 屏；每屏记录横向溢出与主容器截断探针，截图落盘。
 * 状态：小院/每日/图鉴/图鉴二级/换装/商城/手帐/相册/布置/设置/创建 S1。
 */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d = '') => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const DEV = resolve(arg('dev', ''));
const OUT = resolve(arg('out', 'qa-shots/v3a/b11/a2-g5-shots'));
const CHROME = arg('chrome', '/opt/google/chrome/chrome');
if (!DEV || !existsSync(DEV)) { console.error('缺少 --dev <index.html>'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const DIR = resolve(DEV, '..');
const server = createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  const f = join(DIR, url === '/' ? 'index.html' : url);
  if (!existsSync(f) || statSync(f).isDirectory()) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const PORT = server.address().port;

const { newSave } = await import('file:///workspace/pkemmo-6yixyqrj/src/core/save.ts');
const NOW = Date.UTC(2026, 11, 19, 4);
const base = newSave({
  name: '苔团', species: 'bud', colorIndex: 0,
  appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
  stats: { vigor: 10, wit: 10, bond: 20 }, now: NOW,
});
base.createdAt = NOW; base.lastSeenAt = NOW;
base.ui.guide = { step: 4, done: true, bought: true, viewed: true };
base.codex.creatures = Array.from({ length: 30 }, (_, i) => `CH-${String(i + 1).padStart(2, '0')}`);
base.beast.visits = Object.fromEntries(base.codex.creatures.map((id) => [id, 2]));
base.beast.lastVisitDay = Object.fromEntries(base.codex.creatures.map((id, i) => [id, `2026-12-${String(10 + (i % 9)).padStart(2, '0')}`]));
base.homestead.placed = Array.from({ length: 8 }, (_, i) => ({
  id: `P-${i}`, furnitureId: 'FU-01', x: 0, y: 0, cx: i % 6, cy: Math.floor(i / 6), rot: i % 2 ? 90 : 0, layer: 0, color: i,
}));
const slots8 = base.homestead.placed.map((p) => ({ furnitureId: p.furnitureId, cx: p.cx, cy: p.cy, rot: p.rot, color: p.color }));
base.album = {
  entries: Array.from({ length: 12 }, (_, i) => ({
    id: `beast:CH-04:2026-12-${String(19 - (i % 9)).padStart(2, '0')}:${i}`,
    subjectId: 'CH-04', subjectKind: 'beast', dayKey: `2026-12-${String(19 - (i % 9)).padStart(2, '0')}`,
    at: NOW - i * 3600000, slots: i === 0 ? slots8 : slots8.slice(0, i % 8),
  })),
};

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.bad(new Error(m.error.message)) : p.ok(m.result); } }); }
  send(method, params = {}) { const id = ++this.id; return new Promise((ok, bad) => { this.pending.set(id, { ok, bad }); this.ws.send(JSON.stringify({ id, method, params })); }); }
}

const cport = 9900 + Math.floor(Math.random() * 90);
const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${cport}`, `--user-data-dir=/tmp/qa-r02-${cport}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 100; i += 1) { try { if ((await fetch(`http://127.0.0.1:${cport}/json/version`)).ok) break; } catch {} await sleep(120); }
const target = await (await fetch(`http://127.0.0.1:${cport}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok) => ws.addEventListener('open', ok, { once: true }));
const cdp = new Cdp(ws);
await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
const ev = async (expression) => {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

const PROBE = `(() => {
  const iw = window.innerWidth, ih = window.innerHeight;
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (r.right > iw + 2 || r.left < -2) {
      let scrollable = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (/(auto|scroll)/.test(ps.overflowX) && p.scrollWidth > p.clientWidth + 1) { scrollable = true; break; }
      }
      if (scrollable) continue;
      const id = el.id ? '#' + el.id : '.' + String(el.className || el.tagName).trim().split(/\\s+/).slice(0, 2).join('.');
      bad.push({ sel: id, left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
    }
  }
  const main = document.querySelector('.page-host, .page.is-active, .app-shell');
  return { iw, ih, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
    bad: bad.slice(0, 6), main: main ? { cw: main.clientWidth, sw: main.scrollWidth } : null };
})()`;

const clickSel = async (sel) => { const ok = await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`); await sleep(700); return ok; };
const clickText = async (text) => { const ok = await ev(`(() => { const el = [...document.querySelectorAll('button')].find((b) => b.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`); await sleep(700); return ok; };
const shot = async (name) => {
  const probe = await ev(PROBE);
  const png = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, 'base64'));
  return { name, ...probe };
};

const report = { at: new Date().toISOString(), dev: DEV, viewports: [], screens: 0, failures: [] };
let injectId = '';
for (const vp of [{ w: 360, h: 800 }, { w: 390, h: 844 }, { w: 430, h: 932 }]) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true });
  if (injectId) { await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injectId }); injectId = ''; }
  const inject = `try{if(!sessionStorage.getItem('qa-no-seed'))localStorage.setItem('qishou.save.v3',${JSON.stringify(JSON.stringify(base))})}catch(e){}`;
  injectId = (await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: inject })).identifier;
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?debug=1` });
  await sleep(2200);
  await clickText('收下');
  await clickText('跳过');
  await sleep(500);
  const rows = [];
  await ev(`window.debugArriveBeast && window.debugArriveBeast('CH-26')`);
  await sleep(500);
  rows.push(await shot(`${vp.w}-01-yard`));
  await clickSel('.dock-daily'); rows.push(await shot(`${vp.w}-02-daily`));
  await clickSel('.dock-codex'); rows.push(await shot(`${vp.w}-03-codex`));
  const card = await ev(`(() => { const c = document.querySelector('.codex-card.is-owned'); if (!c) return false; c.click(); return true; })()`);
  await sleep(700); rows.push(await shot(`${vp.w}-04-codex-detail`));
  if (!card) report.failures.push(`${vp.w} codex detail 未打开`);
  await clickSel('.codex-detail-close');
  await clickSel('.dock-dress'); rows.push(await shot(`${vp.w}-05-dress`));
  const shop = await clickText('去商城'); rows.push(await shot(`${vp.w}-06-shop`));
  if (!shop) report.failures.push(`${vp.w} 商城未打开`);
  await clickSel('.dock-journal'); rows.push(await shot(`${vp.w}-07-journal`));
  const album = await clickText('相册'); rows.push(await shot(`${vp.w}-08-album`));
  if (!album) report.failures.push(`${vp.w} 相册未打开`);
  await clickSel('.dock-yard'); await clickText('布置'); rows.push(await shot(`${vp.w}-09-decor`));
  await clickSel('.dock-yard'); await clickSel('.top-settings'); rows.push(await shot(`${vp.w}-10-settings`));
  // 创建 S1：切到 localhost（不同 origin，干净 localStorage），并停止存档注入
  if (injectId) { await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injectId }); injectId = ''; }
  await cdp.send('Page.navigate', { url: `http://localhost:${PORT}/index.html` });
  await sleep(2000);
  rows.push(await shot(`${vp.w}-11-create-s1`));
  for (const r of rows) {
    report.screens += 1;
    if (r.scrollW > r.iw + 2 || r.bad.length > 0 || (r.main && r.main.sw > r.main.cw + 2)) {
      report.failures.push(`${r.name} 溢出 scrollW=${r.scrollW}/${r.iw} bad=${JSON.stringify(r.bad)} main=${JSON.stringify(r.main)}`);
    }
  }
  report.viewports.push({ viewport: `${vp.w}×${vp.h}`, rows });
}
report.summary = { screens: report.screens, failures: report.failures.length, status: report.screens >= 30 && report.failures.length === 0 ? 'PASS' : 'FAIL' };
writeFileSync(join(OUT, 'a2-r02-report.json'), JSON.stringify(report, null, 2));
console.log(`截图 ${report.screens} 张；溢出/失败 ${report.failures.length} 条`);
for (const f of report.failures.slice(0, 10)) console.log(' -', f);
console.log(`结果：${report.summary.status}`);
ws.close(); child.kill('SIGKILL'); server.close();
process.exit(report.summary.status === 'PASS' ? 0 : 1);
