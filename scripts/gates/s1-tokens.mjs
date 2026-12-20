#!/usr/bin/env node
/**
 * S1a · 令牌断言（V3.1 T-V31-S1a，R4 §4.1／美术 §5.1）
 *
 * 判据：
 *  1. 13 令牌齐备且值符合定稿（11 色 + 2 影）；
 *  2. 4 档圆角／3 档间距／2 档动效齐备；
 *  3. `src/style.css` 6 位 hex ≤20、rgba() ≤24；
 *  4. 单层别名 6 条：旧变量名 → 令牌（集中在 :root，可整块删除回滚）；
 *  5. 所有 `border-radius` 取值 ∈ {4px, 10px, 999px, 50%}（值或 --r-* 令牌均可）；
 *  6. 正文与辅助文字对比度 ≥4.5:1（WCAG，纸底）；
 *  7. 文本色不得使用 alpha 墨（任何 alpha 墨都过不了 4.5:1）。
 */
import { read, report } from './_util.mjs';

const css = read('src/style.css');
const r = report();

const rootStart = css.indexOf(':root');
const rootEnd = css.indexOf('}', rootStart);
const root = css.slice(rootStart, rootEnd);

/** 取自定义属性声明（只取 :root 内，按出现顺序覆盖） */
function declarations(text) {
  const map = new Map();
  for (const m of text.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    map.set(m[1], m[2].trim().replace(/\s+/g, ' '));
  }
  return map;
}
const vars = declarations(root);

/** 解析 var() 引用（一层足够：别名阶梯直指 rgba/hex） */
function resolve(name, depth = 0) {
  const value = vars.get(name);
  if (value === undefined || depth > 4) return null;
  const ref = value.match(/^var\((--[a-z0-9-]+)\)$/);
  return ref ? resolve(ref[1], depth + 1) : value;
}

function parseColor(value) {
  if (!value) return null;
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgba = value.match(/^rgba?\(([^)]+)\)$/i);
  if (!rgba) return null;
  const parts = rgba[1].split(',').map((p) => Number(p.trim()));
  return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
}

