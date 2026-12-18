// 操作层 / 总览层的交叉淡入（纯数值，无 DOM、无时钟依赖）。
//
// 契约：
// - 只通过 tick(zoom, dtMs) 推进；调用方注入真实帧间隔，因此 1fps 下也能按 elapsed 到终态，
//   不依赖“一定有多少帧”，也不读 performance.now / rAF 时间戳；
// - z 跨越 0.55 时不硬切：首次检测到跨阈值的那一 tick 只切换目标，从下一 tick 开始累计 elapsed；
// - 150ms 内完成两层透明度互换；中途反向跨越从当前 mix 折返，不跳变、不回退；
// - 保留 debug() 快照，供页面 __fadeDebug 与确定性回放取证。

export const OVERVIEW_FADE_MS = 150;

export interface LayerFadeDebug {
  threshold: number;
  durationMs: number;
  target: 'overview' | 'operable';
  from: number;
  mix: number;
  /** 当前这一段过渡已累计的真实时间（ms） */
  elapsedMs: number;
  /** 上一次 tick 注入的 dt（ms） */
  lastDtMs: number;
  /** tick 调用次数；不随帧率变化而丢帧 */
  updates: number;
}

export class LayerFade {
  private target: 0 | 1 = 0;
  private mix = 0;
  private from = 0;
  private elapsedMs = 0;
  private updates = 0;
  private lastDtMs = 0;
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

  /**
   * 注入确定性时间片。
   * @param zoom 当前相机缩放，用于判断是否跨过阈值
   * @param dtMs 距离上一次 tick 的真实毫秒数；负值 / NaN 按 0 处理
   */
  tick(zoom: number, dtMs: number): void {
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    this.updates += 1;
    this.lastDtMs = dt;

    const next: 0 | 1 = zoom < this.threshold ? 1 : 0;
    if (next !== this.target) {
      this.from = this.mix;
      this.elapsedMs = 0;
      this.target = next;
    } else {
      this.elapsedMs += dt;
    }

    const t = this.durationMs <= 0 ? 1 : Math.min(1, this.elapsedMs / this.durationMs);
    const eased = t * t * (3 - 2 * t);
    this.mix = this.from + (this.target - this.from) * eased;
    if (t >= 1) this.mix = this.target;
  }

  debug(): LayerFadeDebug {
    return {
      threshold: this.threshold,
      durationMs: this.durationMs,
      target: this.target === 1 ? 'overview' : 'operable',
      from: this.from,
      mix: this.mix,
      elapsedMs: this.elapsedMs,
      lastDtMs: this.lastDtMs,
      updates: this.updates,
    };
  }
}
