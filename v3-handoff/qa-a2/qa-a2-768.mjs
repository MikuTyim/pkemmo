#!/usr/bin/env node
/** A2-R-04 第 12 条补充：768×1024 单点抽查（小院＋布置，无横向滚动、格宽 ≥44） */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d = '') => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const DEV = resolve(arg('dev', ''));
const OUT = resolve(arg('out', 'qa-shots/v3a/b11/r04-768'));
if (!existsSync(DEV)) process.exit(2);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const DIR = resolve(DEV, '..');
const server = createServer((req, res) => {
  const f = join(DIR, (req.url || '/').split('?')[0] === '/' ? 'index.html' : (req.url || '/').split('?')[0]);
  if (!existsSync(f) || statSync(f).isDirectory()) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const PORT = server.address().port;
const { newSave } = await import('file:///workspace/pkemmo-6yixyqrj/src/core/save.ts');
const save = newSave({ name: '苔团', species: 'bud', colorIndex: 0, appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 }, stats: { vigor: 10, wit: 10, bond: 20 }, now: Date.UTC(2026, 11, 19, 4) });
save.ui.guide = { step: 4, done: true, bought: true, viewed: true };

const cport = 9990 + Math.floor(Math.random() * 9);
const child = spawn(arg('chrome', '/opt/google/chrome/chrome'), ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${cport}`, `--user-data-dir=/tmp/qa-768-${cport}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 100; i += 1) { try { if ((await fetch(`http://127.0.0.1:${cport}/json/version`)).ok) break; } catch {} await sleep(120); }
const target = await (await fetch(`http://127.0.0.1:${cport}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok) => ws.addEventListener('open', ok, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.bad(new Error(m.error.message)) : p.ok(m.result); } });
const send = (method, params = {}) => new Promise((ok, bad) => { const n = ++id; pending.set(n, { ok, bad }); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 768, height: 1024, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('qishou.save.v3',${JSON.stringify(JSON.stringify(save))})}catch(e){}` });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?debug=1` });
await sleep(2200);
const clickText = async (t) => { const ok = await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes(${JSON.stringify(t)})); if(!b)return false; b.click(); return true; })()`); await sleep(700); return ok; };
await clickText('收下');
const home = await ev(`({ scrollW: document.documentElement.scrollWidth, iw: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 2 })`);
const p1 = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(join(OUT, '768-home.png'), Buffer.from(p1.data, 'base64'));
await clickText('布置');
const decor = await ev(`(() => { const cells=[...document.querySelectorAll('.decor-cell')].map(e=>e.getBoundingClientRect().width); return { cells: cells.length, min: cells.length?Math.min(...cells):0, scrollW: document.documentElement.scrollWidth, iw: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 2 }; })()`);
const p2 = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(join(OUT, '768-decor.png'), Buffer.from(p2.data, 'base64'));
const pass = !home.overflow && !decor.overflow && decor.cells > 0 && decor.min >= 44;
const report = { at: new Date().toISOString(), dev: DEV, viewport: '768×1024', home, decor, status: pass ? 'PASS' : 'FAIL' };
writeFileSync(join(OUT, 'r04-768.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
ws.close(); child.kill('SIGKILL'); server.close();
process.exit(pass ? 0 : 1);
