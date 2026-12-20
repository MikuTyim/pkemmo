import {
  COINS_INITIAL,
  DRY_FOOD_DAILY,
  DRY_FOOD_MAX,
  FOOD_IDS,
  FOOD_STOCK_START,
  FULLNESS_MAX,
  FURNITURE_OWNED_LIMIT,
  INVENTORY_ITEM_MAX,
  INVENTORY_QUOTA_DAILY,
  INVENTORY_QUOTA_MAX,
  LEGACY_MEMENTO_MAP,
  NEEDS_DEFAULT,
  PURCHASE_LOG_LIMIT,
  SAVE_VERSION,
  SLOT_IDS,
  type SlotId,
  type SpeciesId,
} from './constants.ts';
import { mulberry32, type Appearance } from './rng.ts';
import { dayKey } from './time.ts';
import {
  ALBUM_LIMIT,
  ALBUM_SLOT_LIMIT,
  acceptAlbumEntries,
  migrateAlbumSlots,
  acceptPlacements,
  type PlacementInput,
} from './placement.ts';
import { recomputeYardTags, type YardTagCounts } from './homestead.ts';
import { INITIAL_ROSTER, STARTER_ROSTER, rosterIdForSpecies } from '../data/roster.ts';
import { beastTraits } from '../data/arrival.ts';
import { isTaleId } from '../data/tales.ts';
import type { BeastReason } from './beast.ts';
import { CROWN_ART } from '../data/identityArt.ts';
import {
  CONSUMABLE_CATALOG,
  DAILY_GOAL_CATALOG,
  FURNITURE_CATALOG,
  RECIPE_CATALOG,
  VISITOR_CATALOG,
} from '../data/content.ts';
import { weekKey, type WeekState } from './weekly.ts';

/** 合法族冠 id：旧档/手改档里的未知值在归一化时丢弃 */
const CROWN_IDS = new Set(CROWN_ART.map((crown) => crown.artId));
/** 合法家具 id：owned 只保留当前 24 件表内的 id */
const FURNITURE_IDS = new Set(FURNITURE_CATALOG.map((item) => item.id));
/** 朋友礼里的家具 id：与访客表 friendGiftId 同源，不另写名单 */
const FURNITURE_GIFT_IDS = new Set(
  VISITOR_CATALOG.map((item) => item.friendGiftId).filter((id) => FURNITURE_IDS.has(id))
);
/** 合法委托 id：导入档只接受 DAILY_GOAL_CATALOG 内的 DG 编号 */
const ORDER_IDS = new Set(DAILY_GOAL_CATALOG.map((row) => row.id));
/** 合法库存 id：食物、四种材料、食谱食材、商城耗材 */
const INVENTORY_IDS = new Set<string>([
  ...FOOD_IDS,
  'wood',
  'fiber',
  'dew',
  'ore',
  ...RECIPE_CATALOG.flatMap((row) => row.ingredients.map((item) => item.itemId)),
  ...CONSUMABLE_CATALOG.flatMap((row) => row.grants.map((item) => item.itemId)),
]);

export type ActionId = 'study' | 'play' | 'feed';
export type WeatherId = 'sunny' | 'rainy' | 'foggy';

export interface Stats {
  vigor: number;
  wit: number;
  bond: number;
}

export interface Needs {
  fullness: number;
  mood: number;
  neat: number;
}

export interface Personality {
  lively: number;
  clingy: number;
  curious: number;
}

export interface CreaturePrefs {
  foodId: string;
  weather: WeatherId;
  yardTag: string;
}

export interface CreatureState {
  personality: Personality;
  bond: number;
  prefs: CreaturePrefs;
  needs: Needs;
  /** W2-01：上次结算属性衰减的时刻；旧档缺省按 lastSeenAt */
  needsAt: number;
  idle: { id: string; since: number };
}

/** 小院网格与上限：定义在 data/yardGrid.ts，这里再导出以保持旧引用可用 */
import {
  YARD_GRID_CELLS,
  YARD_GRID_COLS,
  YARD_GRID_ROWS,
  YARD_PLACED_LIMIT,
  YARD_PRESET_ITEM_LIMIT,
} from '../data/yardGrid.ts';
export {
  YARD_GRID_CELLS,
  YARD_GRID_COLS,
  YARD_GRID_ROWS,
  YARD_PLACED_LIMIT,
  YARD_PRESET_ITEM_LIMIT,
};
/** 每条合影最多记录 8 件家具的元数据；相册最多 30 条，第 31 条淘汰最旧 */
export { ALBUM_LIMIT, ALBUM_SLOT_LIMIT };

export interface PlacedFurniture {
  id: string;
  furnitureId: string;
  /** 旧坐标（0~1 归一化）：只读兼容旧档，不再写回 */
  x: number;
  y: number;
  /** 格坐标 0..5，与 x/y 并存；旧档由 floor(x*6) 折算 */
  cx: number;
  cy: number;
  /** 朝向角度 0/90/180/270，可用档位由家具表的 rot（2/4）决定 */
  rot: number;
  layer: number;
  color: number;
}

export interface LayoutPreset {
  name: string;
  items: PlacedFurniture[];
}

export interface HomesteadState {
  /** 子版本：1=旧坐标，2=格坐标；不换存档 key */
  ver: number;
  unlockedAreas: string[];
  /** 已合成/已拥有的家具 id */
  owned: string[];
  placed: PlacedFurniture[];
  presets: LayoutPreset[];
  comfort: number;
  /** 六标签计数：只含 count>0 的键；由 placed 重算，不手写 */
  tags: YardTagCounts;
}

/** 合影里的一件家具：只存元数据，不存位图 */
export interface AlbumSlotMeta {
  furnitureId: string;
  cx: number;
  cy: number;
  rot: number;
  color: number;
}

/** 相册条目：一次合影一条，幂等键为 `subjectKind + subjectId + dayKey` */
export interface AlbumEntry {
  id: string;
  subjectId: string;
  subjectKind: 'visitor' | 'beast';
  dayKey: string;
  at: number;
  slots: AlbumSlotMeta[];
}

/** 相册：≤30 条，按 at 倒序（新在前）；不存位图 base64 */
export interface AlbumState {
  entries: AlbumEntry[];
}

export type WardrobeSlots = Record<SlotId, string | null>;

export interface WardrobePreset {
  name: string;
  slots: WardrobeSlots;
}

/** 装扮预设：8 槽 + 主色/辅色，2 位；与家具布局预设分开存 */
export interface OutfitPreset {
  name: string;
  slots: WardrobeSlots;
  primary: number;
  secondary: number | null;
}

export interface WardrobeState {
  owned: string[];
  slots: WardrobeSlots;
  presets: WardrobePreset[];
  outfitPresets: OutfitPreset[];
  palette: { primary: number; secondary: number | null };
  /** 族冠：与 slots.head 同槽互斥，同一时刻只戴一件；A-2 才渲染 */
  crown: string | null;
}

export interface PurchaseRecord {
  itemId: string;
  price: number;
  at: number;
}

export interface WalletState {
  coins: number;
  earnedTotal: number;
  spentTotal: number;
  purchases: PurchaseRecord[];
}

