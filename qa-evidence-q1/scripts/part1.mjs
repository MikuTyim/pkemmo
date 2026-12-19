import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createProfile, readSave } from './lib.mjs';

const OUT = '/workspace/pkemmo-k4lafm1f/qa-evidence-q1';
const SHOTS = `${OUT}/shots`;
mkdirSync(SHOTS, { recursive: true });

const BASE = '/tmp/q1/base-save.json';
const CONFIGS = [
  { id: 'w360-d1', w: 360, h: 800, dpr: 1 },
  { id: 'w360-d2', w: 360, h: 800, dpr: 2 },
  { id: 'w390-d1', w: 390, h: 844, dpr: 1 },
  { id: 'w390-d2', w: 390, h: 844, dpr: 2 },
  { id: 'w430-d1', w: 430, h: 932, dpr: 1 },
  { id: 'w430-d2', w: 430, h: 932, dpr: 2 },
];

const ROUTES = ['yard', 'daily', 'codex', 'dress', 'journal', 'shop', 'decor', 'album'];
const OVERLAYS = ['settings', 'export', 'import', 'status'];

const results = [];
const rec = (id, group, expected, actual, pass, evidence = '') => {
  results.push({ id, group, expected, actual, status: pass ? 'PASS' : 'FAIL', evidence });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} :: ${actual}`);
};

const browser = await chromium.launch({
  executablePath: '/opt/google/chrome/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

// 1) 用真实创建流程产出一份应用自己的存档，供视觉矩阵复用（非手写夹具）
let baseSave = null;
if (existsSync(BASE)) {
  baseSave = readFileSync(BASE, 'utf8');
} else {
  const c0 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p0 = await c0.newPage();
  await createProfile(p0);
  baseSave = await p0.evaluate(() => localStorage.getItem('qishou.save.v3'));
  writeFileSync(BASE, baseSave);
  await c0.close();
}

async function makeCtx(cfg) {
  const ctx = await browser.newContext({ viewport: { width: cfg.w, height: cfg.h }, deviceScaleFactor: cfg.dpr });
  await ctx.addInitScript((save) => {
    if (!localStorage.getItem('qishou.save.v3')) {
      localStorage.setItem('qishou.save.v3', save);
      localStorage.setItem('qishou.seeded', '1');
    }
  }, baseSave);
  return ctx;
}

async function settle(page) {
  for (let i = 0; i < 6; i += 1) {
    const clicked = await page.evaluate(() => {
      const layers = [...document.querySelectorAll('.modal-layer')];
      if (layers.length === 0) return false;
      const top = layers[layers.length - 1];
      const close = top.querySelector('.panel-close');
      if (close) { close.click(); return true; }
      const btns = [...top.querySelectorAll('button')].filter((b) => b.offsetParent !== null && !b.disabled);
      const target = btns.find((b) => /收下|继续|知道了|好的|完成|开始/.test(b.textContent)) ?? btns[btns.length - 1];
      if (!target) return false;
      target.click();
      return true;
    });
    if (!clicked) break;
    await page.waitForTimeout(320);
  }
}

for (const cfg of CONFIGS) {
  const ctx = await makeCtx(cfg);
  const page = await ctx.newPage();
  const errors = [];
  const net = [];
  page.on('pageerror', (e) => errors.push(`PAGEERROR:${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`CONSOLE:${m.text().slice(0, 120)}`); });
  page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:5199/')) net.push(r.url()); });

  await page.goto('http://127.0.0.1:5199/');
  await page.waitForTimeout(1100);
  await settle(page);
  await page.waitForTimeout(300);

  const expectedBacking = {
    w: Math.round(cfg.w * Math.min(cfg.dpr, 2)),
    h: Math.round(cfg.h * Math.min(cfg.dpr, 2)),
  };
  const stage = await page.evaluate(() => {
    const c = document.querySelector('#stage');
    return { w: c.width, h: c.height, cssW: c.getBoundingClientRect().width, cssH: c.getBoundingClientRect().height };
  });
  rec(
    `${cfg.id}-stage`, cfg.id,
    `canvas backing ${expectedBacking.w}×${expectedBacking.h}`,
    `canvas ${stage.w}×${stage.h} / css ${Math.round(stage.cssW)}×${Math.round(stage.cssH)}`,
    stage.w === expectedBacking.w && stage.h === expectedBacking.h,
    `shots/${cfg.id}/`
  );

  for (const route of ROUTES) {
    await page.evaluate((r) => {
      const click = (sel) => document.querySelector(sel)?.click();
      if (r === 'shop') return click('.coin-chip');
      if (['yard', 'daily', 'codex', 'dress', 'journal'].includes(r)) return click(`.dock-${r}`);
      if (r === 'decor') { click('.dock-yard'); setTimeout(() => click('.yard-decor'), 60); return; }
      if (r === 'album') { click('.dock-journal'); setTimeout(() => click('.journal-album'), 60); return; }
    }, route);
    await page.waitForTimeout(520);
    await settle(page);
    const info = await page.evaluate(() => {
      const active = document.querySelector('.page.is-active');
      return {
        page: active?.dataset.page ?? null,
        textLen: (active?.innerText ?? '').trim().length,
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        bodyScrollW: document.body.scrollWidth,
        modal: !!document.querySelector('.modal-layer, .kit-layer'),
      };
    });
    await page.screenshot({ path: `${SHOTS}/${cfg.id}/${route}.png`, fullPage: false });
    const okRoute = info.page === route && info.textLen > 20 && info.scrollW <= info.innerW + 1;
    rec(
      `${cfg.id}-${route}`, cfg.id,
      `${route} 路由渲染、文本>20、无横向溢出`,
      `page=${info.page} text=${info.textLen} scrollW=${info.scrollW}/${info.innerW}`,
      okRoute,
      `shots/${cfg.id}/${route}.png`
    );
  }

  // 4 浮层：先回小院并收起手作抽屉，避免误判到装饰浮层
  const PANEL_CLASS = { settings: '.settings-panel', export: '.save-panel', import: '.save-panel', status: '.status-panel' };
  const PANEL_TITLE = { settings: '设置', export: '导出存档', import: '导入存档', status: '状态' };
  for (const ov of OVERLAYS) {
    await page.evaluate(() => {
      document.querySelector('.dock-yard')?.click();
    });
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      const sheet = document.querySelector('.decor-craft-layer:not([hidden])');
      if (sheet) [...sheet.querySelectorAll('button')].find((b) => b.textContent.trim() === '收起')?.click();
    });
    await page.waitForTimeout(250);
    await page.evaluate((kind) => {
      if (kind === 'status') { document.querySelector('[data-need]')?.click(); return; }
      document.querySelector('.top-settings')?.click();
      if (kind === 'export') setTimeout(() => {
        [...document.querySelectorAll('.modal-layer button')].find((b) => b.textContent.includes('导出存档'))?.click();
      }, 150);
      if (kind === 'import') setTimeout(() => {
        [...document.querySelectorAll('.modal-layer button')].find((b) => b.textContent.includes('导入存档'))?.click();
      }, 150);
    }, ov);
    await page.waitForTimeout(800);
    const info = await page.evaluate((cls) => {
      const layers = [...document.querySelectorAll('.modal-layer')];
      const top = layers[layers.length - 1];
      const panel = top?.querySelector(cls);
      const card = panel?.closest('.modal-card');
      const rect = card?.getBoundingClientRect();
      return {
        has: !!top,
        panelOk: !!panel,
        title: panel?.querySelector('.panel-title, .panel-head h2')?.textContent?.trim() ?? '',
        fits: rect ? rect.left >= -1 && rect.right <= window.innerWidth + 1 && rect.top >= -1 && rect.bottom <= window.innerHeight + 1 : false,
        scrollable: card ? card.scrollHeight >= card.clientHeight : false,
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        modalCount: layers.length,
        kitLayer: !!document.querySelector('.kit-layer:not([hidden])'),
      };
    }, PANEL_CLASS[ov]);
    await page.screenshot({ path: `${SHOTS}/${cfg.id}/ov-${ov}.png` });
    const ok = info.has && info.panelOk && info.fits && !info.kitLayer && info.scrollW <= info.innerW + 1 && info.title.includes(PANEL_TITLE[ov]);
    rec(
      `${cfg.id}-ov-${ov}`, cfg.id,
      `${ov} 浮层：顶层 ${PANEL_CLASS[ov]}、标题「${PANEL_TITLE[ov]}」、卡片不越界`,
      `panel=${info.panelOk} title=${info.title || '-'} fits=${info.fits} scrollable=${info.scrollable} modal=${info.modalCount} kit=${info.kitLayer}`,
      ok,
      `shots/${cfg.id}/ov-${ov}.png`
    );
    // 关闭并确认可关闭
    await page.evaluate(() => {
      const layers = [...document.querySelectorAll('.modal-layer')];
      const top = layers[layers.length - 1];
      const close = top?.querySelector('.panel-close');
      if (close) close.click();
      else top?.querySelector('.modal-backdrop')?.click();
    });
    await page.waitForTimeout(450);
    const after = await page.evaluate(() => document.querySelectorAll('.modal-layer').length);
    rec(`${cfg.id}-ov-${ov}-close`, cfg.id, `${ov} 关闭后顶层浮层消失`, `before=${info.modalCount} after=${after}`, after === info.modalCount - 1, '');
    await settle(page);
  }

  rec(`${cfg.id}-errors`, cfg.id, '0 页面异常 / 0 控制台错误', `errors=${errors.length} ${errors.slice(0, 3).join(' | ')}`, errors.length === 0, '');
  rec(`${cfg.id}-net`, cfg.id, '0 外部网络请求', `外部请求=${net.length} ${net.slice(0, 2).join(',')}`, net.length === 0, '');
  await ctx.close();
}

writeFileSync('/tmp/q1/out/part1.json', JSON.stringify(results, null, 1));
console.log(`\nTOTAL ${results.length} PASS ${results.filter((r) => r.status === 'PASS').length} FAIL ${results.filter((r) => r.status === 'FAIL').length}`);
await browser.close();
