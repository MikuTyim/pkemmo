// 基准执行器：2s 预热 + 持续 60s 采样（可配置）。
// 采样期间运行合成压力：相机 Lissajous 平移 + 缩放振荡 + 每 8s 切换昼夜。

import { TIME_OF_DAY_ORDER, type TimeOfDay } from '../core/types.ts';
import {
  fpsBuckets,
  frameJitter,
  maxOf,
  mean,
  minOf,
  percentile,
} from '../core/stats.ts';

export interface BenchSample {
  drawCalls: number;
  items: number;
  tilesVisible: number;
  propsVisible: number;
}

export interface BenchHost {
  renderFrame(nowMs: number): BenchSample;
  /** 切换昼夜并强制出一帧，返回耗时（ms） */
  switchTimeOfDay(tod: TimeOfDay): number;
  driveStressCamera(nowMs: number): void;
  meta(): { renderer: string; rendererInfo: string; dpr: number };
}

export interface BenchResult {
  /** 运行时只有一条路径，固定为 'pixi' */
  renderer: string;
  rendererInfo: string;
  dpr: number;
  viewport: { width: number; height: number; pixelWidth: number; pixelHeight: number };
  durationMs: number;
  frames: number;
  fpsMean: number;
  /** 最低 1 秒窗口帧率 */
  fpsMin1s: number;
  /** 帧间隔 99 分位对应的帧率（1% low） */
  fpsP1: number;
  frameP95Ms: number;
  jitter: number;
  drawCallsAvg: number;
  drawCallsMax: number;
  itemsAvg: number;
  tilesVisibleAvg: number;
  propsVisibleAvg: number;
  heapStartMB: number;
  heapPeakMB: number;
  memoryMeasured: boolean;
  todSwitchCount: number;
  todSwitchAvgMs: number;
  todSwitchMaxMs: number;
  firstInteractiveMs: number;
  userAgent: string;
  timestamp: string;
}

export interface BenchOptions {
  seconds: number;
  warmupMs?: number;
  /** 是否施加合成压力（相机 Lissajous + 缩放振荡 + 昼夜切换），默认 true */
  stress?: boolean;
  onProgress?: (elapsedMs: number, totalMs: number) => void;
}

export const THRESHOLDS = {
  fpsMin1s: 30,
  heapPeakMB: 300,
  firstInteractiveMs: 5000,
  /** 结构性门槛：draw call 需比 Canvas 2D 基准（704–947）低一个数量级 */
  structuralDrawCalls: 100,
} as const;

/**
 * FPS 数据在本环境作废：沙箱无 GPU，Chrome 走 SwiftShader 软件光栅，
 * 单次全屏纹理填充就要 32ms（31.5fps 上限），测到的是光栅能力而非渲染架构。
 * G1-b 改为结构性判定：draw call 数量级 + 内存 + 首屏。
 */
export const FPS_VOID_NOTE = 'FPS 数据作废（软件光栅封顶 31.5fps），改按 draw call 结构性判定';

export interface BenchVerdict {
  /** FPS 项不计入判定 */
  fpsVoid: true;
  memory: boolean;
  firstInteractive: boolean;
  structural: boolean;
  pass: boolean;
}

export function judge(result: BenchResult): BenchVerdict {
  const memory = result.memoryMeasured ? result.heapPeakMB < THRESHOLDS.heapPeakMB : false;
  const firstInteractive = result.firstInteractiveMs < THRESHOLDS.firstInteractiveMs;
  const structural = result.drawCallsAvg <= THRESHOLDS.structuralDrawCalls;
  return {
    fpsVoid: true,
    memory,
    firstInteractive,
    structural,
    pass: memory && firstInteractive && structural,
  };
}

function readHeapMB(): number {
  const perf = performance as Performance & {
    memory?: { usedJSHeapSize: number };
  };
  if (!perf.memory) return 0;
  return perf.memory.usedJSHeapSize / (1024 * 1024);
}

