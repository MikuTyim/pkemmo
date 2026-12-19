/**
 * P-11 §12 兽客产出与文案（批次 8 纯函数）。
 *
 * 只做确定性计算：材料数量／种类、归因句、来院卡特征句、重复来访台词。
 * 不读存档、不写存档、不读系统时间；`dayKey`／`seed`／`tags` 全部由调用方传入。
 *
 * 文案红线（A2-G2-06）：不出现「错过／来不及／失败／没了／捕捉／稀有／概率／明信片」，
 * 也不出现数字与概率。
 */
import {
  BEAST_TAG_LABEL,
  BEAST_TAG_ORDER,
  beastTraits,
  type TagId,
} from '../data/arrival.ts';
import { rosterById, type RosterFamily } from '../data/roster.ts';
import { hashString } from './rng.ts';

/** 材料只允许四种，与 inventory 键一致 */
export type MaterialId = 'wood' | 'fiber' | 'dew' | 'ore';

/** 六标签 → 材料（P-11 §12 表） */
export const TAG_MATERIAL: Record<TagId, MaterialId> = {
  flower: 'fiber',
  warm: 'wood',
  quiet: 'fiber',
  sun: 'wood',
  shade: 'ore',
  damp: 'dew',
};

/** 无标签命中时的族回退：[第一材料, 第二材料]（P-11 §12 表） */
export const FAMILY_MATERIAL: Record<RosterFamily, [MaterialId, MaterialId]> = {
  bud: ['fiber', 'dew'],
  crystal: ['ore', 'wood'],
  tide: ['dew', 'fiber'],
  ember: ['wood', 'ore'],
  chime: ['fiber', 'wood'],
  gloomcap: ['dew', 'ore'],
};

export interface BeastMaterial {
  itemId: MaterialId;
  /** 1–2 */
  count: number;
  /** 命中的标签；无命中走族回退时为 null */
  tag: TagId | null;
}

/**
 * §12 材料：数量 `1 + fnv1a(dayKey,seed,'mat',id) % 2`；
 * 种类取命中标签中计数最高者，同分按 §2 排序号；
 * 无命中走族回退，份数 1 取第一材料、份数 2 取第二材料。
 */
export function beastMaterial(
  tags: Partial<Record<TagId, number>>,
  id: string,
  dayKeyValue: string,
  seed: number
): BeastMaterial {
  const count = 1 + (hashString(`${dayKeyValue}|${seed >>> 0}|mat|${id}`) % 2);
  const traits = beastTraits(id);
  if (!traits) {
    // 未知 ID 不进池；真遇到时给最小产出，不抛错（§11-16）
    return { itemId: 'fiber', count, tag: null };
  }
  const hits = traits.favTags.filter((tag) => (tags[tag] ?? 0) > 0);
  if (hits.length > 0) {
    const chosen = hits.slice().sort((a, b) => {
      const weightDiff = (tags[b] ?? 0) - (tags[a] ?? 0);
      if (weightDiff !== 0) return weightDiff;
      return BEAST_TAG_ORDER[a] - BEAST_TAG_ORDER[b];
    })[0];
    return { itemId: TAG_MATERIAL[chosen], count, tag: chosen };
  }
  const entry = rosterById(id);
  const table = FAMILY_MATERIAL[entry?.family ?? 'bud'];
  return { itemId: table[count === 2 ? 1 : 0], count, tag: null };
}

/** 归因句模板：与命中标签一一对应，一句一读 */
const REASON_LINES: Record<TagId, string> = {
  flower: '它闻到了院里的花香，慢慢走了进来。',
  warm: '院里暖暖的，它挑了块地方趴下。',
  quiet: '院子很安静，它愿意多待一会儿。',
  sun: '阳光正好，它追着光斑进了院子。',
  shade: '院里有片阴凉，它挪过去歇脚。',
  damp: '空气里带着湿润，它循着水汽来了。',
};

/**
 * §12 归因文案：取命中标签中计数最高者（同分按 §2 排序号），恰 1 句；
 * 无命中走族回退一句。
 */
export function beastReasonLine(
  id: string,
  tags: Partial<Record<TagId, number>>
): string {
  const traits = beastTraits(id);
  if (!traits) return '它在院门口停了一会儿，慢慢走了进来。';
  const hits = traits.favTags.filter((tag) => (tags[tag] ?? 0) > 0);
  if (hits.length === 0) {
    const entry = rosterById(id);
    return `它循着${entry?.familyLabel ?? '院子'}的气息来了。`;
  }
  const chosen = hits.slice().sort((a, b) => {
    const weightDiff = (tags[b] ?? 0) - (tags[a] ?? 0);
    if (weightDiff !== 0) return weightDiff;
    return BEAST_TAG_ORDER[a] - BEAST_TAG_ORDER[b];
  })[0];
  return REASON_LINES[chosen];
}

/** 来院卡三段之二：一句特征（不带数字与概率） */
export function beastFeatureLine(id: string): string {
  const traits = beastTraits(id);
  if (!traits) return '它喜欢在院子里慢慢转悠。';
  const labels = traits.favTags.map((tag) => BEAST_TAG_LABEL[tag]);
  return `喜欢${labels[0]}和${labels[1]}的角落。`;
}

/** 重复来访台词：固定 3 条，第 4 次回到第 1 条（P-11 §12） */
export const BEAST_LINES: readonly string[] = [
  '它在你脚边转了一圈，尾巴轻轻扫过地面。',
  '它凑近闻了闻你的手心，又退回去坐好。',
  '它把下巴搁在爪子上，安静地看着你。',
];

/** `visits` 为含本次的到访次数：第 1 次 → 0，第 4 次 → 0 */
export function beastLineIndex(visits: number): number {
  const count = Math.max(1, Math.floor(visits));
  return (count - 1) % BEAST_LINES.length;
}

export function beastLine(_id: string, visits: number): string {
  return BEAST_LINES[beastLineIndex(visits)];
}
