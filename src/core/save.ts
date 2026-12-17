import {
  AP_MAX,
  CLEAN_MAX,
  FULLNESS_DAILY,
  FULLNESS_MAX,
  LEGACY_SAVE_KEY,
  MOOD_MAX,
  PREMIUM_INITIAL,
  SAVE_KEY,
  SAVE_VERSION,
  SETTINGS_KEY,
  SOFT_INITIAL,
  type SpeciesId,
} from './constants';
import {
  CLOTHES,
  DEFAULT_OUTFIT,
  ITEM_BY_ID,
  SLOT_ORDER,
  STARTER_OWNED,
  type Outfit,
  type SlotId,
} from './catalog';
import type { Appearance } from './rng';
import { dayKey, shopDayKey } from './time';

export type ActionId = 'study' | 'play' | 'feed';

export interface Stats {
  vigor: number;
  wit: number;
  bond: number;
}

export interface Currency {
  soft: number;
  premium: number;
}

export interface Inventory {
  food: number;
  toys: number;
  toyDurability: number;
  soap: number;
  decor: number;
  dye: number;
}

export interface ShopLimits {
  day: string;
  counts: Record<string, number>;
}

export interface DailyRewards {
  study: number;
  play: number;
}

export interface Streak {
  lastDay: string;
  days: number;
}

export interface SaveData {
  version: number;
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  outfit: Outfit;
  level: number;
  exp: number;
  stats: Stats;
  mood: number;
  clean: number;
  currency: Currency;
  inventory: Inventory;
  owned: string[];
  dyes: Record<string, number>;
  ap: number;
  fullness: number;
  feedCount: number;
  dailyExp: number;
  goalClaimed: boolean;
  goalPicked: string | null;
  collection: string[];
  cooldowns: Record<ActionId, number>;
  dayKey: string;
  lastSeenAt: number;
  createdAt: number;
  shopLimits: ShopLimits;
  dailyRewards: DailyRewards;
  streak: Streak;
  checksum: string;
}

export interface Settings {
  volume: number;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** FNV-1a 32 位校验和 */
export function checksumOf(data: SaveData): string {
  const source: Record<string, unknown> = { ...data };
  delete source.checksum;
  const text = JSON.stringify(source);
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function emptyInventory(): Inventory {
  return { food: 0, toys: 0, toyDurability: 0, soap: 0, decor: 0, dye: 0 };
}

function emptyLimits(now: number): ShopLimits {
  return { day: shopDayKey(now), counts: {} };
}

function normalizeOutfit(raw: unknown): Outfit {
  const src = isRecord(raw) ? raw : {};
  const outfit: Outfit = { ...DEFAULT_OUTFIT };
  SLOT_ORDER.forEach((slot) => {
    const id = src[slot];
    if (typeof id !== 'string') return;
    if (!id) {
      outfit[slot] = '';
      return;
    }
    const item = ITEM_BY_ID[id];
    if (item && item.slot === (slot as SlotId)) outfit[slot] = id;
  });
  return outfit;
}

function normalizeOwned(raw: unknown, outfit: Outfit): string[] {
  const list = Array.isArray(raw)
    ? raw.filter((id): id is string => typeof id === 'string' && !!ITEM_BY_ID[id])
    : [];
  const set = new Set<string>([...STARTER_OWNED, ...list]);
  SLOT_ORDER.forEach((slot) => {
    if (outfit[slot]) set.add(outfit[slot]);
  });
  return CLOTHES.filter((item) => set.has(item.id)).map((item) => item.id);
}

function normalizeDyes(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(raw)) return out;
  Object.entries(raw).forEach(([id, value]) => {
    const item = ITEM_BY_ID[id];
    if (!item || item.rarity === 'SR') return;
    const variant = Math.round(Number(value));
    if (Number.isFinite(variant) && variant > 0) out[id] = Math.min(3, variant);
  });
  return out;
}

function normalizeCounts(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(raw)) return out;
  Object.entries(raw).forEach(([key, value]) => {
    const n = Math.round(Number(value));
    if (Number.isFinite(n) && n > 0) out[key] = Math.min(999, n);
  });
  return out;
}