export interface CodexState {
  creatures: string[];
  visitors: string[];
  recipes: string[];
  furniture: string[];
  mementos: string[];
}

export interface JournalEntry {
  id: string;
  dayKey: string;
  seed: number;
  weather: WeatherId;
  lines: string[];
  visitorIds: string[];
  gains: string[];
  stickerId: string | null;
  note: string;
  createdAt: number;
}

export type OfflineEventKind = 'material' | 'visitorGift' | 'idleLearn' | 'journalLine';

export interface OfflineEvent {
  id: string;
  kind: OfflineEventKind;
  text: string;
  at: number;
  claimed: boolean;
}

export interface OfflineState {
  lastLeftAt: number;
  events: OfflineEvent[];
}

/** 首次引导进度：摸头 → 日常 → 首购 → 穿上；降级时第三步改为看一件商品 */
export interface GuideState {
  step: number;
  done: boolean;
  bought: boolean;
  viewed: boolean;
}

/** 红点已读时间：只加字段，不改存档 key */
export interface UiState {
  lastSeen: {
    codexAt: number;
    journalAt: number;
  };
  codexSeen: number;
  /** 动效开关：默认开 */
  motion: boolean;
  guide: GuideState;
  /** 已展示过的回归提示 ID，最多 3 条 */
  tips: string[];
  /** W2-11：今日小结已展示的逻辑日，避免同日重复弹 */
  summaryDay: string;
}

/** 成就：已入账 ID，幂等防重复发币 */
export interface AchievementState {
  claimed: string[];
}

/** 访客朋友礼：本版只落档，等食谱/家具开放后补发 */
export interface PendingGift {
  id: string;
  from: string;
  dayKey: string;
}

/** 当前在场访客：停留窗口、互动次数；刷新后在窗口内仍在 */
export interface VisitorSession {
  id: string;
  arrivedAt: number;
  leaveAt: number;
  headCount: number;
}

/** 门口包裹：离开时留下 1 个，未领取会一直保留 */
export interface DoorGift {
  from: string;
  itemId: string;
  dayKey: string;
}

export interface VisitorState {
  today: string[];
  friends: string[];
  affinity: Record<string, number>;
  lastVisitDay: string | null;
  pendingGift: PendingGift[];
  /** 本逻辑日是否已经判定过（每逻辑日 1 次） */
  judgeDay: string;
  /** 连续无客天数，用于第 4 天保底 */
  missStreak: number;
  current: VisitorSession | null;
  /** 门口包裹：串行队列，人客与兽客同日各留一份，先到先领 */
  doorQueue: DoorGift[];
  /** 首日首次手作/布置后的 VS-01 到访截止时间；0=未触发 */
  welcomeDueAt: number;
  /** 首日 VS-01 已完成到访 */
  welcomeDone: boolean;
}

/* ---------------- P-11 兽客（来院链路） ---------------- */

/** 在场兽客：停留到次日 06:00 或首次互动，无 30 分钟倒计时 */
export interface BeastSession {
  id: string;
  arrivedAt: number;
  /** 首次互动已结算；结算即离开 */
  interacted: boolean;
}

/**
 * 兽客状态：与人客 `visitors` 完全独立的一套判定与停留。
 * 字段名对齐 P-11 §3／§10／§12：`lastJudgeDayKey`、`missStreak`、`beastVisits`。
 */
export interface BeastState {
  /** S1 缓存键：相等时直接返回 `lastPick`，不重掷 */
  lastJudgeDayKey: string;
  /** 当日判定缓存；`id == null` 表示当日无客，只影响内部状态 */
  lastPick: { id: string | null; reason: BeastReason } | null;
  /** 连续无客天数：仅 `none` +1，成功清零，每日最多 +1 */
  missStreak: number;
  /** 上一次到院兽客；§8 昨日同只降权用 */
  lastBeastId: string | null;
  /** §12 beastVisits：每只到访次数（含本次），台词按 `(visits-1) % 3` */
  visits: Record<string, number>;
  /** §12 lastVisitDay：每只上次到访日键 */
  lastVisitDay: Record<string, string>;
  current: BeastSession | null;
}

/* ---------------- P-07 点触互动 ---------------- */

export type TouchKind = 'head' | 'tease' | 'feed' | 'brush';

export interface TouchCounts {
  head: number;
  tease: number;
  feed: number;
  brush: number;
  chat: number;
  photo: number;
}

export interface TouchSave {
  dayKey: string;
  counts: TouchCounts;
  lastAt: { head: number; tease: number; brush: number };
  antiSpamUntil: number;
  totalEffective: number;
}

/* ---------------- P-07 远行冒险 ---------------- */

export type AdventureTierId = 'AD-T0' | 'AD-T1' | 'AD-T2' | 'AD-T3' | 'AD-T4';

export interface AdventureActive {
  tierId: AdventureTierId;
  dispatchedAt: number;
  returnAt: number;
  eventSeed: number;
  events: string[];
  riskSnapshot: number;
  foodId: string;
  recalled: boolean;
  completed: boolean;
}

export interface AdventureReward {
  materials: number;
  ingredients: number;
  resonance: number;
}

export interface AdventurePending {
  tierId: AdventureTierId;
  dispatchedAt: number;
  returnedAt: number;
  base: AdventureReward;
  bonus: AdventureReward;
  /** 按材料类型展开的实际入库数量 */
  materialItems: Record<string, number>;
  ingredientItems: Record<string, number>;
  rareId: string | null;
  eventIds: string[];
  earlyReturn: boolean;
  bigSuccess: boolean;
  recalled: boolean;
  claimed: boolean;
}

export interface AdventureSave {
  active: AdventureActive | null;
  dayKey: string;
  dailyCount: number;
  remoteTouchDayKey: string;
  remoteTouchUsed: boolean;
  pendingResult: AdventurePending | null;
  totalCompleted: number;
  lastResultAt: number;
  /** W2-02 干粮：独立路粮库存，远行优先扣，不参与正餐喂食 */
  dryFood: number;
}

