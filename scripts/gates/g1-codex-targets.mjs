#!/usr/bin/env node
/**
 * G1 · 图鉴分母 50 + codexTargets 单一来源
 * 判定：①codexTargets 存在且被消费 ≥2 处；②总分母由三类之和派生；③家具不进分母；④图鉴页用派生值。
 * 退出码：0 = 关闭，1 = 未关闭（允许失败，先跑起来）。
 */
import { count, read, report } from './_util.mjs';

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

const failed = r.done('单测证据：node --test tests/g1-codex-targets.test.ts');
process.exit(failed > 0 ? 1 : 0);
