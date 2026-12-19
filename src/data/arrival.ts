/**
 * P-11 布置气质与来院判定规则（V1.0 冻结）的**数据与权重**部分。
 *
 * 本批（A-1 批次 3）只落：
 *  - 三档标签阈值（与 core/homestead.ts 的 0／1–2／≥3 同源）；
 *  - 30 只来客的 `favTags`／`periods` 字段；
 *  - §8 命中权重与新鲜度／昨日倍数（纯函数，可单测）。
 *
 * 不落 `pickBeast` 判定本身：P-11 §0 注明“A-1 只落 recomputeYardTags 派生值，
 * 不落来院判定”，判定链在 A-2 批次 7 接入。
 */

/** 时段：清晨／白天／黄昏／夜晚（夜晚跨 06:00） */
export type ArrivalPeriod = 'dawn' | 'day' | 'dusk' | 'night';

/** 六标签内部键，与家具表中文标签一一对应 */
export type BeastTagId = 'flower' | 'warm' | 'quiet' | 'sun' | 'shade' | 'damp';

/** 存档与面板共用：`homestead.tags` 的键 */
export type TagId = BeastTagId;

/** 六标签固定展示顺序（与家具表白名单一致） */
export const YARD_TAG_IDS: readonly TagId[] = ['flower', 'warm', 'quiet', 'sun', 'shade', 'damp'];

/** 内部键 → 玩家可见中文（家具表仍用中文） */
export const BEAST_TAG_LABEL: Record<BeastTagId, string> = {
  flower: '花香',
  warm: '温暖',
  quiet: '安静',
  sun: '向阳',
  shade: '阴凉',
  damp: '湿润',
};

export const BEAST_TAG_LABEL_TO_ID: Record<string, BeastTagId> = {
  花香: 'flower',
  温暖: 'warm',
  安静: 'quiet',
  向阳: 'sun',
  阴凉: 'shade',
  湿润: 'damp',
};

/** P-11 §2 气质词并列排序号：向阳 1／花香 2／安静 3／湿润 4／温暖 5／阴凉 6 */
export const BEAST_TAG_ORDER: Record<BeastTagId, number> = {
  sun: 1,
  flower: 2,
  quiet: 3,
  damp: 4,
  warm: 5,
  shade: 6,
};

/** P-11 §0 常量表 */
export const ARRIVAL = {
  /** 无标签候选时的当日来院概率 */
  baseP: 0.3,
  /** 存在标签候选时的当日来院概率 */
  tagP: 0.55,
  /** 连续无客天数达到该值后下一次必出 */
  pityThreshold: 3,
  /** 单标签计数参与权重的上限 */
  tagWeightCap: 6,
  /** visits == 0 的候选权重倍数 */
  freshMult: 2,
  /** 昨日同一只在有其他候选时的权重 */
  yesterdayMult: 0,
  materialMin: 1,
  materialMax: 2,
  bondMax: 1,
  panelCandidates: 3,
  dailyBeastCap: 1,
  poolNewSave: 6,
  beastOnlyCount: 3,
  dayStartMinute: 360,
} as const;

/** 三档亮度阈值（与 homestead.tagLevel 同源，单测交叉校验） */
export const BEAST_TAG_LEVEL = {
  unlit: 0,
  softMin: 1,
  softMax: 2,
  litMin: 3,
} as const;

export interface BeastTraits {
  /** 与 roster.ts 的 CH-xx 一一对应 */
  id: string;
  /** 每只恰好 2 个偏好标签 */
  favTags: BeastTagId[];
  /** 1–2 个到访时段 */
  periods: ArrivalPeriod[];
}

