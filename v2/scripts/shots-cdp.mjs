// C-02 交付物：三档 z 截图 + 建筑可辨像素实测 + 边界/交叉淡入/建造入口自测。
// 用法：先 `pnpm dev`（5180），再 `node scripts/shots-cdp.mjs`
// 输出：docs/shots/iso-z055.png、iso-z080.png、iso-z040.png、measurements.json

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../docs/shots');
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 5180);
const debugPort = Number(process.env.DEBUG_PORT ?? 9444);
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
      // Chrome 尚未就绪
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
  if (res.exceptionDetails) {
    throw new Error(`页面求值异常: ${JSON.stringify(res.exceptionDetails)}`);
  }
  return JSON.parse(res.result?.value ?? 'null');
}

async function evaluate(send, expression) {
  const res = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`页面求值异常: ${JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value;
}

async function waitFor(send, expression, timeoutMs = 30000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const ok = await evaluate(send, `Boolean(${expression})`).catch(() => false);
    if (ok) return;
    const title = await evaluate(send, 'document.title').catch(() => '');
    if (title === 'BENCH_UNSUPPORTED') {
      const text = await evaluate(send, 'document.body.innerText.slice(0, 400)').catch(() => '');
      throw new Error(`WebGL 能力门禁拦截：${text}`);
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
  const userDataDir = `/tmp/pkemmo-shots-${Date.now()}`;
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
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await send('Page.navigate', { url });
    await waitFor(send, 'window.__v2 && window.__v2.firstInteractiveMs() > 0', 60000);
    await sleep(600);

    const zooms = {};
    for (const z of [0.55, 0.8, 0.4]) {
      await evaluate(send, `window.__v2.setZoom(${z}); true`);
      await sleep(800);
      const tag = z.toFixed(2).replace('.', '');
      await capture(send, path.join(outDir, `iso-z${tag}.png`));
      zooms[String(z)] = await evaluateJson(
        send,
        `({ camera: window.__v2.cameraState(), mix: window.__v2.overviewMix(), measure: window.__v2.measure(), firstScreen: window.__v2.firstScreen(), diag: window.__v2.diagnostics() })`,
      );
      process.stdout.write(`✓ 截图 z=${z.toFixed(2)} → iso-z${tag}.png\n`);
    }

    // z=0.80 的可辨实测与首屏计数（上一步已在 0.40，这里重新定位）
    await evaluate(send, 'window.__v2.setZoom(0.8); true');
    await sleep(500);
    const at080 = await evaluateJson(
      send,
      `({ camera: window.__v2.cameraState(), mix: window.__v2.overviewMix(), measure: window.__v2.measure(0.8), firstScreen: window.__v2.firstScreen(), scene: window.__v2.sceneSummary(), diag: window.__v2.diagnostics() })`,
    );

    // 边界自测：4 档 z × 4 方向推极限
    const boundaryProbe = await evaluateJson(send, 'window.__v2.boundaryProbe()');

    // 150ms 证据：显式注入 dt 序列驱动 tick，不依赖 rAF 帧率
    const fadeReplay = await evaluateJson(send, 'window.__v2.replayFade([0, 75, 150, 300])');

    // 现场实例诊断：只记录 __fadeDebug（mix/elapsed/updates/rafFrames），不作为 150ms 计时证据
    await evaluate(send, 'window.__v2.setZoom(0.8); true');
    await sleep(400);
    const liveFade = [];
    await evaluate(send, 'window.__v2.setZoom(0.4); true');
    const t0 = Date.now();
    for (const at of [0, 150, 1200]) {
      const wait = at - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      liveFade.push({ atMs: Date.now() - t0, debug: await evaluateJson(send, 'window.__fadeDebug') });
    }

    // 建造入口：总览态触发，确认最终平滑回到 0.80 并解除只读
    await evaluate(send, 'window.__v2.setZoom(0.4); true');
    await sleep(500);
    const buildEntry = [];
    await evaluate(send, 'window.__v2.requestBuild(); true');
    const b0 = Date.now();
    for (let i = 0; i < 24; i += 1) {
      const state = await evaluateJson(
        send,
        `({ zoom: window.__v2.cameraState().zoom, readOnly: window.__v2.cameraState().readOnly, animating: window.__v2.cameraState().animating, mix: window.__v2.overviewMix() })`,
      );
      buildEntry.push({ atMs: Date.now() - b0, state });
      if (state.zoom >= 0.799 && !state.animating && state.mix.value <= 0.001) break;
      await sleep(400);
    }

    // D2 验收图：最远视野 z_min(0.40) + 夜间，验证背景是美术层而非兜底
    await evaluate(send, "window.__v2.setTimeOfDay('night'); true");
    await sleep(2600);
    await evaluate(send, 'window.__v2.setZoom(0.4); true');
    await sleep(1200);
    await capture(send, path.join(outDir, 'iso-z040-night.png'));
    const d2Night = await evaluateJson(
      send,
      `({ camera: window.__v2.cameraState(), time: window.__v2.timeState(), fade: window.__fadeDebug, mix: window.__v2.overviewMix(), diag: window.__v2.diagnostics() })`,
    );

    const payload = {
      capturedAt: new Date().toISOString(),
      conditions: {
        viewport: '390×844 @DPR2',
        renderer: at080.diag.info,
        url,
        note: 'headless Chrome + SwiftShader 软件 WebGL；截图 780×1688 像素',
        fadeEvidence: 'window.__v2.replayFade([0,75,150,300]) 注入 dt 驱动 tick；现场 liveFade 仅记录 __fadeDebug 计数',
      },
      zooms,
      at080,
      boundaryProbe,
      fadeReplay,
      liveFade,
      buildEntry,
      d2Night,
      nightShot: 'docs/shots/iso-z040-night.png',
    };
    await writeFile(path.join(outDir, 'measurements.json'), JSON.stringify(payload, null, 2), 'utf8');
    process.stdout.write('✓ 实测数据 → docs/shots/measurements.json\n');
    ws.close();
  } finally {
    child.kill('SIGTERM');
    await sleep(300);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
