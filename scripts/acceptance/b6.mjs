#!/usr/bin/env node
/**
 * A-1 批次 6 验收骨架（可运行，允许先红）。
 *
 * 覆盖：
 *  A1 单文件体积与外部链接
 *  A2 24 件家具 manifest 与 72 张资源（存在/尺寸/体积）
 *  A3 36 格上限与第 37 件拦截
 *  A4 气质重算（P-11 三档阈值）
 *  A5 旧档三档迁移（无 ver / ver=1 / ver=2）
 *  B1 三档视口：布置页可进、格宽 ≥44、面板不压网格/底栏
 *  B2 布置保存→刷新还原（三档）
 *  B3 36 格满院保存→刷新
 *  B4 网络请求：无外部域、无 4xx（家具图未到位时此项应为红）
 *  B5 单文件形态 0 个 http(s) 请求
 *
 * 用法：
 *   pnpm build && node scripts/inline-single.mjs
 *   node scripts/acceptance/b6.mjs
 *   node scripts/acceptance/b6.mjs --base http://127.0.0.1:5180   # 复用已开的预览
 *
 * 退出码：0=全绿；1=有红项。
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { newSave, parseSave } from '../../src/core/save.ts';
import { recomputeYardTags } from '../../src/core/homestead.ts';
import { occupiedCells } from '../../src/core/placement.ts';
import { Store } from '../../src/core/store.ts';
import { FURNITURE_CATALOG } from '../../src/data/content.ts';
import { FURNITURE_ART } from '../../src/data/furnitureArt.ts';
import { FURNITURE_FOOTPRINTS } from '../../src/data/yardGrid.ts';
import {
  FURNITURE_ART_LIMIT_KB,
  FURNITURE_MANIFEST,
  validateFurnitureManifest,
} from '../../src/render/yard.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = join(ROOT, 'public');
const SINGLE = join(ROOT, 'dist-single/index.html');
const CHROME = '/opt/google/chrome/chrome';
const CHROME_PORT = 9336;
const DEFAULT_PORT = 5190;
const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();
/** D-A-011／批次 9 口径：准出线 1,992,294 B（1.90 MiB），预警线 1,966,080 B（1.875 MiB） */
const SINGLE_BUDGET = 1_992_294;
const SINGLE_WARN = 1_966_080;
const VIEWPORTS = [
  { width: 360, height: 640, cell: 52 },
  { width: 390, height: 844, cell: 57 },
  { width: 430, height: 932, cell: 64 },
];

const results = [];

function record(id, title, fn) {
  return Promise.resolve()
    .then(fn)
    .then((out) => {
      const ok = out === true || (out && out.ok === true);
      results.push({ id, title, ok, detail: out && out.detail ? out.detail : '' });
    })
    .catch((error) => {
      results.push({ id, title, ok: false, detail: String(error && error.message ? error.message : error) });
    });
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function baseSave() {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

function placement(id, furnitureId, cx, cy, rot = 0) {
  return {
    id,
    furnitureId,
    cx,
    cy,
    x: (cx + 0.5) / 6,
    y: (cy + 0.5) / 6,
    rot,
    layer: 0,
    color: 0,
  };
}

/** 读 WebP/PNG 画布尺寸；无法解析返回 null */
function imageSize(buffer) {
  if (buffer.length >= 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
    return { w: buffer.readUInt32BE(16), h: buffer.readUInt32BE(20) };
  }
  if (buffer.length < 30) return null;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    return null;
  }
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return {
      w: 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16)),
      h: 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16)),
    };
  }
  if (chunk === 'VP8L') {
    if (buffer[20] !== 0x2f) return null;
    const b0 = buffer[21];
    const b1 = buffer[22];
    const b2 = buffer[23];
    const b3 = buffer[24];
    return {
      w: 1 + (((b1 & 0x3f) << 8) | b0),
      h: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    };
  }
  if (chunk === 'VP8 ') {
    if (buffer[23] !== 0x9d || buffer[24] !== 0x01 || buffer[25] !== 0x2a) return null;
    return {
      w: (buffer[26] | (buffer[27] << 8)) & 0x3fff,
      h: (buffer[28] | (buffer[29] << 8)) & 0x3fff,
    };
  }
  return null;
}

/* ---------------- A 类：纯 Node 检查 ---------------- */

