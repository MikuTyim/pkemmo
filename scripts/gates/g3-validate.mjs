#!/usr/bin/env node
/**
 * G3 · validate.ts 白名单与 artId／palette 唯一性
 * 判定：①6 标签白名单；②artId 存在且全局唯一（不再有 A-06 复用）；③30 组 (artFamily,palette) 唯一；
 *      ④家具材料 ∈[3,12]；⑤CONTENT_TARGETS 与条目数一致。
 * 说明：数据侧直接 import TS 源，避免正则解析 TS 结构出错。
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { ROOT, read, report } from './_util.mjs';

const r = report();
const validate = read('src/data/validate.ts');
const content = read('src/data/content.ts');

const TAGS = ['花香', '温暖', '安静', '向阳', '阴凉', '湿润'];
r.check('G3-①', '6 标签白名单存在', TAGS.every((tag) => validate.includes(tag)));

const oldArtKey = (content.match(/"artKey": "A-06"/g) ?? []).length;
r.check('G3-②', 'artId 体系已替换 A-06 复用', oldArtKey === 0, `仍有 ${oldArtKey} 处 "A-06"`);

const { FURNITURE_CATALOG } = await import(pathToFileURL(resolve(ROOT, 'src/data/content.ts')).href);
const { ROSTER } = await import(pathToFileURL(resolve(ROOT, 'src/data/roster.ts')).href);
const { CONTENT_TARGETS } = await import(pathToFileURL(resolve(ROOT, 'src/data/index.ts')).href);

const artIds = FURNITURE_CATALOG.map((item) => item.artId);
const shapeOk = artIds.every((id) => typeof id === 'string' && /^fu-\d{2}-[a-z]+$/.test(id));
r.check(
  'G3-②',
  'artId 存在、格式 fu-NN-xxx 且唯一',
  shapeOk && new Set(artIds).size === artIds.length,
  `${artIds.length} 件，唯一 ${new Set(artIds).size}`
);

const palettes = ROSTER.map((item) => `${item.artFamily}:${item.palette}`);
r.check(
  'G3-③',
  '30 组 (artFamily,palette) 两两不同',
  palettes.length === 30 && new Set(palettes).size === 30,
  `读到 ${palettes.length} 组，唯一 ${new Set(palettes).size}`
);

const badCost = FURNITURE_CATALOG.filter((item) => {
  const total = item.costs.reduce((sum, cost) => sum + cost.amount, 0);
  return total < 3 || total > 12;
});
r.check('G3-④', '家具材料合计 ∈[3,12]', badCost.length === 0, badCost.map((item) => item.id).join(' '));

r.check(
  'G3-⑤',
  'CONTENT_TARGETS 与条目数一致',
  CONTENT_TARGETS.furniture === FURNITURE_CATALOG.length,
  `furniture target=${CONTENT_TARGETS.furniture} rows=${FURNITURE_CATALOG.length}`
);

/* G3-⑥：metric 白名单（R4 §4.1 T-V31-S0）
 * 成就指标的唯一来源是 store.achievementMetrics() 的返回键；每日目标指标按 P-01 DG-1～DG-8 登记。
 * 新增/改名 metric 必须同一批改本白名单，避免拼写错误静默变成 0 进度。 */
const DAILY_GOAL_METRICS = ['adventure', 'play', 'study', 'touch', 'placed', 'brush', 'visitor_interact', 'decorate_or_dress'];
const { ACHIEVEMENT_CATALOG, DAILY_GOAL_CATALOG } = await import(
  pathToFileURL(resolve(ROOT, 'src/data/content.ts')).href
);
const store = read('src/core/store.ts');
const metricsBlock = store.slice(
  store.indexOf('achievementMetrics(): Record<string, number>'),
  store.indexOf('awardAchievements(now')
);
const metricKeys = [...metricsBlock.matchAll(/^\s{6}([a-z_]+):/gm)].map((match) => match[1]);
const badAchievement = ACHIEVEMENT_CATALOG.filter((row) => !metricKeys.includes(row.metric));
const badGoal = DAILY_GOAL_CATALOG.filter((row) => !DAILY_GOAL_METRICS.includes(row.metric));
r.check(
  'G3-⑥',
  'metric 白名单：成就 ∈ achievementMetrics 返回键，每日目标 ∈ P-01 登记表',
  metricKeys.length === ACHIEVEMENT_CATALOG.length &&
    badAchievement.length === 0 &&
    badGoal.length === 0,
  `成就 ${ACHIEVEMENT_CATALOG.length}/${metricKeys.length}；越界 ${[...badAchievement, ...badGoal]
    .map((row) => `${row.id}:${row.metric}`)
    .join('、') || '0'}`
);

const failed = r.done('G3 依赖批次 2 的内容表与校验层');
process.exit(failed > 0 ? 1 : 0);
