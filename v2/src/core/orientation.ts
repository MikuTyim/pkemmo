// 四视觉态朝向：2 个正面方向 × 镜像。
//
// 约束：
// - 不做 8 向；dir 只有 0/1，镜像只有开/关；
// - 带文字/匾额层永不翻转：精灵可以 scaleX = -1，但 plaqueTransform() 始终 flipX=1，
//   并按镜像重新计算锚点偏移，保证字是正的；
// - 线形构件（桥）允许旋转时交换 footprint。

import type { BuildDef } from './buildManifest.ts';

export interface Orientation {
  dir: 0 | 1;
  mirror: boolean;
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

/** 精灵视觉态：0a/1a/0b/1b 共 4 态；mirror 用 scaleX=-1 表达 */
export function spriteKey(def: BuildDef, o: Orientation, prefix = 'build'): string {
  const face = o.dir === 0 ? 'a' : 'b';
  return `${prefix}-${def.id}-${face}`;
}

export function spriteScaleX(o: Orientation): number {
  return o.mirror ? -1 : 1;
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
 * @param pivot 建筑精灵锚点（世界坐标）
 * @param size 建筑精灵尺寸
 */
export function plaqueTransform(
  def: BuildDef,
  o: Orientation,
  pivot: { x: number; y: number },
  size: { w: number; h: number },
): { x: number; y: number; flipX: 1; offsetX: number } {
  // 匾额默认在门楣上方；镜像只改变左右偏移的方向，不改变字形方向。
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