async function checkSingleFile() {
  if (!existsSync(SINGLE)) {
    return { ok: false, detail: `缺少 ${SINGLE}；先 pnpm build && node scripts/inline-single.mjs` };
  }
  const bytes = statSync(SINGLE).size;
  const html = readFileSync(SINGLE, 'utf8');
  const external = [
    ...html.matchAll(/(?:src|href)=["'](https?:\/\/[^"']+)/g),
    ...html.matchAll(/url\(\s*["']?(https?:\/\/[^)"']+)/g),
  ].map((match) => match[1]);
  const unique = [...new Set(external)];
  const ok = bytes <= SINGLE_BUDGET && unique.length === 0;
  return {
    ok,
    detail: `${bytes} B / 准出 ${SINGLE_BUDGET} B；${
      bytes > SINGLE_WARN ? `已超预警线 ${SINGLE_WARN} B` : `低于预警线 ${SINGLE_WARN} B`
    }；外链 ${unique.length} 个${
      unique.length ? `：${unique.slice(0, 3).join('、')}` : ''
    }`,
  };
}

function assetLimit(entry, kind) {
  if (kind === 'icon') return 10;
  return FURNITURE_ART_LIMIT_KB[entry.footprint === 2 ? 2 : 1];
}

function assetPath(entry, kind) {
  if (kind === 'body') return entry.body;
  if (kind === 'shadow') return entry.shadow;
  return entry.icon;
}

function expectedSize(entry, kind) {
  if (kind === 'icon') return { w: 128, h: 128 };
  if (kind === 'shadow') {
    return {
      w: entry.shadowBox[2] - entry.shadowBox[0],
      h: entry.shadowBox[3] - entry.shadowBox[1],
    };
  }
  return { w: entry.size[0], h: entry.size[1] };
}

async function checkFurnitureAssets() {
  const issues = validateFurnitureManifest();
  const missing = [];
  const oversize = [];
  const badSize = [];
  const kinds = ['body', 'shadow', 'icon'];
  for (const entry of FURNITURE_MANIFEST.furniture) {
    for (const kind of kinds) {
      const relative = assetPath(entry, kind);
      const full = join(PUBLIC, relative);
      if (!existsSync(full)) {
        missing.push(relative);
        continue;
      }
      const bytes = statSync(full).size;
      const limit = assetLimit(entry, kind) * 1024;
      if (bytes > limit) {
        oversize.push(`${relative} ${(bytes / 1024).toFixed(1)}KB>${limit / 1024}KB`);
      }
      const expected = expectedSize(entry, kind);
      const size = imageSize(readFileSync(full));
      if (!size) badSize.push(`${relative} 无法读尺寸`);
      else if (size.w !== expected.w || size.h !== expected.h) {
        badSize.push(`${relative} ${size.w}×${size.h}≠${expected.w}×${expected.h}`);
      }
    }
  }
  const total = FURNITURE_MANIFEST.furniture.length * kinds.length;
  const ok = issues.length === 0 && missing.length === 0 && oversize.length === 0 && badSize.length === 0;
  return {
    ok,
    detail: `manifest ${FURNITURE_MANIFEST.furniture.length} 件；资源 ${total - missing.length}/${total} 到位；缺 ${missing.length}、超体积 ${oversize.length}、尺寸不符 ${badSize.length}、manifest 问题 ${issues.length}`,
    first: missing[0] ?? oversize[0] ?? badSize[0] ?? issues[0] ?? '',
  };
}

async function checkCap36() {
  const store = new Store(baseSave(), NOW, () => undefined);
  const items = Array.from({ length: 36 }, (_, index) =>
    placement(`F-${index}`, 'FU-01', index % 6, Math.floor(index / 6))
  );
  const saved = store.saveYardLayout(items, NOW);
  const extra = store.saveYardLayout([...items, placement('EXTRA', 'FU-01', 0, 0)], NOW);
  const limitRejected = extra.rejected.some((reject) => reject.reason === 'limit');
  const ok = saved.placed.length === 36 && extra.placed.length === 36 && limitRejected;
  return {
    ok,
    detail: `36 件=${saved.placed.length}；第 37 件后仍=${extra.placed.length}，拦截=${
      extra.rejected.map((reject) => reject.reason).join(',') || '无'
    }`,
  };
}

async function checkYardTags() {
  const store = new Store(baseSave(), NOW, () => undefined);
  store.saveYardLayout(
    [
      placement('A', 'FU-10', 0, 0), // 花香 湿润
      placement('B', 'FU-21', 1, 1), // 花香 向阳
      placement('C', 'FU-12', 2, 0), // 花香 阴凉
    ],
    NOW
  );
  const tags = store.data.homestead.tags;
  const expected = { flower: 3, damp: 1, sun: 1, shade: 1 };
  const result = recomputeYardTags(store.data.homestead.placed, FURNITURE_CATALOG);
  const normalize = (value) =>
    Object.keys(value)
      .sort()
      .map((key) => `${key}:${value[key]}`)
      .join(',');
  const tagsOk = normalize(tags) === normalize(expected);
  const levelsOk = result.levels.flower === 2 && result.levels.damp === 1 && result.levels.warm === 0;
  const keysOk = Object.keys(tags).sort().join(',') === 'damp,flower,shade,sun';
  return {
    ok: tagsOk && levelsOk && keysOk,
    detail: `tags=${JSON.stringify(tags)}，期望 ${JSON.stringify(
      expected
    )}；levels 花香=${result.levels.flower} 湿润=${result.levels.damp} 温暖=${result.levels.warm}`,
  };
}

/** D-A-007 / A1-CNT-01：12 件 2×2，9 件填满 36 格、第 10 件被拒 */
async function checkFootprint12() {
  const expected = ['FU-02', 'FU-03', 'FU-06', 'FU-07', 'FU-08', 'FU-11', 'FU-12', 'FU-13', 'FU-16', 'FU-18', 'FU-19', 'FU-24'].sort();
  const contentTwo = FURNITURE_CATALOG.filter((item) => item.footprint === 2).map((item) => item.id).sort();
  const gridTwo = FURNITURE_FOOTPRINTS.filter((item) => item.w === 2 && item.h === 2)
    .map((item) => item.furnitureId)
    .sort();
  const artTwo = FURNITURE_ART.filter((item) => item.footprint === 2)
    .map((item) => `FU-${item.fuId}`)
    .sort();
  const same = (list) => list.length === 12 && list.every((id, index) => id === expected[index]);

  const nine = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      nine.push(placement(`N-${row}-${col}`, 'FU-02', col * 2, row * 2));
    }
  }
  const covered = new Set();
  for (const entry of nine) {
    for (const key of occupiedCells(entry.cx, entry.cy, 2)) covered.add(key);
  }
  const store = new Store(baseSave(), NOW, () => undefined);
  const saved = store.saveYardLayout(nine, NOW);
  const tenth = store.saveYardLayout([...nine, placement('TENTH', 'FU-02', 0, 0)], NOW);
  const rejected = tenth.rejected.at(-1);
  const ok =
    same(contentTwo) &&
    same(gridTwo) &&
    same(artTwo) &&
    covered.size === 36 &&
    saved.placed.length === 9 &&
    saved.rejected.length === 0 &&
    tenth.placed.length === 9 &&
    rejected?.id === 'TENTH' &&
    rejected?.reason === 'occupied';
  return {
    ok,
    detail: `2×2 content ${contentTwo.length}／图纸 ${gridTwo.length}／art ${artTwo.length}；9 件覆盖 ${covered.size} 格；第 10 件 ${rejected ? `${rejected.id}:${rejected.reason}` : '未拦截'}`,
  };
}

/** A1-MIG-07：旧档重叠/已下架件退回 owned，迁移前后总件数不减 */
async function checkMigrationOwned() {
  const raw = JSON.parse(JSON.stringify(baseSave()));
  raw.homestead = {
    ver: 1,
    owned: [],
    placed: [
      { id: 'A', furnitureId: 'FU-01', x: 0.1, y: 0.1, cx: 0, cy: 0 },
      { id: 'B', furnitureId: 'FU-03', x: 0.2, y: 0.2, cx: 1, cy: 1 },
      { id: 'C', furnitureId: 'FU-02', x: 0.3, y: 0.3, cx: 2, cy: 2 },
      { id: 'D', furnitureId: 'FU-11', x: 0.2, y: 0.2, cx: 1, cy: 1 },
      { id: 'E', furnitureId: 'FU-99', x: 0.5, y: 0.5, cx: 5, cy: 5 },
    ],
  };
  const before = raw.homestead.placed.length;
  const data = parseFixture(raw);
  const placed = data.homestead.placed.map((item) => item.furnitureId);
  const owned = data.homestead.owned.slice().sort();
  const expected = ['FU-01', 'FU-02', 'FU-03', 'FU-11', 'FU-99'];
  const ok =
    placed.join(',') === 'FU-01,FU-03' &&
    owned.join(',') === expected.join(',') &&
    data.homestead.owned.length === before;
  return {
    ok,
    detail: `迁移前 placed ${before} 件 → 迁移后 placed ${placed.length} 件（${placed.join('/')}）、owned ${owned.length} 件（${owned.join('/')}），总件数 ${before}→${data.homestead.owned.length}`,
  };
}

function parseFixture(raw) {
  const parsed = parseSave(raw, NOW);
  if (!parsed.ok) throw new Error(`${parsed.reason}: ${parsed.detail}`);
  return parsed.data;
}

async function checkMigrations() {
  const raw = () => JSON.parse(JSON.stringify(baseSave()));

  const v1 = raw();
  v1.homestead = {
    owned: ['FU-01'],
    placed: [
      { id: 'A', furnitureId: 'FU-01', x: 0.2, y: 0.4 },
      { id: 'B', furnitureId: 'FU-10', x: 0.9, y: 0.6 },
    ],
  };
  v1.visitors.doorGift = { from: 'VS-01', itemId: 'wood', dayKey: '2026-12-18' };
  v1.visitors.doorQueue = [{ from: 'CH-04', itemId: 'dew', dayKey: '2026-12-19' }];
  v1.album = { slots: [{ id: 'P-1', subjectId: 'CH-01', dayKey: '2026-12-18', at: NOW }] };
  const a = parseFixture(v1);

  const v2 = raw();
  v2.homestead = {
    ver: 1,
    placed: [{ id: 'A', furnitureId: 'FU-06', x: 0.1, y: 0.1, cx: 1, cy: 1, rot: 90 }],
  };
  const b = parseFixture(v2);

  const v3 = raw();
  v3.homestead = {
    ver: 2,
    placed: [
      { id: 'A', furnitureId: 'FU-02', x: 0.5, y: 0.5, cx: 2, cy: 3, rot: 180, layer: 0, color: 2 },
      { id: 'B', furnitureId: 'FU-06', x: 0.5, y: 0.5, cx: 5, cy: 5, rot: 0 },
    ],
  };
  const c = parseFixture(v3);

  const problems = [];
  if (a.homestead.ver !== 2) problems.push('旧档 ver≠2');
  if (JSON.stringify(a.homestead.placed.map((item) => [item.cx, item.cy, item.rot])) !== '[[1,2,0],[5,3,0]]') {
    problems.push('旧档 cx/cy 折算不符');
  }
  if (a.homestead.placed[0].x !== 0.2 || a.homestead.placed[1].x !== 0.9) problems.push('旧档 x/y 被回写');
  if (a.visitors.doorQueue.map((gift) => gift.from).join(',') !== 'VS-01,CH-04') problems.push('doorGift 未入队首');
  if (a.album.entries.length !== 1 || a.album.entries[0].id !== 'P-1') problems.push('旧相册 8 槽未迁为条目');
  if (a.album.entries.some((entry) => !Array.isArray(entry.slots))) problems.push('相册条目缺 slots 字段');
  if (b.homestead.ver !== 2) problems.push('半新档 ver≠2');
  if (b.homestead.placed[0].cx !== 1 || b.homestead.placed[0].cy !== 1 || b.homestead.placed[0].rot !== 90) {
    problems.push('半新档格坐标被改');
  }
  if (c.homestead.ver !== 2 || c.homestead.placed.length !== 1) problems.push('已迁移档被改动');
  return {
    ok: problems.length === 0,
    detail: problems.length ? problems.join('；') : '三档迁移：ver=2、x/y 只读、cx/cy/rot 正确、doorQueue 齐、旧相册转条目',
  };
}

/* ---------------- Browser / CDP ---------------- */

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (!msg.id) {
        this.events.push({ method: msg.method, params: msg.params });
        return;
      }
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

  takeEvents(method) {
    const list = this.events.filter((event) => event.method === method);
    this.events = this.events.filter((event) => event.method !== method);
    return list;
  }
}

async function reachable(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(800) });
    return response.ok;
  } catch {
    return false;
  }
}

