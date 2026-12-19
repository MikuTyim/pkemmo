#!/usr/bin/env node
/**
 * G5 · 24 件家具清单、artId、标签、材料表冻结
 * 判定：①24 行；②artId 唯一且形如 fu-01-seat；③六标签出现次数 6/7/7/6/6/6＝38；
 *      ④材料合计 123–131；⑤rot:4 20 件、rot:2 4 件；⑥footprint 1×1/2×2 明确。
 * 供数：src/data/content.ts 的 FURNITURE_CATALOG + src/data/yardGrid.ts 的占位表。
 */
import { furnitureRows, read, report } from './_util.mjs';

const r = report();
const rows = furnitureRows();
r.check('G5-①', '家具 24 行', rows.length === 24, `当前 ${rows.length} 行`);

const artIds = rows.filter((row) => typeof row.artId === 'string').map((row) => row.artId);
const validShape = artIds.filter((id) => /^fu-\d{2}-[a-z]+$/.test(id));
r.check('G5-②', 'artId 唯一且形如 fu-01-seat', artIds.length === rows.length && new Set(artIds).size === rows.length && validShape.length === rows.length, `${validShape.length}/${rows.length}`);

const TAGS = ['花香', '温暖', '安静', '向阳', '阴凉', '湿润'];
const counts = Object.fromEntries(TAGS.map((tag) => [tag, 0]));
for (const row of rows) for (const tag of row.tags) if (tag in counts) counts[tag] += 1;
const expected = { 花香: 6, 温暖: 7, 安静: 7, 向阳: 6, 阴凉: 6, 湿润: 6 };
const tagOk = TAGS.every((tag) => counts[tag] === expected[tag]);
const total = TAGS.reduce((sum, tag) => sum + counts[tag], 0);
r.check('G5-③', '六标签出现次数 6/7/7/6/6/6＝38', tagOk && total === 38, TAGS.map((tag) => `${tag}:${counts[tag]}`).join(' ') + `（合计 ${total}）`);

const materials = rows.reduce((sum, row) => sum + row.costs.reduce((s, cost) => s + cost.amount, 0), 0);
r.check('G5-④', '材料合计 123–131', materials >= 123 && materials <= 131, `当前 ${materials} 份`);

let footprints = [];
try {
  const grid = read('src/data/yardGrid.ts');
  footprints = [...grid.matchAll(/furnitureId: '(FU-\d\d)'[\s\S]{0,120}?w: (\d), h: (\d), rot: (\d)/g)].map((m) => ({
    id: m[1],
    w: Number(m[2]),
    h: Number(m[3]),
    rot: Number(m[4]),
  }));
} catch {
  footprints = [];
}
const rot4 = footprints.filter((item) => item.rot === 4).length;
const rot2 = footprints.filter((item) => item.rot === 2).length;
r.check('G5-⑤', 'rot:4 20 件、rot:2 4 件', footprints.length === 24 && rot4 === 20 && rot2 === 4, `共 ${footprints.length} 行，rot4=${rot4} rot2=${rot2}`);
r.check('G5-⑥', 'footprint 仅 1×1 / 2×2 且不越界', footprints.length === 24 && footprints.every((item) => [1, 2].includes(item.w) && [1, 2].includes(item.h) && item.w + item.h <= 4));

