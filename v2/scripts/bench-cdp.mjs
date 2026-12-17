// 自动化测量：启动本机 Chrome（headless new）+ CDP，跑完页面内的 60s 基准并落盘 JSON。
// 用法：node scripts/bench-cdp.mjs --port 5180 --dpr 2 --seconds 60 --renderers canvas2d,pixi

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../bench-results');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[key] = next;
        i += 1;
      } else {
        out[key] = 'true';
      }
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const port = Number(args.port ?? 5180);
const dpr = String(args.dpr ?? '2');
const seconds = String(args.seconds ?? '60');
const stress = args.stress === '0' ? '0' : '1';
const renderers = String(args.renderers ?? 'canvas2d,pixi').split(',').filter(Boolean);
const host = String(args.host ?? '127.0.0.1');
const chromeBin = process.env.CHROME_BIN ?? '/opt/google/chrome/chrome';
const debugPort = Number(args.debugPort ?? 9333);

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
  '--window-size=420,900',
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

async function runOne(kind) {
  const url = `http://${host}:${port}/v2/?auto=1&renderer=${kind}&dpr=${dpr}&seconds=${seconds}&stress=${stress}`;
  const userDataDir = `/tmp/pkemmo-bench-${kind}-${Date.now()}`;
  const child = spawn(chromeBin, [...CHROME_FLAGS, `--user-data-dir=${userDataDir}`, url], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (buf) => {
    const text = String(buf);
    if (/error|ERROR|Uncaught/.test(text)) process.stderr.write(`[chrome:${kind}] ${text}`);
  });

  try {
    const target = await waitForTarget(30000);
    const { ws, ready, send } = connect(target.webSocketDebuggerUrl);
    await ready;
    await send('Runtime.enable');

    const deadline = Date.now() + (Number(seconds) + 150) * 1000;
    let result = null;
    while (Date.now() < deadline) {
      const res = await send('Runtime.evaluate', {
        expression:
          "window.__v2Result ? JSON.stringify(window.__v2Result) : (document.title === 'BENCH_ERROR' ? 'ERR:' + document.body.innerText.slice(0, 400) : '')",
        returnByValue: true,
      });
      const value = res.result?.value ?? '';
      if (typeof value === 'string' && value.startsWith('ERR:')) {
        throw new Error(`页面内基准失败 ${value}`);
      }
      if (typeof value === 'string' && value.length > 2) {
        result = JSON.parse(value);
        break;
      }
      await sleep(1000);
    }
    ws.close();
    if (!result) throw new Error(`${kind} 未在超时内返回结果`);
    return result;
  } finally {
    child.kill('SIGTERM');
    await sleep(300);
  }
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const all = [];
  for (const kind of renderers) {
    process.stdout.write(`▶ 测量 ${kind} @ DPR ${dpr}，${seconds}s\n`);
    const result = await runOne(kind);
    all.push(result);
    const suffix = stress === '1' ? '' : '-static';
    const file = path.join(outDir, `${kind}-dpr${dpr}${suffix}.json`);
    await writeFile(file, JSON.stringify(result, null, 2), 'utf8');
    process.stdout.write(
      `  ✓ ${result.fpsMean.toFixed(1)} fps 均值 / ${result.fpsMin1s.toFixed(1)} 最低 / ` +
        `${result.drawCallsAvg.toFixed(0)} draw call / ${result.heapPeakMB.toFixed(0)} MB / ` +
        `首屏 ${result.firstInteractiveMs.toFixed(0)} ms → ${file}\n`,
    );
  }
  await writeFile(
    path.join(outDir, `summary-dpr${dpr}${stress === '1' ? '' : '-static'}.json`),
    JSON.stringify(all, null, 2),
    'utf8',
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
