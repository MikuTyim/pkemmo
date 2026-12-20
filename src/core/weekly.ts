/**
 * W4-03 周循环：周一 06:00 换周。
 * 每周 2 位指定访客 + 周签（50 绒币或限定花纹）+ 周报数字，全部按存档派生，不联网。
 */
import { VISITOR_CATALOG } from '../data/content.ts';
import { PATTERN_CATALOG } from '../data/wardrobe.ts';
import { hashString } from './rng.ts';
import { dayKey } from './time.ts';

export interface WeekState {
  /** 周键：当周周一的日期（YYYY-MM-DD） */
  key: string;
  /** 本周周签是否已领 */
  signed: boolean;
  /** 本周已到访的指定访客 id（每周两位必到的进度） */
  visits: string[];
}

export const WEEK_SIGN_COINS = 50;
const DAY = 86_400_000;

/**
 * 先取本地 06:00 逻辑日（与 dayKey / D() 同源），再回推当周周一。
 * 周一 05:59 仍算上周（逻辑日为周日），06:00 起进入新周。
 */
export function weekKey(now: number): string {
  const [year, month, day] = dayKey(now).split('-').map(Number);
  const noon = Date.UTC(year, month - 1, day);
  const weekday = new Date(noon).getUTCDay() || 7;
  return new Date(noon - (weekday - 1) * DAY).toISOString().slice(0, 10);
}

/** 每周 2 位指定访客：按周键定序，两位不重复 */
export function weeklyGuests(key: string): string[] {
  const ids = VISITOR_CATALOG.map((item) => item.id);
  const first = hashString(`week-a:${key}`) % ids.length;
  const second = (first + 1 + (hashString(`week-b:${key}`) % (ids.length - 1))) % ids.length;
  return [ids[first], ids[second]];
}

/** 周签：单周绒币、双周限定花纹；花纹已入手时回退 50 绒币 */
export function weekSign(key: string): { patternId: string; coins: boolean } {
  const patternId = PATTERN_CATALOG[hashString(`sign:${key}`) % PATTERN_CATALOG.length]?.id ?? '';
  return { patternId, coins: hashString(`sign-kind:${key}`) % 2 === 0 };
}
