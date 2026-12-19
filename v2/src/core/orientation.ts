// 四视觉态朝向：2 个正面方向 × 镜像。
//
// 约束：
// - 不做 8 向；dir 只有 0/1，镜像只有开/关；
// - 建筑四态锚点由生成器按 manifest per-state pivot 计算：镜像态只做 x' = W − x，
//   再换回未翻转裁剪图坐标；运行时镜像用 scaleX = -1，禁止按 flip_x 再反推；
// - 带文字/匾额层永不翻转：精灵可以 scaleX = -1，但匾额层独立绘制、flipX 恒为 1，
//   只按 per-state 的 sign_anchor 重算位置，保证字是正的；
// - 线性构件（桥）允许旋转时交换 footprint。

import type { BuildDef } from './buildManifest.ts';
import { BUILD_ART } from './buildArt.generated.ts';

export interface Orientation {
  dir: 0 | 1;
  mirror: boolean;
}

/** manifest 的四个视觉态命名 */
export type VisualStateId = 'nw' | 'ne' | 'nw_m' | 'ne_m';

export interface SignPlacement {
  sprite: string;
  /** 相对建筑锚点的偏移（世界像素） */
  dx: number;
  dy: number;
  /** 匾额层永不翻转 */
  flipX: 1;
  text: string;
  kind: 'plaque' | 'banner';
}

export function defaultOrientation(): Orientation {
  return { dir: 0, mirror: false };
}

export function rotateOrientation(o: Orientation): Orientation {
  return { dir: o.dir === 0 ? 1 : 0, mirror: o.mirror };
}

export function mirrorOrientation(o: Orientation): Orientation {
  return { dir: o.dir, mirror: !o.mirror };
}

export function footprintOf(def: BuildDef, o: Orientation): { fw: number; fh: number } {
  if (def.rotateFootprint && o.dir === 1) return { fw: def.fh, fh: def.fw };
  return { fw: def.fw, fh: def.fh };
}

/** 视觉态：dir 0/1 → nw/ne，镜像追加 _m */
export function visualStateId(o: Orientation): VisualStateId {
  const base = o.dir === 0 ? 'nw' : 'ne';
  return (o.mirror ? `${base}_m` : base) as VisualStateId;
}

/** 精灵 key：两面真图 build-<id>-nw / build-<id>-ne（镜像不另出图） */
export function spriteKey(def: BuildDef, o: Orientation, prefix = 'build'): string {
  return `${prefix}-${def.id}-${o.dir === 0 ? 'nw' : 'ne'}`;
}

export function spriteScaleX(o: Orientation): number {
  return o.mirror ? -1 : 1;
}

/**
 * 当前视觉态的运行时锚点（未翻转裁剪图坐标）。
 * 生成器按 manifest 的 per-state pivot 取 `x' = W − x`，再换回未翻转裁剪图坐标；
 * 镜像由运行时 `scaleX = -1` 完成，因此镜像态 ax 与基准视图相同，不能按 flip_x 再反推一次。
 */
export function spriteAnchor(def: BuildDef, o: Orientation): { ax: number; ay: number } | null {
  const art = BUILD_ART[def.id];
  if (!art) return null;
  const s = art.states[visualStateId(o)];
  return s ? { ax: s.ax, ay: s.ay } : null;
}

/**
 * 匾额/竖幌层位置：独立精灵、flipX 恒为 1。
 * 偏移直接取 per-state 的 sign_anchor - pivot，镜像态已由 manifest 给出正确值。
 */
export function signPlacement(def: BuildDef, o: Orientation): SignPlacement | null {
  const art = BUILD_ART[def.id];
  if (!art || !art.sign) return null;
  const s = art.states[visualStateId(o)];
  if (!s || s.signDx === null || s.signDy === null) return null;
  return {
    sprite: art.sign.key,
    dx: s.signDx,
    dy: s.signDy,
    flipX: 1,
    text: art.sign.text,
    kind: art.sign.kind,
  };
}

/**
 * 入口所在的格（footprint 外沿）。
 * 入口方向不随镜像改变；dir=1 时线形构件 footprint 交换后重新算。
 */
export function entranceCell(
  def: BuildDef,
  o: Orientation,
  fx: number,
  fy: number,
): { gx: number; gy: number } {
  const { fw, fh } = footprintOf(def, o);
  switch (def.entrance) {
    case 'north':
      return { gx: fx + Math.floor(fw / 2), gy: fy - 1 };
    case 'east':
      return { gx: fx + fw, gy: fy + Math.floor(fh / 2) };
    case 'west':
      return { gx: fx - 1, gy: fy + Math.floor(fh / 2) };
    case 'south':
    default:
      return { gx: fx + Math.floor(fw / 2), gy: fy + fh };
  }
}

/**
 * 匾额层变换：永不翻转，镜像时只重算锚点偏移。
 * 真图资产直接取 per-state 锚点差；没有匾额资产的（桥）退回按门楣估算。
 * @param pivot 建筑精灵锚点（世界坐标）
 * @param size 建筑精灵尺寸
 */
export function plaqueTransform(
  def: BuildDef,
  o: Orientation,
  pivot: { x: number; y: number },
  size: { w: number; h: number },
): { x: number; y: number; flipX: 1; offsetX: number } {
  const sign = signPlacement(def, o);
  if (sign) {
    return {
      x: pivot.x + sign.dx,
      y: pivot.y + sign.dy,
      flipX: 1,
      offsetX: sign.dx,
    };
  }
  // 兜底：无匾额资产的构件（桥/景致）沿用门楣上方估算
  const baseOffset = size.w * 0.12 + def.overhangPx * 0.1;
  const dirSign = o.dir === 0 ? 1 : -1;
  const mirrorSign = o.mirror ? 1 : -1;
  const offsetX = baseOffset * dirSign * mirrorSign * 0.35;
  return {
    x: pivot.x + offsetX,
    y: pivot.y - size.h * 0.52,
    flipX: 1,
    offsetX,
  };
}

/** 4 个视觉态，供 UI 预览与单测断言 */
export function visualStates(): Orientation[] {
  return [
    { dir: 0, mirror: false },
    { dir: 0, mirror: true },
    { dir: 1, mirror: false },
    { dir: 1, mirror: true },
  ];
}
