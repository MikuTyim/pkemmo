/**
 * A-1 图纸常量：L 型小院 + 6×6 网格 + 24 件家具占位。
 * 只放常量与纯函数，渲染与交互在后续批次接入。
 */
import type { FurnitureCategory } from './types.ts';

/** 网格：6 列 × 6 行 = 36 格；小院视觉区域为 L 型底图，网格本身铺满 36 格 */
export const YARD_GRID = {
  cols: 6,
  rows: 6,
  cells: 36,
  shape: 'L',
} as const;

export const YARD_GRID_COLS = YARD_GRID.cols;
export const YARD_GRID_ROWS = YARD_GRID.rows;
export const YARD_GRID_CELLS = YARD_GRID.cells;
/** 同屏摆放上限 36 件；预设封顶 36 条 */
export const YARD_PLACED_LIMIT = 36;
export const YARD_PRESET_ITEM_LIMIT = 36;

/** 360 宽下格宽必须 ≥44px，否则降级 5×5（门禁 A1-G3 ③） */
export const YARD_CELL_MIN = 44;
export const YARD_GRID_PADDING = 12;
export const YARD_GRID_GAP = 4;

export interface FurnitureFootprint {
  furnitureId: string;
  name: string;
  category: FurnitureCategory;
  /** 占格：1×1 或 2×2 */
  w: 1 | 2;
  h: 1 | 2;
  /** 可用朝向档位：4=四向，2=两向（摇椅/灶台/风车/信箱） */
  rot: 2 | 4;
}

/** 24 件家具的格子占位（20 现有 + 4 新增；FU-21～24 名称与类目按 P-14 定稿） */
export const FURNITURE_FOOTPRINTS: FurnitureFootprint[] = [
  { furnitureId: 'FU-01', name: '苔垫矮凳', category: 'seat', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-02', name: '藤编摇椅', category: 'seat', w: 2, h: 2, rot: 2 },
  { furnitureId: 'FU-03', name: '原木长凳', category: 'seat', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-04', name: '蒲团', category: 'seat', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-05', name: '苔石小几', category: 'table', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-06', name: '木作茶台', category: 'table', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-07', name: '露台矮桌', category: 'table', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-08', name: '石砌灶台', category: 'table', w: 2, h: 2, rot: 2 },
  { furnitureId: 'FU-09', name: '苔球盆栽', category: 'plant', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-10', name: '铃兰丛', category: 'plant', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-11', name: '小竹丛', category: 'plant', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-12', name: '藤蔓架', category: 'plant', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-13', name: '星苔圃', category: 'plant', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-14', name: '萤石灯', category: 'lamp', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-15', name: '纸灯笼', category: 'lamp', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-16', name: '月光灯柱', category: 'lamp', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-17', name: '旧木信箱', category: 'decor', w: 1, h: 1, rot: 2 },
  { furnitureId: 'FU-18', name: '石臼水景', category: 'decor', w: 2, h: 2, rot: 4 },
  { furnitureId: 'FU-19', name: '风车小旗', category: 'decor', w: 2, h: 2, rot: 2 },
  { furnitureId: 'FU-20', name: '陶土小兽', category: 'decor', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-21', name: '花枝挂架', category: 'plant', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-22', name: '湿苔石盆', category: 'plant', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-23', name: '香草晾台', category: 'decor', w: 1, h: 1, rot: 4 },
  { furnitureId: 'FU-24', name: '干花小束', category: 'decor', w: 2, h: 2, rot: 4 },
];

/** 格宽：扣除左右留白与列间距后等分；360 宽 = 52px */
export function yardCellSize(viewportWidth: number): number {
  const usable = viewportWidth - YARD_GRID_PADDING * 2 - YARD_GRID_GAP * (YARD_GRID.cols - 1);
  return Math.floor(usable / YARD_GRID.cols);
}

export function yardGridFits(viewportWidth: number): boolean {
  return yardCellSize(viewportWidth) >= YARD_CELL_MIN;
}

/** 2×2 件是否越界（左下角为 cx/cy） */
export function footprintFits(cx: number, cy: number, w: number, h: number): boolean {
  return cx >= 0 && cy >= 0 && cx + w <= YARD_GRID.cols && cy + h <= YARD_GRID.rows;
}