/** 由任意版本的存档字段构造 v2 结构（字段顺序固定，供 checksum 复算） */
function buildV2(p: Record<string, unknown>, now: number): SaveData {
  const appearanceRaw = isRecord(p.appearance) ? p.appearance : {};
  const appearance: Appearance = {
    crown: clamp(Math.round(Number(appearanceRaw.crown) || 0), 0, 2),
    back: clamp(Math.round(Number(appearanceRaw.back) || 0), 0, 2),
    pattern: clamp(Math.round(Number(appearanceRaw.pattern) || 0), 0, 2),
    eyes: clamp(Math.round(Number(appearanceRaw.eyes) || 0), 0, 1),
    seed: Math.max(1, Math.round(Number(appearanceRaw.seed) || 1)) >>> 0,
  };
  const outfit = normalizeOutfit(p.outfit);
  const owned = normalizeOwned(p.owned, outfit);
  const statsRaw = isRecord(p.stats) ? p.stats : {};
  const cooldownsRaw = isRecord(p.cooldowns) ? p.cooldowns : {};
  const currencyRaw = isRecord(p.currency) ? p.currency : {};
  const inventoryRaw = isRecord(p.inventory) ? p.inventory : {};
  const limitsRaw = isRecord(p.shopLimits) ? p.shopLimits : {};
  const rewardsRaw = isRecord(p.dailyRewards) ? p.dailyRewards : {};
  const streakRaw = isRecord(p.streak) ? p.streak : {};

  const soft = Number(currencyRaw.soft);
  const premium = Number(currencyRaw.premium);

  const data: SaveData = {
    version: SAVE_VERSION,
    name: typeof p.name === 'string' ? p.name : '未命名',
    species: p.species === 'crystal' || p.species === 'tide' ? p.species : 'bud',
    colorIndex: clamp(Math.round(Number(p.colorIndex) || 0), 0, 11),
    appearance,
    outfit,
    level: clamp(Math.round(Number(p.level) || 1), 1, 10),
    exp: Math.max(0, Math.round(Number(p.exp) || 0)),
    stats: {
      vigor: clamp(Math.round(Number(statsRaw.vigor) || 0), 0, 1000),
      wit: clamp(Math.round(Number(statsRaw.wit) || 0), 0, 1000),
      bond: clamp(Math.round(Number(statsRaw.bond) || 0), 0, 1000),
    },
    mood: clamp(Math.round(Number(p.mood) || 0), 0, MOOD_MAX),
    clean: clamp(
      p.clean === undefined ? CLEAN_MAX : Math.round(Number(p.clean) || 0),
      0,
      CLEAN_MAX
    ),
    currency: {
      soft: Number.isFinite(soft) ? Math.max(0, Math.floor(soft)) : SOFT_INITIAL,
      premium: Number.isFinite(premium)
        ? Math.max(0, Math.floor(premium))
        : PREMIUM_INITIAL,
    },
    inventory: {
      food: clamp(Math.round(Number(inventoryRaw.food) || 0), 0, 999),
      toys: clamp(Math.round(Number(inventoryRaw.toys) || 0), 0, 99),
      toyDurability: clamp(
        Math.round(Number(inventoryRaw.toyDurability) || 0),
        0,
        15
      ),
      soap: clamp(Math.round(Number(inventoryRaw.soap) || 0), 0, 999),
      decor: clamp(Math.round(Number(inventoryRaw.decor) || 0), 0, 99),
      dye: clamp(Math.round(Number(inventoryRaw.dye) || 0), 0, 99),
    },
    owned,
    dyes: normalizeDyes(p.dyes),
    ap: clamp(Math.round(Number(p.ap) || 0), 0, AP_MAX),
    fullness: clamp(Math.round(Number(p.fullness) || 0), 0, FULLNESS_MAX),
    feedCount: clamp(Math.round(Number(p.feedCount) || 0), 0, 3),
    dailyExp: clamp(Math.round(Number(p.dailyExp) || 0), 0, 180),
    goalClaimed: p.goalClaimed === true,
    goalPicked: typeof p.goalPicked === 'string' ? p.goalPicked : null,
    collection: Array.isArray(p.collection)
      ? p.collection.filter((x): x is string => typeof x === 'string')
      : [],
    cooldowns: {
      study: Math.max(0, Number(cooldownsRaw.study) || 0),
      play: Math.max(0, Number(cooldownsRaw.play) || 0),
      feed: Math.max(0, Number(cooldownsRaw.feed) || 0),
    },
    dayKey: typeof p.dayKey === 'string' ? p.dayKey : dayKey(now),
    lastSeenAt: typeof p.lastSeenAt === 'number' ? p.lastSeenAt : now,
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : now,
    shopLimits: {
      day: typeof limitsRaw.day === 'string' ? limitsRaw.day : shopDayKey(now),
      counts: normalizeCounts(limitsRaw.counts),
    },
    dailyRewards: {
      study: clamp(Math.round(Number(rewardsRaw.study) || 0), 0, 99),
      play: clamp(Math.round(Number(rewardsRaw.play) || 0), 0, 99),
    },
    streak: {
      lastDay: typeof streakRaw.lastDay === 'string' ? streakRaw.lastDay : '',
      days: clamp(Math.round(Number(streakRaw.days) || 0), 0, 9999),
    },
    checksum: '',
  };
  data.checksum = checksumOf(data);
  return data;
}

