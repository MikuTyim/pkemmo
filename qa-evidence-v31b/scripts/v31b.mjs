import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';

const OUT = '/workspace/pkemmo-k4lafm1f/qa-evidence-v31b';
const SHOTS = `${OUT}/shots`;
mkdirSync(SHOTS, { recursive: true });
const URL = 'http://127.0.0.1:5200/';
const results = [];
const rec = (id, group, expected, actual, pass, evidence = '') => {
  results.push({ id, group, expected, actual, status: pass === true ? 'PASS' : pass === 'SKIP' ? 'SKIP' : 'FAIL', evidence });
  console.log(`${pass === true ? 'PASS' : pass === 'SKIP' ? 'SKIP' : 'FAIL'} ${id} :: ${actual}`);
};

// 静态偏移：页面载入时取一次，避免 beforeunload 用新偏移写 lastSeenAt 而抹掉离线区间
const CLOCK = `
(() => {
  const off = Number(localStorage.getItem('q1.clockOffset') || 0);
  if (!off) return;
  const Real = Date;
  const Fake = class extends Real {
    constructor(...a) { if (a.length === 0) super(Real.now() + off); else super(...a); }
    static now() { return Real.now() + off; }
  };
  window.Date = Fake;
})();`;

const seedText = readFileSync('/tmp/q1/func-save.json', 'utf8');
const seed = JSON.parse(seedText);
const baseOffset = (seed.lastSeenAt ?? Date.now()) - Date.now();

const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function open(w = 390, h = 844, dpr = 2, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await ctx.addInitScript(CLOCK);
  await ctx.addInitScript((p) => {
    if (localStorage.getItem('q1.seeded') === '1') return;
    localStorage.setItem('qishou.save.v3', p.save);
    localStorage.setItem('q1.clockOffset', String(p.off));
    localStorage.setItem('q1.seeded', '1');
  }, { save: seedText, off: baseOffset + (opts.extraOffset ?? 0) });
  const page = await ctx.newPage();
  const net = [];
  const errs = [];
  page.on('request', (r) => { if (!r.url().startsWith(URL)) net.push(r.url()); });
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });
  await page.goto(URL);
  await page.waitForTimeout(1500);
  await settle(page);
  await page.waitForTimeout(600);
  return { ctx, page, net, errs };
}

async function settle(page) {
  for (let i = 0; i < 6; i += 1) {
    const clicked = await page.evaluate(() => {
      const layers = [...document.querySelectorAll('.modal-layer')];
      if (!layers.length) return false;
      const top = layers[layers.length - 1];
      const close = top.querySelector('.panel-close');
      if (close) { close.click(); return true; }
      const btns = [...top.querySelectorAll('button')].filter((b) => b.offsetParent !== null && !b.disabled);
      const t = btns.find((b) => /收下|继续|知道了|好的|完成|开始/.test(b.textContent)) ?? btns[btns.length - 1];
      if (!t) return false;
      t.click();
      return true;
    });
    if (!clicked) break;
    await page.waitForTimeout(320);
  }
}
const saveOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('qishou.save.v3')));
const bump = async (page, ms) => {
  await page.evaluate((d) => {
    const cur = Number(localStorage.getItem('q1.clockOffset') || 0);
    localStorage.setItem('q1.clockOffset', String(cur + d));
  }, ms);
  await page.reload();
  await page.waitForTimeout(1350);
  await settle(page);
};

/** 矩形相交面积（>4px² 视为重叠） */
const overlapArea = (a, b) => {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
};
const inside = (inner, outer, tol = 1) =>
  inner[0] >= outer[0] - tol && inner[1] >= outer[1] - tol &&
  inner[0] + inner[2] <= outer[0] + outer[2] + tol && inner[1] + inner[3] <= outer[1] + outer[3] + tol;

