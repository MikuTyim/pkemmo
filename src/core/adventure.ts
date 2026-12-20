// P-07 远行冒险：档位、途中事件、风险、时间切片与离线小事。
// 所有随机都由 eventSeed 决定，刷新/重开不重 roll。
import { MEMENTO_IDS, OFFLINE_CAP_MS, OFFLINE_MATERIAL_MIN_MS } from './constants.ts';
import { mulberry32 } from './rng.ts';
import {
  clamp,
  type AdventureActive,
  type AdventurePending,
  type AdventureTierId,
  type OfflineEvent,
  type SaveData,
} from './save.ts';

export type AdventureMaterial = 'wood' | 'fiber' | 'dew' | 'ore';

export interface AdventureTierDef {
  id: AdventureTierId;
  name: string;
  minutes: number;
  unlockLevel: number;
  unlockBond: number;
  /** 基础材料数量区间 */
  materials: [number, number];
  /** 基础食材数量区间 */
  ingredients: [number, number];
  resonance: number;
  eventCount: number;
  risk: number;
  rareChance: number;
  weights: Record<AdventureMaterial, number>;
  /** 首日短途固定产出，优先于 weights */
  fixedMaterials?: Partial<Record<AdventureMaterial, number>>;
}

export const ADVENTURE_TIERS: AdventureTierDef[] = [
  {
    id: 'AD-T0',
    name: '院门口的小径',
    minutes: 3,
    unlockLevel: 1,
    unlockBond: 0,
    materials: [2, 2],
    ingredients: [0, 0],
    resonance: 6,
    eventCount: 0,
    risk: 0,
    rareChance: 0,
    weights: { wood: 0.5, fiber: 0.5, dew: 0, ore: 0 },
    fixedMaterials: { wood: 2, fiber: 2 },
  },
  {
    id: 'AD-T1',
    name: '近郊小径',
    minutes: 15,
    unlockLevel: 3,
    unlockBond: 0,
    materials: [1, 2],
    ingredients: [0, 1],
    resonance: 8,
    eventCount: 1,
    risk: 0,
    rareChance: 0,
    weights: { wood: 0.4, fiber: 0.4, dew: 0.1, ore: 0.1 },
  },
  {
    id: 'AD-T2',
    name: '林间岔路',
    minutes: 60,
    unlockLevel: 3,
    unlockBond: 0,
    materials: [3, 3],
    ingredients: [1, 1],
    resonance: 18,
    eventCount: 2,
    risk: 0.05,
    rareChance: 0.05,
    weights: { wood: 0.3, fiber: 0.25, dew: 0.25, ore: 0.2 },
  },
  {
    id: 'AD-T3',
    name: '远山溪谷',
    minutes: 240,
    unlockLevel: 5,
    unlockBond: 0,
    materials: [6, 6],
    ingredients: [2, 2],
    resonance: 32,
    eventCount: 3,
    risk: 0.1,
    rareChance: 0.1,
    weights: { wood: 0.15, fiber: 0.15, dew: 0.3, ore: 0.4 },
  },
  {
    id: 'AD-T4',
    name: '雾谷夜行',
    minutes: 480,
    unlockLevel: 7,
    unlockBond: 40,
    materials: [8, 8],
    ingredients: [3, 3],
    resonance: 45,
    eventCount: 4,
    risk: 0.15,
    rareChance: 0.15,
    weights: { wood: 0.2, fiber: 0.2, dew: 0.3, ore: 0.3 },
  },
];

export const MATERIAL_NAMES: Record<AdventureMaterial, string> = {
  wood: '木',
  fiber: '纤维',
  dew: '露',
  ore: '矿',
};

export const INGREDIENT_NAMES: Record<string, string> = {
  'ing-dew': '苔露',
  'ing-prism': '棱果',
  'ing-bubble': '潮泡',
  'ing-chestnut': '蜜栗',
};

const INGREDIENT_IDS = ['ing-dew', 'ing-prism', 'ing-bubble', 'ing-chestnut'];
const MATERIAL_IDS: AdventureMaterial[] = ['wood', 'fiber', 'dew', 'ore'];

export function findTier(id: string | null | undefined): AdventureTierDef | null {
  if (!id) return null;
  return ADVENTURE_TIERS.find((tier) => tier.id === id) ?? null;
}

export function tierDurationMs(tier: AdventureTierDef): number {
  return tier.minutes * 60 * 1000;
}

export function formatTierDuration(tier: AdventureTierDef): string {
  return tier.minutes >= 60 ? `${tier.minutes / 60} 小时` : `${tier.minutes} 分钟`;
}

