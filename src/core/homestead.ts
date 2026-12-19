/**
 * 小院气质派生（G2 单一来源）。
 * 纯函数：输入摆放列表与家具表，输出六标签命中计数与三档亮度。
 *
 * 口径按 P-11 §2–§3：
 *  - `tags` 为 `Record<TagId, number>`，只含 `count > 0` 的键；空院返回 `{}`；
 *  - 同一实例 id 只算一次，同款不同实例各算一次；
 *  - 单件多标签逐项各计 1 次，未登记标签忽略；
 *  - 面板展示排序 `count DESC → P-11 排序号 ASC`。
 */
import {
  BEAST_TAG_LABEL,
  BEAST_TAG_LABEL_TO_ID,
  BEAST_TAG_ORDER,
  YARD_TAG_IDS,
  type TagId,
} from '../data/arrival.ts';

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

/** 存档字段：六标签计数；只含命中键 */
export type YardTagCounts = Record<TagId, number>;

export interface YardTagHit {
  tag: TagId;
  count: number;
  /** 0=未亮，1=微亮（1–2 件），2=明亮（≥3 件） */
  level: TagLevel;
}

export interface YardTagResult {
  /** 计数：只含 count>0 的标签键，空院为 {} */
  tags: YardTagCounts;
  /** 命中的气质标签，按件数降序、同件数按 P-11 排序号 */
  hits: YardTagHit[];
  /** 六标签完整三档，未命中为 0 */
  levels: Record<TagId, TagLevel>;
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

/** 当前已亮气质词（count>0），按六标签固定展示顺序 */
export function yardTagLabels(counts: Partial<YardTagCounts>): string[] {
  return YARD_TAG_IDS.filter((id) => (counts[id] ?? 0) > 0).map((id) => BEAST_TAG_LABEL[id]);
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
  const counts = new Map<TagId, number>();
  let total = 0;
  for (const item of placed) {
    if (item.id) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
    }
    const tags = tagsById.get(item.furnitureId);
    if (!tags) continue;
    total += 1;
    const hitThisItem = new Set<TagId>();
    for (const label of tags) {
      const id = BEAST_TAG_LABEL_TO_ID[label];
      if (!id || hitThisItem.has(id)) continue;
      hitThisItem.add(id);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  // 确定性：先按件数降序，同件数按 P-11 排序号，不依赖输入顺序
  const hits: YardTagHit[] = [...counts.entries()]
    .map(([tag, count]) => ({ tag, count, level: tagLevel(count) }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return BEAST_TAG_ORDER[a.tag] - BEAST_TAG_ORDER[b.tag];
    });

  const tags = {} as YardTagCounts;
  for (const hit of hits) tags[hit.tag] = hit.count;

  const levels = {} as Record<TagId, TagLevel>;
  for (const id of YARD_TAG_IDS) levels[id] = 0;
  for (const hit of hits) levels[hit.tag] = hit.level;

  return { tags, hits, levels, total };
}