// ================= 1. D01 兽客卡 =================
for (const [w, h, tag] of [[360, 800, '360'], [390, 844, '390'], [430, 932, '430']]) {
  const { ctx, page } = await open(w, h, 2);
  const m = await page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10); };
    const card = document.querySelector('.yard-beast');
    const photo = document.querySelector('.yard-photo') ?? [...document.querySelectorAll('button')].find((b) => b.textContent.includes('拍照'));
    const actions = document.querySelector('.yard-actions');
    const q = (sel) => (card?.querySelector(sel) ? r(card.querySelector(sel)) : null);
    const clip = (el) => el ? { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight } : null;
    return {
      card: card ? r(card) : null,
      feature: q('.yard-beast-feature'),
      reason: q('.yard-beast-reason'),
      tip: q('.yard-beast-tip'),
      nameCard: q('.yard-beast-card'),
      photo: photo ? r(photo) : null,
      actions: actions ? r(actions) : null,
      clip: {
        feature: clip(card?.querySelector('.yard-beast-feature')),
        reason: clip(card?.querySelector('.yard-beast-reason')),
        tip: clip(card?.querySelector('.yard-beast-tip')),
      },
      text: (card?.innerText ?? '').replace(/\n/g, '|'),
    };
  });
  await page.screenshot({ path: `${SHOTS}/${tag}-yard.png` });
  const present = !!(m.card && m.photo && m.actions && m.feature && m.reason && m.tip);
  const boxes = [m.feature, m.reason, m.tip, m.nameCard].filter(Boolean);
  const insideCard = present && boxes.length >= 3 && boxes.every((b) => inside(b, m.card, 1.5));
  const pairs = present ? [
    ['feature×photo', overlapArea(m.feature, m.photo)],
    ['reason×photo', overlapArea(m.reason, m.photo)],
    ['tip×photo', overlapArea(m.tip, m.photo)],
    ['card×actions', overlapArea(m.card, m.actions)],
    ['tip×actions', overlapArea(m.tip, m.actions)],
  ] : [];
  const maxOv = pairs.length ? Math.max(...pairs.map((p) => p[1])) : 999;
  const noClip = m.clip.feature?.sw <= m.clip.feature?.cw + 1 && m.clip.reason?.sw <= m.clip.reason?.cw + 1 && m.clip.tip?.sh <= m.clip.tip?.ch + 1;
  rec(`D01-${tag}`, 'D01', `${tag} 宽：文案/拍照键/提示/行动区均不重叠且文案不裁切`,
    `card=${JSON.stringify(m.card)} photo=${JSON.stringify(m.photo)} actions=${JSON.stringify(m.actions)} inside=${insideCard} 重叠=${JSON.stringify(pairs.map(([k, v]) => `${k}:${Math.round(v)}`))} 裁切=${JSON.stringify(m.clip)}`,
    present && insideCard && maxOv <= 4 && noClip, `shots/${tag}-yard.png`);
  await ctx.close();
}

// ================= 2. D02 设置 360×800 =================
{
  const { ctx, page } = await open(360, 800, 2);
  await page.evaluate(() => document.querySelector('.top-settings')?.click());
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10); };
    const panel = document.querySelector('.settings-panel');
    const card = panel?.closest('.modal-card');
    const clear = [...(panel?.querySelectorAll('button') ?? [])].find((b) => b.textContent.includes('清空存档'));
    return {
      panel: panel ? r(panel) : null,
      card: card ? r(card) : null,
      clear: clear ? r(clear) : null,
      scroll: card ? { sh: card.scrollHeight, ch: card.clientHeight } : null,
      view: [innerWidth, innerHeight],
    };
  });
  await page.screenshot({ path: `${SHOTS}/360-settings.png` });
  const equalH = m.panel && m.card && Math.abs(m.panel[3] - m.card[3]) <= 1;
  const clearVisible = m.clear && m.clear[1] >= 0 && m.clear[1] + m.clear[3] <= m.view[1] + 0.5 && m.clear[1] + m.clear[3] <= m.card[1] + m.card[3] + 0.5;
  rec('D02-360', 'D02', '360×800：面板与卡片等高，「清空存档」完整可见',
    `panel=${JSON.stringify(m.panel)} card=${JSON.stringify(m.card)} clear=${JSON.stringify(m.clear)} scroll=${JSON.stringify(m.scroll)} 等高=${equalH}`,
    equalH && clearVisible, 'shots/360-settings.png');
  await ctx.close();
}

