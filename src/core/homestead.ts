/**
 * 小院气质派生（G2 单一来源）。
 * 纯函数：输入摆放列表与家具表，输出六标签命中数与三档亮度和气质数组。
 * 规则占位：等主策划 P-11 定稿后只改本文件，UI 与来院判定继续读同一份返回值。
 */
import { YARD_TAG_WHITELIST } from '../data/validate.ts';

export interface TaggedFurniture {
  id: string;
  tags: string[];
}

export interface PlacedRef {
  /** 摆放实例 id，用于去重 */
  id?: string;
  furnitureId: string;
}

export type TagLevel = 0 | 1 | 2;

export interface YardTagHit {
  tag: string;
  count: number;
  /** 0=未亮，1=微亮（1–2 件），2=明亮（≥3 件） */
  level: TagLevel;
}

export interface YardTagResult {
  /** 命中的气质标签，按件数降序、同件数按白名单顺序 */
  tags: string[];
  hits: YardTagHit[];
  levels: Record<string, TagLevel>;
  /** 参与计算的家具件数（去重后） */
  total: number;
}

const LEVEL_LIT = 3;
const LEVEL_SOFT = 1;

export function tagLevel(count: number): TagLevel {
  if (count >= LEVEL_LIT) return 2;
  if (count >= LEVEL_SOFT) return 1;
  return 0;
}

/**
 * @param placed 摆放列表（同一实例 id 只算一次；未知家具忽略）
 * @param catalog 家具表（只需 id 与 tags）
 */
export function recomputeYardTags(
  placed: readonly PlacedRef[],
  catalog: readonly TaggedFurniture[]
): YardTagResult {
  const tagsById = new Map<string, string[]>();
  for (const item of catalog) tagsById.set(item.id, item.tags);

  const seen = new Set<string>();
  const counts = new Map<string, number>();
  let total = 0;
  for (const item of placed) {
    if (item.id) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
    }
    const tags = tagsById.get(item.furnitureId);
    if (!tags) continue;
    total += 1;
    for (const tag of tags) {
      if (!YARD_TAG_WHITELIST.includes(tag)) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  // 确定性：先按件数降序，同件数按白名单顺序，不依赖输入顺序
  const order = new Map(YARD_TAG_WHITELIST.map((tag, index) => [tag, index]));
  const hits: YardTagHit[] = [...counts.entries()]
    .map(([tag, count]) => ({ tag, count, level: tagLevel(count) }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return (order.get(a.tag) ?? 99) - (order.get(b.tag) ?? 99);
    });

  const levels: Record<string, TagLevel> = {};
  for (const tag of YARD_TAG_WHITELIST) levels[tag] = 0;
  for (const hit of hits) levels[hit.tag] = hit.level;

  return { tags: hits.map((hit) => hit.tag), hits, levels, total };
}