export interface SaveData {
  version: number;
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  level: number;
  exp: number;
  stats: Stats;
  dailyExp: number;
  feedCount: number;
  goalClaimed: boolean;
  goalPicked: string | null;
  /** 累计完成每日目标次数，用于成就 */
  goalClaims: number;
  /** 委托：最近一次抽单／结算的逻辑日（与 legacy goal* 分离） */
  orderDay: string;
  /** 委托：当日三选一选中的 DG id，选中即锁 */
  orderPicked: string | null;
  /** 委托：当日委托已结算（每日最多 1 单，15 绒币） */
  orderDone: boolean;
  /** 委托：连续完成天数，仅手帐句与印章，不发币 */
  orderStreak: number;
  collection: string[];
  dayKey: string;
  lastSeenAt: number;
  createdAt: number;
  creature: CreatureState;
  homestead: HomesteadState;
  album: AlbumState;
  wardrobe: WardrobeState;
  wallet: WalletState;
  inventory: Record<string, number>;
  /** 材料配额：当日剩余可发放材料数（0–24） */
  inventoryQuotaLeft: number;
  /** 材料配额最近重置的逻辑日 */
  inventoryQuotaDay: string;
  /** G14 共处计次：家具 id → 最近播放的逻辑日；≤24 键
   *  V3.1 偏离登记：定稿写 homestead.cozyUsed，实现落在存档顶层 cozy（按顶层定稿，不做迁移）。
   */
  cozy: Record<string, string>;
  codex: CodexState;
  journal: JournalEntry[];
  /** V3.3-A 见闻/小传：30 契兽 + 8 访客的已解锁 id，幂等 */
  tales: string[];
  /** 见闻短语最近 5 条，保证同一行为 5 次内不重复 */
  taleLines: string[];
  /** 食谱食材配给最近补齐的逻辑日 */
  pantryDay: string;
  visitors: VisitorState;
  /** P-11 兽客：与人客独立判定、独立停留 */
  beast: BeastState;
  achievements: AchievementState;
  ui: UiState;
  offline: OfflineState;
  touch: TouchSave;
  adventure: AdventureSave;
  /** W4-03 周循环：周键、本周 2 位指定访客、周签是否已领 */
  week: WeekState;
}

export type SaveParse =
  | { ok: true; data: SaveData; migratedFrom: number | null }
  | { ok: false; reason: 'json' | 'shape' | 'version' | 'core'; detail: string };

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback;
}

function bool(v: unknown): boolean {
  return v === true;
}

function stringList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((item): item is string => typeof item === 'string');
}

/** owned 归一化：去重 → 只留当前家具表 id → 截断到 24 */
export function normalizeOwnedFurniture(v: unknown): string[] {
  const ids = new Set<string>();
  for (const id of stringList(v)) {
    if (FURNITURE_IDS.has(id)) ids.add(id);
  }
  return [...ids].slice(0, FURNITURE_OWNED_LIMIT);
}

/** 库存白名单：未知 id 由归一化丢弃 */
export function isInventoryItem(id: string): boolean {
  return INVENTORY_IDS.has(id);
}

function roundInt(v: number, min: number, max: number): number {
  return clamp(Math.round(v), min, max);
}

const PREF_FOOD_IDS = ['moss', 'candy', 'jelly'];
const PREF_WEATHERS: WeatherId[] = ['sunny', 'rainy', 'foggy'];
const PREF_YARD_TAGS = ['向阳', '阴凉', '湿润', '花香', '温暖', '安静'];

function pick<T>(arr: readonly T[], seed: number, salt: number): T {
  const rng = mulberry32((seed ^ salt) >>> 0);
  return arr[Math.floor(rng() * arr.length)];
}

export function personalityFromSeed(seed: number): Personality {
  const rng = mulberry32(seed >>> 0);
  const axis = () => 30 + Math.floor(rng() * 41);
  return { lively: axis(), clingy: axis(), curious: axis() };
}

export function preferencesFromSeed(seed: number): CreaturePrefs {
  return {
    foodId: pick(PREF_FOOD_IDS, seed >>> 0, 0x51ed),
    weather: pick(PREF_WEATHERS, seed >>> 0, 0x2c1b),
    yardTag: pick(PREF_YARD_TAGS, seed >>> 0, 0x77a3),
  };
}

export function emptyWardrobeSlots(): WardrobeSlots {
  const slots = {} as WardrobeSlots;
  for (const id of SLOT_IDS) slots[id] = null;
  return slots;
}

function defaultCreature(
  seed: number,
  needs: Needs,
  bond = 0,
  now = 0
): CreatureState {
  return {
    personality: personalityFromSeed(seed),
    bond: clamp(Math.round(bond), 0, 100),
    prefs: preferencesFromSeed(seed),
    needs: {
      fullness: clamp(needs.fullness, 0, FULLNESS_MAX),
      mood: clamp(needs.mood, 0, 100),
      neat: clamp(needs.neat, 0, 100),
    },
    needsAt: now,
    idle: { id: 'nap', since: now },
  };
}

function defaultHomestead(): HomesteadState {
  return {
    ver: 2,
    unlockedAreas: ['front'],
    owned: [],
    placed: [],
    presets: [],
    comfort: 0,
    // 空院按 P-11 输出 {}；运行期只含 count>0 的键
    tags: {} as YardTagCounts,
  };
}

function defaultAlbum(): AlbumState {
  return { entries: [] };
}

function defaultWardrobe(colorIndex: number): WardrobeState {
  return {
    owned: [],
    slots: emptyWardrobeSlots(),
    presets: [],
    outfitPresets: [],
    palette: { primary: colorIndex, secondary: null },
    crown: null,
  };
}

function defaultWallet(coins: number): WalletState {
  return {
    coins,
    earnedTotal: coins,
    spentTotal: 0,
    purchases: [],
  };
}

function defaultCodex(_species: SpeciesId, mementos: string[]): CodexState {
  return {
    creatures: INITIAL_ROSTER.slice(),
    visitors: [],
    recipes: [],
    furniture: [],
    mementos: mementos.slice(),
  };
}

function defaultVisitors(): VisitorState {
  return {
    today: [],
    friends: [],
    affinity: {},
    lastVisitDay: null,
    pendingGift: [],
    judgeDay: '',
    missStreak: 0,
    current: null,
    doorQueue: [],
    welcomeDueAt: 0,
    welcomeDone: false,
  };
}

function defaultBeast(): BeastState {
  return {
    lastJudgeDayKey: '',
    lastPick: null,
    missStreak: 0,
    lastBeastId: null,
    visits: {},
    lastVisitDay: {},
    current: null,
  };
}

function defaultTouch(now: number): TouchSave {
  return {
    dayKey: dayKey(now),
    counts: { head: 0, tease: 0, feed: 0, brush: 0, chat: 0, photo: 0 },
    lastAt: { head: 0, tease: 0, brush: 0 },
    antiSpamUntil: 0,
    totalEffective: 0,
  };
}

function defaultAdventure(now: number): AdventureSave {
  return {
    active: null,
    dayKey: dayKey(now),
    dailyCount: 0,
    remoteTouchDayKey: dayKey(now),
    remoteTouchUsed: false,
    pendingResult: null,
    totalCompleted: 0,
    lastResultAt: 0,
    dryFood: DRY_FOOD_DAILY,
  };
}

function defaultInventory(): Record<string, number> {
  const inventory: Record<string, number> = {};
  for (const id of FOOD_IDS) inventory[id] = FOOD_STOCK_START;
  return inventory;
}

export interface InventoryQuota {
  left: number;
  day: string;
}

/** 材料配额默认值：新档与旧档都从“今天已拨 12 点”起步 */
export function defaultInventoryQuota(now: number): InventoryQuota {
  return { left: INVENTORY_QUOTA_DAILY, day: dayKey(now) };
}

/** 委托 4 字段默认值：旧档缺失时按“今日未抽、未完成、连击 0”兜底 */
export const defaultOrderDay = (): string => '';
export const defaultOrderPicked = (): string | null => null;
export const defaultOrderDone = (): boolean => false;
export const defaultOrderStreak = (): number => 0;

/** G14 共处计次默认值：空表，读档按 catalog 剪枝 */
export const defaultCozy = (): Record<string, string> => ({});