// ================= 3. FU-17 三处名称一致 =================
{
  const { ctx, page } = await open(390, 844, 2);
  // 攒料（离线结算，真实链路）
  for (let i = 0; i < 12; i += 1) {
    const s = await saveOf(page);
    if ((s.inventory.wood ?? 0) >= 4 && (s.inventory.ore ?? 0) >= 1) break;
    await bump(page, 5 * 3600 * 1000);
  }
  const inv = (await saveOf(page)).inventory;
  await page.evaluate(() => document.querySelector('.dock-yard')?.click());
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('.yard-decor')?.click());
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('.decor-craft-entry')?.click());
  await page.waitForTimeout(400);
  await page.evaluate(() => [...document.querySelectorAll('.decor-craft__tabs button')].find((b) => b.textContent.includes('可手作'))?.click());
  await page.waitForTimeout(350);
  const craftRow = await page.evaluate(() => {
    const row = document.querySelector('.decor-craft__row[data-furniture="FU-17"]');
    return row ? { name: row.querySelector('.decor-craft__name')?.textContent, note: row.querySelector('.decor-craft__note')?.textContent, disabled: row.querySelector('button')?.disabled } : null;
  });
  await page.screenshot({ path: `${SHOTS}/fu17-craft.png` });
  const craftOk = craftRow?.name === '旧木门匣';
  // 手作（若料够）
  let crafted = false;
  if (craftRow && !craftRow.disabled) {
    await page.evaluate(() => document.querySelector('.decor-craft__row[data-furniture="FU-17"] button')?.click());
    await page.waitForTimeout(700);
    crafted = (await saveOf(page)).homestead.owned.includes('FU-17');
  }
  // 已拥有列表
  await page.evaluate(() => [...document.querySelectorAll('.decor-craft__tabs button')].find((b) => b.textContent.includes('已拥有'))?.click());
  await page.waitForTimeout(350);
  const ownedRow = await page.evaluate(() => {
    const row = document.querySelector('.decor-craft__row[data-furniture="FU-17"]');
    return row?.querySelector('.decor-craft__name')?.textContent ?? null;
  });
  await page.evaluate(() => document.querySelector('.decor-craft-entry')?.click());
  await page.waitForTimeout(400);
  const candidate = await page.evaluate(() => {
    const list = document.querySelector('.decor-list');
    const items = [...(list?.querySelectorAll('.decor-item, .decor-entry, button') ?? [])].map((e) => e.textContent.trim()).filter((t) => t && t.includes('门匣'));
    return { text: (list?.innerText ?? '').replace(/\n/g, '|').slice(0, 80), hit: items[0] ?? null };
  });
  await page.screenshot({ path: `${SHOTS}/fu17-owned.png` });
  // 图鉴-家具
  await page.evaluate(() => document.querySelector('.decor-craft-entry')?.click());
  await page.evaluate(() => document.querySelector('.dock-codex')?.click());
  await page.waitForTimeout(700);
  const codexNames = await page.evaluate(() => {
    const chip = [...document.querySelectorAll('.codex-chip')].find((c) => c.textContent.includes('家具'));
    chip?.click();
    return new Promise((res) => setTimeout(() => {
      const texts = [...document.querySelectorAll('.page-codex.is-active .codex-card')].map((c) => c.innerText.replace(/\n/g, '|'));
      res({ chip: chip?.textContent?.trim(), hits: texts.filter((t) => t.includes('旧木门')), count: texts.length });
    }, 500));
  });
  await page.screenshot({ path: `${SHOTS}/fu17-codex.png` });
  // 全站旧名扫描
  const stale = await page.evaluate(() => {
    const body = document.body.innerText;
    const hits = [...body.matchAll(/旧木门[^\s|·]{0,3}/g)].map((m) => m[0]);
    return [...new Set(hits)];
  });
  rec('FU17-01', 'naming', '手作抽屉 FU-17 名称 = 旧木门匣', `name=${JSON.stringify(craftRow)} inv=${JSON.stringify({ wood: inv.wood, ore: inv.ore })}`, craftOk, 'shots/fu17-craft.png');
  rec('FU17-02', 'naming', '已拥有/布置候选 FU-17 名称 = 旧木门匣（手作后可见）',
    `crafted=${crafted} ownedRow=${JSON.stringify(ownedRow)} candidate="${candidate.text}"`,
    crafted && ownedRow === '旧木门匣' && (candidate.hit === '旧木门匣' || candidate.text.includes('旧木门匣')), 'shots/fu17-owned.png');
  const codexOk = codexNames.hits.length === 0
    ? codexNames.chip.includes('后续开放')
    : codexNames.hits.every((t) => t.includes('旧木门匣'));
  rec('FU17-03', 'naming', '图鉴-家具：若列名则为旧木门匣；本版标「后续开放」不列名则无同物异名',
    `chip="${codexNames.chip}" hits=${JSON.stringify(codexNames.hits)} cards=${codexNames.count}`,
    codexOk, 'shots/fu17-codex.png');
  rec('FU17-04', 'naming', '全局无 FU-17 旧名残留（旧木门匣以外不出现同物异名）', `命中的旧木门* 串=${JSON.stringify(stale)}`, stale.every((s) => s.startsWith('旧木门匣') || s.startsWith('旧木门牌')), '');
  await ctx.close();
}

