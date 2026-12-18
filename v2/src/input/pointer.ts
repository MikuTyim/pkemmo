// 统一指针抽象：鼠标与触摸走同一套 PointerEvent，输出「平移 / 捏合 / 滚轮」三种语义。
// 渲染层与相机都不感知设备差异。

import { LOGICAL_H, LOGICAL_W } from '../core/types.ts';

export interface PointerHandlers {
  /** 屏幕逻辑像素增量；multi=true 表示双指平移（建造持幽灵时仍允许） */
  onPan(dx: number, dy: number, multi: boolean): void;
  /** 双指缩放：scale 为本次相对上一次的距离比 */
  onPinch(scale: number, anchorX: number, anchorY: number): void;
  /** 滚轮 / 触摸板缩放 */
  onWheel(scale: number, anchorX: number, anchorY: number): void;
  /** 双击（300ms 内两次、位移 < 32 逻辑像素）；用于回中 */
  onDoubleTap?(x: number, y: number): void;
  /** 单指轻点（未超过 TAP_SLOP）：建造模式选格 */
  onTap?(x: number, y: number): void;
  /** 单指拖动中的绝对位置：建造模式移动幽灵 */
  onDrag?(x: number, y: number): void;
}

interface Tracked {
  x: number;
  y: number;
}

const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DIST = 32;
const TAP_SLOP = 8;

export class PointerInput {
  private readonly el: HTMLElement;
  private readonly handlers: PointerHandlers;
  private readonly pointers = new Map<number, Tracked>();
  private pinchDistance = 0;
  private pinchMidX = 0;
  private pinchMidY = 0;
  private disposed = false;
  private tapStartX = 0;
  private tapStartY = 0;
  private moved = false;
  private lastTapAt = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  constructor(el: HTMLElement, handlers: PointerHandlers) {
    this.el = el;
    this.handlers = handlers;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('wheel', this.onWheelEvent, { passive: false });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const el = this.el;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('wheel', this.onWheelEvent);
    this.pointers.clear();
  }

  private toLogical(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.el.getBoundingClientRect();
    const w = r.width || 1;
    const h = r.height || 1;
    return {
      x: ((e.clientX - r.left) / w) * LOGICAL_W,
      y: ((e.clientY - r.top) / h) * LOGICAL_H,
    };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = this.toLogical(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 1) {
      this.tapStartX = p.x;
      this.tapStartY = p.y;
      this.moved = false;
      this.el.setPointerCapture(e.pointerId);
    } else {
      // 多指操作一律不参与双击判定
      this.moved = true;
    }
    if (this.pointers.size >= 2) this.resetPinchBaseline();
    e.preventDefault();
  };

  private onPointerMove = (e: PointerEvent): void => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const p = this.toLogical(e);
    this.pointers.set(e.pointerId, p);

    if (!this.moved) {
      if (Math.hypot(p.x - this.tapStartX, p.y - this.tapStartY) > TAP_SLOP) this.moved = true;
    }

    if (this.pointers.size === 1) {
      this.handlers.onPan(p.x - prev.x, p.y - prev.y, false);
      this.handlers.onDrag?.(p.x, p.y);
    } else if (this.pointers.size >= 2) {
      const [a, b] = this.firstTwo();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      if (this.pinchDistance > 0) {
        this.handlers.onPinch(dist / this.pinchDistance, midX, midY);
        this.handlers.onPan(midX - this.pinchMidX, midY - this.pinchMidY, true);
      }
      this.pinchDistance = dist;
      this.pinchMidX = midX;
      this.pinchMidY = midY;
    }
    e.preventDefault();
  };

  private onPointerUp = (e: PointerEvent): void => {
    const wasSingle = this.pointers.size === 1;
    const prev = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinchDistance = 0;
    if (this.pointers.size === 0 && this.el.hasPointerCapture(e.pointerId)) {
      this.el.releasePointerCapture(e.pointerId);
    }

    if (!wasSingle || this.moved || !prev) {
      this.lastTapAt = 0;
      return;
    }
    const now = performance.now();
    this.handlers.onTap?.(prev.x, prev.y);
    const isDouble =
      now - this.lastTapAt <= DOUBLE_TAP_MS &&
      Math.hypot(prev.x - this.lastTapX, prev.y - this.lastTapY) <= DOUBLE_TAP_DIST;
    if (isDouble) {
      this.lastTapAt = 0;
      this.handlers.onDoubleTap?.(prev.x, prev.y);
    } else {
      this.lastTapAt = now;
      this.lastTapX = prev.x;
      this.lastTapY = prev.y;
    }
  };

  private onWheelEvent = (e: WheelEvent): void => {
    const p = this.toLogical(e);
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const scale = Math.exp(-e.deltaY * unit * 0.0016);
    this.handlers.onWheel(scale, p.x, p.y);
    e.preventDefault();
  };

  private resetPinchBaseline(): void {
    const [a, b] = this.firstTwo();
    this.pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
    this.pinchMidX = (a.x + b.x) / 2;
    this.pinchMidY = (a.y + b.y) / 2;
  }

  private firstTwo(): [Tracked, Tracked] {
    const it = this.pointers.values();
    const a = it.next().value as Tracked;
    const b = it.next().value as Tracked;
    return [a, b];
  }
}
