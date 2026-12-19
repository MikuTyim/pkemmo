/**
 * P-11 来院判定纯函数（A-2 批次 7，签名冻结）。
 *
 * 冻结签名：`pickBeast(dayKey, seed, period, tags, pool, missStreak) → { id, reason }`
 *  - 不读存档、不写存档、不读系统时间；`dayKey`／`period` 由调用方传入；
 *  - `reason` 只允许 `tag2｜tag1｜pool｜pity｜none`，不进 `any`、不散落 store；
 *  - 权重、命中与时段规则全部复用 `data/arrival.ts`，本文件不复制常量。
 *
 * 第 7 个参数 `context` 为可选只读上下文（到访次数／上次到访日／昨日同只／已解锁集），
 * 只参与 §8 排序与 §10 保底顺位；不传时按新档处理（全部 `visits=0`、无昨日同只）。
 * 这样冻结的前六个入参保持不变，调用方按需补上下文。
 */
import {
  ARRIVAL,
  arrivalPool,
  beastScore,
  beastTagHits,
  beastTraits,
  periodPool,
  type ArrivalPeriod,
  type TagId,
} from '../data/arrival.ts';
import { INITIAL_ROSTER, ROSTER } from '../data/roster.ts';
import { hashString } from './rng.ts';

/** P-11 §6 判定原因联合 */
export type BeastReason = 'tag2' | 'tag1' | 'pool' | 'pity' | 'none';

export interface BeastPick {
  /** 无客时为 null；`reason == 'none'` 只影响内部状态，不出「今日无客」文案 */
  id: string | null;
  reason: BeastReason;
}

/** 可选只读上下文：只影响 §8 排序键与 §10 保底顺位 */
export interface BeastPickContext {
  /** 图鉴记录的到访次数；缺省视为 0（新鲜） */
  visits?: Readonly<Record<string, number>>;
  /** 上次到访日键，用于 §8 排序键 4 */
  lastVisitDay?: Readonly<Record<string, string>>;
  /** 昨日同只；有其他候选时权重归 0 */
  lastBeastId?: string | null;
  /** 已解锁的来客 ID；保底顺位 1 用 */
  unlocked?: readonly string[];
}

/** P-11 §1 四个时段，顺序固定 */
export const ARRIVAL_PERIODS: readonly ArrivalPeriod[] = ['dawn', 'day', 'dusk', 'night'];

/** P-11 §8 `rng01(str)`：FNV-1a 结果除以 2^32，落在 [0,1) */
export function rng01(key: string): number {
  return hashString(key) / 4294967296;
}

/** 名册里的解锁方式：只读一次，保底顺位 1 用 */
const UNLOCK_KIND = new Map<string, string>(ROSTER.map((item) => [item.id, item.unlock.kind]));

interface BeastRow {
  id: string;
  hit: number;
  score: number;
  visits: number;
  lastVisitDay: string;
}

function toRows(
  ids: readonly string[],
  tags: Partial<Record<TagId, number>>,
  context: BeastPickContext
): BeastRow[] {
  const visits = context.visits ?? {};
  const lastVisitDay = context.lastVisitDay ?? {};
  const candidateCount = ids.length;
  return ids.map((id) => ({
    id,
    hit: beastTagHits(tags, id),
    score: beastScore({
      tags,
      id,
      visits: visits[id] ?? 0,
      lastBeastId: context.lastBeastId ?? null,
      candidateCount,
    }),
    visits: visits[id] ?? 0,
    lastVisitDay: lastVisitDay[id] ?? '',
  }));
}

/**
 * P-11 §8 加权抽取：排序键 hit DESC → score DESC → visits ASC → lastVisitDay ASC → id ASC。
 * 权重全为 0 时全部按 1 计，保证永远能抽出一只。
 */
