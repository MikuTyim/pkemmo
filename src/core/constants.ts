// 全局常量与数值规则。所有玩家可见文案请放在 strings.ts。

export const BRAND_NAME = '契兽·共鸣';

export const APP_VERSION = 'V3.2';

/** 当前存档版本：V3 */
export const SAVE_VERSION = 3;
/** V3 存档 key */
export const SAVE_KEY = 'qishou.save.v3';
/** V1 存档 key：只读，用于迁移 */
export const V1_SAVE_KEY = 'qishou.save.v1';
/** 最近 3 天备份 key */
export const BACKUP_KEY = 'qishou.save.v3.backups';
/** S5 埋点 key：独立于存档，清档同删 */
export const TELEMETRY_KEY = 'qishou.telemetry.v1';

/** 逻辑跨天边界：本地时间 06:00 */
export const DAY_BOUNDARY_HOUR = 6;
/** 时间回拨容忍度 */
export const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000;

/** 每日进食次数 */
export const FEED_DAILY_LIMIT = 3;

/** 升级奖励：独立于喂食链路，只加饱食与羁绊 */
export const LEVEL_REWARD_FULLNESS = 30;
export const LEVEL_REWARD_BOND = 2;

/** 每日共鸣值上限 / 每日目标 */
export const DAILY_EXP_CAP = 180;
export const DAILY_GOAL_EXP = 100;

/** 饱食度 */
export const FULLNESS_MAX = 100;
export const FULLNESS_DAILY = 30;
export const FULLNESS_FEED = 30;
/** 饱食度达到该值时进食收益减半 */
export const FULLNESS_SOFT = 70;

/** 需求初值与每日下限（V3 不做归零惩罚） */
export const NEEDS_DEFAULT = { fullness: 30, mood: 60, neat: 70 } as const;
export const NEEDS_FLOOR = { fullness: 30, mood: 40, neat: 30 } as const;

/** W2-01 属性衰减：每小时；冷启动与运行中同源，离线按 OFFLINE_CAP_MS 封顶 */
export const NEEDS_DECAY_HOURLY = { fullness: 2, mood: 1.2, neat: 0.8 } as const;
/** W2-02 干粮：独立路粮，每日 +2、上限 6，远行优先扣干粮 */
export const DRY_FOOD_DAILY = 2;
export const DRY_FOOD_MAX = 6;

/** 属性 */
export const STAT_BASE_CAP = 100;
export const STAT_CAP_PER_LEVEL = 2;
export const MOOD_MAX = 100;

/** 1→10 每级所需共鸣值，9 个门槛 */
export const EXP_CURVE = [30, 45, 65, 90, 120, 155, 195, 240, 290];

/** 记忆配对 */
export const MEMORY_PAIRS = 4;
export const MEMORY_TIME_MS = 40000;

/** 节奏接取 */
export const RHYTHM_TIME_MS = 30000;
export const RHYTHM_TOTAL_ORBS = 27;
export const RHYTHM_HIT_CAP_BASE = 20;
export const RHYTHM_HIT_CAP_LV2 = 25;
export const RHYTHM_PHASES = [
  { from: 0, to: 10000, interval: 1400, fall: 2600, count: 7 },
  { from: 10000, to: 20000, interval: 1050, fall: 2100, count: 9 },
  { from: 20000, to: 30000, interval: 850, fall: 1700, count: 11 },
] as const;

/** 进食演出（P-07 §4.3：喂食总时长 1.8 秒） */
export const FEED_ANIM_MS = 1800;

/* ---------------- P-07 点触互动 ---------------- */

/** 每日有效次数（喂食沿用 FEED_DAILY_LIMIT / feedCount） */
export const TOUCH_DAILY_LIMIT = { head: 3, tease: 2, brush: 2 } as const;
/** 软冷却：只降数值，不锁入口 */
export const TOUCH_COOLDOWN_MS = { head: 6000, tease: 20000, brush: 30000 } as const;
/** 防刷：10 秒滚动窗口内命中点击 >12 次 */
export const TOUCH_ANTISPAM_WINDOW_MS = 10_000;
export const TOUCH_ANTISPAM_LIMIT = 12;
/** 防刷状态持续 5 秒 */
export const TOUCH_ANTISPAM_MS = 5_000;

/** 点触数值（P-07 §4.2） */
export const TOUCH_HEAD_MOOD = 2;
export const TOUCH_HEAD_BOND = 1;
export const TOUCH_TEASE_MOOD = 3;
export const TOUCH_TEASE_RESONANCE = 2;
export const TOUCH_BRUSH_NEAT = 5;
export const TOUCH_BRUSH_MOOD = 1;
export const TOUCH_FEED_FULLNESS = 30;
export const TOUCH_FEED_BOND = 2;
export const TOUCH_FEED_BOND_FAV = 3;
export const TOUCH_FEED_RESONANCE = 12;

