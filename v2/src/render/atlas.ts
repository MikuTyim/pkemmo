// 图集打包（shelf packing）。纯几何算法，可在 Node 下用假数据单测。

import type { AtlasFrame, SpriteAtlas } from './types.ts';

export interface SpriteDef {
  name: string;
  canvas: HTMLCanvasElement;
  /** 锚点相对该精灵左上角的偏移（像素） */
  ax: number;
  ay: number;
}

/**
 * 导入期预合成的运行页（当前是 A-02/A-04a 的 1024 单页真图），
 * 启动时直接作为图集基底，程序化精灵从 `usedHeight` 之后继续排，最终仍只有一张纹理。
 */
export interface BaseAtlas {
  canvas: HTMLCanvasElement;
  size: number;
  frames: Map<string, AtlasFrame>;
  /** 预合成页已占用高度（px），额外精灵只能排在这条线以下 */
  usedHeight: number;
}

interface Packed extends SpriteDef {
  x: number;
  y: number;
}

/**
 * 把所有精灵打入一张正方形图集。
 * 按高度降序排列后逐行摆放，减少 WebGL 的纹理切换与 Canvas 2D 的源图切换。
 * 传入 base 时先铺预合成页，再从 `base.usedHeight + padding` 继续排额外精灵。
 */
export function packAtlas(
  sprites: readonly SpriteDef[],
  pageSize = 1024,
  base?: BaseAtlas,
): SpriteAtlas {
  if (base && base.size !== pageSize) {
    throw new Error(`基底图集 ${base.size} 与运行页 ${pageSize} 尺寸不一致`);
  }
  const sorted: Packed[] = sprites
    .map((s) => ({ ...s, x: 0, y: 0 }))
    .sort((a, b) => b.canvas.height - a.canvas.height || b.canvas.width - a.canvas.width);

  const padding = 1;
  let cursorX = padding;
  let cursorY = base ? base.usedHeight + padding : padding;
  let shelfHeight = 0;

  for (const s of sorted) {
    const w = s.canvas.width;
    const h = s.canvas.height;
    if (cursorX + w + padding > pageSize) {
      cursorX = padding;
      cursorY += shelfHeight + padding;
      shelfHeight = 0;
    }
    if (cursorY + h + padding > pageSize) {
      throw new Error(`图集溢出：${s.name} 放不进 ${pageSize}×${pageSize}`);
    }
    s.x = cursorX;
    s.y = cursorY;
    cursorX += w + padding;
    if (h > shelfHeight) shelfHeight = h;
  }

  const canvas = document.createElement('canvas');
  canvas.width = pageSize;
  canvas.height = pageSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('图集画布创建失败');

  const frames = new Map<string, AtlasFrame>();
  if (base) {
    ctx.drawImage(base.canvas, 0, 0);
    for (const [name, f] of base.frames) {
      if (frames.has(name)) throw new Error(`图集帧重名：${name}`);
      frames.set(name, f);
    }
  }
  for (const s of sorted) {
    if (frames.has(s.name)) throw new Error(`图集帧重名：${s.name}`);
    ctx.drawImage(s.canvas, s.x, s.y);
    frames.set(s.name, {
      name: s.name,
      x: s.x,
      y: s.y,
      w: s.canvas.width,
      h: s.canvas.height,
      ax: s.ax,
      ay: s.ay,
    });
  }

  return { canvas, size: pageSize, frames };
}

/** 从图集切出单帧（用于 Canvas 2D 的 tint 缓存） */
export function sliceFrame(atlas: SpriteAtlas, name: string): HTMLCanvasElement {
  const f = atlas.frames.get(name);
  if (!f) throw new Error(`图集缺少帧: ${name}`);
  const c = document.createElement('canvas');
  c.width = f.w;
  c.height = f.h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('切片画布创建失败');
  ctx.drawImage(atlas.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
  return c;
}