function weightedPick(
  rows: readonly BeastRow[],
  dayKey: string,
  seed: number,
  tier: BeastReason
): string {
  const sorted = rows.slice().sort((a, b) => {
    if (b.hit !== a.hit) return b.hit - a.hit;
    if (b.score !== a.score) return b.score - a.score;
    if (a.visits !== b.visits) return a.visits - b.visits;
    if (a.lastVisitDay !== b.lastVisitDay) return a.lastVisitDay < b.lastVisitDay ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const weights = sorted.map((row) => Math.max(0, row.score));
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    const index = Math.floor(rng01(`${dayKey}|${seed >>> 0}|${tier}`) * sorted.length);
    return sorted[Math.min(index, sorted.length - 1)].id;
  }
  let r = rng01(`${dayKey}|${seed >>> 0}|${tier}`) * total;
  for (let i = 0; i < sorted.length; i += 1) {
    r -= weights[i];
    if (r < 0) return sorted[i].id;
  }
  return sorted[sorted.length - 1].id;
}

/** 保底顺位收窄：当前时段内有该顺位候选就只在时段内选，否则放宽到全时段 */
function narrow(rows: readonly BeastRow[], inPeriod: ReadonlySet<string>): BeastRow[] {
  const within = rows.filter((row) => inPeriod.has(row.id));
  return within.length > 0 ? within : rows.slice();
}

/**
 * P-11 §10 保底抽取：
 *  1. 池内 `unlock.kind == 'beast'` 且未解锁；
 *  2. 池内 `visits == 0`；
 *  3. 全池。
 * 只保证有客，不保证新客；仍按 §8 排序，不清昨日权重。
 */
function pityPick(
  pool: readonly string[],
  inPeriod: readonly string[],
  dayKey: string,
  seed: number,
  tags: Partial<Record<TagId, number>>,
  context: BeastPickContext
): string {
  const rows = toRows(pool, tags, context);
  const unlocked = new Set(context.unlocked ?? []);
  const inPeriodSet = new Set(inPeriod);
  const beastLocked = rows.filter(
    (row) => UNLOCK_KIND.get(row.id) === 'beast' && !unlocked.has(row.id)
  );
  const fresh = rows.filter((row) => row.visits === 0);

  const tier1 = narrow(beastLocked, inPeriodSet);
  if (tier1.length > 0) return weightedPick(tier1, dayKey, seed, 'pity');
  const tier2 = narrow(fresh, inPeriodSet);
  if (tier2.length > 0) return weightedPick(tier2, dayKey, seed, 'pity');
  return weightedPick(narrow(rows, inPeriodSet), dayKey, seed, 'pity');
}

/**
 * P-11 §6 判定入口（冻结签名）。
 *
 * 流程：时段过滤（空则回退全池，§11-6）→ 命中分级 → 保底 → 掷点 → 三级回退。
 * 每一级都可空，但空只表示落到下一级，不判「今日无客」。
 */
export function pickBeast(
  dayKey: string,
  seed: number,
  period: ArrivalPeriod,
  tags: Partial<Record<TagId, number>>,
  pool: readonly string[],
  missStreak: number,
  context: BeastPickContext = {}
): BeastPick {
  // §11-24：非法时段直接失败，不静默按 day 处理
  if (!ARRIVAL_PERIODS.includes(period)) {
    throw new TypeError(`未知时段：${String(period)}`);
  }

  // §11-16：未知 ID 过滤掉，不参与抽取
  const known = pool.filter((id) => beastTraits(id) !== null);
  // §11-15：空池（脏数据）返回 none，生产不崩
  if (known.length === 0) return { id: null, reason: 'none' };

  const periodOnly = periodPool(known, period);
  // §11-6：当前时段为空时回退全池
  const inPeriod = periodOnly.length > 0 ? periodOnly : known;

  // §10：连续 3 天无客，第 4 天必出，不再掷点
  if (Math.max(0, Math.floor(missStreak)) >= ARRIVAL.pityThreshold) {
    return { id: pityPick(known, inPeriod, dayKey, seed, tags, context), reason: 'pity' };
  }

  const rows = toRows(inPeriod, tags, context);
  const tag2 = rows.filter((row) => row.hit === 2);
  const tag1 = rows.filter((row) => row.hit === 1);
  const p = tag2.length > 0 || tag1.length > 0 ? ARRIVAL.tagP : ARRIVAL.baseP;
  if (rng01(`${dayKey}|${seed >>> 0}|arrive`) >= p) return { id: null, reason: 'none' };

  // §9 三级回退：tag2 → tag1 → 池内
  if (tag2.length > 0) return { id: weightedPick(tag2, dayKey, seed, 'tag2'), reason: 'tag2' };
  if (tag1.length > 0) return { id: weightedPick(tag1, dayKey, seed, 'tag1'), reason: 'tag1' };
  return { id: weightedPick(rows, dayKey, seed, 'pool'), reason: 'pool' };
}

/** 新档候选池：已解锁 3 ∪ 来院专属 3 = 6（P-11 §5） */
export function newSaveBeastPool(): string[] {
  return arrivalPool(INITIAL_ROSTER, ROSTER);
}
