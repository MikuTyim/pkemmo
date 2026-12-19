/** S5 埋点：独立 localStorage key，不进存档；5 步漏斗 + 4 个计数，n=1 不出百分比 */
import { TELEMETRY_KEY } from './constants.ts';
import { browserStorage, type StorageLike } from './saveStore.ts';

export const FUNNEL = ['open', 'create', 'touch', 'action', 'order'] as const;
export type FunnelStep = (typeof FUNNEL)[number];
/** 4 个计数与对应事件同名：打开、点触、行动、委托领取 */
export type CounterId = Exclude<FunnelStep, 'create'>;

export interface TelemetryState {
  funnel: Partial<Record<FunnelStep, number>>;
  counts: Record<CounterId, number>;
}

/** 读独立 key；缺失或损坏一律按空档，不影响游玩 */
export function readTelemetry(storage: StorageLike | null = browserStorage()): TelemetryState {
  const state: TelemetryState = {
    funnel: {},
    counts: { open: 0, touch: 0, action: 0, order: 0 },
  };
  try {
    const raw = JSON.parse(storage?.getItem(TELEMETRY_KEY) ?? 'null') as Partial<TelemetryState> | null;
    for (const step of FUNNEL) {
      const at = raw?.funnel?.[step];
      if (typeof at === 'number') state.funnel[step] = at;
    }
    for (const id in state.counts) {
      const n = raw?.counts?.[id as CounterId];
      if (typeof n === 'number') state.counts[id as CounterId] = n;
    }
  } catch {
    // 坏数据按空档
  }
  return state;
}

/** 记一步：漏斗只留首次时间，计数每次 +1；写独立 key */
export function track(
  step: FunnelStep,
  storage: StorageLike | null = browserStorage(),
  now = Date.now()
): void {
  const state = readTelemetry(storage);
  state.funnel[step] ??= now;
  if (step !== 'create') state.counts[step] += 1;
  try {
    storage?.setItem(TELEMETRY_KEY, JSON.stringify(state));
  } catch {
    // 隐私模式不落盘
  }
}

export interface TelemetryRow {
  step: FunnelStep;
  /** 首次达成时间；未达成为 null */
  at: number | null;
}

export interface TelemetrySummary {
  /** 样本数：本机单档为 0／1 */
  n: number;
  funnel: TelemetryRow[];
  counts: Record<CounterId, number>;
  /** 转化率：本机 n=1，不出百分比 */
  pct: null;
}

/** debug 读口：5 步漏斗 + 4 计数；n=1 只给次数，不给百分比 */
export function telemetrySummary(
  storage: StorageLike | null = browserStorage()
): TelemetrySummary {
  const state = readTelemetry(storage);
  const funnel = FUNNEL.map((step) => ({ step, at: state.funnel[step] ?? null }));
  const n = funnel.some((row) => row.at !== null) ? 1 : 0;
  return { n, funnel, counts: state.counts, pct: null };
}
