#!/usr/bin/env node
/**
 * S1c · 三页接管断言（V3.1 T-V31-S1c，R4 §4.1／美术 §4.1、§5.2）
 *
 * 判据：
 *  1. `ui/kit.ts` 补齐 6 枚 inline SVG：24 grid、笔宽 2、round、currentColor、无 fill，单枚 ≤300 B；
 *  2. 6 枚各带 16px 简化档，笔宽 2.25；
 *  3. 小院 / 日常 / 图鉴三页 import kit 并落 meter / panel / icon / button；
 *  4. 旧段已删（touch-chips、goal-track、codex-progress-track 等不再有规则）；
 *  5. S1c 段 0 色值字面量；硬影只在可点元素；可点元素热区 ≥44；
 *  6. 2 组动效（获得弹 / 卡片入）齐备。
 */
import { read, report } from './_util.mjs';

const css = read('src/style.css');
const ts = read('src/ui/kit.ts');
const pages = {
  yard: read('src/ui/pages/yard.ts'),
  daily: read('src/ui/pages/daily.ts'),
  codex: read('src/ui/pages/codex.ts'),
};
const r = report();

const BANNER = 'V3.1 S1c 三页接管';
const bannerAt = css.indexOf(BANNER);
const start = bannerAt < 0 ? -1 : css.indexOf('*/', bannerAt) + 2;
const section = start <= 0 ? '' : css.slice(start);

r.check('S1c-00', 'style.css 含 S1c 三页段', start >= 0, start < 0 ? '缺少段注释' : `${section.length} B`);

/* ---------- 1/2. 6 枚图标 ---------- */
const WANT = ['yard', 'daily', 'codex', 'dress', 'shop', 'gem'];
const iconBlocks = [...ts.matchAll(/^ {2}([a-z]+): \{\n {4}d: '([^']*)',\n {4}simple: '([^']*)',/gm)].map(
  (m) => ({ name: m[1], d: m[2], simple: m[3] })
);
const iconNames = iconBlocks.map((item) => item.name);
const missingIcon = WANT.filter((name) => !iconNames.includes(name));
r.check(
  'S1c-01',
  'kit.ts 6 枚图标齐备',
  missingIcon.length === 0 && iconBlocks.length === WANT.length,
  missingIcon.length ? `缺 ${missingIcon.join('、')}` : `6 枚：${iconNames.join('、')}`
);

const overBudget = iconBlocks
  .map((item) => ({ ...item, bytes: Buffer.byteLength(`<path d="${item.d}"/>`, 'utf8') }))
  .filter((item) => item.bytes > 300);
r.check(
  'S1c-02',
  '单枚路径 ≤300 B（24 主源）',
  overBudget.length === 0,
  overBudget.length
    ? overBudget.map((item) => `${item.name} ${item.bytes} B`).join('、')
    : iconBlocks.map((item) => `${item.name} ${Buffer.byteLength(`<path d="${item.d}"/>`, 'utf8')} B`).join('、')
);

const noSimple = iconBlocks.filter((item) => !item.simple || item.simple.length === 0);
const roundAttrs =
  /viewBox', '0 0 24 24'/.test(ts) &&
  /'currentColor'/.test(ts) &&
  /'none'/.test(ts) &&
  /stroke-width', small \? '2\.25' : '2'/.test(ts) &&
  /stroke-linecap', 'round'/.test(ts);
r.check(
  'S1c-03',
  '24 主源 + 16 简化档，笔宽 2 / 2.25',
  noSimple.length === 0 && roundAttrs,
  noSimple.length ? `缺简化档：${noSimple.map((item) => item.name).join('、')}` : '6 × 2 档 · currentColor · 无 fill'
);

/* ---------- 3. 三页接管 ---------- */
const MISSING = {
  yard: ['icon(', 'meter(', 'panel(', 'button as kitButton'],
  daily: ['icon(', 'meter(', 'panel(', 'button as kitButton'],
  codex: ['meter(', 'panel(', 'button as kitButton', 'kit-sheet', 'kit-empty'],
};
const pageBad = [];
for (const [name, markers] of Object.entries(MISSING)) {
  for (const marker of markers) {
    if (!pages[name].includes(marker)) pageBad.push(`${name}:${marker}`);
  }
}
r.check(
  'S1c-04',
  '小院 / 日常 / 图鉴接管 kit',
  pageBad.length === 0,
  pageBad.length ? `缺 ${pageBad.join('、')}` : '3 页 × 4–5 接点'
);

/* ---------- 4. 旧段已删 ---------- */
const DEAD = [
  '.touch-chips',
  '.yard-goal-bubble',
  '.goal-track',
  '.goal-track-fill',
  '.codex-progress-track',
  '.codex-progress-fill',
  '.codex-stamp {',
  '.achievement-track',
  '.activity-card:active',
  '.page-yard .clock-banner',
  '.touch-chip:active',
];
const alive = DEAD.filter((selector) => css.includes(selector));
r.check(
  'S1c-05',
  '旧段已删（11 条特征选择器）',
  alive.length === 0,
  alive.length ? `仍在：${alive.join('、')}` : '11 条全部移除'
);

/* ---------- 5. S1c 段：0 字面量 / 硬影 / 热区 ---------- */
const literals = [...section.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)].map((m) => m[0]);
r.check(
  'S1c-06',
  'S1c 段 0 色值字面量（全走令牌）',
  literals.length === 0,
  literals.length === 0 ? '0 个' : `${literals.length} 个：${[...new Set(literals)].slice(0, 5).join('、')}`
);

