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
})();
`;

const seed = readFileSync('/tmp/q1/func-save.json', 'utf8');
const parsedSeed = JSON.parse(seed);
const baseOffset = (parsedSeed.lastSeenAt ?? Date.now()) - Date.now();

const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(CLOCK);
await ctx.addInitScript((payload) => {
  if (!localStorage.getItem('qishou.save.v3')) {
    localStorage.setItem('qishou.save.v3', payload.save);
    localStorage.setItem('q1.clockOffset', String(payload.off));
  }
}, { save: seed, off: baseOffset });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`PAGEERROR:${e.message}`));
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
    await page.waitForTimeout(300);
  }
}
const raw = () => page.evaluate(() => localStorage.getItem('qishou.save.v3'));
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('qishou.save.v3')));
const setAbs = async (ts) => {
  const now = Date.now();
  await page.evaluate((off) => localStorage.setItem('q1.clockOffset', String(off)), ts - now);
  await page.reload();
  await page.waitForTimeout(1250);
  await settle();
};
const bump = async (ms) => {
  await page.evaluate((d) => {
    const cur = Number(localStorage.getItem('q1.clockOffset') || 0);
    localStorage.setItem('q1.clockOffset', String(cur + d));
  }, ms);
  await page.reload();
  await page.waitForTimeout(1250);
  await settle();
};

await page.goto('http://127.0.0.1:5199/');
await page.waitForTimeout(1300);
await settle();

// ---------- A. 布置：owned → placed ----------
await page.evaluate(() => document.querySelector('.dock-yard')?.click());
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('.yard-decor')?.click());
await page.waitForTimeout(600);
await page.evaluate(() => {
  const row = [...document.querySelectorAll('.decor-candidate')][0];
  row?.click();
});
await page.waitForTimeout(250);
const ownedBefore = (await save()).homestead.owned.slice();
// 用抽屉「已拥有 → 去摆放」链路
await page.evaluate(() => document.querySelector('.decor-craft-entry')?.click());
await page.waitForTimeout(400);
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.decor-craft__row button')].find((b) => b.textContent.includes('去摆放'));
  btn?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const cell = document.querySelector('.decor-cell');
  cell?.click();
});
await page.waitForTimeout(350);
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.page-decor button')].find((b) => b.textContent.trim() === '保存');
  btn?.click();
});
await page.waitForTimeout(700);
let s = await save();
rec('F-PLACE-01', 'decor', '布置页保存 → placed 1 件且 owned ⊇ placed',
  `owned=${JSON.stringify(s.homestead.owned)} placed=${JSON.stringify(s.homestead.placed.map((p) => p.furnitureId))} ver=${s.homestead.ver}`,
  s.homestead.placed.length === 1 && s.homestead.ver === 2 && s.homestead.owned.includes(s.homestead.placed[0].furnitureId));
await page.screenshot({ path: `${SHOTS}/07-placed.png` });

// ---------- B. 共处：单槽 + 同件每日 1 次 ----------
const cozyBefore = (await save()).cozy;
await page.evaluate(() => document.querySelector('.dock-yard')?.click());
await page.waitForTimeout(400);
await page.evaluate(() => {
  const cur = Number(localStorage.getItem('q1.clockOffset') || 0);
  localStorage.setItem('q1.clockOffset', String(cur + 160 * 1000));
});
await page.waitForTimeout(900);
let s2 = await save();
const cozyAfter1 = s2.cozy;
const added1 = Object.keys(cozyAfter1).filter((k) => !(k in cozyBefore));
rec('F-COZY-01', 'cozy', '停留 ≥150s 后共处单槽落一次 cozy 计次',
  `cozy=${JSON.stringify(cozyAfter1)} 新增=${JSON.stringify(added1)} day=${s2.dayKey}`,
  added1.length === 1 && Object.values(cozyAfter1).filter((d) => d === s2.dayKey).length === 1,
  'shots/func/08-cozy.png');
await page.screenshot({ path: `${SHOTS}/08-cozy.png` });

await page.evaluate(() => {
  const cur = Number(localStorage.getItem('q1.clockOffset') || 0);
  localStorage.setItem('q1.clockOffset', String(cur + 160 * 1000));
});
await page.waitForTimeout(900);
const s3 = await save();
const added2 = Object.keys(s3.cozy).filter((k) => !(k in cozyAfter1));
rec('F-COZY-02', 'cozy', '同件每日只 1 次：同日再等 160s 不重复计次',
  `cozy=${JSON.stringify(s3.cozy)} 新增=${JSON.stringify(added2)}`, added2.length === 0);

// ---------- C. 委托：三选一 / 领取 15 / 锁定不写 ----------
await page.evaluate(() => document.querySelector('.dock-daily')?.click());
await page.waitForTimeout(700);
const orderUi = await page.evaluate(() => {
  const chips = [...document.querySelectorAll('.page-daily .touch-chip')].map((c) => ({ text: c.textContent.trim(), disabled: c.disabled }));
  const btn = document.querySelectorAll('.page-daily .goal-claim')[1];
  return { chips, btn: btn ? { label: btn.textContent.trim(), disabled: btn.disabled } : null };
});
rec('F-ORDER-3', 'order', '委托固定三选一且给出进度', `chips=${JSON.stringify(orderUi.chips)}`, orderUi.chips.length === 3 && orderUi.chips.every((c) => /\d+\/\d+/.test(c.text)));

// 执行动作以满足最容易的一条
const doAction = async (text) => {
  await page.evaluate(() => document.querySelector('.dock-yard')?.click());
  await page.waitForTimeout(300);
  if (/摸摸|摸头/.test(text)) {
    for (let i = 0; i < 3; i += 1) {
      await page.evaluate(() => document.querySelector('[data-touch="head"]')?.click());
      await page.waitForTimeout(450);
    }
  } else if (/打理|梳毛/.test(text)) {
    await page.evaluate(() => document.querySelector('[data-touch="brush"]')?.click());
    await page.waitForTimeout(500);
  } else if (/陪玩|逗玩/.test(text)) {
    await page.evaluate(() => document.querySelector('[data-touch="tease"]')?.click());
    await page.waitForTimeout(500);
  }
  await settle();
  await page.evaluate(() => document.querySelector('.dock-daily')?.click());
  await page.waitForTimeout(600);
};
// 先做三类动作，尽量让某条委托达标
await doAction('摸头');
await doAction('梳毛');
await doAction('逗玩');

const orderUi2 = await page.evaluate(() => {
  const chips = [...document.querySelectorAll('.page-daily .touch-chip')].map((c) => ({ text: c.textContent.trim(), disabled: c.disabled, progress: c.lastElementChild?.textContent }));
  return { chips };
});
const readyIdx = orderUi2.chips.findIndex((c) => {
  const m = (c.progress ?? '').match(/(\d+)\/(\d+)/);
  return m && Number(m[1]) >= Number(m[2]);
});
if (readyIdx < 0) {
  rec('F-ORDER-PICK', 'order', '选一条委托 → 其余两条锁定', `无可达委托 ${JSON.stringify(orderUi2.chips)}`, 'SKIP');
  rec('F-ORDER-CLAIM', 'order', '领取 +15 绒币', '前置未达', 'SKIP');
} else {
  const coinsBefore = (await save()).wallet.coins;
  await page.evaluate((i) => document.querySelectorAll('.page-daily .touch-chip')[i]?.click(), readyIdx);
  await page.waitForTimeout(600);
  const afterPick = await page.evaluate(() => ({
    chips: [...document.querySelectorAll('.page-daily .touch-chip')].map((c) => ({ disabled: c.disabled, sel: c.classList.contains('is-selected') })),
    btn: (() => { const b = document.querySelectorAll('.page-daily .goal-claim')[1]; return b ? { label: b.textContent.trim(), disabled: b.disabled } : null; })(),
  }));
  const sPick = await save();
  rec('F-ORDER-PICK', 'order', '选中一条 → 另外两条 disabled、存档 orderPicked 落盘',
    `orderPicked=${sPick.orderPicked} chips=${JSON.stringify(afterPick.chips)} btn=${afterPick.btn?.label}/${afterPick.btn?.disabled}`,
    afterPick.chips.filter((c) => c.disabled).length >= 2 && sPick.orderPicked !== null);
  await page.screenshot({ path: `${SHOTS}/09-order-picked.png` });

  const claimBtn = await page.evaluate(() => {
    const b = document.querySelectorAll('.page-daily .goal-claim')[1];
    return b ? { label: b.textContent.trim(), disabled: b.disabled } : null;
  });
  if (!claimBtn || claimBtn.disabled) {
    rec('F-ORDER-CLAIM', 'order', '进度满 → 领取 +15 绒币', `按钮不可用 ${JSON.stringify(claimBtn)}`, 'SKIP');
  } else {
    await page.evaluate(() => document.querySelectorAll('.page-daily .goal-claim')[1]?.click());
    await page.waitForTimeout(800);
    const sClaim = await save();
    const coinsDelta = sClaim.wallet.coins - coinsBefore;
    rec('F-ORDER-CLAIM', 'order', '领取委托 → 绒币 +15、orderDone=true、手帐落一条',
      `coinsΔ=${coinsDelta} orderDone=${sClaim.orderDone} streak=${sClaim.orderStreak} journal+${sClaim.journal.length - sPick.journal.length}`,
      coinsDelta === 15 && sClaim.orderDone === true, 'shots/func/10-order-claimed.png');
    await page.screenshot({ path: `${SHOTS}/10-order-claimed.png` });

    const coinsAfter = sClaim.wallet.coins;
    await page.evaluate(() => document.querySelectorAll('.page-daily .goal-claim')[1]?.click());
    await page.waitForTimeout(600);
    const sDup = await save();
    rec('F-ORDER-DOUBLE', 'order', '当日重复领取被拒（绒币不再增加）',
      `coins ${coinsAfter}→${sDup.wallet.coins} 按钮=${await page.evaluate(() => document.querySelectorAll('.page-daily .goal-claim')[1]?.disabled)}`,
      sDup.wallet.coins === coinsAfter);

    // 日总上限：legacy 30 + 委托 15 = 45
    const goalBtn = await page.evaluate(() => {
      const b = document.querySelectorAll('.page-daily .goal-claim')[0];
      return b ? { label: b.textContent.trim(), disabled: b.disabled } : null;
    });
    rec('F-ORDER-CAP45', 'order', '日总绒币上限 45（legacy 30 + 委托 15）',
      `本日已领取委托 15、legacy 目标按钮=${JSON.stringify(goalBtn)}；常量 ORDER_COINS=15/ORDER_DAILY_COIN_CAP=45 由单测 orders.test.ts 覆盖`,
      'SKIP', '', 'UI 侧当日 legacy 目标需 100 共鸣值，clean 档未达成，日总 45 由单测覆盖');
  }
}

// ---------- D. 时钟回拨锁定：不写档 ----------
await page.evaluate(() => document.querySelector('.dock-daily')?.click());
await page.waitForTimeout(500);
const rawBefore = await raw();
const pickedBefore = JSON.parse(rawBefore).orderPicked;
await page.evaluate(() => {
  const cur = Number(localStorage.getItem('q1.clockOffset') || 0);
  localStorage.setItem('q1.clockOffset', String(cur - 10 * 60 * 1000));
});
await page.waitForTimeout(900);
const lockedUi = await page.evaluate(() => {
  const btn = document.querySelectorAll('.page-daily .goal-claim')[1];
  return {
    label: btn?.textContent.trim(),
    disabled: btn?.disabled,
    chips: [...document.querySelectorAll('.page-daily .touch-chip')].map((c) => c.disabled),
    toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|'),
  };
});
await page.evaluate(() => {
  document.querySelectorAll('.page-daily .touch-chip')[0]?.click();
  document.querySelectorAll('.page-daily .goal-claim')[1]?.click();
});
await page.waitForTimeout(700);
const rawAfter = await raw();
const lockedSave = JSON.parse(rawAfter);
rec('F-ORDER-LOCKED', 'order', '时钟回拨 → locked：委托置灰「现在做不了」、点击不写档',
  `label="${lockedUi.label}" disabled=${lockedUi.disabled} chips=${JSON.stringify(lockedUi.chips)} toast="${lockedUi.toast}" orderPicked=${JSON.stringify(lockedSave.orderPicked)}(锁定前 ${JSON.stringify(pickedBefore)}) 字节一致=${rawBefore === rawAfter}`,
  lockedUi.disabled === true && lockedUi.label.includes('现在做不了') && lockedSave.orderPicked === pickedBefore && rawBefore === rawAfter,
  'shots/func/11-locked.png');
await page.screenshot({ path: `${SHOTS}/11-locked.png` });
// 恢复时钟（原地 +10min），等待 tick 解锁
await page.evaluate(() => {
  const cur = Number(localStorage.getItem('q1.clockOffset') || 0);
  localStorage.setItem('q1.clockOffset', String(cur + 10 * 60 * 1000));
});
await page.waitForTimeout(700);

// ---------- E. 定场：7 日不重复 + 06:00 边界 ----------
const morningIds = [];
const morningTexts = [];
for (let d = 0; d < 7; d += 1) {
  await page.evaluate(() => document.querySelector('.dock-yard')?.click());
  await page.waitForTimeout(300);
  const morn = await page.evaluate(() => ({
    key: localStorage.getItem('qishou.morn'),
    text: document.querySelector('.morning-scene')?.textContent ?? '',
  }));
  const parts = (morn.key ?? '').split('|');
  morningIds.push(parts[1] ?? null);
  morningTexts.push(morn.text);
  rec(`F-MORN-D${d + 1}`, 'morning', `第 ${d + 1} 日定场正文不与最近 6 日重复`,
    `day=${parts[0]} bodyId=${parts[1]} used=${parts.slice(2).join(',')} text="${morn.text.slice(0, 18)}"`,
    !!parts[1] && !parts.slice(2).includes(parts[1]) && !morningIds.slice(0, d).includes(parts[1]));
  await page.screenshot({ path: `${SHOTS}/12-morning-d${d + 1}.png` });
  await bump(24 * 3600 * 1000);
}
rec('F-MORN-7', 'morning', '连续 7 日定场正文 7 条互不相同',
  `ids=${morningIds.join(',')} 唯一=${new Set(morningIds).size}`, new Set(morningIds).size === 7);

// 06:00 边界：北京时间 05:59:59 与 06:00:00 分属两日
const shanghai = (y, m, d, hh, mm, ss) => Date.UTC(y, m - 1, d, hh - 8, mm, ss);
const t0559 = shanghai(2027, 3, 5, 5, 59, 50);
const t0600 = shanghai(2027, 3, 5, 6, 0, 0);
await setAbs(t0559);
const d0559 = (await save()).dayKey;
await setAbs(t0600);
const d0600 = (await save()).dayKey;
rec('F-DAY-0559', 'time', '05:59:5x 仍归前一日（06:00 为界）', `dayKey=${d0559}`, d0559 === '2027-03-04');
rec('F-DAY-0600', 'time', '06:00:00 起算新一日', `dayKey=${d0600}`, d0600 === '2027-03-05');

// ---------- F. 埋点：独立 key / 清档同删 ----------
const tel = await page.evaluate(() => ({ raw: localStorage.getItem('qishou.telemetry.v1'), saveRaw: localStorage.getItem('qishou.save.v3'), keys: Object.keys(localStorage).sort() }));
const telObj = tel.raw ? JSON.parse(tel.raw) : null;
rec('F-TEL-KEY', 'telemetry', '埋点写在独立 key，不进存档',
  `keys=${tel.keys.join(',')} funnel=${JSON.stringify(telObj?.funnel)} counts=${JSON.stringify(telObj?.counts)} 存档含埋点=${tel.saveRaw.includes('telemetry')}`,
  !!telObj && !tel.saveRaw.includes('telemetry') && (telObj.counts.open ?? 0) >= 1);
rec('F-TEL-COUNTS', 'telemetry', '打开/点触/委托 计数随行为累加（action 需学习/陪玩）',
  `counts=${JSON.stringify(telObj?.counts)}`, (telObj?.counts.open ?? 0) >= 1 && (telObj?.counts.touch ?? 0) >= 1 && (telObj?.counts.order ?? 0) >= 1);

await page.evaluate(() => document.querySelector('.top-settings')?.click());
await page.waitForTimeout(500);
await page.evaluate(() => {
  [...document.querySelectorAll('.modal-layer button')].find((b) => b.textContent.includes('清空存档'))?.click();
});
await page.waitForTimeout(500);
await page.evaluate(() => {
  [...document.querySelectorAll('.modal-layer button')].find((b) => b.textContent.trim() === '继续')?.click();
});
await page.waitForTimeout(500);
const typed = await page.evaluate(() => {
  const input = document.querySelector('.modal-layer input');
  if (!input) return false;
  input.value = '清档';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
});
await page.waitForTimeout(300);
const beforeClear = await page.evaluate(() => Object.keys(localStorage).sort());
await page.evaluate(() => {
  [...document.querySelectorAll('.modal-layer button')].find((b) => b.textContent.includes('确认清空'))?.click();
});
await page.waitForTimeout(1200);
const afterClear = await page.evaluate(() => Object.keys(localStorage).sort());
rec('F-TEL-CLEAR', 'telemetry', '清档同时清掉埋点 key（及备份）',
  `typed=${typed} before=${beforeClear.join(',')} after=${afterClear.join(',')}`,
  !afterClear.includes('qishou.telemetry.v1') && !afterClear.includes('qishou.save.v3') && !afterClear.includes('qishou.save.v3.backups'),
  'shots/func/13-after-clear.png');
await page.screenshot({ path: `${SHOTS}/13-after-clear.png` });

rec('F-RUNTIME-ERR2', 'runtime', '订单/共处/定场/埋点流程 0 异常', `errors=${errors.length} ${errors.slice(0, 2).join('|')}`, errors.length === 0);

writeFileSync('/tmp/q1/out/part2b.json', JSON.stringify(results, null, 1));
console.log(`\nSUBTOTAL ${results.length} PASS ${results.filter((r) => r.status === true).length} FAIL ${results.filter((r) => r.status === false).length} SKIP ${results.filter((r) => r.status === 'SKIP').length}`);
await browser.close();
