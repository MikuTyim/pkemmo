import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';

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
  const get = () => Number(localStorage.getItem('q1.clockOffset') || 0);
  const Real = Date;
  const Fake = class extends Real {
    constructor(...a) { if (a.length === 0) super(Real.now() + get()); else super(...a); }
    static now() { return Real.now() + get(); }
  };
  window.Date = Fake;
  window.__audio = { audio: 0, ctx: 0 };
  const A = window.Audio;
  window.Audio = class extends A { constructor(...a) { window.__audio.audio += 1; super(...a); } };
  const C = window.AudioContext || window.webkitAudioContext;
  if (C) {
    window.AudioContext = class extends C { constructor(...a) { window.__audio.ctx += 1; super(...a); } };
  }
})();
`;

const seedRaw = JSON.parse(readFileSync('/tmp/q1/func-save.json', 'utf8'));
const baseOffset = (seedRaw.lastSeenAt ?? Date.now()) - Date.now();
const clone = (o) => JSON.parse(JSON.stringify(o));
const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function withSave(fixture, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(CLOCK);
  await ctx.addInitScript((p) => {
    if (localStorage.getItem('q1.seeded') === '1') return;
    for (const [k, v] of Object.entries(p.data)) localStorage.setItem(k, v);
    localStorage.setItem('q1.seeded', '1');
  }, { data: fixture });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://127.0.0.1:5199/');
  await page.waitForTimeout(1500);
  return { ctx, page, errs };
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
    await page.waitForTimeout(300);
  }
}
/** 读应用自身序列化的存档（设置 → 导出存档），避免读到未落盘的原始夹具 */
async function migrated(page) {
  await settle(page);
  await page.evaluate(() => document.querySelector('.top-settings')?.click());
  await page.waitForTimeout(450);
  await page.evaluate(() => {
    [...document.querySelectorAll('.modal-layer button')].find((b) => b.textContent.includes('导出存档'))?.click();
  });
  await page.waitForTimeout(550);
  const text = await page.evaluate(() => {
    const areas = [...document.querySelectorAll('.modal-layer textarea')];
    return areas.length ? areas[areas.length - 1].value : '';
  });
  await page.evaluate(() => {
    [...document.querySelectorAll('.modal-layer')].forEach((l) => l.querySelector('.panel-close')?.click());
  });
  await page.waitForTimeout(350);
  try { return JSON.parse(text); } catch { return null; }
}

// ---------- MIG-1 V1 旧档 → V3 ----------
{
  const raw = clone(seedRaw);
  raw.version = 1;
  delete raw.homestead.ver;
  raw.homestead = { owned: ['FU-01', 'FU-02'], placed: [{ id: 'A', furnitureId: 'FU-01', x: 0.2, y: 0.4 }, { id: 'B', furnitureId: 'FU-10', x: 0.9, y: 0.6 }] };
  const { ctx, page, errs } = await withSave({ 'qishou.save.v1': JSON.stringify(raw) });
  const m = await migrated(page);
  rec('MIG-1', 'migration', 'V1 旧档 → V3：不崩、owned 不丢、x/y 折算 cx/cy、ver=2',
    `version=${m?.version} owned=${JSON.stringify(m?.homestead?.owned)} placed=${JSON.stringify(m?.homestead?.placed?.map((p) => [p.id, p.cx, p.cy, p.rot, p.x, p.y]))} ver=${m?.homestead?.ver} err=${errs.length}`,
    !!m && m.version === 3 && m.homestead.owned.includes('FU-01') && m.homestead.ver === 2 && m.homestead.placed.some((p) => p.cx === 1 && p.cy === 2 && p.rot === 0));
  await page.screenshot({ path: `${SHOTS}/mig-1.png` });
  await ctx.close();
}

// ---------- MIG-2 ver=1 半新档 ----------
{
  const raw = clone(seedRaw);
  raw.homestead = { ver: 1, owned: ['FU-06'], placed: [{ id: 'A', furnitureId: 'FU-06', x: 0.1, y: 0.1, cx: 1, cy: 1, rot: 90 }] };
  const { ctx, page } = await withSave({ 'qishou.save.v3': JSON.stringify(raw) });
  const m = await migrated(page);
  const p = m?.homestead?.placed?.[0];
  rec('MIG-2', 'migration', 'ver=1 半新档：保留 cx/cy/rot，ver 写回 2，不用 x/y 反算',
    `ver=${m?.homestead?.ver} placed=${JSON.stringify(p && [p.cx, p.cy, p.rot, p.x, p.y])}`,
    m?.homestead?.ver === 2 && p?.cx === 1 && p?.cy === 1 && p?.rot === 90 && p?.x === 0.1);
  await ctx.close();
}

// ---------- MIG-3 tags 缺失 → 重算 ----------
{
  const raw = clone(seedRaw);
  raw.homestead = { ver: 2, owned: ['FU-10'], placed: [
    { id: 'A', furnitureId: 'FU-10', x: 0.1, y: 0.1, cx: 0, cy: 0 },
    { id: 'B', furnitureId: 'FU-10', x: 0.2, y: 0.1, cx: 1, cy: 0 },
  ] };
  const { ctx, page } = await withSave({ 'qishou.save.v3': JSON.stringify(raw) });
  const m = await migrated(page);
  const tags = m?.homestead?.tags;
  const rots = m?.homestead?.placed?.map((x) => x.rot);
  rec('MIG-3', 'migration', '缺 tags/rot 的档：tags 由 placed 重算、rot 补 0',
    `tags=${JSON.stringify(tags)} rot=${JSON.stringify(rots)}`,
    !!tags && Object.keys(tags).length > 0 && rots.every((r) => r === 0));
  await ctx.close();
}

// ---------- MIG-4 doorGift → doorQueue 队首 ----------
{
  const raw = clone(seedRaw);
  raw.homestead = { ver: 2, owned: [], placed: [] };
  raw.visitors = { ...(raw.visitors ?? {}), doorGift: { from: 'v1', itemId: 'FU-09', dayKey: '2026-12-18' }, doorQueue: [{ from: 'v2', itemId: 'FU-10', dayKey: '2026-12-19' }] };
  const { ctx, page } = await withSave({ 'qishou.save.v3': JSON.stringify(raw) });
  const m = await migrated(page);
  const q = m?.visitors?.doorQueue ?? [];
  rec('MIG-4', 'migration', '旧 doorGift 迁到 doorQueue 队首，不覆盖已有队列',
    `queue=${JSON.stringify(q.map((x) => [x.from, x.itemId]))}`,
    q.length === 2 && q[0].itemId === 'FU-09' && q[1].itemId === 'FU-10');
  await ctx.close();
}

// ---------- MIG-5 相册 8 槽 → entries ----------
{
  const raw = clone(seedRaw);
  raw.album = { slots: [{ id: 'E1', subjectId: 'RST-01', at: 1797000000000, dayKey: '2026-12-18' }] };
  const { ctx, page } = await withSave({ 'qishou.save.v3': JSON.stringify(raw) });
  const m = await migrated(page);
  rec('MIG-5', 'migration', '旧 album.slots 逐槽转 entries，不丢 dayKey/at',
    `entries=${JSON.stringify(m?.album?.entries?.map((e) => [e.id, e.subjectId, e.dayKey]))} slots残留=${'slots' in (m?.album ?? {})}`,
    m?.album?.entries?.length === 1 && m.album.entries[0].subjectId === 'RST-01' && m.album.entries[0].dayKey === '2026-12-18');
  await ctx.close();
}

// ---------- MIG-6 pendingGift 幂等补发 ----------
{
  const raw = clone(seedRaw);
  raw.homestead = { ver: 2, owned: ['FU-01'], placed: [] };
  raw.visitors = { ...(raw.visitors ?? {}), pendingGift: [{ id: 'FU-09', from: 'v1', dayKey: '2026-12-18' }, { id: 'RC-07', from: 'v1', dayKey: '2026-12-18' }] };
  const { ctx, page } = await withSave({ 'qishou.save.v3': JSON.stringify(raw) });
  const m1 = await migrated(page);
  await page.reload();
  await page.waitForTimeout(1500);
  const m2 = await migrated(page);
  rec('MIG-6', 'migration', 'pendingGift 家具补发进 owned，读两次不增长，食谱留在待领',
    `owned1=${JSON.stringify(m1?.homestead?.owned)} owned2=${JSON.stringify(m2?.homestead?.owned)} pending=${JSON.stringify((m2?.visitors?.pendingGift ?? []).map((g) => g.id))}`,
    m1.homestead.owned.includes('FU-09') && m2.homestead.owned.filter((x) => x === 'FU-09').length === 1 && m2.homestead.owned.length === m1.homestead.owned.length && (m2.visitors?.pendingGift ?? []).some((g) => g.id === 'RC-07'));
  await ctx.close();
}

// ---------- 离线结算幂等 + 刷新等值 + 音频为零 ----------
{
  const raw = clone(seedRaw);
  raw.visitors = { ...(raw.visitors ?? {}), current: null, doorQueue: [] };
  raw.beast = { ...(raw.beast ?? {}), current: null };
  const { ctx, page } = await withSave({ 'qishou.save.v3': JSON.stringify(raw), 'q1.clockOffset': String(baseOffset + 6 * 3600 * 1000) });
  const a = await migrated(page);
  await page.reload();
  await page.waitForTimeout(1500);
  const b = await migrated(page);
  const matKeys = ['wood', 'fiber', 'dew', 'ore'];
  const matSame = matKeys.every((k) => (a.inventory[k] ?? 0) === (b.inventory[k] ?? 0));
  rec('F-OFFLINE-IDEM', 'offline', '离线结算只发一次：连续两次进入材料不再增长',
    `materials ${matKeys.map((k) => `${k}${a.inventory[k] ?? 0}→${b.inventory[k] ?? 0}`).join(',')}`, matSame);

  const strip = (s) => { const o = clone(s); delete o.lastSeenAt; delete o.offline; if (o.ui) { delete o.ui.lastSeen; } return JSON.stringify(o); };
  const c = await migrated(page);
  await page.reload();
  await page.waitForTimeout(1400);
  const d = await migrated(page);
  const diffKeys = (() => {
    const x = JSON.parse(strip(c)); const y = JSON.parse(strip(d));
    const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
    return [...keys].filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]));
  })();
  rec('F-RELOAD-EQ', 'save', '刷新往返：除 lastSeenAt/offline 外存档深度等值',
    `相同=${strip(c) === strip(d)} 差异字段=${JSON.stringify(diffKeys)}`, strip(c) === strip(d));

  const audio = await page.evaluate(() => window.__audio);
  rec('F-AUDIO', 'runtime', '运行期 0 音频实例（Audio/AudioContext 构造 0 次）', `audio=${audio?.audio} ctx=${audio?.ctx}`, (audio?.audio ?? 0) === 0 && (audio?.ctx ?? 0) === 0);
  await ctx.close();
}

writeFileSync('/tmp/q1/out/part2c.json', JSON.stringify(results, null, 1));
console.log(`\nSUBTOTAL ${results.length} PASS ${results.filter((r) => r.status === true).length} FAIL ${results.filter((r) => r.status === false).length}`);
await browser.close();
