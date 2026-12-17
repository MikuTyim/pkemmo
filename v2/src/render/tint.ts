// Canvas 2D 的 tint 不支持逐精灵着色，这里按「帧名 + 量化色」缓存染色贴图。
// 量化到 16 级步长，昼夜切换过渡期间颜色变化不会撑爆缓存。

import { quantizeColor, colorToCss } from '../core/palette.ts';
import { sliceFrame } from './atlas.ts';
import type { SpriteAtlas } from './types.ts';

const cache = new Map<string, HTMLCanvasElement>();
const MAX_ENTRIES = 256;

export function tintedSprite(atlas: SpriteAtlas, name: string, tint: number): HTMLCanvasElement {
  const q = quantizeColor(tint, 16);
  const key = `${name}|${q.toString(16)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  if (cache.size >= MAX_ENTRIES) cache.clear();

  const src = sliceFrame(atlas, name);
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('tint 缓存画布创建失败');
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colorToCss(q);
  ctx.fillRect(0, 0, out.width, out.height);
  cache.set(key, out);
  return out;
}

export function clearTintCache(): void {
  cache.clear();
}

export function tintCacheSize(): number {
  return cache.size;
}
