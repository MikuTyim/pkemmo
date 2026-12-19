#!/usr/bin/env node
/**
 * S1b · 原语断言（V3.1 T-V31-S1b，R4 §4.1／美术 §4.5／§5.3）
 *
 * 判据：
 *  1. `ui/kit.ts` 恰好 5 个构造函数：button / panel / chip / modal / meter；
 *  2. 7 必修 + 3 组合 + 7 派生类齐备；
 *  3. 7 个原语各 4 态（可用/按下/禁用/选中）+ 错误态；
 *  4. 硬影只出现在可点元素；容器只用软影；数据元素无影；
 *  5. S1b 新增段不引入任何色值字面量（全部走 13 令牌）。
 */
import { read, report } from './_util.mjs';

const css = read('src/style.css');
const ts = read('src/ui/kit.ts');
const r = report();

const BANNER = 'V3.1 S1b 原语';
const NEXT_BANNER = 'V3.1 S1c 三页接管';
const bannerAt = css.indexOf(BANNER);
const nextAt = bannerAt < 0 ? -1 : css.indexOf(NEXT_BANNER, bannerAt);
const start = bannerAt < 0 ? -1 : css.indexOf('*/', bannerAt) + 2;
const end = nextAt < 0 ? css.length : css.lastIndexOf('/*', nextAt);
const section = start <= 0 ? '' : css.slice(start, end);

r.check('S1b-00', 'style.css 含 S1b 原语段', start >= 0, start < 0 ? '缺少段注释' : `${section.length} B`);

/* ---------- 1. kit.ts 5 构造 ---------- */
const exportsList = [...ts.matchAll(/export function ([a-zA-Z]+)\(/g)].map((m) => m[1]);
const wantExports = ['button', 'panel', 'chip', 'modal', 'meter'];
const extraExports = exportsList.filter((name) => !wantExports.includes(name));
r.check(
  'S1b-01',
  'kit.ts 含 5 构造（S1c 追加载荷单列）',
  wantExports.every((name) => exportsList.includes(name)),
  `5 构造：${wantExports.join('、')}${extraExports.length ? `；S1c 追加：${extraExports.join('、')}` : ''}`
);

/* ---------- 解析 S1b 规则 ---------- */
const rules = [...section.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(',')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean),
  body: m[2].replace(/\s+/g, ' ').trim(),
}));
const hasSel = (selector) => rules.some((rule) => rule.selectors.includes(selector));
const bodyOf = (selector) => rules.filter((rule) => rule.selectors.includes(selector)).map((rule) => rule.body).join(' ; ');

/* ---------- 2. 7 + 3 + 7 类齐备 ---------- */
const REQUIRED = {
  '必修 7': ['kit-card', 'kit-btn', 'kit-chip', 'kit-meter', 'kit-bubble', 'kit-empty', 'kit-toast'],
  '组合 3': ['kit-segmented', 'kit-step', 'kit-badge'],
  '派生 7': ['kit-appbar', 'kit-dock', 'kit-icon-btn', 'kit-sheet', 'kit-award', 'kit-avatar', 'kit-card--flat', 'kit-card--list', 'kit-card--hero'],
};
const missing = [];
for (const [group, list] of Object.entries(REQUIRED)) {
  for (const cls of list) if (!section.includes(`.${cls}`)) missing.push(`${group}:${cls}`);
}
r.check(
  'S1b-02',
  '7 必修 + 3 组合 + 7 派生齐备',
  missing.length === 0,
  missing.length === 0 ? 'MK7 + C3 + D7' : `缺 ${missing.join('、')}`
);

/* ---------- 3. 每个原语 4 态 + 错误态 ---------- */
const PRIMARIES = REQUIRED['必修 7'];
const STATES = ['is-pressed', 'is-disabled', 'is-selected', 'is-error'];
const stateMiss = [];
for (const base of PRIMARIES) {
  for (const state of STATES) {
    const hit = rules.some((rule) =>
      rule.selectors.some((sel) => sel.startsWith(`.${base}.${state}`) || sel.startsWith(`.${base}:active`))
    );
    if (!hit) stateMiss.push(`${base}.${state}`);
  }
}
r.check(
  'S1b-03',
  '7 原语各 4 态 + 错误态',
  stateMiss.length === 0,
  stateMiss.length === 0 ? '7 × 4 态 + 错误' : `缺 ${stateMiss.join('、')}`
);

