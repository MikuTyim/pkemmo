// A-05 / A-04b 接入取证：前后截图、领扣四档实测、A-04b 30 件、draw call 复测。
// 用法：先 `pnpm dev`（5180），再 `node scripts/a05-a04b-shots.mjs`
// 输出：docs/shots/a05a04b-before.png、a05a04b-after.png、a05a04b-costume.png、
//       a05a04b-decor.png、a05a04b-decor-off.png、a05a04b-runtime.json

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../docs/shots');
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 5180);
const debugPort = Number(process.env.DEBUG_PORT ?? 9455);
const chromeBin = process.env.CHROME_BIN ?? '/opt/google/chrome/chrome';

const CHROME_FLAGS = [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--enable-precise-memory-info',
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

async function evaluateJson(send, expression) {
  const raw = await evaluate(send, `(async () => JSON.stringify(await (${expression})))()`);
  return JSON.parse(raw ?? 'null');
}

async function waitFor(send, expression, timeoutMs = 60000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const ok = await evaluate(send, `Boolean(${expression})`).catch(() => false);
    if (ok) return;
    const title = await evaluate(send, 'document.title').catch(() => '');
    if (title === 'BENCH_UNSUPPORTED' || title === 'MANIFEST_ASSET_MISSING') {
      const text = await evaluate(send, 'document.body.innerText.slice(0, 500)').catch(() => '');
      throw new Error(`启动失败 ${title}: ${text}`);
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

async function navigate(send, url) {
  await send('Page.navigate', { url });
  await waitFor(send, 'window.__v2 && window.__v2.firstInteractiveMs() > 0', 90000);
  await sleep(900);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const userDataDir = `/tmp/pkemmo-a05a04b-${Date.now()}`;
  const beforeUrl = `http://${host}:${port}/v2/?dpr=2&wear=0`;
  const afterUrl = `http://${host}:${port}/v2/?dpr=2`;
  const child = spawn(chromeBin, [...CHROME_FLAGS, `--user-data-dir=${userDataDir}`, beforeUrl], {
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

    // ---- 接入前：?wear=0，保留 19 层素体路径
    await navigate(send, beforeUrl);
    await evaluate(send, 'window.__v2.setCamera(0, 420, 0.55); true');
    await sleep(900);
    await capture(send, path.join(outDir, 'a05a04b-before.png'));
    const before = await evaluateJson(
      send,
      '({ diag: window.__v2.diagnostics(), assets: window.__v2.manifestAssets(), costume: window.__v2.costumeState(), decor: window.__v2.decorState() })',
    );
    process.stdout.write('✓ 接入前截图 → a05a04b-before.png\n');

    // ---- 接入后：先在无装饰遮挡的空地拍换装特写，再铺 A-04b 30 件
    await navigate(send, afterUrl);
    const actors = await evaluateJson(send, 'window.__v2.actorState()');
    const a0 = actors[0];
    await evaluate(send, 'window.__v2.actorPlace(0, 15, 18); true');
    await evaluate(send, 'window.__v2.setCamera(-48, 220, 1.4); true');
    await sleep(900);
    await capture(send, path.join(outDir, 'a05a04b-costume.png'));
    await evaluate(send, `window.__v2.actorPlace(0, ${a0.gx}, ${a0.gy}); true`);
    process.stdout.write('✓ 换装特写 → a05a04b-costume.png\n');

    // ---- 8 变体逐一切换 + 领扣四档实测
    const variantLoad = [];
    for (const v of ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8']) {
      const ok = await evaluate(send, `window.__v2.setCostumeVariant('${v}')`);
      variantLoad.push({ variant: v, ok: ok === true });
    }
    await evaluate(send, "window.__v2.setCostumeVariant('v4'); true");
    await evaluate(send, "window.__v2.setCollarState('collarClasp'); true");
    const collarMeasurement = await evaluateJson(send, 'window.__v2.collarMeasure()');
    const collar = Object.fromEntries(
      collarMeasurement.states.map((s) => [s.key, collarMeasurement]),
    );
    process.stdout.write(
      `✓ 领扣四档：${collarMeasurement.states
        .map((s) => `${s.key}=${s.opaquePx}`)
        .join(' / ')}（${collarMeasurement.verdict}）\n`,
    );

    const placed = await evaluate(send, 'window.__v2.decorShowcase()');
    await evaluate(send, 'window.__v2.setCamera(0, 420, 0.55); true');
    await sleep(1200);
    await capture(send, path.join(outDir, 'a05a04b-after.png'));
    const after = await evaluateJson(
      send,
      '({ diag: window.__v2.diagnostics(), assets: window.__v2.manifestAssets(), costume: window.__v2.costumeState(), decor: window.__v2.decorState() })',
    );
    process.stdout.write(`✓ 接入后截图 → a05a04b-after.png（A-04b ${placed}/30 件）\n`);

    // ---- A-04b 展示特写 + D1 整组关闭
    await evaluate(send, 'window.__v2.setCamera(0, 360, 0.95); true');
    await sleep(900);
    await capture(send, path.join(outDir, 'a05a04b-decor.png'));
    await evaluate(send, 'window.__v2.setDecorGroupVisible(false); true');
    await sleep(900);
    await capture(send, path.join(outDir, 'a05a04b-decor-off.png'));
    const decorOff = await evaluateJson(send, 'window.__v2.decorState()');
    await evaluate(send, 'window.__v2.setDecorGroupVisible(true); true');
    process.stdout.write('✓ A-04b 展示 / D1 关闭截图 → a05a04b-decor.png、a05a04b-decor-off.png\n');

    // ---- 60 栋 + 30 装饰压力场景 draw call 复测（30s）
    const bench = await evaluateJson(send, 'window.__v2.runBench(30, true)');
    process.stdout.write(
      `✓ 压力复测：${bench.drawCallsAvg.toFixed(2)} 均值 / ${bench.drawCallsMax} 最大 draw call，` +
        `${bench.fpsMean.toFixed(1)} fps，${bench.itemsAvg.toFixed(0)} items\n`,
    );

    const payload = {
      generatedAt: new Date().toISOString(),
      conditions: {
        viewport: '390×844 @DPR2（截图 780×1688）',
        renderer: after.diag.info,
        beforeUrl,
        afterUrl,
        note: 'headless Chrome + SwiftShader 软件 WebGL；draw call 取 WebGL gl.draw* 计数',
      },
      screenshots: [
        'docs/shots/a05a04b-before.png',
        'docs/shots/a05a04b-after.png',
        'docs/shots/a05a04b-costume.png',
        'docs/shots/a05a04b-decor.png',
        'docs/shots/a05a04b-decor-off.png',
      ],
      before,
      after,
      costumeVariants: variantLoad,
      collarStates: collar,
      decorShowcase: { placed, expected: 30 },
      decorOff,
      bench: {
        drawCallsAvg: bench.drawCallsAvg,
        drawCallsMax: bench.drawCallsMax,
        targetMax: 8,
        pass: bench.drawCallsAvg <= 8,
        fpsMean: bench.fpsMean,
        fpsMin1s: bench.fpsMin1s,
        itemsAvg: bench.itemsAvg,
        propsVisibleAvg: bench.propsVisibleAvg,
        heapPeakMB: bench.heapPeakMB,
        frames: bench.frames,
        durationMs: bench.durationMs,
      },
      verdict: {
        a05Frames: after.costume.frameCount === 40 && after.costume.anchor.x === 32 && after.costume.anchor.y === 92,
        a05Variants: variantLoad.every((v) => v.ok) && after.costume.variants.length === 8,
        collar: collarMeasurement.verdict === 'PASS',
        a04bManifest: after.decor.total === 30 && after.decor.sets.length === 5,
        a04bShowcase: placed === 30,
        decorGroupClosable: decorOff.visible === false,
        drawCalls: bench.drawCallsAvg <= 8,
      },
    };
    await writeFile(
      path.join(outDir, 'a05-a04b-runtime.json'),
      JSON.stringify(payload, null, 2),
      'utf8',
    );
    process.stdout.write('✓ 取证数据 → a05-a04b-runtime.json\n');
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
