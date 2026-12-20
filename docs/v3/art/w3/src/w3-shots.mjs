#!/usr/bin/env node
/**
 * W3 场景层三档实机截图（QA 注入，不改 src）。
 * 用法：先 `python3 -m http.server 5180`（仓库根），再 `node docs/v3/art/w3/src/w3-shots.mjs`。
 * 依赖：本机 Chrome + dist-single/index.html；无新增 npm 依赖。
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = '/opt/google/chrome/chrome';
const PORT = 9335;
const BASE = 'http://localhost:5180';
const GAME = `${BASE}/dist-single/index.html`;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const OUT = resolve(ROOT, 'docs/v3/art/w3/shots');
mkdirSync(OUT, { recursive: true });
const saveObj = JSON.parse(readFileSync(resolve(ROOT, 'docs/v3/a1b4-decor-state.json'), 'utf8'));
saveObj.lastSeenAt = Date.now();
saveObj.dayKey = '2026-12-20';
saveObj.offline = { lastLeftAt: Date.now(), events: [] };
const save = JSON.stringify(saveObj);
const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/w3-shots-chrome', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitEndpoint() {
  for (let i = 0; i < 100; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return; } catch {}
    await sleep(120);
  }
  throw new Error('chromium 调试端口未就绪');
}
class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data); if (!m.id) return;
      const t = this.pending.get(m.id); if (!t) return;
      this.pending.delete(m.id);
      if (m.error) t.reject(new Error(m.error.message)); else t.resolve(m.result);
    });
  }
  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((res, rej) => { this.pending.set(id, { resolve: res, reject: rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
}

await waitEndpoint();
const created = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
const target = await created.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
const cdp = new Cdp(ws);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
const ev = async (expression) => (await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

for (const vp of VIEWPORTS) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: true,
  });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try{localStorage.setItem('qishou.save.v3', ${JSON.stringify(save)});}catch(e){}`,
  });
  await cdp.send('Page.navigate', { url: GAME });
  await sleep(2000);
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('跳过'))?.click()`);
  await sleep(400);

  const inject = `
  (async () => {
    if (window.__w3 && window.__w3.ready) return 'ready';
    const manifest = await (await fetch('${BASE}/public/art/v3/scene/manifest.json')).json();
    const imgs = await Promise.all(manifest.layers.map(async (e) => {
      const im = new Image();
      im.src = '${BASE}/public/' + e.file;
      await im.decode();
      return { e, im };
    }));
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    window.__w3 = { ready: true, draws: 0, err: null, scale: 0, layout: null, first: true };
    function resetFrame() { window.__w3.first = true; requestAnimationFrame(resetFrame); }
    requestAnimationFrame(resetFrame);
    window.__w3HideRings = false;
    const origStroke = CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke = function (...a) {
      const st = String(this.strokeStyle).replace(/\s/g, '');
      if (window.__w3HideRings && (st === 'rgba(43,42,40,0.12)' || st === 'rgba(43,42,40,0.09)')) return;
      return origStroke.apply(this, a);
    };
    CanvasRenderingContext2D.prototype.drawImage = function (...a) {
      const ret = orig.apply(this, a);
      try {
        const c = this.canvas;
        if (!c || c.id !== 'stage' || a.length !== 5 || !window.__w3.first) return ret;
        const t = this.getTransform();
        if (Math.abs(a[3] * t.a - c.width) > 2 || Math.abs(a[4] * t.d - c.height) > 2) return ret;
        // 只认每帧第一张全屏底图（纸纹），不覆盖后面的院子合成层
        window.__w3.first = false;
        const cw = c.clientWidth || c.width / 2;
        const ch = c.clientHeight || c.height / 2;
        const cell = Math.floor((cw - 12 * 2 - 4 * 5) / 6);
        const gridW = cell * 6 + 4 * 5;
        const gridBottom = Math.min(ch * 0.8, ch - cw * 0.02);
        const scale = gridW / 362;
        const ox = 12 - 12 * scale;
        const oy = gridBottom - 676 * scale;
        this.save();
        this.globalAlpha = 1;
        this.globalCompositeOperation = 'source-over';
        for (const { e, im } of imgs) {
          this.drawImage(im, ox + e.canvas.x * scale, oy + e.canvas.y * scale, e.canvas.w * scale, e.canvas.h * scale);
        }
        this.restore();
        window.__w3.draws += 1;
        window.__w3.scale = scale;
        window.__w3.layout = { cw, ch, cell, gridW, gridBottom, ox, oy };
      } catch (err) { window.__w3.err = String(err); }
      return ret;
    };
    return 'injected';
  })()`;
  console.log(vp.width, 'inject', await ev(inject));
  for (let i = 0; i < 30; i += 1) {
    if (await ev('window.__w3?.draws > 0')) break;
    await sleep(100);
  }
  await sleep(500);
  console.log(vp.width, 'draws', await ev('window.__w3?.draws'), 'err', await ev('window.__w3?.err'), 'layout', JSON.stringify(await ev('window.__w3?.layout')));
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const file = resolve(OUT, `yard-w3-${vp.width}x${vp.height}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  // 纯画布截图：不含 DOM HUD；临时隐藏旧地环（正式接入建议移除/降到 4%）
  await ev('window.__w3HideRings = true');
  // 触发一次 relayout，尝试让缓存中的旧地环重建
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width + 1, height: vp.height, deviceScaleFactor: 2, mobile: true });
  await sleep(200);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: true });
  await sleep(450);
  const dataUrl = await ev('document.querySelector("#stage").toDataURL("image/png")');
  await ev('window.__w3HideRings = false');
  if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/png;base64,')) {
    writeFileSync(resolve(OUT, `yard-w3-${vp.width}x${vp.height}-canvas.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
  console.log('shot', file);
}

ws.close();
chrome.kill('SIGTERM');
