#!/usr/bin/env node
/**
 * QA-A1 执行版（A-1 整刀验收）
 * 口径：docs/v3/QA-A1-CASES.md（A–H 组 45 条 + pair-wise 14 条）
 *
 * 能力：
 *   - 三档视口（360/390/430）截图与格宽测量
 *   - 布置页交互：点选落格、2×2 选中、旋转、撤销、收起、保存、刷新还原
 *   - 存档：导出比对、V1/V2/V3 三档迁移、坐标折叠、往返等值
 *   - 内容表：从单文件包内提取 24 件家具，核对 artId/标签 38/材料 125
 *   - 发布形态：单文件体积、自包含、网络请求计数
 *   - pair-wise 14 条：空院/满格/重复/2×2/旋转/越界/门口包裹串行
 *
 * 用法：
 *   node v3-handoff/qa-a1/qa-a1.mjs --single <index.html>
 *   node v3-handoff/qa-a1/qa-a1.mjs --base http://127.0.0.1:5180
 *   node v3-handoff/qa-a1/qa-a1.mjs --single <f> --only PW,DEC --out qa-shots/v3a/b6
 *
 * 退出码：0 全 PASS；1 存在 FAIL/UNIMPL；2 环境不可用。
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
const SEL = {
  entry: ['.yard-decor', '[data-action="decor"]', '[aria-label="布置"]', '[title="布置"]'],
  root: '.decor-grid',
  cell: '.decor-cell',
  card: '.decor-item',
  tool: '.decor-tool',
  count: '.decor-count',
  hint: '.decor-hint',
};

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
const OUT = resolve(ROOT, ARGS.out);
mkdirSync(OUT, { recursive: true });

const results = [];
const consoleErrors = [];
const netRequests = [];
let TEMPLATE = null;
let BUNDLE_HTML = '';
let CATALOG = [];
let SAVE_BYTES = 0;

const want = (g) => ARGS.only.length === 0 || ARGS.only.includes(g);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const clone = (v) => JSON.parse(JSON.stringify(v));
const cnt = (n) => String(n).padStart(2, '0');

function record(id, title, status, reason = '', evidence = '') {
  results.push({ id, title, status, reason, evidence });
  const line = [`[${status}] ${id} ${title}`, reason ? `· ${reason}` : ''].join(' ').trim();
  console.log(line);
}
const pass = (id, t, r = '', e = '') => record(id, t, 'PASS', r, e);
const fail = (id, t, r, e = '') => record(id, t, 'FAIL', r, e);
const skip = (id, t, r, e = '') => record(id, t, 'SKIP', r, e);
const unimpl = (id, t, r, e = '') => record(id, t, 'UNIMPL', r, e);

/* ---------------- 静态服务 ---------------- */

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
    if (url === '/favicon.ico') return void res.writeHead(404).end();
    const file = single ? entry : join(entry, url === '/' ? 'index.html' : url);
    if (!existsSync(file) || statSync(file).isDirectory()) return void res.writeHead(404).end('not found');
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((done, bad) => {
    server.once('error', bad);
    server.listen(ARGS.port, '127.0.0.1', () => done(server));
  });
}

/* ---------------- CDP ---------------- */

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
      for (const cb of this.handlers.get(msg.method) ?? []) cb(msg.params);
    });
  }
  on(method, cb) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(cb);
  }
  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((ok, bad) => {
      this.pending.set(id, { resolve: ok, reject: bad });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function waitEndpoint(port) {
  for (let i = 0; i < 100; i += 1) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) return;
    } catch {
      /* 等 Chrome */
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

  async eval(expression) {
    const out = await this.cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      timeout: 10000,
    });
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? '页面求值异常');
    return out.result?.value;
  }

  async shot(name) {
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, name), Buffer.from(data, 'base64'));
    return name;
  }

  async viewport(width, height) {
    await this.cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: true,
    });
  }

  async ready() {
    for (let i = 0; i < 80; i += 1) {
      const ok = await this.eval(
        `document.readyState === 'complete' && !!document.body && !!document.querySelector('body > *')`
      ).catch(() => false);
      if (ok) return true;
      await sleep(120);
    }
    return false;
  }

  async inject(save) {
    if (this.injected) {
      await this.cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.injected });
      this.injected = '';
    }
    const created = await this.cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(save))});}catch(e){}`,
    });
    this.injected = created.identifier;
    await this.cdp.send('Page.reload');
    await sleep(1300);
    await this.ready();
  }

  async text() {
    return await this.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)})`);
  }

  async reloadPersist() {
    if (this.injected) {
      await this.cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.injected });
      this.injected = '';
    }
    await this.cdp.send('Page.reload');
    await sleep(1300);
    await this.ready();
    return await this.save();
  }

  async save() {
    const raw = await this.text();
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async load(mutate) {
    const next = clone(TEMPLATE);
    mutate(next);
    await this.inject(next);
    return await this.save();
  }

  async openDecor() {
    const visible = await this.eval(`(() => {
      const g = document.querySelector(${JSON.stringify(SEL.root)});
      return !!g && g.getBoundingClientRect().width > 0;
    })()`);
    if (!visible) {
      await this.eval(`(() => {
        for (const sel of ${JSON.stringify(SEL.entry)}) {
          const el = document.querySelector(sel);
          if (el) { el.click(); return true; }
        }
        const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '布置');
        if (btn) { btn.click(); return true; }
        return false;
      })()`);
      await sleep(700);
    }
    const hit = { via: visible ? 'already' : 'entry' };
    hit.root = await this.eval(`!!document.querySelector(${JSON.stringify(SEL.root)})`);
    if (hit.root) {
      await this.dismiss();
      const zero = await this.eval(`(() => {
        const cells = [...document.querySelectorAll(${JSON.stringify(SEL.cell)})];
        return cells.length === 0 || cells.every((c) => c.getBoundingClientRect().width === 0);
      })()`);
      if (zero) {
        await this.eval(`window.dispatchEvent(new Event('resize'))`);
        await sleep(500);
      }
    }
    return hit;
  }

  async dismiss() {
    const n = await this.eval(`(() => {
      const labels = ['收下', '跳过', '知道了', '关闭', '继续'];
      let hit = 0;
      for (const label of labels) {
        const btn = [...document.querySelectorAll('button, .btn, [role=button]')]
          .find((b) => (b.textContent || '').trim() === label);
        if (btn) { btn.click(); hit += 1; }
      }
      return hit;
    })()`);
    if (n > 0) await sleep(350);
    return n;
  }

  async tagPanel() {
    return await this.eval(`(() => {
      const sels = ['.decor-tags', '.tag-panel', '[data-tag-panel]', '.yard-tags', '.decor-tag-list'];
      let root = null;
      for (const s of sels) { const el = document.querySelector(s); if (el) { root = el; break; } }
      const names = ['花香', '温暖', '安静', '向阳', '阴凉', '湿润'];
      if (!root) {
        root = [...document.querySelectorAll('div,section,ul')].find((el) =>
          names.every((n) => (el.textContent || '').includes(n))
        ) || null;
      }
      const nodes = root ? [...root.querySelectorAll('[data-tag],[data-level],li,.tag')] : [];
      const tags = names.map((n) => {
        const node = nodes.find((x) => (x.textContent || '').includes(n)) || null;
        const lv = node ? node.getAttribute('data-level') : null;
        const cls = node ? String(node.className || '') : '';
        const m = /level-([0-2])|is-(dim|soft|bright)/.exec(cls);
        let level = lv !== null && lv !== '' && lv !== undefined ? Number(lv) : null;
        if (level === null && m) level = m[1] !== undefined ? Number(m[1]) : ({ dim: 0, soft: 1, bright: 2 })[m[2]];
        return { name: n, found: !!node, level };
      });
      const candidates = [...document.querySelectorAll('[data-candidate],.decor-candidate,.tag-candidate')]
        .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
      return { root: !!root, tags, candidates, text: root ? (root.textContent || '').replace(/\s+/g, ' ').trim() : '' };
    })()`);
  }

  async openPanel() {
    let p = await this.tagPanel();
    if (p.root) return p;
    await this.eval(`(() => {
      const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('小院'));
      if (b) { b.click(); return true; }
      return false;
    })()`);
    await sleep(550);
    return await this.tagPanel();
  }

  async metrics() {
    return await this.eval(`(() => {
      const cells = [...document.querySelectorAll(${JSON.stringify(SEL.cell)})];
      const widths = cells.map((c) => c.getBoundingClientRect().width).filter((w) => w > 0);
      const count = (document.querySelector(${JSON.stringify(SEL.count)})?.textContent || '').trim();
      const hint = (document.querySelector(${JSON.stringify(SEL.hint)})?.textContent || '').trim();
      const cards = [...document.querySelectorAll(${JSON.stringify(SEL.card)})];
      const tools = [...document.querySelectorAll(${JSON.stringify(SEL.tool)})];
      const minCard = cards.length ? Math.min(...cards.map((c) => c.getBoundingClientRect().width)) : 0;
      const minTool = tools.length ? Math.min(...tools.map((t) => t.getBoundingClientRect().width)) : 0;
      return {
        cells: cells.length,
        minWidth: widths.length ? Math.min(...widths) : 0,
        occupied: document.querySelectorAll('.decor-cell.is-occupied').length,
        selected: document.querySelectorAll('.decor-cell.is-selected').length,
        count, hint,
        cardCount: cards.length,
        minCard, minTool,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        payload: count.includes('/') ? Number(count.split('/')[0]) : -1,
      };
    })()`);
  }

  async card(furnitureId) {
    return await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(SEL.card)} + '[data-furniture="' + ${JSON.stringify(furnitureId)} + '"]')
        || document.querySelector(${JSON.stringify(SEL.card)});
      if (!el) return false;
      el.click();
      return true;
    })()`);
  }

  async cell(cx, cy) {
    return await this.eval(`(() => {
      const el = document.querySelector('[data-cell="' + ${cx} + ',' + ${cy} + '"]')
        || document.querySelectorAll(${JSON.stringify(SEL.cell)})[${cy} * 6 + ${cx}];
      if (!el) return false;
      el.click();
      return true;
    })()`);
  }

  async tool(label) {
    return await this.eval(`(() => {
      const btn = [...document.querySelectorAll(${JSON.stringify(SEL.tool)})]
        .find((b) => (b.textContent || '').trim() === ${JSON.stringify(label)});
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
  }

  async saveLayout() {
    const clicked = await this.tool('保存');
    await sleep(450);
    return { clicked, save: await this.save() };
  }

  async drag(fromCardSelector, toClient) {
    return await this.eval(`(() => {
      const card = document.querySelector(${JSON.stringify(SEL.card)});
      const grid = document.querySelector(${JSON.stringify(SEL.root)});
      if (!card || !grid) return false;
      const r = card.getBoundingClientRect();
      const x0 = r.left + r.width / 2;
      const y0 = r.top + r.height / 2;
      const opts = (x, y) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', bubbles: true, cancelable: true });
      card.dispatchEvent(new PointerEvent('pointerdown', opts(x0, y0)));
      document.dispatchEvent(new PointerEvent('pointermove', opts(${toClient.x}, ${toClient.y})));
      document.dispatchEvent(new PointerEvent('pointerup', opts(${toClient.x}, ${toClient.y})));
      return true;
    })()`);
  }
}