export function newSave(input: {
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  stats: Stats;
  now: number;
}): SaveData {
  const needs: Needs = { ...NEEDS_DEFAULT };
  const quota = defaultInventoryQuota(input.now);
  return {
    version: SAVE_VERSION,
    name: input.name,
    species: input.species,
    colorIndex: input.colorIndex,
    appearance: { ...input.appearance },
    level: 1,
    exp: 0,
    stats: { ...input.stats },
    dailyExp: 0,
    feedCount: 0,
    goalClaimed: false,
    goalPicked: null,
    goalClaims: 0,
    orderDay: defaultOrderDay(),
    orderPicked: defaultOrderPicked(),
    orderDone: defaultOrderDone(),
    orderStreak: defaultOrderStreak(),
    collection: [],
    dayKey: dayKey(input.now),
    lastSeenAt: input.now,
    createdAt: input.now,
    creature: defaultCreature(input.appearance.seed, needs, input.stats.bond, input.now),
    homestead: defaultHomestead(),
    album: defaultAlbum(),
    wardrobe: defaultWardrobe(input.colorIndex),
    wallet: defaultWallet(COINS_INITIAL),
    inventory: defaultInventory(),
    inventoryQuotaLeft: quota.left,
    inventoryQuotaDay: quota.day,
    cozy: defaultCozy(),
    codex: defaultCodex(input.species, []),
    journal: [],
    tales: [],
    taleLines: [],
    pantryDay: '',
    visitors: defaultVisitors(),
    beast: defaultBeast(),
    achievements: { claimed: [] },
    ui: {
      lastSeen: { codexAt: 0, journalAt: 0 },
      codexSeen: 0,
      motion: true,
      guide: { step: 1, done: false, bought: false, viewed: false },
      tips: [],
      summaryDay: '',
    },
    offline: { lastLeftAt: input.now, events: [] },
    touch: defaultTouch(input.now),
    adventure: defaultAdventure(input.now),
    week: { key: weekKey(input.now), signed: false, visits: [] },
  };
}

function normalizeCore(p: Record<string, unknown>): {
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  level: number;
  exp: number;
  stats: Stats;
} | null {
  const species = p.species;
  if (species !== 'bud' && species !== 'crystal' && species !== 'tide') return null;
  if (typeof p.name !== 'string' || p.name.trim().length === 0) return null;
  if (typeof p.level !== 'number' || typeof p.exp !== 'number') return null;
  if (!isRecord(p.stats) || !isRecord(p.appearance)) return null;
  const seed = Math.max(1, Math.round(num(p.appearance.seed, 1)));
  return {
    name: p.name,
    species,
    colorIndex: roundInt(num(p.colorIndex, 0), 0, 11),
    appearance: {
      crown: roundInt(num(p.appearance.crown, 0), 0, 2),
      back: roundInt(num(p.appearance.back, 0), 0, 1),
      pattern: roundInt(num(p.appearance.pattern, 0), 0, 2),
      eyes: roundInt(num(p.appearance.eyes, 0), 0, 1),
      seed,
    },
    level: roundInt(p.level, 1, 10),
    exp: Math.max(0, Math.round(p.exp)),
    stats: {
      vigor: clamp(num(p.stats.vigor, 0), 0, 1000),
      wit: clamp(num(p.stats.wit, 0), 0, 1000),
      bond: clamp(num(p.stats.bond, 0), 0, 1000),
    },
  };
}

function normalizeNeeds(p: Record<string, unknown>, legacyMood: unknown, legacyFullness: unknown): Needs {
  const needs = isRecord(p.needs) ? p.needs : {};
  return {
    fullness: clamp(num(needs.fullness, num(legacyFullness, NEEDS_DEFAULT.fullness)), 0, FULLNESS_MAX),
    mood: clamp(num(needs.mood, num(legacyMood, NEEDS_DEFAULT.mood)), 0, 100),
    neat: clamp(num(needs.neat, NEEDS_DEFAULT.neat), 0, 100),
  };
}

function normalizeCreature(
  p: Record<string, unknown>,
  seed: number,
  legacyMood: unknown,
  legacyFullness: unknown,
  legacyBond: number,
  now: number
): CreatureState {
  const raw = isRecord(p.creature) ? p.creature : {};
  const base = defaultCreature(seed, normalizeNeeds(raw, legacyMood, legacyFullness), legacyBond, now);
  const personality = isRecord(raw.personality) ? raw.personality : {};
  const prefs = isRecord(raw.prefs) ? raw.prefs : {};
  const idle = isRecord(raw.idle) ? raw.idle : {};
  const weather = prefs.weather;
  return {
    personality: {
      lively: clamp(num(personality.lively, base.personality.lively), 0, 100),
      clingy: clamp(num(personality.clingy, base.personality.clingy), 0, 100),
      curious: clamp(num(personality.curious, base.personality.curious), 0, 100),
    },
    bond: clamp(num(raw.bond, legacyBond), 0, 100),
    prefs: {
      foodId: str(prefs.foodId, base.prefs.foodId),
      weather:
        weather === 'sunny' || weather === 'rainy' || weather === 'foggy'
          ? weather
          : base.prefs.weather,
      yardTag: str(prefs.yardTag, base.prefs.yardTag),
    },
    needs: normalizeNeeds(raw, legacyMood, legacyFullness),
    needsAt: Math.max(0, Math.round(num(raw.needsAt, now))),
    idle: {
      id: str(idle.id, base.idle.id),
      since: Math.max(0, Math.round(num(idle.since, now))),
    },
  };
}

function normalizePlaced(item: Record<string, unknown>): PlacementInput | null {
  if (typeof item.id !== 'string' || typeof item.furnitureId !== 'string') return null;
  const x = clamp(num(item.x, 0.5), 0, 1);
  const y = clamp(num(item.y, 0.5), 0, 1);
  // 旧档没有 cx/cy：按 floor(x*6) 折算，落格线取 floor，且不回写 x/y；
  // 已有 cx/cy 时原样传入，非整数会由 acceptPlacements 以 'coord' 拦截
  const cx = item.cx === undefined ? Math.floor(x * YARD_GRID_COLS) : num(item.cx, -99);
  const cy = item.cy === undefined ? Math.floor(y * YARD_GRID_ROWS) : num(item.cy, -99);
  return {
    id: item.id,
    furnitureId: item.furnitureId,
    x,
    y,
    cx,
    cy,
    rot: num(item.rot, 0),
    layer: 0,
    color: Math.max(0, Math.round(num(item.color, 0))),
  };
}