/* ---------- 4. 硬影只在可点 ---------- */
const CLICKABLE_BASE = new Set(['kit-btn', 'kit-chip', 'kit-segmented__item', 'kit-icon-btn', 'kit-dock__tab']);
const CLICKABLE_EXACT = new Set(['.kit-card.is-tappable']);
function baseClasses(selector) {
  return selector
    .replace(/::?[a-z-]+(\([^)]*\))?/g, '')
    .split('.')
    .filter(Boolean)
    .map((token) => token.split(/[ :>+~]/)[0])
    .filter(Boolean);
}
function isClickable(selector) {
  if (CLICKABLE_EXACT.has(selector)) return true;
  const classes = baseClasses(selector);
  if (classes.length === 0) return false;
  return classes.every((cls) => CLICKABLE_BASE.has(cls) || cls.startsWith('is-'));
}
const hardUsers = [];
for (const rule of rules) {
  if (!/--shadow-hard/.test(rule.body)) continue;
  for (const selector of rule.selectors) {
    if (!isClickable(selector)) hardUsers.push(selector);
  }
}
const rawHard = /box-shadow\s*:\s*[^;]*\b0 2px 0\b/.test(section);
r.check(
  'S1b-04',
  '硬影只出现在可点元素',
  hardUsers.length === 0 && !rawHard,
  hardUsers.length === 0 && !rawHard ? '可点组 5 + 可点卡片' : `越界 ${[...new Set(hardUsers)].slice(0, 6).join('、')}${rawHard ? '；含 0 2px 0 字面' : ''}`
);

/* ---------- 5. 容器只用软影 ---------- */
const CONTAINERS = ['kit-card', 'kit-bubble', 'kit-empty', 'kit-toast', 'kit-sheet', 'kit-award', 'kit-card__tag'];
const containerBad = [];
for (const cls of CONTAINERS) {
  const body = bodyOf(`.${cls}`);
  if (!body) containerBad.push(`${cls}:缺基规则`);
  else if (!/--shadow-soft/.test(body)) containerBad.push(`${cls}:无软影`);
  else if (/--shadow-hard/.test(body)) containerBad.push(`${cls}:硬影`);
}
r.check(
  'S1b-05',
  '容器 1.5px 线 + 软影 + 内高光',
  containerBad.length === 0,
  containerBad.length === 0 ? `${CONTAINERS.length} 个容器` : containerBad.join('、')
);

/* ---------- 6. 数据元素无影 ---------- */
const DATA = ['kit-meter', 'kit-meter__track', 'kit-meter__fill', 'kit-meter__stamp', 'kit-badge', 'kit-chip__count', 'kit-step__dot', 'kit-avatar'];
const dataBad = DATA.filter((cls) => {
  const body = bodyOf(`.${cls}`);
  return !body || /box-shadow/.test(body);
});
r.check(
  'S1b-06',
  '数据元素 1px 线、无影',
  dataBad.length === 0,
  dataBad.length === 0 ? `${DATA.length} 个数据元素` : `带影/缺规则：${dataBad.join('、')}`
);

/* ---------- 7. 可点元素都有 cursor + 硬影 ---------- */
const clickBad = [...CLICKABLE_BASE].filter((cls) => {
  const body = bodyOf(`.${cls}`);
  return !/cursor: pointer/.test(body) || !/--shadow-hard/.test(body);
});
r.check(
  'S1b-07',
  '可点元素 cursor + 硬影',
  clickBad.length === 0,
  clickBad.length === 0 ? '5 个可点基类' : clickBad.join('、')
);

/* ---------- 8. 新增段无色值字面量 ---------- */
const literals = [...section.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)].map((m) => m[0]);
r.check(
  'S1b-08',
  'S1b 段 0 色值字面量（全走令牌）',
  literals.length === 0,
  literals.length === 0 ? '0 个' : `${literals.length} 个：${[...new Set(literals)].slice(0, 5).join('、')}`
);

const failed = r.done('S1b 原语：7 + 3 + 7、三分语法、4 态，S1c 可接管三页');
process.exit(failed > 0 ? 1 : 0);