/** P-11 §4：30 只来客字段表（只列 favTags／periods，名称/族/来源读 roster.ts） */
export const BEAST_TRAITS: BeastTraits[] = [
  { id: 'CH-01', favTags: ['damp', 'quiet'], periods: ['dawn', 'day'] },
  { id: 'CH-02', favTags: ['shade', 'damp'], periods: ['dawn', 'day'] },
  { id: 'CH-03', favTags: ['sun', 'flower'], periods: ['day'] },
  { id: 'CH-04', favTags: ['damp', 'flower'], periods: ['dawn', 'dusk'] },
  { id: 'CH-05', favTags: ['warm', 'quiet'], periods: ['day', 'dusk'] },
  { id: 'CH-06', favTags: ['sun', 'quiet'], periods: ['day', 'night'] },
  { id: 'CH-07', favTags: ['sun', 'flower'], periods: ['day'] },
  { id: 'CH-08', favTags: ['shade', 'quiet'], periods: ['dawn', 'night'] },
  { id: 'CH-09', favTags: ['shade', 'quiet'], periods: ['night'] },
  { id: 'CH-10', favTags: ['sun', 'warm'], periods: ['day'] },
  { id: 'CH-11', favTags: ['damp', 'sun'], periods: ['dawn', 'day'] },
  { id: 'CH-12', favTags: ['damp', 'quiet'], periods: ['night'] },
  { id: 'CH-13', favTags: ['damp', 'flower'], periods: ['dawn', 'day'] },
  { id: 'CH-14', favTags: ['damp', 'shade'], periods: ['dusk', 'night'] },
  { id: 'CH-15', favTags: ['damp', 'sun'], periods: ['day', 'dusk'] },
  { id: 'CH-16', favTags: ['warm', 'sun'], periods: ['day', 'dusk'] },
  { id: 'CH-17', favTags: ['warm', 'sun'], periods: ['dusk', 'night'] },
  { id: 'CH-18', favTags: ['warm', 'quiet'], periods: ['dusk', 'night'] },
  { id: 'CH-19', favTags: ['warm', 'flower'], periods: ['dusk'] },
  { id: 'CH-20', favTags: ['warm', 'quiet'], periods: ['night'] },
  { id: 'CH-21', favTags: ['flower', 'sun'], periods: ['dawn', 'day'] },
  { id: 'CH-22', favTags: ['flower', 'quiet'], periods: ['day', 'dusk'] },
  { id: 'CH-23', favTags: ['flower', 'shade'], periods: ['dawn', 'night'] },
  { id: 'CH-24', favTags: ['quiet', 'sun'], periods: ['day', 'dusk'] },
  { id: 'CH-25', favTags: ['flower', 'damp'], periods: ['dawn', 'day'] },
  { id: 'CH-26', favTags: ['shade', 'damp'], periods: ['dusk', 'night'] },
  { id: 'CH-27', favTags: ['shade', 'quiet'], periods: ['night'] },
  { id: 'CH-28', favTags: ['shade', 'damp'], periods: ['dawn', 'night'] },
  { id: 'CH-29', favTags: ['shade', 'quiet'], periods: ['day', 'night'] },
  { id: 'CH-30', favTags: ['damp', 'quiet'], periods: ['dawn', 'night'] },
];

const TRAITS_BY_ID = new Map(BEAST_TRAITS.map((item) => [item.id, item]));

export function beastTraits(id: string | null | undefined): BeastTraits | null {
  if (!id) return null;
  return TRAITS_BY_ID.get(id) ?? null;
}

/** 单标签权重：w(t) = min(tags[t] ?? 0, 6) */
export function tagWeight(count: number | undefined): number {
  if (!count || !Number.isFinite(count)) return 0;
  return Math.min(Math.max(0, Math.floor(count)), ARRIVAL.tagWeightCap);
}

/** 命中标签数：0／1／2 */
export function beastTagHits(
  tags: Partial<Record<BeastTagId, number>>,
  id: string
): number {
  const traits = beastTraits(id);
  if (!traits) return 0;
  return traits.favTags.filter((tag) => (tags[tag] ?? 0) > 0).length;
}