function normalizeHomestead(p: Record<string, unknown>): HomesteadState {
  const raw = isRecord(p.homestead) ? p.homestead : {};
  const placedRaw = Array.isArray(raw.placed) ? raw.placed : [];
  const placedInput: PlacementInput[] = [];
  for (const item of placedRaw) {
    if (!isRecord(item)) continue;
    const entry = normalizePlaced(item);
    if (entry) placedInput.push(entry);
  }
  // 非法坐标 / 越界 / 同格重复 / 重复 id / 超 36 件都在这里拦掉
  const placed = acceptPlacements(placedInput).placed;

  const presets: LayoutPreset[] = [];
  const presetRaw = Array.isArray(raw.presets) ? raw.presets : [];
  for (const item of presetRaw.slice(0, 2)) {
    if (!isRecord(item) || typeof item.name !== 'string' || !Array.isArray(item.items)) continue;
    const input: PlacementInput[] = [];
    for (const entry of item.items) {
      if (!isRecord(entry)) continue;
      const placedItem = normalizePlaced(entry);
      if (placedItem) input.push(placedItem);
    }
    const items = acceptPlacements(input).placed.slice(0, YARD_PRESET_ITEM_LIMIT);
    presets.push({ name: item.name, items });
  }
  // 旧档可能只记摆放没记拥有：摆着的家具视为已拥有。
  // 被 acceptPlacements 拦下的件（重叠／越界／已下架）不删除，退回 owned，
  // 合法件继续留在 placed；owned 最终只保留当前家具表内的 id。
  const owned = normalizeOwnedFurniture(raw.owned);
  for (const item of placedInput) {
    if (!owned.includes(item.furnitureId)) owned.push(item.furnitureId);
  }
  // 旧档 tags 是去重数组或缺失：一律从 placed 重算计数，不沿用旧结构
  const tags = recomputeYardTags(placed, FURNITURE_CATALOG).tags;
  return {
    // 迁移完成即写回 2：此后一律按格坐标存储，x/y 只作旧档只读兼容
    ver: 2,
    unlockedAreas: stringList(raw.unlockedAreas).length > 0 ? stringList(raw.unlockedAreas) : ['front'],
    owned: normalizeOwnedFurniture(owned),
    placed,
    presets,
    comfort: clamp(num(raw.comfort, 0), 0, 100),
    tags,
  };
}

/**
 * 相册归一化：
 *  - 新档 `entries` 数组：逐条校验、同 id 去重、按 at 倒序后截断 30；
 *  - 旧档 `slots`（固定 8 槽）：逐槽转成条目（无家具元数据），不丢旧照片。
 */
function normalizeAlbum(p: Record<string, unknown>): AlbumState {
  const raw = isRecord(p.album) ? p.album : {};
  if (Array.isArray(raw.entries)) {
    return { entries: acceptAlbumEntries(raw.entries).entries };
  }
  const legacy = Array.isArray(raw.slots) ? raw.slots : [];
  return { entries: acceptAlbumEntries(migrateAlbumSlots(legacy)).entries };
}

function normalizeSlots(v: unknown): WardrobeSlots {
  const raw = isRecord(v) ? v : {};
  const slots = emptyWardrobeSlots();
  for (const id of SLOT_IDS) {
    const value = raw[id];
    slots[id] = typeof value === 'string' ? value : null;
  }
  return slots;
}

function normalizeWardrobe(p: Record<string, unknown>, colorIndex: number): WardrobeState {
  const raw = isRecord(p.wardrobe) ? p.wardrobe : {};
  const presets: WardrobePreset[] = [];
  const presetRaw = Array.isArray(raw.presets) ? raw.presets : [];
  for (const item of presetRaw.slice(0, 4)) {
    if (!isRecord(item) || typeof item.name !== 'string') continue;
    presets.push({ name: item.name, slots: normalizeSlots(item.slots) });
  }
  const palette = isRecord(raw.palette) ? raw.palette : {};
  const outfitPresets: OutfitPreset[] = [];
  const outfitRaw = Array.isArray(raw.outfitPresets) ? raw.outfitPresets : [];
  for (const item of outfitRaw.slice(0, 2)) {
    if (!isRecord(item) || typeof item.name !== 'string') continue;
    outfitPresets.push({
      name: item.name,
      slots: normalizeSlots(item.slots),
      primary: roundInt(num(item.primary, colorIndex), 0, 11),
      secondary: typeof item.secondary === 'number' ? roundInt(item.secondary, 0, 5) : null,
    });
  }
  return {
    owned: stringList(raw.owned),
    slots: normalizeSlots(raw.slots),
    presets,
    outfitPresets,
    palette: {
      primary: roundInt(num(palette.primary, colorIndex), 0, 11),
      secondary:
        typeof palette.secondary === 'number'
          ? roundInt(palette.secondary, 0, 5)
          : null,
    },
    crown:
      typeof raw.crown === 'string' && CROWN_IDS.has(raw.crown) ? raw.crown : null,
  };
}

function normalizeWallet(p: Record<string, unknown>, fallbackCoins: number): WalletState {
  const raw = isRecord(p.wallet) ? p.wallet : {};
  const purchases: PurchaseRecord[] = [];
  const purchaseRaw = Array.isArray(raw.purchases) ? raw.purchases : [];
  for (const item of purchaseRaw) {
    if (!isRecord(item) || typeof item.itemId !== 'string') continue;
    purchases.push({
      itemId: item.itemId,
      price: Math.max(0, Math.round(num(item.price, 0))),
      at: Math.max(0, Math.round(num(item.at, 0))),
    });
  }
  const coins = clamp(Math.round(num(raw.coins, fallbackCoins)), 0, 1_000_000_000);
  return {
    coins,
    earnedTotal: clamp(Math.round(num(raw.earnedTotal, coins)), 0, 1_000_000_000),
    spentTotal: clamp(Math.round(num(raw.spentTotal, 0)), 0, 1_000_000_000),
    purchases: purchases.slice(-PURCHASE_LOG_LIMIT),
  };
}

function normalizeInventory(p: Record<string, unknown>): Record<string, number> {
  const raw = isRecord(p.inventory) ? p.inventory : {};
  const out: Record<string, number> = {};
  let hasFood = false;
  for (const key of Object.keys(raw)) {
    // 白名单：手改档里的未知 id 直接丢弃
    if (!INVENTORY_IDS.has(key)) continue;
    const count = roundInt(num(raw[key], 0), 0, INVENTORY_ITEM_MAX);
    if (count > 0) out[key] = count;
    else if ((FOOD_IDS as readonly string[]).includes(key)) out[key] = 0;
    if ((FOOD_IDS as readonly string[]).includes(key)) hasFood = true;
  }
  // 旧档没有食物库存：补上初始口粮，避免远行永远不可用
  if (!hasFood) {
    for (const id of FOOD_IDS) out[id] = FOOD_STOCK_START;
  }
  return out;
}

function normalizeInventoryQuota(p: Record<string, unknown>, now: number): InventoryQuota {
  const fallback = defaultInventoryQuota(now);
  return {
    left: roundInt(num(p.inventoryQuotaLeft, fallback.left), 0, INVENTORY_QUOTA_MAX),
    day:
      typeof p.inventoryQuotaDay === 'string' && p.inventoryQuotaDay
        ? p.inventoryQuotaDay
        : fallback.day,
  };
}

/** 共处计次：只留 catalog 内的家具 id 与合法逻辑日，键数 ≤24 */
function normalizeCozy(p: Record<string, unknown>): Record<string, string> {
  const raw = isRecord(p.cozy) ? p.cozy : {};
  const out: Record<string, string> = {};
  let count = 0;
  for (const [id, day] of Object.entries(raw)) {
    if (count >= 24) break;
    if (!FURNITURE_IDS.has(id)) continue;
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    out[id] = day;
    count += 1;
  }
  return out;
}

