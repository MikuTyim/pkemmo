// 相机：世界坐标中心 + 缩放。拖拽与缩放在此换算，渲染层只读结果。
//
// C-02 相机契约：
// - z ∈ [0.40, 1.40]；0.40 是只读总览，0.55 是可操作下限，默认 0.80。
// - 边界严格贴合 60×60 全图外沿：视口小于地图时不得越界（不露画布空白）；
//   某一轴视口大于地图时该轴居中，多出来的部分由天空层填满，不属于空白。
// - 双击回中、建造入口回 0.80 都走 moveTo / moveZoomTo，由主循环 advance 驱动，
//   因此可以在 Node 里用时间戳单测，不依赖 requestAnimationFrame。

import type { CameraState, Viewport } from './types.ts';
import { LOGICAL_H, LOGICAL_W } from './types.ts';
import { fullMapWorldBounds, type Rect } from './iso.ts';

/** 总览态缩放：只读，不可建造 / 摆放 */
export const OVERVIEW_ZOOM = 0.4;
/** 总览阈值：z < 0.55 进入只读总览（跨越该值时 UI 做 150ms 交叉淡入） */
export const OVERVIEW_THRESHOLD = 0.55;
/** 可操作区间下限 */
export const OPERABLE_MIN_ZOOM = 0.55;
/** 默认缩放 */
export const DEFAULT_ZOOM = 0.8;
/** 可操作区间上限 */
export const MAX_ZOOM = 1.4;

export interface CameraCoverage {
  /** 水平方向：inside = 视口完整落在地图内；centered = 地图比视口窄，居中 */
  horizontal: 'inside' | 'centered' | 'overflow';
  /** 垂直方向：同上（总览态地图高度小于视口，按 centered 处理） */
  vertical: 'inside' | 'centered' | 'overflow';
  ok: boolean;
}

interface CameraMove {
  fromX: number;
  fromY: number;
  fromZoom: number;
  toX: number;
  toY: number;
  toZoom: number;
  startedAt: number;
  durationMs: number;
}

export class Camera implements CameraState {
  x: number;
  y: number;
  zoom: number;
  /** 相机可移动范围：整张 60×60 地图的地面外沿 */
  bounds: Rect;
  viewport: Viewport;
  private move: CameraMove | null = null;

  constructor() {
    this.bounds = fullMapWorldBounds();
    this.x = (this.bounds.x0 + this.bounds.x1) / 2;
    this.y = (this.bounds.y0 + this.bounds.y1) / 2;
    this.zoom = DEFAULT_ZOOM;
    this.viewport = { width: LOGICAL_W, height: LOGICAL_H, dpr: 1 };
    this.clamp();
  }

  /** 是否处于只读总览（z < 0.55） */
  get isOverview(): boolean {
    return this.zoom < OVERVIEW_THRESHOLD;
  }

  /** 建造 / 摆放入口是否可用；总览态一律禁止 */
  get canPlace(): boolean {
    return !this.isOverview;
  }

  /** 双击回中的目标 */
  get home(): { x: number; y: number; zoom: number } {
    return {
      x: (this.bounds.x0 + this.bounds.x1) / 2,
      y: (this.bounds.y0 + this.bounds.y1) / 2,
      zoom: DEFAULT_ZOOM,
    };
  }

  get animating(): boolean {
    return this.move !== null;
  }

  /** 可见世界矩形 */
  get viewRect(): Rect {
    const halfW = this.viewport.width / (2 * this.zoom);
    const halfH = this.viewport.height / (2 * this.zoom);
    return { x0: this.x - halfW, y0: this.y - halfH, x1: this.x + halfW, y1: this.y + halfH };
  }

  /** 屏幕像素（逻辑像素）增量 → 平移 */
  panScreen(dx: number, dy: number): void {
    this.cancelMove();
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }

  /** 世界坐标增量 → 平移 */
  panWorld(dx: number, dy: number): void {
    this.cancelMove();
    this.x += dx;
    this.y += dy;
    this.clamp();
  }