/** 命中基础分：命中 2 标签 = 两标签权重之和；1 标签 = 该标签权重；0 标签 = 1 */
export function beastBaseScore(
  tags: Partial<Record<BeastTagId, number>>,
  id: string
): number {
  const traits = beastTraits(id);
  if (!traits) return 0;
  const weights = traits.favTags
    .filter((tag) => (tags[tag] ?? 0) > 0)
    .map((tag) => tagWeight(tags[tag]));
  if (weights.length === 0) return 1;
  return weights.reduce((sum, value) => sum + value, 0);
}

export interface BeastScoreInput {
  tags: Partial<Record<BeastTagId, number>>;
  id: string;
  /** 图鉴记录的到访次数；0 = 新鲜 */
  visits: number;
  /** 上一次来院 ID；用于昨日同只降权 */
  lastBeastId: string | null;
  /** 当前候选集大小；只有 1 只时不做昨日降权 */
  candidateCount: number;
}

/** P-11 §8 最终权重：base × freshness × yesterday，下限 0 */
export function beastScore(input: BeastScoreInput): number {
  const base = beastBaseScore(input.tags, input.id);
  const fresh = (input.visits | 0) === 0 ? ARRIVAL.freshMult : 1;
  const yesterday =
    input.id === input.lastBeastId && input.candidateCount > 1
      ? ARRIVAL.yesterdayMult
      : 1;
  return Math.max(0, base * fresh * yesterday);
}

/** 来院专属：未解锁也恒入池 */
export function beastOnlyIds(roster: ReadonlyArray<{ id: string; unlock: { kind: string } }>): string[] {
  return roster.filter((item) => item.unlock.kind === 'beast').map((item) => item.id);
}

/** 候选池：已解锁 ∪ 来院专属，去重保序 */
export function arrivalPool(
  unlocked: readonly string[],
  roster: ReadonlyArray<{ id: string; unlock: { kind: string } }>
): string[] {
  const pool: string[] = [];
  const seen = new Set<string>();
  for (const id of unlocked) {
    if (seen.has(id)) continue;
    seen.add(id);
    pool.push(id);
  }
  for (const id of beastOnlyIds(roster)) {
    if (seen.has(id)) continue;
    seen.add(id);
    pool.push(id);
  }
  return pool;
}

/** 某时段的候选；为空时调用方回退全池（P-11 §11-6） */
export function periodPool(pool: readonly string[], period: ArrivalPeriod): string[] {
  return pool.filter((id) => beastTraits(id)?.periods.includes(period) ?? false);
}

/** P-11 §1 时段边界：05:00 / 09:00 / 17:00 / 21:00 整点归入新时段 */
export function arrivalPeriodOf(ts: number): ArrivalPeriod {
  // §11-22：固定北京时间，不读设备时区
  const hour = new Date(ts + 8 * 60 * 60 * 1000).getUTCHours();
  if (hour >= 5 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'dusk';
  return 'night';
}

/**
 * 气质面板候选（P-11 §8）：当前时段 inPeriod，按 hit → score → id 取前 N。
 * 只返回 id；名字与族名由 UI 查名册，不在此处暴露分数或概率。
 */
export function panelCandidateIds(
  tags: Partial<Record<TagId, number>>,
  period: ArrivalPeriod,
  pool: readonly string[],
  limit: number = ARRIVAL.panelCandidates
): string[] {
  const inPeriod = periodPool(pool, period);
  // §11-6：当前时段为空时回退全池，保证面板仍有实有候选
  const source = inPeriod.length > 0 ? inPeriod : pool.slice();
  const candidateCount = source.length;
  const rows = source.map((id) => ({
    id,
    hit: beastTagHits(tags, id),
    score: beastScore({ tags, id, visits: 0, lastBeastId: null, candidateCount }),
  }));
  rows.sort((a, b) => {
    if (b.hit !== a.hit) return b.hit - a.hit;
    if (b.score !== a.score) return b.score - a.score;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return rows.slice(0, Math.max(0, Math.floor(limit))).map((row) => row.id);
}
