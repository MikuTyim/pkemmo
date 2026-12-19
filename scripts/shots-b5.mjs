#!/usr/bin/env node
/**
 * B5 设置与引导证据：三档视口拍「引导条 / 设置四分区 / G3 降级文案」。
 * 产物：docs/v3/p09b5-<scene>-<width>.png 与 docs/v3/p09b5-state.json
 * 用法：node scripts/shots-b5.mjs（需先 pnpm build && vite preview --port 5180）
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSave } from '../src/core/save.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/v3');
const ORIGIN = 'http://localhost:5180/?debug=1';
const PORT = 9342;
const CHROME = '/opt/google/chrome/chrome';
const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

mkdirSync(OUT, { recursive: true });

const now = Date.now();
const base = newSave({
  name: '苔团',
  species: 'bud',
  colorIndex: 0,
  appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
  stats: { vigor: 10, wit: 10, bond: 20 },
  now,
});
base.createdAt = now - 86_400_000;

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/p09b5-chrome-shots',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

async function waitEndpoint() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return;
    } catch {
      // 还没起来
    }
    await sleep(120);
  }
  throw new Error('chromium 调试端口未就绪');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (!msg.id) return;
      const task = this.pending.get(msg.id);
      if (!task) return;
      this.pending.delete(msg.id);
      if (msg.error) task.reject(new Error(msg.error.message));
      else task.resolve(msg.result);
    });
  }

  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((resolvePromise, reject) => {
      this.pending.set(id, { resolve: resolvePromise, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function main() {
  await waitEndpoint();
  const created = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(ORIGIN)}`, {
    method: 'PUT',
  });
  const target = await created.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    ws.addEventListener('open', done);
    ws.addEventListener('error', fail);
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const evaluate = async (expression) => {
    const result = await cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return result.result?.value;
  };

  const shot = async (name) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(resolve(OUT, name), Buffer.from(data, 'base64'));
  };

  const seed = async (save) => {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{localStorage.setItem('qishou.save.v3', ${JSON.stringify(
        JSON.stringify(save)
      )});}catch(e){}`,
    });
    await cdp.send('Page.reload');
    await sleep(1700);
  };

  for (const viewport of VIEWPORTS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await seed(base);
    await shot(`p09b5-guide-${viewport.width}.png`);
    await evaluate(`document.querySelector('.top-settings')?.click()`);
    await sleep(380);
    await shot(`p09b5-settings-${viewport.width}.png`);
    await evaluate(`document.querySelector('.modal-layer .btn-ghost')?.click()`);
    await sleep(200);
  }

  // G3 降级：余额 20 绒币，第 3 步应显示「打开商城看一件商品」
  const poor = JSON.parse(JSON.stringify(base));
  poor.wallet.coins = 20;
  poor.wallet.earnedTotal = 20;
  poor.ui.guide = { step: 3, done: false, bought: false, viewed: false };
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await seed(poor);
  await shot('p09b5-guide-browse-390.png');
  await evaluate(`document.querySelector('.guide-bar .btn-primary')?.click()`);
  await sleep(420);
  await shot('p09b5-shop-390.png');
  await evaluate(`document.querySelector('.shop-card')?.click()`);
  await sleep(520);
  await shot('p09b5-browse-done-390.png');

  const state = await evaluate(`localStorage.getItem('qishou.save.v3')`);
  writeFileSync(resolve(OUT, 'p09b5-state.json'), state ?? '{}');

  ws.close();
  chrome.kill('SIGTERM');
  console.log('shots ok，状态已写入 docs/v3/p09b5-state.json');
}

main().catch((error) => {
  chrome.kill('SIGTERM');
  console.error(error);
  process.exit(1);
});