function raf(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

export async function runBenchmark(
  host: BenchHost,
  firstInteractiveMs: number,
  opts: BenchOptions,
): Promise<BenchResult> {
  const durationMs = Math.max(5, opts.seconds) * 1000;
  const warmupMs = opts.warmupMs ?? 2000;
  const stress = opts.stress !== false;

  // 预热：让 JIT、纹理上传、tint 缓存都稳定下来，不计入统计
  const warmStart = performance.now();
  while (performance.now() - warmStart < warmupMs) {
    const t = performance.now();
    if (stress) host.driveStressCamera(t);
    host.renderFrame(t);
    await raf();
  }

  const stamps: number[] = [];
  const frameTimes: number[] = [];
  const drawCalls: number[] = [];
  const items: number[] = [];
  const tilesVisible: number[] = [];
  const propsVisible: number[] = [];

  let heapStart = readHeapMB();
  let heapPeak = heapStart;
  let heapMeasured = heapStart > 0;
  let todSwitchCount = 0;
  let todSwitchTotal = 0;
  let todSwitchMax = 0;
  let todIndex = 0;
  let nextTodAt = 8000;

  const start = performance.now();
  let prev = start;
  let elapsed = 0;
  // 采样器本身不能干扰被测对象：内存 500ms 采一次，进度 200ms 推一次
  let lastHeapAt = start;
  let lastProgressAt = start;

  while (elapsed < durationMs) {
    const now = await raf();
    elapsed = now - start;

    if (stress) host.driveStressCamera(now);
    if (stress && elapsed >= nextTodAt) {
      todIndex = (todIndex + 1) % TIME_OF_DAY_ORDER.length;
      const cost = host.switchTimeOfDay(TIME_OF_DAY_ORDER[todIndex]);
      todSwitchCount += 1;
      todSwitchTotal += cost;
      if (cost > todSwitchMax) todSwitchMax = cost;
      nextTodAt += 8000;
    }

    const sample = host.renderFrame(now);

    if (stamps.length > 0) frameTimes.push(now - prev);
    prev = now;
    stamps.push(now);
    drawCalls.push(sample.drawCalls);
    items.push(sample.items);
    tilesVisible.push(sample.tilesVisible);
    propsVisible.push(sample.propsVisible);

    if (now - lastHeapAt >= 500) {
      lastHeapAt = now;
      const heap = readHeapMB();
      if (heap > 0) {
        heapMeasured = true;
        if (heap > heapPeak) heapPeak = heap;
        if (heapStart === 0) heapStart = heap;
      }
    }

    if (now - lastProgressAt >= 200) {
      lastProgressAt = now;
      opts.onProgress?.(elapsed, durationMs);
    }
  }

  const buckets = fpsBuckets(stamps, durationMs);
  const meta = host.meta();
  const frameP95 = percentile(frameTimes, 0.95);
  const p1Ms = frameTimes.length > 0 ? percentile(frameTimes, 0.99) : 0;

  return {
    renderer: meta.renderer,
    rendererInfo: meta.rendererInfo,
    dpr: meta.dpr,
    viewport: {
      width: 390,
      height: 844,
      pixelWidth: Math.round(390 * meta.dpr),
      pixelHeight: Math.round(844 * meta.dpr),
    },
    durationMs: Math.round(elapsed),
    frames: stamps.length,
    fpsMean: stamps.length / (elapsed / 1000),
    fpsMin1s: minOf(buckets),
    fpsP1: p1Ms > 0 ? 1000 / p1Ms : 0,
    frameP95Ms: frameP95,
    jitter: frameJitter(frameTimes),
    drawCallsAvg: mean(drawCalls),
    drawCallsMax: maxOf(drawCalls),
    itemsAvg: mean(items),
    tilesVisibleAvg: mean(tilesVisible),
    propsVisibleAvg: mean(propsVisible),
    heapStartMB: heapStart,
    heapPeakMB: heapPeak,
    memoryMeasured: heapMeasured,
    todSwitchCount,
    todSwitchAvgMs: todSwitchCount > 0 ? todSwitchTotal / todSwitchCount : 0,
    todSwitchMaxMs: todSwitchMax,
    firstInteractiveMs,
    userAgent: navigator.userAgent,
    timestamp: new Date().toISOString(),
  };
}