// D-A-007：2×2 正式口径 12 件，FU-11 为 2×2；content / 图纸 / furnitureArt 三方一致
const EXPECTED_TWO = ['FU-02', 'FU-03', 'FU-06', 'FU-07', 'FU-08', 'FU-11', 'FU-12', 'FU-13', 'FU-16', 'FU-18', 'FU-19', 'FU-24'];
const gridTwo = footprints.filter((item) => item.w === 2 && item.h === 2).map((item) => item.id).sort();
const contentTwo = rows.filter((row) => row.footprint === 2).map((row) => row.id).sort();
let artTwo = [];
try {
  const art = read('src/data/furnitureArt.ts');
  artTwo = [...art.matchAll(/"fuId": "(\d+)"[\s\S]{0,400}?"footprint": (\d)/g)]
    .filter((match) => Number(match[2]) === 2)
    .map((match) => `FU-${match[1]}`)
    .sort();
} catch {
  artTwo = [];
}
const expectedTwo = EXPECTED_TWO.slice().sort();
const sameTwo = (list) => list.length === 12 && list.every((id, index) => id === expectedTwo[index]);
const foot11 = footprints.find((item) => item.id === 'FU-11');
r.check(
  'G5-⑦',
  '2×2 恰为 12 件（FU-11 含在内），content / 图纸 / furnitureArt 一致',
  sameTwo(gridTwo) && sameTwo(contentTwo) && sameTwo(artTwo) && foot11?.w === 2 && foot11?.h === 2,
  `图纸 ${gridTwo.length}、content ${contentTwo.length}、furnitureArt ${artTwo.length}；FU-11=${foot11?.w}×${foot11?.h}`
);

// G5-⑧：manifest 对账。content.ts 为唯一口径；manifest 暂不动，
// 只登记 FU-21／23／24 三件材料漂移为已知例外。manifest 修好后此处应失败并摘除例外。
const MANIFEST_EXCEPTIONS = new Set(['FU-21', 'FU-23', 'FU-24']);
const CN_MATERIAL = { 木: 'wood', 纤维: 'fiber', 露: 'dew', 矿: 'ore' };
let manifestItems = [];
try {
  manifestItems = JSON.parse(read('docs/v3/art/furniture/manifest.furniture.json')).items ?? [];
} catch {
  manifestItems = [];
}
const manifestById = new Map(
  manifestItems.map((item) => [`FU-${String(item.fuId).padStart(2, '0')}`, item])
);
const normalizeCosts = (costs) =>
  costs
    .map((cost) => ({ material: cost.material, amount: cost.amount }))
    .sort((a, b) => a.material.localeCompare(b.material));
const fieldDrift = [];
const costDrift = [];
for (const row of rows) {
  const item = manifestById.get(row.id);
  if (!item) {
    fieldDrift.push(`${row.id}:缺`);
    continue;
  }
  const tags = [...(item.tags ?? [])].sort().join('/');
  const rowTags = [...row.tags].sort().join('/');
  const footprint = Array.isArray(item.footprint) ? item.footprint : [];
  if (
    item.name !== row.name ||
    item.category !== row.category ||
    tags !== rowTags ||
    footprint[0] !== row.footprint ||
    footprint[1] !== row.footprint
  ) {
    fieldDrift.push(row.id);
  }
  const manifestCosts = normalizeCosts(
    Object.entries(item.materials ?? {}).map(([name, amount]) => ({
      material: CN_MATERIAL[name] ?? name,
      amount,
    }))
  );
  if (JSON.stringify(manifestCosts) !== JSON.stringify(normalizeCosts(row.costs))) {
    costDrift.push(row.id);
  }
}
const driftIds = new Set(costDrift);
const exceptionsOk =
  driftIds.size === MANIFEST_EXCEPTIONS.size &&
  [...MANIFEST_EXCEPTIONS].every((id) => driftIds.has(id));
r.check(
  'G5-⑧',
  'manifest 对账：名称/类目/标签/占格一致，材料仅 FU-21／23／24 登记漂移（以 content.ts 为准）',
  manifestItems.length === 24 && fieldDrift.length === 0 && exceptionsOk,
  `manifest ${manifestItems.length} 行；字段漂移 ${fieldDrift.join('/') || '无'}；材料漂移 ${costDrift.join('/') || '无'}`
);

const failed = r.done('G5 依赖策划-数值的 P-14 24 件表（本批只冻结校验脚本）');
process.exit(failed > 0 ? 1 : 0);
