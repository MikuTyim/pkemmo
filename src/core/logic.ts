import {
  DAILY_EXP_CAP,
  DAILY_GOAL_EXP,
  EXP_CURVE,
  GOAL_PICK_COUNT,
  MOOD_MAX,
  REWARD_POOL,
  RHYTHM_HIT_CAP_BASE,
  RHYTHM_HIT_CAP_LV2,
  STAT_BASE_CAP,
  STAT_CAP_PER_LEVEL,
} from './constants.ts';
import { hashString, pickN } from './rng.ts';
import type { SaveData, Stats } from './save.ts';

export interface ExpGrant {
  requested: number;
  gained: number;
  capped: boolean;
  levels: number[];
  unlocks: number[];
  levelBefore: number;
}

export interface ActionReward {
  requested: number;
  gained: number;
  capped: boolean;
  levels: number[];
  unlocks: number[];
  statDeltas: Partial<Stats>;
  moodDelta: number;
  fullnessDelta: number;
  /** P-07：喂食加的羁绊（与 stats.bond 亲和不同） */
  bondDelta?: number;
  goalJustReached: boolean;
}

export function statCap(level: number): number {
  return STAT_BASE_CAP + (level - 1) * STAT_CAP_PER_LEVEL;
}

/** 当前等级升级所需共鸣值；满级返回 null */
export function expNeeded(level: number): number | null {
  if (level >= 10) return null;
  return EXP_CURVE[level - 1];
}

export function dailyExpLeft(data: SaveData): number {
  return Math.max(0, DAILY_EXP_CAP - data.dailyExp);
}

export function rhythmHitCap(level: number): number {
  return level >= 2 ? RHYTHM_HIT_CAP_LV2 : RHYTHM_HIT_CAP_BASE;
}

export function studyExp(pairs: number, remainMs: number): number {
  // 0 对不发奖；时间奖励只在凑齐四对且提前完成时给
  if (pairs <= 0) return 0;
  return 20 + 5 * pairs + (pairs >= 4 && remainMs > 10000 ? 5 : 0);
}

export function playExp(hits: number, level: number): number {
  return 15 + Math.min(hits, rhythmHitCap(level));
}

export function feedExp(fullness: number): number {
  return fullness >= 70 ? 6 : 12;
}

export function studyWit(pairs: number): number {
  if (pairs >= 4) return 3;
  if (pairs >= 3) return 2;
  if (pairs >= 2) return 1;
  return 0;
}

export function playVigor(hits: number): number {
  if (hits >= 15) return 2;
  if (hits >= 8) return 1;
  return 0;
}

/** 应用共鸣值：每日上限截断、连升多级 */
export function grantExp(data: SaveData, raw: number): ExpGrant {
  const requested = Math.max(0, Math.floor(raw));
  const gained = Math.min(requested, dailyExpLeft(data));
  const capped = gained < requested;
  const levelBefore = data.level;
  data.dailyExp += gained;
  data.exp += gained;

  const levels: number[] = [];
  while (data.level < 10) {
    const need = EXP_CURVE[data.level - 1];
    if (data.exp < need) break;
    data.exp -= need;
    data.level += 1;
    levels.push(data.level);
  }
  if (data.level >= 10) {
    data.exp = 0;
  }

  const unlocks: number[] = [];
  for (let lv = levelBefore + 1; lv <= data.level; lv++) {
    if ([2, 3, 4, 5, 7, 10].includes(lv)) unlocks.push(lv);
  }
  return { requested, gained, capped, levels, unlocks, levelBefore };
}

export function addStat(data: SaveData, key: keyof Stats, delta: number): number {
  if (delta <= 0) return 0;
  const cap = statCap(data.level);
  const before = data.stats[key];
  data.stats[key] = Math.min(cap, before + delta);
  return data.stats[key] - before;
}

export function addMood(data: SaveData, delta: number): number {
  if (delta <= 0) return 0;
  const needs = data.creature.needs;
  const before = needs.mood;
  needs.mood = Math.min(MOOD_MAX, before + delta);
  return needs.mood - before;
}

export function goalCandidates(day: string, seed: number): string[] {
  return pickN(REWARD_POOL, GOAL_PICK_COUNT, hashString(`${day}:${seed}:goal`));
}

export function isGoalReady(data: SaveData): boolean {
  return !data.goalClaimed && data.dailyExp >= DAILY_GOAL_EXP;
}

/** 外观解锁状态 */
export function unlockState(level: number) {
  return {
    playCap: level >= 2,
    accent: level >= 3,
    crown: level >= 4,
    form2: level >= 5,
    back: level >= 7,
    form3: level >= 10,
  };
}

export function formStage(level: number): 0 | 1 | 2 {
  if (level >= 10) return 2;
  if (level >= 5) return 1;
  return 0;
}
