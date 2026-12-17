// 全局常量与数值规则。所有玩家可见文案请放在 strings.ts。

export const BRAND_NAME = '契兽·共鸣';

export const APP_VERSION = '0.1.0 demo';
export const SAVE_VERSION = 1;
export const SAVE_KEY = 'qishou.save.v1';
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
