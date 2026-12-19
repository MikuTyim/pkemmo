import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createProfile, readSave } from './lib.mjs';

const OUT = '/workspace/pkemmo-k4lafm1f/qa-evidence-q1';
const SHOTS = `${OUT}/shots/func`;
mkdirSync(SHOTS, { recursive: true });
const results = [];
const rec = (id, group, expected, actual, pass, evidence = '', note = '') => {
  results.push({ id, group, expected, actual, status: pass, evidence, note });
  console.log(`${pass === true ? 'PASS' : pass === 'SKIP' ? 'SKIP' : 'FAIL'} ${id} :: ${actual}`);
};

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
})();
`;

const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(CLOCK);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });

async function settle() {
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
const raw = () => page.evaluate(() => localStorage.getItem('qishou.save.v3'));
const advance = async (ms) => {
  await page.evaluate((d) => {
    const cur = Number(localStorage.getItem('q1.clockOffset') || 0);
    localStorage.setItem('q1.clockOffset', String(cur + d));
  }, ms);
  await page.reload();
  await page.waitForTimeout(1300);
  await settle();
};
const openCraft = async () => {
  await page.evaluate(() => document.querySelector('.dock-yard')?.click());
  await page.waitForTimeout(350);
  await page.evaluate(() => document.querySelector('.yard-decor')?.click());
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('.decor-craft-entry')?.click());
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const tab = [...document.querySelectorAll('.decor-craft__tabs button')].find((b) => b.textContent.includes('可手作'));
    tab?.click();
  });
  await page.waitForTimeout(300);
};

// ---------- 1. clean profile ----------
await createProfile(page);
let save = await readSave(page);
rec('F-OWN-00', 'owned', '干净档 owned=[] 且 codex.furniture=[]',
  `owned=${JSON.stringify(save.homestead.owned)} codex.furniture=${JSON.stringify(save.codex.furniture)} version=${save.version} coins=${save.wallet.coins}`,
  Array.isArray(save.homestead.owned) && save.homestead.owned.length === 0 && save.version === 3);
await page.screenshot({ path: `${SHOTS}/01-clean-yard.png` });

// ---------- 2. 材料积累（离线结算 + 访客包裹，真实玩法链路） ----------
let cycles = 0;
const growth = [];
let prevOwned = 0;
for (let i = 0; i < 18; i += 1) {
  await advance(5 * 3600 * 1000);
  cycles += 1;
  save = await readSave(page);
  if (save.homestead.owned.length > prevOwned) {
    const added = save.homestead.owned.slice(prevOwned);
    const lastJournal = save.journal[save.journal.length - 1];
    growth.push({ cycle: i + 1, added, journal: lastJournal?.lines?.join(' ') ?? '', door: save.homestead.doorQueue?.map((d) => d.itemId) ?? [] });
    prevOwned = save.homestead.owned.length;
  }
  const sum = ['wood', 'fiber', 'dew', 'ore'].reduce((a, k) => a + (save.inventory[k] ?? 0), 0);
  if (sum >= 26 && save.homestead.owned.length >= 1) break;
}
save = await readSave(page);
const mats = () => ['wood', 'fiber', 'dew', 'ore'].map((k) => `${k}${save.inventory[k] ?? 0}`).join(',');
rec('F-MAT-OFFLINE', 'craft', '离线结算产出材料 >0 且进入库存', `cycles=${cycles} ${mats()} ${JSON.stringify(save.inventoryQuota ?? {})}`,
  ['wood', 'fiber', 'dew', 'ore'].some((k) => (save.inventory[k] ?? 0) > 0));
rec('F-OWN-01', 'owned', '干净档经真实链路 owned 0→1（非夹具/非 debug/非直写）',
  `cycles=${cycles} owned=${JSON.stringify(save.homestead.owned)} 增长事件=${JSON.stringify(growth)}`,
  save.homestead.owned.length >= 1, 'shots/func/02-after-offline.png');
await page.screenshot({ path: `${SHOTS}/02-after-offline.png` });

// ---------- 3. 手作 0→1 ----------
const readCraftRows = () => page.evaluate(() => [...document.querySelectorAll('.decor-craft__row')].map((row) => ({
  id: row.dataset.furniture,
  name: row.querySelector('.decor-craft__name')?.textContent ?? '',
  note: row.querySelector('.decor-craft__note')?.textContent ?? '',
  missing: row.querySelector('.decor-craft__missing')?.textContent ?? '',
  disabled: row.querySelector('button')?.disabled ?? true,
})));

await openCraft();
let rows = await readCraftRows();
rec('F-CRAFT-LIST', 'craft', '可手作页列出未拥有家具，材料不足置灰',
  `rows=${rows.length} enabled=${rows.filter((r) => !r.disabled).length} sample=${rows[0]?.name}/${rows[0]?.note}/${rows[0]?.missing}`,
  rows.length > 0);
await page.screenshot({ path: `${SHOTS}/03-craft-tab.png` });

const canCraft = rows.filter((r) => !r.disabled);
if (canCraft.length === 0) {
  rec('F-OWN-02', 'craft', '手作一件 → owned +1（0/1→2）', '无可手作项（材料不足）', 'SKIP');
} else {
  const target = canCraft[0];
  const before = await readSave(page);
  await page.evaluate((id) => {
    document.querySelector(`.decor-craft__row[data-furniture="${id}"] button`)?.click();
  }, target.id);
  await page.waitForTimeout(700);
  const after = await readSave(page);
  const costPairs = [...target.note.matchAll(/(木|纤维|露|矿)×(\d+)/g)].map((m) => [({ 木: 'wood', 纤维: 'fiber', 露: 'dew', 矿: 'ore' })[m[1]], Number(m[2])]);
  const deducted = costPairs.every(([k, v]) => (before.inventory[k] ?? 0) - (after.inventory[k] ?? 0) === v);
  rec('F-OWN-02', 'craft', '手作一件 → owned 恰 +1 且严格按配方扣料',
    `id=${target.id} costs=${JSON.stringify(costPairs)} owned ${before.homestead.owned.length}→${after.homestead.owned.length}=${JSON.stringify(after.homestead.owned)} 扣料一致=${deducted}`,
    after.homestead.owned.length === before.homestead.owned.length + 1 && after.homestead.owned.includes(target.id) && deducted);
  await page.screenshot({ path: `${SHOTS}/04-crafted-1.png` });

  // ---------- 4. 手作再 +1 ----------
  await openCraft();
  rows = await readCraftRows();
  const next = rows.filter((r) => !r.disabled && r.id !== target.id)[0];
  if (!next) {
    rec('F-OWN-03', 'craft', '手作第二件 → owned 再 +1', '材料不足以做第二件', 'SKIP');
  } else {
    const b2 = await readSave(page);
    await page.evaluate((id) => {
      document.querySelector(`.decor-craft__row[data-furniture="${id}"] button`)?.click();
    }, next.id);
    await page.waitForTimeout(700);
    const a2 = await readSave(page);
    const pairs2 = [...next.note.matchAll(/(木|纤维|露|矿)×(\d+)/g)].map((m) => [({ 木: 'wood', 纤维: 'fiber', 露: 'dew', 矿: 'ore' })[m[1]], Number(m[2])]);
    const ok2 = pairs2.every(([k, v]) => (b2.inventory[k] ?? 0) - (a2.inventory[k] ?? 0) === v);
    rec('F-OWN-03', 'craft', '手作第二件 → owned 再 +1 且扣料准确',
      `id=${next.id} owned ${b2.homestead.owned.length}→${a2.homestead.owned.length}=${JSON.stringify(a2.homestead.owned)} 扣料一致=${ok2}`,
      a2.homestead.owned.length === b2.homestead.owned.length + 1 && ok2);
    await page.screenshot({ path: `${SHOTS}/05-crafted-2.png` });
  }
}

// ---------- 5. 幂等：已拥有不再出现在可手作 / owned 不重复 ----------
save = await readSave(page);
await openCraft();
rows = await readCraftRows();
const ownedSet = new Set(save.homestead.owned);
const dupInList = rows.filter((r) => ownedSet.has(r.id));
rec('F-CRAFT-IDEM-01', 'craft', '已拥有件不出现在可手作列表，owned 无重复',
  `owned=${save.homestead.owned.length} 唯一=${ownedSet.size} 列表含已拥有=${dupInList.length}`,
  ownedSet.size === save.homestead.owned.length && dupInList.length === 0);

// ---------- 6. 双击防重：同一件连点只扣一次 ----------
const third = rows.filter((r) => !r.disabled)[0];
if (!third) {
  rec('F-CRAFT-IDEM-02', 'craft', '同帧双击只扣一次料、只加一件', '无第三件可手作（材料不足）', 'SKIP');
} else {
  const b3 = await readSave(page);
  await page.evaluate((id) => {
    const btn = document.querySelector(`.decor-craft__row[data-furniture="${id}"] button`);
    btn?.click();
    btn?.click();
  }, third.id);
  await page.waitForTimeout(800);
  const a3 = await readSave(page);
  const gain = a3.homestead.owned.length - b3.homestead.owned.length;
  const pairs3 = [...third.note.matchAll(/(木|纤维|露|矿)×(\d+)/g)].map((m) => [({ 木: 'wood', 纤维: 'fiber', 露: 'dew', 矿: 'ore' })[m[1]], Number(m[2])]);
  const multi = pairs3.some(([k, v]) => (b3.inventory[k] ?? 0) - (a3.inventory[k] ?? 0) > v);
  rec('F-CRAFT-IDEM-02', 'craft', '同帧双击只扣一次料、owned 只 +1',
    `id=${third.id} ownedΔ=${gain} 多次扣料=${multi}`, gain === 1 && !multi);
}

// ---------- 7. 料不足不写档 ----------
await openCraft();
rows = await readCraftRows();
const poor = rows.find((r) => r.disabled);
if (!poor) {
  rec('F-CRAFT-NOFUND', 'craft', '料不足按钮置灰且不写档', '没有料不足的条目可验（材料过多）', 'SKIP');
} else {
  const beforeRaw = await raw();
  await page.evaluate((id) => {
    const btn = document.querySelector(`.decor-craft__row[data-furniture="${id}"] button`);
    btn?.click();
  }, poor.id);
  await page.waitForTimeout(500);
  const afterRaw = await raw();
  rec('F-CRAFT-NOFUND', 'craft', '料不足按钮置灰、点击不写档',
    `id=${poor.id} disabled=${poor.disabled} 存档字节一致=${beforeRaw === afterRaw}`,
    poor.disabled === true && beforeRaw === afterRaw);
}

// ---------- 8. 图鉴家具是否随拥有增长（关键闭环） ----------
save = await readSave(page);
const ownedNow = save.homestead.owned.length;
const codexFurn = save.codex.furniture.length;
await page.evaluate(() => document.querySelector('.dock-codex')?.click());
await page.waitForTimeout(700);
const codexUi = await page.evaluate(() => {
  const chip = [...document.querySelectorAll('.codex-chip')].find((c) => c.textContent.includes('家具'));
  return { chip: chip?.textContent?.trim() ?? '', text: document.querySelector('.page-codex.is-active')?.innerText.slice(0, 200) ?? '' };
});
await page.screenshot({ path: `${SHOTS}/06-codex-furniture.png` });
rec('F-CODEX-FURN', 'codex', '家具图鉴按 P-08 口径「后续开放」，不随 owned 增长；owned 只进布置',
  `owned=${ownedNow} codex.furniture=${codexFurn} chip="${codexUi.chip}"`,
  codexFurn === 0 && codexUi.chip.includes('后续开放'),
  'shots/func/06-codex-furniture.png',
  '家具页签标注「后续开放」，codex.furniture 恒为 0 属设计口径；但 store.isSecondaryUnlocked(4) 仍以 codex.furniture≥10 为条件，该项在当前版本不可达（观察项）');

rec('F-RUNTIME-ERR', 'runtime', '功能流程 0 页面异常 / 0 控制台错误', `errors=${errors.length} ${errors.slice(0, 2).join('|')}`, errors.length === 0);

writeFileSync('/tmp/q1/func-save.json', await raw());
writeFileSync('/tmp/q1/out/part2a.json', JSON.stringify({ results, materials: mats(), cycles }, null, 1));
console.log(`\nSUBTOTAL ${results.length} PASS ${results.filter((r) => r.status === true).length} FAIL ${results.filter((r) => r.status === false).length} SKIP ${results.filter((r) => r.status === 'SKIP').length}`);
await browser.close();