const rules = [...section.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(',')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean),
  body: m[2].replace(/\s+/g, ' ').trim(),
}));
const hasSel = (selector) => rules.some((rule) => rule.selectors.includes(selector));
const bodyOf = (selector) =>
  rules
    .filter((rule) => rule.selectors.includes(selector))
    .map((rule) => rule.body)
    .join(' ; ');

const HARD_OK = /^\.(kit-btn|kit-chip|kit-segmented__item|kit-icon-btn|kit-dock__tab)([ .]|$)/;
const hardBad = rules
  .filter((rule) => /--shadow-hard\b/.test(rule.body))
  .flatMap((rule) => rule.selectors)
  .filter((selector) => !HARD_OK.test(selector));
r.check(
  'S1c-07',
  '硬影只出现在可点元素',
  hardBad.length === 0,
  hardBad.length ? `越界 ${[...new Set(hardBad)].slice(0, 5).join('、')}` : '0 处越界'
);

const TARGETS = [
  '.kit-btn.yard-decor',
  '.kit-chip.need-pill',
  '.kit-chip.touch-chip',
  '.kit-chip.yard-travel',
  '.kit-btn.yard-event',
  '.kit-btn.yard-photo',
  '.kit-segmented__item.codex-chip',
  '.kit-btn.daily-travel',
  '.kit-btn.codex-detail-close',
];
const smallTargets = [];
for (const selector of TARGETS) {
  const body = bodyOf(selector);
  const match = body.match(/min-height: (\d+)px/);
  if (!body) smallTargets.push(`${selector}:缺规则`);
  else if (!match || Number(match[1]) < 44) smallTargets.push(`${selector}:${match ? `${match[1]}px` : '未设'}`);
}
r.check(
  'S1c-08',
  '可点元素热区 ≥44',
  smallTargets.length === 0,
  smallTargets.length ? smallTargets.join('、') : `${TARGETS.length} 个接点`
);

/* ---------- 6. 2 组动效 ---------- */
const anim = ['kitRewardPop', 'kitCardIn'].filter((name) => new RegExp(`@keyframes ${name}\\b`).test(section));
r.check(
  'S1c-09',
  '2 组动效：获得弹 + 卡片入',
  anim.length === 2 && hasSel('.kit-award.is-pop') && hasSel('.page-codex .codex-card'),
  anim.length === 2 ? anim.join(' + ') : `缺 ${['kitRewardPop', 'kitCardIn'].filter((n) => !anim.includes(n)).join('、')}`
);

const failed = r.done('S1c 三页接管：6 图标 / 气泡 / 获得框 / 2 动效，旧段已删');
process.exit(failed > 0 ? 1 : 0);
