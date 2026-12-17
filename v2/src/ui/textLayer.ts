// 文字层占位（C-02）。
//
// 真实文字层（BitmapText / Canvas Text / 本地化富文本）尚未接入，本轮先用「墨块」占位。
// 接口按真实文字层设计：调用方只提供文本与逻辑像素锚点，渲染实现可整体替换，
// 不影响场景、相机与 UI 的其他模块。接入时把 renderBlock 换成真正的文字对象即可。
//
// 注意：位置与尺寸用百分比表达，随 390×844 舞台等比缩放；逻辑像素坐标由调用方给出。

import { LOGICAL_H, LOGICAL_W } from '../core/types.ts';

export interface TextBlock {
  id: string;
  /** 待显示文本；当前只写入 data-text，不渲染字形 */
  text: string;
  /** 逻辑像素坐标：默认锚在文字块底边中点 */
  x: number;
  y: number;
  align?: 'center' | 'left' | 'right';
  tone?: 'ink' | 'paper';
  alpha?: number;
}

export interface TextLayerApi {
  readonly el: HTMLElement;
  update(blocks: readonly TextBlock[]): void;
  clear(): void;
}

export class InkTextLayer implements TextLayerApi {
  readonly el: HTMLDivElement;
  private readonly pool: HTMLDivElement[] = [];
  private readonly tone: 'ink' | 'paper';

  constructor(className: string, tone: 'ink' | 'paper' = 'paper') {
    this.tone = tone;
    this.el = document.createElement('div');
    this.el.className = className;
  }

  update(blocks: readonly TextBlock[]): void {
    while (this.pool.length < blocks.length) {
      const b = document.createElement('div');
      b.className = 'ink-block';
      this.el.appendChild(b);
      this.pool.push(b);
    }
    for (let i = 0; i < this.pool.length; i += 1) {
      const el = this.pool[i];
      const block = blocks[i];
      if (!block) {
        el.style.display = 'none';
        continue;
      }
      const chars = Array.from(block.text).length;
      // 墨块宽度按字数估算，仅作占位；真实文字层会按测量结果重排
      const widthPct = Math.min(58, 3.4 + chars * 3.3);
      const align = block.align ?? 'center';
      el.dataset.text = block.text;
      el.dataset.tone = block.tone ?? this.tone;
      el.dataset.align = align;
      el.style.display = 'block';
      el.style.left = `${(block.x / LOGICAL_W) * 100}%`;
      el.style.top = `${(block.y / LOGICAL_H) * 100}%`;
      el.style.width = `${widthPct}%`;
      el.style.opacity = String(block.alpha ?? 0.72);
      el.style.transform =
        align === 'left'
          ? 'translate(0, -100%)'
          : align === 'right'
            ? 'translate(-100%, -100%)'
            : 'translate(-50%, -100%)';
    }
  }

  clear(): void {
    for (const el of this.pool) el.style.display = 'none';
  }
}
