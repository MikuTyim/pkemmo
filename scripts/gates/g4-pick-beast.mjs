#!/usr/bin/env node
/**
 * G4 · 判定纯函数签名冻结 + debug 注入清单
 * 判定：①pickBeast(dayKey, seed, period, tags, pool, missStreak) → {id, reason} 独立模块导出；
 *      ②reason 为字符串联合 tag2|tag1|pool|pity|none；③三个 debug 注入存在且只在 dev 生效、不写存档。
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { ROOT, read, report } from './_util.mjs';

const r = report();

/* G4 前置（A-1 批次 3 可关）：P-11 的 30 只字段、三档阈值与 §8 权重先落数据 */
const { BEAST_TRAITS, ARRIVAL, beastBaseScore, tagWeight } = await import(
  pathToFileURL(resolve(ROOT, 'src/data/arrival.ts')).href
);
const { ROSTER } = await import(pathToFileURL(resolve(ROOT, 'src/data/roster.ts')).href);
const rosterIds = new Set(ROSTER.map((item) => item.id));
r.check(
  'G4-⓪',
  'P-11 30 只来客字段齐备（favTags 2／periods 1–2，与名册同 ID）',
  BEAST_TRAITS.length === 30 &&
    BEAST_TRAITS.every(
      (item) =>
        rosterIds.has(item.id) &&
        item.favTags.length === 2 &&
        item.periods.length >= 1 &&
        item.periods.length <= 2
    ),
  `${BEAST_TRAITS.length} 条`
);
r.check(
  'G4-⓪',
  'P-11 三档阈值与条数常量冻结（0.30／0.55／3／6／2／0）',
  ARRIVAL.baseP === 0.3 &&
    ARRIVAL.tagP === 0.55 &&
    ARRIVAL.pityThreshold === 3 &&
    ARRIVAL.tagWeightCap === 6 &&
    ARRIVAL.freshMult === 2 &&
    ARRIVAL.yesterdayMult === 0,
  `baseP=${ARRIVAL.baseP} tagP=${ARRIVAL.tagP} pity=${ARRIVAL.pityThreshold}`
);
r.check(
  'G4-⓪',
  'P-11 §8 权重可算（单标签封顶 6，空命中基础分 1）',
  tagWeight(9) === 6 && tagWeight(-1) === 0 && beastBaseScore({}, 'CH-01') === 1,
  `w(9)=${tagWeight(9)} base0=${beastBaseScore({}, 'CH-01')}`
);

const candidates = ['src/core/beast.ts', 'src/core/beasts.ts', 'src/core/pick.ts', 'src/core/visitors.ts'];
let source = '';
let sourceFile = '';
for (const file of candidates) {
  try {
    const text = read(file);
    if (/pickBeast/.test(text)) {
      source = text;
      sourceFile = file;
      break;
    }
  } catch {
    // 文件还不存在
  }
}

r.check('G4-①', 'pickBeast 落在独立模块并导出', /export function pickBeast\(/.test(source), sourceFile || '未找到');
r.check(
  'G4-①',
  '签名含六个入参（dayKey/seed/period/tags/pool/missStreak）',
  /export function pickBeast\(\s*dayKey[\s\S]{0,160}?seed[\s\S]{0,160}?period[\s\S]{0,160}?tags[\s\S]{0,160}?pool[\s\S]{0,160}?missStreak/.test(source)
);
r.check('G4-②', 'reason 为字符串联合 tag2|tag1|pool|pity|none', ['tag2', 'tag1', 'pool', 'pity', 'none'].every((key) => source.includes(`'${key}'`)));

const app = read('src/app.ts');
const store = read('src/core/store.ts');
const debugAll = /debugPlace/.test(app + store) && /debugForceBeast/.test(app + store) && /debugSetDay/.test(app + store);
r.check('G4-③', 'debugPlace / debugForceBeast / debugSetDay 三个注入存在', debugAll);
r.check('G4-③', '调试注入仅在 ?debug=1 暴露', /get\('debug'\) !== '1'/.test(app));

const failed = r.done('G4 属 A-2 前置：⓪ 数据项已绿，①–③ 判定与 debug 注入待 A-2 批次 7');
process.exit(failed > 0 ? 1 : 0);
