import {
  ADVENTURE_DAILY_LIMIT,
  CLOCK_ROLLBACK_TOLERANCE_MS,
  COOK_MOOD_MAX,
  COOK_MOOD_MIN,
  COOK_RECIPE_IDS,
  COINS_GOAL_REWARD,
  COINS_VISITOR_FIRST,
  COINS_VISITOR_FRIEND,
  DRY_FOOD_DAILY,
  DRY_FOOD_MAX,
  FEED_DAILY_LIMIT,
  FOOD_IDS,
  FOOD_STOCK_DAILY,
  FULLNESS_MAX,
  INVENTORY_ITEM_MAX,
  INVENTORY_QUOTA_DAILY,
  INVENTORY_QUOTA_MAX,
  LEVEL_REWARD_BOND,
  LEVEL_REWARD_FULLNESS,
  OFFLINE_CAP_MS,
  PANTRY_STOCK,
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
  decayNeeds,
  fullnessFactor,
  goalCandidates,
  grantExp,
  isGoalReady,
  neatFactor,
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
  OutfitPreset,
  SaveData,
  Stats,
  TouchKind,
} from './save.ts';
import { clamp, isInventoryItem, normalizeOwnedFurniture } from './save.ts';
import { createSeed, hashString } from './rng.ts';
import { recomputeYardTags, yardTagLabels, type YardTagCounts } from './homestead.ts';
import {
  ALBUM_SLOT_LIMIT,
  addAlbumEntry,
  acceptPlacements,
  type PlacementInput,
  type PlacementReject,
} from './placement.ts';
import { dayIndex, dayKey, periodOf } from './time.ts';
import { WEEK_SIGN_COINS, weekKey, weekSign, weeklyGuests } from './weekly.ts';
import { track } from './telemetry.ts';
import {
  orderCoinsFor,
  orderDef,
  orderOptions,
  orderProgress,
  type OrderOption,
} from './orders.ts';
import { Showcase } from './showcase.ts';
import {
  VISITOR_BOND_GAIN,
  VISITOR_FRIEND_VISITS,
  VISITOR_GUARANTEE_DAYS,
  VISITOR_INTERACT_LIMIT,
  VISITOR_STAY_MS,
  pickVisitor,
  visitorById,
  visitorChance,
  visitorPackageItem,
  visitorRoll,
} from './visitors.ts';
import type { VisitorDef } from '../data/types.ts';
import { ROSTER, rosterById, type RosterEntry } from '../data/roster.ts';
import {
  ARRIVAL,
  arrivalPool,
  arrivalPeriodOf,
  beastTraits,
  type ArrivalPeriod,
  type TagId,
} from '../data/arrival.ts';
import { beastPoolReport, pickBeast, type BeastPick, type BeastPoolReport, type BeastReason } from './beast.ts';
import { beastLine, beastMaterial, beastReasonLine, beastFeatureLine } from './beastArrival.ts';
import { CROWN_ART } from '../data/identityArt.ts';
import { observationUnlocked } from '../data/observations.ts';
import { ACHIEVEMENT_CATALOG, FURNITURE_CATALOG, JOURNAL_CATALOG, RECIPE_CATALOG } from '../data/content.ts';
import { TALE_LINES, isTaleId } from '../data/tales.ts';
import type { RecipeDef } from '../data/types.ts';

/** 厨房配给食材：与 6 道开放菜的用料同源 */
const PANTRY_IDS = ['ing-dew', 'ing-prism', 'ing-bubble', 'ing-chestnut'];

export interface CookResult {
  ok: boolean;
  name: string;
  reaction: string;
  mood: number;
  missing: Array<{ itemId: string; qty: number; have: number }>;
}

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

