#!/usr/bin/env node
/**
 * B3 访客最小闭环证据：三档视口下拍「在场访客 / 图鉴访客 / 手帐访客条目 / 门口包裹」。
 * 产物：docs/v3/p09b3-<scene>-<width>.png 与 docs/v3/p09b3-state.json
 * 用法：node scripts/shots-b3.mjs（需先 pnpm build && vite preview --port 5180）
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSave } from '../src/core/save.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/v3');
const ORIGIN = 'http://localhost:5180/?debug=1';
const PORT = 9334;
const CHROME = '/opt/google/chrome/chrome';
const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

mkdirSync(OUT, { recursive: true });

const now = Date.now();
const save = newSave({
  name: '苔团',
  species: 'bud',
  colorIndex: 0,
  appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
  stats: { vigor: 10, wit: 10, bond: 20 },
  now,
});
save.createdAt = now - 3 * 86_400_000;
save.visitors.missStreak = 3;
save.visitors.judgeDay = '';

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/p09b3-chrome-shots',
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

  const seed = async () => {
    // 用 addScriptToEvaluateOnNewDocument 在新文档脚本前写入存档：
    // 直接 setItem 会被上一页 beforeunload 的立即落盘覆盖（实测会串档）
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{localStorage.setItem('qishou.save.v3', ${JSON.stringify(
        JSON.stringify(save)
      )});}catch(e){}`,
    });
    await cdp.send('Page.reload');
    await sleep(1800);
  };

  for (const viewport of VIEWPORTS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await seed();
    await sleep(900);
    await shot(`p09b3-yard-${viewport.width}.png`);

    await evaluate(`document.querySelector('.dock-codex')?.click()`);
    await sleep(320);
    await evaluate(`document.querySelector('.codex-chip[data-category="visitors"]')?.click()`);
    await sleep(320);
    await shot(`p09b3-codex-${viewport.width}.png`);

    await evaluate(`document.querySelector('.dock-journal')?.click()`);
    await sleep(320);
    await shot(`p09b3-journal-${viewport.width}.png`);

    await evaluate(`document.querySelector('.dock-yard')?.click()`);
    await sleep(260);
    await evaluate(`window.__pkemmo?.leaveVisitor()`);
    await sleep(360);
    await shot(`p09b3-gift-${viewport.width}.png`);
    await evaluate(`window.__pkemmo?.claimGift()`);
    await sleep(260);
  }

  const state = await evaluate(`localStorage.getItem('qishou.save.v3')`);
  writeFileSync(resolve(OUT, 'p09b3-state.json'), state ?? '{}');

  ws.close();
  chrome.kill('SIGTERM');
  console.log('shots:', VIEWPORTS.length * 4, '张，状态已写入 docs/v3/p09b3-state.json');
}

main().catch((error) => {
  chrome.kill('SIGTERM');
  console.error(error);
  process.exit(1);
});