async function ensurePreview() {
  const flag = process.argv.indexOf('--base');
  const inline = process.argv.find((item) => item.startsWith('--base='));
  const base = inline
    ? inline.slice('--base='.length).replace(/\/$/, '')
    : flag >= 0 && process.argv[flag + 1]
      ? process.argv[flag + 1].replace(/\/$/, '')
      : `http://127.0.0.1:${DEFAULT_PORT}`;
  if (await reachable(base)) return { base, stop: () => undefined };
  if (!existsSync(join(ROOT, 'dist/index.html'))) {
    throw new Error('dist 不存在；先 pnpm build');
  }
  const vite = join(ROOT, 'node_modules/vite/bin/vite.js');
  if (!existsSync(vite)) throw new Error('vite 未安装；先 pnpm install');
  const child = spawn(
    process.execPath,
    [vite, 'preview', '--host', '127.0.0.1', '--port', String(DEFAULT_PORT), '--strictPort'],
    { cwd: ROOT, stdio: 'ignore' }
  );
  for (let index = 0; index < 60; index += 1) {
    if (await reachable(base)) return { base, stop: () => child.kill('SIGTERM') };
    await sleep(250);
  }
  child.kill('SIGTERM');
  throw new Error(`预览服务未就绪：${base}`);
}

async function openCdpTarget(base) {
  const response = await fetch(`http://127.0.0.1:${CHROME_PORT}/json/new?${encodeURIComponent(base)}`, {
    method: 'PUT',
  });
  const target = await response.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    ws.addEventListener('open', done);
    ws.addEventListener('error', fail);
  });
  return new Cdp(ws);
}