export function formatRange(range: [number, number]): string {
  return range[0] === range[1] ? String(range[0]) : `${range[0]}–${range[1]}`;
}

export interface TierLock {
  ok: boolean;
  reason: 'ok' | 'level' | 'bond';
  text: string;
}

export function tierLock(tier: AdventureTierDef, data: SaveData): TierLock {
  const missing: string[] = [];
  if (data.level < tier.unlockLevel) missing.push(`等级 ${tier.unlockLevel}`);
  if (data.creature.bond < tier.unlockBond) missing.push(`羁绊 ${tier.unlockBond}`);
  if (missing.length > 0) {
    return {
      ok: false,
      reason: data.level < tier.unlockLevel ? 'level' : 'bond',
      text: `${missing.join(' · ')} 解锁`,
    };
  }
  return { ok: true, reason: 'ok', text: '' };
}

/** 档位风险：显示值、引擎投骰与数据表同一口径，不再叠加需求惩罚 */
export function adventureRisk(tier: AdventureTierDef): number {
  return Math.min(0.4, Math.max(0, tier.risk));
}

/* ---------------- 途中事件 ---------------- */

export type AdventureEventKind = 'good' | 'neutral' | 'bad';

export interface AdventureEventDef {
  id: string;
  kind: AdventureEventKind;
  weight: number;
  text: string;
  materials?: number;
  materialKind?: 'dew' | 'ore';
  ingredients?: number;
  resonance?: number;
  rareRoll?: boolean;
  extend?: boolean;
  early?: boolean;
}

export const ADVENTURE_EVENTS: AdventureEventDef[] = [
  { id: 'AD-EV-01', kind: 'good', weight: 15, materials: 2, text: '路边堆着被雨冲下来的木片和纤维。' },
  { id: 'AD-EV-02', kind: 'good', weight: 12, ingredients: 1, text: '它钻进灌木，叼回一小串熟透的果子。' },
  { id: 'AD-EV-03', kind: 'good', weight: 10, materials: 1, materialKind: 'dew', text: '它在土里刨出一块带釉的旧陶片。' },
  { id: 'AD-EV-04', kind: 'good', weight: 8, resonance: 5, text: '它爬到高处，看了很久远处的云。' },
  { id: 'AD-EV-05', kind: 'good', weight: 10, ingredients: 1, text: '一只不认识的小兽跟它走了一段路。' },
  { id: 'AD-EV-06', kind: 'good', weight: 5, rareRoll: true, text: '草丛里有个被遗忘的小东西，它拨了很久。' },
  { id: 'AD-EV-07', kind: 'neutral', weight: 10, text: '这条路很安静，只有它自己的脚步声。' },
  { id: 'AD-EV-08', kind: 'neutral', weight: 8, ingredients: 1, text: '它在一朵小花旁边停了停，没有摘。' },
  { id: 'AD-EV-09', kind: 'neutral', weight: 7, text: '云影从路上移过去，它追着跑了两步。' },
  { id: 'AD-EV-10', kind: 'bad', weight: 8, extend: true, text: '岔路太多，它绕了一圈才找回来。' },
  { id: 'AD-EV-11', kind: 'bad', weight: 9, text: '半路下起阵雨，它躲在树下等了一会儿。' },
  { id: 'AD-EV-12', kind: 'bad', weight: 8, early: true, text: '石头有点滑，它提前折返了。' },
];

const EVENT_MAP = new Map(ADVENTURE_EVENTS.map((event) => [event.id, event]));

export function findEvent(id: string): AdventureEventDef | null {
  return EVENT_MAP.get(id) ?? null;
}

function weightedPick<T extends { weight: number }>(pool: T[], rng: () => number): T {
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng() * total;
  for (const item of pool) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return pool[pool.length - 1];
}

export function rollAdventureEvents(tier: AdventureTierDef, seed: number, risk: number): string[] {
  const used = new Set<string>();
  const out: string[] = [];
  for (let i = 1; i <= tier.eventCount; i += 1) {
    const rng = mulberry32((seed + i * 2654435761) >>> 0);
    const wantsBad = rng() < risk;
    const source = ADVENTURE_EVENTS.filter((event) => {
      if (used.has(event.id)) return false;
      if (event.kind === 'bad') return wantsBad;
      if (wantsBad) return false;
      // T1 的事件池不含「旧物」，避免稀有概率为 0 的空事件
      if (tier.id === 'AD-T1' && event.id === 'AD-EV-06') return false;
      return true;
    });
    if (source.length === 0) {
      out.push('AD-EV-07');
      continue;
    }
    const picked = weightedPick(source, rng);
    out.push(picked.id);
    used.add(picked.id);
    if (picked.early) break;
  }
  return out;
}