function luminance({ r, g, b }) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** 半透明前景按纸底合成后计算对比度 */
function contrast(fg, bg) {
  const mix = (f, b) => f.a >= 1 ? f : {
    r: Math.round(f.r * f.a + b.r * (1 - f.a)),
    g: Math.round(f.g * f.a + b.g * (1 - f.a)),
    b: Math.round(f.b * f.a + b.b * (1 - f.a)),
    a: 1,
  };
  const solid = { ...bg, a: 1 };
  const front = mix(fg, solid);
  const l1 = luminance(front);
  const l2 = luminance(solid);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/* ---------- 1. 13 令牌 ---------- */
const COLOR_TOKENS = {
  '--surface': '#f2ede4',
  '--surface-raised': '#fbf7ee',
  '--surface-sunken': '#e4dccd',
  '--text': '#2b2a28',
  '--text-muted': '#6e5b4a',
  '--positive': '#6f8f6a',
  '--positive-ink': '#4e6b4a',
  '--reward': '#c9a227',
  '--warn': '#c03e4c',
};
const missing = Object.keys(COLOR_TOKENS).filter((name) => !vars.has(name));
const wrong = Object.entries(COLOR_TOKENS).filter(([name, want]) => {
  const got = resolve(name);
  return got !== null && got.toLowerCase() !== want;
});
r.check(
  'S1a-01',
  '11 个色令牌齐备且值 = 定稿',
  missing.length === 0 && wrong.length === 0,
  missing.length || wrong.length
    ? `缺 ${missing.join('、') || '—'}；值异 ${wrong.map(([n, w]) => `${n}=${resolve(n)}(期望 ${w})`).join('、') || '—'}`
    : Object.keys(COLOR_TOKENS).length + ' 个'
);

/* --line / --line-muted 为墨色半透明，--shadow-* 为 2 档影 */
const line = parseColor(resolve('--line'));
const lineMuted = parseColor(resolve('--line-muted'));
const shadowSoft = resolve('--shadow-soft') || '';
const shadowHard = resolve('--shadow-hard') || '';
const isInk = (c) => c && c.r === 43 && c.g === 42 && c.b === 40;
r.check(
  'S1a-02',
  '线条/阴影 4 令牌齐备且语义正确',
  isInk(line) && line.a >= 0.78 && line.a <= 0.82 &&
    isInk(lineMuted) && lineMuted.a >= 0.26 && lineMuted.a <= 0.3 &&
    /^0 2px 6px rgba\(43, ?42, ?40, ?\.[0-9]+\)$/.test(shadowSoft) &&
    /^0 2px 0 rgba\(43, ?42, ?40, ?\.[0-9]+\)$/.test(shadowHard),
  `line a=${line ? line.a : '缺'}／muted a=${lineMuted ? lineMuted.a : '缺'}／soft「${shadowSoft}」／hard「${shadowHard}」`
);

/* ---------- 2. 圆角／间距／动效 ---------- */
const SCALE = {
  '--r-sm': '4px',
  '--r-md': '10px',
  '--r-pill': '999px',
  '--r-circle': '50%',
  '--s-1': '4px',
  '--s-2': '8px',
  '--s-3': '16px',
};
const scaleBad = Object.entries(SCALE).filter(([name, want]) => resolve(name) !== want);
const motionBad = ['--motion-1', '--motion-2'].filter((name) => !/^\d+m?s /.test(resolve(name) || ''));
r.check(
  'S1a-03',
  '4 圆角／3 间距／2 动效齐备',
  scaleBad.length === 0 && motionBad.length === 0,
  scaleBad.length || motionBad.length
    ? `异常 ${[...scaleBad.map(([n]) => n), ...motionBad].join('、')}`
    : '4 + 3 + 2'
);

/* ---------- 3. hex ≤20 / rgba ≤24 ---------- */
const hexes = [...new Set([...css.matchAll(/#[0-9a-fA-F]{6}(?![0-9a-fA-F])/g)].map((m) => m[0].toLowerCase()))];
const rgbas = [...new Set([...css.matchAll(/rgba?\([^)]*\)/g)].map((m) => m[0].replace(/\s+/g, '').toLowerCase()))];
r.check('S1a-04', '6 位 hex ≤20', hexes.length <= 20, `${hexes.length} 个：${hexes.join(' ')}`);
r.check('S1a-05', 'rgba() ≤24', rgbas.length <= 24, `${rgbas.length} 个`);

/* ---------- 4. 单层别名：旧变量名 → 令牌 ---------- */
const ALIASES = {
  '--ink': '--text',
  '--paper': '--surface',
  '--paper-light': '--surface-raised',
  '--accent': '--positive',
  '--accent-ink': '--surface-raised',
  '--danger': '--warn',
};
const aliasBad = Object.entries(ALIASES).filter(([oldName, token]) => vars.get(oldName) !== `var(${token})`);
r.check(
  'S1a-06',
  '单层别名 6 条：旧变量名 → 令牌',
  aliasBad.length === 0,
  aliasBad.length === 0 ? Object.keys(ALIASES).length + ' 条（:root 内集中，可整块删除）' : aliasBad.map(([n]) => n).join('、')
);

/* ---------- 5. border-radius ∈ 4 档 ---------- */
const TIERS = new Set(['4px', '10px', '999px', '50%']);
const radiusRows = [...css.matchAll(/border-radius\s*:\s*([^;]+);/g)].map((m) => m[1].trim());
const radiusBad = radiusRows.filter((value) => {
  const ref = value.match(/^var\((--r-[a-z]+)\)$/);
  const resolved = ref ? resolve(ref[1]) : value;
  return !TIERS.has(resolved);
});
r.check(
  'S1a-07',
  '圆角仅 4 档（4/10/999/50%）',
  radiusBad.length === 0,
  radiusBad.length === 0 ? `${radiusRows.length} 处 · 4 档` : `${radiusBad.length} 处越档：${[...new Set(radiusBad)].slice(0, 5).join('、')}`
);

/* ---------- 6/7. 正文对比 ≥4.5:1 + 文本不用 alpha 墨 ---------- */
const paper = parseColor(resolve('--surface'));
const raised = parseColor(resolve('--surface-raised'));
const sunken = parseColor(resolve('--surface-sunken'));
const pairs = [
  ['--text', '--surface', resolve('--text'), resolve('--surface')],
  ['--text', '--surface-raised', resolve('--text'), resolve('--surface-raised')],
  ['--text', '--surface-sunken', resolve('--text'), resolve('--surface-sunken')],
  ['--text-muted', '--surface', resolve('--text-muted'), resolve('--surface')],
  ['--text-muted', '--surface-raised', resolve('--text-muted'), resolve('--surface-raised')],
  ['--positive-ink', '--surface', resolve('--positive-ink'), resolve('--surface')],
];
const ratios = pairs.map(([fgName, bgName, fgValue, bgValue]) => ({
  label: `${fgName}@${bgName}`,
  ratio: contrast(parseColor(fgValue), parseColor(bgValue)),
}));
const lowContrast = ratios.filter((row) => row.ratio < 4.5);
r.check(
  'S1a-08',
  '正文对比 ≥4.5:1',
  lowContrast.length === 0,
  ratios.map((row) => `${row.label} ${row.ratio.toFixed(2)}:1`).join('；')
);

/** 文本色不得用 alpha 墨（`.color` 必须是实色令牌或旧色相） */
const textAlpha = [
  ...css.matchAll(/(?<![\w-])color\s*:\s*(var\(--a-[a-z0-9-]+\)|rgba\(43, ?42, ?40, ?[^)]+\))/g),
].map((m) => m[1]);
r.check(
  'S1a-09',
  '文本色不使用 alpha 墨',
  textAlpha.length === 0,
  textAlpha.length === 0 ? '0 处' : `${[...new Set(textAlpha)].join('、')}（${textAlpha.length} 处）`
);

/* 参考值：警示色为非正文（美术 §5.1 标注 4.46:1，仅图标/非正文） */
const warnRatio = contrast(parseColor(resolve('--warn')), paper);
console.log(`  [INFO] --warn@--surface ${warnRatio.toFixed(2)}:1（非正文，不参与 ≥4.5 判定）`);
console.log(`  [INFO] 纸底 sunken ${sunken ? '有' : '缺'}／raised ${raised ? '有' : '缺'}`);

const failed = r.done('S1a 令牌层：13 令牌 + 4/3/2 + 别名层，S1b 原语可接');
process.exit(failed > 0 ? 1 : 0);
