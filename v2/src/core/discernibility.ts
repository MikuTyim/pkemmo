// 建筑可辨性：等距投影下的理论像素宽度 + 5% 容差判定。
//
// 3×3 占地投影宽 = (3 + 3) × 16 = 96 世界像素；z = 0.80 → 76.8px。
// 3×1 占地投影宽 = (3 + 1) × 16 = 64 世界像素；z = 0.80 → 51.2px。
// 低于理论值 5%（73.0 / 48.6）判 FAIL，提示回查等距投影参数。

import { footprintWidth, tileToWorld, type Rect } from './iso.ts';

export const DISCERN_ZOOM = 0.8;
export const DISCERN_TOLERANCE = 0.05;

export type DiscernClass = '3x3' | '3x1';

export interface DiscernClassSpec {
  fw: number;
  fh: number;
  /** z = 0.80 时的理论宽度 */
  theoryPx: number;
  /** 5% 容差下限 */
  minPx: number;
}

export const DISCERN_CLASSES: Record<DiscernClass, DiscernClassSpec> = {
  '3x3': { fw: 3, fh: 3, theoryPx: 76.8, minPx: 73.0 },
  '3x1': { fw: 3, fh: 1, theoryPx: 51.2, minPx: 48.6 },
};

export interface DiscernEvaluation {
  cls: DiscernClass;
  screenPx: number;
  thresholdPx: number;
  minPx: number;
  pass: boolean;
  marginPx: number;
  marginPct: number;
}

/** 阈值按当前 zoom 等比缩放（声明值以 z = 0.80 为基准） */
export function scaledThreshold(
  cls: DiscernClass,
  zoom = DISCERN_ZOOM,
): { theoryPx: number; minPx: number } {
  const k = zoom / DISCERN_ZOOM;
  const spec = DISCERN_CLASSES[cls];
  return { theoryPx: spec.theoryPx * k, minPx: spec.minPx * k };
}

export function evaluateDiscern(
  cls: DiscernClass,
  screenPx: number,
  zoom = DISCERN_ZOOM,
): DiscernEvaluation {
  const th = scaledThreshold(cls, zoom);
  const marginPx = screenPx - th.theoryPx;
  return {
    cls,
    screenPx,
    thresholdPx: th.theoryPx,
    minPx: th.minPx,
    pass: screenPx >= th.minPx,
    marginPx,
    marginPct: th.theoryPx > 0 ? (marginPx / th.theoryPx) * 100 : 0,
  };
}

/** 占地理论屏幕宽度（世界像素 × zoom，保留两位小数避免浮点噪声） */
export function footprintScreenWidth(
  fw: number,
  fh: number,
  zoom = DISCERN_ZOOM,
): number {
  return Math.round(footprintWidth(fw, fh) * zoom * 100) / 100;
}

export interface PlacedBuilding {
  id: number;
  /** 占地中心（格，可为 .5） */
  gx: number;
  gy: number;
  /** 精灵名义宽度（世界像素） */
  w: number;
  discern: DiscernClass | null;
}

export interface FirstScreenReport {
  zoom: number;
  /** 视口内建筑总数（按占地中心严格落在视口内计） */
  visible: number;
  /** 满足可辨阈值的建筑数 */
  discernible: number;
  required: number;
  ok: boolean;
  buildings: Array<{ id: number; cls: DiscernClass; screenPx: number; pass: boolean }>;
}

/**
 * 统计「首屏可辨建筑数」。只统计占地中心落在视口内的建筑，
 * 避免把 CULL_PAD 里不可见的建筑算进来。
 */
export function countDiscernibleInView(
  buildings: readonly PlacedBuilding[],
  view: Rect,
  zoom: number,
  required = 8,
): FirstScreenReport {
  let visible = 0;
  let discernible = 0;
  const list: FirstScreenReport['buildings'] = [];
  for (const b of buildings) {
    if (!b.discern) continue;
    const c = tileToWorld(b.gx, b.gy);
    if (c.x < view.x0 || c.x > view.x1 || c.y < view.y0 || c.y > view.y1) continue;
    visible += 1;
    const ev = evaluateDiscern(b.discern, b.w * zoom, zoom);
    if (ev.pass) discernible += 1;
    list.push({ id: b.id, cls: b.discern, screenPx: ev.screenPx, pass: ev.pass });
  }
  return {
    zoom,
    visible,
    discernible,
    required,
    ok: discernible >= required,
    buildings: list,
  };
}
