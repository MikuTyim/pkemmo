/** S5 埋点：独立 localStorage key，不进存档；V3.2 六条漏斗 + 活跃日，可算 D1/D7 */
import { TELEMETRY_KEY } from './constants.ts';
import { browserStorage, type StorageLike } from './saveStore.ts';
import { dayKey } from './time.ts';

export const FUNNEL = [
  'open',
  'create',
  'shop',
  'feed',
  'minigame',
  'adventure',
  'level',
  'touch',
  'action',
  'order',
] as const;
export type FunnelStep = (typeof FUNNEL)[number];
/** 除创建外的步骤都带次数计数；创建是标记型漏斗 */
export type CounterId = Exclude<FunnelStep, 'create'>;
const COUNTERS: CounterId[] = FUNNEL.filter((step): step is CounterId => step !== 'create');

export interface TelemetryState {
  funnel: Partial<Record<FunnelStep, number>>;
  counts: Record<CounterId, number>;
  /** 活跃日：dayKey → 事件数；首日为第 1 天，用于 D1/D7 */
  days: Record<string, number>;
  /** V3.2 §8.8 事件环形缓冲，最多 200 条 */
  events: TelemetryEvent[];
}

/** V3.2 §8.8：20 个事件名，导出字段与表一致 */
export const EVENT_NAMES =
  'session_start screen_view onboarding_step action_result minigame_end goal_claim order_claim guest_roll guest_photo adventure_claim craft shop_buy level_up cap_hit food_zero blocked_click offline_summary export quit_point error_boundary'.split(
    ' '
  );
export type EventName = string;
export interface TelemetryEvent {
  /** 时间戳 */
  t: number;
  /** 事件名 */
  n: string;
  /** 关键参数，可为空 */
  d?: string;
}

const EVENT_CAP = 200;

function emptyCounts(): Record<CounterId, number> {
  const counts = {} as Record<CounterId, number>;
  for (const id of COUNTERS) counts[id] = 0;
  return counts;
}

/** 读独立 key；缺失或损坏一律按空档，不影响游玩 */
export function readTelemetry(storage: StorageLike | null = browserStorage()): TelemetryState {
  const state: TelemetryState = {
    funnel: {},
    counts: emptyCounts(),
    days: {},
    events: [],
  };
  try {
    const raw = JSON.parse(storage?.getItem(TELEMETRY_KEY) ?? 'null') as Partial<TelemetryState> | null;
    for (const step of FUNNEL) {
      const at = raw?.funnel?.[step];
      if (typeof at === 'number') state.funnel[step] = at;
    }
    for (const id of COUNTERS) {
      const n = raw?.counts?.[id];
      if (typeof n === 'number') state.counts[id] = n;
    }
    for (const [key, n] of Object.entries(raw?.days ?? {})) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && typeof n === 'number') state.days[key] = n;
    }
    for (const row of Array.isArray(raw?.events) ? raw.events : []) {
      if (
        typeof row === 'object' &&
        row !== null &&
        typeof row.t === 'number' &&
        typeof row.n === 'string' &&
        EVENT_NAMES.includes(row.n)
      ) {
        state.events.push({
          t: row.t,
          n: row.n,
          ...(typeof row.d === 'string' ? { d: row.d } : {}),
        });
      }
    }
    state.events = state.events.slice(-EVENT_CAP);
  } catch {
    // 坏数据按空档
  }
  return state;
}

/** 记一步：漏斗只留首次时间，计数每次 +1，活跃日累加；写独立 key */
export function track(
  step: FunnelStep,
  storage: StorageLike | null = browserStorage(),
  now = Date.now()
): void {
  const state = readTelemetry(storage);
  state.funnel[step] ??= now;
  if (step !== 'create') state.counts[step] += 1;
  const key = dayKey(now);
  state.days[key] = (state.days[key] ?? 0) + 1;
  writeTelemetry(state, storage);
}

/** V3.2 §8.8：显式事件（屏幕、导出、合影等），环形缓冲封顶 200 条 */
export function logEvent(
  name: string,
  detail = '',
  storage: StorageLike | null = browserStorage(),
  now = Date.now()
): void {
  const state = readTelemetry(storage);
  pushEvent(state, name, detail, now);
  writeTelemetry(state, storage);
}

function pushEvent(state: TelemetryState, name: string, detail: string, now: number): void {
  state.events.push(detail ? { t: now, n: name, d: detail } : { t: now, n: name });
  if (state.events.length > EVENT_CAP) state.events.splice(0, state.events.length - EVENT_CAP);
}

function writeTelemetry(state: TelemetryState, storage: StorageLike | null): void {
  try {
    storage?.setItem(TELEMETRY_KEY, JSON.stringify(state));
  } catch {
    // 隐私模式不落盘
  }
}

/** 设置页导出：funnel / counts / days / events 一份 JSON，不发网络请求 */
export function telemetryExport(storage: StorageLike | null = browserStorage()): string {
  const state = readTelemetry(storage);
  return JSON.stringify({
    funnel: state.funnel,
    counts: state.counts,
    days: state.days,
    events: state.events,
  });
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
  /** 活跃日键，升序；首日 = 安装日 */
  days: string[];
  /** 次日回访（安装日 +1） */
  d1: boolean;
  /** 第 7 日回访（安装日 +6） */
  d7: boolean;
  /** 转化率：本机 n=1，不出百分比 */
  pct: null;
}

/** 活跃日是否覆盖首日 +offset 天 */
function retained(days: string[], offset: number): boolean {
  if (days.length === 0) return false;
  const at = Date.parse(`${days[0]}T00:00:00Z`) + offset * 86_400_000;
  return days.includes(new Date(at).toISOString().slice(0, 10));
}

/** debug 读口：10 步漏斗 + 计数 + 活跃日 D1/D7；n=1 只给次数，不给百分比 */
export function telemetrySummary(
  storage: StorageLike | null = browserStorage()
): TelemetrySummary {
  const state = readTelemetry(storage);
  const funnel = FUNNEL.map((step) => ({ step, at: state.funnel[step] ?? null }));
  const n = funnel.some((row) => row.at !== null) ? 1 : 0;
  const days = Object.keys(state.days).sort();
  return {
    n,
    funnel,
    counts: state.counts,
    days,
    d1: retained(days, 1),
    d7: retained(days, 6),
    pct: null,
  };
}
