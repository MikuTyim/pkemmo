#!/usr/bin/env node
/**
 * QA-A1 可执行骨架（A-1 整刀验收）
 * 用例口径见 docs/v3/QA-A1-CASES.md；本脚本覆盖其中可自动化的部分：
 *   - 三档视口截图（360／390／430）
 *   - 存档导出比对（载入 → 导出 → 重载 → 比对；三档迁移 fixture）
 *   - 发布形态网络请求计数（CDP Network）
 *   - 单文件体积与自包含检查
 *
 * 未实现的能力不静默跳过：输出 FAIL/UNIMPL 并给出「缺什么、在哪找、怎么复现」。
 *
 * 用法：
 *   node v3-handoff/qa-a1/qa-a1.mjs
 *   node v3-handoff/qa-a1/qa-a1.mjs --single dist-single/index.html
 *   node v3-handoff/qa-a1/qa-a1.mjs --base http://127.0.0.1:5180
 *   node v3-handoff/qa-a1/qa-a1.mjs --only MIG,TAG,GEO --out qa-shots/v3a/b6
 *   node v3-handoff/qa-a1/qa-a1.mjs --allow-pending   # 只有 UNIMPL/SKIP 时退出码 0
 *
 * 退出码：0 全 PASS（或 --allow-pending 下仅待实现）；1 存在 FAIL/UNIMPL；2 环境不可用。
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SAVE_KEY = 'qishou.save.v3';
const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];
const SELECTORS = {
  decorEntry: [
    '.yard-decor',
    '[data-action="decor"]',
    '.decor-entry',
    '.yard-top .btn-decor',
    '[aria-label="布置"]',
    '[title="布置"]',
  ],
  decorRoot: '.decor-grid, .decor-board, .decor-panel, .decor-cell',
  decorCell: '.decor-cell',
  decorCard: '.decor-card, .decor-item, .furniture-card',
  decorRotate: '.decor-rotate, [data-action="rotate"]',
  decorSave: '.decor-save, [data-action="save"]',
  decorToast: '.decor-toast, .toast, .decor-hint, .decor-tip',
};

/* ---------------- 参数 ---------------- */

function parseArgs(argv) {
  const args = {
    base: '',
    single: '',
    out: 'qa-shots/v3a/b6',
    only: [],
    chrome: '/opt/google/chrome/chrome',
    port: 5188,
    allowPending: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key === '--base') args.base = next;
    else if (key === '--single') args.single = next;
    else if (key === '--out') args.out = next;
    else if (key === '--only') args.only = next.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    else if (key === '--chrome') args.chrome = next;
    else if (key === '--port') args.port = Number(next);
    else if (key === '--allow-pending') args.allowPending = true;
  }
  return args;
}

const ARGS = parseArgs(process.argv.slice(2));
const OUT_DIR = resolve(ROOT, ARGS.out);
mkdirSync(OUT_DIR, { recursive: true });

const results = [];
const consoleErrors = [];
const netRequests = [];
let SAVE_TEMPLATE = null;
let saveImportError = '';

function wanted(group) {
  return ARGS.only.length === 0 || ARGS.only.includes(group);
}

function record(id, title, status, reason = '', evidence = '') {
  results.push({ id, title, status, reason, evidence });
  const tag = { PASS: 'PASS', FAIL: 'FAIL', UNIMPL: 'UNIMPL', SKIP: 'SKIP' }[status] ?? status;
  const tail = reason ? ` · ${reason}` : '';
  console.log(`[${tag}] ${id} ${title}${tail}`);
}

const pass = (id, title, evidence = '') => record(id, title, 'PASS', '', evidence);
const fail = (id, title, reason, evidence = '') => record(id, title, 'FAIL', reason, evidence);
const unimplemented = (id, title, reason, evidence = '') => record(id, title, 'UNIMPL', reason, evidence);
const skip = (id, title, reason, evidence = '') => record(id, title, 'SKIP', reason, evidence);

