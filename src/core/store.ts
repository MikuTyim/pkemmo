import {
  AP_COST,
  AP_MAX,
  CLEAN_MAX,
  CLEAN_SOAP_GAIN,
  CLOCK_ROLLBACK_TOLERANCE_MS,
  COOLDOWN_MS,
  FEED_DAILY_LIMIT,
  FULLNESS_DAILY,
  FULLNESS_FEED,
  FULLNESS_MAX,
  GOODS,
  SOFT_DAILY_GOAL,
  SOFT_LEVEL,
  SOFT_PLAY,
  SOFT_PLAY_DAILY_CAP,
  SOFT_STREAK,
  SOFT_STUDY,
  SOFT_STUDY_DAILY_CAP,
} from './constants';
import {
  CLOTHES,
  ITEM_BY_ID,
  SHOP_GOODS,
  SLOT_ORDER,
  type Outfit,
  type ShopGood,
  type SlotId,
} from './catalog';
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
} from './logic';
import type { ActionId, SaveData, Stats } from './save';
import { persistSave } from './save';
import { dayKey, shopDayKey } from './time';

export type BlockReason = 'locked' | 'ap' | 'cooldown' | 'feedLimit' | 'full';
export interface ActionCheck {
  ok: boolean;
  reason?: BlockReason;
}

export type SoftReason = 'dailyGoal' | 'study' | 'play' | 'level' | 'streak';

export type ShopFailure = 'locked' | 'unknown' | 'owned' | 'limit' | 'soft';

export interface PurchaseResult {
  ok: boolean;
  reason?: ShopFailure;
  soft?: number;
}

export class Store {
  data: SaveData;
  locked = false;
  private listeners = new Set<() => void>();
  private lastSaveAt = 0;
  private streakNotice = false;

