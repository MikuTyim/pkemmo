// 全局常量与数值规则。所有玩家可见文案请放在 strings.ts。

export const BRAND_NAME = '契兽·共鸣';

export const APP_VERSION = '1.1.0 demo';
export const SAVE_VERSION = 2;
export const SAVE_KEY = 'qishou.save.v2';
export const LEGACY_SAVE_KEY = 'qishou.save.v1';
export const SETTINGS_KEY = 'qishou.settings.v1';

/** 逻辑跨天边界：本地时间 06:00 */
export const DAY_BOUNDARY_HOUR = 6;
/** 时间回拨容忍度 */
export const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000;

/** 同类动作冷却 */
export const COOLDOWN_MS = 30 * 1000;

/** 行动点 */
export const AP_MAX = 6;
export const AP_COST = { study: 2, play: 1, feed: 1 } as const;

/** 每日进食次数 */
export const FEED_DAILY_LIMIT = 3;

/** 每日共鸣值上限 / 每日目标 */
export const DAILY_EXP_CAP = 180;
export const DAILY_GOAL_EXP = 100;

/** 饱食度 */
export const FULLNESS_MAX = 100;
export const FULLNESS_DAILY = 30;
export const FULLNESS_FEED = 30;
/** 饱食度达到该值时进食收益减半 */
export const FULLNESS_SOFT = 70;

/** 属性 */
export const STAT_BASE_CAP = 100;
export const STAT_CAP_PER_LEVEL = 2;
export const MOOD_MAX = 100;
export const CLEAN_MAX = 100;

/** 清洁：拖拽擦洗累计 3 秒，一次清洁 +60，清洁皂 +60 */
export const SCRUB_TOTAL_MS = 3000;
export const CLEAN_SCRUB_GAIN = 60;
export const CLEAN_SOAP_GAIN = 60;

/** 星砂 */
export const SOFT_INITIAL = 800;
export const PREMIUM_INITIAL = 0;
export const SOFT_DAILY_GOAL = 150;
export const SOFT_STUDY = 40;
export const SOFT_STUDY_DAILY_CAP = 5;
export const SOFT_PLAY = 50;
export const SOFT_PLAY_DAILY_CAP = 4;
export const SOFT_LEVEL = 60;
export const SOFT_STREAK = 30;

/** 商城限购在本地 04:00 重置 */
export const SHOP_RESET_HOUR = 4;

/** 服装价格（按稀有度） */
export const CLOTH_PRICE: Record<'N' | 'R' | 'SR', number> = {
  N: 180,
  R: 450,
  SR: 980,
};

/** 商城杂货价格与每日限购 */
export const GOODS = {
  food: {
    dailyLimit: 10,
    items: [
      { id: 'food-berry', name: '野莓干', note: '酸甜耐存', price: 20 },
      { id: 'food-moss', name: '苔露糕', note: '湿润清甜', price: 40 },
      { id: 'food-star', name: '星砂糖', note: '闪着细光', price: 70 },
    ],
  },
  toy: { id: 'toy-ball', name: '绒线球', note: '耐久 15 次', price: 120, dailyLimit: 3, durability: 15 },
  consumable: {
    id: 'soap',
    name: '清洁皂',
    note: '擦洗更省力',
    price: 30,
    dailyLimit: 5,
  },
  decor: { id: 'decor-plant', name: '星砂盆栽', note: '装点房间', price: 250, dailyLimit: 2 },
  dye: { id: 'dye', name: '染色剂', note: '为 N/R 服装换色', price: 80, dailyLimit: 3 },
} as const;

/** 待机小动作 / 指针注视 */
export const IDLE_MICRO_MS = 12000;
export const IDLE_LOOK_MS = 30000;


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

/** 进食演出 */
export const FEED_ANIM_MS = 1500;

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

export const INK = '#2B2A28';

export type SpeciesId = 'bud' | 'crystal' | 'tide';
export const SPECIES_IDS: SpeciesId[] = ['bud', 'crystal', 'tide'];

export const SPECIES_INIT: Record<SpeciesId, { vigor: number; wit: number; bond: number }> = {
  bud: { vigor: 10, wit: 10, bond: 20 },
  crystal: { vigor: 10, wit: 20, bond: 10 },
  tide: { vigor: 20, wit: 10, bond: 10 },
};

/** 解锁节点 */
export const UNLOCK_LEVELS = [2, 3, 4, 5, 7, 10] as const;

/** 每日目标奖励候选池 */
export const REWARD_POOL = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];
export const GOAL_PICK_COUNT = 3;

/** 契谱占位：未解锁条目数 */
export const CODEX_PLACEHOLDERS = 3;
