// 操作层 / 总览层的交叉淡入（纯数值，无 DOM）。
//
// 契约：
// - z 跨越 0.55 时不硬切，150ms 内完成两层透明度互换；
// - 淡入过程中再次反向跨越阈值，从当前 mix 平滑折返，不跳变；
// - 主循环每帧 update(zoom, now)，UI 只消费 opacity 结果，因此可在 Node 单测。

export const OVERVIEW_FADE_MS = 150;

export class LayerFade {
  private target: 0 | 1 = 0;
  private mix = 0;
  private from = 0;
  private startedAt = 0;
  private readonly durationMs: number;
  private readonly threshold: number;

  constructor(threshold: number, durationMs = OVERVIEW_FADE_MS) {
    this.threshold = threshold;
    this.durationMs = durationMs;
  }

  /** 当前目标层：true = 总览 */
  get overviewTarget(): boolean {
    return this.target === 1;
  }

  /** 0 = 完全操作层，1 = 完全总览层 */
  get value(): number {
    return this.mix;
  }

  get normalOpacity(): number {
    return 1 - this.mix;
  }

  get overviewOpacity(): number {
    return this.mix;
  }

  update(zoom: number, nowMs: number): void {
    const next: 0 | 1 = zoom < this.threshold ? 1 : 0;
    if (next !== this.target) {
      this.from = this.mix;
      this.startedAt = nowMs;
      this.target = next;
    }
    if (this.mix === this.target) return;
    const raw = this.durationMs <= 0 ? 1 : (nowMs - this.startedAt) / this.durationMs;
    const t = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
    const eased = t * t * (3 - 2 * t);
    this.mix = this.from + (this.target - this.from) * eased;
    if (t >= 1) this.mix = this.target;
  }
}
