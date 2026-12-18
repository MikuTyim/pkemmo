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
    if (title === 'BENCH_ERROR') {
      const reason = await evaluate(
        send,
        'document.querySelector(".fatal")?.textContent ?? document.body.innerText.slice(0, 400)',
      ).catch(() => '');
      throw new Error(`启动失败：${reason}`);
    }
    await sleep(250);
  }
  const title = await evaluate(send, 'document.title').catch(() => '');
  const body = await evaluate(send, 'document.body.innerText.slice(0, 400)').catch(() => '');
  throw new Error(`等待页面状态超时: ${expression}（title=${title} body=${body}）`);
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
    // 10 类真图清单：A-02 + A-04a
    await evaluate(send, "window.__v2.setAssetPacks(['A-02', 'A-04a']); true");
    // manifest 资产校验：启动预出的 atlas 帧必须覆盖 manifest 全部非 lazy 引用
    result.manifestAssets = await evaluateJson(send, 'window.__v2.manifestAssets()');

    // 四态真图：茶棚四态（竖幌）+ 面坊 ne/ne_m（匾额），逐态取景截图
    result.states = [];
    const statePlan = [
      { name: 'state-nw', def: 'tea', fx: 8, fy: 6, cx: 9, cy: 7, rotate: 0, mirror: 0 },
      { name: 'state-ne', def: 'tea', fx: 12, fy: 6, cx: 13, cy: 7, rotate: 1, mirror: 0 },
      { name: 'state-nw_m', def: 'tea', fx: 15, fy: 6, cx: 16, cy: 7, rotate: 0, mirror: 1 },
      { name: 'state-ne_m', def: 'tea', fx: 23, fy: 6, cx: 24, cy: 7, rotate: 1, mirror: 1 },
      { name: 'plaque-ne', def: 'noodle', fx: 20, fy: 17, cx: 21, cy: 17.5, rotate: 1, mirror: 0 },
      { name: 'plaque-ne_m', def: 'noodle', fx: 24, fy: 17, cx: 25, cy: 17.5, rotate: 1, mirror: 1 },
    ];
    // 截图时临时隐藏建造面板，避免遮挡四态真图；顺带把角色挪开，避免遮挡淡出干扰判读
    await evaluate(send, "document.querySelector('.build-panel').style.visibility = 'hidden'; true");
    await evaluate(
      send,
      'window.__v2.actorPlace(0, 26, 26); window.__v2.actorPlace(1, 27, 26); window.__v2.actorPlace(2, 26, 27); true',
    );
    for (const s of statePlan) {
      await evaluate(send, `window.__v2.buildSelect('${s.def}'); window.__v2.buildMove(${s.fx}, ${s.fy}); true`);
      for (let i = 0; i < s.rotate; i += 1) await evaluate(send, 'window.__v2.buildRotate(); true');
      for (let i = 0; i < s.mirror; i += 1) await evaluate(send, 'window.__v2.buildMirror(); true');
      const picked = await evaluateJson(
        send,
        '({ ghost: window.__v2.buildState().ghost, items: window.__v2.buildGhostItems() })',
      );
      const confirmed = await evaluateJson(send, 'window.__v2.buildConfirm(false)');
      await evaluate(send, `window.__v2.buildTick(${Date.now() + 5000}); true`);
      const wx = (s.cx - s.cy) * 16;
      const wy = (s.cx + s.cy) * 8;
      // setCamera 先 setCenter 再 setZoom，低缩放时中心会被夹到地图中心；
      // 连续调用两次让第二次在目标缩放下重新夹取，才能对准北侧目标。
      await evaluate(
        send,
        `window.__v2.setCamera(${wx}, ${wy}, 1.6); window.__v2.setCamera(${wx}, ${wy}, 1.6); true`,
      );
      // 相机是缓动的：等动画结束再截，否则会截到半路的目标
      await sleep(900);
      await capture(send, path.join(outDir, `c03-07-${s.name}.png`));
      const dbg = await evaluateJson(
        send,
        `(() => { const cam = window.__v2.cameraState(); const p = window.__v2.buildProps().find(q => q.fx === ${s.fx} && q.fy === ${s.fy}); return { cam: { x: cam.x, y: cam.y, zoom: cam.zoom, animating: cam.animating }, prop: p ? { sprite: p.sprite, gx: p.gx, gy: p.gy, w: p.w, h: p.h, ax: p.ax, ay: p.ay, sign: p.signSprite, dx: p.signDx, dy: p.signDy } : null }; })()`,
      );
      const placed = await evaluateJson(
        send,
        `window.__v2.buildState().placements.find(p => p.fx === ${s.fx} && p.fy === ${s.fy})`,
      );
      result.states.push({
        state: s.name,
        def: s.def,
        ghostDir: picked.ghost?.orientation?.dir,
        ghostMirror: picked.ghost?.orientation?.mirror,
        signItems: picked.items.filter((it) => String(it.sprite).startsWith('sign-')).length,
        confirmed: confirmed.ok,
        placement: placed,
        dbg,
      });
    }
    await evaluate(send, "document.querySelector('.build-panel').style.visibility = ''; true");
    await evaluate(send, 'window.__v2.setCamera(140, 180, 0.8); true');
    await sleep(250);
    await capture(send, path.join(outDir, 'c03-07-states.png'));

    // 幽灵：客栈（5×5），占地 + 入口箭头 + 匾额
    await evaluate(send, "window.__v2.buildSelect('inn'); true");
    await evaluate(send, 'window.__v2.buildMove(6, 17); true');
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

    // 4 个同套系景致（2×2）→ 环境 +X
    for (const gx of [5, 7, 9, 11]) {
      await evaluate(send, `window.__v2.buildSelect('bamboo', 'decor'); window.__v2.buildMove(${gx}, 15); true`);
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
    await evaluate(send, 'window.__v2.enterOverview(); true');
    await sleep(400);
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