export function resolveReturnAt(tier: AdventureTierDef, dispatchedAt: number, events: string[]): number {
  const duration = tierDurationMs(tier);
  if (events.includes('AD-EV-12')) {
    return dispatchedAt + Math.round(duration * 0.8);
  }
  let returnAt = dispatchedAt + duration;
  if (events.includes('AD-EV-10')) {
    returnAt += Math.min(3600 * 1000, Math.round(duration * 0.1));
  }
  return returnAt;
}

/* ---------------- 产出 ---------------- */

function randomCount(rng: () => number, range: [number, number]): number {
  const [min, max] = range;
  return min + Math.floor(rng() * (max - min + 1));
}

function pickMaterial(weights: Record<AdventureMaterial, number>, rng: () => number): AdventureMaterial {
  const roll = rng();
  let acc = 0;
  for (const id of MATERIAL_IDS) {
    acc += weights[id];
    if (roll <= acc) return id;
  }
  return 'wood';
}

function addItem(map: Record<string, number>, key: string, count = 1): void {
  map[key] = (map[key] ?? 0) + count;
}

function sumItems(map: Record<string, number>): number {
  return Object.values(map).reduce((sum, value) => sum + value, 0);
}

function rollBase(tier: AdventureTierDef, seed: number): {
  materialItems: Record<string, number>;
  ingredientItems: Record<string, number>;
} {
  const materialItems: Record<string, number> = {};
  const ingredientItems: Record<string, number> = {};
  if (tier.fixedMaterials) {
    for (const [material, count] of Object.entries(tier.fixedMaterials)) {
      if (count && count > 0) addItem(materialItems, material, count);
    }
    return { materialItems, ingredientItems };
  }
  if (tier.id === 'AD-T1') {
    // T1 的食材 0–1 在派遣时由 seed 决定，结算不再重 roll
    const mRng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    const materialTotal = randomCount(mRng, tier.materials);
    for (let i = 0; i < materialTotal; i += 1) {
      addItem(materialItems, pickMaterial(tier.weights, mRng));
    }
    const iRng = mulberry32((seed ^ 0x51ed270b) >>> 0);
    const ingredientTotal = randomCount(iRng, tier.ingredients);
    for (let i = 0; i < ingredientTotal; i += 1) {
      addItem(ingredientItems, INGREDIENT_IDS[Math.floor(iRng() * INGREDIENT_IDS.length)]);
    }
    return { materialItems, ingredientItems };
  }
  const mRng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const materialTotal = randomCount(mRng, tier.materials);
  for (let i = 0; i < materialTotal; i += 1) {
    addItem(materialItems, pickMaterial(tier.weights, mRng));
  }
  const iRng = mulberry32((seed ^ 0x51ed270b) >>> 0);
  const ingredientTotal = randomCount(iRng, tier.ingredients);
  for (let i = 0; i < ingredientTotal; i += 1) {
    addItem(ingredientItems, INGREDIENT_IDS[Math.floor(iRng() * INGREDIENT_IDS.length)]);
  }
  return { materialItems, ingredientItems };
}

function scaleItems(map: Record<string, number>, factor: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(map)) {
    const scaled = Math.floor(value * factor);
    if (scaled > 0) out[key] = scaled;
  }
  return out;
}

interface RareRoll {
  rareId: string | null;
  fallbackIngredients: number;
}

function rollRare(
  data: SaveData,
  tier: AdventureTierDef,
  bigSuccess: boolean,
  events: string[],
  seed: number
): RareRoll {
  if (tier.rareChance <= 0) return { rareId: null, fallbackIngredients: 0 };
  const main = mulberry32((seed ^ 0x7f4a7c15) >>> 0);
  let hit = main() < tier.rareChance + (bigSuccess ? 0.05 : 0);
  if (!hit && events.includes('AD-EV-06')) {
    const extra = mulberry32((seed ^ 0x1234567) >>> 0);
    hit = extra() < tier.rareChance;
  }
  if (!hit) return { rareId: null, fallbackIngredients: 0 };
  const owned = new Set([...data.collection, ...data.codex.mementos]);
  const unowned = MEMENTO_IDS.filter((id) => !owned.has(id));
  if (unowned.length === 0) return { rareId: null, fallbackIngredients: 2 };
  const index = Math.min(unowned.length - 1, Math.floor(main() * unowned.length));
  return { rareId: unowned[index], fallbackIngredients: 0 };
}