// ================= 4. 语气体泡 + 手作抽屉顶边 =================
{
  const { ctx, page } = await open(390, 844, 2);
  const isVisible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05;
  };
  const yard = await page.evaluate(() => ({
    bubble: (() => { const el = document.querySelector('.morning-scene'); if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.display !== 'none' && Number(cs.opacity) > 0.05; })(),
    bubbleText: document.querySelector('.morning-scene')?.textContent ?? '',
    modal: document.querySelectorAll('.modal-layer').length,
    page: document.querySelector('.page.is-active')?.dataset.page,
  }));
  await page.screenshot({ path: `${SHOTS}/bubble-yard.png` });
  rec('BUBBLE-01', 'bubble', '小院且无浮层时出现语气体泡',
    `page=${yard.page} bubble=${yard.bubble} modal=${yard.modal} text="${yard.bubbleText.slice(0, 16)}"`,
    yard.page === 'yard' && yard.bubble && yard.modal === 0, 'shots/bubble-yard.png');

  await page.evaluate(() => document.querySelector('.dock-daily')?.click());
  await page.waitForTimeout(700);
  const daily = await page.evaluate(() => {
    const el = document.querySelector('.morning-scene');
    const r = el?.getBoundingClientRect();
    const cs = el ? getComputedStyle(el) : null;
    const vis = !!el && r.width > 1 && r.height > 1 && cs.display !== 'none' && Number(cs.opacity) > 0.05;
    return { bubble: vis, page: document.querySelector('.page.is-active')?.dataset.page, display: cs?.display ?? null };
  });
  rec('BUBBLE-02', 'bubble', '离开小院后语气体泡不出现', `page=${daily.page} bubble=${daily.bubble}`, daily.page === 'daily' && !daily.bubble, '');

  await page.evaluate(() => document.querySelector('.dock-yard')?.click());
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('.top-settings')?.click());
  await page.waitForTimeout(600);
  const withModal = await page.evaluate(() => {
    const bubble = document.querySelector('.morning-scene');
    const modal = document.querySelectorAll('.modal-layer').length;
    const br = bubble?.getBoundingClientRect();
    const card = document.querySelector('.modal-card')?.getBoundingClientRect();
    const cs = bubble ? getComputedStyle(bubble) : null;
    const vis = !!bubble && br.width > 1 && br.height > 1 && cs.display !== 'none' && Number(cs.opacity) > 0.05;
    return { bubble: vis, modal, display: cs?.display ?? null, bubbleRect: br ? [br.left, br.top, br.width, br.height].map(Math.round) : null, cardRect: card ? [card.left, card.top, card.width, card.height].map(Math.round) : null };
  });
  await page.screenshot({ path: `${SHOTS}/bubble-modal.png` });
  rec('BUBBLE-03', 'bubble', '有浮层时语气体泡不出现（不与浮层重叠）',
    `modal=${withModal.modal} bubbleVisible=${withModal.bubble} display=${withModal.display} bubbleRect=${JSON.stringify(withModal.bubbleRect)}`,
    withModal.modal >= 1 && !withModal.bubble, 'shots/bubble-modal.png');
  await settle(page);

  // 手作抽屉顶边
  await page.evaluate(() => document.querySelector('.dock-yard')?.click());
  await page.waitForTimeout(350);
  await page.evaluate(() => document.querySelector('.yard-decor')?.click());
  await page.waitForTimeout(550);
  await page.evaluate(() => document.querySelector('.decor-craft-entry')?.click());
  await page.waitForTimeout(600);
  const sheet = await page.evaluate(() => {
    const s = document.querySelector('.decor-craft');
    const layer = document.querySelector('.decor-craft-layer');
    const head = s?.querySelector('.decor-craft__head');
    const r = s?.getBoundingClientRect();
    const hr = head?.getBoundingClientRect();
    return {
      sheet: r ? [r.left, r.top, r.width, r.height].map(Math.round) : null,
      head: hr ? [hr.top, hr.height].map(Math.round) : null,
      layerHidden: layer?.hidden ?? null,
      firstChild: s?.firstElementChild?.className ?? null,
      scrollTop: s?.scrollTop ?? null,
    };
  });
  await page.screenshot({ path: `${SHOTS}/craft-sheet-top.png` });
  const sheetOk = sheet.sheet && sheet.sheet[1] >= 0 && sheet.head && sheet.head[0] >= sheet.sheet[1] - 0.5 && Math.abs(sheet.head[0] - sheet.sheet[1]) < 40;
  rec('SHEET-TOP', 'sheet', '手作抽屉顶边不裁切（标题行完整在抽屉内、无负偏移）',
    `sheet=${JSON.stringify(sheet.sheet)} head=${JSON.stringify(sheet.head)} first=${sheet.firstChild} scrollTop=${sheet.scrollTop}`,
    !!sheetOk, 'shots/craft-sheet-top.png');
  await ctx.close();
}

