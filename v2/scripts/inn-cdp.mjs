// G-01 客栈经营核心循环浏览器验收：逐步状态流水、四张截图、I2/I4/I6/I8 证据。
// 用法：先 `pnpm dev`（5180），再 `node scripts/inn-cdp.mjs`
//
// 注意：headless + SwiftShader 的 FPS 不作真机结论；draw call 沿用 C-03/BENCHMARK 口径。

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../docs/shots');
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 5180);
const debugPort = Number(process.env.DEBUG_PORT ?? 9447);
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
    if (title === 'BENCH_UNSUPPORTED' || title === 'MANIFEST_ASSET_MISSING' || title === 'BENCH_ERROR') {
      const reason = await evaluate(
        send,
        'document.querySelector(".unsupported-reason")?.textContent ?? document.body.innerText.slice(0, 400)',
      ).catch(() => '');
      throw new Error(`启动失败（${title}）：${reason}`);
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

/** 玩家模式相机：解锁区居中，客栈落在顶部 HUD 下方 */
async function focusInn(send) {
  await evaluate(send, 'window.__v2.setCamera(0, 240, 0.72); true');
  await sleep(350);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const userDataDir = `/tmp/pkemmo-g01-${Date.now()}`;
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
    const clearScript = await send('Page.addScriptToEvaluateOnNewDocument', {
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
    await focusInn(send);

    // P1：390 宽建造面板布局证据（目录不横向裁切、面板不遮半屏、铜钱不足禁用放置）
    await evaluate(send, "window.__v2.requestBuild(); window.__v2.buildSelect('inn'); true");
    await sleep(350);
    await capture(send, path.join(outDir, 'g01-build-390.png'));
    const layout = await evaluateJson(
      send,
      `(() => {
        const panel = document.querySelector('.build-panel');
        const cat = document.querySelector('.bp-catalog');
        const btn = document.querySelector('.bp-confirm');
        const r = panel?.getBoundingClientRect();
        return {
          panelHeight: r ? Math.round(r.height) : 0,
          viewportHeight: window.innerHeight,
          catalogScrollWidth: cat?.scrollWidth ?? 0,
          catalogClientWidth: cat?.clientWidth ?? 0,
          confirmDisabled: btn?.disabled ?? null,
          status: document.querySelector('.bp-status')?.textContent ?? '',
        };
      })()`,
    );
    await evaluate(send, "document.querySelector('.bp-close')?.click(); true");
    await sleep(200);

    const result = {
      conditions: { viewport: '390×844 @DPR2', url, mode: 'headless SwiftShader（FPS 不作结论）' },
      pmFallbacks: {
        'PM-01': '沿用 pkemmo-c03-build-v1，saveVersion=2；key/迁移待 PM 确认',
        'PM-02': 'autoPeriod=false（未排期），玩家走「手动时段（测试）+ 住一晚」兜底',
        'PM-03': 'MAX_ACTIVE_GUESTS=3 不变',
        'PM-04': '仅客栈消耗铜钱 60；升级/兑换未上线',
        'PM-05': '暂无独立清档入口；经济随建造同一存档处理',
      },
      buildLayout: layout,
    };
    // P0-1：容量口径与逐间 blockedReason
    result.initial = await evaluateJson(send, 'window.__v2.innState()');
    result.roomsInitial = await evaluateJson(send, 'window.__v2.innDebugRooms()');

    // 快参：单客全链路缩到 ~20s；自动到店关闭，用 innSpawn 控制节奏
    await evaluate(
      send,
      `window.__v2.innSetParams({ arrivalGapMs: 9000000, registerMs: 600, stayMs: 8000, fullWaitMs: 15000, pathWaitMs: 2000, retryMs: 500 }); true`,
    );
    await evaluate(send, 'window.__v2.innReset(); true');
    const t0 = await evaluate(send, 'performance.now()');
    await evaluate(
      send,
      `window.__innT = ${t0};
       window.__innAdvance = (to) => { let t = window.__innT; const out = []; while (t < to) { t = Math.min(to, t + 50); const r = window.__v2.innTick(t); out.push(...r.events); } window.__innT = t; return out; };
       window.__innAdvanceUntil = (to, kind) => {
         let t = window.__innT;
         while (t < to) {
           t = Math.min(to, t + 50);
           window.__v2.innTick(t);
           const st = window.__v2.innState();
           if (kind === 'registering' && st.guests.some(g => g.phase === 'registering')) break;
           if (kind === 'waiting' && st.guests.some(g => g.phase === 'waiting')) break;
           if (kind === 'checkout' && st.guests.some(g => g.phase === 'checkout')) break;
           if (kind === 'empty' && st.guests.length === 0) break;
         }
         window.__innT = t;
         return t;
       };
       true`,
    );

    const spawned = await evaluateJson(send, '[window.__v2.innSpawn(101), window.__v2.innSpawn(102), window.__v2.innSpawn(103)]');
    result.spawned = spawned;

    // 到店 / 登记：截图 g01-arrive
    result.arriveAt = await evaluate(send, `window.__innAdvanceUntil(${t0 + 9000}, 'registering')`);
    await sleep(250);
    result.arrive = await evaluateJson(send, 'window.__v2.innState()');
    result.arriveTrace = await evaluateJson(
      send,
      'window.__v2.innTrace().filter(r => r.at <= window.__innT && r.guestId <= 3)',
    );
    await capture(send, path.join(outDir, 'g01-arrive.png'));
    result.renderArrive = await evaluateJson(send, 'window.__v2.innRender()');

    // 两间住满 + 第 3 客 waiting：截图 g01-full
    await evaluate(send, `window.__innAdvanceUntil(${t0 + 14000}, 'waiting'); window.__innAdvance(window.__innT + 1200); true`);
    await sleep(250);
    result.fullAt = await evaluate(send, 'window.__innT');
    result.full = await evaluateJson(send, 'window.__v2.innState()');
    result.hudFull = await evaluateJson(send, 'document.querySelector(".inn-line")?.textContent');
    result.toastFull = await evaluateJson(send, 'document.querySelector(".inn-toast")?.textContent');
    await capture(send, path.join(outDir, 'g01-full.png'));
    result.renderFull = await evaluateJson(send, 'window.__v2.innRender()');

    // 退房结算：截图 g01-checkout
    result.checkoutAt = await evaluate(send, `window.__innAdvanceUntil(${t0 + 30000}, 'checkout')`);
    await sleep(250);
    result.checkout = await evaluateJson(send, 'window.__v2.innState()');
    await capture(send, path.join(outDir, 'g01-checkout.png'));

    // 离店：截图 g01-leave（全部 gone，证明 T10 收敛）
    result.leaveAt = await evaluate(send, `window.__innAdvanceUntil(${t0 + 60000}, 'empty')`);
    await sleep(250);
    result.leave = await evaluateJson(send, 'window.__v2.innState()');
    await capture(send, path.join(outDir, 'g01-leave.png'));

    // 逐客状态流水 + 结算明细
    result.trace = await evaluateJson(send, 'window.__v2.innTrace()');
    result.settlements = await evaluateJson(
      send,
      `window.__v2.innTrace()
        .filter(r => r.event.startsWith('settle_coin') || r.event === 'guest_complain' || r.event === 'room_removed')
        .map(r => ({ at: r.at, guestId: r.guestId, to: r.to, event: r.event, coin: r.coin, reputation: r.reputation }))`,
    );

    // I4：3 客同时可见时，同屏全身角色预算 = 3（居民全部让位）
    await evaluate(send, 'window.__v2.innReset(); true');
    const t1 = await evaluate(send, 'performance.now()');
    await evaluate(
      send,
      `window.__innT = ${t1}; window.__v2.innSpawn(201); window.__v2.innSpawn(202); window.__v2.innSpawn(203); window.__innAdvance(${t1 + 1200}); true`,
    );
    result.budget3 = await evaluateJson(send, 'window.__v2.innBudget()');
    result.visible3 = await evaluateJson(send, 'window.__v2.innState().visibleGuests');

    // I2：四周封住入口通道，幽灵落在唯一通路上 → 只警告不阻断
    for (const [x, y] of [
      [2, 7],
      [6, 7],
      [3, 8],
      [5, 8],
    ]) {
      await evaluate(
        send,
        `window.__v2.buildSelect('lamp'); window.__v2.buildMove(${x}, ${y}); window.__v2.buildConfirm(false); true`,
      );
    }
    await evaluate(send, "window.__v2.buildSelect('lamp'); window.__v2.buildMove(4, 8); true");
    result.routeWarning = await evaluateJson(
      send,
      `({ ok: window.__v2.buildState().ghost?.validation.ok, warning: window.__v2.buildState().ghost?.validation.warning, status: document.querySelector('.bp-status')?.textContent })`,
    );
    for (let i = 0; i < 4; i += 1) await evaluate(send, 'window.__v2.buildUndo(); true');
    await evaluate(send, 'window.__v2.buildCancel?.(); true').catch(() => {});

    // P0-1 / N1c：先接客赚铜钱，再建第二栋；验证新客栈真的接客
    await evaluate(send, 'window.__v2.buildCancel?.(); window.__v2.innReset(); true');
    const t2 = await evaluate(send, 'performance.now()');
    await evaluate(send, `window.__innT = ${t2}; true`);
    for (let round = 0; round < 3; round += 1) {
      await evaluate(
        send,
        `window.__v2.innSpawn(${401 + round * 10}); window.__v2.innSpawn(${402 + round * 10}); true`,
      );
      await evaluate(send, 'window.__innAdvance(window.__innT + 30000); true');
      await evaluate(send, 'window.__v2.innReset(); true');
    }
    result.coinAfterEarn = await evaluateJson(send, 'window.__v2.innState().coin');
    result.innBuild = await evaluateJson(
      send,
      `(() => {
        window.__v2.buildSelect('inn'); window.__v2.buildMove(8, 15);
        const r = window.__v2.buildConfirm(false);
        return { ok: r.ok, reason: r.reason, coin: window.__v2.innState().coin };
      })()`,
    );
    await evaluate(send, 'window.__v2.buildTick(Date.now() + 5000); true');
    result.multiRooms = await evaluateJson(send, 'window.__v2.innDebugRooms()');
    // 3 客分房：入住率优先 → 新客栈至少 1 客
    await evaluate(
      send,
      'window.__v2.innSpawn(501); window.__v2.innSpawn(502); window.__v2.innSpawn(503); true',
    );
    await evaluate(send, 'window.__innAdvance(window.__innT + 4000); true');
    await evaluate(send, 'window.__v2.setCamera(-80, 240, 0.6); true');
    await sleep(300);
    result.multi = await evaluateJson(send, 'window.__v2.innState()');
    await capture(send, path.join(outDir, 'g01-multi-inn.png'));
    result.multiInnUsed = [
      ...new Set(
        result.multi.rooms
          .filter((r) => r.status === 'occupied' || r.status === 'reserved')
          .map((r) => r.innPlacementId),
      ),
    ];
    // 让多客栈这一轮至少结算 1 单，确保刷新前后铜钱非 0
    await evaluate(send, 'window.__innAdvance(window.__innT + 25000); true');

    // X13 / X15：刷新后 coin/reputation 保持；客人清空、房间 free、不补发未结算收益
    result.beforeReload = await evaluateJson(send, 'window.__v2.innState()');
    await send('Page.removeScriptToEvaluateOnNewDocument', {
      identifier: clearScript.identifier,
    });
    await send('Page.reload');
    await waitFor(send, 'window.__v2 && window.__v2.firstInteractiveMs() > 0');
    await sleep(500);
    result.afterReload = await evaluateJson(send, 'window.__v2.innState()');
    result.persistence = {
      coinBefore: result.beforeReload.coin,
      coinAfter: result.afterReload.coin,
      repBefore: result.beforeReload.reputation,
      repAfter: result.afterReload.reputation,
      guestsCleared: result.afterReload.guests.length === 0,
      roomsFree: result.afterReload.rooms.every((r) => r.status === 'free'),
      ok:
        result.beforeReload.coin === result.afterReload.coin &&
        result.beforeReload.reputation === result.afterReload.reputation,
    };

    // I8：经济与建造同档；客房/客人不写入；旧档字段完整
    result.save = await evaluateJson(
      send,
      `(() => {
        const raw = localStorage.getItem('pkemmo-c03-build-v1');
        if (!raw) return { exists: false };
        const data = JSON.parse(raw);
        return {
          exists: true,
          saveVersion: data.saveVersion,
          keys: Object.keys(data),
          coin: data.economy?.coin,
          reputation: data.economy?.reputation,
          hasGuestsOrRooms: ['guests','rooms'].some(k => k in data),
        };
      })()`,
    );

    // I6：60 建筑 + 30 装饰 + 3 客，draw call 均值 ≤8
    await evaluate(send, 'window.__v2.decorShowcase(); true');
    await evaluate(send, 'window.__v2.buildStress(60); true');
    await evaluate(send, 'window.__v2.innReset(); window.__v2.innSpawn(301); window.__v2.innSpawn(302); window.__v2.innSpawn(303); true');
    await evaluate(send, 'window.__v2.setCamera(140, 180, 0.8); true');
    await sleep(500);
    const draws = await evaluate(
      send,
      `new Promise((resolve) => {
        const list = [];
        let n = 0;
        const tick = () => {
          list.push(window.__v2.diagnostics().drawCalls);
          n += 1;
          if (n >= 120) resolve(list);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      })`,
    );
    const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
    result.drawCalls = {
      frames: draws.length,
      mean: Math.round(mean * 100) / 100,
      max: Math.max(...draws),
      below8: mean <= 8,
      scene: await evaluateJson(send, 'window.__v2.sceneSummary()'),
    };

    result.pageTitle = await evaluate(send, 'document.title').catch(() => '');
    await writeFile(path.join(outDir, 'g01-inn.json'), JSON.stringify(result, null, 2), 'utf8');
    process.stdout.write(
      `✓ G-01 v1.1 验收：容量 ${result.initial.capacity}→${result.multi.capacity} · 多客栈分房 ${result.multiInnUsed.join('/')} · 赚币 ${result.coinAfterEarn} · 建客栈 ${result.innBuild.ok ? '成功' : result.innBuild.reason} · 刷新持久化 ${result.persistence.ok ? '通过' : '失败'} · 终值 铜钱 ${result.leave.coin} · draw 均值 ${result.drawCalls.mean}\n`,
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
