#!/usr/bin/env node
/**
 * G3 · validate.ts 白名单与 artId／palette 唯一性
 * 判定：①6 标签白名单；②artId 存在且全局唯一（不许再有 A-06 复用）；③30 组 (artFamily,palette) 唯一；
 *      ④家具材料 ∈[3,12]；⑤CONTENT_TARGETS 与条目数一致。
 */
import { furnitureRows, read, report } from './_util.mjs';

const r = report();
const validate = read('src/data/validate.ts');
const content = read('src/data/content.ts');
const roster = read('src/data/roster.ts');
const index = read('src/data/index.ts');

const TAGS = ['花香', '温暖', '安静', '向阳', '阴凉', '湿润'];
r.check(
  'G3-①',
  '6 标签白名单存在',
  TAGS.every((tag) => validate.includes(tag)),
  TAGS.filter((tag) => !validate.includes(tag)).join('、') || ''
);

const oldArtKey = (content.match(/"artKey": "A-06"/g) ?? []).length;
r.check('G3-②', 'artId 体系已替换 A-06 复用', oldArtKey === 0, `仍有 ${oldArtKey} 处 "A-06"`);

const rows = furnitureRows();
const withArtId = rows.filter((row) => typeof row.artId === 'string' && /^fu-\d{2}-[a-z]+$/.test(row.artId));
const uniqueArtId = new Set(withArtId.map((row) => row.artId));
r.check('G3-②', 'artId 存在、格式 fu-NN-xxx 且唯一', withArtId.length === rows.length && uniqueArtId.size === rows.length, `${withArtId.length}/${rows.length} 有 artId，唯一 ${uniqueArtId.size}`);

const palettes = [...roster.matchAll(/"artFamily":\s*"([^"]+)"[\s\S]{0,80}?"palette":\s*(\d+)/g)].map((m) => `${m[1]}:${m[2]}`);
const uniquePalettes = new Set(palettes);
r.check('G3-③', '30 组 (artFamily,palette) 两两不同', palettes.length === 30 && uniquePalettes.size === 30, `读到 ${palettes.length} 组，唯一 ${uniquePalettes.size}`);

const badCost = rows.filter((row) => {
  const total = row.costs.reduce((sum, cost) => sum + cost.amount, 0);
  return total < 3 || total > 12;
});
r.check('G3-④', '家具材料合计 ∈[3,12]', badCost.length === 0, badCost.map((row) => `${row.id}:${row.costs.reduce((s, c) => s + c.amount, 0)}`).join(' '));

const target = Number((index.match(/furniture:\s*(\d+)/) ?? [])[1]);
r.check('G3-⑤', 'CONTENT_TARGETS.furniture 与条目数一致', target === rows.length, `targets=${target} rows=${rows.length}`);

const failed = r.done('G3 依赖批次 2 的内容表与校验层');
process.exit(failed > 0 ? 1 : 0);
