import {
  ADVENTURE_DAILY_LIMIT,
  CLOCK_ROLLBACK_TOLERANCE_MS,
  COINS_GOAL_REWARD,
  FEED_DAILY_LIMIT,
  FOOD_IDS,
  FOOD_STOCK_DAILY,
  FULLNESS_MAX,
  TOUCH_ANTISPAM_LIMIT,
  TOUCH_ANTISPAM_MS,
  TOUCH_ANTISPAM_WINDOW_MS,
  TOUCH_BRUSH_MOOD,
  TOUCH_BRUSH_NEAT,
  TOUCH_COOLDOWN_MS,
  TOUCH_DAILY_LIMIT,
  TOUCH_FEED_BOND,
  TOUCH_FEED_BOND_FAV,
  TOUCH_FEED_FULLNESS,
  TOUCH_FEED_RESONANCE,
  TOUCH_HEAD_BOND,
  TOUCH_HEAD_MOOD,
  TOUCH_TEASE_MOOD,
  TOUCH_TEASE_RESONANCE,
  PURCHASE_LOG_LIMIT,
  type SlotId,
} from './constants.ts';
import {
  DYE_IDS,
  DYE_PRICE,
  PART_CATALOG,
  PATTERN_CATALOG,
  PATTERN_PRICE,
} from '../data/wardrobe.ts';
import {
  adventureRisk,
  applyOfflinePlan,
  buildOfflinePlan,
  buildSettlement,
  computeOfflineSlices,
  findTier,
  resolveReturnAt,
  rollAdventureEvents,
  tierLock,
  type OfflineSlices,
} from './adventure.ts';
import {
  addMood,
  addStat,
  goalCandidates,
  grantExp,
  isGoalReady,
  playExp,
  playVigor,
  studyExp,
  studyWit,
  type ActionReward,
} from './logic.ts';
import type {
  ActionId,
  AdventureActive,
  AdventurePending,
  JournalEntry,
  OfflineEvent,
  SaveData,
  Stats,
  TouchKind,
} from './save.ts';
import { createSeed, hashString } from './rng.ts';
import { dayKey } from './time.ts';
import { ROSTER, type RosterEntry } from '../data/roster.ts';

export type BlockReason = 'locked' | 'feedLimit' | 'away' | 'noFood';
export interface ActionCheck {
  ok: boolean;
  reason?: BlockReason;
}

export type PersistFn = (data: SaveData, now: number) => void;

const TOUCH_LINES: Record<'head' | 'tease' | 'brush', string[]> = {
  head: ['D-01', 'D-02', 'D-03', 'D-04', 'D-05', 'D-06'],
  tease: ['D-21', 'D-22', 'D-23', 'D-24', 'D-25'],
  brush: ['D-26', 'D-27', 'D-28', 'D-29'],
};

function randomLine(ids: string[]): string {
  return ids[Math.floor(Math.random() * ids.length)];
}

export type TouchReason = 'ok' | 'cooldown' | 'exhausted' | 'antispam' | 'away' | 'locked';

export interface TouchResult {
  kind: TouchKind;
  applied: boolean;
  reason: TouchReason;
  lineId: string;
  mood: number;
  fullness: number;
  neat: number;
  bond: number;
  resonance: number;
  levels: number[];
  capped: boolean;
}

export interface DispatchCheck {
  ok: boolean;
  reason?: 'locked' | 'away' | 'pending' | 'dailyLimit' | 'tier' | 'noFood';
}

export interface BootSettlement {
  adventure: AdventurePending | null;
  offline: OfflineEvent[];
  slices: OfflineSlices;
}

export interface AdventureClaimResult {
  pending: AdventurePending;
  resonanceGained: number;
  capped: boolean;
  rareId: string | null;
  levels: number[];
}

export type BuyResult =
  | { ok: true; free: boolean }
  | { ok: false; reason: 'missing' | 'owned' | 'coins' };

