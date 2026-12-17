// 相机：世界坐标中心 + 缩放。拖拽与缩放在此换算，渲染层只读结果。
//
// 支持两种设置方式：
// - 屏幕像素增量（panScreen / zoomAtScreen），供 input/ 的 pointer 抽象直接调用；
// - 世界坐标（panWorld），供基准脚本的程序化压力驱动使用。

import type { CameraState, Viewport } from './types.ts';
import { LOGICAL_H, LOGICAL_W } from './types.ts';
import { mapWorldBounds, type Rect } from './iso.ts';

export const MIN_ZOOM = 0.8;
export const MAX_ZOOM = 4;

export class Camera implements CameraState {
  x: number;
  y: number;
  zoom: number;
  /** 相机可移动范围（世界坐标），默认为解锁区域外扩一圈 */
  bounds: Rect;
  viewport: Viewport;

  constructor(unlocked = 30) {
    const b = mapWorldBounds(unlocked);
    this.bounds = { x0: b.x0 - 160, y0: b.y0 - 160, x1: b.x1 + 160, y1: b.y1 + 120 };
    this.x = (this.bounds.x0 + this.bounds.x1) / 2;
    this.y = (this.bounds.y0 + this.bounds.y1) / 2;
    this.zoom = 1.15;
    this.viewport = { width: LOGICAL_W, height: LOGICAL_H, dpr: 1 };
    this.clamp();
  }

  /** 可见世界矩形 */
  get viewRect(): Rect {
    const halfW = this.viewport.width / (2 * this.zoom);
    const halfH = this.viewport.height / (2 * this.zoom);
    return { x0: this.x - halfW, y0: this.y - halfH, x1: this.x + halfW, y1: this.y + halfH };
  }

  /** 屏幕像素（逻辑像素）增量 → 平移 */
  panScreen(dx: number, dy: number): void {
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }

  /** 世界坐标增量 → 平移 */
  panWorld(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    this.clamp();
  }

  /**
   * 以屏幕点为锚点缩放。
   * @param factor 缩放倍率（>1 放大）
   * @param sx 屏幕锚点 x（逻辑像素）
   * @param sy 屏幕锚点 y（逻辑像素）
   */
  zoomAtScreen(factor: number, sx: number, sy: number): void {
    const before = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const after = this.screenToWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const halfW = this.viewport.width / 2;
    const halfH = this.viewport.height / 2;
    return {
      x: this.x + (sx - halfW) / this.zoom,
      y: this.y + (sy - halfH) / this.zoom,
    };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    const halfW = this.viewport.width / 2;
    const halfH = this.viewport.height / 2;
    return {
      x: (wx - this.x) * this.zoom + halfW,
      y: (wy - this.y) * this.zoom + halfH,
    };
  }

  setViewport(width: number, height: number, dpr: number): void {
    this.viewport = { width, height, dpr };
    this.clamp();
  }

  /** 直接定位（供基准脚本的程序化压力驱动） */
  setCenter(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.clamp();
  }

  setZoom(zoom: number): void {
    this.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
    this.clamp();
  }

  reset(): void {
    this.x = (this.bounds.x0 + this.bounds.x1) / 2;
    this.y = (this.bounds.y0 + this.bounds.y1) / 2;
    this.zoom = 1.15;
    this.clamp();
  }

  /** 保证视口不越出边界；视口本身大于边界时居中 */
  private clamp(): void {
    const halfW = this.viewport.width / (2 * this.zoom);
    const halfH = this.viewport.height / (2 * this.zoom);
    const { x0, y0, x1, y1 } = this.bounds;

    if (x1 - x0 <= halfW * 2) {
      this.x = (x0 + x1) / 2;
    } else {
      this.x = clamp(this.x, x0 + halfW, x1 - halfW);
    }
    if (y1 - y0 <= halfH * 2) {
      this.y = (y0 + y1) / 2;
    } else {
      this.y = clamp(this.y, y0 + halfH, y1 - halfH);
    }
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
