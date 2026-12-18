import {
  CLOCK_ROLLBACK_TOLERANCE_MS,
  COINS_GOAL_REWARD,
  FEED_DAILY_LIMIT,
  FULLNESS_FEED,
  FULLNESS_MAX,
} from './constants.ts';
import {
  addMood,
  addStat,
  feedExp,
  goalCandidates,
  grantExp,
  isGoalReady,
  playExp,
  playVigor,
  studyExp,
  studyWit,
  type ActionReward,
} from './logic.ts';
import type { ActionId, SaveData, Stats } from './save.ts';
import { dayKey } from './time.ts';

export type BlockReason = 'locked' | 'feedLimit' | 'full';
export interface ActionCheck {
  ok: boolean;
  reason?: BlockReason;
}

export type PersistFn = (data: SaveData, now: number) => void;

export class Store {
  data: SaveData;
  locked = false;
  private listeners = new Set<() => void>();
  private lastSaveAt = 0;
  private persistFn: PersistFn;

  constructor(data: SaveData, now = Date.now(), persist?: PersistFn) {
    this.data = data;
    this.persistFn = persist ?? (() => undefined);
    this.locked = now < data.lastSeenAt - CLOCK_ROLLBACK_TOLERANCE_MS;
    if (!this.locked) {
      const rolled = this.rolloverIfNeeded(now);
      this.lastSaveAt = now;
      if (rolled) this.persist(now);
    }
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(): void {
    for (const fn of this.listeners) fn();
  }

  persist(now = Date.now()): void {
    this.data.lastSeenAt = now;
    this.lastSaveAt = now;
    this.persistFn(this.data, now);
  }

  /** 跨天检查（本地 06:00 边界）。V3 不再重置 AP 与冷却。 */
  rolloverIfNeeded(now: number): boolean {
    const key = dayKey(now);
    if (key === this.data.dayKey) return false;
    this.data.dayKey = key;
    this.data.feedCount = 0;
    this.data.dailyExp = 0;
    this.data.goalClaimed = false;
    this.data.goalPicked = null;
    return true;
  }

  tick(now = Date.now()): void {
    if (now < this.data.lastSeenAt - CLOCK_ROLLBACK_TOLERANCE_MS) {
      if (!this.locked) {
        this.locked = true;
        this.emit();
      }
      return;
    }
    if (this.locked) {
      this.locked = false;
      this.emit();
    }
    if (this.rolloverIfNeeded(now)) {
      this.persist(now);
      this.emit();
      return;
    }
    if (now - this.lastSaveAt > 5000) {
      this.persist(now);
    }
  }

  get goalCandidates(): string[] {
    return goalCandidates(this.data.dayKey, this.data.appearance.seed);
  }

  canAct(id: ActionId, _now = Date.now()): ActionCheck {
    if (this.locked) return { ok: false, reason: 'locked' };
    if (id === 'feed') {
      if (this.data.feedCount >= FEED_DAILY_LIMIT) return { ok: false, reason: 'feedLimit' };
      if (this.data.creature.needs.fullness >= FULLNESS_MAX) return { ok: false, reason: 'full' };
    }
    return { ok: true };
  }

  beginAction(id: ActionId, now = Date.now()): ActionCheck {
    const check = this.canAct(id, now);
    if (!check.ok) return check;
    this.persist(now);
    this.emit();
    return check;
  }

  private award(
    raw: number,
    statGains: Partial<Record<keyof Stats, number>>,
    moodDelta: number,
    now: number
  ): ActionReward {
    const grant = grantExp(this.data, raw);
    const statDeltas: Partial<Stats> = {};
    (Object.keys(statGains) as (keyof Stats)[]).forEach((key) => {
      const actual = addStat(this.data, key, statGains[key] ?? 0);
      if (actual > 0) statDeltas[key] = actual;
    });
    const moodActual = addMood(this.data, moodDelta);
    const goalJustReached = isGoalReady(this.data);
    this.persist(now);
    this.emit();
    return {
      requested: grant.requested,
      gained: grant.gained,
      capped: grant.capped,
      levels: grant.levels,
      unlocks: grant.unlocks,
      statDeltas,
      moodDelta: moodActual,
      fullnessDelta: 0,
      goalJustReached,
    };
  }

  finishStudy(pairs: number, remainMs: number, now = Date.now()): ActionReward {
    const safePairs = Math.max(0, Math.min(4, Math.round(pairs)));
    const raw = studyExp(safePairs, remainMs);
    return this.award(raw, { wit: studyWit(safePairs) }, 5, now);
  }

  finishPlay(hits: number, now = Date.now()): ActionReward {
    const safeHits = Math.max(0, Math.round(hits));
    const raw = playExp(safeHits, this.data.level);
    return this.award(raw, { vigor: playVigor(safeHits) }, 10, now);
  }

  finishFeed(now = Date.now()): ActionReward {
    const needs = this.data.creature.needs;
    const raw = feedExp(needs.fullness);
    needs.fullness = Math.min(FULLNESS_MAX, needs.fullness + FULLNESS_FEED);
    this.data.feedCount = Math.min(FEED_DAILY_LIMIT, this.data.feedCount + 1);
    const reward = this.award(raw, { bond: 1 }, 8, now);
    reward.fullnessDelta = FULLNESS_FEED;
    this.persist(now);
    return reward;
  }

  claimGoal(id: string, now = Date.now()): boolean {
    if (!isGoalReady(this.data)) return false;
    if (!this.goalCandidates.includes(id)) return false;
    this.data.goalClaimed = true;
    this.data.goalPicked = id;
    if (!this.data.collection.includes(id)) this.data.collection.push(id);
    if (!this.data.codex.mementos.includes(id)) this.data.codex.mementos.push(id);
    this.grantCoins(COINS_GOAL_REWARD);
    this.persist(now);
    this.emit();
    return true;
  }

  /** 绒币产出统一入口；V3 不接真实付费 */
  grantCoins(amount: number): void {
    const gain = Math.max(0, Math.round(amount));
    if (gain === 0) return;
    this.data.wallet.coins += gain;
    this.data.wallet.earnedTotal += gain;
  }

  setCrown(index: number): void {
    if (this.data.level < 4) return;
    this.data.appearance.crown = Math.max(0, Math.min(2, Math.round(index)));
    this.persist();
    this.emit();
  }

  setBack(index: number): void {
    if (this.data.level < 7) return;
    this.data.appearance.back = Math.max(0, Math.min(1, Math.round(index)));
    this.persist();
    this.emit();
  }
}
