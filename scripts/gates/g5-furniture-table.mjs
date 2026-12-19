#!/usr/bin/env node
/**
 * G5 · 24 件家具清单、artId、标签、材料表冻结
 * 判定：①24 行；②artId 唯一且形如 fu-01-seat；③六标签出现次数 6/7/7/6/6/6＝38；
 *      ④材料合计 123–131；⑤rot:4 20 件、rot:2 4 件；⑥footprint 1×1/2×2 明确。
 * 供数：src/data/content.ts 的 FURNITURE_CATALOG + src/data/yardGrid.ts 的占位表。
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, furnitureRows, read, report } from './_util.mjs';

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

/* G5-⑧：manifest 对账（R4 §4.1 T-V31-S0）
 * 对账三方：FURNITURE_CATALOG（content.ts，P-14 口径）↔ docs/v3/art/furniture/manifest.furniture.json
 *           ↔ src/data/furnitureArt.ts / public/art/v3 运行时文件。
 * 结构字段（artId／名称／类别／标签／占格／朝向／层）必须逐件一致；
 * 材料字段已知 3 件漂移（FU-21/23/24，manifest 与 P-14 不同步，art 包源头待美术更新），
 * 已定性为例外；出现第 4 件未登记漂移即 FAIL。
 */
const MATERIAL_NAME = { 木: 'wood', 纤维: 'fiber', 矿: 'ore', 露: 'dew' };
const KNOWN_MATERIAL_DRIFT = {
  'FU-21': 'manifest 写 木2＋矿1；P-14 §3／content 为 木2＋纤维1',
  'FU-23': 'manifest 写 木3＋纤维1；P-14 §3／content 为 露2＋纤维2',
  'FU-24': 'manifest 写 露2＋纤维2；P-14 §3／content 为 纤维1＋木3',
};

const { FURNITURE_CATALOG } = await import(pathToFileURL(resolve(ROOT, 'src/data/content.ts')).href);
const { FURNITURE_ART } = await import(pathToFileURL(resolve(ROOT, 'src/data/furnitureArt.ts')).href);
const manifest = JSON.parse(read('docs/v3/art/furniture/manifest.furniture.json'));
const manifestRows = new Map(manifest.items.map((item) => [`FU-${item.fuId}`, item]));
const artRows = new Map(FURNITURE_ART.map((item) => [`FU-${item.fuId}`, item]));

const structuralIssues = [];
const materialDrift = [];
const sameTags = (left, right) =>
  left.length === right.length && [...left].sort().every((tag, index) => tag === [...right].sort()[index]);

if (manifest.items.length !== FURNITURE_CATALOG.length) {
  structuralIssues.push(`manifest ${manifest.items.length} 行 ≠ content ${FURNITURE_CATALOG.length} 行`);
}

for (const row of FURNITURE_CATALOG) {
  const item = manifestRows.get(row.id);
  if (!item) {
    structuralIssues.push(`${row.id} 缺 manifest`);
    continue;
  }
  if (item.artId !== row.artId) structuralIssues.push(`${row.id} artId ${item.artId}≠${row.artId}`);
  if (item.name !== row.name) structuralIssues.push(`${row.id} 名称 ${item.name}≠${row.name}`);
  if (item.category !== row.category) structuralIssues.push(`${row.id} 类别 ${item.category}≠${row.category}`);
  if (!sameTags(item.tags, row.tags)) structuralIssues.push(`${row.id} 标签 ${item.tags}≠${row.tags}`);
  if (item.footprint[0] !== row.footprint || item.footprint[1] !== row.footprint) {
    structuralIssues.push(`${row.id} 占格 ${item.footprint.join('×')}≠${row.footprint}×${row.footprint}`);
  }
  if (item.rot !== row.rot) structuralIssues.push(`${row.id} 朝向 ${item.rot}≠${row.rot}`);
  const layer = item.layer === 'front' ? 1 : 0;
  if (layer !== row.layer) structuralIssues.push(`${row.id} 层 ${item.layer}≠${row.layer}`);

  const manifestCosts = {};
  for (const [name, amount] of Object.entries(item.materials)) {
    const id = MATERIAL_NAME[name];
    if (!id) {
      structuralIssues.push(`${row.id} manifest 材料名「${name}」未登记`);
      continue;
    }
    manifestCosts[id] = (manifestCosts[id] ?? 0) + amount;
  }
  const contentCosts = {};
  for (const cost of row.costs) contentCosts[cost.material] = (contentCosts[cost.material] ?? 0) + cost.amount;
  const materialsSame =
    Object.keys(manifestCosts).length === Object.keys(contentCosts).length &&
    Object.entries(contentCosts).every(([id, amount]) => manifestCosts[id] === amount);
  if (!materialsSame) {
    if (KNOWN_MATERIAL_DRIFT[row.id]) materialDrift.push(row.id);
    else {
      structuralIssues.push(
        `${row.id} 材料 ${JSON.stringify(manifestCosts)}≠${JSON.stringify(contentCosts)}（未登记漂移）`
      );
    }
  }
}

for (const row of FURNITURE_CATALOG) {
  const art = artRows.get(row.id);
  if (!art) {
    structuralIssues.push(`${row.id} 缺 furnitureArt`);
    continue;
  }
  if (art.artId !== row.artId) structuralIssues.push(`${row.id} furnitureArt artId ${art.artId}≠${row.artId}`);
  if (art.category !== row.category) structuralIssues.push(`${row.id} furnitureArt 类别 ${art.category}≠${row.category}`);
  if (art.footprint !== row.footprint) structuralIssues.push(`${row.id} furnitureArt 占格 ${art.footprint}≠${row.footprint}`);
  if (art.rot !== row.rot) structuralIssues.push(`${row.id} furnitureArt 朝向 ${art.rot}≠${row.rot}`);
  if (art.layer !== row.layer) structuralIssues.push(`${row.id} furnitureArt 层 ${art.layer}≠${row.layer}`);
  for (const path of [art.body, art.shadow, art.icon]) {
    if (!path) continue;
    if (!existsSync(resolve(ROOT, 'public', path))) structuralIssues.push(`${row.id} 运行时缺文件 ${path}`);
  }
}

r.check(
  'G5-⑧',
  'manifest 对账：结构 24/24 一致，材料仅 FU-21/23/24 已知漂移',
  structuralIssues.length === 0 && FURNITURE_ART.length === FURNITURE_CATALOG.length,
  structuralIssues.length === 0
    ? `结构 24/24；材料已知漂移 ${materialDrift.length} 件（${materialDrift.join('、') || '无'}）；运行时文件 ${FURNITURE_ART.length * 3}/72`
    : structuralIssues.join('；')
);

const failed = r.done('G5 依赖策划-数值的 P-14 24 件表（本批只冻结校验脚本）');
process.exit(failed > 0 ? 1 : 0);
