#!/usr/bin/env node
/**
 * G1 · 图鉴分母 50 + codexTargets 单一来源
 * 判定：①codexTargets 存在且被消费 ≥2 处；②总分母由三类之和派生；③家具不进分母；④图鉴页用派生值。
 * 退出码：0 = 关闭，1 = 未关闭（允许失败，先跑起来）。
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { ROOT, count, read, report } from './_util.mjs';

const r = report();
const index = read('src/data/index.ts');
const codex = read('src/ui/pages/codex.ts');

r.check(
  'G1-①',
  'codexTargets 常量存在，值为 30/8/12',
  /export const codexTargets = \{[\s\S]*?creatures:\s*30[\s\S]*?visitors:\s*8[\s\S]*?mementos:\s*12[\s\S]*?\} as const;/.test(index)
);

const consumers = count(index, 'codexTargets') - 1;
r.check('G1-①', 'codexTargets 至少 2 处消费', consumers >= 2, `index.ts 内引用 ${consumers} 次`);

r.check(
  'G1-②',
  '总分母由三类之和派生，未写死 50',
  /export function sumCodexTargets[\s\S]*?reduce\(/.test(index) &&
    /export function codexTotalTarget\(\): number \{\s*return sumCodexTargets\(\);/.test(index)
);

r.check(
  'G1-③',
  '家具开放不进入分母（固定三类）',
  /export const CODEX_COUNTED_CATEGORIES[^=]*= \[[\s\S]*?'creatures'[\s\S]*?'visitors'[\s\S]*?'mementos'[\s\S]*?\];/.test(index) &&
    !/codexTotalTarget\([\s\S]{0,80}?return 50/.test(index)
);

r.check('G1-④', '图鉴页消费派生分母', codex.includes('codexTotalTarget()'));

/* G1-⑥：分子可达（V31-D-006）
 * codex 门槛只数访客 + 食谱 + 纪念；家具不写入 codex.furniture，故不计入可达上限。
 * 所有 kind:'codex' 的阈值必须 ≤ 可达上限；CH-28 按 R4 由 24 改 20。 */
const { ROSTER } = await import(pathToFileURL(resolve(ROOT, 'src/data/roster.ts')).href);
const { VISITOR_CATALOG, RECIPE_CATALOG, MEMENTO_CATALOG } = await import(
  pathToFileURL(resolve(ROOT, 'src/data/content.ts')).href
);
const reachable = VISITOR_CATALOG.length + RECIPE_CATALOG.length + MEMENTO_CATALOG.length;
const codexEntries = ROSTER.filter((entry) => entry.unlock.kind === 'codex');
const unreachable = codexEntries.filter((entry) => (entry.unlock.value ?? 0) > reachable);
const ch28 = ROSTER.find((entry) => entry.id === 'CH-28');
const furnitureWrites = /codex\.furniture\.push\(/.test(read('src/core/store.ts'));

r.check(
  'G1-⑥',
  `codex 阈值 ≤ 可达上限 ${reachable}（访客 8＋食谱 12＋纪念 12，家具不写）`,
  codexEntries.length === 3 &&
    unreachable.length === 0 &&
    ch28?.unlock.value === 20 &&
    !furnitureWrites,
  `阈值 ${codexEntries.map((entry) => `${entry.id}=${entry.unlock.value}`).join('、')}；CH-28=${ch28?.unlock.value}；codex.furniture 写入=${furnitureWrites}`
);

const failed = r.done('单测证据：node --test tests/g1-codex-targets.test.ts');
process.exit(failed > 0 ? 1 : 0);