function normalizeCodex(p: Record<string, unknown>, species: SpeciesId, collection: string[]): CodexState {
  const raw = isRecord(p.codex) ? p.codex : {};
  const creatures = stringList(raw.creatures).map((id) => rosterIdForSpecies(id) ?? id);
  // 新档与旧档都补齐三只初始伙伴，保证图鉴从 3/50 起步
  for (const id of INITIAL_ROSTER) {
    if (!creatures.includes(id)) creatures.push(id);
  }
  const starter = STARTER_ROSTER[species];
  if (!creatures.includes(starter)) creatures.unshift(starter);
  return {
    creatures,
    visitors: stringList(raw.visitors),
    recipes: stringList(raw.recipes),
    furniture: stringList(raw.furniture),
    mementos:
      stringList(raw.mementos).length > 0
        ? stringList(raw.mementos).map((id) => LEGACY_MEMENTO_MAP[id] ?? id)
        : collection.slice(),
  };
}

function normalizeUi(p: Record<string, unknown>): UiState {
  const raw = isRecord(p.ui) ? p.ui : {};
  const lastSeen = isRecord(raw.lastSeen) ? raw.lastSeen : {};
  const hasGuide = isRecord(raw.guide);
  const guide = isRecord(raw.guide) ? raw.guide : {};
  return {
    lastSeen: {
      codexAt: Math.max(0, Math.round(num(lastSeen.codexAt, num(raw.codexAt, 0)))),
      journalAt: Math.max(0, Math.round(num(lastSeen.journalAt, num(raw.journalAt, 0)))),
    },
    codexSeen: Math.max(0, Math.round(num(raw.codexSeen, 0))),
    motion: raw.motion !== false,
    // 旧档没有引导字段：视为已走完，避免老玩家被重置到 G1
    guide: hasGuide
      ? {
          step: roundInt(num(guide.step, 1), 1, 4),
          done: bool(guide.done),
          bought: bool(guide.bought),
          viewed: bool(guide.viewed),
        }
      : { step: 4, done: true, bought: false, viewed: false },
    tips: stringList(raw.tips).slice(0, 3),
    summaryDay: typeof raw.summaryDay === 'string' ? raw.summaryDay : '',
  };
}

/** 见闻解锁集：只留 38 条白名单 id，顺序按存档写入顺序，重复自动去重 */
function normalizeTales(p: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const id of stringList(p.tales)) {
    if (isTaleId(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** 见闻短语最近 5 条：只用于去重，不参与展示顺序 */
function normalizeTaleLines(p: Record<string, unknown>): string[] {
  return stringList(p.taleLines).filter((line) => line.length > 0).slice(-5);
}

function normalizeJournal(p: Record<string, unknown>): JournalEntry[] {
  const raw = Array.isArray(p.journal) ? p.journal : [];
  const entries: JournalEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== 'string' || typeof item.dayKey !== 'string') continue;
    const weather = item.weather;
    entries.push({
      id: item.id,
      dayKey: item.dayKey,
      seed: Math.max(0, Math.round(num(item.seed, 1))),
      weather: weather === 'sunny' || weather === 'rainy' || weather === 'foggy' ? weather : 'sunny',
      lines: stringList(item.lines).slice(0, 3),
      visitorIds: stringList(item.visitorIds),
      gains: stringList(item.gains),
      stickerId: typeof item.stickerId === 'string' ? item.stickerId : null,
      note: str(item.note, '').slice(0, 20),
      createdAt: Math.max(0, Math.round(num(item.createdAt, 0))),
    });
  }
  return entries.slice(-30);
}

function normalizeVisitors(p: Record<string, unknown>): VisitorState {
  const raw = isRecord(p.visitors) ? p.visitors : {};
  const affinity: Record<string, number> = {};
  if (isRecord(raw.affinity)) {
    for (const key of Object.keys(raw.affinity)) {
      affinity[key] = clamp(Math.round(num(raw.affinity[key], 0)), 0, 99);
    }
  }
  return {
    today: stringList(raw.today),
    friends: stringList(raw.friends),
    affinity,
    lastVisitDay: typeof raw.lastVisitDay === 'string' ? raw.lastVisitDay : null,
    pendingGift: normalizePendingGifts(raw.pendingGift),
    judgeDay: typeof raw.judgeDay === 'string' ? raw.judgeDay : '',
    missStreak: roundInt(num(raw.missStreak, 0), 0, 999),
    current: normalizeVisitorSession(raw.current),
    doorQueue: normalizeDoorQueue(raw),
    welcomeDueAt: Math.max(0, Math.round(num(raw.welcomeDueAt, 0))),
    welcomeDone: raw.welcomeDone === true,
  };
}

/** 判定缓存：reason 只接受联合值；未知 ID 视为缓存失效 */
function normalizeBeastPick(v: unknown): { id: string | null; reason: BeastReason } | null {
  if (!isRecord(v)) return null;
  const reason = v.reason;
  if (
    reason !== 'tag2' &&
    reason !== 'tag1' &&
    reason !== 'pool' &&
    reason !== 'pity' &&
    reason !== 'none'
  ) {
    return null;
  }
  if (v.id === null) return reason === 'none' ? { id: null, reason } : null;
  if (typeof v.id !== 'string' || beastTraits(v.id) === null) return null;
  return { id: v.id, reason };
}

function normalizeBeast(p: Record<string, unknown>): BeastState {
  const raw = isRecord(p.beast) ? p.beast : {};
  const visits: Record<string, number> = {};
  if (isRecord(raw.visits)) {
    for (const key of Object.keys(raw.visits)) {
      if (beastTraits(key) === null) continue;
      visits[key] = roundInt(num(raw.visits[key], 0), 0, 9999);
    }
  }
  const lastVisitDay: Record<string, string> = {};
  if (isRecord(raw.lastVisitDay)) {
    for (const key of Object.keys(raw.lastVisitDay)) {
      if (beastTraits(key) === null) continue;
      const value = raw.lastVisitDay[key];
      if (typeof value === 'string' && value) lastVisitDay[key] = value;
    }
  }
  let current: BeastSession | null = null;
  if (isRecord(raw.current) && typeof raw.current.id === 'string' && beastTraits(raw.current.id)) {
    const arrivedAt = Math.max(0, Math.round(num(raw.current.arrivedAt, 0)));
    if (arrivedAt > 0) {
      current = { id: raw.current.id, arrivedAt, interacted: bool(raw.current.interacted) };
    }
  }
  const lastBeastId =
    typeof raw.lastBeastId === 'string' && beastTraits(raw.lastBeastId) ? raw.lastBeastId : null;
  return {
    lastJudgeDayKey: typeof raw.lastJudgeDayKey === 'string' ? raw.lastJudgeDayKey : '',
    lastPick: normalizeBeastPick(raw.lastPick),
    missStreak: roundInt(num(raw.missStreak, 0), 0, 999),
    lastBeastId,
    visits,
    lastVisitDay,
    current,
  };
}

function normalizeVisitorSession(v: unknown): VisitorSession | null {
  if (!isRecord(v) || typeof v.id !== 'string' || v.id.length === 0) return null;
  const arrivedAt = Math.max(0, Math.round(num(v.arrivedAt, 0)));
  if (arrivedAt === 0) return null;
  const leaveAt = Math.max(arrivedAt, Math.round(num(v.leaveAt, arrivedAt)));
  return {
    id: v.id,
    arrivedAt,
    leaveAt,
    headCount: roundInt(num(v.headCount, 0), 0, 99),
  };
}

function normalizeDoorGift(v: unknown): DoorGift | null {
  if (!isRecord(v) || typeof v.from !== 'string' || typeof v.itemId !== 'string') return null;
  return {
    from: v.from,
    itemId: v.itemId,
    dayKey: typeof v.dayKey === 'string' ? v.dayKey : '',
  };
}

/**
 * 串行队列：旧档的单份 doorGift 迁到队首，人客与兽客同日不互相覆盖。
 * 若队列里已有同一份（同 from/itemId/dayKey），不重复插入。
 */
function normalizeDoorQueue(raw: Record<string, unknown>): DoorGift[] {
  const queue: DoorGift[] = [];
  const list = Array.isArray(raw.doorQueue) ? raw.doorQueue : [];
  for (const item of list.slice(0, 8)) {
    const gift = normalizeDoorGift(item);
    if (gift) queue.push(gift);
  }
  const legacy = normalizeDoorGift(raw.doorGift);
  if (legacy) {
    const exists = queue.some(
      (item) =>
        item.from === legacy.from &&
        item.itemId === legacy.itemId &&
        item.dayKey === legacy.dayKey
    );
    if (!exists) queue.unshift(legacy);
  }
  return queue.slice(0, 8);
}

function normalizePendingGifts(v: unknown): PendingGift[] {
  const out: PendingGift[] = [];
  for (const item of Array.isArray(v) ? v : []) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.from !== 'string') continue;
    out.push({
      id: item.id,
      from: item.from,
      dayKey: typeof item.dayKey === 'string' ? item.dayKey : '',
    });
  }
  return out.slice(-8);
}

