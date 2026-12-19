#!/usr/bin/env node
/**
 * G2 · homestead.tags 写入链路 + 派生字段单一来源
 * 判定：①recomputeYardTags(placed) 纯函数导出；②store 只有一处调用写 tags；
 *      ③气质面板与来院判定读同一派生值；④空院返回 {}，不再回退默认标签；⑤旧档从 placed 重算计数。
 */
import { count, read, report } from './_util.mjs';

const r = report();
const files = ['src/core/store.ts', 'src/core/logic.ts', 'src/core/homestead.ts', 'src/data/index.ts'];
const sources = files.map((file) => {
  try {
    return { file, text: read(file) };
  } catch {
    return { file, text: '' };
  }
});
const all = sources.map((item) => item.text).join('\n');

r.check('G2-①', 'recomputeYardTags 纯函数已导出', /export function recomputeYardTags\(/.test(all));

const writeSites = count(all, 'recomputeYardTags(');
r.check('G2-②', 'store 只有一处调用 recomputeYardTags', writeSites === 2, `调用点 ${writeSites} 处（含定义 1 处）`);

r.check('G2-③', '气质面板与来院判定共用同一派生值', /yardTags\(\)[\s\S]{0,200}?recomputeYardTags/.test(all) || /homestead\.tags/.test(all));

const fallback = /DEFAULT_YARD_TAGS/.test(all);
r.check('G2-④', '空院返回 {}，不回退「安静 + 温暖」', !fallback, fallback ? '仍存在 DEFAULT_YARD_TAGS 回退' : '');

r.check(
  'G2-⑤',
  '旧档 tags 缺失/数组时 normalize 从 placed 重算计数',
  /recomputeYardTags\(placed, FURNITURE_CATALOG\)\.tags/.test(read('src/core/save.ts')) &&
    /tags: YardTagCounts/.test(read('src/core/save.ts'))
);

const failed = r.done('G2 依赖批次 2 的 recomputeYardTags，本批只冻结验收方式');
process.exit(failed > 0 ? 1 : 0);