// ================= 5. D03 CL-05 可购买 + 锁态文案 =================
{
  const { ctx, page } = await open(390, 844, 2);
  await page.evaluate(() => document.querySelector('.dock-dress')?.click());
  await page.waitForTimeout(600);
  const dressBefore = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.palette-row')].find((r) => r.textContent.includes('辅色'));
    return { text: row?.innerText.replace(/\n/g, '|') ?? '', hasFurnitureHint: /家具/.test(row?.innerText ?? '') };
  });
  await page.evaluate(() => document.querySelector('.coin-chip')?.click());
  await page.waitForTimeout(700);
  const dye = await page.evaluate(() => {
    const card = document.querySelector('[data-sku="dye-4"]');
    return {
      exists: !!card,
      text: card?.innerText.replace(/\n/g, '|') ?? '',
      name: card?.querySelector('.shop-name')?.textContent ?? '',
      price: card?.querySelector('.shop-price')?.textContent ?? '',
      buy: card?.querySelector('.shop-buy')?.textContent ?? '',
    };
  });
  await page.screenshot({ path: `${SHOTS}/cl05-shop.png` });
  const before = await saveOf(page);
  await page.evaluate(() => document.querySelector('[data-sku="dye-4"] .shop-buy')?.click());
  await page.waitForTimeout(800);
  const after = await saveOf(page);
  const owned = after.wardrobe.owned.includes('CL-05');
  const coinsDelta = before.wallet.coins - after.wallet.coins;
  await page.evaluate(() => document.querySelector('.dock-dress')?.click());
  await page.waitForTimeout(700);
  const dressAfter = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.palette-row')].find((r) => r.textContent.includes('辅色'));
    return { text: row?.innerText.replace(/\n/g, '|') ?? '', locked: /未解锁/.test(row?.innerText ?? '') };
  });
  await page.screenshot({ path: `${SHOTS}/cl05-dress.png` });
  rec('D03-01', 'D03', '商城可见 CL-05 辅色卡（含价格与购买键）',
    `exists=${dye.exists} name=${dye.name} price=${dye.price} buy=${dye.buy} card="${dye.text.slice(0, 40)}"`,
    dye.exists && !!dye.price && !!dye.buy, 'shots/cl05-shop.png');
  rec('D03-02', 'D03', 'CL-05 可购买：扣 60 绒币并写入 wardrobe.owned',
    `coinsΔ=${coinsDelta} owned=${owned} ownedList=${JSON.stringify(after.wardrobe.owned)}`,
    owned && coinsDelta === 60, '');
  rec('D03-03', 'D03', '锁态标签不误导（不出现「家具 10 件」式错误解锁口径）',
    `购买前="${dressBefore.text}" 含家具=${dressBefore.hasFurnitureHint} 购买后="${dressAfter.text}" 仍锁=${dressAfter.locked}`,
    !dressBefore.hasFurnitureHint && !/家具/.test(dressAfter.text), 'shots/cl05-dress.png');
  await ctx.close();
}

