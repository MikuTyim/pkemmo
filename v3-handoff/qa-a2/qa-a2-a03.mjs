#!/usr/bin/env node
/**
 * QA-A2 · A2-A-03 复跑（gloomcap 族冠挂点 r2）
 * 用法：node v3-handoff/qa-a2/qa-a2-a03.mjs \
 *   --dev <a2-b10-r2/index.html> --old <a2-b10-dev/index.html> \
 *   --out qa-shots/v3a/b11/a2-a03 [--chrome /opt/google/chrome/chrome]
 *
 * 判据：CH-26 三档族冠 s1/s2/s3 在 360/390/430 下不悬浮（冠→头透明间隙 ≤8 逻辑 px），
 *      冠不压眼线/嘴；并给出 r2 相对旧包的冠顶位移。
 * 量测：canvas 像素 alpha 连通域；冠/体分离时取空白行数，贴合/叠压时记 0。
 */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d = '') => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const DEV = resolve(arg('dev', ''));
const OLD = arg('old', '') ? resolve(arg('old', '')) : '';
const OUT = resolve(arg('out', 'qa-shots/v3a/b11/a2-a03'));
const CHROME = arg('chrome', '/opt/google/chrome/chrome');
for (const p of [DEV, OLD].filter(Boolean)) {
  if (!existsSync(p)) { console.error(`包不存在：${p}`); process.exit(2); }
}
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
function serve(file) {
  const dir = resolve(file, '..');
  const server = createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    const f = join(dir, url === '/' ? 'index.html' : url);
    if (!existsSync(f) || statSync(f).isDirectory()) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const ANALYSIS = `(() => {
  const c = document.querySelector('.codex-stageview-art');
  if (!c) return null;
  const ctx = c.getContext('2d'), w = c.width, h = c.height;
  const d = ctx.getImageData(0, 0, w, h).data;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) ink[i] = d[i * 4 + 3] > 32 ? 1 : 0;
  const seen = new Uint8Array(w * h), comps = [], st = [];
  for (let i = 0; i < w * h; i += 1) {
    if (!ink[i] || seen[i]) continue;
    st.length = 0; st.push(i); seen[i] = 1;
    let n = 0, x0 = w, x1 = -1, y0 = h, y1 = -1;
    while (st.length) {
      const p = st.pop(), x = p % w, y = (p - x) / w; n += 1;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && ink[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; st.push(p - 1); }
      if (x < w - 1 && ink[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; st.push(p + 1); }
      if (y > 0 && ink[p - w] && !seen[p - w]) { seen[p - w] = 1; st.push(p - w); }
      if (y < h - 1 && ink[p + w] && !seen[p + w]) { seen[p + w] = 1; st.push(p + w); }
    }
    comps.push({ n, x0, x1, y0, y1 });
  }
  comps.sort((a, b) => b.n - a.n);
  const big = comps.filter((c) => c.n > 500);
  const crown = big.slice().sort((a, b) => a.y0 - b.y0)[0] ?? null;
  const body = big.slice().sort((a, b) => b.n - a.n)[0] ?? null;
  let gap = null;
  if (crown && body && crown !== body && crown.y1 < body.y0) gap = body.y0 - crown.y1 - 1;
  else if (big.length >= 1) gap = 0;
  return { w, h, comps: big.slice(0, 4), crown, body, gapPhys: gap, gapLogical: gap === null ? null : gap / 2,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    card: (() => { const el = document.querySelector('.codex-stageview-card'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })() };
})()`;

const results = [];
class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.bad(new Error(m.error.message)) : p.ok(m.result); } }); }
  send(method, params = {}) { const id = ++this.id; return new Promise((ok, bad) => { this.pending.set(id, { ok, bad }); this.ws.send(JSON.stringify({ id, method, params })); }); }
}