/* ---------------- 夹具 ---------------- */

function placed(n, furnitureId, cx, cy, rot = 0) {
  return {
    id: `qa-${n}`,
    furnitureId,
    x: (cx + 0.5) / 6,
    y: (cy + 0.5) / 6,
    cx,
    cy,
    rot,
    layer: 0,
    color: 0,
  };
}

const TAG_LABEL = { flower: '花香', warm: '温暖', quiet: '安静', sun: '向阳', shade: '阴凉', damp: '湿润' };
const tagLabel = (k) => TAG_LABEL[k] ?? k;

function tagsOf(homestead) {
  const raw = homestead?.tags;
  if (Array.isArray(raw)) {
    const counts = {};
    for (const item of raw) {
      if (typeof item === 'string') counts[tagLabel(item)] = (counts[tagLabel(item)] ?? 0) + 1;
      else if (item && typeof item === 'object') {
        const name = item.tag ?? item.id ?? item.name;
        if (name) counts[tagLabel(name)] = Number(item.count ?? 1);
      }
    }
    return { list: raw.filter((v) => typeof v === 'string').map(tagLabel), counts };
  }
  if (raw && typeof raw === 'object') {
    const counts = {};
    const norm = (k) => tagLabel(k);
    for (const [k, v] of Object.entries(raw)) if (typeof v === 'number') counts[norm(k)] = v;
    return { list: Object.keys(counts), counts };
  }
  return { list: [], counts: {} };
}

function extractCatalog(html) {
  const rows = new Map();
  const re = /\{id:"(FU-\d\d)",name:"([^"]*)",category:"[a-z]+",tags:\[([^\]]*)\],costs:\[([^\]]*)\]/g;
  let m;
  while ((m = re.exec(html))) {
    if (rows.has(m[1])) continue;
    const tail = html.slice(m.index, m.index + 600);
    rows.set(m[1], {
      id: m[1],
      name: m[2],
      tags: [...m[3].matchAll(/"([^"]+)"/g)].map((x) => x[1]),
      amounts: [...m[4].matchAll(/amount:(\d+)/g)].map((x) => Number(x[1])),
      artId: (tail.match(/artId:"([^"]+)"/) ?? [])[1],
      footprint: Number((tail.match(/footprint:(\d)/) ?? [])[1]),
      rot: Number((tail.match(/rot:(\d)/) ?? [])[1]),
    });
  }
  return [...rows.values()];
}

/* ---------------- 用例 ---------------- */

async function caseEnv(session) {
  if (!want('ENV')) return;
  const title = await session.eval(`document.title || ''`);
  title !== undefined
    ? pass('ENV-01', '页面可打开、脚本可注入', `title=${JSON.stringify(title)}`)
    : fail('ENV-01', '页面可打开、脚本可注入', 'document.title 读取失败');
  const s = await session.save();
  s
    ? pass('ENV-02', `存档可导出（${SAVE_KEY}）`, `${Buffer.byteLength(JSON.stringify(s))} 字节`)
    : fail('ENV-02', '存档可导出', 'localStorage 无存档，页面可能停在创建页；夹具无法建立');
}

async function caseGeo(session) {
  if (!want('GEO')) return;
  let first = null;
  for (let i = 0; i < VIEWPORTS.length; i += 1) {
    const vp = VIEWPORTS[i];
    const id = `A1-GEO-${cnt(i + 1)}`;
    await session.viewport(vp.width, vp.height);
    await session.load(() => {});
    const open = await session.openDecor();
    if (!open.root) {
      await session.shot(`a1-home-${vp.width}.png`);
      fail(id, `${vp.width} 宽格宽 ≥44`, `布置页未渲染：${open.tried.join('/')} 未命中`, `a1-home-${vp.width}.png`);
      continue;
    }
    const m = await session.metrics();
    await session.shot(`a1-decor-empty-${vp.width}.png`);
    first = first ?? m;
    const expect = Math.floor((vp.width - 24 - 4 * 5) / 6);
    m.minWidth >= 44
      ? pass(id, `${vp.width} 宽格宽 ≥44（期望 ${expect}）`, `实测 ${m.minWidth.toFixed(1)}px，格 ${m.cells}`)
      : fail(id, `${vp.width} 宽格宽 ≥44（期望 ${expect}）`, `实测 ${m.minWidth.toFixed(1)}px < 44`, `a1-decor-empty-${vp.width}.png`);
  }
  if (first) {
    const m = await session.metrics();
    const bad = m.scrollWidth > m.innerWidth + 1;
    bad
      ? fail('A1-GEO-04', '三档无横向滚动', `实测 ${m.scrollWidth} > ${m.innerWidth}`)
      : pass('A1-GEO-04', '三档无横向滚动', `scrollWidth ${m.scrollWidth} ≤ innerWidth ${m.innerWidth}`);
  } else {
    fail('A1-GEO-04', '三档无横向滚动', '布置页不可用');
  }
  await session.viewport(320, 640);
  await session.load(() => {});
  const narrow = await session.openDecor();
  if (!narrow.root) {
    skip('A1-GEO-05', '<44 降级 5×5 探针', '320 宽下布置页不可用，无法观察降级');
  } else {
    const m = await session.metrics();
    if (m.minWidth >= 44 && m.cells === 36) {
      pass('A1-GEO-05', '<44 降级 5×5 探针', `320 宽格宽 ${m.minWidth.toFixed(1)}px ≥44，6×6 无需降级`);
    } else if (m.minWidth < 44 && m.cells === 25) {
      pass('A1-GEO-05', '<44 降级 5×5 探针', `320 宽格宽 ${m.minWidth.toFixed(1)}px <44，已降 5×5`);
    } else {
      fail('A1-GEO-05', '<44 降级 5×5 探针', `320 宽格 ${m.cells}、格宽 ${m.minWidth.toFixed(1)}px，既未保持 ≥44 也未降 5×5（S2）`);
    }
  }
  await session.viewport(390, 844);
}