/* ---------------- 静态服务（单文件／dist 目录） ---------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function startServer(entry) {
  const single = statSync(entry).isFile();
  const server = createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (url === '/favicon.ico') {
      res.writeHead(404).end();
      return;
    }
    let file = single ? entry : join(entry, url === '/' ? 'index.html' : url);
    if (!existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((done, failStart) => {
    server.once('error', failStart);
    server.listen(ARGS.port, '127.0.0.1', () => done(server));
  });
}

/* ---------------- CDP 会话 ---------------- */

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id) {
        const task = this.pending.get(msg.id);
        if (!task) return;
        this.pending.delete(msg.id);
        if (msg.error) task.reject(new Error(msg.error.message));
        else task.resolve(msg.result);
        return;
      }
      const list = this.handlers.get(msg.method);
      if (list) for (const cb of list) cb(msg.params);
    });
  }

  on(method, cb) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(cb);
  }

  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((resolveSend, reject) => {
      this.pending.set(id, { resolve: resolveSend, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function waitEndpoint(port) {
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return;
    } catch {
      /* 等 Chrome 起 */
    }
    await sleep(120);
  }
  throw new Error('Chrome 调试端口未就绪');
}

class Session {
  constructor(cdp, base) {
    this.cdp = cdp;
    this.base = base;
    this.injected = '';
  }

  async evaluate(expression) {
    const result = await this.cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      timeout: 8000,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? '页面求值异常');
    }
    return result.result?.value;
  }

  async shot(name) {
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png' });
    const file = join(OUT_DIR, name);
    writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  }

  async viewport(width, height) {
    await this.cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: true,
    });
  }

  async injectSave(save) {
    if (this.injected) {
      await this.cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.injected });
      this.injected = '';
    }
    const created = await this.cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(
        JSON.stringify(save)
      )});}catch(e){}`,
    });
    this.injected = created.identifier;
    await this.cdp.send('Page.reload');
    await sleep(1200);
    await this.waitReady();
  }

  async waitReady() {
    for (let i = 0; i < 60; i += 1) {
      const ready = await this.evaluate(
        `document.readyState === 'complete' && !!document.body && !!document.querySelector('body > *')`
      ).catch(() => false);
      if (ready) return true;
      await sleep(120);
    }
    return false;
  }

  async readSaveText() {
    return await this.evaluate(`localStorage.getItem(${JSON.stringify(SAVE_KEY)})`);
  }

  async readSave() {
    const text = await this.readSaveText();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  async openDecor() {
    const found = await this.evaluate(`(() => {
      if (document.querySelector(${JSON.stringify(SELECTORS.decorRoot)})) return { ok: true, via: 'already' };
      const sels = ${JSON.stringify(SELECTORS.decorEntry)};
      for (const s of sels) {
        const el = document.querySelector(s);
        if (el) { el.click(); return { ok: true, via: s }; }
      }
      const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '布置');
      if (btn) { btn.click(); return { ok: true, via: 'text:布置' }; }
      return { ok: false, via: '', tried: sels.concat('text:布置') };
    })()`);
    await sleep(450);
    const root = await this.evaluate(`!!document.querySelector(${JSON.stringify(SELECTORS.decorRoot)})`);
    return { ...found, root };
  }

  async decorMetrics() {
    return await this.evaluate(`(() => {
      const cells = [...document.querySelectorAll(${JSON.stringify(SELECTORS.decorCell)})];
      const widths = cells.map((c) => c.getBoundingClientRect().width).filter((w) => w > 0);
      const counterEl = document.querySelector('.decor-count, .decor-limit, .decor-total');
      return {
        cellCount: cells.length,
        minCellWidth: widths.length ? Math.min(...widths) : 0,
        occupied: document.querySelectorAll('.decor-cell.is-occupied').length,
        selected: document.querySelectorAll('.decor-cell.is-selected').length,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        counter: (counterEl?.textContent || '').trim(),
        hasRotate: !!document.querySelector(${JSON.stringify(SELECTORS.decorRotate)}),
        hasSave: !!document.querySelector(${JSON.stringify(SELECTORS.decorSave)}),
      };
    })()`);
  }

  async clickFirstCell() {
    return await this.evaluate(`(() => {
      const cell = document.querySelector(${JSON.stringify(SELECTORS.decorCell)});
      if (!cell) return false;
      cell.click();
      return true;
    })()`);
  }

  async clickFirstCard() {
    return await this.evaluate(`(() => {
      const card = document.querySelector(${JSON.stringify(SELECTORS.decorCard)});
      if (!card) return false;
      card.click();
      return true;
    })()`);
  }

  async clickRotate() {
    return await this.evaluate(`(() => {
      const btn = document.querySelector(${JSON.stringify(SELECTORS.decorRotate)});
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
  }

  async clickSave() {
    return await this.evaluate(`(() => {
      const btn = document.querySelector(${JSON.stringify(SELECTORS.decorSave)});
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
  }

  async toastText() {
    return await this.evaluate(`(() => {
      const nodes = [...document.querySelectorAll(${JSON.stringify(SELECTORS.decorToast)})];
      return nodes.map((n) => (n.textContent || '').trim()).filter(Boolean).join(' | ');
    })()`);
  }
}

/* ---------------- fixture ---------------- */

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function withHomestead(save, patch) {
  const next = clone(save);
  next.homestead = { ...(next.homestead ?? {}), ...patch };
  return next;
}

function placedEntry(index, furnitureId, cx, cy, rot = 0, extra = {}) {
  return {
    id: `qa-${index}`,
    furnitureId,
    x: (cx + 0.5) / 6,
    y: (cy + 0.5) / 6,
    cx,
    cy,
    rot,
    layer: 0,
    color: 0,
    ...extra,
  };
}

function tagInfo(homestead) {
  const raw = homestead?.tags;
  if (Array.isArray(raw)) {
    const counts = {};
    for (const item of raw) {
      if (typeof item === 'string') counts[item] = (counts[item] ?? 0) + 1;
      else if (item && typeof item === 'object') {
        const name = item.tag ?? item.id ?? item.name;
        if (name) counts[name] = Number(item.count ?? 1);
      }
    }
    return { shape: 'array', list: raw, counts };
  }
  if (raw && typeof raw === 'object') {
    const counts = {};
    for (const [key, value] of Object.entries(raw)) if (typeof value === 'number') counts[key] = value;
    return { shape: 'object', list: Object.keys(counts), counts };
  }
  return { shape: 'none', list: [], counts: {} };
}

/* ---------------- 用例实现 ---------------- */

async function loadTemplate(session) {
  const text = await session.readSaveText();
  if (text) {
    try {
      SAVE_TEMPLATE = JSON.parse(text);
      return true;
    } catch {
      /* 落到导入 */
    }
  }
  return false;
}

async function caseEnv(session) {
  if (!wanted('ENV')) return;
  const title = await session.evaluate(`document.title || ''`);
  if (title !== undefined) pass('ENV-01', '页面可打开且脚本可注入', `title=${JSON.stringify(title)}`);
  else fail('ENV-01', '页面可打开且脚本可注入', 'document.title 读取失败：页面未就绪');

  if (SAVE_TEMPLATE) pass('ENV-02', `存档可导出（${SAVE_KEY}）`, `${JSON.stringify(SAVE_TEMPLATE).length} 字节`);
  else if (saveImportError) fail('ENV-02', '存档可导出', `存档模板不可用：${saveImportError}`);
  else unimplemented('ENV-02', '存档可导出', '启动后 localStorage 无存档，且 src/core/save.ts 不可导入');
}

async function caseGeo(session) {
  if (!wanted('GEO')) return;
  const shots = [];
  let geometry = null;
  for (const vp of VIEWPORTS) {
    const geoId = `A1-GEO-0${VIEWPORTS.indexOf(vp) + 1}`;
    await session.viewport(vp.width, vp.height);
    await sleep(250);
    const open = await session.openDecor();
    if (!open.root) {
      await session.shot(`a1-home-${vp.width}.png`);
      unimplemented(
        geoId,
        `${vp.width} 宽布置页格宽 ≥44`,
        `布置页未渲染：入口候选 ${open.tried ? open.tried.join('/') : '无'} 均未命中，且无 ${SELECTORS.decorRoot}`,
        `a1-home-${vp.width}.png`
      );
      continue;
    }
    const metrics = await session.decorMetrics();
    shots.push(await session.shot(`a1-decor-${vp.width}.png`));
    geometry = geometry ?? metrics;
    const expected = Math.floor((vp.width - 24 - 4 * 5) / 6);
    if (metrics.minCellWidth >= 44) {
      pass(
        geoId,
        `${vp.width} 宽格宽 ≥44（期望 ${expected}）`,
        `实测 ${metrics.minCellWidth.toFixed(1)}px，格数 ${metrics.cellCount}，截图 ${shots[shots.length - 1]}`
      );
    } else {
      fail(
        geoId,
        `${vp.width} 宽格宽 ≥44（期望 ${expected}）`,
        `实测 ${metrics.minCellWidth.toFixed(1)}px < 44；应改 5×5 并回填坐标（A-1-YARD-GRID §1）`,
        `a1-decor-${vp.width}.png`
      );
    }
  }
  if (geometry) {
    if (geometry.scrollWidth <= geometry.innerWidth + 1) {
      pass('A1-GEO-04', '三档无横向滚动', `scrollWidth ${geometry.scrollWidth} ≤ innerWidth ${geometry.innerWidth}`);
    } else {
      fail(
        'A1-GEO-04',
        '三档无横向滚动',
        `scrollWidth ${geometry.scrollWidth} > innerWidth ${geometry.innerWidth}`,
        'a1-decor-360.png'
      );
    }
  } else {
    unimplemented('A1-GEO-04', '三档无横向滚动', '布置页不可用，无法测量滚动宽度');
  }
  skip('A1-GEO-05', '<44 降级 5×5 探针（320 宽）', '人工探针，脚本不注入 320 宽；触发后按 S2 记录');
}

async function caseDecor(session) {
  if (!wanted('DEC')) return;
  const open = await session.openDecor();
  if (!open.root) {
    unimplemented(
      'A1-DEC-01',
      '布置页独立子页可进入',
      `未找到布置页：入口 ${open.tried ? open.tried.join(' / ') : '无'}；根节点 ${SELECTORS.decorRoot} 不存在（A-1 批次 4 未合并到当前构建）`
    );
    for (const [id, title] of [
      ['A1-DEC-02', '合成→摆放→旋转→收纳→重进还原'],
      ['A1-DEC-04', '同格冲突拒绝并提示'],
      ['A1-DEC-05', '2×2 四格选中'],
      ['A1-DEC-06', 'rot:4/rot:2 旋转分级'],
    ]) {
      unimplemented(id, title, '依赖 A1-DEC-01：布置页未渲染，无法派发交互');
    }
    return;
  }
  pass('A1-DEC-01', '布置页独立子页可进入', `入口 ${open.via}`);

  // 摆一件 → 旋转 → 保存 → 重载比对
  const before = await session.readSave();
  const cardOk = await session.clickFirstCard();
  const cellOk = await session.clickFirstCell();
  await sleep(350);
  const afterPlace = await session.readSave();
  if (!cardOk || !cellOk) {
    unimplemented(
      'A1-DEC-02',
      '合成→摆放→旋转→收纳→重进还原',
      `家具卡片或格子不可点：card=${cardOk} cell=${cellOk}（选择器 ${SELECTORS.decorCard} / ${SELECTORS.decorCell}）`
    );
  } else if ((afterPlace?.homestead?.placed?.length ?? 0) <= (before?.homestead?.placed?.length ?? 0)) {
    fail(
      'A1-DEC-02',
      '合成→摆放→旋转→收纳→重进还原',
      `点击后 placed 未增加：before=${before?.homestead?.placed?.length ?? 0} after=${afterPlace?.homestead?.placed?.length ?? 0}`
    );
  } else {
    const rotatable = await session.clickRotate();
    await sleep(250);
    const rotated = await session.readSave();
    const rot = rotated?.homestead?.placed?.at(-1)?.rot;
    if (!rotatable) {
      fail('A1-DEC-02', '合成→摆放→旋转→收纳→重进还原', '旋转按钮缺失（.decor-rotate）');
    } else if (![0, 90, 180, 270].includes(rot)) {
      fail('A1-DEC-02', '合成→摆放→旋转→收纳→重进还原', `旋转后 rot=${rot} 不在 0/90/180/270`);
    } else {
      const saved = await session.clickSave();
      await sleep(600);
      const first = JSON.stringify(rotated?.homestead?.placed ?? []);
      await session.cdp.send('Page.reload');
      await sleep(1200);
      await session.waitReady();
      const reloaded = await session.readSave();
      const second = JSON.stringify(reloaded?.homestead?.placed ?? []);
      if (!saved) unimplemented('A1-DEC-02', '合成→摆放→旋转→收纳→重进还原', '保存按钮缺失（.decor-save），无法验证重进还原');
      else if (first === second) pass('A1-DEC-02', '合成→摆放→旋转→收纳→重进还原', `rot=${rot}，重载后 placed 等值`);
      else fail('A1-DEC-02', '合成→摆放→旋转→收纳→重进还原', '重载后 placed 与保存前不一致');
    }
  }

  const metrics = await session.decorMetrics();
  if (metrics.selected === 4) pass('A1-DEC-05', '2×2 四格选中', 'selected=4');
  else unimplemented('A1-DEC-05', '2×2 四格选中', `未构造出 2×2 选中态：selected=${metrics.selected}（需先放入 2×2 件并点选）`);

  unimplemented('A1-DEC-04', '同格冲突拒绝并提示', '需拖拽或二段落格才能构造冲突，骨架暂未派发 pointer 序列');
  unimplemented('A1-DEC-06', 'rot:4/rot:2 旋转分级', '需分别放入 FU-01/FU-02 并逐次旋转，建议在 A-1 构建上扩展');
}

async function caseCap(session) {
  if (!wanted('CAP')) return;
  if (!SAVE_TEMPLATE) {
    unimplemented('A1-CAP-01', '36 格满后第 37 件被拒', '无存档模板可用，无法注入满格 fixture');
    return;
  }
  const full = [];
  for (let cy = 0; cy < 6; cy += 1) {
    for (let cx = 0; cx < 6; cx += 1) {
      full.push(placedEntry(full.length, 'FU-01', cx, cy, 0));
    }
  }
  await session.injectSave(withHomestead(SAVE_TEMPLATE, { placed: full, tags: [], ver: 2 }));
  const loaded = await session.readSave();
  const count = loaded?.homestead?.placed?.length ?? 0;
  const open = await session.openDecor();
  let added = false;
  if (open.root) {
    await session.clickFirstCard();
    await session.clickFirstCell();
    await sleep(350);
    const after = await session.readSave();
    added = (after?.homestead?.placed?.length ?? 0) > count;
    const toast = await session.toastText();
    if (!added && toast) pass('A1-CAP-01', '36 格满后第 37 件被拒', `落盘仍 ${count}，提示「${toast}」`);
    else if (!added) fail('A1-CAP-01', '36 格满后第 37 件被拒', `落盘仍 ${count}，但无任何提示（S3）`);
    else fail('A1-CAP-01', '36 格满后第 37 件被拒', `第 37 件被写入：${count} → ${after?.homestead?.placed?.length}`);
  } else if (count === 36) {
    skip('A1-CAP-01', '36 格满后第 37 件被拒', `满格存档载入后保留 ${count} 件，但布置页不可用，无法验证第 37 件拦截`);
  } else {
    fail('A1-CAP-01', '36 格满后第 37 件被拒', `注入 36 件后存档只剩 ${count} 件，满格 fixture 被丢件`);
  }

  const preset41 = Array.from({ length: 41 }, (_, i) => placedEntry(i, 'FU-01', i % 6, Math.floor(i / 6), 0));
  const owned48 = Array.from({ length: 48 }, (_, i) => `FU-${String((i % 24) + 1).padStart(2, '0')}`);
  await session.injectSave(
    withHomestead(SAVE_TEMPLATE, {
      ver: 2,
      placed: [],
      presets: [{ name: 'qa-cap', items: preset41 }],
      owned: owned48,
      tags: [],
    })
  );
  const capped = await session.readSave();
  const presetLen = capped?.homestead?.presets?.[0]?.items?.length ?? -1;
  const ownedLen = capped?.homestead?.owned?.length ?? -1;
  if (presetLen >= 0 && presetLen <= 36 && ownedLen >= 0 && ownedLen <= 44) {
    pass('A1-CAP-04', '预设封顶 36、拥有限 44', `preset=${presetLen} owned=${ownedLen}`);
  } else {
    fail(
      'A1-CAP-04',
      '预设封顶 36、拥有限 44',
      `preset=${presetLen}（期望 ≤36）homestead.owned=${ownedLen < 0 ? '字段缺失' : ownedLen}（期望 ≤44）`
    );
  }
}

async function caseTag(session) {
  if (!wanted('TAG')) return;
  if (!SAVE_TEMPLATE) {
    unimplemented('A1-TAG-01', '空院 tags 为空', '无存档模板可用');
    return;
  }
  await session.injectSave(withHomestead(SAVE_TEMPLATE, { placed: [], tags: [], ver: 2 }));
  const empty = tagInfo((await session.readSave())?.homestead);
  if (empty.list.length === 0) pass('A1-TAG-01', '空院 tags 为空且不回退默认', `shape=${empty.shape}`);
  else fail('A1-TAG-01', '空院 tags 为空且不回退默认', `空院仍带标签：${JSON.stringify(empty.list)}（疑似回退「安静＋温暖」）`);

  const one = [placedEntry(0, 'FU-10', 0, 0, 0)];
  await session.injectSave(withHomestead(SAVE_TEMPLATE, { placed: one, tags: [], ver: 2 }));
  const oneInfo = tagInfo((await session.readSave())?.homestead);
  const oneOk = (oneInfo.counts['花香'] ?? (oneInfo.list.includes('花香') ? 1 : 0)) >= 1;
  const three = [
    placedEntry(0, 'FU-10', 0, 0, 0),
    placedEntry(1, 'FU-12', 2, 0, 0),
    placedEntry(2, 'FU-21', 4, 0, 0),
  ];
  await session.injectSave(withHomestead(SAVE_TEMPLATE, { placed: three, tags: [], ver: 2 }));
  const threeInfo = tagInfo((await session.readSave())?.homestead);
  const threeCount = threeInfo.counts['花香'] ?? (threeInfo.list.includes('花香') ? 1 : 0);
  if (oneOk && threeCount >= 3) {
    pass('A1-TAG-02', '1 件微亮、3 件明亮', `1 件=花香×${oneInfo.counts['花香'] ?? 1}，3 件=花香×${threeCount}`);
  } else {
    fail('A1-TAG-02', '1 件微亮、3 件明亮', `重算结果不符：1 件=${JSON.stringify(oneInfo)}；3 件=${JSON.stringify(threeInfo)}`);
  }

  const noTags = clone(SAVE_TEMPLATE);
  noTags.homestead = { ...noTags.homestead, placed: three, ver: 2 };
  delete noTags.homestead.tags;
  await session.injectSave(noTags);
  const backfill = tagInfo((await session.readSave())?.homestead);
  if (backfill.list.length > 0) pass('A1-TAG-06', '旧档无 tags 回填后立即重算', JSON.stringify(backfill.list));
  else fail('A1-TAG-06', '旧档无 tags 回填后立即重算', '载入后 tags 仍为空，未触发重算（G2 ⑤）');
}

async function caseMig(session) {
  if (!wanted('MIG')) return;
  if (!SAVE_TEMPLATE) {
    unimplemented('A1-MIG-01', 'V1 旧档迁移', '无存档模板可用');
    return;
  }

  // MIG-01：无 ver，仅 x/y
  const v1 = withHomestead(SAVE_TEMPLATE, {
    placed: [
      placedEntry(0, 'FU-01', 0, 0, 0, { x: 0.2, y: 0.4, cx: undefined, cy: undefined }),
      placedEntry(1, 'FU-10', 0, 0, 0, { x: 0.9, y: 0.6, cx: undefined, cy: undefined }),
    ],
    owned: ['FU-01', 'FU-10', 'FU-20'],
    tags: [],
  });
  delete v1.homestead.ver;
  for (const item of v1.homestead.placed) {
    delete item.cx;
    delete item.cy;
    delete item.rot;
  }
  await session.injectSave(v1);
  const out1 = await session.readSave();
  const h1 = out1?.homestead ?? {};
  const p1 = h1.placed ?? [];
  const okVer = h1.ver === 2;
  const okCoord =
    p1[0]?.cx === 1 && p1[0]?.cy === 2 && p1[1]?.cx === 5 && p1[1]?.cy === 3;
  const okXY = p1[0]?.x === 0.2 && p1[0]?.y === 0.4;
  const okOwned = (h1.owned ?? []).length === 3;
  if (okVer && okCoord && okXY && okOwned) {
    pass('A1-MIG-01', 'V1 旧档：ver=2、cx/cy 折算、x/y 不写回、已购不丢', '逐条对表通过');
  } else {
    fail(
      'A1-MIG-01',
      'V1 旧档：ver=2、cx/cy 折算、x/y 不写回、已购不丢',
      `ver=${h1.ver ?? '字段缺失'} cx/cy=${JSON.stringify(p1.map((p) => [p.cx, p.cy]))} x/y=${JSON.stringify(p1.map((p) => [p.x, p.y]))} homestead.owned=${Array.isArray(h1.owned) ? h1.owned.length : '字段缺失'}`,
      'a1-mig-v1.json'
    );
  }
  writeFileSync(join(OUT_DIR, 'a1-mig-v1.json'), JSON.stringify(out1?.homestead ?? null, null, 2));

  // MIG-02：ver=1 且已有 cx/cy/rot，不被 x/y 反算覆盖
  const v2 = withHomestead(SAVE_TEMPLATE, {
    ver: 1,
    placed: [placedEntry(0, 'FU-06', 4, 2, 90, { x: 0.1, y: 0.1 })],
    tags: [],
  });
  await session.injectSave(v2);
  const out2 = await session.readSave();
  const h2 = out2?.homestead ?? {};
  const p2 = h2.placed?.[0] ?? {};
  if (h2.ver === 2 && p2.cx === 4 && p2.cy === 2 && p2.rot === 90) {
    pass('A1-MIG-02', 'V2 半新档：格坐标与 rot 保留', 'cx=4 cy=2 rot=90 未被 x/y 覆盖');
  } else {
    fail(
      'A1-MIG-02',
      'V2 半新档：格坐标与 rot 保留',
      `ver=${h2.ver} cx=${p2.cx} cy=${p2.cy} rot=${p2.rot}（期望 2/4/2/90；若为 floor(0.1*6)=0 说明被 x/y 反算覆盖）`
    );
  }
  writeFileSync(join(OUT_DIR, 'a1-mig-v2.json'), JSON.stringify(out2?.homestead ?? null, null, 2));

  // MIG-03：缺 ver/tags/rot
  const v3 = withHomestead(SAVE_TEMPLATE, {
    placed: [placedEntry(0, 'FU-10', 1, 1, 0, { rot: undefined })],
    tags: [],
  });
  delete v3.homestead.ver;
  delete v3.homestead.tags;
  await session.injectSave(v3);
  const out3 = await session.readSave();
  const h3 = out3?.homestead ?? {};
  const info3 = tagInfo(h3);
  if (h3.ver === 2 && h3.placed?.[0]?.rot === 0 && info3.list.length > 0) {
    pass('A1-MIG-03', 'V3 缺字段：ver=2、rot=0、tags 重算', JSON.stringify(info3.list));
  } else {
    fail(
      'A1-MIG-03',
      'V3 缺字段：ver=2、rot=0、tags 重算',
      `ver=${h3.ver} rot=${h3.placed?.[0]?.rot} tags=${JSON.stringify(info3.list)}`
    );
  }

  // MIG-04：未知 furnitureId 丢弃
  const unknown = withHomestead(SAVE_TEMPLATE, {
    ver: 2,
    placed: Array.from({ length: 10 }, (_, i) => placedEntry(i, 'FU-99', i % 6, 0, 0)),
    tags: [],
  });
  await session.injectSave(unknown);
  const out4 = await session.readSave();
  const kept = out4?.homestead?.placed?.length ?? -1;
  if (kept === 0) pass('A1-MIG-04', '未知 furnitureId 全丢弃', '10 条 FU-99 → 0 条');
  else fail('A1-MIG-04', '未知 furnitureId 全丢弃', `仍保留 ${kept} 条未知家具（应 0）`);

  // MIG-05：坐标折叠对表
  const coords = [
    { x: 0, y: 0, expect: [0, 0] },
    { x: 0.999, y: 0.999, expect: [5, 5] },
    { x: 1, y: 1, expect: null },
    { x: 5.999 / 6, y: 5.999 / 6, expect: [5, 5] },
  ];
  const coordPlaced = coords.map((c, i) =>
    placedEntry(i, 'FU-01', 0, 0, 0, { x: c.x, y: c.y, cx: undefined, cy: undefined, id: `qa-c${i}` })
  );
  for (const item of coordPlaced) {
    delete item.cx;
    delete item.cy;
  }
  const coordSave = withHomestead(SAVE_TEMPLATE, { placed: coordPlaced, tags: [] });
  delete coordSave.homestead.ver;
  await session.injectSave(coordSave);
  const out5 = await session.readSave();
  const rows = (out5?.homestead?.placed ?? []).map((p) => [p.x, p.y, p.cx, p.cy]);
  const coordOk =
    rows.some(([, , cx, cy]) => cx === 0 && cy === 0) &&
    rows.some(([, , cx, cy]) => cx === 5 && cy === 5) &&
    rows.every(([, , cx, cy]) => cx >= 0 && cx <= 5 && cy >= 0 && cy <= 5);
  if (coordOk) pass('A1-MIG-05', '坐标折叠逐条对表（含越界丢弃）', `rows=${JSON.stringify(rows)}`);
  else fail('A1-MIG-05', '坐标折叠逐条对表（含越界丢弃）', `rows=${JSON.stringify(rows)}（期望含 [0,0] 与 [5,5]，且无越界）`);

  // MIG-06：序列化往返 + 体积
  const typical = withHomestead(SAVE_TEMPLATE, {
    ver: 2,
    placed: [
      placedEntry(0, 'FU-01', 0, 0, 0),
      placedEntry(1, 'FU-10', 5, 1, 90),
      placedEntry(2, 'FU-06', 0, 3, 90),
    ],
    owned: ['FU-01', 'FU-10', 'FU-06'],
    presets: [{ name: 'qa', items: [placedEntry(0, 'FU-01', 1, 1, 0)] }],
    tags: [],
  });
  await session.injectSave(typical);
  const textA = await session.readSaveText();
  const saveA = textA ? JSON.parse(textA) : null;
  await session.injectSave(saveA ?? typical);
  const textB = await session.readSaveText();
  const saveB = textB ? JSON.parse(textB) : null;
  const keys = ['homestead', 'wardrobe', 'wallet'];
  const same = keys.every((k) => JSON.stringify(saveA?.[k]) === JSON.stringify(saveB?.[k]));
  const bytes = Buffer.byteLength(textB ?? '', 'utf8');
  const noImage = !(textB ?? '').includes('data:image');
  if (same && bytes <= 512 * 1024 && noImage) {
    pass('A1-MIG-06', '序列化往返等值、≤512 KB、无位图', `${bytes} 字节`);
  } else {
    fail(
      'A1-MIG-06',
      '序列化往返等值、≤512 KB、无位图',
      `等值=${same} 字节=${bytes} 无 data:image=${noImage}`
    );
  }
}

async function caseStaticData() {
  if (!wanted('CNT') && !wanted('TAG')) return;
  let catalog = null;
  let targets = null;
  try {
    catalog = (await import(pathToFileURL(join(ROOT, 'src/data/content.ts')).href)).FURNITURE_CATALOG;
  } catch (error) {
    fail('A1-CNT-01', '24 件全部可合成可摆', `无法导入 src/data/content.ts：${error?.message ?? error}`);
    fail('A1-TAG-03', '六标签出现次数 6/7/7/6/6/6＝38', '无法导入家具表，无法统计');
    return;
  }
  try {
    targets = (await import(pathToFileURL(join(ROOT, 'src/data/index.ts')).href)).CONTENT_TARGETS;
  } catch {
    targets = null;
  }

  const rows = Array.isArray(catalog) ? catalog : [];
  const tagCount = {};
  let materialSum = 0;
  for (const row of rows) {
    for (const tag of row.tags ?? []) tagCount[tag] = (tagCount[tag] ?? 0) + 1;
    materialSum += (row.costs ?? []).reduce((sum, cost) => sum + (Number(cost.amount) || 0), 0);
  }
  const artIds = rows.map((row) => row.artId).filter(Boolean);
  const uniqueArt = new Set(artIds).size;
  const expectedTags = { 花香: 6, 温暖: 7, 安静: 7, 向阳: 6, 阴凉: 6, 湿润: 6 };
  const tagOk =
    Object.keys(expectedTags).every((tag) => (tagCount[tag] ?? 0) === expectedTags[tag]) &&
    Object.values(tagCount).reduce((a, b) => a + b, 0) === 38;
  const cntOk = rows.length === 24 && targets?.furniture === 24 && uniqueArt === 24;

  if (cntOk) {
    pass('A1-CNT-01', '24 件内容量与 artId 唯一', `catalog=${rows.length} target=${targets?.furniture} artId 唯一=${uniqueArt}`);
  } else {
    fail(
      'A1-CNT-01',
      '24 件内容量与 artId 唯一',
      `catalog=${rows.length}（期望 24）CONTENT_TARGETS.furniture=${targets?.furniture ?? '未取到'}（期望 24）artId 唯一=${uniqueArt}（期望 24）`
    );
  }
  if (tagOk) {
    pass('A1-TAG-03', '六标签出现次数 6/7/7/6/6/6＝38', JSON.stringify(tagCount));
  } else {
    fail(
      'A1-TAG-03',
      '六标签出现次数 6/7/7/6/6/6＝38',
      `实测 ${JSON.stringify(tagCount)}，合计 ${Object.values(tagCount).reduce((a, b) => a + b, 0)}；材料合计 ${materialSum}（期望 125）`
    );
  }
}

async function caseRotInvalid(session) {
  if (!wanted('DEC')) return;
  if (!SAVE_TEMPLATE) {
    unimplemented('A1-DEC-07', '非法角度回落 0/90/180/270', '无存档模板可用，无法注入 rot=45 fixture');
    return;
  }
  const save = withHomestead(SAVE_TEMPLATE, {
    ver: 2,
    placed: [
      placedEntry(0, 'FU-01', 0, 0, 45),
      placedEntry(1, 'FU-02', 1, 0, 90),
    ],
    tags: [],
  });
  await session.injectSave(save);
  const out = await session.readSave();
  const rots = (out?.homestead?.placed ?? []).map((p) => p.rot);
  const normalized = rots.length === 2 && rots.every((r) => [0, 90, 180, 270].includes(r));
  const twoWayFolded = [0, 180].includes(rots[1]);
  if (normalized && twoWayFolded) {
    pass('A1-DEC-07', '非法角度回落、rot:2 折 0/180', `rot=${JSON.stringify(rots)}`);
  } else {
    fail(
      'A1-DEC-07',
      '非法角度回落、rot:2 折 0/180',
      `rot=${JSON.stringify(rots)}（期望 FU-01 归一 0/90/180/270；FU-02 折 0/180，不应出现 90）`
    );
  }
}

function casePending() {
  const manual = '人工用例，骨架不派发该交互（见文档操作步骤）';
  const unit = '建议由客户端单测覆盖（tests/decor.test.ts / placement.test.ts），脚本不重复实现';
  const rows = [
    ['A1-DEC-03', '6×6 格吸附（空隙归左/上格）', '需 pointerdown/move/up 序列；骨架只派发 click'],
    ['A1-DEC-08', '撤销 ≤20 步', '需连续交互序列'],
    ['A1-DEC-09', '越界不落（右下/负值/非整数）', unit],
    ['A1-DEC-10', '离页丢弃草稿', manual],
    ['A1-DEC-11', '卡片/按钮 ≥44×44、面板不压底栏', '需在布置页可用的构建上量命中区'],
    ['A1-CAP-02', '2×2 按 4 格计', unit],
    ['A1-CAP-03', '收纳后格位复用', '需布置页收纳按钮与拖放序列'],
    ['A1-TAG-04', '标签命中按 favTags 逐项计 1', unit],
    ['A1-TAG-05', '重复实例只算一次', unit],
    ['A1-TAG-07', '面板无数字与概率', '需布置页气质面板渲染后读文本'],
    ['A1-SIZE-03', '存档 ≤512 KB 且无位图', '与 A1-MIG-06 合并执行，见其证据'],
    ['A1-NET-03', '无音视频/真实付费入口', '需在发布产物上 grep <audio>/<video> 与付费调用'],
    ['A1-CNT-02', '家具页签 24 计数、不进 50 分母', '需图鉴页面交互'],
    ['A1-CNT-03', 'codex.furniture ≥10 触发 CL-05', '需累计解锁 10 件的长流程或调试注入'],
    ['A1-CNT-04', '文案门禁 0 命中', '命令：node scripts/copy-scan.mjs（本脚本不内置）'],
    ['A1-PERF-01', '24 件同屏 60fps', '需抓帧与离屏重建计数，建议单独脚本'],
    ['A1-PERF-02', '家具不走 DOM，canvas 命中', '需统计 DOM 节点与命中实现'],
  ];
  for (const [id, title, reason] of rows) {
    const group = id.split('-')[1];
    if (ARGS.only.length && !ARGS.only.includes(group)) continue;
    unimplemented(id, title, `骨架未实现：${reason}`);
  }
}

async function caseSize() {
  if (!wanted('SIZE')) return;
  const singlePath = ARGS.single ? resolve(ROOT, ARGS.single) : resolve(ROOT, 'dist-single/index.html');
  if (!existsSync(singlePath)) {
    skip('A1-SIZE-01', '单文件 ≤1.8 MB', `未找到 ${singlePath}（先跑 pnpm build + node scripts/inline-single.mjs）`);
    return;
  }
  const bytes = statSync(singlePath).size;
  const limit = Math.round(1.8 * 1024 * 1024);
  if (bytes <= limit) pass('A1-SIZE-01', '单文件 ≤1.8 MB', `${(bytes / 1048576).toFixed(2)} MB / 上限 ${(limit / 1048576).toFixed(2)} MB`);
  else fail('A1-SIZE-01', '单文件 ≤1.8 MB', `${(bytes / 1048576).toFixed(2)} MB 超限`);

  const html = readFileSync(singlePath, 'utf8');
  const external = [...html.matchAll(/<(script|link)[^>]+(?:src|href)="([^"]+)"/g)]
    .map((m) => m[2])
    .filter((url) => !url.startsWith('data:') && !url.startsWith('#'));
  const inlineImages = (html.match(/data:image\//g) ?? []).length;
  if (external.length === 0) pass('A1-SIZE-02', '单文件自包含（无外链 JS/CSS）', `内联图片 ${inlineImages} 处`);
  else fail('A1-SIZE-02', '单文件自包含（无外链 JS/CSS）', `仍存在外链：${external.join(', ')}`);
}

async function caseNet(session) {
  if (!wanted('NET')) return;
  const external = netRequests.filter((r) => {
    try {
      return new URL(r.url).origin !== new URL(session.base).origin;
    } catch {
      return r.url.startsWith('http') && !r.url.startsWith(session.base);
    }
  });
  const subresources = netRequests.filter((r) => r.type !== 'Document' && !r.url.endsWith('/favicon.ico'));
  const dynamic = netRequests.filter((r) => ['XHR', 'Fetch', 'WebSocket', 'EventSource'].includes(r.type));

  if (subresources.length === 0 && dynamic.length === 0) {
    pass('A1-NET-01', '发布形态 0 个非文档请求', `总请求 ${netRequests.length}（含 document），明细已写 a1-net.log`);
  } else {
    fail(
      'A1-NET-01',
      '发布形态 0 个非文档请求',
      `非文档请求 ${subresources.length}：${subresources.slice(0, 6).map((r) => `${r.type} ${r.url}`).join(' | ')}；动态请求 ${dynamic.length}`
    );
  }
  if (external.length === 0) pass('A1-NET-02', '无第三方域请求', '全部请求落在本地 origin');
  else fail('A1-NET-02', '无第三方域请求', `外部域：${external.map((r) => r.url).join(', ')}`);

  writeFileSync(
    join(OUT_DIR, 'a1-net.log'),
    netRequests.map((r) => `${r.type}\t${r.url}`).join('\n') + '\n'
  );
}

/* ---------------- 主流程 ---------------- */

async function main() {
  const baseArg = ARGS.base;
  const singlePath = ARGS.single ? resolve(ROOT, ARGS.single) : resolve(ROOT, 'dist-single/index.html');
  let server = null;
  let base = baseArg;
  const singleMode = !baseArg;
  if (!base) {
    if (!existsSync(singlePath)) {
      console.error(`未找到单文件 ${singlePath}，也没有 --base；请先构建或指定地址。`);
      process.exit(2);
    }
    server = await startServer(singlePath);
    base = `http://127.0.0.1:${ARGS.port}/`;
  }
  console.log(`QA-A1 目标：${base}${singleMode ? '（单文件模式）' : ''}`);

  // 存档模板：优先从仓库导入 newSave，其次用页面自建
  try {
    const mod = await import(pathToFileURL(join(ROOT, 'src/core/save.ts')).href);
    if (typeof mod.newSave === 'function') {
      SAVE_TEMPLATE = mod.newSave({
        name: '苔团',
        species: 'bud',
        colorIndex: 0,
        appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
        stats: { vigor: 10, wit: 10, bond: 20 },
        now: Date.now(),
      });
    }
  } catch (error) {
    saveImportError = String(error?.message ?? error);
  }
  if (!SAVE_TEMPLATE) console.log(`提示：无法导入 src/core/save.ts（${saveImportError}），改从页面读取存档模板`);

  const port = 9300 + Math.floor(Math.random() * 300);
  const chrome = spawn(
    ARGS.chrome,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      `--remote-debugging-port=${port}`,
      '--user-data-dir=/tmp/qa-a1-chrome',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    await waitEndpoint(port);
    const created = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
    const target = await created.json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, failWs) => {
      ws.addEventListener('open', done);
      ws.addEventListener('error', failWs);
    });
    const cdp = new Cdp(ws);
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        consoleErrors.push(params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (params) => {
      consoleErrors.push(params.exceptionDetails?.exception?.description ?? 'exception');
    });
    cdp.on('Network.requestWillBeSent', (params) => {
      // data:/blob: 是内联资源，不计网络请求（单文件形态的关键判据）
      if (!/^https?:/i.test(params.request.url)) return;
      netRequests.push({ type: params.type, url: params.request.url });
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    await cdp.send('Page.navigate', { url: base });
    await sleep(1500);

    const session = new Session(cdp, base);
    await session.waitReady();
    // 页面自建存档兜底
    if (!SAVE_TEMPLATE) await loadTemplate(session);

    await caseEnv(session);
    await caseGeo(session);
    await caseDecor(session);
    await caseCap(session);
    await caseTag(session);
    await caseMig(session);
    await caseRotInvalid(session);
    await caseStaticData();
    casePending();
    await caseSize();
    await caseNet(session);

    if (consoleErrors.length > 0) {
      writeFileSync(join(OUT_DIR, 'console-errors.log'), consoleErrors.join('\n') + '\n');
      if (wanted('MIG')) {
        const id = 'A1-MIG-04';
        const item = results.find((r) => r.id === id);
        if (item && item.status === 'PASS') {
          item.status = 'FAIL';
          item.reason = `未知家具用例期间控制台有 ${consoleErrors.length} 条 error（应 0）`;
        }
      }
    }

    ws.close();
  } finally {
    chrome.kill('SIGTERM');
    if (server) server.close();
  }

  const summary = { at: new Date().toISOString(), base, singleMode, results, consoleErrors, netRequests };
  writeFileSync(join(OUT_DIR, 'qa-a1-report.json'), JSON.stringify(summary, null, 2));
  const counts = results.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
  const lines = [
    `QA-A1 执行汇总 ${summary.at}`,
    `目标：${base}`,
    `结果：PASS ${counts.PASS ?? 0} / FAIL ${counts.FAIL ?? 0} / UNIMPL ${counts.UNIMPL ?? 0} / SKIP ${counts.SKIP ?? 0}`,
    '',
    ...results.map((r) => `${r.status}\t${r.id}\t${r.title}\t${r.reason}`),
  ];
  writeFileSync(join(OUT_DIR, 'qa-a1-summary.txt'), lines.join('\n') + '\n');
  console.log('\n' + lines.slice(0, 3).join('\n'));
  console.log(`证据目录：${OUT_DIR}`);

  const blocking = results.filter((r) => r.status === 'FAIL' || r.status === 'UNIMPL');
  if (blocking.length > 0 && !ARGS.allowPending) process.exit(1);
  if (results.some((r) => r.status === 'FAIL')) process.exit(1);
}

main().catch((error) => {
  console.error('执行失败：', error);
  process.exit(2);
});