export interface SettlementOptions {
  recalled?: boolean;
}

/** 归来结算：只算一次，写入 pendingResult；领取时才入库 */
export function buildSettlement(
  data: SaveData,
  active: AdventureActive,
  now: number,
  options: SettlementOptions = {}
): AdventurePending {
  const tier = findTier(active.tierId) ?? ADVENTURE_TIERS[0];
  const duration = tierDurationMs(tier);
  const recalled = options.recalled === true || active.recalled;
  const elapsed = clamp(now - active.dispatchedAt, 0, duration);

  if (recalled) {
    const base = rollBase(tier, active.eventSeed);
    const factor = (elapsed / duration) * 0.5;
    const materialItems = scaleItems(base.materialItems, factor);
    const ingredientItems = scaleItems(base.ingredientItems, factor);
    const scaledMaterials = sumItems(materialItems);
    if (scaledMaterials === 0 && sumItems(base.materialItems) > 0) {
      materialItems.wood = 1;
    }
    const resonance = Math.max(1, Math.round(tier.resonance * factor));
    const baseMaterials = sumItems(materialItems);
    const baseIngredients = sumItems(ingredientItems);
    return {
      tierId: tier.id,
      dispatchedAt: active.dispatchedAt,
      returnedAt: now,
      base: { materials: baseMaterials, ingredients: baseIngredients, resonance },
      bonus: { materials: 0, ingredients: 0, resonance: 0 },
      materialItems,
      ingredientItems,
      rareId: null,
      eventIds: [],
      earlyReturn: false,
      bigSuccess: false,
      recalled: true,
      claimed: false,
    };
  }

  const base = rollBase(tier, active.eventSeed);
  const materialItems: Record<string, number> = { ...base.materialItems };
  const ingredientItems: Record<string, number> = { ...base.ingredientItems };
  let resonanceBonus = 0;
  let goodCount = 0;
  let badCount = 0;
  let earlyReturn = false;

  const bonusRng = mulberry32((active.eventSeed ^ 0x2c1b3c6d) >>> 0);
  const materialBonusRng = mulberry32((active.eventSeed ^ 0x77a3f00d) >>> 0);

  for (const id of active.events) {
    const event = findEvent(id);
    if (!event) continue;
    if (event.kind === 'good') goodCount += 1;
    if (event.kind === 'bad') badCount += 1;
    if (event.early) earlyReturn = true;
    if (event.ingredients) {
      for (let i = 0; i < event.ingredients; i += 1) {
        addItem(ingredientItems, INGREDIENT_IDS[Math.floor(bonusRng() * INGREDIENT_IDS.length)]);
      }
    }
    if (event.materials) {
      for (let i = 0; i < event.materials; i += 1) {
        const material =
          event.materialKind === 'dew'
            ? materialBonusRng() < 0.5
              ? 'dew'
              : 'ore'
            : pickMaterial(tier.weights, materialBonusRng);
        addItem(materialItems, material);
      }
    }
    if (event.resonance) resonanceBonus += event.resonance;
  }

  const bigSuccess = badCount === 0 && goodCount >= 2;
  const rare = rollRare(data, tier, bigSuccess, active.events, active.eventSeed);
  if (rare.fallbackIngredients > 0) {
    for (let i = 0; i < rare.fallbackIngredients; i += 1) {
      addItem(ingredientItems, INGREDIENT_IDS[Math.floor(bonusRng() * INGREDIENT_IDS.length)]);
    }
  }

  let finalMaterialItems = materialItems;
  let finalIngredientItems = ingredientItems;
  let resonance = tier.resonance + resonanceBonus;

  if (bigSuccess) {
    finalMaterialItems = scaleItems(finalMaterialItems, 1.2);
    finalIngredientItems = scaleItems(finalIngredientItems, 1.2);
    resonance = Math.round(resonance * 1.2);
  }
  if (earlyReturn) {
    finalMaterialItems = scaleItems(finalMaterialItems, 0.8);
    finalIngredientItems = scaleItems(finalIngredientItems, 0.8);
    resonance = Math.round(resonance * 0.8);
  }
  if (sumItems(finalMaterialItems) === 0 && sumItems(base.materialItems) > 0) {
    finalMaterialItems.wood = 1;
  }

  const baseMaterials = sumItems(base.materialItems);
  const baseIngredients = sumItems(base.ingredientItems);
  const finalMaterials = sumItems(finalMaterialItems);
  const finalIngredients = sumItems(finalIngredientItems);

  return {
    tierId: tier.id,
    dispatchedAt: active.dispatchedAt,
    returnedAt: earlyReturn ? active.dispatchedAt + Math.round(duration * 0.8) : active.returnAt,
    base: {
      materials: Math.max(1, baseMaterials),
      ingredients: baseIngredients,
      resonance: tier.resonance,
    },
    bonus: {
      materials: Math.max(0, finalMaterials - baseMaterials),
      ingredients: Math.max(0, finalIngredients - baseIngredients),
      resonance: Math.max(0, resonance - tier.resonance),
    },
    materialItems: finalMaterialItems,
    ingredientItems: finalIngredientItems,
    rareId: rare.rareId,
    eventIds: active.events.slice(),
    earlyReturn,
    bigSuccess,
    recalled: false,
    claimed: false,
  };
}