async function caseDecor(session) {
  if (!want('DEC')) return;
  await session.viewport(390, 844);
  await session.load(() => {});
  const open = await session.openDecor();
  if (!open.root) {
    fail('A1-DEC-01', '布置页独立子页可进入', `入口/根节点均未命中：${open.tried.join(' / ')}`);
    return;
  }
  const m0 = await session.metrics();
  await session.shot('a1-decor-empty-390.png');
  (m0.cardCount === 24 && m0.count === '0/36')
    ? pass('A1-DEC-01', '布置页独立子页可进入', `入口 ${open.via}；卡片 ${m0.cardCount}，计数 ${m0.count}`)
    : fail('A1-DEC-01', '布置页独立子页可进入', `卡片 ${m0.cardCount}（期望 24）或计数 ${m0.count}（期望 0/36）`);

  // DEC-02：摆放 → 旋转 → 保存 → 刷新还原
  await session.card('FU-01');
  await session.cell(0, 0);
  await sleep(250);
  await session.tool('旋转');
  await sleep(250);
  const saved = await session.saveLayout();
  const keyOf = (arr) => JSON.stringify((arr ?? []).map((p) => [p.furnitureId, p.cx, p.cy, p.rot]));
  const before = keyOf(saved.save?.homestead?.placed);
  const after = await session.reloadPersist();
  const same = before === keyOf(after?.homestead?.placed);
  const placedList = after?.homestead?.placed ?? [];
  if (saved.clicked && same && placedList.length === 1 && placedList[0].rot === 90 && after?.homestead?.ver === 2) {
    pass('A1-DEC-02', '摆放→旋转→保存→刷新还原', `rot=90，ver=2，placed 等值`);
  } else {
    fail(
      'A1-DEC-02',
      '摆放→旋转→保存→刷新还原',
      `保存按钮=${saved.clicked} 等值=${same} placed=${JSON.stringify(placedList.map((p) => [p.cx, p.cy, p.rot]))} ver=${after?.homestead?.ver}`
    );
  }

  // DEC-04：同格冲突
  await session.load((s) => {
    s.homestead.placed = [placed(0, 'FU-01', 2, 2)];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  await session.card('FU-01');
  await session.cell(2, 2);
  await sleep(250);
  const conflict = await session.metrics();
  conflict.payload === 1 && conflict.occupied === 1
    ? pass('A1-DEC-04', '同格冲突拒绝并提示', `提示「${conflict.hint}」`)
    : fail('A1-DEC-04', '同格冲突拒绝并提示', `计数 ${conflict.count}，占用 ${conflict.occupied}（期望 1/36、1 格）`);

  // DEC-05：2×2 四格选中
  await session.load((s) => {
    s.homestead.placed = [placed(0, 'FU-06', 0, 3)];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  await session.cell(0, 3);
  await sleep(250);
  const sel = await session.metrics();
  sel.selected === 4 && sel.occupied === 4
    ? pass('A1-DEC-05', '2×2 覆盖 4 格且四格同选', `selected=${sel.selected} occupied=${sel.occupied}`)
    : fail('A1-DEC-05', '2×2 覆盖 4 格且四格同选', `selected=${sel.selected} occupied=${sel.occupied}（期望 4/4）`);

  // DEC-06：旋转分级
  await session.load((s) => {
    s.homestead.placed = [];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const rots = [];
  for (const [fid, times] of [['FU-01', 4], ['FU-02', 2]]) {
    await session.load((s) => {
      s.homestead.placed = [placed(0, fid, 0, 0)];
      s.homestead.tags = [];
      s.homestead.ver = 2;
    });
    await session.openDecor();
    await session.cell(0, 0);
    const seq = [];
    for (let i = 0; i < times; i += 1) {
      if (i > 0) {
        await session.cell(0, 0);
        await sleep(180);
      }
      await session.tool('旋转');
      await sleep(180);
      const s = await session.saveLayout();
      seq.push(s.save?.homestead?.placed?.[0]?.rot);
    }
    rots.push([fid, seq]);
  }
  const four = rots[0][1].join(',') === '90,180,270,0';
  const two = rots[1][1].every((r) => r === 0 || r === 180);
  four && two
    ? pass('A1-DEC-06', 'rot:4 每 90°、rot:2 只 0/180', JSON.stringify(rots))
    : fail('A1-DEC-06', 'rot:4 每 90°、rot:2 只 0/180', JSON.stringify(rots));

  // DEC-07：非法角度
  await session.load((s) => {
    s.homestead.placed = [placed(0, 'FU-01', 0, 0, 45), placed(1, 'FU-02', 1, 0, 90)];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  const badRot = await session.save();
  const r = (badRot?.homestead?.placed ?? []).map((p) => p.rot);
  r.length === 2 && [0, 90, 180, 270].includes(r[0]) && [0, 180].includes(r[1])
    ? pass('A1-DEC-07', '非法角度回落、rot:2 折 0/180', `rot=${JSON.stringify(r)}`)
    : fail('A1-DEC-07', '非法角度回落、rot:2 折 0/180', `rot=${JSON.stringify(r)}`);

  // DEC-08：撤销
  await session.load((s) => {
    s.homestead.placed = [];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  await session.card('FU-10');
  await session.cell(0, 0);
  await session.card('FU-11');
  await session.cell(2, 2);
  await sleep(200);
  const undoBefore = await session.metrics();
  await session.tool('撤销');
  await session.tool('撤销');
  await sleep(250);
  const undoAfter = await session.metrics();
  undoBefore.payload === 2 && undoAfter.payload === 0
    ? pass('A1-DEC-08', '撤销回退到空布置', `${undoBefore.count} → ${undoAfter.count}`)
    : fail('A1-DEC-08', '撤销回退到空布置', `${undoBefore.count} → ${undoAfter.count}（期望 2/36 → 0/36）`);

  // DEC-09：越界
  await session.load((s) => {
    s.homestead.placed = [];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  await session.card('FU-24');
  await session.cell(5, 5);
  await sleep(250);
  const oob = await session.metrics();
  await session.saveLayout();
  const oobSave = await session.save();
  const oobPlaced = oobSave?.homestead?.placed ?? [];
  oob.payload === 0 && oobPlaced.length === 0
    ? pass('A1-DEC-09', '2×2 右下越界不落盘', `计数 ${oob.count}`)
    : fail('A1-DEC-09', '2×2 右下越界不落盘', `计数 ${oob.count}，placed=${oobPlaced.length}`);
  await session.load((s) => {
    s.homestead.placed = [placed(0, 'FU-01', -1, 0), placed(1, 'FU-01', 1.5, 0)];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  const badCoord = await session.save();
  const kept = (badCoord?.homestead?.placed ?? []).filter(
    (p) => Number.isInteger(p.cx) && Number.isInteger(p.cy) && p.cx >= 0 && p.cx <= 5 && p.cy >= 0 && p.cy <= 5
  ).length;
  kept === 0
    ? pass('A1-DEC-09b', '负值/非整数坐标载入即丢弃', `保留 ${kept}`)
    : fail('A1-DEC-09b', '负值/非整数坐标载入即丢弃', `保留 ${kept} 条非法坐标`);

  skip('A1-DEC-10', '离页丢弃草稿（已作废，T-A-009）', 'PM 书面作废：本版为点击「保存」落盘，无离页草稿语义；保留 SKIP 留痕，不计通过');

  // DEC-11：命中区
  await session.load(() => {});
  await session.openDecor();
  const hit = await session.metrics();
  hit.minCard >= 44 && hit.minTool >= 44
    ? pass('A1-DEC-11', '卡片/工具命中区 ≥44×44', `card=${hit.minCard.toFixed(0)} tool=${hit.minTool.toFixed(0)}`)
    : fail('A1-DEC-11', '卡片/工具命中区 ≥44×44', `card=${hit.minCard.toFixed(0)} tool=${hit.minTool.toFixed(0)}`);
}

async function caseCap(session) {
  if (!want('CAP')) return;
  await session.viewport(390, 844);
  const full = [];
  for (let cy = 0; cy < 6; cy += 1) for (let cx = 0; cx < 6; cx += 1) full.push(placed(full.length, 'FU-01', cx, cy));
  await session.load((s) => {
    s.homestead.placed = full;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  const loaded = await session.save();
  const open = await session.openDecor();
  await session.shot('a1-decor-full-390.png');
  if (!open.root) {
    fail('A1-CAP-01', '36 格满后第 37 件被拒', '布置页不可用');
    return;
  }
  const mFull = await session.metrics();
  await session.card('FU-01');
  await session.cell(3, 3);
  await sleep(250);
  const mAfter = await session.metrics();
  await session.saveLayout();
  const savedFull = await session.save();
  const n = savedFull?.homestead?.placed?.length ?? -1;
  mFull.payload === 36 && mAfter.payload === 36 && n === 36
    ? pass('A1-CAP-01', '36 格满后第 37 件被拒', `计数 ${mFull.count}，提示「${mAfter.hint}」，落盘 ${n}`)
    : fail('A1-CAP-01', '36 格满后第 37 件被拒', `计数 ${mFull.count}→${mAfter.count}，落盘 ${n}（期望 36）`);

  // CAP-02：2×2 计 4 格
  const singles = [];
  const hole = new Set(['4,4', '5,4', '4,5', '5,5']);
  for (let cy = 0; cy < 6; cy += 1) {
    for (let cx = 0; cx < 6; cx += 1) {
      if (hole.has(`${cx},${cy}`)) continue;
      singles.push(placed(singles.length, 'FU-01', cx, cy));
    }
  }
  await session.load((s) => {
    s.homestead.placed = singles;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  await session.card('FU-06');
  await session.cell(4, 4);
  await sleep(250);
  const cap2 = await session.metrics();
  await session.saveLayout();
  const cap2Save = await session.save();
  const cap2Placed = cap2Save?.homestead?.placed ?? [];
  const occupied = cap2.occupied;
  occupied === 36 && cap2.payload === 33
    ? pass('A1-CAP-02', '2×2 按 4 格计（32×1×1 + 1×2×2 = 36 格/33 件）', `占用 ${occupied}，件 ${cap2.payload}`)
    : fail('A1-CAP-02', '2×2 按 4 格计（32×1×1 + 1×2×2 = 36 格/33 件）', `占用 ${occupied}，件 ${cap2.payload}，placed=${cap2Placed.length}`);

  // CAP-03：收纳后复用
  await session.load((s) => {
    s.homestead.placed = full;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  await session.cell(0, 0);
  await session.tool('收起');
  await sleep(250);
  const afterRemove = await session.metrics();
  await session.card('FU-01');
  await session.cell(0, 0);
  await sleep(250);
  const afterReuse = await session.metrics();
  afterRemove.payload === 35 && afterReuse.payload === 36
    ? pass('A1-CAP-03', '收纳后空出格位可复用', `35 → 36`)
    : fail('A1-CAP-03', '收纳后空出格位可复用', `${afterRemove.count} → ${afterReuse.count}（期望 35/36 → 36/36）`);

  // CAP-04：owned / preset 上限
  await session.load((s) => {
    s.homestead.ver = 2;
    s.homestead.placed = [];
    s.homestead.tags = [];
    s.homestead.presets = [{ name: 'qa', items: Array.from({ length: 41 }, (_, i) => placed(i, 'FU-01', i % 6, Math.floor(i / 6))) }];
    s.homestead.owned = Array.from({ length: 48 }, (_, i) => `FU-${cnt((i % 24) + 1)}`);
  });
  const capped = await session.save();
  const presetLen = capped?.homestead?.presets?.[0]?.items?.length ?? -1;
  const ownedLen = capped?.homestead?.owned?.length ?? -1;
  // CAP-05：9 件 2×2 填满 36 格，第 10 件被拒
  const nine = [];
  for (let cy = 0; cy < 6; cy += 2) for (let cx = 0; cx < 6; cx += 2) nine.push(placed(nine.length, 'FU-06', cx, cy));
  await session.load((s) => {
    s.homestead.placed = nine;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const m9 = await session.metrics();
  await session.card('FU-06');
  await session.cell(0, 0);
  await sleep(200);
  const m9b = await session.metrics();
  await session.saveLayout();
  const n9 = (await session.save())?.homestead?.placed?.length ?? -1;
  m9.occupied === 36 && m9.payload === 9 && m9b.payload === 9 && n9 === 9
    ? pass('A1-CAP-05', '9 件 2×2 填满 36 格、第 10 件被拒', `占用 ${m9.occupied}，件 ${m9.payload}→${m9b.payload}，提示「${m9b.hint}」`)
    : fail('A1-CAP-05', '9 件 2×2 填满 36 格、第 10 件被拒', `占用 ${m9.occupied}，件 ${m9.payload}→${m9b.payload}，落盘 ${n9}（期望 36 格 / 9→9 / 9）`);

  const ownedUnique = new Set(capped?.homestead?.owned ?? []).size;
  presetLen <= 36 && ownedLen >= 0 && ownedUnique <= 44
    ? pass('A1-CAP-04', '预设封顶 36、拥有去重 ≤44', `preset=${presetLen} owned=${ownedLen}（去重 ${ownedUnique}）`)
    : fail('A1-CAP-04', '预设封顶 36、拥有去重 ≤44', `preset=${presetLen} owned=${ownedLen} 去重=${ownedUnique}`);
}

async function caseTag(session) {
  if (!want('TAG')) return;
  await session.viewport(390, 844);
  const FAMILIES = ['绒芽族', '棱晶族', '潮泡族', '焰穗族', '铃羽族', '夜蕈族'];

  // TAG-01 空院：六标签全部未亮
  await session.load((s) => {
    s.homestead.placed = [];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const p0 = await session.openPanel();
  await session.shot('a1-tag-panel-empty-360.png');
  const zeroOk = p0.root && p0.tags.length === 6 && p0.tags.every((t) => t.found && t.level === 0);
  zeroOk
    ? pass('A1-TAG-01', '空院六标签全部未亮', `panel=${p0.text.slice(0, 40)}`)
    : fail('A1-TAG-01', '空院六标签全部未亮',
        p0.root ? `标签档位=${JSON.stringify(p0.tags)}` : '未找到气质面板（无 6 标签容器，也无可测 data-level）');

  // TAG-02 三档阈值：1 件微亮、3 件明亮
  const one = [placed(0, 'FU-10', 0, 0)];
  await session.load((s) => {
    s.homestead.placed = one;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const p1 = await session.openPanel();
  const lv1 = p1.tags.find((t) => t.name === '花香')?.level ?? null;
  const three = [placed(0, 'FU-10', 0, 0), placed(1, 'FU-12', 2, 0), placed(2, 'FU-21', 4, 0)];
  await session.load((s) => {
    s.homestead.placed = three;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const p3 = await session.openPanel();
  await session.shot('a1-tag-panel-level-390.png');
  const lv3 = p3.tags.find((t) => t.name === '花香')?.level ?? null;
  lv1 === 1 && lv3 === 2
    ? pass('A1-TAG-02', '1–2 件微亮、≥3 件明亮', `花香 ${lv1} → ${lv3}`)
    : fail('A1-TAG-02', '1–2 件微亮、≥3 件明亮',
        `花香档位 ${lv1} → ${lv3}（期望 1 → 2）${p3.root ? '' : '；面板未找到'}`);

  // TAG-03 全表标签计数
  const tagCount = {};
  let materialSum = 0;
  for (const row of CATALOG) {
    for (const t of row.tags) tagCount[t] = (tagCount[t] ?? 0) + 1;
    materialSum += row.amounts.reduce((a, b) => a + b, 0);
  }
  const expect = { 花香: 6, 温暖: 7, 安静: 7, 向阳: 6, 阴凉: 6, 湿润: 6 };
  const total = Object.values(tagCount).reduce((a, b) => a + b, 0);
  Object.keys(expect).every((k) => tagCount[k] === expect[k]) && total === 38
    ? pass('A1-TAG-03', '六标签 6/7/7/6/6/6＝38', `材料合计 ${materialSum}`)
    : fail('A1-TAG-03', '六标签 6/7/7/6/6/6＝38', `实测 ${JSON.stringify(tagCount)}，合计 ${total}；材料 ${materialSum}`);

  // TAG-04 多标签逐项命中与档位
  const mixed = [placed(0, 'FU-10', 0, 0), placed(1, 'FU-12', 2, 0), placed(2, 'FU-04', 4, 0)];
  await session.load((s) => {
    s.homestead.placed = mixed;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const pm = await session.openPanel();
  const lv = Object.fromEntries(pm.tags.map((t) => [t.name, t.level]));
  const mixOk = lv['花香'] === 1 && lv['湿润'] === 1 && lv['阴凉'] === 1 && lv['安静'] === 1 && lv['温暖'] === 1 && lv['向阳'] === 0;
  mixOk
    ? pass('A1-TAG-04', '多标签逐项命中、档位与件数一致', JSON.stringify(lv))
    : fail('A1-TAG-04', '多标签逐项命中、档位与件数一致', `实际 ${JSON.stringify(lv)}（期望 花香1/湿润1/阴凉1/安静1/温暖1/向阳0）`);

  // TAG-05 同实例去重
  await session.load((s) => {
    s.homestead.placed = [placed(0, 'FU-10', 0, 0), placed(0, 'FU-10', 1, 0)];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  const dup = tagsOf((await session.save())?.homestead);
  dup.list.filter((t) => t === '花香').length === 1
    ? pass('A1-TAG-05', '同实例重复只算一次', '花香去重为 1')
    : fail('A1-TAG-05', '同实例重复只算一次', `tags=${JSON.stringify(dup.list)}`);

  // TAG-06 旧档无 tags 回填后重算（面板明亮）
  await session.load((s) => {
    s.homestead.placed = three;
    s.homestead.ver = 2;
    delete s.homestead.tags;
  });
  await session.openDecor();
  const p6 = await session.openPanel();
  const lv6 = p6.tags.find((t) => t.name === '花香')?.level ?? null;
  lv6 === 2
    ? pass('A1-TAG-06', '旧档无 tags 回填后重算', `花香档位 ${lv6}`)
    : fail('A1-TAG-06', '旧档无 tags 回填后重算', `花香档位 ${lv6}（期望 2）${p6.root ? '' : '；面板未找到'}`);

  // TAG-07 候选 3 只（名字＋族名），无数字与概率
  await session.openDecor();
  const p7 = await session.openPanel();
  await session.shot('a1-tag-candidates-430.png');
  const cands = p7.candidates;
  const candOk = cands.length === 3 && cands.every((c) => FAMILIES.some((f) => c.includes(f)));
  const textBad = /\d|%|概率|保底|missStreak/i.test(p7.text);
  candOk && !textBad
    ? pass('A1-TAG-07', '候选 3 只（名字＋族名）、无数字与概率', cands.join(' | '))
    : fail('A1-TAG-07', '候选 3 只（名字＋族名）、无数字与概率',
        `候选=${JSON.stringify(cands)}（期望 3 个且含族名）；面板含数字/概率=${textBad}`);
}

async function caseMig(session) {
  if (!want('MIG')) return;
  const v1 = clone(TEMPLATE);
  v1.homestead = {
    ...v1.homestead,
    placed: [placed(0, 'FU-01', 0, 0), placed(1, 'FU-10', 0, 0)],
    owned: ['FU-01', 'FU-10', 'FU-20'],
    tags: [],
  };
  v1.homestead.placed[0].x = 0.2;
  v1.homestead.placed[0].y = 0.4;
  v1.homestead.placed[1].x = 0.9;
  v1.homestead.placed[1].y = 0.6;
  for (const item of v1.homestead.placed) {
    delete item.cx;
    delete item.cy;
    delete item.rot;
  }
  delete v1.homestead.ver;
  await session.inject(v1);
  const o1 = await session.save();
  const h1 = o1?.homestead ?? {};
  const p1 = h1.placed ?? [];
  const ok1 =
    h1.ver === 2 &&
    p1[0]?.cx === 1 && p1[0]?.cy === 2 &&
    p1[1]?.cx === 5 && p1[1]?.cy === 3 &&
    p1[0]?.x === 0.2 && p1[0]?.y === 0.4 &&
    (h1.owned ?? []).length === 3;
  ok1
    ? pass('A1-MIG-01', 'V1 旧档：ver=2、坐标折算、x/y 不写回、已购不丢', `cx/cy=${JSON.stringify(p1.map((p) => [p.cx, p.cy]))}`)
    : fail('A1-MIG-01', 'V1 旧档：ver=2、坐标折算、x/y 不写回、已购不丢',
        `ver=${h1.ver} cx/cy=${JSON.stringify(p1.map((p) => [p.cx, p.cy]))} x/y=${JSON.stringify(p1.map((p) => [p.x, p.y]))} owned=${Array.isArray(h1.owned) ? h1.owned.length : '缺失'}`);
  writeFileSync(join(OUT, 'a1-mig-v1.json'), JSON.stringify(h1, null, 2));

  const v2 = clone(TEMPLATE);
  v2.homestead = { ...v2.homestead, ver: 1, placed: [placed(0, 'FU-06', 4, 2, 90)], tags: [] };
  v2.homestead.placed[0].x = 0.1;
  v2.homestead.placed[0].y = 0.1;
  await session.inject(v2);
  const h2 = (await session.save())?.homestead ?? {};
  const p2 = h2.placed?.[0] ?? {};
  h2.ver === 2 && p2.cx === 4 && p2.cy === 2 && p2.rot === 90
    ? pass('A1-MIG-02', 'V2 半新档：格坐标与角度保留', 'cx=4 cy=2 rot=90')
    : fail('A1-MIG-02', 'V2 半新档：格坐标与角度保留', `ver=${h2.ver} cx=${p2.cx} cy=${p2.cy} rot=${p2.rot}`);
  writeFileSync(join(OUT, 'a1-mig-v2.json'), JSON.stringify(h2, null, 2));

  const v3 = clone(TEMPLATE);
  v3.homestead = { ...v3.homestead, placed: [placed(0, 'FU-10', 1, 1)], tags: [] };
  delete v3.homestead.ver;
  delete v3.homestead.tags;
  delete v3.homestead.placed[0].rot;
  await session.inject(v3);
  const h3 = (await session.save())?.homestead ?? {};
  const t3 = tagsOf(h3);
  h3.ver === 2 && h3.placed?.[0]?.rot === 0 && t3.list.length > 0
    ? pass('A1-MIG-03', 'V3 缺字段：ver=2、rot=0、tags 重算', JSON.stringify(t3.list))
    : fail('A1-MIG-03', 'V3 缺字段：ver=2、rot=0、tags 重算', `ver=${h3.ver} rot=${h3.placed?.[0]?.rot} tags=${JSON.stringify(t3.list)}`);

  const unknown = clone(TEMPLATE);
  unknown.homestead = {
    ...unknown.homestead,
    ver: 2,
    tags: [],
    placed: Array.from({ length: 10 }, (_, i) => placed(i, 'FU-99', i % 6, 0)),
  };
  await session.inject(unknown);
  const kept = (await session.save())?.homestead?.placed?.length ?? -1;
  kept === 0
    ? pass('A1-MIG-04', '未知 furnitureId 全丢弃', '10 → 0')
    : fail('A1-MIG-04', '未知 furnitureId 全丢弃', `保留 ${kept} 条`);

  const coords = [
    { x: 0, y: 0 },
    { x: 0.999, y: 0.999 },
    { x: 1, y: 1 },
    { x: 5.999 / 6, y: 5.999 / 6 },
  ];
  const cSave = clone(TEMPLATE);
  cSave.homestead = {
    ...cSave.homestead,
    tags: [],
    placed: coords.map((c, i) => {
      const row = placed(i, 'FU-01', 0, 0);
      delete row.cx;
      delete row.cy;
      row.x = c.x;
      row.y = c.y;
      return row;
    }),
  };
  delete cSave.homestead.ver;
  await session.inject(cSave);
  const rows = ((await session.save())?.homestead?.placed ?? []).map((p) => [p.cx, p.cy]);
  const has00 = rows.some(([cx, cy]) => cx === 0 && cy === 0);
  const has55 = rows.some(([cx, cy]) => cx === 5 && cy === 5);
  const allLegal = rows.every(([cx, cy]) => cx >= 0 && cx <= 5 && cy >= 0 && cy <= 5);
  has00 && has55 && allLegal
    ? pass('A1-MIG-05', '坐标折叠逐条对表（越界丢弃）', `rows=${JSON.stringify(rows)}`)
    : fail('A1-MIG-05', '坐标折叠逐条对表（越界丢弃）', `rows=${JSON.stringify(rows)}`);

  // MIG-07（CO-09）：7 件升级为 2×2 后，旧档越界/重叠件应回背包、不丢件
  const upgraded = clone(TEMPLATE);
  upgraded.homestead = {
    ...upgraded.homestead,
    ver: 1,
    tags: [],
    owned: [],
    placed: [
      placed(0, 'FU-01', 4, 4),
      placed(1, 'FU-02', 5, 5),
      placed(2, 'FU-03', 1, 1),
      placed(3, 'FU-11', 2, 2),
    ],
  };
  await session.inject(upgraded);
  const up = await session.save();
  const upPlaced = (up?.homestead?.placed ?? []).map((x) => x.furnitureId);
  const upOwned = up?.homestead?.owned ?? [];
  // owned 为「已拥有」清单（含已摆放件），回背包判定=从 placed 移除但仍在 owned
  const allOwned = ['FU-01', 'FU-02', 'FU-03', 'FU-11'].every((id) => upOwned.includes(id));
  const noOob = !upPlaced.includes('FU-02');
  const overlapKept = (upPlaced.includes('FU-03') ? 1 : 0) + (upPlaced.includes('FU-11') ? 1 : 0);
  const legalOnly = upPlaced.every((id) => ['FU-01', 'FU-03', 'FU-11'].includes(id));
  allOwned && noOob && overlapKept === 1 && legalOnly
    ? pass('A1-MIG-07', '升级件越界/重叠回背包、不丢件', `placed=${JSON.stringify(upPlaced)}，owned 保留 4 件，越界件已出 placed`)
    : fail('A1-MIG-07', '升级件越界/重叠回背包、不丢件',
        `placed=${JSON.stringify(upPlaced)}，owned=${JSON.stringify(upOwned)}；不丢件=${allOwned}，越界出列=${noOob}，重叠保留数=${overlapKept}`);
  writeFileSync(join(OUT, 'a1-mig-upgraded.json'), JSON.stringify(up?.homestead ?? null, null, 2));

  const typical = clone(TEMPLATE);
  typical.homestead = {
    ...typical.homestead,
    ver: 2,
    tags: [],
    placed: [placed(0, 'FU-01', 0, 0), placed(1, 'FU-10', 5, 1, 90), placed(2, 'FU-06', 0, 3, 90)],
    owned: ['FU-01', 'FU-10', 'FU-06'],
    presets: [{ name: 'qa', items: [placed(0, 'FU-01', 1, 1)] }],
  };
  await session.inject(typical);
  const a = await session.text();
  const first = a ? JSON.parse(a) : null;
  await session.inject(first ?? typical);
  const b = await session.text();
  const second = b ? JSON.parse(b) : null;
  const same = ['homestead', 'wardrobe', 'wallet'].every(
    (k) => JSON.stringify(first?.[k]) === JSON.stringify(second?.[k])
  );
  SAVE_BYTES = Buffer.byteLength(b ?? '', 'utf8');
  const noImage = !(b ?? '').includes('data:image');
  same && SAVE_BYTES <= 512 * 1024 && noImage
    ? pass('A1-MIG-06', '序列化往返等值、≤512 KB、无位图', `${SAVE_BYTES} 字节`)
    : fail('A1-MIG-06', '序列化往返等值、≤512 KB、无位图', `等值=${same} 字节=${SAVE_BYTES} 无位图=${noImage}`);
  if (want('SIZE')) {
    SAVE_BYTES <= 512 * 1024 && noImage
      ? pass('A1-SIZE-03', '存档 ≤512 KB 且不含位图', `${SAVE_BYTES} 字节`)
      : fail('A1-SIZE-03', '存档 ≤512 KB 且不含位图', `${SAVE_BYTES} 字节，无位图=${noImage}`);
  }
}

async function casePairwise(session) {
  if (!want('PW')) return;
  await session.viewport(390, 844);
  const setup = async (patch, withDoor = false) => {
    await session.load((s) => {
      s.homestead.ver = 2;
      s.homestead.placed = [];
      s.homestead.tags = [];
      if (withDoor) {
        s.visitors = {
          ...s.visitors,
          doorGift: { from: 'visitor', itemId: 'FU-16', dayKey: '2026-12-18' },
          doorQueue: [{ from: 'visitor', itemId: 'FU-16', dayKey: '2026-12-18' }],
        };
      }
      patch(s);
    });
    return await session.openDecor();
  };
  const doorLen = async () => (await session.save())?.visitors?.doorQueue?.length ?? -1;

  // PW-01 空院 + 1×1
  await setup((s) => {});
  await session.card('FU-10');
  await session.cell(0, 0);
  await sleep(200);
  const pw1 = await session.metrics();
  await session.saveLayout();
  const pw1s = tagsOf((await session.save())?.homestead);
  pw1.payload === 1 && pw1s.counts['花香'] === 1
    ? pass('A1-PW-01', '空院 + 1×1 落格与气质', `计数 ${pw1.count}，花香×1`)
    : fail('A1-PW-01', '空院 + 1×1 落格与气质', `计数 ${pw1.count}，tags=${JSON.stringify(pw1s.counts)}`);

  // PW-02 空院 + 2×2 + 90°
  await setup((s) => {});
  await session.card('FU-06');
  await session.cell(0, 3);
  await sleep(200);
  await session.tool('旋转');
  await sleep(200);
  const pw2 = await session.metrics();
  await session.saveLayout();
  const pw2p = (await session.save())?.homestead?.placed?.[0];
  pw2.occupied === 4 && pw2p?.cx === 0 && pw2p?.cy === 3 && pw2p?.rot === 90
    ? pass('A1-PW-02', '空院 + 2×2 + 90° 占 4 格', `occupied=4 rot=90`)
    : fail('A1-PW-02', '空院 + 2×2 + 90° 占 4 格', `occupied=${pw2.occupied} placed=${JSON.stringify(pw2p && [pw2p.cx, pw2p.cy, pw2p.rot])}`);

  // PW-03 典型 + 同格重复 + doorGift 不被消费
  await setup((s) => { s.homestead.placed = [placed(0, 'FU-01', 2, 2)]; }, true);
  const doorBefore = await doorLen();
  await session.card('FU-01');
  await session.cell(2, 2);
  await sleep(200);
  const pw3 = await session.metrics();
  await session.saveLayout();
  const pw3n = (await session.save())?.homestead?.placed?.length ?? -1;
  const doorAfter = await doorLen();
  pw3n === 1 && doorBefore === doorAfter
    ? pass('A1-PW-03', '同格重复拒绝且不动门口包裹', `placed=1，doorQueue=${doorAfter}，提示「${pw3.hint}」`)
    : fail('A1-PW-03', '同格重复拒绝且不动门口包裹', `placed=${pw3n}，doorQueue ${doorBefore}→${doorAfter}`);

  // PW-04 2×2 局部重叠
  await setup((s) => { s.homestead.placed = [placed(0, 'FU-01', 2, 2)]; });
  await session.card('FU-06');
  await session.cell(2, 2);
  await sleep(200);
  const pw4 = await session.metrics();
  pw4.payload === 1 && pw4.occupied === 1
    ? pass('A1-PW-04', '2×2 局部重叠拒绝', `计数 ${pw4.count}，占用 ${pw4.occupied}`)
    : fail('A1-PW-04', '2×2 局部重叠拒绝', `计数 ${pw4.count}，占用 ${pw4.occupied}`);

  // PW-05 满格 + 第 37 件
  const full = [];
  for (let cy = 0; cy < 6; cy += 1) for (let cx = 0; cx < 6; cx += 1) full.push(placed(full.length, 'FU-01', cx, cy));
  await setup((s) => { s.homestead.placed = full; });
  await session.card('FU-01');
  await session.cell(3, 3);
  await sleep(200);
  const pw5 = await session.metrics();
  await session.saveLayout();
  const pw5n = (await session.save())?.homestead?.placed?.length ?? -1;
  pw5.payload === 36 && pw5n === 36
    ? pass('A1-PW-05', '满格 + 第 37 件 limit', `计数 ${pw5.count}，落盘 ${pw5n}，提示「${pw5.hint}」`)
    : fail('A1-PW-05', '满格 + 第 37 件 limit', `计数 ${pw5.count}，落盘 ${pw5n}`);

  // PW-06 满格 + 2×2
  await setup((s) => { s.homestead.placed = full; }, true);
  const door6 = await doorLen();
  await session.card('FU-24');
  await session.cell(4, 4);
  await sleep(200);
  const pw6 = await session.metrics();
  const door6b = await doorLen();
  pw6.payload === 36 && door6 === door6b
    ? pass('A1-PW-06', '满格 + 2×2 先判 limit', `计数 ${pw6.count}，doorQueue 不变`)
    : fail('A1-PW-06', '满格 + 2×2 先判 limit', `计数 ${pw6.count}，doorQueue ${door6}→${door6b}`);

  // PW-07 2×2 右下越界
  await setup((s) => {});
  await session.card('FU-24');
  await session.cell(5, 5);
  await sleep(200);
  const pw7 = await session.metrics();
  await session.saveLayout();
  const pw7n = (await session.save())?.homestead?.placed?.length ?? -1;
  pw7.payload === 0 && pw7n === 0
    ? pass('A1-PW-07', '2×2 右下越界拦截', `计数 ${pw7.count}，提示「${pw7.hint}」`)
    : fail('A1-PW-07', '2×2 右下越界拦截', `计数 ${pw7.count}，落盘 ${pw7n}`);

  // PW-08 越界 + 包裹串行
  await setup((s) => {}, true);
  const door8 = await doorLen();
  await session.card('FU-24');
  await session.cell(5, 5);
  await sleep(200);
  await session.saveLayout();
  const pw8n = (await session.save())?.homestead?.placed?.length ?? -1;
  const door8b = await doorLen();
  pw8n === 0 && door8 === 1 && door8b === 1
    ? pass('A1-PW-08', '越界不落且包裹队列不重复', `placed=0，doorQueue=1`)
    : fail('A1-PW-08', '越界不落且包裹队列不重复', `placed=${pw8n}，doorQueue ${door8}→${door8b}`);

  // PW-09 rot:2 件 90° 折返
  await setup((s) => {});
  await session.card('FU-02');
  await session.cell(1, 1);
  await sleep(200);
  await session.tool('旋转');
  await sleep(200);
  await session.saveLayout();
  const pw9 = (await session.save())?.homestead?.placed?.[0]?.rot;
  [0, 180].includes(pw9)
    ? pass('A1-PW-09', 'rot:2 件旋转折 0/180', `rot=${pw9}`)
    : fail('A1-PW-09', 'rot:2 件旋转折 0/180', `rot=${pw9}`);

  // PW-10 自身拖回原格
  await setup((s) => { s.homestead.placed = [placed(0, 'FU-01', 2, 2)]; });
  await session.card('FU-01');
  await session.cell(2, 2);
  await sleep(200);
  const pw10 = await session.metrics();
  pw10.payload === 1 && pw10.occupied === 1
    ? pass('A1-PW-10', '自身拖回原格不判冲突', `计数 ${pw10.count}`)
    : fail('A1-PW-10', '自身拖回原格不判冲突', `计数 ${pw10.count}，占用 ${pw10.occupied}`);

  // PW-11 满格 + 2×2 选中四格 + 旋转
  const full2 = [placed(0, 'FU-06', 0, 3)];
  const used = new Set(['0,3', '1,3', '0,4', '1,4']);
  for (let cy = 0; cy < 6; cy += 1) {
    for (let cx = 0; cx < 6; cx += 1) {
      if (used.has(`${cx},${cy}`)) continue;
      full2.push(placed(full2.length, 'FU-01', cx, cy));
    }
  }
  await setup((s) => { s.homestead.placed = full2; }, true);
  const door11 = await doorLen();
  await session.cell(0, 3);
  await sleep(200);
  const selBefore = await session.metrics();
  await session.tool('旋转');
  await sleep(200);
  const selAfter = await session.metrics();
  const door11b = await doorLen();
  selBefore.selected === 4 && selAfter.selected === 4 && door11 === door11b
    ? pass('A1-PW-11', '满格 2×2 选中四格并旋转', `selected 4→4，doorQueue 不变`)
    : fail('A1-PW-11', '满格 2×2 选中四格并旋转', `selected ${selBefore.selected}→${selAfter.selected}，doorQueue ${door11}→${door11b}`);

  // PW-12 同日包裹串行（旧 doorGift 前置 + 去重）
  await setup((s) => {}, true);
  const pw12 = await session.save();
  const queue = pw12?.visitors?.doorQueue ?? [];
  queue.length === 1 && queue[0]?.itemId === 'FU-16'
    ? pass('A1-PW-12', '同日门口包裹串行且去重', `doorQueue=1，队首 FU-16`)
    : fail('A1-PW-12', '同日门口包裹串行且去重', `doorQueue=${JSON.stringify(queue)}`);

  // PW-13 局部重叠失败不影响包裹
  await setup((s) => { s.homestead.placed = [placed(0, 'FU-01', 2, 2)]; }, true);
  const door13 = await doorLen();
  await session.card('FU-06');
  await session.cell(2, 2);
  await sleep(200);
  await session.saveLayout();
  const door13b = await doorLen();
  const pw13n = (await session.save())?.homestead?.placed?.length ?? -1;
  pw13n === 1 && door13 === door13b
    ? pass('A1-PW-13', '重叠失败不改布置与包裹', `placed=1，doorQueue=${door13b}`)
    : fail('A1-PW-13', '重叠失败不改布置与包裹', `placed=${pw13n}，doorQueue ${door13}→${door13b}`);

  // PW-14 满格 + 同格重复
  await setup((s) => { s.homestead.placed = full; });
  await session.card('FU-01');
  await session.cell(0, 0);
  await sleep(200);
  const pw14 = await session.metrics();
  await session.saveLayout();
  const pw14n = (await session.save())?.homestead?.placed?.length ?? -1;
  pw14.payload === 36 && pw14n === 36
    ? pass('A1-PW-14', '满格 + 同格重复：limit 优先、不写入', `计数 ${pw14.count}，提示「${pw14.hint}」`)
    : fail('A1-PW-14', '满格 + 同格重复：limit 优先、不写入', `计数 ${pw14.count}，落盘 ${pw14n}`);
}

async function caseArtEvidence(session) {
  if (!want('ART')) return;
  await session.viewport(390, 844);

  // 证据 1：FU-06 四向截图（rot:4 的 90/270 为水平镜像，按裁定不判整帧旋转）
  await session.load((s) => {
    s.homestead.ver = 2;
    s.homestead.tags = [];
    s.homestead.placed = [placed(0, 'FU-06', 0, 3)];
  });
  await session.openDecor();
  const fu06 = [0];
  for (const deg of [0, 90, 180, 270]) {
    await session.shot(`a1-fu06-rot-${deg}.png`);
    if (deg !== 270) {
      await session.cell(0, 3);
      await session.tool('旋转');
      await sleep(250);
      const saved = await session.saveLayout();
      fu06.push(saved.save?.homestead?.placed?.[0]?.rot ?? null);
    }
  }
  [0, 90, 180, 270].every((v) => fu06.includes(v))
    ? pass('A1-ART-01', 'FU-06 四向旋转留证', `rot 序列 ${JSON.stringify(fu06)}，截图 a1-fu06-rot-0/90/180/270.png（90/270 按裁定为水平镜像）`)
    : fail('A1-ART-01', 'FU-06 四向旋转留证', `rot 序列 ${JSON.stringify(fu06)}，缺 0/90/180/270 中的值`);

  // 证据 2：FU-02 rot:2 归一（只允许 0/180）
  await session.load((s) => {
    s.homestead.ver = 2;
    s.homestead.tags = [];
    s.homestead.placed = [placed(0, 'FU-02', 1, 1, 0)];
  });
  await session.openDecor();
  await session.shot('a1-fu02-rot2-0.png');
  await session.cell(1, 1);
  await session.tool('旋转');
  await sleep(250);
  await session.shot('a1-fu02-rot2-after.png');
  const rot2 = await session.saveLayout();
  const rot2v = rot2.save?.homestead?.placed?.[0]?.rot;
  rot2v === 180
    ? pass('A1-ART-02', 'FU-02 rot:2 只落 0/180', `0 → ${rot2v}，截图 a1-fu02-rot2-0/after.png`)
    : fail('A1-ART-02', 'FU-02 rot:2 只落 0/180', `rot=${rot2v}（期望 180）`);

  // 证据 3：FU-11 置于 cy=0 三档截图（允许溢出绘制，不判裁切）
  const widths = [];
  for (const vp of VIEWPORTS) {
    await session.viewport(vp.width, vp.height);
    await session.load((s) => {
      s.homestead.ver = 2;
      s.homestead.tags = [];
      s.homestead.placed = [placed(0, 'FU-11', 2, 0)];
    });
    await session.openDecor();
    const m = await session.metrics();
    await session.shot(`a1-fu11-cy0-${vp.width}.png`);
    widths.push([vp.width, m.occupied]);
  }
  const fu11 = CATALOG.find((r) => r.id === 'FU-11');
  const shotsOk = widths.length === 3 && widths.every(([, occ]) => occ > 0);
  if (!shotsOk) {
    fail('A1-ART-03', 'FU-11 cy=0 三档留证', `三档截图未全部落成：${JSON.stringify(widths)}`);
  } else if (fu11 && fu11.footprint !== 2) {
    fail('A1-ART-03', 'FU-11 cy=0 三档留证',
      `截图已留（a1-fu11-cy0-360/390/430.png），但 FU-11 footprint=${fu11.footprint}，复审口径为 2×2`);
  } else {
    pass('A1-ART-03', 'FU-11 cy=0 三档留证',
      `占用 ${JSON.stringify(widths)}（2×2 计 4 格），截图 a1-fu11-cy0-360/390/430.png（溢出按裁定允许）`);
  }
  await session.viewport(390, 844);
}

async function caseContent() {
  if (!want('CNT')) return;
  const banned = ['错过', '来不及', '失败', '没了', '捕捉', '稀有', '概率', '明信片', '联机', '好友', '串门', '排行榜'];
  const hits = banned.filter((w) => BUNDLE_HTML.includes(w));
  const mailbox = BUNDLE_HTML.includes('信箱');
  const oldClaim = /24\s*件全部可摆|24\s*件全部可合成可摆|全部可摆/.test(BUNDLE_HTML);
  hits.length === 0 && !oldClaim
    ? pass('A1-CNT-04', '文案门禁：禁用词 0 命中、无「24 件全部可摆」', `扫描 ${banned.length} 词${mailbox ? '；「信箱」仅为家具名' : ''}`)
    : fail('A1-CNT-04', '文案门禁：禁用词 0 命中、无「24 件全部可摆」',
        `命中词：${hits.join('、') || '无'}；旧口径措辞=${oldClaim}${mailbox ? '（另有家具名「旧木信箱」，单列不计）' : ''}`);

}

async function casePlaceAll(session) {
  if (!want('CNT')) return;
  if (CATALOG.length !== 24) {
    skip('A1-CNT-01', '24 件逐件可摆与占格表', `包内家具 ${CATALOG.length} 件，无法验证 24 件`);
    skip('A1-CNT-05', '混摆上限 18 件', `包内家具 ${CATALOG.length} 件，无法构造 18 件混摆`);
    return;
  }
  const two = CATALOG.filter((r) => r.footprint === 2).map((r) => r.id);
  const rot2 = CATALOG.filter((r) => r.rot === 2).map((r) => r.id);
  const sameSet = (a, b) => a.length === b.length && a.every((v) => b.includes(v));
  const expectTwo = ['FU-02', 'FU-03', 'FU-06', 'FU-07', 'FU-08', 'FU-11', 'FU-12', 'FU-13', 'FU-16', 'FU-18', 'FU-19', 'FU-24'];
  const tableOk = sameSet(two, expectTwo) && sameSet(rot2, ['FU-02', 'FU-08', 'FU-17', 'FU-19']);

  await session.viewport(390, 844);
  await session.load((s) => {
    s.homestead.placed = [];
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const bad = [];
  for (const row of CATALOG) {
    await session.card(row.id);
    await session.cell(0, row.footprint === 2 ? 4 : 0);
    await sleep(140);
    const m = await session.metrics();
    const cells = row.footprint * row.footprint;
    if (m.payload !== 1 || m.occupied !== cells) bad.push([row.id, m.count, m.occupied]);
    await session.tool('撤销');
    await sleep(140);
    const m2 = await session.metrics();
    if (m2.payload !== 0) bad.push([row.id, 'undo', m2.count]);
  }
  writeFileSync(join(OUT, 'a1-cnt-place-all.json'), JSON.stringify({ total: CATALOG.length, two, rot2, bad }, null, 2));
  tableOk && bad.length === 0
    ? pass('A1-CNT-01', '24 件逐件可摆（24/24）与占格/旋转表一致', `2×2=${two.length} 件，1×1=${24 - two.length} 件，逐件落格 24/24`)
    : fail('A1-CNT-01', '24 件逐件可摆（24/24）与占格/旋转表一致',
        `占格表一致=${tableOk}（2×2 ${two.length} 件 [${two.join('/')}]）；逐件异常 ${bad.length} 项：${JSON.stringify(bad.slice(0, 5))}`);

  // CNT-05：混摆上限 18 件（6×2×2 + 12×1×1 = 36 格），不要求 24 件同时摆满
  const mixed = [];
  let n = 0;
  for (let cy = 0; cy < 4; cy += 2) {
    for (let cx = 0; cx < 6; cx += 2) mixed.push(placed(n++, 'FU-06', cx, cy));
  }
  for (let cy = 4; cy < 6; cy += 1) {
    for (let cx = 0; cx < 6; cx += 1) mixed.push(placed(n++, 'FU-01', cx, cy));
  }
  await session.load((s) => {
    s.homestead.placed = mixed;
    s.homestead.tags = [];
    s.homestead.ver = 2;
  });
  await session.openDecor();
  const m18 = await session.metrics();
  await session.card('FU-10');
  await session.cell(0, 0);
  await sleep(200);
  const m18b = await session.metrics();
  await session.saveLayout();
  const n18 = (await session.save())?.homestead?.placed?.length ?? -1;
  m18.occupied === 36 && m18.payload === 18 && m18b.payload === 18 && n18 === 18
    ? pass('A1-CNT-05', '混摆上限 18 件（36 格），不要求同时摆满', `占用 ${m18.occupied}，件 ${m18.payload}→${m18b.payload}`)
    : fail('A1-CNT-05', '混摆上限 18 件（36 格），不要求同时摆满',
        `占用 ${m18.occupied}，件 ${m18.payload}→${m18b.payload}，落盘 ${n18}（期望 36 格 / 18 件）`);
}

async function caseCodex(session) {
  if (!want('CNT')) return;
  await session.viewport(390, 844);
  const opened = await session.eval(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('图鉴'));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  await sleep(500);
  if (!opened) {
    skip('A1-CNT-02', '家具页签 24 计数、不进 50 分母', '未找到图鉴入口（底栏按钮文案不含「图鉴」）');
    return;
  }
  const text = await session.eval(`(document.body.textContent || '').replace(/\\s+/g, ' ')`);
  const has50 = /(\/\s*50|50\s*项|\b50\b)/.test(text);
  const has24 = /24/.test(text);
  has50 && has24
    ? pass('A1-CNT-02', '家具页签 24 计数、不进 50 分母', '页面同时出现 24 与 50')
    : fail('A1-CNT-02', '家具页签 24 计数、不进 50 分母', `出现 24=${has24}，出现 50=${has50}`);
  await session.shot('a1-codex-390.png');

  // CNT-03：debugPlace 注入 10 件，验证 codex.furniture 解锁与 CL-05
  const hook = await session.eval(`typeof window.debugPlace === 'function'`);
  if (!hook) {
    unimpl('A1-CNT-03', 'codex.furniture ≥10 触发 CL-05（debugPlace 补测）',
      '当前产物无 window.debugPlace（P-11 §13：仅 dev、prod tree-shake）；需对 dev 地址执行，本轮未测、不计通过');
    return;
  }
  const ids = ['FU-01', 'FU-04', 'FU-05', 'FU-09', 'FU-10', 'FU-14', 'FU-15', 'FU-17', 'FU-20', 'FU-21'];
  const cells = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [0, 2], [2, 2], [4, 2], [0, 4]];
  // 家具图鉴以 codex.furniture 计：先补 10 件已点亮，再用 debugPlace 逐件落格
  await session.load((s) => {
    s.codex = s.codex ?? {};
    s.codex.furniture = ids;
    s.homestead.placed = [];
    s.homestead.tags = [];
  });
  const injected = await session.eval(`(() => {
    const ids = ${JSON.stringify(ids)};
    const cells = ${JSON.stringify(cells)};
    let n = 0;
    for (let i = 0; i < ids.length; i += 1) {
      try { window.debugPlace(ids[i], cells[i][0], cells[i][1], 0); n += 1; } catch (e) { /* 跳过失败项 */ }
    }
    return n;
  })()`);
  await sleep(400);
  await session.eval(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('图鉴'));
    if (btn) btn.click();
  })()`);
  await sleep(400);
  const codexText = await session.eval(`(document.body.textContent || '').replace(/\s+/g, ' ')`);
  const cnt = codexText.match(/(\d+)\s*\/\s*50/);
  const unlocked = cnt ? Number(cnt[1]) : -1;
  const codexLen = await session.eval(`(() => {
    try { return (JSON.parse(localStorage.getItem('qishou.save.v3') || '{}').codex?.furniture || []).length; } catch { return -1; }
  })()`);
  await session.shot('a1-cnt03-codex-390.png');
  injected >= 10 && (unlocked >= 10 || codexLen >= 10)
    ? pass('A1-CNT-03', 'codex.furniture ≥10 触发 CL-05（debugPlace 补测）', `注入 ${injected}/10，图鉴计数 ${unlocked}，codex.furniture ${codexLen}`)
    : fail('A1-CNT-03', 'codex.furniture ≥10 触发 CL-05（debugPlace 补测）',
        `注入 ${injected}/10，图鉴计数 ${unlocked}，codex.furniture ${codexLen}（期望 ≥10）`);
}

// T-A-012（2026-12-19 PM 裁定）：硬上限 1.90 MiB；旧 1.8 MiB（1,887,437 B）作废
const SIZE_HARD = 1992294; // 1,992,294 B 硬上限
const SIZE_WARN = 1966080; // 1,966,080 B 预警线（超过即备注，不判 FAIL）

async function caseSize(singlePath) {
  if (!want('SIZE')) return;
  const title = '单文件 ≤1,992,294 B（1.90 MiB，预警 1,966,080 B）';
  if (!singlePath || !existsSync(singlePath)) {
    skip('A1-SIZE-01', title, `未找到单文件 ${singlePath}`);
    return;
  }
  const bytes = statSync(singlePath).size;
  const detail = `${bytes} B（${(bytes / 1048576).toFixed(2)} MB）`
    + (bytes > SIZE_HARD ? '，超硬限' : bytes > SIZE_WARN ? '，预警区（未超硬限）' : '，未超预警');
  bytes > SIZE_HARD
    ? fail('A1-SIZE-01', title, `${detail}，超出 ${bytes - SIZE_HARD} B`)
    : pass('A1-SIZE-01', title, detail);
  const html = readFileSync(singlePath, 'utf8');
  const external = [...html.matchAll(/<(script|link)[^>]+(?:src|href)="([^"]+)"/g)]
    .map((m) => m[2])
    .filter((u) => !u.startsWith('data:') && !u.startsWith('#'));
  external.length === 0
    ? pass('A1-SIZE-02', '单文件自包含（无外链 JS/CSS）', `内联图片 ${(html.match(/data:image\//g) ?? []).length} 处`)
    : fail('A1-SIZE-02', '单文件自包含（无外链 JS/CSS）', `外链：${external.join(', ')}`);
}

async function caseNet(session) {
  if (!want('NET')) return;
  const origin = new URL(session.base).origin;
  const external = netRequests.filter((r) => new URL(r.url).origin !== origin);
  const sub = netRequests.filter((r) => r.type !== 'Document' && !r.url.endsWith('/favicon.ico'));
  const dynamic = netRequests.filter((r) => ['XHR', 'Fetch', 'WebSocket', 'EventSource'].includes(r.type));
  sub.length === 0 && dynamic.length === 0
    ? pass('A1-NET-01', '发布形态 0 个非文档请求', `总请求 ${netRequests.length}（含 document）`)
    : fail('A1-NET-01', '发布形态 0 个非文档请求', `非文档 ${sub.length}：${sub.slice(0, 4).map((r) => r.url).join(' | ')}`);
  external.length === 0
    ? pass('A1-NET-02', '无第三方域请求', '全部落在本地 origin')
    : fail('A1-NET-02', '无第三方域请求', external.map((r) => r.url).join(', '));
  writeFileSync(join(OUT, 'a1-net.log'), netRequests.map((r) => `${r.type}\t${r.url}`).join('\n') + '\n');

  if (BUNDLE_HTML) {
    const audio = /<audio|<video/i.test(BUNDLE_HTML);
    const pay = /(微信支付|支付宝|充值|购买绒币|内购)/.test(BUNDLE_HTML);
    !audio && !pay
      ? pass('A1-NET-03', '无音视频与真实付费入口', '未命中 <audio>/<video>/支付字样')
      : fail('A1-NET-03', '无音视频与真实付费入口', `音视频=${audio} 付费=${pay}`);
  } else {
    skip('A1-NET-03', '无音视频与真实付费入口', '未加载单文件，无法扫描产物');
  }
}

async function casePerf(session) {
  if (!want('PERF')) return;
  await session.viewport(390, 844);
  const full = [];
  let pn = 0;
  for (let cy = 0; cy < 4; cy += 2) for (let cx = 0; cx < 6; cx += 2) full.push(placed(pn++, 'FU-06', cx, cy));
  for (let cy = 4; cy < 6; cy += 1) for (let cx = 0; cx < 6; cx += 1) full.push(placed(pn++, 'FU-01', cx, cy));
  await session.load((s) => {
    s.homestead.ver = 2;
    s.homestead.placed = full;
    s.homestead.tags = [];
  });
  const fps = await session.eval(`new Promise((done) => {
    let n = 0; const t0 = performance.now();
    const tick = () => { n += 1; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else done(n / ((performance.now() - t0) / 1000)); };
    requestAnimationFrame(tick);
  })`);
  fps >= 50
    ? pass('A1-PERF-01', '满格 36 格／18 件混摆帧率（软阈值 ≥50）', `${fps.toFixed(1)} fps`)
    : fail('A1-PERF-01', '满格 36 格／18 件混摆帧率（软阈值 ≥50）', `${fps.toFixed(1)} fps`);

  const dom = await session.eval(`({ nodes: document.querySelectorAll('*').length, cards: document.querySelectorAll('.decor-item').length })`);
  dom.nodes < 4000
    ? pass('A1-PERF-02', '家具走 canvas/格层，无每件 DOM', `DOM 节点 ${dom.nodes}，布置卡片 ${dom.cards}`)
    : fail('A1-PERF-02', '家具走 canvas/格层，无每件 DOM', `DOM 节点 ${dom.nodes} 偏高`);
}

/* ---------------- 主流程 ---------------- */

async function main() {
  const singlePath = ARGS.single ? resolve(ARGS.single) : resolve(ROOT, 'dist-single/index.html');
  let server = null;
  let base = ARGS.base;
  if (!base) {
    if (!existsSync(singlePath)) {
      console.error(`未找到单文件 ${singlePath}，且未给 --base`);
      process.exit(2);
    }
    server = await startServer(singlePath);
    base = `http://127.0.0.1:${ARGS.port}/`;
    BUNDLE_HTML = readFileSync(singlePath, 'utf8');
    CATALOG = extractCatalog(BUNDLE_HTML);
  } else {
    try {
      const html = await (await fetch(base)).text();
      BUNDLE_HTML = html;
      CATALOG = extractCatalog(html);
    } catch (err) {
      console.log(`包体抓取失败（--base 模式）：${err.message}`);
    }
  }
  console.log(`QA-A1 目标：${base}${ARGS.base ? '' : '（单文件模式）'}`);
  console.log(`包内家具：${CATALOG.length} 件`);

  // 基线存档模板：优先仓库 newSave，随后用页面归一化后的存档替换
  let seedSave = null;
  try {
    const mod = await import(pathToFileURL(join(ROOT, 'src/core/save.ts')).href);
    if (typeof mod.newSave === 'function') {
      seedSave = mod.newSave({
        name: '苔团',
        species: 'bud',
        colorIndex: 0,
        appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
        stats: { vigor: 10, wit: 10, bond: 20 },
        now: Date.now(),
      });
    }
  } catch {
    seedSave = null;
  }
  if (!seedSave) {
    console.error('无法导入 src/core/save.ts 生成种子存档，无法建立夹具');
    process.exit(2);
  }

  const port = 9300 + Math.floor(Math.random() * 300);
  const chrome = spawn(
    ARGS.chrome,
    ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
     `--remote-debugging-port=${port}`, '--user-data-dir=/tmp/qa-a1-chrome', 'about:blank'],
    { stdio: 'ignore' }
  );

  try {
    await waitEndpoint(port);
    const created = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
    const target = await created.json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok, bad) => {
      ws.addEventListener('open', ok);
      ws.addEventListener('error', bad);
    });
    const cdp = new Cdp(ws);
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
    });
    cdp.on('Runtime.exceptionThrown', (p) => consoleErrors.push(p.exceptionDetails?.exception?.description ?? 'exception'));
    cdp.on('Network.requestWillBeSent', (p) => {
      if (/^https?:/i.test(p.request.url)) netRequests.push({ type: p.type, url: p.request.url });
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Page.navigate', { url: base });
    await sleep(1600);

    const session = new Session(cdp, base);
    await session.ready();
    TEMPLATE = seedSave;
    await session.inject(TEMPLATE);
    const normalized = await session.save();
    if (normalized) TEMPLATE = normalized;
    const ownedAll = CATALOG.length === 24 ? CATALOG.map((r) => r.id) : Array.from({ length: 24 }, (_, i) => `FU-${cnt(i + 1)}`);
    if (!Array.isArray(TEMPLATE.homestead.owned) || TEMPLATE.homestead.owned.length === 0) {
      TEMPLATE.homestead.owned = ownedAll;
    }

    await caseEnv(session);
    await caseGeo(session);
    await caseDecor(session);
    await caseCap(session);
    await caseTag(session);
    await caseMig(session);
    await casePairwise(session);
    await caseArtEvidence(session);
    await caseContent();
    await casePlaceAll(session);
    await caseCodex(session);
    await caseSize(singlePath);
    await caseNet(session);
    await casePerf(session);

    if (consoleErrors.length > 0) {
      writeFileSync(join(OUT, 'console-errors.log'), consoleErrors.join('\n') + '\n');
      fail('ENV-03', '运行期控制台 0 error', `${consoleErrors.length} 条，见 console-errors.log`);
    } else {
      pass('ENV-03', '运行期控制台 0 error', '未捕获 console.error/exception');
    }
    ws.close();
  } finally {
    chrome.kill('SIGTERM');
    if (server) server.close();
  }

  const summary = { at: new Date().toISOString(), base, results, consoleErrors, netRequests, catalog: CATALOG.length, saveBytes: SAVE_BYTES };
  writeFileSync(join(OUT, 'qa-a1-report.json'), JSON.stringify(summary, null, 2));
  const counts = results.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
  const lines = [
    `QA-A1 执行汇总 ${summary.at}`,
    `目标：${base}`,
    `结果：PASS ${counts.PASS ?? 0} / FAIL ${counts.FAIL ?? 0} / UNIMPL ${counts.UNIMPL ?? 0} / SKIP ${counts.SKIP ?? 0}`,
    '',
    ...results.map((r) => `${r.status}\t${r.id}\t${r.title}\t${r.reason}`),
  ];
  writeFileSync(join(OUT, 'qa-a1-summary.txt'), lines.join('\n') + '\n');
  console.log(`\n结果：PASS ${counts.PASS ?? 0} / FAIL ${counts.FAIL ?? 0} / UNIMPL ${counts.UNIMPL ?? 0} / SKIP ${counts.SKIP ?? 0}`);
  console.log(`证据目录：${OUT}`);

  if (results.some((r) => r.status === 'FAIL')) process.exit(1);
  if (results.some((r) => r.status === 'UNIMPL') && !ARGS.allowPending) process.exit(1);
}

main().catch((error) => {
  console.error('执行失败：', error);
  process.exit(2);
});