/** 食物库存：每天 06:00 把每种食物补到 2 份，保证日常与远行都有路粮 */
export const FOOD_STOCK_START = 2;
export const FOOD_STOCK_DAILY = 2;
/** 食物 ID（与 FEED.foods 对应） */
export const FOOD_IDS = ['moss', 'candy', 'jelly'] as const;
export type FoodId = (typeof FOOD_IDS)[number];

/* ---------------- V3.3-A 食谱与见闻 ---------------- */

/** 本批开放的 6 道菜：选料 → 开火 → 收下，最多 3 步；不产出绒币 */
export const COOK_RECIPE_IDS = ['RC-01', 'RC-02', 'RC-03', 'RC-04', 'RC-05', 'RC-06'] as const;
/** 每日厨房配给：四种食材各补到 8，跨日补齐一次 */
export const PANTRY_STOCK = 8;
/** 出锅心情加成 1~3，不碰绒币日总 80 的口径 */
export const COOK_MOOD_MIN = 1;
export const COOK_MOOD_MAX = 3;

/* ---------------- P-07 远行冒险 ---------------- */

/** 每日总派遣次数上限 */
export const ADVENTURE_DAILY_LIMIT = 2;
/** 离线结算封顶 */
export const OFFLINE_CAP_MS = 12 * 3600 * 1000;

/* ---------------- V3.1 G1 工坊与材料配额 ---------------- */

/** 已拥有家具上限：与 24 件家具表同源 */
export const FURNITURE_OWNED_LIMIT = 24;
/** 材料配额桶：跨日 +12，桶上限 24；时钟前拨也只 +12 */
export const INVENTORY_QUOTA_DAILY = 12;
export const INVENTORY_QUOTA_MAX = 24;
/** 单种库存上限，防手改档写出天文数字 */
export const INVENTORY_ITEM_MAX = 999;
/** 离线材料：至少离开 2 小时才结算，一次性至多 1 批 */
export const OFFLINE_MATERIAL_MIN_MS = 2 * 3600 * 1000;

/** 绒币口径（P-06 §2）：只从游戏内行为产出，不接真实付费 */
export const COINS_INITIAL = 60;
export const COINS_GOAL_REWARD = 30;
export const COINS_JOURNAL_REWARD = 5;
export const COINS_VISITOR_FIRST = 10;
export const COINS_VISITOR_FRIEND = 10;
export const COINS_ACHIEVEMENT = 20;
/** 最近购买记录条数 */
export const PURCHASE_LOG_LIMIT = 20;
/** 最近备份天数 */
export const BACKUP_DAYS = 3;

/** 12 主色（顺序与 strings.COLOR_NAMES 对应） */
export const COLORS = [
  '#6F8F6A',
  '#7C93A8',
  '#5E9A9A',
  '#C2A063',
  '#C0795A',
  '#7E6E96',
  '#C79AA0',
  '#A08A72',
  '#6B6E73',
  '#E6E3DD',
  '#4A5A78',
  '#A8A45E',
];

/** 6 辅色：与主色同属低饱和，具体色值待 A-08 定稿 */
export const SECONDARY_COLORS = [
  '#8FA98A',
  '#9FB3C4',
  '#8FC0BE',
  '#D6BC8C',
  '#C99A86',
  '#A295B5',
];

export const INK = '#2B2A28';

export type SpeciesId = 'bud' | 'crystal' | 'tide';
export const SPECIES_IDS: SpeciesId[] = ['bud', 'crystal', 'tide'];

export const SPECIES_INIT: Record<SpeciesId, { vigor: number; wit: number; bond: number }> = {
  bud: { vigor: 10, wit: 10, bond: 20 },
  crystal: { vigor: 10, wit: 20, bond: 10 },
  tide: { vigor: 20, wit: 10, bond: 10 },
};

/** 8 个部位槽位：6 件穿戴 + 花纹 + 配色 */
export const SLOT_IDS = [
  'head',
  'body',
  'hand',
  'foot',
  'back',
  'accessory',
  'pattern',
  'palette',
] as const;
export type SlotId = (typeof SLOT_IDS)[number];

/** 解锁节点 */
export const UNLOCK_LEVELS = [2, 3, 4, 5, 7, 10] as const;

/** 12 件纪念（P-03 §7 / P-05 §11） */
export const MEMENTO_IDS = [
  'ME-01',
  'ME-02',
  'ME-03',
  'ME-04',
  'ME-05',
  'ME-06',
  'ME-07',
  'ME-08',
  'ME-09',
  'ME-10',
  'ME-11',
  'ME-12',
] as const;
/** V1 纪念 ID → V3 纪念 ID */
export const LEGACY_MEMENTO_MAP: Record<string, string> = {
  d1: 'ME-01',
  d2: 'ME-02',
  d3: 'ME-03',
  d4: 'ME-04',
  d5: 'ME-05',
  d6: 'ME-06',
};

/** 每日目标奖励候选池 */
export const REWARD_POOL = [...MEMENTO_IDS];
export const GOAL_PICK_COUNT = 3;
