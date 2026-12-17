// 基准结果的格式化：HUD 表格 / CSV / JSON 导出。

import { RENDERER_LABEL, type RendererKind } from '../core/types.ts';
import { THRESHOLDS, judge, type BenchResult } from './runner.ts';

export function fmt(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '--';
  return value.toFixed(digits);
}

export function resultRow(r: BenchResult): string[] {
  const v = judge(r);
  return [
    RENDERER_LABEL[r.renderer],
    `${fmt(r.fpsMean)} (${r.frames} 帧)`,
    `${fmt(r.fpsMin1s, 0)}${v.fps ? '' : ' ✗'}`,
    `${fmt(r.drawCallsAvg, 0)} / ${fmt(r.drawCallsMax, 0)}`,
    `${fmt(r.itemsAvg, 0)}`,
    r.memoryMeasured ? `${fmt(r.heapPeakMB, 0)}${v.memory ? '' : ' ✗'}` : '不可用',
    `${fmt(r.firstInteractiveMs, 0)}`,
    `${fmt(r.todSwitchAvgMs, 1)} / ${fmt(r.todSwitchMaxMs, 1)}`,
    v.pass ? '通过' : '不通过',
  ];
}

export const RESULT_HEADERS = [
  '渲染路径',
  '均值 FPS',
  '最低 FPS(1s)',
  'draw call 均/峰',
  '绘制条目',
  '峰值内存 MB',
  '首屏可交互 ms',
  '昼夜切换 ms 均/峰',
  '判定',
];

export function resultsToCsv(results: readonly BenchResult[]): string {
  const lines: string[] = [
    'renderer,dpr,fps_mean,fps_min_1s,fps_p1,frame_p95_ms,draw_calls_avg,draw_calls_max,items_avg,heap_peak_mb,first_interactive_ms,tod_switch_avg_ms,tod_switch_max_ms,verdict',
  ];
  for (const r of results) {
    const v = judge(r);
    lines.push(
      [
        r.renderer,
        r.dpr,
        fmt(r.fpsMean, 2),
        fmt(r.fpsMin1s, 2),
        fmt(r.fpsP1, 2),
        fmt(r.frameP95Ms, 2),
        fmt(r.drawCallsAvg, 1),
        r.drawCallsMax,
        fmt(r.itemsAvg, 1),
        r.memoryMeasured ? fmt(r.heapPeakMB, 1) : '',
        fmt(r.firstInteractiveMs, 1),
        fmt(r.todSwitchAvgMs, 2),
        fmt(r.todSwitchMaxMs, 2),
        v.pass ? 'PASS' : 'FAIL',
      ].join(','),
    );
  }
  return lines.join('\n');
}

export function thresholdText(): string {
  return `判定线：最低 1s 窗口 ≥ ${THRESHOLDS.fpsMin1s} fps、峰值 JS 堆 < ${THRESHOLDS.heapPeakMB} MB、首屏可交互 < ${THRESHOLDS.firstInteractiveMs} ms`;
}

export function rendererName(kind: RendererKind): string {
  return RENDERER_LABEL[kind];
}
