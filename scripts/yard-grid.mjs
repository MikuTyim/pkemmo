#!/usr/bin/env node
/**
 * A-1 图纸自检：L 型小院 6×6 网格在 360/390/430 下的格宽，以及 24 件家具占位表。
 * 判定：任何一档格宽 <44px 即失败（对应门禁 A1-G3 ③「<44 立即改 5×5」）。
 */
import { FURNITURE_FOOTPRINTS, YARD_CELL_MIN, YARD_GRID, yardCellSize } from '../src/data/yardGrid.ts';

const widths = [360, 390, 430];
let failed = false;

console.log(`网格：${YARD_GRID.cols}×${YARD_GRID.rows} = ${YARD_GRID.cells} 格（底图 L 型，网格铺满）`);
console.log(`格宽下限：${YARD_CELL_MIN}px\n`);
for (const width of widths) {
  const cell = yardCellSize(width);
  const ok = cell >= YARD_CELL_MIN;
  if (!ok) failed = true;
  console.log(`${width} 宽 → 格宽 ${cell}px ${ok ? 'PASS' : 'FAIL（需降级 5×5）'}`);
}

console.log('\n24 件家具占位：');
console.log('id      名称        类目    占格  rot');
for (const item of FURNITURE_FOOTPRINTS) {
  console.log(`${item.furnitureId}  ${item.name.padEnd(6, '　')}  ${item.category.padEnd(6)}  ${item.w}×${item.h}  ${item.rot}`);
}

const rot4 = FURNITURE_FOOTPRINTS.filter((item) => item.rot === 4).length;
const rot2 = FURNITURE_FOOTPRINTS.filter((item) => item.rot === 2).length;
console.log(`\n共 ${FURNITURE_FOOTPRINTS.length} 行，rot:4 = ${rot4}，rot:2 = ${rot2}`);
if (FURNITURE_FOOTPRINTS.length !== 24) failed = true;
if (rot4 !== 20 || rot2 !== 4) failed = true;

process.exit(failed ? 1 : 0);
