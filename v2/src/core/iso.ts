// 等距投影数学（纯函数）。瓦片 32×16，地图 60×60，初期解锁 30×30。

export const TILE_W = 32;
export const TILE_H = 16;
export const HALF_TILE_W = TILE_W / 2; // 16
export const HALF_TILE_H = TILE_H / 2; // 8

/** 整张地图边长（格） */
export const GRID_SIZE = 60;
/** 初期解锁区域边长（格） */
export const UNLOCKED_SIZE = 30;

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 格子中心 → 世界坐标 */
export function tileToWorld(gx: number, gy: number): Point {
  return {
    x: (gx - gy) * HALF_TILE_W,
    y: (gx + gy) * HALF_TILE_H,
  };
}

/** 世界坐标 → 连续格子坐标 */
export function worldToTile(x: number, y: number): { gx: number; gy: number } {
  return {
    gx: x / TILE_W + y / TILE_H,
    gy: y / TILE_H - x / TILE_W,
  };
}

/** 深度排序键：等距下 y 越大越靠前 */
export function tileDepth(gx: number, gy: number): number {
  return (gx + gy) * HALF_TILE_H;
}

/** 单块地砖在世界坐标下的包围盒 */
export function tileBounds(gx: number, gy: number): Rect {
  const c = tileToWorld(gx, gy);
  return {
    x0: c.x - HALF_TILE_W,
    y0: c.y - HALF_TILE_H,
    x1: c.x + HALF_TILE_W,
    y1: c.y + HALF_TILE_H,
  };
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;
}

export function expandRect(r: Rect, pad: number): Rect {
  return { x0: r.x0 - pad, y0: r.y0 - pad, x1: r.x1 + pad, y1: r.y1 + pad };
}

/** 地图解锁区域的世界包围盒（逻辑区域，用于选点与测试） */
export function mapWorldBounds(unlocked = UNLOCKED_SIZE): Rect {
  return {
    x0: -unlocked * HALF_TILE_W,
    y0: 0,
    x1: unlocked * HALF_TILE_W,
    y1: unlocked * TILE_H,
  };
}

/**
 * 整张地图地面的世界包围盒，精确到瓦片外沿（用于相机边界）。
 * 60×60：x ∈ [-960, 960]，y ∈ [-8, 952]。
 * 与 mapWorldBounds 的区别：后者是格子中心的范围，前者不会让相机露出地块外的画布。
 */
export function fullMapWorldBounds(grid = GRID_SIZE): Rect {
  const halfW = grid * HALF_TILE_W;
  return {
    x0: -halfW,
    y0: -HALF_TILE_H,
    x1: halfW,
    y1: (grid - 1) * TILE_H + HALF_TILE_H,
  };
}

/**
 * fw×fh 格占地在等距投影下的屏幕宽度（世界像素，未乘相机 zoom）。
 * 3×3 → 96，3×1 → 64；这是建筑可辨阈值的理论来源。
 */
export function footprintWidth(fw: number, fh: number): number {
  return (fw + fh) * HALF_TILE_W;
}

/** 判断某格是否落在解锁区域内 */
export function isUnlocked(gx: number, gy: number, unlocked = UNLOCKED_SIZE): boolean {
  return gx >= 0 && gy >= 0 && gx < unlocked && gy < unlocked;
}
