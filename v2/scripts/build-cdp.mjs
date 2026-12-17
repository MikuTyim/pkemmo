// C-03 建造系统验收：幽灵、校验提示、环境分、撤销、60 栋压力、截图与 JSON。
// 用法：先 `pnpm dev`（5180），再 `node scripts/build-cdp.mjs`

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../docs/shots');
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 5180);
const debugPort = Number(process.env.DEBUG_PORT ?? 9446);
const chromeBin = process.env.CHROME_BIN ?? '/opt/google/chrome/chrome';
const url = `http://${host}:${port}/v2/?dpr=2`;

const CHROME_FLAGS = [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--hide-scrollbars',
  '--mute-audio',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--window-size=390,844',
  '--force-device-scale-factor=1',
  `--remote-debugging-port=${debugPort}`,
];

async function waitForTarget(deadlineMs) {
  const until = Date.now() + deadlineMs;
  while (Date.now() < until) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch {
      // 尚未就绪
    }
    await sleep(300);
  }
  throw new Error('等待 Chrome 调试端口超时');
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve());
    ws.addEventListener('error', (e) => reject(new Error(`WebSocket 错误: ${e.message ?? ''}`)));
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      id += 1;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  return { ws, ready, send };
}

async function evaluateJson(send, expression) {
  const res = await send('Runtime.evaluate', {
    expression: `JSON.stringify(${expression})`,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) throw new Error(`页面求值异常: ${JSON.stringify(res.exceptionDetails)}`);
  return JSON.parse(res.result?.value ?? 'null');
}

async function evaluate(send, expression) {
  const res = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) throw new Error(`页面求值异常: ${JSON.stringify(res.exceptionDetails)}`);
  return res.result?.value;
}

async function waitFor(send, expression, timeoutMs = 60000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const ok = await evaluate(send, `Boolean(${expression})`).catch(() => false);
    if (ok) return;
    const title = await evaluate(send, 'document.title').catch(() => '');
    if (title === 'BENCH_UNSUPPORTED') {
      const reason = await evaluate(
        send,
        'document.querySelector(".unsupported-reason")?.textContent ?? document.body.innerText.slice(0, 300)',
      ).catch(() => '');
      throw new Error(`WebGL 能力门禁拦截：${reason}`);
    }
    if (title === 'MANIFEST_ASSET_MISSING') {
      const reason = await evaluate(
        send,
        'document.querySelector(".unsupported-reason")?.textContent ?? ""',
      ).catch(() => '');
      throw new Error(`manifest 资产校验失败：${reason}`);
    }
    await sleep(250);
  }
  throw new Error(`等待页面状态超时: ${expression}`);
}

