#!/usr/bin/env node
/**
 * B4 成就与印记证据：三档视口下拍「图鉴契兽卡印记 / 成就 12 条 / 详情印记行 / 手帐印记」。
 * 产物：docs/v3/p09b4-<scene>-<width>.png 与 docs/v3/p09b4-state.json
 * 用法：node scripts/shots-b4.mjs（需先 pnpm build && vite preview --port 5180）
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSave } from '../src/core/save.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/v3');
const ORIGIN = 'http://localhost:5180/?debug=1';
const PORT = 9341;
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
save.wardrobe.owned = ['DR-01'];
save.wardrobe.slots.head = 'DR-01';
save.codex.creatures.push('CH-02');
save.codex.visitors = ['VS-01'];
save.journal = [
  {
    id: 'JN-visitor-1',
    dayKey: save.dayKey,
    seed: 20261219,
    weather: 'sunny',
    lines: ['苔苔在门口停下，先看了看地面。'],
    visitorIds: ['VS-01'],
    gains: [],
    stickerId: null,
    note: '苔苔在门口停下，先看了看地面。',
    createdAt: now - 2000,
  },
  {
    id: 'JN-adventure-1',
    dayKey: save.dayKey,
    seed: 20261219,
    weather: 'sunny',
    lines: ['它从外面回来了，带了一身风和一点东西。'],
    visitorIds: [],
    gains: [],
    stickerId: null,
    note: '它从外面回来了，带了一身风和一点东西。',
    createdAt: now - 1000,
  },
];

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/p09b4-chrome-shots',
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

    await evaluate(`document.querySelector('.dock-codex')?.click()`);
    await sleep(360);
    await shot(`p09b4-creatures-${viewport.width}.png`);

    await evaluate(`document.querySelector('.codex-chip[data-category="achievements"]')?.click()`);
    await sleep(360);
    await shot(`p09b4-achievements-${viewport.width}.png`);

    if (viewport.width === 390) {
      await evaluate(`document.querySelector('.codex-chip[data-category="creatures"]')?.click()`);
      await sleep(300);
      await evaluate(`document.querySelector('.codex-card.creature-card.is-owned')?.click()`);
      await sleep(420);
      await shot('p09b4-detail-390.png');
      await evaluate(`document.querySelector('.codex-detail-close')?.click()`);
      await sleep(200);
      await evaluate(`document.querySelector('.dock-journal')?.click()`);
      await sleep(320);
      await shot('p09b4-journal-390.png');
      await evaluate(`document.querySelector('.dock-codex')?.click()`);
      await sleep(260);
      await evaluate(`document.querySelector('.codex-chip[data-category="achievements"]')?.click()`);
      await sleep(220);
    }
  }

  const state = await evaluate(`localStorage.getItem('qishou.save.v3')`);
  writeFileSync(resolve(OUT, 'p09b4-state.json'), state ?? '{}');

  ws.close();
  chrome.kill('SIGTERM');
  console.log('shots ok，状态已写入 docs/v3/p09b4-state.json');
}

main().catch((error) => {
  chrome.kill('SIGTERM');
  console.error(error);
  process.exit(1);
});