function createSeededSave() {
  // 浏览器侧用真实当前时间，避免固定 NOW 触发「离院」弹窗挡住指针
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: Date.now(),
  });
  save.homestead.owned = ['FU-01', 'FU-10', 'FU-06', 'FU-02'];
  return save;
}

async function browserChecks(base, cdp) {
  const evaluate = async (expression) => {
    const result = await cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? 'evaluate 失败');
    return result.result?.value;
  };

  const point = async (selector, index = null) => {
    const expression =
      index === null
        ? `(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`
        : `(()=>{const el=document.querySelectorAll(${JSON.stringify(selector)})[${index}];if(!el)return null;const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`;
    const pos = await evaluate(expression);
    if (!pos) throw new Error(`找不到 ${selector}[${index ?? ''}]`);
    return pos;
  };

  const click = async (selector) => {
    // 验收走 click 事件而非指针坐标：小院顶部会被引导条临时顶开，坐标点击易受布局时序影响
    const clicked = await evaluate(
      `(()=>{const el=document.querySelector(${JSON.stringify(
        selector
      )});if(!el)return false;el.click();return true;})()`
    );
    if (!clicked) throw new Error(`找不到 ${selector}`);
    await sleep(160);
  };

  const dragTo = async (selector, cellIndex) => {
    await evaluate(
      `(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(el)el.scrollIntoView({block:'nearest',inline:'center'});return true;})()`
    );
    await sleep(80);
    const from = await point(selector);
    const to = await point('.decor-cell', cellIndex);
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: from.x,
      y: from.y,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    });
    for (let step = 1; step <= 6; step += 1) {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: from.x + ((to.x - from.x) * step) / 6,
        y: from.y + ((to.y - from.y) * step) / 6,
        button: 'left',
        buttons: 1,
      });
      await sleep(20);
    }
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: to.x,
      y: to.y,
      button: 'left',
      buttons: 0,
      clickCount: 1,
    });
    await sleep(160);
  };

  const count = () =>
    evaluate(`Number((document.querySelector('.decor-count')?.textContent||'0/36').split('/')[0])`);

  const readTagPanel = () =>
    evaluate(`(()=>{
      const root=document.querySelector('.decor-tags');
      if(!root)return null;
      return {
        text: root.textContent || '',
        tags: [...root.querySelectorAll('.decor-tag')].map(el=>({tag:el.dataset.tag||'',level:el.dataset.level||''})),
        candidates: [...root.querySelectorAll('.decor-candidate')].map(el=>el.textContent||'')
      };
    })()`);

  const checkTagPanel = (label, panel) => {
    if (!panel) {
      tagProblems.push(`${label}: 缺少 .decor-tags`);
      return;
    }
    if (panel.tags.length !== 6) tagProblems.push(`${label}: 标签 ${panel.tags.length}≠6`);
    if (panel.candidates.length !== 3) tagProblems.push(`${label}: 候选 ${panel.candidates.length}≠3`);
    if (panel.candidates.some((text) => !text.includes('·'))) {
      tagProblems.push(`${label}: 候选缺名字/族名`);
    }
    if (/[0-9]/.test(panel.text)) tagProblems.push(`${label}: 面板出现数字`);
    if (/概率|保底|missStreak|%/.test(panel.text)) tagProblems.push(`${label}: 面板出现概率/保底`);
  };

  let seedScript = null;
  const seed = async () => {
    if (seedScript) {
      await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seedScript });
    }
    const added = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{localStorage.setItem('qishou.save.v3', ${JSON.stringify(
        JSON.stringify(createSeededSave())
      )});}catch(e){}`,
    });
    seedScript = added.identifier;
    await cdp.send('Page.navigate', { url: `${base}/#yard` });
    await cdp.send('Page.reload');
    await sleep(1800);
    await evaluate(
      `(()=>{const skip=document.querySelector('.guide-actions .btn-ghost');if(skip)skip.click();return true;})()`
    );
    await sleep(200);
  };

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');

  const viewportProblems = [];
  const refreshProblems = [];
  const tagProblems = [];

  for (const viewport of VIEWPORTS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await seed();
    await click('.yard-decor');
    await sleep(360);

    const emptyPanel = await readTagPanel();
    checkTagPanel(`${viewport.width} 空院`, emptyPanel);
    if (emptyPanel && emptyPanel.tags.some((item) => item.level !== '0')) {
      tagProblems.push(`${viewport.width} 空院: 有标签非未亮`);
    }

    const geometry = await evaluate(`(()=>{
      const rect=(s)=>{const el=document.querySelector(s);if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,top:r.top};};
      const cells=[...document.querySelectorAll('.decor-cell')];
      return {
        active: !!document.querySelector('.page-decor.is-active'),
        cell: cells[0]?.getBoundingClientRect().width ?? 0,
        grid: rect('.decor-grid'),
        panel: rect('.decor-panel'),
        dock: rect('.dock'),
        scroll: document.documentElement.scrollWidth,
        inner: innerWidth
      };
    })()`);
    if (!geometry.active) viewportProblems.push(`${viewport.width}: 布置页未激活`);
    if (Math.abs(geometry.cell - viewport.cell) > 0.6) {
      viewportProblems.push(`${viewport.width}: 格宽 ${geometry.cell}≠${viewport.cell}`);
    }
    if (geometry.cell < 44) viewportProblems.push(`${viewport.width}: 格宽 <44`);
    if (geometry.grid.bottom > geometry.panel.top + 0.5) {
      viewportProblems.push(`${viewport.width}: 面板压网格 ${geometry.grid.bottom}>${geometry.panel.top}`);
    }
    if (geometry.panel.bottom > geometry.dock.top + 0.5) {
      viewportProblems.push(`${viewport.width}: 面板压底栏 ${geometry.panel.bottom}>${geometry.dock.top}`);
    }
    if (geometry.scroll > geometry.inner) viewportProblems.push(`${viewport.width}: 横向滚动`);

    await dragTo('[data-furniture="FU-01"]', 0);
    await dragTo('[data-furniture="FU-10"]', 11);
    await dragTo('[data-furniture="FU-06"]', 18);
    const total = await count();
    if (total !== 3) refreshProblems.push(`${viewport.width}: 拖入后 ${total} 件≠3`);

    const placedPanel = await readTagPanel();
    checkTagPanel(`${viewport.width} 摆三件`, placedPanel);
    if (placedPanel) {
      const levelOf = (tag) => placedPanel.tags.find((item) => item.tag === tag)?.level;
      if (levelOf('flower') !== '1' || levelOf('warm') !== '1' || levelOf('sun') !== '0') {
        tagProblems.push(
          `${viewport.width} 摆三件: 花香=${levelOf('flower')} 温暖=${levelOf('warm')} 向阳=${levelOf('sun')}`
        );
      }
    }
    await click('.decor-tools .btn-primary');
    await sleep(220);
    const saved = await evaluate(`(()=>{
      try{
        const raw=JSON.parse(localStorage.getItem('qishou.save.v3'));
        return {ver:raw.homestead.ver, n:raw.homestead.placed.length, tags:raw.homestead.tags};
      }catch(e){return {error:String(e)};}
    })()`);
    if (saved.ver !== 2 || saved.n !== 3) {
      refreshProblems.push(`${viewport.width}: 保存后 ver=${saved.ver} n=${saved.n}`);
    }
    await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seedScript });
    seedScript = null;
    await cdp.send('Page.reload');
    await sleep(1800);
    const restored = await evaluate(`(()=>({
      count: document.querySelector('.decor-count')?.textContent ?? '',
      occupied: document.querySelectorAll('.decor-cell.is-occupied').length
    }))()`);
    if (restored.count !== '3/36' || restored.occupied !== 6) {
      refreshProblems.push(
        `${viewport.width}: 刷新后 ${restored.count} / ${restored.occupied} 格≠6`
      );
    }
  }

  await record('B1', '三档视口：布置页、格宽 ≥44、面板不压网格/底栏、无横向滚动', () => ({
    ok: viewportProblems.length === 0,
    detail: viewportProblems.join('；') || '360/390/430 全部通过',
  }));

  await record('B2', '布置保存→刷新还原（三档）', () => ({
    ok: refreshProblems.length === 0,
    detail: refreshProblems.join('；') || '三档均 3/36、占用 6 格、ver=2',
  }));

  // B3：只在 360 跑满院，避免三档重复
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 360,
    height: 640,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await seed();
  await click('.yard-decor');
  await sleep(320);
  const filled = await evaluate(`(()=>{
    const card=document.querySelector('[data-furniture="FU-01"]');
    const cells=[...document.querySelectorAll('.decor-cell')];
    let placed=0;
    for(const cell of cells){
      if(cell.dataset.itemId) continue;
      card.click();
      cell.click();
      placed+=1;
    }
    return {placed, count:document.querySelector('.decor-count')?.textContent ?? ''};
  })()`);
  const over = await evaluate(`(()=>{
    const card=document.querySelector('[data-furniture="FU-01"]');
    const cells=[...document.querySelectorAll('.decor-cell')];
    card.click();
    cells[0].click();
    return {count:document.querySelector('.decor-count')?.textContent ?? '', toast:document.querySelector('.toast')?.textContent ?? ''};
  })()`);
  await click('.decor-tools .btn-primary');
  await sleep(220);
  const capacity = await evaluate(`(()=>{
    try{const raw=JSON.parse(localStorage.getItem('qishou.save.v3'));return raw.homestead.placed.length;}catch(e){return -1;}
  })()`);
  if (seedScript) {
    await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seedScript });
    seedScript = null;
  }
  await cdp.send('Page.reload');
  await sleep(1800);
  const capacityAfter = await evaluate(
    `document.querySelector('.decor-count')?.textContent ?? ''`
  );
  await record('B3', '36 格满院保存→刷新', () => ({
    ok:
      filled.count === '36/36' &&
      over.count === '36/36' &&
      capacity === 36 &&
      capacityAfter === '36/36',
    detail: `补满 ${filled.placed} 件、第 37 件后 ${over.count}（提示「${over.toast}」）、落盘 ${capacity}、刷新 ${capacityAfter}`,
  }));

  // B6：三档亮度 ── 同款花香摆 3 件转明亮（P-11 ≥3）
  await seed();
  await click('.yard-decor');
  await sleep(320);
  await dragTo('[data-furniture="FU-10"]', 0);
  await dragTo('[data-furniture="FU-10"]', 1);
  await dragTo('[data-furniture="FU-10"]', 2);
  const brightPanel = await readTagPanel();
  checkTagPanel('摆三件花香', brightPanel);
  if (brightPanel) {
    const levelOf = (tag) => brightPanel.tags.find((item) => item.tag === tag)?.level;
    if (levelOf('flower') !== '2') {
      tagProblems.push(`摆三件花香: 花香=${levelOf('flower')}≠2（明亮）`);
    }
  }
  await record('B6', 'TAG 气质面板：六标签 data-tag/data-level、候选 3 只、无数字/概率', () => ({
    ok: tagProblems.length === 0,
    detail: tagProblems.join('；') || '空院全未亮、1–2 微亮、3 件明亮、候选 3 只（名字·族名），无数字/概率',
  }));

  // B4：网络请求（全量事件）
  const requests = cdp.takeEvents('Network.requestWillBeSent').map((event) => event.params.request.url);
  const responses = cdp.takeEvents('Network.responseReceived').map((event) => ({
    url: event.params.response.url,
    status: event.params.response.status,
  }));
  const external = [...new Set(requests.filter((url) => !url.startsWith(base) && !url.startsWith('data:')))];
  const failed = [...new Set(responses.filter((item) => item.status >= 400).map((item) => `${item.status} ${item.url}`))];
  await record('B4', '网络请求：无外部域、无 4xx（家具图未到位时应为红）', () => ({
    ok: external.length === 0 && failed.length === 0,
    detail: `外部请求 ${external.length}；4xx ${failed.length}${failed.length ? `，例：${failed.slice(0, 3).join('、')}` : ''}`,
  }));

  // B5：单文件 0 个 http(s) 请求
  const before = cdp.events.length;
  await cdp.send('Page.navigate', { url: pathToFileURL(SINGLE).href });
  await sleep(1600);
  const singleRequests = cdp.events
    .slice(before)
    .filter((event) => event.method === 'Network.requestWillBeSent')
    .map((event) => event.params.request.url)
    .filter((url) => /^https?:/i.test(url));
  await record('B5', '单文件形态 0 个 http(s) 请求', () => ({
    ok: singleRequests.length === 0,
    detail: `http(s) 请求 ${singleRequests.length}${singleRequests.length ? `：${singleRequests.slice(0, 3).join('、')}` : ''}`,
  }));
}

