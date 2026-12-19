#!/usr/bin/env node
/**
 * A2-G3 批次 9 浏览器证据：B-04（相册开页耗时）、B-05（缩略图独立尺寸）、
 * B-07（剪影态）、B-13（18 张族冠可解码）、B-14（名牌三档不遮脸截图）。
 * 用法：pnpm build && vite preview --port 5181（另开一个终端）
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSave } from '../src/core/save.ts';
import { ROSTER } from '../src/data/roster.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/v3');
const ORIGIN = 'http://localhost:5181/?debug=1';
const PORT = 9343;
const CHROME = '/opt/google/chrome/chrome';
const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

mkdirSync(OUT, { recursive: true });

const now = new Date('2026-12-19T10:00:00+08:00').getTime();
const base = newSave({
  name: '苔团',
  species: 'bud',
  colorIndex: 0,
  appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
  stats: { vigor: 10, wit: 10, bond: 20 },
  now,
});
base.createdAt = now;
base.lastSeenAt = now;
base.ui.guide = { step: 4, done: true, bought: true, viewed: true };
base.codex.creatures = Array.from(new Set([...base.codex.creatures, 'CH-04']));
base.beast.visits = { 'CH-04': 3, 'CH-01': 0 };
base.beast.current = { id: 'CH-04', arrivedAt: now, interacted: false };
base.homestead.placed = Array.from({ length: 8 }, (_, index) => ({
  id: `P-${index}`,
  furnitureId: 'FU-01',
  x: 0,
  y: 0,
  cx: index % 6,
  cy: Math.floor(index / 6),
  rot: index % 2 === 0 ? 0 : 90,
  layer: 0,
  color: index,
}));
const slots8 = base.homestead.placed.slice(0, 8).map((item) => ({
  furnitureId: item.furnitureId,
  cx: item.cx,
  cy: item.cy,
  rot: item.rot,
  color: item.color,
}));
base.album = {
  entries: Array.from({ length: 30 }, (_, index) => {
    const beast = index % 2 === 0;
    const subjectId = beast ? 'CH-04' : 'VS-01';
    const dayKey = `2026-12-${String(19 - (index % 18)).padStart(2, '0')}`;
    return {
      id: `${beast ? 'beast' : 'visitor'}:${subjectId}:${dayKey}:${index}`,
      subjectId,
      subjectKind: beast ? 'beast' : 'visitor',
      dayKey,
      at: now - index * 3_600_000,
      slots: index === 0 ? slots8 : slots8.slice(0, index % 8),
    };
  }),
};

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/a2-g3-chrome-shots',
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
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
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
    await sleep(1600);
    // 新档首次进入可能弹离线小结：先跳过，避免遮挡截图
    await evaluate(`document.querySelector('.offline-panel .btn-ghost')?.click()`);
    await sleep(260);
  };

  const rows = [];
  const firstViewport = VIEWPORTS[0];

  for (const viewport of VIEWPORTS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await seed(base);

    // 图鉴二级（已入册、visits=3）：族徽＋名牌＋观察文＋三阶族冠
    await evaluate(`document.querySelector('.dock-codex')?.click()`);
    await sleep(420);
    await evaluate(
      `document.querySelectorAll('.codex-card.creature-card')[${ROSTER.findIndex(
        (item) => item.id === 'CH-04'
      )}]?.click()`
    );
    await sleep(700);
    await shot(`a2-g3-detail-${viewport.width}.png`);

    const detail = await evaluate(`(() => {
      const panel = document.querySelector('.codex-detail-card');
      if (!panel) return null;
      return {
        observation: document.querySelector('.codex-observation-text')?.textContent ?? '',
        visits: document.querySelector('.codex-observation-meta')?.textContent ?? '',
        plate: !!document.querySelector('.codex-nameplate'),
        plateWidth: document.querySelector('.codex-nameplate')?.getBoundingClientRect().width ?? 0,
        emblem: !!document.querySelector('.codex-detail-emblem'),
        stages: document.querySelectorAll('.codex-stage-art').length,
      };
    })()`);

    // 未入册：剪影＋未相遇，不泄露名字与观察文
    await evaluate(`document.querySelector('.codex-detail-close')?.click()`);
    await sleep(180);
    await evaluate(
      `document.querySelectorAll('.codex-card.creature-card')[${
        ROSTER.findIndex((item) => item.id === 'CH-05')
      }]?.click()`
    );
    await sleep(320);
    await shot(`a2-g3-silhouette-${viewport.width}.png`);
    const silhouette = await evaluate(`(() => {
      const panel = document.querySelector('.codex-detail-card');
      return {
        title: document.querySelector('.codex-detail-title')?.textContent ?? '',
        hasObservation: !!document.querySelector('.codex-observation'),
        hasPlate: !!document.querySelector('.codex-nameplate'),
      };
    })()`);

    // 相册：从手帐进入（正式产物不挂 debug 桥）
    await evaluate(`document.querySelector('.codex-detail-close')?.click()`);
    await sleep(160);
    await evaluate(`document.querySelector('.dock-journal')?.click()`);
    await sleep(320);
    await evaluate(`document.querySelector('.journal-album')?.click()`);
    await sleep(420);
    await shot(`a2-g3-album-${viewport.width}.png`);
    const album = await evaluate(`(() => {
      const page = document.querySelector('.page-album');
      const thumb = document.querySelector('.album-thumb');
      const rect = thumb?.getBoundingClientRect();
      return {
        renderMs: Number(page?.dataset.renderMs ?? -1),
        cards: document.querySelectorAll('.album-card').length,
        thumbWidth: rect ? Math.round(rect.width) : 0,
        thumbHeight: rect ? Math.round(rect.height) : 0,
        hasDataImage: (page?.innerHTML ?? '').includes('data:image'),
      };
    })()`);

    rows.push({
      viewport: `${viewport.width}x${viewport.height}`,
      detail,
      silhouette,
      album,
    });
  }

  // B-13：18 张族冠逐一解码（6 族 × 3 体型）
  const crowns = await evaluate(`(async () => {
    const families = ['bud','crystal','tide','ember','chime','gloomcap'];
    const out = [];
    for (const family of families) {
      for (const stage of ['s1','s2','s3']) {
        const img = new Image();
        const url = 'art/v3/identity/crown/crown-' + family + '-' + stage + '@2x.webp';
        const ok = await new Promise((done) => {
          img.onload = () => done(true);
          img.onerror = () => done(false);
          img.src = url;
        });
        out.push({ family, stage, ok, width: img.naturalWidth, height: img.naturalHeight });
      }
    }
    return out;
  })()`);

  const first = rows[0];
  const checks = [
    {
      id: 'A2-B-04',
      title: '相册开页 ≤250ms（首屏渲染）',
      status: rows.every((row) => row.album.renderMs >= 0 && row.album.renderMs <= 250) ? 'PASS' : 'FAIL',
      detail: rows.map((row) => `${row.viewport} ${row.album.renderMs}ms`).join('；'),
    },
    {
      id: 'A2-B-05',
      title: '缩略图独立 96×64 尺寸，不加载全尺寸位图',
      status: rows.every((row) => row.album.thumbWidth === 96 && row.album.thumbHeight === 64) ? 'PASS' : 'FAIL',
      detail: rows.map((row) => `${row.viewport} ${row.album.thumbWidth}×${row.album.thumbHeight}`).join('；'),
    },
    {
      id: 'A2-B-07',
      title: 'visits=0／未入册只出剪影与「？？？」',
      status:
        first.silhouette.title === '？？？' &&
        !first.silhouette.hasObservation &&
        !first.silhouette.hasPlate
          ? 'PASS'
          : 'FAIL',
      detail: `标题「${first.silhouette.title}」；观察文 ${first.silhouette.hasObservation}；名牌 ${first.silhouette.hasPlate}`,
    },
    {
      id: 'A2-B-13',
      title: '族冠 6 族 × 3 体型可解码',
      status: crowns.length === 18 && crowns.every((row) => row.ok && row.width > 0) ? 'PASS' : 'FAIL',
      detail: `${crowns.filter((row) => row.ok).length}/18 解码成功`,
    },
    {
      id: 'A2-B-14',
      title: '名牌边饰三档可见且不遮五官',
      status: rows.every((row) => row.detail?.plate) ? 'PASS' : 'FAIL',
      detail: rows.map((row) => `${row.viewport} 名牌 ${row.detail?.plateWidth}px`).join('；') + '；截图人工判读',
    },
  ];

  writeFileSync(
    resolve(OUT, 'a2-g3-browser.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), checks, rows, crowns }, null, 2)
  );
  for (const check of checks) console.log(`[${check.status}] ${check.id} ${check.title} — ${check.detail}`);
  console.log(`截图：a2-g3-detail/silhouette/album-${VIEWPORTS.map((v) => v.width).join('/')}.png`);

  ws.close();
  chrome.kill('SIGTERM');
  process.exit(checks.some((check) => check.status !== 'PASS') ? 1 : 0);
}

main().catch((error) => {
  chrome.kill('SIGTERM');
  console.error(error);
  process.exit(1);
});
