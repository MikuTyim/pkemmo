#!/usr/bin/env node
/**
 * P1 回归：引导条三个按钮的命中实测（elementFromPoint + 点击后的状态变化）。
 * 产物：docs/v3/p1-guide-buttons.json 与 docs/v3/p1-guide-{360,390}.png
 * 用法：node scripts/verify-guide-buttons.mjs（需先 pnpm build && vite preview --port 5180）
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSave } from '../src/core/save.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/v3');
const ORIGIN = 'http://localhost:5180/?debug=1';
const PORT = 9344;
const CHROME = '/opt/google/chrome/chrome';

mkdirSync(OUT, { recursive: true });

const now = Date.now();
function makeSave(guide) {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now,
  });
  save.createdAt = now - 86_400_000;
  save.ui.guide = guide;
  save.ui.tips = ['TIP-1', 'TIP-2', 'TIP-3'];
  return save;
}

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/p1-guide-buttons',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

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

  const seed = async (guide) => {
    const save = makeSave(guide);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{localStorage.setItem('qishou.save.v3', ${JSON.stringify(
        JSON.stringify(save)
      )});}catch(e){}`,
    });
    await cdp.send('Page.reload');
    await sleep(1700);
  };

  const hitTest = async (selector) =>
    evaluate(`(() => {
      const btn = document.querySelector(${JSON.stringify(selector)});
      if (!btn) return { selector: ${JSON.stringify(selector)}, found: false };
      const rect = btn.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      return {
        selector: ${JSON.stringify(selector)},
        found: true,
        rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) },
        hitTag: hit ? hit.tagName : null,
        hitClass: hit ? hit.className : null,
        self: !!(hit && (hit === btn || btn.contains(hit))),
      };
    })()`);

  const clickAt = async (selector) =>
    evaluate(`(() => {
      const btn = document.querySelector(${JSON.stringify(selector)});
      if (!btn) return false;
      const rect = btn.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (hit && hit !== btn && !btn.contains(hit)) return false;
      btn.click();
      return true;
    })()`);

  const report = {};

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });

  // 1) 摸摸它：命中自身，点击后摸头计数 +1、引导进入第 2 步
  await seed({ step: 1, done: false, bought: false, viewed: false });
  report.primaryHit = await hitTest('.guide-bar .btn-primary');
  report.primaryClicked = await clickAt('.guide-bar .btn-primary');
  await sleep(500);
  report.afterTouch = await evaluate(`(() => {
    const s = window.__pkemmo.state();
    return { head: s.touch.counts.head, step: s.ui.guide.step, done: s.ui.guide.done };
  })()`);
  const { data: shot1 } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(resolve(OUT, 'p1-guide-390.png'), Buffer.from(shot1, 'base64'));

  // 2) 去日常：命中自身，点击后落到日常页
  await seed({ step: 2, done: false, bought: false, viewed: false });
  report.dailyHit = await hitTest('.guide-bar .btn-primary');
  report.dailyClicked = await clickAt('.guide-bar .btn-primary');
  await sleep(420);
  report.afterDaily = await evaluate(`(() => {
    const page = document.querySelector('.page-daily');
    return { active: !!page && page.classList.contains('is-active'), step: window.__pkemmo.state().ui.guide.step };
  })()`);

  // 3) 跳过：命中自身，点击后引导消失且落档
  await seed({ step: 1, done: false, bought: false, viewed: false });
  report.skipHit = await hitTest('.guide-bar .btn-ghost');
  report.skipClicked = await clickAt('.guide-bar .btn-ghost');
  await sleep(320);
  report.afterSkip = await evaluate(`(() => {
    const bar = document.querySelector('.guide-bar');
    return { hidden: bar.classList.contains('is-hidden'), done: window.__pkemmo.state().ui.guide.done };
  })()`);

  // 4) 360 档确认引导条不压梳毛/喂食/远行
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 360,
    height: 640,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await seed({ step: 1, done: false, bought: false, viewed: false });
  await evaluate(`document.querySelector('.dock-yard')?.click()`);
  await sleep(420);
  const { data: shot2 } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(resolve(OUT, 'p1-guide-360.png'), Buffer.from(shot2, 'base64'));
  report.layout360 = await evaluate(`(() => {
    const bar = document.querySelector('.guide-bar').getBoundingClientRect();
    const chips = [...document.querySelectorAll('.yard-actions .touch-chip, .yard-actions .yard-travel')].map((n) => {
      const r = n.getBoundingClientRect();
      return { cls: n.className, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    });
    const overlaps = chips.some((c) => !(c.x + c.w <= bar.x || c.x >= bar.x + bar.width || c.y + c.h <= bar.y || c.y >= bar.y + bar.height));
    return { bar: { x: Math.round(bar.x), y: Math.round(bar.y), w: Math.round(bar.width), h: Math.round(bar.height) }, chips, overlaps };
  })()`);

  writeFileSync(resolve(OUT, 'p1-guide-buttons.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  ws.close();
  chrome.kill('SIGTERM');
}

main().catch((error) => {
  chrome.kill('SIGTERM');
  console.error(error);
  process.exit(1);
});