  constructor(data: SaveData, now = Date.now()) {
    this.data = data;
    this.locked = now < data.lastSeenAt - CLOCK_ROLLBACK_TOLERANCE_MS;
    if (!this.locked) {
      const shopReset = this.resetShopIfNeeded(now);
      const rolled = this.rolloverIfNeeded(now);
      this.lastSaveAt = now;
      if (rolled || shopReset) this.persist(now);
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
    persistSave(this.data);
  }

  /** 星砂统一入口：所有加币都必须经过这里 */
  addSoftCurrency(_reason: SoftReason, amount: number): number {
    const gain = Math.max(0, Math.floor(amount));
    if (gain <= 0) return 0;
    this.data.currency.soft += gain;
    return gain;
  }

  spendSoftCurrency(amount: number): boolean {
    const cost = Math.max(0, Math.floor(amount));
    if (this.data.currency.soft < cost) return false;
    this.data.currency.soft -= cost;
    return true;
  }

  /** 跨天检查（本地 06:00 边界） */
  rolloverIfNeeded(now: number): boolean {
    const key = dayKey(now);
    if (key === this.data.dayKey) return false;
    this.data.dayKey = key;
    this.data.ap = AP_MAX;
    this.data.fullness = FULLNESS_DAILY;
    this.data.feedCount = 0;
    this.data.dailyExp = 0;
    this.data.goalClaimed = false;
    this.data.goalPicked = null;
    this.data.cooldowns = { study: 0, play: 0, feed: 0 };
    this.data.dailyRewards = { study: 0, play: 0 };

    if (this.data.streak.lastDay !== key) {
      const yesterday = dayKey(now - 24 * 3600 * 1000);
      const nextDays =
        this.data.streak.lastDay === yesterday ? this.data.streak.days + 1 : 1;
      this.data.streak = { lastDay: key, days: nextDays };
      this.addSoftCurrency('streak', SOFT_STREAK);
      this.streakNotice = true;
    }
    return true;
  }

  /** 读取并清除「连续签到」提示标记 */
  consumeStreakNotice(): boolean {
    const value = this.streakNotice;
    this.streakNotice = false;
    return value;
  }

  /** 商城限购独立于游戏日，以本地 04:00 重置 */
  resetShopIfNeeded(now: number): boolean {
    const key = shopDayKey(now);
    if (this.data.shopLimits.day === key) return false;
    this.data.shopLimits = { day: key, counts: {} };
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
    if (this.rolloverIfNeeded(now) || this.resetShopIfNeeded(now)) {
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

  canAct(id: ActionId, now = Date.now()): ActionCheck {
    if (this.locked) return { ok: false, reason: 'locked' };
    if (this.data.cooldowns[id] > now) return { ok: false, reason: 'cooldown' };
    if (this.data.ap < AP_COST[id]) return { ok: false, reason: 'ap' };
    if (id === 'feed') {
      if (this.data.feedCount >= FEED_DAILY_LIMIT) return { ok: false, reason: 'feedLimit' };
      if (this.data.fullness >= FULLNESS_MAX) return { ok: false, reason: 'full' };
    }
    return { ok: true };
  }

  beginAction(id: ActionId, now = Date.now()): ActionCheck {
    const check = this.canAct(id, now);
    if (!check.ok) return check;
    this.data.ap -= AP_COST[id];
    this.data.cooldowns[id] = now + COOLDOWN_MS;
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
    let softGained = 0;
    if (grant.levels.length > 0) {
      softGained += this.addSoftCurrency('level', SOFT_LEVEL * grant.levels.length);
    }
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
      softGained,
    };
  }

  finishStudy(pairs: number, remainMs: number, now = Date.now()): ActionReward {
    const safePairs = Math.max(0, Math.min(4, Math.round(pairs)));
    const raw = studyExp(safePairs, remainMs);
    const reward = this.award(raw, { wit: studyWit(safePairs) }, 5, now);
    if (this.data.dailyRewards.study < SOFT_STUDY_DAILY_CAP) {
      this.data.dailyRewards.study += 1;
      reward.softGained += this.addSoftCurrency('study', SOFT_STUDY);
      this.persist(now);
      this.emit();
    }
    return reward;
  }

  finishPlay(hits: number, now = Date.now()): ActionReward {
    const safeHits = Math.max(0, Math.round(hits));
    const raw = playExp(safeHits, this.data.level);
    const reward = this.award(raw, { vigor: playVigor(safeHits) }, 10, now);
    if (this.data.dailyRewards.play < SOFT_PLAY_DAILY_CAP) {
      this.data.dailyRewards.play += 1;
      reward.softGained += this.addSoftCurrency('play', SOFT_PLAY);
      this.persist(now);
      this.emit();
    }
    return reward;
  }

  finishFeed(now = Date.now()): ActionReward {
    const raw = feedExp(this.data.fullness);
    this.data.fullness = Math.min(FULLNESS_MAX, this.data.fullness + FULLNESS_FEED);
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
    this.addSoftCurrency('dailyGoal', SOFT_DAILY_GOAL);
    this.persist(now);
    this.emit();
    return true;
  }

  setCrown(index: number): void {
    if (this.data.level < 4) return;
    this.data.appearance.crown = Math.max(0, Math.min(2, Math.round(index)));
    this.persist();
    this.emit();
  }

  setBack(index: number): void {
    if (this.data.level < 7) return;
    this.data.appearance.back = Math.max(0, Math.min(2, Math.round(index)));
    this.persist();
    this.emit();
  }

  /** 换装：仅允许已拥有且槽位匹配的服装 */
  setOutfit(next: Outfit, now = Date.now()): boolean {
    const clean: Outfit = { ...this.data.outfit };
    let changed = false;
    SLOT_ORDER.forEach((slot) => {
      const id = next[slot];
      if (id === '') {
        if (slot === 'neck' || slot === 'hand') {
          if (clean[slot] !== '') {
            clean[slot] = '';
            changed = true;
          }
        }
        return;
      }
      const item = ITEM_BY_ID[id];
      if (!item || item.slot !== slot) return;
      if (!this.data.owned.includes(id)) return;
      if (clean[slot] !== id) {
        clean[slot] = id;
        changed = true;
      }
    });
    if (!changed) return false;
    this.data.outfit = clean;
    this.persist(now);
    this.emit();
    return true;
  }

  setOutfitSlot(slot: SlotId, id: string, now = Date.now()): boolean {
    const next: Outfit = { ...this.data.outfit, [slot]: id };
    return this.setOutfit(next, now);
  }

  /** 染色：消耗染色剂，N/R 服装在 1~3 号变体间循环 */
  dyeItem(itemId: string, now = Date.now()): boolean {
    const item = ITEM_BY_ID[itemId];
    if (!item || item.rarity === 'SR') return false;
    if (!this.data.owned.includes(itemId)) return false;
    if (this.data.inventory.dye <= 0) return false;
    this.data.inventory.dye -= 1;
    const current = this.data.dyes[itemId] ?? 0;
    this.data.dyes[itemId] = (current % 3) + 1;
    this.persist(now);
    this.emit();
    return true;
  }

  addClean(amount: number, now = Date.now()): number {
    const gain = Math.max(0, Math.round(amount));
    if (gain <= 0) return 0;
    const before = this.data.clean;
    this.data.clean = Math.min(CLEAN_MAX, before + gain);
    if (this.data.clean !== before) {
      this.persist(now);
      this.emit();
    }
    return this.data.clean - before;
  }

  /** 使用清洁皂：消耗 1 个，清洁 +60 */
  useSoap(now = Date.now()): boolean {
    if (this.data.inventory.soap <= 0) return false;
    if (this.data.clean >= CLEAN_MAX) return false;
    this.data.inventory.soap -= 1;
    this.data.clean = Math.min(CLEAN_MAX, this.data.clean + CLEAN_SOAP_GAIN);
    this.persist(now);
    this.emit();
    return true;
  }

  shopCount(good: ShopGood): number {
    return this.data.shopLimits.counts[good.limitKey] ?? 0;
  }

  purchase(goodId: string, now = Date.now()): PurchaseResult {
    if (this.locked) return { ok: false, reason: 'locked' };
    this.resetShopIfNeeded(now);
    const good = SHOP_GOODS.find((g) => g.id === goodId);
    if (!good) return { ok: false, reason: 'unknown' };
    if (good.category === 'clothing') {
      if (good.clothId && this.data.owned.includes(good.clothId)) {
        return { ok: false, reason: 'owned' };
      }
    } else if (good.dailyLimit > 0 && this.shopCount(good) >= good.dailyLimit) {
      return { ok: false, reason: 'limit' };
    }
    if (!this.spendSoftCurrency(good.price)) {
      return { ok: false, reason: 'soft' };
    }

    if (good.category === 'clothing' && good.clothId) {
      if (!this.data.owned.includes(good.clothId)) this.data.owned.push(good.clothId);
      this.data.owned = CLOTHES.filter((item) => this.data.owned.includes(item.id)).map(
        (item) => item.id
      );
    } else {
      this.data.shopLimits.counts[good.limitKey] = this.shopCount(good) + 1;
      if (good.category === 'food') {
        this.data.inventory.food += 1;
      } else if (good.category === 'toy') {
        this.data.inventory.toys += 1;
        this.data.inventory.toyDurability = GOODS.toy.durability;
      } else if (good.category === 'consumable') {
        this.data.inventory.soap += 1;
      } else if (good.category === 'decor') {
        this.data.inventory.decor += 1;
      } else if (good.category === 'dye') {
        this.data.inventory.dye += 1;
      }
    }
    this.persist(now);
    this.emit();
    return { ok: true, soft: this.data.currency.soft };
  }
}
