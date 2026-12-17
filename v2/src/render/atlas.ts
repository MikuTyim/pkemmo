// 图集打包（shelf packing）。纯几何算法，可在 Node 下用假数据单测。

import type { AtlasFrame, SpriteAtlas } from './types.ts';

export interface SpriteDef {
  name: string;
  canvas: HTMLCanvasElement;
  /** 锚点相对该精灵左上角的偏移（像素） */
  ax: number;
  ay: number;
}

interface Packed extends SpriteDef {
  x: number;
  y: number;
}

/**
 * 把所有精灵打入一张正方形图集。
 * 按高度降序排列后逐行摆放，减少 WebGL 的纹理切换与 Canvas 2D 的源图切换。
 */
export function packAtlas(sprites: readonly SpriteDef[], pageSize = 1024): SpriteAtlas {
  const sorted: Packed[] = sprites
    .map((s) => ({ ...s, x: 0, y: 0 }))
    .sort((a, b) => b.canvas.height - a.canvas.height || b.canvas.width - a.canvas.width);

  const padding = 1;
  let cursorX = padding;
  let cursorY = padding;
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
  for (const s of sorted) {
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
