// 基准结果的格式化：HUD 表格 / CSV / JSON 导出。
// FPS 列保留但标注「作废」，判定只看 draw call / 内存 / 首屏。

import { RENDERER_NAME } from '../core/types.ts';
import { THRESHOLDS, judge, type BenchResult } from './runner.ts';

export function fmt(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '--';
  return value.toFixed(digits);
}

export function resultRow(r: BenchResult): string[] {
  const v = judge(r);
  return [
    RENDERER_NAME,
    `${fmt(r.drawCallsAvg, 0)} / ${fmt(r.drawCallsMax, 0)}`,
    `${fmt(r.itemsAvg, 0)}`,
    r.memoryMeasured ? `${fmt(r.heapPeakMB, 0)}${v.memory ? '' : ' ✗'}` : '不可用',
    `${fmt(r.firstInteractiveMs, 0)}`,
    `${fmt(r.todSwitchAvgMs, 1)} / ${fmt(r.todSwitchMaxMs, 1)}`,
    `${fmt(r.fpsMean)}\u2009*\u2009${fmt(r.fpsMin1s, 0)}\u2009*`,
    v.pass ? '结构性通过' : '不通过',
  ];
}

export const RESULT_HEADERS = [
  '渲染路径',
  'draw call 均/峰',
  '绘制条目/帧',
  '峰值内存 MB',
  '首屏可交互 ms',
  '昼夜切换 ms 均/峰',
  'FPS 均/最低（作废）',
  'G1-b 判定',
];

export function resultsToCsv(results: readonly BenchResult[]): string {
  const lines: string[] = [
    'renderer,dpr,draw_calls_avg,draw_calls_max,items_avg,heap_peak_mb,first_interactive_ms,tod_switch_avg_ms,tod_switch_max_ms,fps_mean,fps_min_1s,fps_void,verdict',
  ];
  for (const r of results) {
    const v = judge(r);
    lines.push(
      [
        r.renderer,
        r.dpr,
        fmt(r.drawCallsAvg, 1),
        r.drawCallsMax,
        fmt(r.itemsAvg, 1),
        r.memoryMeasured ? fmt(r.heapPeakMB, 1) : '',
        fmt(r.firstInteractiveMs, 1),
        fmt(r.todSwitchAvgMs, 2),
        fmt(r.todSwitchMaxMs, 2),
        fmt(r.fpsMean, 2),
        fmt(r.fpsMin1s, 2),
        '1',
        v.pass ? 'PASS' : 'FAIL',
      ].join(','),
    );
  }
  return lines.join('\n');
}

export function thresholdText(): string {
  return `判定线：draw call ≤ ${THRESHOLDS.structuralDrawCalls}、峰值 JS 堆 < ${THRESHOLDS.heapPeakMB} MB、首屏 < ${THRESHOLDS.firstInteractiveMs} ms；FPS 项作废`;
}
