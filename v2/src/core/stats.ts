// 基准统计的纯函数集合（可在 Node 下单测）。

export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) sum += values[i];
  return sum / values.length;
}

export function minOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let m = values[0];
  for (let i = 1; i < values.length; i += 1) if (values[i] < m) m = values[i];
  return m;
}

export function maxOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let m = values[0];
  for (let i = 1; i < values.length; i += 1) if (values[i] > m) m = values[i];
  return m;
}

/** 线性插值分位数（p ∈ [0,1]），输入会被复制排序 */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * clamp01(p);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** 由帧间隔序列（ms）得到平均 FPS */
export function fpsFromFrameTimes(frameTimes: readonly number[]): number {
  const total = frameTimes.reduce((s, v) => s + v, 0);
  if (total <= 0) return 0;
  return (frameTimes.length * 1000) / total;
}

/**
 * 按 1 秒窗口分桶，返回每桶帧数（即每秒帧率）。
 * @param stamps 每帧的时间戳（ms，单调递增）
 * @param durationMs 采样总时长
 */
export function fpsBuckets(stamps: readonly number[], durationMs: number): number[] {
  const buckets = Math.max(1, Math.round(durationMs / 1000));
  const counts = new Array<number>(buckets).fill(0);
  if (stamps.length === 0) return counts;
  const t0 = stamps[0];
  for (let i = 0; i < stamps.length; i += 1) {
    const idx = Math.floor((stamps[i] - t0) / 1000);
    if (idx >= 0 && idx < buckets) counts[idx] += 1;
  }
  return counts;
}

/** 抖动率：相邻帧间隔的标准差 / 均值，越低越稳 */
export function frameJitter(frameTimes: readonly number[]): number {
  if (frameTimes.length < 2) return 0;
  const avg = mean(frameTimes);
  if (avg <= 0) return 0;
  let variance = 0;
  for (let i = 0; i < frameTimes.length; i += 1) {
    const d = frameTimes[i] - avg;
    variance += d * d;
  }
  variance /= frameTimes.length;
  return Math.sqrt(variance) / avg;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