// ================= 6. 受影响路由/浮层复跑 + 零网络 =================
{
  const { ctx, page, net, errs } = await open(390, 844, 2);
  const routes = ['yard', 'daily', 'codex', 'dress', 'journal', 'shop', 'decor', 'album'];
  for (const r of routes) {
    await page.evaluate((route) => {
      const click = (sel) => document.querySelector(sel)?.click();
      if (route === 'shop') return click('.coin-chip');
      if (['yard', 'daily', 'codex', 'dress', 'journal'].includes(route)) return click(`.dock-${route}`);
      if (route === 'decor') { click('.dock-yard'); setTimeout(() => click('.yard-decor'), 80); return; }
      if (route === 'album') { click('.dock-journal'); setTimeout(() => click('.journal-album'), 80); return; }
    }, r);
    await page.waitForTimeout(500);
    await settle(page);
    const ok = await page.evaluate((route) => {
      const active = document.querySelector('.page.is-active');
      return active?.dataset.page === route && document.documentElement.scrollWidth <= innerWidth + 1;
    }, r);
    await page.screenshot({ path: `${SHOTS}/route-${r}.png` });
    rec(`R-${r}`, 'routes', `${r} 路由渲染正常、无横向溢出`, `active=${ok} scrollW=${await page.evaluate(() => document.documentElement.scrollWidth)}/${390}`, ok, `shots/route-${r}.png`);
  }
  for (const ov of ['settings', 'export', 'import', 'status']) {
    await page.evaluate(() => document.querySelector('.dock-yard')?.click());
    await page.waitForTimeout(320);
    await page.evaluate((kind) => {
      if (kind === 'status') return document.querySelector('[data-need]')?.click();
      document.querySelector('.top-settings')?.click();
      if (kind !== 'settings') {
        setTimeout(() => [...document.querySelectorAll('.modal-layer button')].find((b) => b.textContent.includes(kind === 'export' ? '导出存档' : '导入存档'))?.click(), 150);
      }
    }, ov);
    await page.waitForTimeout(750);
    const info = await page.evaluate(() => {
      const layers = [...document.querySelectorAll('.modal-layer')];
      const top = layers[layers.length - 1];
      const panel = top?.querySelector('.panel');
      const card = panel?.closest('.modal-card')?.getBoundingClientRect();
      return { has: !!top, cls: panel?.className ?? '', fits: card ? card.top >= -1 && card.bottom <= innerHeight + 1 && card.left >= -1 && card.right <= innerWidth + 1 : false, title: panel?.querySelector('.panel-title')?.textContent ?? '' };
    });
    await page.screenshot({ path: `${SHOTS}/ov-${ov}.png` });
    rec(`O-${ov}`, 'overlays', `${ov} 浮层打开且不越界`, `cls=${info.cls} title=${info.title} fits=${info.fits}`, info.has && info.fits, `shots/ov-${ov}.png`);
    await settle(page);
  }
  const inline = await page.evaluate(() => {
    const art = window.__ART_INLINE__ ?? {};
    const keys = Object.keys(art);
    const bytes = keys.reduce((a, k) => a + (art[k]?.length ?? 0), 0);
    const scripts = document.querySelectorAll('script').length;
    const links = [...document.querySelectorAll('link')].map((l) => l.getAttribute('href') ?? '');
    return { count: keys.length, bytes, scripts, links, external: links.filter((h) => h.startsWith('http')) };
  });
  rec('E-NET', 'evidence', '复跑期间 0 外部网络请求、0 页面异常', `net=${net.length} ${net.slice(0, 2).join(',')} errs=${errs.length} ${errs.slice(0, 2).join('|')}`, net.length === 0 && errs.length === 0, '');
  rec('E-INLINE', 'evidence', '无新增内联资源：内联条目数与外链数不变',
    `inlineImages=${inline.count} inlineBytes=${inline.bytes} scripts=${inline.scripts} externalLinks=${inline.external.length}`,
    inline.count === 385 && inline.external.length === 0 && inline.scripts === 2, '');
  await ctx.close();
}

writeFileSync(`${OUT}/v31b-cases.json`, JSON.stringify(results, null, 1));
const p = results.filter((r) => r.status === 'PASS').length;
const f = results.filter((r) => r.status === 'FAIL').length;
const s = results.filter((r) => r.status === 'SKIP').length;
console.log(`\nTOTAL ${results.length} PASS ${p} FAIL ${f} SKIP ${s}`);
await browser.close();