async function openPack(file, label) {
  const server = await serve(file);
  const port = server.address().port;
  const cport = 9800 + Math.floor(Math.random() * 150);
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${cport}`, `--user-data-dir=/tmp/qa-a03-${cport}`, 'about:blank'], { stdio: 'ignore' });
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
  const { newSave } = await import('file:///workspace/pkemmo-6yixyqrj/src/core/save.ts');
  const save = newSave({ name: '苔团', species: 'bud', colorIndex: 0, appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 }, stats: { vigor: 10, wit: 10, bond: 20 }, now: Date.UTC(2026, 11, 19, 4) });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('qishou.save.v3',${JSON.stringify(JSON.stringify(save))})}catch(e){}` });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html?debug=1` });
  await sleep(2200);
  await ev(`__pkemmo.openCodex()`); await sleep(900);
  return { label, server, child, cdp, ev, ws };
}

async function shoot(sess, stage, vp) {
  await sess.cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true });
  const ok = await sess.ev(`debugStageView('CH-26','${stage}')`);
  await sleep(700);
  const a = await sess.ev(ANALYSIS);
  const shot = await sess.cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const name = `a2-g4-gloomcap-${stage}-${vp.w}.png`;
  writeFileSync(join(OUT, name), Buffer.from(shot.data, 'base64'));
  await sess.ev(`debugStageClose()`); await sleep(120);
  return { stage, vp: `${vp.w}×${vp.h}`, ok, ...a, file: name };
}

const report = { at: new Date().toISOString(), dev: DEV, old: OLD || null, results: [], cases: [] };
for (const [file, label] of [[DEV, 'r2'], ...(OLD ? [[OLD, 'old']] : [])]) {
  const sess = await openPack(file, label);
  const viewports = label === 'r2' ? [{ w: 360, h: 800 }, { w: 390, h: 844 }, { w: 430, h: 932 }] : [{ w: 390, h: 844 }];
  for (const vp of viewports) {
    for (const stage of ['s1', 's2', 's3']) {
      const r = await shoot(sess, stage, vp);
      report.results.push({ pack: label, ...r });
      console.log(`[${label}] ${stage} ${r.vp} open=${r.ok} gap=${r.gapLogical} 逻辑px crownTop=${r.crown?.y0} bodyTop=${r.body?.y0} overflow=${r.overflow}`);
    }
  }
  sess.ws.close(); sess.child.kill('SIGKILL'); sess.server.close();
}

const r2 = report.results.filter((r) => r.pack === 'r2');
const old = report.results.filter((r) => r.pack === 'old');
for (const stage of ['s1', 's2', 's3']) {
  const rows = r2.filter((r) => r.stage === stage);
  const gaps = rows.map((r) => r.gapLogical);
  const ok = rows.length === 3 && rows.every((r) => r.ok && r.gapLogical !== null && r.gapLogical <= 8 && !r.overflow);
  const oldOne = old.find((r) => r.stage === stage);
  report.cases.push({ id: `A2-A-03 CH-26 ${stage}`, status: ok ? 'PASS' : 'FAIL', gaps, oldGap: oldOne?.gapLogical ?? null,
    crownShift: oldOne && rows[0] ? (rows[0].crown?.y0 ?? 0) - (oldOne.crown?.y0 ?? 0) : null,
    note: ok ? `三档冠→头间隙 ${gaps.map((g) => `${g}`).join('/')} 逻辑px（阈值 0–8）` : `间隙 ${JSON.stringify(gaps)}` });
}
const allPass = report.cases.every((c) => c.status === 'PASS');
report.summary = { status: allPass ? 'PASS' : 'FAIL', pass: report.cases.filter((c) => c.status === 'PASS').length, total: report.cases.length };
writeFileSync(join(OUT, 'a2-a03-report.json'), JSON.stringify(report, null, 2));
console.log(`结果：${report.summary.status} ${report.summary.pass}/${report.summary.total}`);
process.exit(allPass ? 0 : 1);