/**
 * 朋友礼补发：家具类幂等移入 owned，食谱留在 pendingGift；
 * FU-18 在已见访客 ≥4 后发放。每次读档从同一存档重算，读两次不增长。
 */
function acceptPendingGifts(
  owned: string[],
  pending: PendingGift[],
  metVisitors: number
): { owned: string[]; pending: PendingGift[] } {
  const next = new Set(owned);
  const rest: PendingGift[] = [];
  for (const gift of pending) {
    if (FURNITURE_GIFT_IDS.has(gift.id)) next.add(gift.id);
    else rest.push(gift);
  }
  if (metVisitors >= 4) next.add('FU-18');
  return { owned: normalizeOwnedFurniture([...next]), pending: rest };
}

function normalizeAchievements(p: Record<string, unknown>): AchievementState {
  const raw = isRecord(p.achievements) ? p.achievements : {};
  return { claimed: stringList(raw.claimed) };
}

function normalizeOffline(p: Record<string, unknown>, lastSeenAt: number): OfflineState {
  const raw = isRecord(p.offline) ? p.offline : {};
  const events: OfflineEvent[] = [];
  for (const item of Array.isArray(raw.events) ? raw.events : []) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.text !== 'string') continue;
    const kind = item.kind;
    events.push({
      id: item.id,
      kind:
        kind === 'material' || kind === 'visitorGift' || kind === 'idleLearn' || kind === 'journalLine'
          ? kind
          : 'material',
      text: item.text,
      at: Math.max(0, Math.round(num(item.at, 0))),
      claimed: bool(item.claimed),
    });
  }
  return {
    lastLeftAt: Math.max(0, Math.round(num(raw.lastLeftAt, lastSeenAt))),
    events: events.slice(0, 3),
  };
}

function normalizeTouch(p: Record<string, unknown>, now: number): TouchSave {
  const raw = isRecord(p.touch) ? p.touch : {};
  const counts = isRecord(raw.counts) ? raw.counts : {};
  const lastAt = isRecord(raw.lastAt) ? raw.lastAt : {};
  return {
    dayKey: typeof raw.dayKey === 'string' && raw.dayKey ? raw.dayKey : dayKey(now),
    counts: {
      head: roundInt(num(counts.head, 0), 0, 9999),
      tease: roundInt(num(counts.tease, 0), 0, 9999),
      feed: roundInt(num(counts.feed, 0), 0, 9999),
      brush: roundInt(num(counts.brush, 0), 0, 9999),
      chat: roundInt(num(counts.chat, 0), 0, 9999),
      photo: roundInt(num(counts.photo, 0), 0, 9999),
    },
    lastAt: {
      head: Math.max(0, Math.round(num(lastAt.head, 0))),
      tease: Math.max(0, Math.round(num(lastAt.tease, 0))),
      brush: Math.max(0, Math.round(num(lastAt.brush, 0))),
    },
    antiSpamUntil: Math.max(0, Math.round(num(raw.antiSpamUntil, 0))),
    totalEffective: Math.max(0, Math.round(num(raw.totalEffective, 0))),
  };
}

const TIER_IDS: AdventureTierId[] = ['AD-T0', 'AD-T1', 'AD-T2', 'AD-T3', 'AD-T4'];

function normalizeReward(raw: unknown): AdventureReward {
  const r = isRecord(raw) ? raw : {};
  return {
    materials: Math.max(0, Math.round(num(r.materials, 0))),
    ingredients: Math.max(0, Math.round(num(r.ingredients, 0))),
    resonance: Math.max(0, Math.round(num(r.resonance, 0))),
  };
}

function normalizeItemMap(raw: unknown): Record<string, number> {
  const src = isRecord(raw) ? raw : {};
  const out: Record<string, number> = {};
  for (const key of Object.keys(src)) {
    const count = Math.round(num(src[key], 0));
    if (count > 0) out[key] = count;
  }
  return out;
}

function normalizeActive(raw: unknown): AdventureActive | null {
  if (!isRecord(raw)) return null;
  const tierId = raw.tierId;
  if (typeof tierId !== 'string' || !TIER_IDS.includes(tierId as AdventureTierId)) return null;
  const dispatchedAt = Math.max(0, Math.round(num(raw.dispatchedAt, 0)));
  const returnAt = Math.max(0, Math.round(num(raw.returnAt, dispatchedAt)));
  if (dispatchedAt === 0) return null;
  return {
    tierId: tierId as AdventureTierId,
    dispatchedAt,
    returnAt,
    eventSeed: Math.max(0, Math.round(num(raw.eventSeed, 1))),
    events: stringList(raw.events),
    riskSnapshot: clamp(num(raw.riskSnapshot, 0), 0, 0.4),
    foodId: str(raw.foodId, 'moss'),
    recalled: bool(raw.recalled),
    completed: bool(raw.completed),
  };
}