/* ---------------- main ---------------- */

async function main() {
  await record('A1', '单文件体积 ≤1,992,294 B（1.90 MiB）且无外链', checkSingleFile);
  await record('A2', '24 件家具 manifest 与 72 张资源', async () => {
    const out = await checkFurnitureAssets();
    return { ok: out.ok, detail: out.first ? `${out.detail}；首个问题：${out.first}` : out.detail };
  });
  await record('A3', '36 格上限与第 37 件拦截', checkCap36);
  await record('A4', 'TAG 气质计数与三档（P-11 阈值）', checkYardTags);
  await record('A5', '旧档三档迁移（无 ver / ver=1 / ver=2）', checkMigrations);
  await record('A6', 'CNT 12 件 2×2；9 件填满 36 格、第 10 件被拒', checkFootprint12);
  await record('A7', 'A1-MIG-07 重叠/已下架件退回 owned，总件数不减', checkMigrationOwned);

  let preview = null;
  let chrome = null;
  try {
    if (!existsSync(CHROME)) throw new Error(`未找到 Chromium：${CHROME}`);
    preview = await ensurePreview();
    chrome = spawn(
      CHROME,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--hide-scrollbars',
        '--allow-file-access-from-files',
        `--remote-debugging-port=${CHROME_PORT}`,
        `--user-data-dir=/tmp/b6-accept-${process.pid}`,
        'about:blank',
      ],
      { stdio: 'ignore' }
    );
    for (let index = 0; index < 80; index += 1) {
      try {
        const response = await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`);
        if (response.ok) break;
      } catch {
        // 还没起来
      }
      await sleep(120);
    }
    const cdp = await openCdpTarget(preview.base);
    await browserChecks(preview.base, cdp);
  } catch (error) {
    const detail = String(error && error.message ? error.message : error);
    for (const [id, title] of [
      ['B1', '三档视口'],
      ['B2', '布置保存→刷新还原'],
      ['B3', '36 格满院保存→刷新'],
      ['B4', '网络请求'],
      ['B5', '单文件 0 个 http(s) 请求'],
    ]) {
      results.push({ id, title, ok: false, detail: `未执行：${detail}` });
    }
  } finally {
    if (chrome) chrome.kill('SIGTERM');
    if (preview) preview.stop();
  }

  console.log('\n=== A-1 批次 6 验收骨架 ===\n');
  for (const item of results) {
    console.log(`[${item.ok ? 'PASS' : 'FAIL'}] ${item.id} ${item.title}`);
    if (item.detail) console.log(`       ${item.detail}`);
  }
  const pass = results.filter((item) => item.ok).length;
  const fail = results.length - pass;
  console.log(`\n${pass} PASS / ${fail} FAIL / ${results.length} 项`);
  if (fail > 0) {
    console.log('提示：家具图未到位时 A2、B4 应为红；其余红项需单独排查。');
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