export class Store {
  data: SaveData;
  locked = false;
  private listeners = new Set<() => void>();
  private lastSaveAt = 0;
  private persistFn: PersistFn;
  private persistImmediateFn: PersistFn;
  /** 10 秒防刷滚动窗口只放内存；antiSpamUntil 会写存档 */
  private hitTimes: number[] = [];

  constructor(
    data: SaveData,
    now = Date.now(),
    persist?: PersistFn,
    persistImmediate?: PersistFn
  ) {
    this.data = data;
    this.persistFn = persist ?? (() => undefined);
    this.persistImmediateFn = persistImmediate ?? this.persistFn;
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

  /** 关键时点（点触计数、派遣、归来、领取）立即落盘，不等 1 秒防抖 */
  persistImmediate(now = Date.now()): void {
    this.data.lastSeenAt = now;
    this.lastSaveAt = now;
    this.persistImmediateFn(this.data, now);
  }

  /** 跨天检查（本地 06:00 边界）：重置点触次数、防刷与远行次数，补足口粮 */
  rolloverIfNeeded(now: number): boolean {
    const key = dayKey(now);
    let changed = false;
    if (key !== this.data.dayKey) {
      this.data.dayKey = key;
      this.data.feedCount = 0;
      this.data.dailyExp = 0;
      this.data.goalClaimed = false;
      this.data.goalPicked = null;
      changed = true;
    }

    const touch = this.data.touch;
    if (touch.dayKey !== key) {
      touch.dayKey = key;
      touch.counts = { head: 0, tease: 0, feed: 0, brush: 0, chat: 0, photo: 0 };
      touch.lastAt = { head: 0, tease: 0, brush: 0 };
      touch.antiSpamUntil = 0;
      this.hitTimes = [];
      changed = true;
    }

    const adventure = this.data.adventure;
    if (adventure.dayKey !== key) {
      adventure.dayKey = key;
      adventure.dailyCount = 0;
      adventure.remoteTouchDayKey = key;
      adventure.remoteTouchUsed = false;
      changed = true;
    }

    if (changed) {
      for (const id of FOOD_IDS) {
        const current = this.data.inventory[id] ?? 0;
        if (current < FOOD_STOCK_DAILY) this.data.inventory[id] = FOOD_STOCK_DAILY;
      }
    }
    return changed;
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

  isAway(now = Date.now()): boolean {
    const active = this.data.adventure.active;
    return !!active && !active.completed && now < active.returnAt;
  }

  canAct(id: ActionId, now = Date.now()): ActionCheck {
    if (this.locked) return { ok: false, reason: 'locked' };
    if (this.isAway(now)) return { ok: false, reason: 'away' };
    if (id === 'feed') {
      if (this.data.feedCount >= FEED_DAILY_LIMIT) return { ok: false, reason: 'feedLimit' };
      if (this.foodTotal() <= 0) return { ok: false, reason: 'noFood' };
    }
    return { ok: true };
  }

  foodTotal(): number {
    let total = 0;
    for (const id of FOOD_IDS) total += this.data.inventory[id] ?? 0;
    return total;
  }

  foodCount(id: string): number {
    return Math.max(0, this.data.inventory[id] ?? 0);
  }

  /** 挑一份数量最多、并列时优先非最爱的食物作为默认路粮 */
  defaultFood(): string | null {
    let best: string | null = null;
    let bestCount = 0;
    for (const id of FOOD_IDS) {
      const count = this.foodCount(id);
      if (count > bestCount) {
        best = id;
        bestCount = count;
      } else if (count === bestCount && count > 0 && best !== null) {
        if (best === this.data.creature.prefs.foodId && id !== this.data.creature.prefs.foodId) {
          best = id;
        }
      }
    }
    return bestCount > 0 ? best : null;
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
    if (safePairs > 0) this.writeJournal('它把今天翻开的卡片都记住了。', 'study', now);
    return this.award(raw, { wit: studyWit(safePairs) }, 5, now);
  }

  finishPlay(hits: number, now = Date.now()): ActionReward {
    const safeHits = Math.max(0, Math.round(hits));
    const raw = playExp(safeHits, this.data.level);
    this.writeJournal('它跳得很高，落地时晃了一下。', 'play', now);
    return this.award(raw, { vigor: playVigor(safeHits) }, 10, now);
  }

  finishFeed(foodId: string, now = Date.now()): ActionReward | null {
    const check = this.canAct('feed', now);
    if (!check.ok) return null;
    if (this.foodCount(foodId) <= 0) return null;

    this.data.inventory[foodId] = Math.max(0, this.foodCount(foodId) - 1);
    const needs = this.data.creature.needs;
    const fullnessBefore = needs.fullness;
    needs.fullness = Math.min(FULLNESS_MAX, needs.fullness + TOUCH_FEED_FULLNESS);
    const fullnessDelta = needs.fullness - fullnessBefore;
    const bondGain =
      foodId === this.data.creature.prefs.foodId ? TOUCH_FEED_BOND_FAV : TOUCH_FEED_BOND;
    const bondBefore = this.data.creature.bond;
    this.data.creature.bond = Math.min(100, bondBefore + bondGain);
    const bondDelta = this.data.creature.bond - bondBefore;

    this.data.feedCount = Math.min(FEED_DAILY_LIMIT, this.data.feedCount + 1);
    this.data.touch.counts.feed = this.data.feedCount;
    this.data.touch.totalEffective += 1;
    this.writeJournal('它把碗舔得发亮。', 'feed', now);

    const grant = grantExp(this.data, TOUCH_FEED_RESONANCE);
    const goalJustReached = isGoalReady(this.data);
    this.persistImmediate(now);
    this.emit();
    return {
      requested: grant.requested,
      gained: grant.gained,
      capped: grant.capped,
      levels: grant.levels,
      unlocks: grant.unlocks,
      statDeltas: {},
      moodDelta: 0,
      fullnessDelta,
      bondDelta,
      goalJustReached,
    };
  }

  private addBond(delta: number): number {
    const before = this.data.creature.bond;
    this.data.creature.bond = Math.min(100, Math.max(0, before + delta));
    return this.data.creature.bond - before;
  }

  /** 记录一次命中点击，处理 10 秒滚动窗口防刷 */
  noteHit(now = Date.now()): 'ok' | 'antispam' | 'away' | 'locked' {
    if (this.locked) return 'locked';
    if (this.isAway(now)) return 'away';
    if (now < this.data.touch.antiSpamUntil) return 'antispam';
    this.hitTimes = this.hitTimes.filter((at) => now - at < TOUCH_ANTISPAM_WINDOW_MS);
    this.hitTimes.push(now);
    if (this.hitTimes.length > TOUCH_ANTISPAM_LIMIT) {
      this.data.touch.antiSpamUntil = now + TOUCH_ANTISPAM_MS;
      this.hitTimes = [];
      this.persistImmediate(now);
      this.emit();
      return 'antispam';
    }
    return 'ok';
  }

  touch(kind: TouchKind, now = Date.now()): TouchResult {
    const result: TouchResult = {
      kind,
      applied: false,
      reason: 'ok',
      lineId: '',
      mood: 0,
      fullness: 0,
      neat: 0,
      bond: 0,
      resonance: 0,
      levels: [],
      capped: false,
    };
    if (this.locked) {
      result.reason = 'locked';
      return result;
    }
    if (this.isAway(now)) {
      result.reason = 'away';
      return result;
    }
    if (kind === 'feed') {
      // 喂食由 App 走食物选择面板与 finishFeed，这里不直接结算
      return result;
    }
    const hit = this.noteHit(now);
    if (hit === 'antispam') {
      result.reason = 'antispam';
      result.lineId = 'D-31';
      return result;
    }
    if (hit === 'away') {
      result.reason = 'away';
      return result;
    }
    if (hit === 'locked') {
      result.reason = 'locked';
      return result;
    }

    const touch = this.data.touch;
    const lastAt = touch.lastAt[kind];
    const cooldown = TOUCH_COOLDOWN_MS[kind];
    if (lastAt > 0 && now - lastAt < cooldown) {
      result.reason = 'cooldown';
      result.lineId = 'D-30';
      return result;
    }

    const limit = TOUCH_DAILY_LIMIT[kind];
    if (touch.counts[kind] >= limit) {
      result.reason = 'exhausted';
      result.lineId = randomLine(TOUCH_LINES[kind]);
      return result;
    }

    if (kind === 'head') {
      result.mood = addMood(this.data, TOUCH_HEAD_MOOD);
      result.bond = this.addBond(TOUCH_HEAD_BOND);
    } else if (kind === 'tease') {
      result.mood = addMood(this.data, TOUCH_TEASE_MOOD);
      const grant = grantExp(this.data, TOUCH_TEASE_RESONANCE);
      result.resonance = grant.gained;
      result.capped = grant.capped;
      result.levels = grant.levels;
    } else {
      const needs = this.data.creature.needs;
      const before = needs.neat;
      needs.neat = Math.min(100, before + TOUCH_BRUSH_NEAT);
      result.neat = needs.neat - before;
      result.mood = addMood(this.data, TOUCH_BRUSH_MOOD);
    }

    touch.counts[kind] += 1;
    touch.lastAt[kind] = now;
    touch.totalEffective += 1;
    result.applied = true;
    result.lineId = randomLine(TOUCH_LINES[kind]);
    this.persistImmediate(now);
    this.emit();
    return result;
  }

  touchCount(kind: 'head' | 'tease' | 'brush'): number {
    return this.data.touch.counts[kind];
  }

  claimGoal(id: string, now = Date.now()): boolean {
    if (!isGoalReady(this.data)) return false;
    if (!this.goalCandidates.includes(id)) return false;
    this.data.goalClaimed = true;
    this.data.goalPicked = id;
    this.writeJournal('今天的约定完成了，它绕着院子走了一圈。', 'goal', now);
    if (!this.data.collection.includes(id)) this.data.collection.push(id);
    if (!this.data.codex.mementos.includes(id)) this.data.codex.mementos.push(id);
    this.grantCoins(COINS_GOAL_REWARD);
    this.persist(now);
    this.emit();
    return true;
  }

  /* ---------------- P-07 远行冒险 ---------------- */

  canDispatch(tierId: string, _now = Date.now()): DispatchCheck {
    if (this.locked) return { ok: false, reason: 'locked' };
    const adventure = this.data.adventure;
    if (adventure.pendingResult) return { ok: false, reason: 'pending' };
    if (adventure.active && !adventure.active.completed) return { ok: false, reason: 'away' };
    if (adventure.dailyCount >= ADVENTURE_DAILY_LIMIT) return { ok: false, reason: 'dailyLimit' };
    const tier = findTier(tierId);
    if (!tier || !tierLock(tier, this.data).ok) return { ok: false, reason: 'tier' };
    if (this.foodTotal() <= 0) return { ok: false, reason: 'noFood' };
    return { ok: true };
  }

  /** 派遣：扣 1 份路粮，生成 eventSeed 与风险快照，立即写档 */
  dispatchAdventure(
    tierId: string,
    foodId: string,
    now = Date.now(),
    seed = createSeed()
  ): AdventureActive | null {
    const check = this.canDispatch(tierId, now);
    if (!check.ok) return null;
    const tier = findTier(tierId);
    if (!tier || this.foodCount(foodId) <= 0) return null;

    this.data.inventory[foodId] = this.foodCount(foodId) - 1;
    const eventSeed = Math.max(1, seed >>> 0);
    const riskSnapshot = adventureRisk(tier, this.data.creature.needs);
    const events = rollAdventureEvents(tier, eventSeed, riskSnapshot);
    const active: AdventureActive = {
      tierId: tier.id,
      dispatchedAt: now,
      returnAt: resolveReturnAt(tier, now, events),
      eventSeed,
      events,
      riskSnapshot,
      foodId,
      recalled: false,
      completed: false,
    };
    this.data.adventure.active = active;
    this.data.adventure.dailyCount += 1;
    this.persistImmediate(now);
    this.emit();
    return active;
  }

  /** 到点归来：只生成待领取结果，不重复发奖 */
  checkAdventureReturn(now = Date.now()): AdventurePending | null {
    const adventure = this.data.adventure;
    const active = adventure.active;
    if (!active || active.completed || now < active.returnAt) return null;
    if (adventure.pendingResult) return null;
    const pending = buildSettlement(this.data, active, now);
    active.completed = true;
    adventure.pendingResult = pending;
    this.persistImmediate(now);
    this.emit();
    return pending;
  }

  /** 召回：按已走时长比例 ×0.5 结算，无事件加成与稀有掉落 */
  recallAdventure(now = Date.now()): AdventurePending | null {
    const adventure = this.data.adventure;
    const active = adventure.active;
    if (!active || active.completed || adventure.pendingResult) return null;
    const pending = buildSettlement(this.data, active, now, { recalled: true });
    active.recalled = true;
    active.completed = true;
    active.returnAt = now;
    adventure.pendingResult = pending;
    this.persistImmediate(now);
    this.emit();
    return pending;
  }

  /** 领取：背包、共鸣、图鉴原子写入；claimed 幂等，重复点击不重复发奖 */
  claimAdventure(now = Date.now()): AdventureClaimResult | null {
    const adventure = this.data.adventure;
    const pending = adventure.pendingResult;
    if (!pending || pending.claimed) return null;

    for (const [id, count] of Object.entries(pending.materialItems)) {
      this.data.inventory[id] = (this.data.inventory[id] ?? 0) + count;
    }
    for (const [id, count] of Object.entries(pending.ingredientItems)) {
      this.data.inventory[id] = (this.data.inventory[id] ?? 0) + count;
    }
    const totalResonance = pending.base.resonance + pending.bonus.resonance;
    const grant = grantExp(this.data, totalResonance);
    if (pending.rareId) {
      if (!this.data.collection.includes(pending.rareId)) this.data.collection.push(pending.rareId);
      if (!this.data.codex.mementos.includes(pending.rareId)) {
        this.data.codex.mementos.push(pending.rareId);
      }
    }
    if (!pending.recalled) adventure.totalCompleted += 1;
    this.writeJournal(
      pending.recalled
        ? '它被你提前接回来了，身上还带着外面的风。'
        : '它从外面回来了，带了一身风和一点东西。',
      'adventure',
      now
    );
    adventure.lastResultAt = now;
    pending.claimed = true;
    adventure.active = null;
    adventure.pendingResult = null;
    this.persistImmediate(now);
    this.emit();
    return {
      pending,
      resonanceGained: grant.gained,
      capped: grant.capped,
      rareId: pending.rareId,
      levels: grant.levels,
    };
  }

  adventureRemainingMs(now = Date.now()): number {
    const active = this.data.adventure.active;
    if (!active || active.completed) return 0;
    return Math.max(0, active.returnAt - now);
  }

  /** 远行中的远程点触：每天 1 次，无数值、不缩短时长 */
  remoteTouch(now = Date.now()): string | null {
    const adventure = this.data.adventure;
    if (!adventure.active || adventure.active.completed || now >= adventure.active.returnAt) {
      return null;
    }
    const key = dayKey(now);
    if (adventure.remoteTouchDayKey !== key) {
      adventure.remoteTouchDayKey = key;
      adventure.remoteTouchUsed = false;
    }
    if (adventure.remoteTouchUsed) return null;
    adventure.remoteTouchUsed = true;
    this.persistImmediate(now);
    this.emit();
    return 'D-33';
  }

  /**
   * 启动结算：先冒险归来，再按时间切片算离线小事。
   * 两段互斥、不重复发奖；lastSeenAt 在两次结算后才更新。
   */
  settleBoot(lastSeenAt: number, now = Date.now()): BootSettlement {
    const empty: BootSettlement = {
      adventure: null,
      offline: [],
      slices: { totalMs: 0, adventureMs: 0, idleMs: 0 },
    };
    if (this.locked) return empty;
    const returned = this.checkAdventureReturn(now);
    const slices = computeOfflineSlices(lastSeenAt, this.data.adventure.active, now);
    let offline: OfflineEvent[] = [];
    if (slices.idleMs > 0) {
      const seed = hashString(`${lastSeenAt}:${now}:${this.data.createdAt}`);
      const plan = buildOfflinePlan(slices.idleMs, seed, now);
      applyOfflinePlan(this.data, plan);
      this.data.offline.lastLeftAt = lastSeenAt;
      this.data.offline.events = plan.events;
      offline = plan.events;
    }
    this.data.lastSeenAt = now;
    this.persistImmediate(now);
    return { adventure: returned, offline, slices };
  }


  /* ---------------- P-06 商城与换装 ---------------- */

  /** 手帐：每个完成事件追加一条，最多保留 30 天 */
  private writeJournal(text: string, tag: string, now: number): void {
    const entry: JournalEntry = {
      id: `JN-${tag}-${now}-${this.data.journal.length}`,
      dayKey: dayKey(now),
      seed: this.data.appearance.seed,
      weather: 'sunny',
      lines: [text],
      visitorIds: [],
      gains: [],
      stickerId: null,
      note: text.slice(0, 20),
      createdAt: now,
    };
    this.data.journal.push(entry);
    if (this.data.journal.length > 30) {
      this.data.journal.splice(0, this.data.journal.length - 30);
    }
  }

  private partDef(id: string) {
    return PART_CATALOG.find((part) => part.id === id) ?? null;
  }

  ownsPart(id: string): boolean {
    return this.data.wardrobe.owned.includes(id);
  }

  /** 条件免费：等级/羁绊/图鉴/访客朋友达成后按 0 绒币入手 */
  isPartFree(id: string): boolean {
    const part = this.partDef(id);
    if (!part || !part.freeWhenUnlocked) return false;
    const unlock = part.unlock;
    switch (unlock.kind) {
      case 'level':
        return this.data.level >= Number(unlock.value ?? 0);
      case 'bond':
        return this.data.creature.bond >= Number(unlock.value ?? 0);
      case 'codex':
        if (!unlock.category) return false;
        return this.codexCount(unlock.category) >= (unlock.target ?? 0);
      case 'visitorFriend':
        return this.data.visitors.friends.length >= Number(unlock.value ?? 0);
      default:
        return false;
    }
  }

  private codexCount(category: string): number {
    const list = (this.data.codex as unknown as Record<string, string[]>)[category];
    return Array.isArray(list) ? list.length : 0;
  }

  /* ---------------- 图鉴解锁与红点 ---------------- */

  /** 本版图鉴总收集数：契兽 + 访客 + 纪念，食谱/家具不计 */
  codexTotalOwned(): number {
    return (
      this.data.codex.creatures.length +
      this.data.codex.visitors.length +
      this.data.codex.mementos.length
    );
  }

  /** 名册条目是否已入册 */
  isRosterOwned(entry: RosterEntry): boolean {
    return this.data.codex.creatures.includes(entry.id);
  }

  /** 四类来源判定：等级 / 远行带回 / 访客相遇 / 图鉴总数；商城来源本版不发放 */
  isRosterUnlockable(entry: RosterEntry): boolean {
    const unlock = entry.unlock;
    switch (unlock.kind) {
      case 'starter':
        return true;
      case 'level':
        return this.data.level >= (unlock.value ?? 0);
      case 'adventure':
        return this.data.adventure.totalCompleted >= (unlock.value ?? 0);
      case 'visitor':
        return this.data.codex.visitors.length >= (unlock.value ?? 0);
      case 'codex':
        return this.codexTotalOwned() >= (unlock.value ?? 0);
      default:
        return false;
    }
  }

  /** 满足条件即入册，去重；返回本次新增的 id */
  syncCodex(now = Date.now()): string[] {
    const added: string[] = [];
    for (const entry of ROSTER) {
      if (this.data.codex.creatures.includes(entry.id)) continue;
      if (!this.isRosterUnlockable(entry)) continue;
      this.data.codex.creatures.push(entry.id);
      added.push(entry.id);
    }
    if (added.length > 0) this.persist(now);
    return added;
  }

  markCodexSeen(now = Date.now()): void {
    this.data.ui.codexAt = now;
    this.data.ui.codexSeen = this.codexTotalOwned();
    this.persist(now);
  }

  markJournalSeen(now = Date.now()): void {
    this.data.ui.journalAt = now;
    this.persist(now);
  }

  hasNewCodex(): boolean {
    return this.codexTotalOwned() > this.data.ui.codexSeen;
  }

  hasNewJournal(): boolean {
    const latest = this.data.journal[this.data.journal.length - 1];
    return !!latest && latest.createdAt > this.data.ui.journalAt;
  }

  /** 购买装扮：条件免费直接入手，否则扣绒币并记入购买流水；重复购买不扣钱 */
  buyPart(id: string, now = Date.now()): BuyResult {
    const part = this.partDef(id);
    if (!part) return { ok: false, reason: 'missing' };
    if (this.ownsPart(id)) return { ok: false, reason: 'owned' };
    const free = this.isPartFree(id);
    if (!free) {
      if (this.data.wallet.coins < part.price) return { ok: false, reason: 'coins' };
      this.data.wallet.coins -= part.price;
      this.data.wallet.spentTotal += part.price;
      this.data.wallet.purchases.push({ itemId: id, price: part.price, at: now });
      if (this.data.wallet.purchases.length > PURCHASE_LOG_LIMIT) {
        this.data.wallet.purchases.splice(
          0,
          this.data.wallet.purchases.length - PURCHASE_LOG_LIMIT
        );
      }
    }
    this.data.wardrobe.owned.push(id);
    this.persistImmediate(now);
    this.emit();
    return { ok: true, free };
  }

  /** 穿戴：只能穿已拥有且槽位匹配的装扮；null 表示脱下 */
  equipPart(slot: SlotId, id: string | null, now = Date.now()): boolean {
    const wearSlots: SlotId[] = ['head', 'body', 'hand', 'foot', 'back', 'accessory'];
    if (!wearSlots.includes(slot)) return false;
    if (id !== null) {
      const part = this.partDef(id);
      if (!part || part.slot !== slot || !this.ownsPart(id)) return false;
    }
    if (this.data.wardrobe.slots[slot] === id) return true;
    this.data.wardrobe.slots[slot] = id;
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  /* ---------------- 配色与花纹 ---------------- */

  /** 辅色解锁：CL-01~03 Lv3、CL-04 Lv9、CL-05 家具 10/20、CL-06 纪念 12/12 */
  isSecondaryUnlocked(index: number): boolean {
    switch (index) {
      case 0:
      case 1:
      case 2:
        return this.data.level >= 3;
      case 3:
        return this.data.level >= 9;
      case 4:
        return this.data.codex.furniture.length >= 10;
      case 5:
        return this.data.codex.mementos.length >= 12;
      default:
        return false;
    }
  }

  hasDye(index: number): boolean {
    const id = DYE_IDS[index];
    return !!id && (this.data.wardrobe.owned.includes(id) || this.isSecondaryUnlocked(index));
  }

  buyDye(index: number, now = Date.now()): BuyResult {
    const id = DYE_IDS[index];
    if (!id) return { ok: false, reason: 'missing' };
    if (this.data.wardrobe.owned.includes(id)) return { ok: false, reason: 'owned' };
    if (this.data.wallet.coins < DYE_PRICE) return { ok: false, reason: 'coins' };
    this.data.wallet.coins -= DYE_PRICE;
    this.data.wallet.spentTotal += DYE_PRICE;
    this.data.wallet.purchases.push({ itemId: id, price: DYE_PRICE, at: now });
    if (this.data.wallet.purchases.length > PURCHASE_LOG_LIMIT) {
      this.data.wallet.purchases.splice(0, this.data.wallet.purchases.length - PURCHASE_LOG_LIMIT);
    }
    this.data.wardrobe.owned.push(id);
    this.persistImmediate(now);
    this.emit();
    return { ok: true, free: false };
  }

  /** 主色 12 个默认可选；辅色需要解锁或购买 */
  setPalette(primary: number, secondary: number | null, now = Date.now()): boolean {
    const p = Math.round(primary);
    if (p < 0 || p > 11) return false;
    if (secondary !== null) {
      const s = Math.round(secondary);
      if (s < 0 || s >= DYE_IDS.length || !this.hasDye(s)) return false;
    }
    this.data.wardrobe.palette.primary = p;
    this.data.wardrobe.palette.secondary = secondary;
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  private patternDef(id: string) {
    return PATTERN_CATALOG.find((pattern) => pattern.id === id) ?? null;
  }

  isPatternUnlocked(id: string): boolean {
    const pattern = this.patternDef(id);
    if (!pattern) return false;
    const unlock = pattern.unlock;
    switch (unlock.kind) {
      case 'level':
        return this.data.level >= Number(unlock.value ?? 0);
      case 'bond':
        return this.data.creature.bond >= Number(unlock.value ?? 0);
      case 'codex':
        return !!unlock.category && this.codexCount(unlock.category) >= (unlock.target ?? 0);
      case 'visitorFriend':
        return this.data.visitors.friends.length >= Number(unlock.value ?? 0);
      default:
        return false;
    }
  }

  hasPattern(id: string): boolean {
    return this.data.wardrobe.owned.includes(id) || this.isPatternUnlocked(id);
  }

  buyPattern(id: string, now = Date.now()): BuyResult {
    if (!this.patternDef(id)) return { ok: false, reason: 'missing' };
    if (this.data.wardrobe.owned.includes(id)) return { ok: false, reason: 'owned' };
    if (this.data.wallet.coins < PATTERN_PRICE) return { ok: false, reason: 'coins' };
    this.data.wallet.coins -= PATTERN_PRICE;
    this.data.wallet.spentTotal += PATTERN_PRICE;
    this.data.wallet.purchases.push({ itemId: id, price: PATTERN_PRICE, at: now });
    if (this.data.wallet.purchases.length > PURCHASE_LOG_LIMIT) {
      this.data.wallet.purchases.splice(0, this.data.wallet.purchases.length - PURCHASE_LOG_LIMIT);
    }
    this.data.wardrobe.owned.push(id);
    this.persistImmediate(now);
    this.emit();
    return { ok: true, free: false };
  }

  /** 花纹槽：0 表示脱下；穿戴时自动把已解锁花纹记入拥有列表 */
  equipPattern(id: string | null, now = Date.now()): boolean {
    if (id !== null) {
      if (!this.hasPattern(id)) return false;
      if (!this.data.wardrobe.owned.includes(id)) this.data.wardrobe.owned.push(id);
    }
    if (this.data.wardrobe.slots.pattern === id) return true;
    this.data.wardrobe.slots.pattern = id;
    this.persistImmediate(now);
    this.emit();
    return true;
  }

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
