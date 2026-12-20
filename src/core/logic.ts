import {
  DAILY_EXP_CAP,
  DAILY_GOAL_EXP,
  EXP_CURVE,
  GOAL_PICK_COUNT,
  MOOD_MAX,
  NEEDS_DECAY_HOURLY,
  REWARD_POOL,
  RHYTHM_HIT_CAP_BASE,
  RHYTHM_HIT_CAP_LV2,
  STAT_BASE_CAP,
  STAT_CAP_PER_LEVEL,
} from './constants.ts';
import { hashString, pickN } from './rng.ts';
import type { Needs, SaveData, Stats } from './save.ts';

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
  /** W2-01 出口一：饱食倍率；<1 时结果面板注明 */
  factor?: number;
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
  // W2-06：0 对不发奖；完成 1~4 对落在 20~45，满对且剩 >10s 再 +10
  if (pairs <= 0) return 0;
  return 20 + 5 * (pairs - 1) + (pairs >= 4 && remainMs > 10000 ? 10 : 0);
}

export function playExp(hits: number, _level: number): number {
  // W2-06：0 命中不发奖；有命中 15 起，封顶 40
  return hits <= 0 ? 0 : Math.min(40, 15 + hits);
}

/** W2-01 属性衰减：按小时线性递减，只到 0 不锁玩法；返回是否有变化 */
export function decayNeeds(needs: Needs, ms: number): boolean {
  const hours = Math.max(0, ms) / 3_600_000;
  if (hours <= 0) return false;
  let changed = false;
  for (const key of ['fullness', 'mood', 'neat'] as const) {
    const next = Math.max(0, needs[key] - NEEDS_DECAY_HOURLY[key] * hours);
    if (next !== needs[key]) {
      needs[key] = next;
      changed = true;
    }
  }
  return changed;
}

/** W2-01 出口一：饱食→小游戏共鸣倍率（≥50 全额，20–49 九折，<20 七五折） */
export function fullnessFactor(fullness: number): number {
  return fullness >= 50 ? 1 : fullness >= 20 ? 0.9 : 0.75;
}

/** W2-01 出口三：整洁→互动收益倍率（≥70 全额，40–69 八五折，<40 七折） */
export function neatFactor(neat: number): number {
  return neat >= 70 ? 1 : neat >= 40 ? 0.85 : 0.7;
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