export function newSave(input: {
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  stats: Stats;
  now: number;
}): SaveData {
  const data = buildV2(
    {
      name: input.name,
      species: input.species,
      colorIndex: input.colorIndex,
      appearance: input.appearance,
      outfit: DEFAULT_OUTFIT,
      level: 1,
      exp: 0,
      stats: { ...input.stats },
      mood: 60,
      clean: CLEAN_MAX,
      currency: { soft: SOFT_INITIAL, premium: PREMIUM_INITIAL },
      inventory: emptyInventory(),
      owned: STARTER_OWNED,
      dyes: {},
      ap: AP_MAX,
      fullness: FULLNESS_DAILY,
      feedCount: 0,
      dailyExp: 0,
      goalClaimed: false,
      goalPicked: null,
      collection: [],
      cooldowns: { study: 0, play: 0, feed: 0 },
      dayKey: dayKey(input.now),
      lastSeenAt: input.now,
      createdAt: input.now,
      shopLimits: emptyLimits(input.now),
      dailyRewards: { study: 0, play: 0 },
      streak: { lastDay: dayKey(input.now), days: 1 },
    },
    input.now
  );
  return data;
}

function readRaw(key: string): Record<string, unknown> | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 读取存档：
 * - v2 校验 checksum，校验失败视为损坏，不加载；
 * - 旧版本（v1 / 无版本）无损迁移到 v2 并回写。
 */
export function loadSave(): SaveData | null {
  const current = readRaw(SAVE_KEY);
  if (current) {
    if (
      typeof current.name !== 'string' ||
      (current.species !== 'bud' &&
        current.species !== 'crystal' &&
        current.species !== 'tide')
    ) {
      return null;
    }
    const normalized = buildV2(current, Date.now());
    if (typeof current.checksum !== 'string' || current.checksum !== normalized.checksum) {
      return null;
    }
    return normalized;
  }

  const legacy = readRaw(LEGACY_SAVE_KEY);
  if (!legacy) return null;
  if (
    typeof legacy.name !== 'string' ||
    (legacy.species !== 'bud' &&
      legacy.species !== 'crystal' &&
      legacy.species !== 'tide')
  ) {
    return null;
  }
  const migrated = buildV2(legacy, Date.now());
  persistSave(migrated);
  try {
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    // ignore
  }
  return migrated;
}

export function persistSave(data: SaveData): void {
  data.version = SAVE_VERSION;
  data.checksum = checksumOf(data);
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // 存储不可用时静默失败，游戏仍可继续本次会话
  }
}

export function clearStoredSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    // ignore
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { volume: 60 };
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && typeof parsed.volume === 'number') {
      return { volume: clamp(Math.round(parsed.volume), 0, 100) };
    }
  } catch {
    // ignore
  }
  return { volume: 60 };
}

export function persistSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
