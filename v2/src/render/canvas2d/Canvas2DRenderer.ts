// Canvas 2D 渲染路径：直接按 DrawItem 顺序 drawImage。
// 每帧统计 drawImage / fillRect 调用次数，作为与 WebGL draw call 对照的「绘制指令数」。

import { LOGICAL_H, LOGICAL_W } from '../../core/types.ts';
import type { Frame } from '../../core/types.ts';
import type { AtlasFrame, Renderer, RenderView, SkySet, SpriteAtlas } from '../types.ts';
import { tintedSprite } from '../tint.ts';

export class Canvas2DRenderer implements Renderer {
  readonly kind = 'canvas2d' as const;
  info = 'Canvas 2D (CPU 光栅)';
  drawCalls = 0;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private atlas: SpriteAtlas | null = null;
  private sky: SkySet | null = null;
  private dpr = 1;

  async init(host: HTMLElement, atlas: SpriteAtlas, sky: SkySet): Promise<void> {
    this.atlas = atlas;
    this.sky = sky;
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    host.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (!this.ctx) throw new Error('Canvas 2D 上下文创建失败');
    this.ctx.imageSmoothingEnabled = false;
    this.resize(1);
  }

  resize(dpr: number): void {
    if (!this.canvas || !this.ctx) return;
    this.dpr = dpr;
    this.canvas.width = Math.round(LOGICAL_W * dpr);
    this.canvas.height = Math.round(LOGICAL_H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  draw(frame: Frame, view: RenderView): void {
    const ctx = this.ctx;
    const atlas = this.atlas;
    const sky = this.sky;
    if (!ctx || !atlas || !sky) return;

    this.drawCalls = 0;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // 天空：两帧交叉淡入，各 1 次绘制
    ctx.drawImage(view.skyFrom, 0, 0, LOGICAL_W, LOGICAL_H);
    this.drawCalls += 1;
    if (view.skyMix > 0.001) {
      ctx.globalAlpha = view.skyMix;
      ctx.drawImage(view.skyTo, 0, 0, LOGICAL_W, LOGICAL_H);
      ctx.globalAlpha = 1;
      this.drawCalls += 1;
    }

    // 世界：相机变换
    ctx.save();
    ctx.translate(LOGICAL_W / 2, LOGICAL_H / 2);
    ctx.scale(view.camera.zoom, view.camera.zoom);
    ctx.translate(-view.camera.x, -view.camera.y);

    const items = frame.items;
    for (let i = 0; i < frame.count; i += 1) {
      const item = items[i];
      const f = atlas.frames.get(item.sprite);
      if (!f) continue;
      this.blit(ctx, item, f, atlas);
    }
    ctx.restore();

    // 昼夜环境：乘算压暗 + 加算光晕
    if (view.palette.ambientAlpha > 0.002) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = view.palette.ambientAlpha;
      ctx.fillStyle = rgb(view.palette.ambientColor);
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      this.drawCalls += 1;
    }
    if (view.palette.glowAlpha > 0.002) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = view.palette.glowAlpha;
      ctx.fillStyle = rgb(view.palette.glowColor);
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      this.drawCalls += 1;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private blit(
    ctx: CanvasRenderingContext2D,
    item: { sprite: string; x: number; y: number; scaleX: number; scaleY: number; rotation: number; alpha: number; tint: number; hasTint: boolean; blend: 'normal' | 'add' },
    f: AtlasFrame,
    atlas: SpriteAtlas,
  ): void {
    const src: CanvasImageSource = item.hasTint
      ? tintedSprite(atlas, item.sprite, item.tint)
      : atlas.canvas;
    const sx = item.hasTint ? 0 : f.x;
    const sy = item.hasTint ? 0 : f.y;

    if (item.alpha <= 0.002) return;
    ctx.globalAlpha = item.alpha;
    if (item.blend === 'add') ctx.globalCompositeOperation = 'lighter';

    if (item.rotation === 0 && item.scaleX === 1 && item.scaleY === 1) {
      ctx.drawImage(src, sx, sy, f.w, f.h, item.x - f.ax, item.y - f.ay, f.w, f.h);
    } else {
      ctx.save();
      ctx.translate(item.x, item.y);
      if (item.rotation !== 0) ctx.rotate(item.rotation);
      if (item.scaleX !== 1 || item.scaleY !== 1) ctx.scale(item.scaleX, item.scaleY);
      ctx.drawImage(src, sx, sy, f.w, f.h, -f.ax, -f.ay, f.w, f.h);
      ctx.restore();
    }
    this.drawCalls += 1;

    if (item.blend === 'add') ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  dispose(): void {
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.canvas = null;
    this.ctx = null;
    this.atlas = null;
    this.sky = null;
  }
}

function rgb(color: number): string {
  return `rgb(${(color >> 16) & 0xff},${(color >> 8) & 0xff},${color & 0xff})`;
}