async function capture(send, file) {
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
  });
  await writeFile(file, Buffer.from(shot.data, 'base64'), 'base64');
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const userDataDir = `/tmp/pkemmo-c03-${Date.now()}`;
  const child = spawn(chromeBin, [...CHROME_FLAGS, `--user-data-dir=${userDataDir}`, url], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (buf) => {
    const text = String(buf);
    if (/Uncaught|ERROR:.*GL|WebGL/.test(text)) process.stderr.write(`[chrome] ${text}`);
  });

  try {
    const target = await waitForTarget(30000);
    const { ws, ready, send } = connect(target.webSocketDebuggerUrl);
    await ready;
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'try{localStorage.clear()}catch(e){}',
    });
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await send('Page.navigate', { url });
    await waitFor(send, 'window.__v2 && window.__v2.firstInteractiveMs() > 0');

    const result = { conditions: { viewport: '390×844 @DPR2', url, commit: '' } };

    // 进入建造模式
    await evaluate(send, 'window.__v2.requestBuild(); true');
    await waitFor(send, 'document.querySelector(".build-panel.on")');
    result.panelOpened = true;
    // manifest 资产校验：启动预出的 atlas 帧必须覆盖 manifest 全部非 lazy 引用
    result.manifestAssets = await evaluateJson(send, 'window.__v2.manifestAssets()');

    // 幽灵：客栈，占地 + 入口箭头 + 匾额
    await evaluate(send, "window.__v2.buildSelect('inn'); true");
    await evaluate(send, 'window.__v2.buildMove(5, 5); true');
    await sleep(500);
    result.ghostInn = await evaluateJson(
      send,
      `({ ghost: window.__v2.buildState().ghost, items: window.__v2.buildGhostItems().length, panel: document.querySelector('.bp-status')?.textContent })`,
    );
    await capture(send, path.join(outDir, 'c03-01-ghost-inn.png'));

    // 确认 → 施工中 → 完工
    result.confirmInn = await evaluateJson(send, 'window.__v2.buildConfirm(false)');
    await sleep(300);
    result.constructing = await evaluateJson(
      send,
      'window.__v2.buildState().placements.filter(p => p.state === "constructing").length',
    );
    await capture(send, path.join(outDir, 'c03-02-constructing.png'));
    await sleep(4500);
    await evaluate(send, 'window.__v2.buildTick(); true');
    result.done = await evaluateJson(
      send,
      'window.__v2.buildState().placements.filter(p => p.state === "done").length',
    );

    // 4 个同套系景致 → 环境 +X
    for (const gx of [5, 6, 7, 8]) {
      await evaluate(send, `window.__v2.buildSelect('bamboo', 'decor'); window.__v2.buildMove(${gx}, 9); true`);
      await evaluate(send, 'window.__v2.buildConfirm(false); true');
    }
    await sleep(400);
    result.environment = await evaluateJson(
      send,
      `({ env: window.__v2.buildState().environment, text: document.querySelector('.bp-env')?.textContent, placeMs: window.__v2.buildState().lastPlaceMs })`,
    );
    await capture(send, path.join(outDir, 'c03-03-env.png'));

    // 契兽/居民自由站位：小数坐标、不吸附格
    await evaluate(
      send,
      'window.__v2.actorSelect(0); window.__v2.actorPlace(0, 9.37, 13.62); true',
    );
    await evaluate(send, 'document.querySelector(\'[data-tab="actor"]\').click(); true');
    await sleep(300);
    result.actorFree = await evaluateJson(
      send,
      `({ actors: window.__v2.actorState(), status: document.querySelector('.bp-status')?.textContent })`,
    );
    await capture(send, path.join(outDir, 'c03-06-actor-free.png'));

    // 入口未连路：只提示
    await evaluate(send, "window.__v2.buildSelect('lamp'); window.__v2.buildMove(5, 18); true");
    await sleep(300);
    result.entranceWarning = await evaluateJson(
      send,
      `({ warning: window.__v2.buildState().ghost?.validation.warning, ok: window.__v2.buildState().ghost?.validation.ok, status: document.querySelector('.bp-status')?.textContent })`,
    );
    await capture(send, path.join(outDir, 'c03-04-entrance-warning.png'));
    result.entranceConfirm = await evaluateJson(send, 'window.__v2.buildConfirm(false)');

    // 撤销：施工中 100%
    await evaluate(send, "window.__v2.buildSelect('lamp'); window.__v2.buildMove(3, 18); true");
    await evaluate(send, 'window.__v2.buildConfirm(false); true');
    result.undoConstructing = await evaluateJson(send, 'window.__v2.buildUndo()');

    // 撤销：完工 15s 内 80%
    await evaluate(send, "window.__v2.buildSelect('inn'); window.__v2.buildMove(12, 18); true");
    await evaluate(send, 'window.__v2.buildConfirm(false); true');
    await sleep(4500);
    await evaluate(send, 'window.__v2.buildTick(); true');
    result.undoDone = await evaluateJson(send, 'window.__v2.buildUndo()');
    result.afterUndo = await evaluateJson(send, 'window.__v2.buildState().resources');

    // 60 栋压力场景（桌面软件光栅，仅记录，不作 FPS 结论）
    await evaluate(send, 'window.__v2.buildStress(60); true');
    await sleep(1200);
    result.stress = await evaluateJson(
      send,
      `({ state: window.__v2.buildState(), summary: window.__v2.sceneSummary(), diag: window.__v2.diagnostics() })`,
    );
    await capture(send, path.join(outDir, 'c03-05-stress60.png'));

    const sha = await evaluate(send, 'document.title').catch(() => '');
    result.pageTitle = sha;
    await writeFile(
      path.join(outDir, 'c03-acceptance.json'),
      JSON.stringify(result, null, 2),
      'utf8',
    );
    process.stdout.write(
      `✓ C-03 验收：幽灵 ${result.ghostInn.ghost.validation.ok} · 环境 ${result.environment.env.e} · 入口提示 ${Boolean(result.entranceWarning.warning)} · 撤销 ${result.undoConstructing.rate}/${result.undoDone.rate} · manifest 缺失 ${result.manifestAssets.missing.length} · 角色自由站位 ${result.actorFree.actors.find((a) => a.id === 0)?.gx}\n`,
    );
    ws.close();
  } finally {
    child.kill('SIGTERM');
    await sleep(300);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
