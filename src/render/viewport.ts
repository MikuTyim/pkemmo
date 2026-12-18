/** V3 舞台尺寸：设计基准 390 × 844 CSS 像素，画布填满容器并把坐标归一化 */

export const DESIGN_WIDTH = 390;
export const DESIGN_HEIGHT = 844;
export const DPR_MAX = 2;
export const DPR_MIN = 1;

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_SAFE_INSETS: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

function positive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export class Viewport {
  width = DESIGN_WIDTH;
  height = DESIGN_HEIGHT;
  dpr = 1;
  safe: SafeInsets = { ...NO_SAFE_INSETS };

  update(cssWidth: number, cssHeight: number, dpr: number, safe?: SafeInsets): void {
    this.width = positive(cssWidth, DESIGN_WIDTH);
    this.height = positive(cssHeight, DESIGN_HEIGHT);
    this.dpr = Math.max(DPR_MIN, Math.min(DPR_MAX, positive(dpr, 1)));
    const insets = safe ?? NO_SAFE_INSETS;
    this.safe = {
      top: Math.max(0, Math.min(this.height / 2, insets.top || 0)),
      right: Math.max(0, Math.min(this.width / 2, insets.right || 0)),
      bottom: Math.max(0, Math.min(this.height / 2, insets.bottom || 0)),
      left: Math.max(0, Math.min(this.width / 2, insets.left || 0)),
    };
  }

  /** CSS 像素 / 设计像素，用来换算固定尺寸（字号、图标） */
  get scale(): number {
    return this.width / DESIGN_WIDTH;
  }

  get contentTop(): number {
    return this.safe.top;
  }

  get contentBottom(): number {
    return this.height - this.safe.bottom;
  }

  get contentHeight(): number {
    return Math.max(0, this.contentBottom - this.contentTop);
  }

  get backingWidth(): number {
    return Math.round(this.width * this.dpr);
  }

  get backingHeight(): number {
    return Math.round(this.height * this.dpr);
  }

  /** 归一化横坐标 0–1 → CSS 像素 */
  x(ratio: number): number {
    return ratio * this.width;
  }

  /** 归一化纵坐标 0–1 → CSS 像素 */
  y(ratio: number): number {
    return ratio * this.height;
  }

  /** 归一化尺寸（相对宽度）→ CSS 像素 */
  px(ratio: number): number {
    return ratio * this.width;
  }

  /** CSS 像素 → 归一化横坐标 */
  u(px: number): number {
    return this.width > 0 ? px / this.width : 0;
  }

  /** CSS 像素 → 归一化纵坐标 */
  v(px: number): number {
    return this.height > 0 ? px / this.height : 0;
  }

  clampX(px: number, margin = 0): number {
    return Math.max(margin, Math.min(this.width - margin, px));
  }

  clampY(px: number, margin = 0): number {
    return Math.max(this.contentTop + margin, Math.min(this.contentBottom - margin, px));
  }
}

function cssPx(value: string, fallback: number): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** 从 #frame 上读取 env(safe-area-inset-*) 的结果；读不到时按 0 处理 */
export function readSafeInsets(frame: HTMLElement): SafeInsets {
  const style = getComputedStyle(frame);
  return {
    top: cssPx(style.getPropertyValue('--safe-top'), 0),
    right: cssPx(style.getPropertyValue('--safe-right'), 0),
    bottom: cssPx(style.getPropertyValue('--safe-bottom'), 0),
    left: cssPx(style.getPropertyValue('--safe-left'), 0),
  };
}

export function measureElement(frame: HTMLElement): { width: number; height: number } {
  const rect = frame.getBoundingClientRect();
  const width = rect.width || frame.clientWidth;
  const height = rect.height || frame.clientHeight;
  return {
    width: width > 0 ? width : DESIGN_WIDTH,
    height: height > 0 ? height : DESIGN_HEIGHT,
  };
}