function normalizePending(raw: unknown): AdventurePending | null {
  if (!isRecord(raw)) return null;
  const tierId = raw.tierId;
  if (typeof tierId !== 'string' || !TIER_IDS.includes(tierId as AdventureTierId)) return null;
  return {
    tierId: tierId as AdventureTierId,
    dispatchedAt: Math.max(0, Math.round(num(raw.dispatchedAt, 0))),
    returnedAt: Math.max(0, Math.round(num(raw.returnedAt, 0))),
    base: normalizeReward(raw.base),
    bonus: normalizeReward(raw.bonus),
    materialItems: normalizeItemMap(raw.materialItems),
    ingredientItems: normalizeItemMap(raw.ingredientItems),
    rareId: typeof raw.rareId === 'string' ? raw.rareId : null,
    eventIds: stringList(raw.eventIds),
    earlyReturn: bool(raw.earlyReturn),
    bigSuccess: bool(raw.bigSuccess),
    recalled: bool(raw.recalled),
    claimed: bool(raw.claimed),
  };
}

function normalizeAdventure(p: Record<string, unknown>, now: number): AdventureSave {
  const raw = isRecord(p.adventure) ? p.adventure : {};
  return {
    active: normalizeActive(raw.active),
    dayKey: typeof raw.dayKey === 'string' && raw.dayKey ? raw.dayKey : dayKey(now),
    dailyCount: roundInt(num(raw.dailyCount, 0), 0, 999),
    remoteTouchDayKey:
      typeof raw.remoteTouchDayKey === 'string' && raw.remoteTouchDayKey
        ? raw.remoteTouchDayKey
        : dayKey(now),
    remoteTouchUsed: bool(raw.remoteTouchUsed),
    pendingResult: normalizePending(raw.pendingResult),
    totalCompleted: Math.max(0, Math.round(num(raw.totalCompleted, 0))),
    lastResultAt: Math.max(0, Math.round(num(raw.lastResultAt, 0))),
    dryFood: roundInt(num(raw.dryFood, DRY_FOOD_DAILY), 0, DRY_FOOD_MAX),
  };
}

function normalizeWeek(p: Record<string, unknown>, now: number): WeekState {
  const key = weekKey(now);
  const raw = isRecord(p.week) ? p.week : {};
  const sameWeek = raw.key === key;
  return {
    key,
    signed: sameWeek && bool(raw.signed),
    visits: sameWeek ? stringList(raw.visits) : [],
  };
}

function normalizeV3(p: Record<string, unknown>, now: number, migratedFrom: number | null): SaveData {
  const core = normalizeCore(p);
  if (!core) throw new Error('core');
  const collection = stringList(p.collection).map((id) => LEGACY_MEMENTO_MAP[id] ?? id);
  const legacyMood = p.mood;
  const legacyFullness = p.fullness;
  const lastSeenAt = Math.max(0, num(p.lastSeenAt, now));
  const createdAt = Math.max(0, num(p.createdAt, lastSeenAt));
  const quota = normalizeInventoryQuota(p, now);
  const homestead = normalizeHomestead(p);
  const codex = normalizeCodex(p, core.species, collection);
  const visitors = normalizeVisitors(p);
  const gifts = acceptPendingGifts(homestead.owned, visitors.pendingGift, codex.visitors.length);
  homestead.owned = gifts.owned;
  visitors.pendingGift = gifts.pending;
  return {
    version: SAVE_VERSION,
    ...core,
    dailyExp: clamp(num(p.dailyExp, 0), 0, 180),
    feedCount: roundInt(num(p.feedCount, 0), 0, 3),
    goalClaimed: bool(p.goalClaimed),
    goalPicked:
      typeof p.goalPicked === 'string' ? (LEGACY_MEMENTO_MAP[p.goalPicked] ?? p.goalPicked) : null,
    goalClaims: Math.max(0, Math.round(num(p.goalClaims, 0))),
    orderDay:
      typeof p.orderDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.orderDay)
        ? p.orderDay
        : defaultOrderDay(),
    orderPicked:
      typeof p.orderPicked === 'string' && ORDER_IDS.has(p.orderPicked)
        ? p.orderPicked
        : defaultOrderPicked(),
    orderDone: typeof p.orderDone === 'boolean' ? p.orderDone : defaultOrderDone(),
    orderStreak: roundInt(num(p.orderStreak, 0), 0, 9999),
    collection,
    dayKey: typeof p.dayKey === 'string' && p.dayKey ? p.dayKey : dayKey(now),
    lastSeenAt,
    createdAt,
    creature: normalizeCreature(p, core.appearance.seed, legacyMood, legacyFullness, core.stats.bond, lastSeenAt),
    homestead,
    album: normalizeAlbum(p),
    wardrobe: normalizeWardrobe(p, core.colorIndex),
    wallet: normalizeWallet(p, migratedFrom === null ? 0 : COINS_INITIAL),
    inventory: normalizeInventory(p),
    inventoryQuotaLeft: quota.left,
    inventoryQuotaDay: quota.day,
    cozy: normalizeCozy(p),
    codex,
    journal: normalizeJournal(p),
    tales: normalizeTales(p),
    taleLines: normalizeTaleLines(p),
    pantryDay: typeof p.pantryDay === 'string' ? p.pantryDay : '',
    visitors,
    beast: normalizeBeast(p),
    achievements: normalizeAchievements(p),
    ui: normalizeUi(p),
    offline: normalizeOffline(p, lastSeenAt),
    touch: normalizeTouch(p, now),
    adventure: normalizeAdventure(p, now),
    week: normalizeWeek(p, now),
  };
}

/**
 * 解析任意存档文本：
 * - V1（version 1 或无 version 的旧档）映射到 V3；
 * - V3（version 3 或无 version 但含 creature 分片）补全缺项；
 * - 其他版本视为不兼容，保留原档交给上层兜底。
 */
export function parseSave(raw: unknown, now: number): SaveParse {
  if (!isRecord(raw)) return { ok: false, reason: 'shape', detail: '存档根节点不是对象' };
  const version = raw.version;
  if (version === 2) {
    return { ok: false, reason: 'version', detail: 'V2 存档不在 V3 迁移范围内' };
  }
  if (typeof version === 'number' && version > SAVE_VERSION) {
    return { ok: false, reason: 'version', detail: `存档版本 ${version} 高于当前支持的 ${SAVE_VERSION}` };
  }
  const looksV1 = version === 1 || (version === undefined && !isRecord(raw.creature));
  if (looksV1) {
    try {
      return { ok: true, data: normalizeV3(raw, now, 1), migratedFrom: 1 };
    } catch {
      return { ok: false, reason: 'core', detail: '旧档缺少姓名、族系、等级或外观字段' };
    }
  }
  try {
    return { ok: true, data: normalizeV3(raw, now, null), migratedFrom: null };
  } catch {
    return { ok: false, reason: 'core', detail: '存档缺少姓名、族系、等级或外观字段' };
  }
}

export function parseSaveText(text: string, now: number): SaveParse {
  if (text.length > 512 * 1024) {
    return { ok: false, reason: 'shape', detail: '存档文本超过 512KB' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'json', detail: '这段存档文本读不出来' };
  }
  return parseSave(parsed, now);
}
