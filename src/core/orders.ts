/** 每日委托：池、可达过滤、进度与结算口径（服务端唯一来源） */
import { ADVENTURE_DAILY_LIMIT, COINS_GOAL_REWARD, FOOD_IDS } from './constants.ts';
import { VISITOR_INTERACT_LIMIT } from './visitors.ts';
import { DAILY_GOAL_CATALOG } from '../data/content.ts';
import type { DailyGoalDef } from '../data/types.ts';
import type { SaveData } from './save.ts';
import { hashString, pickN } from './rng.ts';

/** V3.2 D6 / D-A-012：单笔基础 30 绒币；连签 ≥3 天 40、≥7 天 50；每天仍只结算 1 单 */
export const ORDER_COINS = 30;
export const ORDER_COINS_STREAK_3 = 40;
export const ORDER_COINS_STREAK_7 = 50;
/** 单日委托封顶（连签 7 天） */
export const ORDER_DAILY_COIN_CAP = ORDER_COINS_STREAK_7;
/** D-A-012：单日绒币总上限 = legacy 纪念 30 + 委托封顶 50；原「日总 45」作废 */
export const ORDER_DAILY_TOTAL_CAP = COINS_GOAL_REWARD + ORDER_DAILY_COIN_CAP;

/** 连签档位：今日完成后 streak 已是含今天的天数 */
export function orderCoinsFor(streak: number): number {
  return streak >= 7 ? ORDER_COINS_STREAK_7 : streak >= 3 ? ORDER_COINS_STREAK_3 : ORDER_COINS;
}

export interface OrderOption {
  id: string;
  progress: number;
}

/** 委托定义按 id 查表；非 8 条池内的 id 一律视为非法 */
export function orderDef(id: string): DailyGoalDef | undefined {
  return DAILY_GOAL_CATALOG.find((row) => row.id === id);
}

function journalToday(data: SaveData, tag: string): number {
  return data.journal.filter(
    (entry) => entry.dayKey === data.dayKey && entry.id.startsWith(`JN-${tag}-`)
  ).length;
}

const placed = (data: SaveData): number => data.homestead.placed.length;

const PROGRESS: Record<string, (data: SaveData) => number> = {
  adventure: (d) => d.adventure.dailyCount,
  play: (d) => journalToday(d, 'play'),
  study: (d) => journalToday(d, 'study'),
  touch: (d) => d.touch.counts.head,
  placed,
  brush: (d) => d.touch.counts.brush,
  visitor_interact: (d) => d.visitors.current?.headCount ?? 0,
  decorate_or_dress: placed,
};

/** 当日进度：全部来自现有存档字段，不新增计数器 */
export function orderProgress(data: SaveData, metric: string): number {
  return PROGRESS[metric]?.(data) ?? 0;
}

/** 今日可达：已完成或动作入口存在，避免抽出做不了的死单 */
export function orderReachable(data: SaveData, def: DailyGoalDef): boolean {
  if (orderProgress(data, def.metric) >= def.target) return true;
  switch (def.metric) {
    case 'adventure':
      return (
        data.adventure.dailyCount < ADVENTURE_DAILY_LIMIT &&
        !!FOOD_IDS.find((id) => data.inventory[id])
      );
    case 'visitor_interact':
      return (
        (data.visitors.current?.headCount ?? VISITOR_INTERACT_LIMIT) < VISITOR_INTERACT_LIMIT
      );
    case 'placed':
    case 'decorate_or_dress':
      return data.homestead.owned.length + data.homestead.placed.length > 0;
    default:
      return true;
  }
}

/** 当日三选一：从可达集确定性抽取；硬过滤未解锁项后不足 3 条时从同池补齐 */
export function orderOptions(data: SaveData): OrderOption[] {
  const hasFurniture = data.homestead.owned.length + data.homestead.placed.length > 0;
  const allowed = DAILY_GOAL_CATALOG.filter(
    (row) =>
      (data.level >= 3 || row.metric !== 'adventure') &&
      (hasFurniture || row.metric !== 'placed')
  );
  const reachable = allowed.filter((row) => orderReachable(data, row));
  const pool = reachable.length >= 3 ? reachable : allowed;
  return pickN(
    pool.map((row) => row.id),
    3,
    hashString(data.dayKey + data.appearance.seed + ':order')
  ).map((id) => ({ id, progress: orderProgress(data, orderDef(id)!.metric) }));
}