  /**
   * 以屏幕点为锚点缩放。允许从可操作区间一路捏合到 0.40 进入总览。
   * @param factor 缩放倍率（>1 放大）
   * @param sx 屏幕锚点 x（逻辑像素）
   * @param sy 屏幕锚点 y（逻辑像素）
   */
  zoomAtScreen(factor: number, sx: number, sy: number): void {
    this.cancelMove();
    const before = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * factor, OVERVIEW_ZOOM, MAX_ZOOM);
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
    this.cancelMove();
    this.x = x;
    this.y = y;
    this.clamp();
  }

  setZoom(zoom: number): void {
    this.cancelMove();
    this.zoom = clamp(zoom, OVERVIEW_ZOOM, MAX_ZOOM);
    this.clamp();
  }

  /** 平滑移动并缩放（双击回中 / 建造入口回 0.80） */
  moveTo(x: number, y: number, zoom: number, nowMs: number, durationMs = 280): void {
    const toZoom = clamp(zoom, OVERVIEW_ZOOM, MAX_ZOOM);
    if (durationMs <= 0) {
      this.x = x;
      this.y = y;
      this.zoom = toZoom;
      this.clamp();
      this.move = null;
      return;
    }
    this.move = {
      fromX: this.x,
      fromY: this.y,
      fromZoom: this.zoom,
      toX: x,
      toY: y,
      toZoom,
      startedAt: nowMs,
      durationMs,
    };
  }

  /** 保持当前中心，只平滑改变缩放 */
  moveZoomTo(zoom: number, nowMs: number, durationMs = 300): void {
    this.moveTo(this.x, this.y, zoom, nowMs, durationMs);
  }

  /**
   * 推进动画。
   * @returns 是否仍在动画中（false 表示已结束或本来就没有动画）
   */
  advance(nowMs: number): boolean {
    const m = this.move;
    if (!m) return false;
    const raw = (nowMs - m.startedAt) / m.durationMs;
    const t = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
    const e = t * t * (3 - 2 * t); // smoothstep
    this.zoom = clamp(m.fromZoom + (m.toZoom - m.fromZoom) * e, OVERVIEW_ZOOM, MAX_ZOOM);
    this.x = m.fromX + (m.toX - m.fromX) * e;
    this.y = m.fromY + (m.toY - m.fromY) * e;
    this.clamp();
    if (t >= 1) {
      this.move = null;
      return false;
    }
    return true;
  }

  cancelMove(): void {
    this.move = null;
  }

  /** 双击回中：默认带回 0.80，避免在总览态双击后仍停在只读区 */
  reset(nowMs?: number): void {
    const h = this.home;
    if (nowMs === undefined) {
      this.cancelMove();
      this.x = h.x;
      this.y = h.y;
      this.zoom = h.zoom;
      this.clamp();
      return;
    }
    this.moveTo(h.x, h.y, h.zoom, nowMs, 260);
  }

  /** 相机是否露出地块外的空白（供自测与 HUD 诊断） */
  coverage(): CameraCoverage {
    const v = this.viewRect;
    const b = this.bounds;
    const eps = 0.01;
    const horizontal = axisCoverage(v.x0, v.x1, b.x0, b.x1, eps);
    const vertical = axisCoverage(v.y0, v.y1, b.y0, b.y1, eps);
    return {
      horizontal,
      vertical,
      ok: horizontal !== 'overflow' && vertical !== 'overflow',
    };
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

function axisCoverage(
  v0: number,
  v1: number,
  b0: number,
  b1: number,
  eps: number,
): 'inside' | 'centered' | 'overflow' {
  if (v1 - v0 > b1 - b0 + eps) {
    const vc = (v0 + v1) / 2;
    const bc = (b0 + b1) / 2;
    return Math.abs(vc - bc) <= eps ? 'centered' : 'overflow';
  }
  return v0 >= b0 - eps && v1 <= b1 + eps ? 'inside' : 'overflow';
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
