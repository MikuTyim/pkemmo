/**
 * 访客最小闭环的纯规则：概率、保底、候选、停留、包裹。
 * 只放常量与纯函数，不读写存档；存档字段与写入在 store.ts。
 */
import { VISITOR_CATALOG } from '../data/content.ts';
import type { VisitorDef, VisitorPeriod } from '../data/types.ts';
import { hashString, mulberry32 } from './rng.ts';

/** 基础到访概率（V3.2 D12：D2 起 0.45） */
export const VISITOR_BASE_CHANCE = 0.45;
/** 偏爱匹配（访客标签命中院子气质） */
export const VISITOR_FAVOR_CHANCE = 0.65;
/** 连续 2 天无客，第 3 天保底（V3.2 D12） */
export const VISITOR_GUARANTEE_DAYS = 2;
/** 单次停留 45 分钟（D2；跨 06:00 提前离开） */
export const VISITOR_STAY_MS = 45 * 60 * 1000;
/** 每位每日最多互动 2 次 */
export const VISITOR_INTERACT_LIMIT = 2;
/** 累计到访 3 次成朋友 */
export const VISITOR_FRIEND_VISITS = 3;
/** 当日首次互动 +3 羁绊 */
export const VISITOR_BOND_GAIN = 3;
const PACKAGE_ITEMS = ['wood', 'fiber', 'dew', 'ore'] as const;

export function visitorById(id: string | null): VisitorDef | null {
  if (!id) return null;
  return VISITOR_CATALOG.find((item) => item.id === id) ?? null;
}

export function visitorPeriods(): VisitorPeriod[] {
  return ['morning', 'day', 'dusk', 'night'];
}

/** 当日判定掷点：dayKey + 存档种子，同一天刷新结果一致 */
export function visitorRoll(key: string, seed: number): number {
  const rng = mulberry32(hashString(`visitor:${key}:${seed >>> 0}`));
  return rng();
}

/** 候选：按时段过滤 → 未到访优先 → 同日按种子定序 */
export function pickVisitor(
  key: string,
  seed: number,
  period: VisitorPeriod,
  affinity: Record<string, number>
): VisitorDef | null {
  const pool = VISITOR_CATALOG.filter((item) => item.periods.includes(period));
  if (pool.length === 0) return null;
  const sorted = pool.slice().sort((a, b) => {
    const av = affinity[a.id] ?? 0;
    const bv = affinity[b.id] ?? 0;
    if ((av > 0) !== (bv > 0)) return av > 0 ? 1 : -1;
    if (av !== bv) return av - bv;
    return (
      hashString(`${key}:${seed >>> 0}:${a.id}`) - hashString(`${key}:${seed >>> 0}:${b.id}`)
    );
  });
  return sorted[0];
}

/** W2-01 出口二：心情→到访概率修正（≥75 +0.05，<40 −0.05） */
export function visitorMoodBonus(mood: number): number {
  return mood >= 75 ? 0.05 : mood < 40 ? -0.05 : 0;
}

export function visitorChance(def: VisitorDef, yardTags: string[], mood = 60): number {
  const base = def.tags.some((tag) => yardTags.includes(tag))
    ? VISITOR_FAVOR_CHANCE
    : VISITOR_BASE_CHANCE;
  return Math.max(0, Math.min(1, base + visitorMoodBonus(mood)));
}

/** 门口包裹里的材料：按访客与日期派生，同一访客同一天稳定 */
export function visitorPackageItem(id: string, key: string, seed: number): string {
  const index = hashString(`gift:${id}:${key}:${seed >>> 0}`) % PACKAGE_ITEMS.length;
  return PACKAGE_ITEMS[index];
}

/** 到访台词：按日期在 arrivalLines 里定序，避免每次刷新换一句 */
export function visitorArrivalLine(def: VisitorDef, key: string, seed: number): string {
  if (def.arrivalLines.length === 0) return def.intro;
  const index = hashString(`line:${def.id}:${key}:${seed >>> 0}`) % def.arrivalLines.length;
  return def.arrivalLines[index];
}