/* ---------------- 时间切片与离线小事 ---------------- */

export interface OfflineSlices {
  totalMs: number;
  adventureMs: number;
  idleMs: number;
}

/**
 * 离线时间切片：冒险段与小事段互斥，不重叠。
 * active 保留到领取，归来后到登录前的时段只算 idleSpan。
 */
export function computeOfflineSlices(
  lastSeenAt: number,
  active: AdventureActive | null,
  now: number
): OfflineSlices {
  const start = active ? Math.max(lastSeenAt, active.dispatchedAt) : lastSeenAt;
  const totalMs = clamp(now - start, 0, OFFLINE_CAP_MS);
  const adventureMs = active
    ? clamp(Math.min(now, active.returnAt) - start, 0, totalMs)
    : 0;
  return { totalMs, adventureMs, idleMs: Math.max(0, totalMs - adventureMs) };
}

export function offlineEventCount(idleMs: number): number {
  // 低于 1 分钟不弹回访卡，避免每次刷新都被当成离线
  if (idleMs < 60 * 1000) return 0;
  if (idleMs < 3600 * 1000) return 1;
  if (idleMs < 6 * 3600 * 1000) return 2;
  return 3;
}

export interface OfflinePlan {
  events: OfflineEvent[];
  materials: Record<string, number>;
  ingredients: Record<string, number>;
}

/** 离线小事：材料必出 1 件；不发绒币、不发共鸣 */
export function buildOfflinePlan(idleMs: number, seed: number, now: number): OfflinePlan {
  const count = offlineEventCount(idleMs);
  const events: OfflineEvent[] = [];
  const materials: Record<string, number> = {};
  const ingredients: Record<string, number> = {};
  if (count === 0) return { events, materials, ingredients };

  const start = now - idleMs;
  const step = idleMs / (count + 1);
  const rng = mulberry32(seed >>> 0);

  for (let i = 0; i < count; i += 1) {
    const at = Math.round(start + step * (i + 1));
    if (i === 0 && idleMs >= OFFLINE_MATERIAL_MIN_MS) {
      const units = 1 + Math.floor(rng() * 3);
      for (let u = 0; u < units; u += 1) {
        const roll = rng();
        const key = roll < 0.4 ? 'wood' : roll < 0.75 ? 'fiber' : roll < 0.9 ? 'dew' : 'ore';
        addItem(materials, key);
      }
      events.push({
        id: `offline-material-${seed}-${i}`,
        kind: 'material',
        text: '门口堆着它自己拖回来的木片和纤维。',
        at,
        claimed: false,
      });
      continue;
    }
    if (i === 1) {
      const units = 1 + Math.floor(rng() * 2);
      for (let u = 0; u < units; u += 1) {
        addItem(ingredients, INGREDIENT_IDS[Math.floor(rng() * INGREDIENT_IDS.length)]);
      }
      events.push({
        id: `offline-gift-${seed}-${i}`,
        kind: 'visitorGift',
        text: '有访客来过，在门口留了一小包食材。',
        at,
        claimed: false,
      });
      continue;
    }
    if (rng() < 0.5) {
      events.push({
        id: `offline-learn-${seed}-${i}`,
        kind: 'idleLearn',
        text: '它自己学会了一个新动作，正等你来看。',
        at,
        claimed: false,
      });
    } else {
      events.push({
        id: `offline-journal-${seed}-${i}`,
        kind: 'journalLine',
        text: '它把爪子搭在门槛上，看了一会儿门口的路。',
        at,
        claimed: false,
      });
    }
  }
  return { events, materials, ingredients };
}

export function applyOfflinePlan(data: SaveData, plan: OfflinePlan): void {
  for (const [key, value] of Object.entries(plan.materials)) addItem(data.inventory, key, value);
  for (const [key, value] of Object.entries(plan.ingredients)) addItem(data.inventory, key, value);
}
