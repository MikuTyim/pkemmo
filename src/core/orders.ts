/** 每日委托：池、可达过滤、进度与结算口径（服务端唯一来源） */
import {
  ADVENTURE_DAILY_LIMIT,
  FOOD_IDS,
  TOUCH_DAILY_LIMIT,
} from './constants.ts';
import { VISITOR_INTERACT_LIMIT } from './visitors.ts';
import { DAILY_GOAL_CATALOG } from '../data/content.ts';
import type { DailyGoalDef } from '../data/types.ts';
import type { SaveData } from './save.ts';
import { hashString, pickN } from './rng.ts';

/** 单笔委托固定 15 绒币；legacy 保底 30 + 委托 15 = 日总 45 上限 */
export const ORDER_COINS = 15;
export const ORDER_DAILY_COIN_CAP = 45;
/** 每日从可达集抽 3 条，选中 1 条后当日锁定 */
export const ORDER_OPTION_COUNT = 3;

export interface OrderOption {
  id: string;
  text: string;
  metric: string;
  target: number;
  progress: number;
  ready: boolean;
}

/** 委托定义按 id 查表；非 8 条池内的 id 一律视为非法 */
export function orderDef(id: string): DailyGoalDef | null {
  return DAILY_GOAL_CATALOG.find((row) => row.id === id) ?? null;
}

function foodTotal(data: SaveData): number {
  return FOOD_IDS.reduce((sum, id) => sum + (data.inventory[id] ?? 0), 0);
}

function journalToday(data: SaveData, tag: string): number {
  const prefix = `JN-${tag}-`;
  return data.journal.filter((entry) => entry.dayKey === data.dayKey && entry.id.startsWith(prefix))
    .length;
}

/** 当日进度：全部来自现有存档字段，不新增计数器 */
export function orderProgress(data: SaveData, metric: string): number {
  switch (metric) {
    case 'adventure':
      return data.adventure.dayKey === data.dayKey ? data.adventure.dailyCount : 0;
    case 'play':
      return journalToday(data, 'play');
    case 'study':
      return journalToday(data, 'study');
    case 'touch':
      return data.touch.counts.head;
    case 'placed':
      return data.homestead.placed.length;
    case 'brush':
      return data.touch.counts.brush;
    case 'visitor_interact':
      return data.visitors.current?.headCount ?? 0;
    case 'decorate_or_dress': {
      const worn = Object.values(data.wardrobe.slots).filter((id) => id !== null).length;
      return data.homestead.placed.length > 0 || worn > 0 || data.wardrobe.crown !== null ? 1 : 0;
    }
    default:
      return 0;
  }
}

/** 今日可达：动作入口存在且未触顶，避免抽出做不了的死单 */
export function orderReachable(data: SaveData, def: DailyGoalDef): boolean {
  switch (def.metric) {
    case 'adventure':
      return foodTotal(data) > 0 && data.adventure.dailyCount < ADVENTURE_DAILY_LIMIT;
    case 'touch':
      return data.touch.counts.head < TOUCH_DAILY_LIMIT.head;
    case 'brush':
      return data.touch.counts.brush < TOUCH_DAILY_LIMIT.brush;
    case 'visitor_interact':
      return !!data.visitors.current && data.visitors.current.headCount < VISITOR_INTERACT_LIMIT;
    case 'placed':
    case 'decorate_or_dress':
      return data.homestead.owned.length > 0 || data.homestead.placed.length > 0;
    case 'play':
    case 'study':
      return true;
    default:
      return false;
  }
}

/** 当日三选一：从可达集确定性抽取；可达不足 3 条时退回全池，保证选项数固定 */
export function orderOptions(
  data: SaveData,
  day = data.dayKey,
  seed = data.appearance.seed
): OrderOption[] {
  const reachable = DAILY_GOAL_CATALOG.filter((row) => orderReachable(data, row));
  const pool = reachable.length >= ORDER_OPTION_COUNT ? reachable : DAILY_GOAL_CATALOG;
  const ids = pickN(
    pool.map((row) => row.id),
    ORDER_OPTION_COUNT,
    hashString(`${day}:${seed}:order`)
  );
  return ids.map((id) => {
    const def = orderDef(id)!;
    const progress = orderProgress(data, def.metric);
    return {
      id,
      text: def.text,
      metric: def.metric,
      target: def.target,
      progress,
      ready: progress >= def.target,
    };
  });
}

/** 两个逻辑日键相差的自然日数；非法键返回 0，调用方按断层处理 */
export function orderDayGap(prev: string, next: string): number {
  const a = Date.parse(`${prev}T00:00:00Z`);
  const b = Date.parse(`${next}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

/** 连续天数：昨日完成则 +1，断层或首次从 1 起；委托连击不发币 */
export function nextOrderStreak(prev: number, continued: boolean): number {
  if (!continued) return 1;
  return Math.min(9999, Math.max(0, Math.round(prev)) + 1);
}