/** W2-01 倍率取整：正收益至少 1，0 保持 0 */
function scale(base: number, factor: number): number {
  return base <= 0 ? 0 : Math.max(1, Math.round(base * factor));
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
  /** W2-01 出口三：整洁倍率；<1 时点触提示注明 */
  factor?: number;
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

/** 访客互动结果：每位每日最多 2 次，第 3 次只出感谢台词 */
export interface VisitorInteract {
  ok: boolean;
  exhausted: boolean;
  bond: number;
  count: number;
}

export interface DoorGiftClaim {
  itemId: string;
  from: string;
  /** 实际入账数量：材料配额耗尽时为 0，包裹照常清空 */
  count: number;
}

export type CraftReason = 'locked' | 'unknown' | 'owned' | 'materials' | 'invalid';

/** 合成结果：失败时带上缺料清单，供 UI 显示差多少 */
export interface CraftResult {
  ok: boolean;
  id: string;
  reason?: CraftReason;
  missing: Array<{ material: string; amount: number }>;
}

/** 相册合影结果：`added=false` 表示同一天同一只已入册（幂等） */
export interface AlbumTakeResult {
  id: string;
  subjectId: string;
  subjectKind: 'visitor' | 'beast';
  added: boolean;
  evicted: number;
  count: number;
}

/** 兽客首次互动：结算材料与羁绊，随后离开；第二次返回 exhausted 且不产出 */
export interface BeastInteract {
  ok: boolean;
  exhausted: boolean;
  bond: number;
  material: { itemId: string; count: number } | null;
  line: string;
  reasonLine: string;
  visits: number;
}

/** 来院卡三段＋归因句：族名／本名／一句特征＋一句归因 */
export interface BeastCard {
  id: string;
  family: string;
  familyLabel: string;
  name: string;
  feature: string;
  reasonLine: string;
  line: string;
  visits: number;
}

/** P-11 §13 观测入参覆盖（只影响 debug 调用，不写存档） */
export interface DebugBeastOptions {
  period?: ArrivalPeriod;
  dayKey?: string;
  seed?: number;
  tags?: Partial<Record<TagId, number>>;
  missStreak?: number;
  pool?: readonly string[];
}

export class Store {
  data: SaveData;
  locked = false;
  /** G14 共处单槽：slot / scene 由 200ms tick 推进，客户端只读 */
  showcase = new Showcase();
  private listeners = new Set<() => void>();
  private lastSaveAt = 0;
  private persistFn: PersistFn;
  private persistImmediateFn: PersistFn;
  /** 10 秒防刷滚动窗口只放内存；antiSpamUntil 会写存档 */
  private hitTimes: number[] = [];
  /** P-11 §13 调试注入：只放内存，不写存档 */
  private debugOverride: { forcedId: string | null; dayKey: string | null } = {
    forcedId: null,
    dayKey: null,
  };
  /** 最近一次到访句：app 心跳只读，避免重复取句 */
  private lastArrivalLine: { visitor: string; beast: string } = { visitor: '', beast: '' };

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
      const decayed = this.decayTo(now);
      this.syncYardTags();
      this.lastSaveAt = now;
      if (rolled || decayed) this.persist(now);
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
      // 跨 06:00：在场访客提前离开留包裹，清当天到访与判定标记
      if (this.data.visitors.current) this.departVisitor(now);
      if (this.data.visitors.today.length > 0 || this.data.visitors.judgeDay !== '') {
        this.data.visitors.today = [];
        this.data.visitors.judgeDay = '';
      }
      // 兽客停留到次日 06:00：跨日直接离开，不做补发
      if (
        this.data.beast.current &&
        dayKey(this.data.beast.current.arrivedAt) !== key
      ) {
        this.data.beast.current = null;
      }
      changed = true;
    }

    // W4-03 周循环：跨周换两位指定访客并重置周签与到访进度
    const thisWeek = weekKey(now);
    if (this.data.week.key !== thisWeek) {
      this.data.week = { key: thisWeek, signed: false, visits: [] };
      changed = true;
    }

    // 委托跨日：昨日完成且只隔 1 天才续连击，否则清零；选中与结算状态重置
    if (key > this.data.orderDay) {
      const continued =
        this.data.orderDone &&
        (Date.parse(`${key}T00:00:00Z`) - Date.parse(`${this.data.orderDay}T00:00:00Z`)) /
          86_400_000 ===
          1;
      if (!continued) this.data.orderStreak = 0;
      this.data.orderDay = key;
      this.data.orderPicked = null;
      this.data.orderDone = false;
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
      // W2-02：干粮独立补给，每日 +2、上限 6
      adventure.dryFood = Math.min(DRY_FOOD_MAX, adventure.dryFood + DRY_FOOD_DAILY);
      changed = true;
    }

    // 材料配额：跨日只 +12（时钟前拨多天同样只 +12），桶上限 24
    if (this.data.inventoryQuotaDay !== key) {
      this.data.inventoryQuotaDay = key;
      this.data.inventoryQuotaLeft = Math.min(
        INVENTORY_QUOTA_MAX,
        this.data.inventoryQuotaLeft + INVENTORY_QUOTA_DAILY
      );
      changed = true;
    }

    if (changed) {
      const empty = this.foodTotal() <= 0;
      for (const id of FOOD_IDS) {
        const current = this.data.inventory[id] ?? 0;
        if (current < FOOD_STOCK_DAILY) this.data.inventory[id] = FOOD_STOCK_DAILY;
      }
      // W2-02：正餐清零时门口包裹兜底 1 份
      if (empty) this.queueFoodFallback(key);
    }
    return changed;
  }

  /** 断粮兜底：同一逻辑日只塞 1 份正餐进门口包裹队列 */
  private queueFoodFallback(key: string): void {
    const queue = this.data.visitors.doorQueue;
    if (queue.some((gift) => gift.dayKey === key && (FOOD_IDS as readonly string[]).includes(gift.itemId))) {
      return;
    }
    queue.push({ from: '门口', itemId: FOOD_IDS[0], dayKey: key });
    if (queue.length > 8) queue.splice(0, queue.length - 8);
  }

  tick(now = Date.now()): void {
    if (now < this.data.lastSeenAt - CLOCK_ROLLBACK_TOLERANCE_MS) {
      if (!this.locked) {
        this.locked = true;
        this.emit();
      }
      this.showcaseTick(now);
      return;
    }
    if (this.locked) {
      this.locked = false;
      this.emit();
    }
    const decayed = this.decayTo(now);
    if (this.rolloverIfNeeded(now)) {
      this.persist(now);
      this.emit();
    } else if (now - this.lastSaveAt > 5000) {
      this.persist(now);
      if (decayed) this.emit();
    }
    this.showcaseTick(now);
  }

  /** W2-01：按 needsAt→now 的小时差衰减，离线按 12h 封顶；只到 0 不锁玩法 */
  private decayTo(now: number): boolean {
    const elapsed = now - this.data.creature.needsAt;
    if (elapsed <= 0) {
      this.data.creature.needsAt = Math.max(now, this.data.creature.needsAt);
      return false;
    }
    this.data.creature.needsAt = now;
    return decayNeeds(this.data.creature.needs, Math.min(elapsed, OFFLINE_CAP_MS));
  }

  /** 200ms 心跳：单槽调度，只有新开共处才立即落盘 */
  private showcaseTick(now: number): void {
    if (this.showcase.beat(this.data, now, !!this.data.visitors.current, false, this.locked)) {
      this.persistImmediate(now);
      this.emit();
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

  /** W2-02 干粮库存：只作路粮，不参与喂食 */
  dryFoodCount(): number {
    return Math.max(0, this.data.adventure.dryFood);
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

  /**
   * W1-02 升级奖励独立链路：只写 needs.fullness 与 bond。
   * 不调用 feed、不碰 feedCount / inventory / journal / touch.counts。
   */
  grantLevelReward(levels: readonly number[]): { fullnessDelta: number; bondDelta: number } {
    const count = Math.max(0, levels.length);
    if (count === 0) return { fullnessDelta: 0, bondDelta: 0 };
    const needs = this.data.creature.needs;
    const fullnessBefore = needs.fullness;
    needs.fullness = Math.min(FULLNESS_MAX, fullnessBefore + LEVEL_REWARD_FULLNESS * count);
    const bondBefore = this.data.creature.bond;
    this.data.creature.bond = Math.min(100, bondBefore + LEVEL_REWARD_BOND * count);
    return {
      fullnessDelta: needs.fullness - fullnessBefore,
      bondDelta: this.data.creature.bond - bondBefore,
    };
  }

  private award(
    raw: number,
    statGains: Partial<Record<keyof Stats, number>>,
    moodDelta: number,
    now: number,
    factor = 1
  ): ActionReward {
    const grant = grantExp(this.data, raw);
    const levelReward = this.grantLevelReward(grant.levels);
    if (grant.levels.length > 0) track('level', undefined, now);
    const statDeltas: Partial<Stats> = {};
    (Object.keys(statGains) as (keyof Stats)[]).forEach((key) => {
      const actual = addStat(this.data, key, statGains[key] ?? 0);
      if (actual > 0) statDeltas[key] = actual;
    });
    const moodActual = addMood(this.data, moodDelta);
    const goalJustReached = isGoalReady(this.data);
    this.persistImmediate(now);
    this.emit();
    return {
      requested: grant.requested,
      gained: grant.gained,
      capped: grant.capped,
      levels: grant.levels,
      unlocks: grant.unlocks,
      statDeltas,
      moodDelta: moodActual,
      fullnessDelta: levelReward.fullnessDelta,
      bondDelta: levelReward.bondDelta,
      factor,
      goalJustReached,
    };
  }

  finishStudy(pairs: number, remainMs: number, now = Date.now()): ActionReward {
    const safePairs = Math.max(0, Math.min(4, Math.round(pairs)));
    const factor = fullnessFactor(this.data.creature.needs.fullness);
    const raw = Math.round(studyExp(safePairs, remainMs) * factor);
    if (safePairs > 0) this.writeJournal('', 'study', now);
    track('minigame', undefined, now);
    return this.award(raw, { wit: studyWit(safePairs) }, 5, now, factor);
  }

  finishPlay(hits: number, now = Date.now()): ActionReward {
    const safeHits = Math.max(0, Math.round(hits));
    const factor = fullnessFactor(this.data.creature.needs.fullness);
    const raw = Math.round(playExp(safeHits, this.data.level) * factor);
    this.writeJournal('', 'play', now);
    track('minigame', undefined, now);
    return this.award(raw, { vigor: playVigor(safeHits) }, 10, now, factor);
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
    this.writeJournal('', 'feed', now);

    const grant = grantExp(this.data, TOUCH_FEED_RESONANCE);
    const levelReward = this.grantLevelReward(grant.levels);
    if (grant.levels.length > 0) track('level', undefined, now);
    track('feed', undefined, now);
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
      fullnessDelta: fullnessDelta + levelReward.fullnessDelta,
      bondDelta: bondDelta + levelReward.bondDelta,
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

    const factor = neatFactor(this.data.creature.needs.neat);
    result.factor = factor;
    if (kind === 'head') {
      result.mood = addMood(this.data, scale(TOUCH_HEAD_MOOD, factor));
      result.bond = this.addBond(scale(TOUCH_HEAD_BOND, factor));
    } else if (kind === 'tease') {
      result.mood = addMood(this.data, scale(TOUCH_TEASE_MOOD, factor));
      const grant = grantExp(this.data, scale(TOUCH_TEASE_RESONANCE, factor));
      result.resonance = grant.gained;
      result.capped = grant.capped;
      result.levels = grant.levels;
      if (grant.levels.length > 0) track('level', undefined, now);
      const levelReward = this.grantLevelReward(grant.levels);
      result.fullness = levelReward.fullnessDelta;
      result.bond = levelReward.bondDelta;
    } else {
      const needs = this.data.creature.needs;
      const before = needs.neat;
      needs.neat = Math.min(100, before + scale(TOUCH_BRUSH_NEAT, factor));
      result.neat = needs.neat - before;
      result.mood = addMood(this.data, scale(TOUCH_BRUSH_MOOD, factor));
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
    if (this.locked) return false;
    if (!isGoalReady(this.data)) return false;
    if (!this.goalCandidates.includes(id)) return false;
    this.data.goalClaimed = true;
    this.data.goalPicked = id;
    this.data.goalClaims += 1;
    this.writeJournal('', 'goal', now);
    if (!this.data.collection.includes(id)) this.data.collection.push(id);
    if (!this.data.codex.mementos.includes(id)) this.data.codex.mementos.push(id);
    this.grantCoins(COINS_GOAL_REWARD);
    this.persist(now);
    this.emit();
    return true;
  }

  /* ---------------- G9 每日委托（与 legacy goal* 分离） ---------------- */

  /** 今日三选一：可达集确定性抽取，进度取自现有存档字段 */
  get orderOptions(): OrderOption[] {
    return orderOptions(this.data);
  }

  /** 抽单：当日只结算 1 条；未完成前可改选，完成后锁定；回拨日/锁定态不写档 */
  pickOrder(id: string, now = Date.now()): boolean {
    if (this.locked) return false;
    const today = dayKey(now);
    if (today < this.data.orderDay) return false;
    if (today !== this.data.orderDay) this.rolloverIfNeeded(now);
    if (this.data.orderDay !== today || this.data.orderDone) return false;
    if (!this.orderOptions.some((option) => option.id === id)) return false;
    this.data.orderPicked = id;
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  /** 结算：基础 30，连签 ≥3 天 40、≥7 天 50；每天仍只结算 1 单 */
  claimOrder(now = Date.now()): boolean {
    if (this.locked) return false;
    const today = dayKey(now);
    if (today !== this.data.orderDay || this.data.orderDone) return false;
    const picked = this.data.orderPicked ?? this.orderOptions[0]?.id ?? null;
    if (!picked) return false;
    const def = orderDef(picked);
    if (!def || orderProgress(this.data, def.metric) < def.target) return false;
    this.data.orderPicked = picked;
    this.data.orderDone = true;
    this.data.orderStreak += 1;
    this.writeJournal('', 'order', now);
    this.grantCoins(orderCoinsFor(this.data.orderStreak));
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  /** 时钟回拨恢复出口：以当前设备时间重新对齐，清锁定并补一次跨天检查 */
  recoverClock(now = Date.now()): boolean {
    if (!this.locked) return false;
    this.locked = false;
    this.data.lastSeenAt = now;
    this.data.creature.needsAt = now;
    this.rolloverIfNeeded(now);
    this.syncYardTags();
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  /* ---------------- P-07 远行冒险 ---------------- */

  canDispatch(tierId: string, _now = Date.now()): DispatchCheck {
    if (this.locked) return { ok: false, reason: 'locked' };
    const adventure = this.data.adventure;
    if (adventure.pendingResult) return { ok: false, reason: 'pending' };
    if (adventure.active && !adventure.active.completed) return { ok: false, reason: 'away' };
    // D3：T0 短远行不占每日派遣次数，也不受 2 次上限拦截
    if (tierId !== 'AD-T0' && adventure.dailyCount >= ADVENTURE_DAILY_LIMIT) {
      return { ok: false, reason: 'dailyLimit' };
    }
    const tier = findTier(tierId);
    if (!tier || !tierLock(tier, this.data).ok) return { ok: false, reason: 'tier' };
    if (this.foodTotal() + this.data.adventure.dryFood <= 0) return { ok: false, reason: 'noFood' };
    return { ok: true };
  }

  /** 派遣：优先扣干粮（每日 +2），没有再扣 1 份正餐路粮；立即写档 */
  dispatchAdventure(
    tierId: string,
    foodId: string,
    now = Date.now(),
    seed = createSeed()
  ): AdventureActive | null {
    const check = this.canDispatch(tierId, now);
    if (!check.ok) return null;
    const tier = findTier(tierId);
    if (!tier) return null;
    if (this.data.adventure.dryFood > 0) {
      this.data.adventure.dryFood -= 1;
    } else if (this.foodCount(foodId) > 0) {
      this.data.inventory[foodId] = this.foodCount(foodId) - 1;
    } else {
      return null;
    }
    const eventSeed = Math.max(1, seed >>> 0);
    const riskSnapshot = adventureRisk(tier);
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
    if (tier.id !== 'AD-T0') this.data.adventure.dailyCount += 1;
    track('adventure', undefined, now);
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

    const granted = this.grantMaterials(pending.materialItems);
    pending.materialItems = granted;
    for (const [id, count] of Object.entries(pending.ingredientItems)) {
      this.data.inventory[id] = (this.data.inventory[id] ?? 0) + count;
    }
    const totalResonance = pending.base.resonance + pending.bonus.resonance;
    const grant = grantExp(this.data, totalResonance);
    this.grantLevelReward(grant.levels);
    if (grant.levels.length > 0) track('level', undefined, now);
    if (pending.rareId) {
      if (!this.data.collection.includes(pending.rareId)) this.data.collection.push(pending.rareId);
      if (!this.data.codex.mementos.includes(pending.rareId)) {
        this.data.codex.mementos.push(pending.rareId);
      }
    }
    if (!pending.recalled) adventure.totalCompleted += 1;
    this.writeJournal('', 'adventure', now);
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
      // 材料走统一配额桶：超桶不发，但事件卡照旧写入
      this.grantMaterials(plan.materials);
      applyOfflinePlan(this.data, { ...plan, materials: {} });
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
  /** W4-08：从文案池按行为取句，最近 5 条用过的不再取；池不足时轮换兜底 */
  private journalLine(tag: string): string {
    const pool = JOURNAL_CATALOG.filter((item) => item.tags.includes(tag));
    if (pool.length === 0) return '';
    const recent = this.data.journal.slice(-5).map((entry) => entry.note);
    const fresh = pool.filter((item) => !recent.includes(item.text.slice(0, 20)));
    const list = fresh.length > 0 ? fresh : pool;
    return list[this.data.journal.length % list.length].text;
  }

  private writeJournal(text: string, tag: string, now: number, visitorIds: string[] = []): void {
    const line = text || this.journalLine(tag).replace('{name}', this.data.name);
    const entry: JournalEntry = {
      id: `JN-${tag}-${now}-${this.data.journal.length}`,
      dayKey: dayKey(now),
      seed: this.data.appearance.seed,
      weather: 'sunny',
      lines: [line],
      visitorIds: visitorIds.slice(),
      gains: [],
      stickerId: null,
      note: line.slice(0, 20),
      createdAt: now,
    };
    this.data.journal.push(entry);
    if (this.data.journal.length > 30) {
      this.data.journal.splice(0, this.data.journal.length - 30);
    }
  }

  /** 见闻/出锅句：最近 5 条用过的不再取，池不足时整池兜底 */
  private freshLine(pool: readonly string[], salt: string): string {
    if (pool.length === 0) return '';
    const recent = this.data.taleLines.slice(-5);
    const fresh = pool.filter((line) => !recent.includes(line));
    const list = fresh.length > 0 ? fresh : pool;
    const line = list[hashString(`${this.data.dayKey}|${this.data.appearance.seed}|${salt}`) % list.length];
    this.data.taleLines.push(line);
    if (this.data.taleLines.length > 5) {
      this.data.taleLines.splice(0, this.data.taleLines.length - 5);
    }
    return line;
  }

  /** 见闻解锁：幂等，已解锁返回 false；重复到访不重复写 */
  unlockTale(id: string, now = Date.now()): boolean {
    if (!isTaleId(id) || this.data.tales.includes(id)) return false;
    this.data.tales.push(id);
    this.persist(now);
    return true;
  }

  taleUnlocked(id: string): boolean {
    return this.data.tales.includes(id);
  }

  /** 最近一次到访句：同一行为 5 次内不重复 */
  arrivalLine(kind: 'visitor' | 'beast'): string {
    return this.lastArrivalLine[kind];
  }

  /* ---------------- V3.3-A 食谱（6 道开放，0 绒币，心情 +1~3） ---------------- */

  recipeDef(id: string): RecipeDef | null {
    if (!(COOK_RECIPE_IDS as readonly string[]).includes(id)) return null;
    return RECIPE_CATALOG.find((row) => row.id === id) ?? null;
  }

  /** 今日配给：四种食材各补到 8，跨日只补一次；老档首次打开也会补齐 */
  ensurePantry(now = Date.now()): boolean {
    const key = dayKey(now);
    if (this.data.pantryDay === key) return false;
    this.data.pantryDay = key;
    for (const id of PANTRY_IDS) {
      this.data.inventory[id] = Math.max(this.data.inventory[id] ?? 0, PANTRY_STOCK);
    }
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  /** 食材核对：不写档，给卡片与按钮共用 */
  cookCheck(id: string): { ok: boolean; missing: Array<{ itemId: string; qty: number; have: number }> } {
    const recipe = this.recipeDef(id);
    if (!recipe) return { ok: false, missing: [] };
    const missing = recipe.ingredients
      .map((item) => ({ ...item, have: this.data.inventory[item.itemId] ?? 0 }))
      .filter((item) => item.have < item.qty);
    return { ok: missing.length === 0, missing };
  }

  /** 开火：扣食材 → 记食谱 → 心情 +1~3 → 手帐一句；不产出绒币 */
  cookRecipe(id: string, now = Date.now()): CookResult | null {
    if (this.locked) return null;
    const recipe = this.recipeDef(id);
    if (!recipe) return null;
    this.ensurePantry(now);
    const check = this.cookCheck(id);
    if (!check.ok) return { ok: false, name: recipe.name, reaction: recipe.reaction, mood: 0, missing: check.missing };
    for (const item of recipe.ingredients) {
      this.data.inventory[item.itemId] = Math.max(
        0,
        (this.data.inventory[item.itemId] ?? 0) - item.qty
      );
    }
    if (!this.data.codex.recipes.includes(id)) this.data.codex.recipes.push(id);
    const gain =
      COOK_MOOD_MIN +
      (hashString(`${this.data.dayKey}|${this.data.appearance.seed}|cook|${id}`) %
        (COOK_MOOD_MAX - COOK_MOOD_MIN + 1));
    const before = this.data.creature.needs.mood;
    this.data.creature.needs.mood = clamp(before + gain, 0, 100);
    const mood = Math.round(this.data.creature.needs.mood - before);
    const dish = recipe.name;
    this.writeJournal(
      this.freshLine(
        TALE_LINES.cook.map((line) => line.replace('{dish}', dish)),
        `cook:${id}`
      ),
      'cook',
      now
    );
    this.persistImmediate(now);
    this.emit();
    return { ok: true, name: recipe.name, reaction: recipe.reaction, mood, missing: [] };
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

  codexCount(category: string): number {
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

  /**
   * P-08 修订稿 §4.3：图鉴门槛只数“非契兽”条目
   * （访客 8＋食谱 12＋纪念 12）；家具只做分类页签，不进门槛。
   */
  codexNonCreatureCount(): number {
    return (
      this.data.codex.visitors.length +
      this.data.codex.recipes.length +
      this.data.codex.mementos.length
    );
  }

  /** 名册条目是否已入册 */
  isRosterOwned(entry: RosterEntry): boolean {
    return this.data.codex.creatures.includes(entry.id);
  }

  /** 三/四类来源判定：等级 / 远行带回 / 访客相遇 / 非契兽图鉴总数；商城与来院单独处理 */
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
        return this.codexNonCreatureCount() >= (unlock.value ?? 0);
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
    this.data.ui.lastSeen.codexAt = now;
    this.data.ui.codexSeen = this.codexTotalOwned();
    this.persist(now);
  }

  markJournalSeen(now = Date.now()): void {
    this.data.ui.lastSeen.journalAt = now;
    this.persist(now);
  }

  hasNewCodex(): boolean {
    return this.codexTotalOwned() > this.data.ui.codexSeen;
  }

  hasNewJournal(): boolean {
    const latest = this.data.journal[this.data.journal.length - 1];
    return !!latest && latest.createdAt > this.data.ui.lastSeen.journalAt;
  }

  /* ---------------- 访客最小闭环 ---------------- */

  /**
   * 气质唯一写入点：布置变化后重算并落档。
   * 派生规则在 core/homestead.ts，面板与来院判定都读 yardTags()。
   */
  syncYardTags(): void {
    const result = recomputeYardTags(this.data.homestead.placed, FURNITURE_CATALOG);
    this.data.homestead.tags = result.tags;
  }

  /** 当前气质计数：只读派生结果，空院返回 {} */
  yardTagCounts(): YardTagCounts {
    return this.data.homestead.tags;
  }

  /** 当前气质：只读派生结果，返回已亮的六个中文标签，空院返回 [] */
  yardTags(): string[] {
    return yardTagLabels(this.data.homestead.tags);
  }

  /* ---------------- V3.1 G1 工坊核心 ---------------- */

  /**
   * 材料统一入口：所有水源共用同一配额桶。
   * 只发白名单 id；超出当日剩余配额或单种上限的部分丢弃，返回实际入账数。
   */
  grantMaterials(items: Record<string, number>): Record<string, number> {
    const granted: Record<string, number> = {};
    if (this.locked) return granted;
    let left = Math.max(
      0,
      Math.min(INVENTORY_QUOTA_MAX, Math.round(this.data.inventoryQuotaLeft))
    );
    for (const [id, raw] of Object.entries(items)) {
      if (!isInventoryItem(id)) continue;
      const count = Math.floor(raw);
      if (!(count > 0)) continue;
      const current = Math.max(0, Math.round(this.data.inventory[id] ?? 0));
      const add = Math.min(count, left, INVENTORY_ITEM_MAX - current);
      if (add <= 0) continue;
      this.data.inventory[id] = current + add;
      granted[id] = add;
      left -= add;
    }
    this.data.inventoryQuotaLeft = left;
    return granted;
  }

  /**
   * 新档赠件：与止血共用同一 `extraSource` 判据，只在新档 owned/placed 都为空时发一次。
   * 刷新两次不会双赠；旧档回填过 owned 或 placed 不会误赠。
   */
  grantStarter(now = Date.now()): boolean {
    if (this.locked) return false;
    const home = this.data.homestead;
    if (home.owned.length > 0 || home.placed.length > 0) return false;
    const starter = FURNITURE_CATALOG.find((item) => item.extraSource.includes('引导赠送'));
    if (!starter) return false;
    home.owned = normalizeOwnedFurniture([starter.id]);
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  /**
   * 合成家具：校验通过后扣料并写 owned，两处改动只触发一次 persistImmediate。
   * 料不足／已拥有／未知 id／非法成本都不写档。
   */
  craftFurniture(id: string, now = Date.now()): CraftResult {
    const def = FURNITURE_CATALOG.find((item) => item.id === id);
    const missing: Array<{ material: string; amount: number }> = [];
    const fail = (reason: CraftReason): CraftResult => ({ ok: false, id, reason, missing });
    if (!def) return fail('unknown');
    if (this.locked) return fail('locked');
    const owned = this.data.homestead.owned;
    if (owned.includes(id)) return fail('owned');
    const costs = new Map<string, number>();
    for (const row of def.costs) {
      if (!Number.isInteger(row.amount) || row.amount <= 0 || !isInventoryItem(row.material)) {
        return fail('invalid');
      }
      costs.set(row.material, (costs.get(row.material) ?? 0) + row.amount);
    }
    for (const [material, amount] of costs) {
      const have = Math.max(0, Math.floor(this.data.inventory[material] ?? 0));
      if (have < amount) missing.push({ material, amount: amount - have });
    }
    if (missing.length > 0) return fail('materials');

    for (const [material, amount] of costs) {
      this.data.inventory[material] = Math.max(0, (this.data.inventory[material] ?? 0) - amount);
    }
    this.data.homestead.owned = normalizeOwnedFurniture([...owned, id]);
    this.armWelcome(now);
    this.persistImmediate(now);
    this.emit();
    return { ok: true, id, missing };
  }

  /** 首日首次手作/布置后 60 秒触发 VS-01；已排期或已完成不重排 */
  private armWelcome(now: number): void {
    const visitors = this.data.visitors;
    if (visitors.welcomeDone || visitors.welcomeDueAt > 0) return;
    if (dayIndex(this.data.createdAt, now) > 1) return;
    visitors.welcomeDueAt = now + 60_000;
  }

  /**
   * 布置页保存：整表替换 placed，写回 ver=2，重算气质并立即落盘。
   * 非法坐标／越界／同格冲突／超 36 件由 acceptPlacements 拦掉；
   * 摆进院子的家具补进 owned，保证“已摆放 ⊆ 已拥有”。
   */
  saveYardLayout(
    items: readonly PlacementInput[],
    now = Date.now()
  ): { placed: PlacementInput[]; rejected: PlacementReject[] } {
    const result = acceptPlacements(items);
    const wasEmpty = this.data.homestead.placed.length === 0;
    this.data.homestead.placed = result.placed.map((item) => ({ ...item }));
    this.data.homestead.ver = 2;
    const owned = new Set(this.data.homestead.owned);
    for (const item of result.placed) owned.add(item.furnitureId);
    this.data.homestead.owned = normalizeOwnedFurniture([...owned]);
    if (wasEmpty && result.placed.length > 0) this.armWelcome(now);
    this.syncYardTags();
    this.persistImmediate(now);
    this.emit();
    return { placed: result.placed, rejected: result.rejected };
  }

  /* ---------------- P-11 §13 调试注入（仅 ?debug=1 暴露，不写存档） ---------------- */

  /**
   * 直接摆放 1 件家具并重算气质。
   * 只改内存：不调用 persist，调用后存档字节不变。
   */
  debugPlace(furnitureId: string, cx: number, cy: number, rot = 0): boolean {
    const def = FURNITURE_CATALOG.find((item) => item.id === furnitureId);
    if (!def) return false;
    const next: PlacementInput[] = this.data.homestead.placed.map((item) => ({ ...item }));
    const id = `debug-${next.length + 1}`;
    next.push({
      id,
      furnitureId,
      cx,
      cy,
      rot,
      x: (cx + 0.5) / 6,
      y: (cy + 0.5) / 6,
      layer: def.layer,
      color: 0,
    });
    const result = acceptPlacements(next);
    if (!result.placed.some((item) => item.id === id)) return false;
    this.data.homestead.placed = result.placed.map((item) => ({ ...item }));
    this.syncYardTags();
    this.emit();
    return true;
  }

  /** 下一次判定强制返回该 ID；优先于保底，传 null 清除 */
  debugForceBeast(id: string | null): string | null {
    if (id === null) {
      this.debugOverride.forcedId = null;
      return null;
    }
    if (!beastTraits(id)) return null;
    this.debugOverride.forcedId = id;
    return id;
  }

  /** 覆盖判定用 dayKey；不改 visitors.judgeDay 与任何缓存，传 null 恢复 */
  debugSetDay(key: string | null): string | null {
    if (key === null) {
      this.debugOverride.dayKey = null;
      return null;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    this.debugOverride.dayKey = key;
    return key;
  }

  /** 观测/抽样入参覆盖：QA 不传时按当前存档与当前时刻 */
  debugPickBeast(now = Date.now(), options: DebugBeastOptions = {}): BeastPick {
    const forced = this.debugOverride.forcedId;
    // 强制通道按保底口径返回（必出），不扩展 reason 联合；优先于 pity
    if (forced) return { id: forced, reason: 'pity' as BeastReason };
    const input = this.debugBeastInput(now, options);
    return pickBeast(
      input.dayKey,
      input.seed,
      input.period,
      input.tags,
      input.pool,
      input.missStreak,
      this.beastContext()
    );
  }

  /**
   * 观测候选池与排序键／权重（P-11 §8／§10）：
   * 返回过滤后的 pool、被丢掉的未知 ID、时段候选、三级回退与保底顺位。
   */
  debugPool(now = Date.now(), options: DebugBeastOptions = {}): BeastPoolReport {
    const input = this.debugBeastInput(now, options);
    return beastPoolReport(input.period, input.tags, input.pool, input.missStreak, this.beastContext());
  }

  /** 默认：当前时刻时段、调试 dayKey、存档种子、院中气质、真实候选池、beast.missStreak */
  private debugBeastInput(
    now: number,
    options: DebugBeastOptions
  ): {
    dayKey: string;
    seed: number;
    period: ArrivalPeriod;
    tags: Partial<Record<TagId, number>>;
    pool: readonly string[];
    missStreak: number;
  } {
    return {
      dayKey: options.dayKey ?? this.debugOverride.dayKey ?? dayKey(now),
      seed: options.seed ?? this.data.appearance.seed,
      period: options.period ?? arrivalPeriodOf(now),
      tags: options.tags ?? this.data.homestead.tags,
      pool: options.pool ?? arrivalPool(this.data.codex.creatures, ROSTER),
      missStreak: options.missStreak ?? this.data.beast.missStreak,
    };
  }

  /**
   * 直接让一只兽客到院（QA 观测用，只改内存）。
   * 与真实判定同样写 `visits`／`lastVisitDay`／结契；不落盘、不发包裹、不加绒币。
   */
  debugArriveBeast(id: string | null, now = Date.now()): string | null {
    const target = id ?? this.debugPickBeast(now).id;
    if (!target || beastTraits(target) === null) return null;
    const key = dayKey(now);
    const beast = this.data.beast;
    beast.lastJudgeDayKey = key;
    beast.lastPick = { id: target, reason: 'pity' };
    beast.missStreak = 0;
    beast.lastBeastId = target;
    beast.visits[target] = (beast.visits[target] ?? 0) + 1;
    beast.lastVisitDay[target] = key;
    beast.current = { id: target, arrivedAt: now, interacted: false };
    this.unlockTale(target, now);
    this.lastArrivalLine.beast = this.freshLine(TALE_LINES.beast, `beast:${target}`);
    const entry = rosterById(target);
    if (entry?.unlock.kind === 'beast' && !this.data.codex.creatures.includes(target)) {
      this.data.codex.creatures.push(target);
    }
    this.emit();
    return target;
  }

  currentVisitor(): VisitorDef | null {
    return visitorById(this.data.visitors.current?.id ?? null);
  }

  visitorLeaveAt(): number {
    return this.data.visitors.current?.leaveAt ?? 0;
  }

  visitorHeadCount(): number {
    return this.data.visitors.current?.headCount ?? 0;
  }

  /**
   * 访客心跳：先处理离开与门口包裹，再做当日判定。
   * allowJudge 只在玩家进小院时为 true，保证「当天首次进小院触发」。
   */
  visitorTick(now = Date.now(), allowJudge = true): boolean {
    if (this.locked) return false;
    const visitors = this.data.visitors;
    let changed = false;
    if (visitors.current && now >= visitors.current.leaveAt) {
      this.departVisitor(now);
      changed = true;
    }
    if (
      !visitors.current &&
      !visitors.welcomeDone &&
      visitors.welcomeDueAt > 0 &&
      now >= visitors.welcomeDueAt
    ) {
      const welcome = visitorById('VS-01');
      if (welcome) {
        visitors.welcomeDone = true;
        visitors.welcomeDueAt = 0;
        visitors.judgeDay = dayKey(now);
        this.arriveVisitor(welcome, now);
        changed = true;
      }
    }
    if (allowJudge && !visitors.current && visitors.judgeDay !== dayKey(now)) {
      this.judgeVisitor(now);
      changed = true;
    }
    if (changed) this.emit();
    return changed;
  }

  /** 每逻辑日 1 次判定：新档首日不判，连续 3 天无客第 4 天保底 */
  private judgeVisitor(now: number): void {
    const visitors = this.data.visitors;
    const key = dayKey(now);
    visitors.judgeDay = key;
    if (dayIndex(this.data.createdAt, now) <= 1) {
      this.persist(now);
      return;
    }
    // W4-03：本周指定的 2 位访客必到；优先补还没来过的指定访客，不受时段候选限制
    const weekly = weeklyGuests(this.data.week.key);
    const pendingId = weekly.find((id) => !this.data.week.visits.includes(id));
    const candidate = (pendingId ? visitorById(pendingId) : null) ??
      pickVisitor(key, this.data.appearance.seed, periodOf(now), visitors.affinity);
    if (!candidate) {
      this.persist(now);
      return;
    }
    const guarantee = visitors.missStreak >= VISITOR_GUARANTEE_DAYS;
    const mustArrive = pendingId === candidate.id;
    const roll = visitorRoll(key, this.data.appearance.seed);
    if (!guarantee && !mustArrive && roll >= visitorChance(candidate, this.yardTags(), this.data.creature.needs.mood)) {
      visitors.missStreak += 1;
      this.persist(now);
      return;
    }
    this.arriveVisitor(candidate, now);
  }

  /** W2-01 出口二可观测值：当前时段候选的到访概率（0–100） */
  visitorChanceToday(now = Date.now()): number {
    const candidate = pickVisitor(
      dayKey(now),
      this.data.appearance.seed,
      periodOf(now),
      this.data.visitors.affinity
    );
    if (!candidate) return 0;
    return Math.round(
      visitorChance(candidate, this.yardTags(), this.data.creature.needs.mood) * 100
    );
  }

  /** 到访：写图鉴、手帐、绒币与朋友礼；只加字段不改存档 key */
  private arriveVisitor(def: VisitorDef, now: number): void {
    const visitors = this.data.visitors;
    const key = dayKey(now);
    if (
      weeklyGuests(this.data.week.key).includes(def.id) &&
      !this.data.week.visits.includes(def.id)
    ) {
      this.data.week.visits.push(def.id);
    }
    const previous = visitors.affinity[def.id] ?? 0;
    visitors.affinity[def.id] = Math.min(99, previous + 1);
    if (!visitors.today.includes(def.id)) visitors.today.push(def.id);
    visitors.lastVisitDay = key;
    visitors.missStreak = 0;
    visitors.current = {
      id: def.id,
      arrivedAt: now,
      leaveAt: now + VISITOR_STAY_MS,
      headCount: 0,
    };
    if (!this.data.codex.visitors.includes(def.id)) this.data.codex.visitors.push(def.id);
    this.unlockTale(def.id, now);
    const arrivalLine = this.freshLine(TALE_LINES.visitor, `visitor:${def.id}`);
    this.lastArrivalLine.visitor = arrivalLine;
    if (previous === 0) this.grantCoins(def.firstMeetCoins || COINS_VISITOR_FIRST);

    const becameFriend =
      visitors.affinity[def.id] >= VISITOR_FRIEND_VISITS && !visitors.friends.includes(def.id);
    const alreadyFriend = visitors.friends.includes(def.id);
    // 同一天同一位访客只记一条，避免重复 arrivalLine
    const loggedToday = this.data.journal.some(
      (entry) => entry.dayKey === key && entry.visitorIds.includes(def.id)
    );
    if (becameFriend) {
      visitors.friends.push(def.id);
      this.grantCoins(def.friendCoins || COINS_VISITOR_FRIEND);
      // 朋友礼只写 pendingGift，等食谱/家具开放再补发，不写关闭分类
      if (!visitors.pendingGift.some((gift) => gift.id === def.friendGiftId)) {
        visitors.pendingGift.push({ id: def.friendGiftId, from: def.id, dayKey: key });
        if (visitors.pendingGift.length > 8) {
          visitors.pendingGift.splice(0, visitors.pendingGift.length - 8);
        }
      }
      if (!loggedToday) this.writeJournal(def.friendLine, 'visitor-friend', now, [def.id]);
    } else if (!loggedToday) {
      this.writeJournal(
        arrivalLine,
        alreadyFriend ? 'visitor-friend' : 'visitor',
        now,
        [def.id]
      );
    }
    this.persistImmediate(now);
  }

  /** 离开：门口留 1 个包裹，进串行队列（人客与兽客同日各一份，不互相覆盖） */
  private departVisitor(now: number): void {
    const visitors = this.data.visitors;
    const current = visitors.current;
    if (!current) return;
    visitors.current = null;
    const key = dayKey(current.arrivedAt);
    const gift = {
      from: current.id,
      itemId: visitorPackageItem(current.id, key, this.data.appearance.seed),
      dayKey: key,
    };
    const exists = visitors.doorQueue.some(
      (item) => item.from === gift.from && item.dayKey === gift.dayKey
    );
    if (!exists) {
      visitors.doorQueue.push(gift);
      if (visitors.doorQueue.length > 8) {
        visitors.doorQueue.splice(0, visitors.doorQueue.length - 8);
      }
    }
    this.persistImmediate(now);
  }

  /** 摸头互动：当日首次 +3 羁绊，第 3 次只出感谢台词 */
  interactVisitor(now = Date.now()): VisitorInteract | null {
    if (this.locked) return null;
    const visitors = this.data.visitors;
    const current = visitors.current;
    if (!current) return null;
    if (now >= current.leaveAt) {
      this.departVisitor(now);
      this.emit();
      return null;
    }
    if (current.headCount >= VISITOR_INTERACT_LIMIT) {
      return { ok: false, exhausted: true, bond: 0, count: current.headCount };
    }
    const bond = current.headCount === 0 ? this.addBond(VISITOR_BOND_GAIN) : 0;
    current.headCount += 1;
    this.persistImmediate(now);
    this.emit();
    return { ok: true, exhausted: false, bond, count: current.headCount };
  }

  /** 领取门口包裹：按队列先到先领，材料 +1 */
  claimDoorGift(now = Date.now()): DoorGiftClaim | null {
    const gift = this.data.visitors.doorQueue[0];
    if (!gift) return null;
    const granted = this.grantMaterials({ [gift.itemId]: 1 });
    this.data.visitors.doorQueue.shift();
    this.persistImmediate(now);
    this.emit();
    return { itemId: gift.itemId, from: gift.from, count: granted[gift.itemId] ?? 0 };
  }

  /** 门口包裹数量：人客与兽客合计 */
  doorGiftCount(): number {
    return this.data.visitors.doorQueue.length;
  }

  /* ---------------- 相册与合影（批次 9） ---------------- */

  /**
   * 合影：把当前在场客人（人客或兽客）连同院内 8 件家具的元数据记进相册。
   *  - 同一只、同一逻辑日只入册一次（幂等，连点不叠加）；
   *  - 只存家具 id／格坐标／朝向／主色，不存位图；
   *  - 不碰布置、不结束停留、不加羁绊与绒币。
   */
  takePhoto(now = Date.now()): AlbumTakeResult | null {
    const beast = this.currentBeast();
    const visitor = this.data.visitors.current;
    let subjectId: string | null = null;
    let subjectKind: 'visitor' | 'beast' = 'beast';
    if (beast) {
      subjectId = beast;
      subjectKind = 'beast';
    } else if (visitor) {
      subjectId = visitor.id;
      subjectKind = 'visitor';
    }
    if (!subjectId) return null;

    const slots = this.data.homestead.placed
      .slice()
      .sort((a, b) => {
        if (a.layer !== b.layer) return a.layer - b.layer;
        if (a.cy !== b.cy) return a.cy - b.cy;
        if (a.cx !== b.cx) return a.cx - b.cx;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      })
      .slice(0, ALBUM_SLOT_LIMIT)
      .map((item) => ({
        furnitureId: item.furnitureId,
        cx: item.cx,
        cy: item.cy,
        rot: item.rot,
        color: item.color,
      }));

    const key = dayKey(now);
    const result = addAlbumEntry(this.data.album.entries, {
      id: '',
      subjectId,
      subjectKind,
      dayKey: key,
      at: now,
      slots,
    });
    this.data.album.entries = result.entries;
    if (result.added) {
      this.data.touch.counts.photo += 1;
      this.persistImmediate(now);
      this.emit();
    }
    return {
      id: result.entry.id,
      subjectId,
      subjectKind,
      added: result.added,
      evicted: result.evicted,
      count: this.data.album.entries.length,
    };
  }

  /** 相册条目的来访次数：人客读 affinity，兽客读 beast.visits；同源不另存 */
  albumVisits(subjectId: string, kind?: 'visitor' | 'beast'): number {
    if (kind === 'visitor' || visitorById(subjectId)) {
      return this.data.visitors.affinity[subjectId] ?? 0;
    }
    return this.data.beast.visits[subjectId] ?? 0;
  }

  /** 某只的观察文来源信息：到访次数与解锁态 */
  observationState(id: string): { visits: number; unlocked: boolean } {
    const visits = this.albumVisits(id);
    return { visits, unlocked: observationUnlocked(visits) };
  }

  /* ---------------- P-11 兽客来院链路（批次 8） ---------------- */

  /** 当前在场兽客 ID；无客为 null */
  currentBeast(): string | null {
    return this.data.beast.current?.id ?? null;
  }

  /** 某只兽客的累计到访次数（含本次）；不传则读在场那只 */
  beastVisits(id?: string): number {
    const target = id ?? this.data.beast.current?.id;
    if (!target) return 0;
    return this.data.beast.visits[target] ?? 0;
  }

  /** 来院卡：族名＋本名＋一句特征＋归因句＋重复来访台词 */
  currentBeastCard(): BeastCard | null {
    const current = this.data.beast.current;
    if (!current) return null;
    const entry = rosterById(current.id);
    if (!entry) return null;
    const visits = this.data.beast.visits[current.id] ?? 1;
    return {
      id: current.id,
      family: entry.family,
      familyLabel: entry.familyLabel,
      name: entry.name,
      feature: beastFeatureLine(current.id),
      reasonLine: beastReasonLine(current.id, this.data.homestead.tags),
      line: beastLine(current.id, visits),
      visits,
    };
  }

  /**
   * 兽客心跳：先处理次日 06:00 离开，再做当日判定。
   * allowJudge 只在玩家进小院时为 true；时钟回拨锁定期间完全不判定。
   */
  beastTick(now = Date.now(), allowJudge = true): boolean {
    if (this.locked) return false;
    const beast = this.data.beast;
    let changed = false;
    if (beast.current && dayKey(now) !== dayKey(beast.current.arrivedAt)) {
      beast.current = null;
      changed = true;
    }
    const key = dayKey(now);
    if (allowJudge && !beast.current && beast.lastJudgeDayKey !== key) {
      this.judgeBeast(now, key);
      changed = true;
    }
    if (changed) this.emit();
    return changed;
  }

  /**
   * 每逻辑日 1 次判定（P-11 §6）：
   *  - 缓存键始终写本地 `dayKey`，`debugSetDay` 只改判定入参；
   *  - `missStreak` 仅在 `none` 时 +1，成功清零；
   *  - 成功即写 `visits++`／`lastVisitDay`；来院专属未入册时结契（source=beast）。
   */
  private judgeBeast(now: number, key: string): void {
    const beast = this.data.beast;
    beast.lastJudgeDayKey = key;
    const judgeKey = this.debugOverride.dayKey ?? key;
    const forced = this.debugOverride.forcedId;
    let pick: BeastPick;
    if (forced) {
      // §13：强制 ID 优先于保底；只生效一次
      pick = { id: forced, reason: 'pity' };
      this.debugOverride.forcedId = null;
    } else {
      pick = pickBeast(
        judgeKey,
        this.data.appearance.seed,
        arrivalPeriodOf(now),
        this.data.homestead.tags,
        arrivalPool(this.data.codex.creatures, ROSTER),
        beast.missStreak,
        this.beastContext()
      );
    }
    beast.lastPick = { id: pick.id, reason: pick.reason };
    if (!pick.id) {
      beast.missStreak = Math.min(999, beast.missStreak + 1);
      this.persist(now);
      return;
    }
    beast.missStreak = 0;
    beast.lastBeastId = pick.id;
    beast.visits[pick.id] = (beast.visits[pick.id] ?? 0) + 1;
    beast.lastVisitDay[pick.id] = key;
    beast.current = { id: pick.id, arrivedAt: now, interacted: false };
    this.unlockTale(pick.id, now);
    this.lastArrivalLine.beast = this.freshLine(TALE_LINES.beast, `beast:${pick.id}`);
    const entry = rosterById(pick.id);
    if (entry?.unlock.kind === 'beast' && !this.data.codex.creatures.includes(pick.id)) {
      this.data.codex.creatures.push(pick.id);
    }
    // 兽客不留门口包裹、不加绒币、到院羁绊为 0
    this.persistImmediate(now);
  }

  /**
   * 首次互动：结算材料（1–2，直接进 inventory）与羁绊 +1，随后离开。
   * 第二次返回 exhausted，不重复产出；跨 06:00 视为已离开。
   */
  interactBeast(now = Date.now()): BeastInteract | null {
    if (this.locked) return null;
    const beast = this.data.beast;
    const current = beast.current;
    if (!current) return null;
    if (dayKey(now) !== dayKey(current.arrivedAt)) {
      beast.current = null;
      this.persistImmediate(now);
      this.emit();
      return null;
    }
    const visits = beast.visits[current.id] ?? 1;
    if (current.interacted) {
      return {
        ok: false,
        exhausted: true,
        bond: 0,
        material: null,
        line: this.lastArrivalLine.beast || beastLine(current.id, visits),
        reasonLine: beastReasonLine(current.id, this.data.homestead.tags),
        visits,
      };
    }
    const material = beastMaterial(
      this.data.homestead.tags,
      current.id,
      dayKey(current.arrivedAt),
      this.data.appearance.seed
    );
    const granted = this.grantMaterials({ [material.itemId]: material.count });
    const got = granted[material.itemId] ?? 0;
    const bond = this.addBond(ARRIVAL.bondMax);
    const reasonLine = beastReasonLine(current.id, this.data.homestead.tags);
    const line = this.freshLine(TALE_LINES.beast, `beast:${current.id}`);
    current.interacted = true;
    beast.current = null;
    this.persistImmediate(now);
    this.emit();
    return {
      ok: true,
      exhausted: false,
      bond,
      material: got > 0 ? { itemId: material.itemId, count: got } : null,
      line,
      reasonLine,
      visits,
    };
  }

  /** §8／§10 上下文：到访次数、上次到访日、昨日同只、已解锁集 */
  private beastContext(): {
    visits: Record<string, number>;
    lastVisitDay: Record<string, string>;
    lastBeastId: string | null;
    unlocked: readonly string[];
  } {
    return {
      visits: this.data.beast.visits,
      lastVisitDay: this.data.beast.lastVisitDay,
      lastBeastId: this.data.beast.lastBeastId,
      unlocked: this.data.codex.creatures,
    };
  }


  /* ---------------- QA 调试开关（仅 ?debug=1 时由 App 暴露） ---------------- */

  debugForceVisitor(id: string | null, now = Date.now()): string | null {
    const def = visitorById(id ?? 'VS-01');
    if (!def) return null;
    this.data.visitors.judgeDay = dayKey(now);
    this.data.visitors.current = null;
    this.arriveVisitor(def, now);
    this.emit();
    return def.id;
  }

  debugLeaveVisitor(now = Date.now()): boolean {
    if (!this.data.visitors.current) return false;
    this.departVisitor(now);
    this.emit();
    return true;
  }

  debugResetVisitorMiss(now = Date.now()): void {
    this.data.visitors.missStreak = 0;
    this.data.visitors.judgeDay = '';
    this.persist(now);
    this.emit();
  }

  /* ---------------- 成就指标与发奖 ---------------- */

  /** 单一指标派生：全部从存档现算，不新增服务端 */
  achievementMetrics(): Record<string, number> {
    const counts = this.data.touch.counts;
    const careKinds =
      (counts.head > 0 ? 1 : 0) +
      (counts.tease > 0 ? 1 : 0) +
      (counts.brush > 0 ? 1 : 0) +
      (this.data.feedCount > 0 ? 1 : 0);
    const wearSlots: SlotId[] = ['head', 'body', 'hand', 'foot', 'back', 'accessory'];
    const partsOwned = PART_CATALOG.filter((part) => this.ownsPart(part.id)).length;
    const patternsUnlocked = PATTERN_CATALOG.filter((pattern) => this.hasPattern(pattern.id)).length;
    const journalDays = new Set(this.data.journal.map((entry) => entry.dayKey)).size;
    return {
      contract: 1,
      parts_equipped: wearSlots.some((slot) => this.data.wardrobe.slots[slot] !== null) ? 1 : 0,
      visitors_met: this.data.codex.visitors.length,
      visitor_friends: this.data.visitors.friends.length,
      care_kinds: careKinds,
      journal_days: journalDays,
      wardrobe_presets: this.data.wardrobe.outfitPresets.length,
      patterns_unlocked: patternsUnlocked,
      bond: this.data.creature.bond,
      codex_total: this.codexTotalOwned(),
      daily_goals: this.data.goalClaims,
      parts_owned: partsOwned,
    };
  }

  /** 达成即入账 20 绒币，claimed 幂等；返回本次新达成的 ID */
  awardAchievements(now = Date.now()): string[] {
    const metrics = this.achievementMetrics();
    const fresh: string[] = [];
    for (const item of ACHIEVEMENT_CATALOG) {
      if (this.data.achievements.claimed.includes(item.id)) continue;
      if ((metrics[item.metric] ?? 0) < item.target) continue;
      this.data.achievements.claimed.push(item.id);
      this.grantCoins(item.coins);
      fresh.push(item.id);
    }
    if (fresh.length > 0) this.persist(now);
    return fresh;
  }

  /** 商城契兽：买后写图鉴并去重，与 roster 同源 */
  buyCreature(id: string, price: number, now = Date.now()): BuyResult {
    const entry = ROSTER.find((item) => item.id === id) ?? null;
    if (!entry || entry.unlock.kind !== 'shop') return { ok: false, reason: 'missing' };
    if (this.data.codex.creatures.includes(id)) return { ok: false, reason: 'owned' };
    if (this.data.wallet.coins < price) return { ok: false, reason: 'coins' };
    this.data.wallet.coins -= price;
    this.data.wallet.spentTotal += price;
    this.data.wallet.purchases.push({ itemId: id, price, at: now });
    if (this.data.wallet.purchases.length > PURCHASE_LOG_LIMIT) {
      this.data.wallet.purchases.splice(0, this.data.wallet.purchases.length - PURCHASE_LOG_LIMIT);
    }
    this.data.codex.creatures.push(id);
    track('shop', undefined, now);
    this.persistImmediate(now);
    this.emit();
    return { ok: true, free: false };
  }

  /* ---------------- 装扮预设 ---------------- */

  saveOutfitPreset(index: number, now = Date.now()): boolean {
    if (index < 0 || index > 1) return false;
    const preset: OutfitPreset = {
      name: index === 0 ? '搭配一' : '搭配二',
      slots: { ...this.data.wardrobe.slots },
      primary: this.data.wardrobe.palette.primary,
      secondary: this.data.wardrobe.palette.secondary,
    };
    const list = this.data.wardrobe.outfitPresets;
    while (list.length <= index) list.push(preset);
    list[index] = preset;
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  applyOutfitPreset(index: number, now = Date.now()): boolean {
    const preset = this.data.wardrobe.outfitPresets[index];
    if (!preset) return false;
    this.data.wardrobe.slots = { ...preset.slots };
    // 预设带头部件时，同槽族冠必须让位
    if (preset.slots.head !== null) this.data.wardrobe.crown = null;
    this.data.wardrobe.palette.primary = preset.primary;
    this.data.wardrobe.palette.secondary =
      preset.secondary !== null && this.hasDye(preset.secondary) ? preset.secondary : null;
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  clearOutfitPreset(index: number, now = Date.now()): boolean {
    if (!this.data.wardrobe.outfitPresets[index]) return false;
    this.data.wardrobe.outfitPresets.splice(index, 1);
    this.persistImmediate(now);
    this.emit();
    return true;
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
    track('shop', undefined, now);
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
    // 族冠与头部装扮同槽互斥：戴 v1 头饰时先卸族冠
    if (slot === 'head' && id !== null) this.data.wardrobe.crown = null;
    this.persistImmediate(now);
    this.emit();
    return true;
  }

  /**
   * 族冠：与 slots.head 同槽互斥，戴冠前先卸旧头饰。
   * A-2 才进渲染；本批只接资源与互斥逻辑。
   */
  equipCrown(artId: string | null, now = Date.now()): boolean {
    if (artId !== null && !CROWN_ART.some((crown) => crown.artId === artId)) return false;
    this.data.wardrobe.crown = artId;
    if (artId !== null) this.data.wardrobe.slots.head = null;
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
    track('shop', undefined, now);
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
    track('shop', undefined, now);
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

  /** W4-03 本周一屏：两位指定访客、两个存档数字与周签状态 */
  weekInfo(): {
    guests: string[];
    journal: number;
    coins: number;
    signed: boolean;
    sign: string;
  } {
    const key = this.data.week.key;
    const end = new Date(Date.parse(`${key}T00:00:00Z`) + 6 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const inWeek = (day: string) => day >= key && day <= end;
    const sign = weekSign(key);
    const pattern = PATTERN_CATALOG.find((item) => item.id === sign.patternId);
    return {
      guests: weeklyGuests(key).map((id) => visitorById(id)?.name ?? id),
      journal: this.data.journal.filter((entry) => inWeek(entry.dayKey)).length,
      coins: this.data.wallet.coins,
      signed: this.data.week.signed,
      sign:
        sign.coins || !pattern || this.data.wardrobe.owned.includes(pattern.id)
          ? `绒币 ${WEEK_SIGN_COINS}`
          : `花纹 ${pattern.name}`,
    };
  }

  /** W4-03 领周签：每周一次，绒币或限定花纹；已领返回 null */
  claimWeekSign(now = Date.now()): { name: string; coins: number } | null {
    if (this.data.week.signed) return null;
    const sign = weekSign(this.data.week.key);
    const pattern = PATTERN_CATALOG.find((item) => item.id === sign.patternId);
    const useCoins = sign.coins || !pattern || this.data.wardrobe.owned.includes(pattern.id);
    if (useCoins) this.grantCoins(WEEK_SIGN_COINS);
    else this.data.wardrobe.owned.push(pattern!.id);
    this.data.week.signed = true;
    this.persistImmediate(now);
    this.emit();
    return {
      name: useCoins ? `绒币 ${WEEK_SIGN_COINS}` : pattern!.name,
      coins: useCoins ? WEEK_SIGN_COINS : 0,
    };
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
