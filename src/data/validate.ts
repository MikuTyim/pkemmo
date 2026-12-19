import { SLOT_IDS } from '../core/constants.ts';
import {
  TABLE_LABELS,
  type AchievementDef,
  type ConsumableDef,
  type DailyGoalDef,
  type DataIssue,
  type DataTableId,
  type DialogueLine,
  type FurnitureDef,
  type GameData,
  type JournalTemplate,
  type PartDef,
  type PatternDef,
  type RecipeDef,
  type SlotDef,
  type SpeciesDef,
  type VisitorDef,
} from './types.ts';
import { PART_PRICE_RANGE, PART_SLOT_IDS } from './wardrobe.ts';
import { BEAST_TRAITS } from './arrival.ts';
import type { RosterEntry } from './roster.ts';

const TABLE_KEYS: DataTableId[] = [
  'species',
  'roster',
  'slots',
  'parts',
  'patterns',
  'visitors',
  'furniture',
  'recipes',
  'mementos',
  'journalTemplates',
  'achievements',
  'dialogue',
  'dailyGoals',
  'consumables',
];

const FURNITURE_CATEGORIES = ['seat', 'table', 'plant', 'lamp', 'decor'];
const MATERIAL_IDS = ['wood', 'fiber', 'dew', 'ore'];

/* P-08 修订稿 §2／§4：来源枚举、族→素体映射、分布与主色范围 */
const ROSTER_KINDS = ['starter', 'level', 'adventure', 'visitor', 'codex', 'shop', 'beast'];
const ROSTER_FAMILY_ART: Record<string, string> = {
  bud: 'bud',
  crystal: 'crystal',
  tide: 'tide',
  ember: 'crystal',
  chime: 'tide',
  gloomcap: 'bud',
};
const ROSTER_KIND_COUNTS: Record<string, number> = {
  starter: 3,
  level: 6,
  adventure: 6,
  visitor: 6,
  codex: 3,
  shop: 3,
  beast: 3,
};
const PALETTE_COUNT = 12;
const PERIODS = ['dawn', 'day', 'dusk', 'night'];const JOURNAL_TIMES = ['morning', 'day', 'night', 'any'];
const WEATHERS = ['sunny', 'rainy', 'foggy', 'any'];
const DIALOGUE_GROUPS = [
  'greeting',
  'personality',
  'mood',
  'time',
  'weather',
  'visitor',
  'interact',
  'activity',
  'wardrobe',
];
const CONSUMABLE_CATEGORIES = ['food', 'material', 'sticker', 'postcard'];
const UNLOCK_KINDS = [
  'default',
  'level',
  'bond',
  'codex',
  'visitorFriend',
  'shop',
  'guide',
  'craft',
  'condition',
];
const VISITOR_PERIODS = ['morning', 'day', 'dusk', 'night'];
const UNLOCK_CODEX_CATEGORIES = [
  'creatures',
  'visitors',
  'recipes',
  'furniture',
  'mementos',
  'achievements',
];

export class DataValidationError extends Error {
  readonly issues: DataIssue[];

  constructor(issues: DataIssue[]) {
    super(formatIssues(issues));
    this.name = 'DataValidationError';
    this.issues = issues;
  }
}

export function formatIssues(issues: DataIssue[]): string {
  return issues
    .map((issue) => `[${issue.level === 'error' ? '错误' : '提示'}] ${TABLE_LABELS[issue.table]}：${issue.message}`)
    .join('\n');
}

function tableOf(data: GameData, id: DataTableId): unknown {
  return (data as unknown as Record<string, unknown>)[id];
}

function error(issues: DataIssue[], table: DataTableId, message: string, id?: string): void {
  issues.push({ table, level: 'error', message, id });
}

function warn(issues: DataIssue[], table: DataTableId, message: string, id?: string): void {
  issues.push({ table, level: 'warn', message, id });
}

function checkUnique<T extends { id: string }>(
  rows: T[],
  table: DataTableId,
  issues: DataIssue[]
): void {
  const seen = new Set<string>();
  for (const row of rows) {
    if (typeof row !== 'object' || row === null || typeof row.id !== 'string' || row.id === '') {
      error(issues, table, '存在缺少 id 的条目');
      continue;
    }
    if (seen.has(row.id)) error(issues, table, `id「${row.id}」重复`, row.id);
    seen.add(row.id);
  }
}

function isNonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function checkUnlock(
  unlock: { kind?: string; note?: string; category?: string; target?: number } | undefined,
  table: DataTableId,
  id: string,
  issues: DataIssue[]
): void {
  if (!unlock || typeof unlock.kind !== 'string' || !UNLOCK_KINDS.includes(unlock.kind)) {
    error(issues, table, `解锁条件无效（${id}）`, id);
    return;
  }
  if (!isNonEmpty(unlock.note)) {
    error(issues, table, `缺少一句人话解锁条件（${id}）`, id);
  }
  if (unlock.kind === 'codex') {
    if (!unlock.category || !UNLOCK_CODEX_CATEGORIES.includes(unlock.category)) {
      error(issues, table, `图鉴解锁缺少有效页签（${id}）`, id);
    }
    if (!(typeof unlock.target === 'number' && unlock.target > 0)) {
      error(issues, table, `图鉴解锁缺少目标数量（${id}）`, id);
    }
  }
}

function checkSpecies(rows: SpeciesDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'species', issues);
  for (const row of rows) {
    if (!row.stages || row.stages.length !== 3) {
      error(issues, 'species', `阶段数量应为 3（${row.id}）`, row.id);
    }
    if (!row.baseStats) {
      error(issues, 'species', `缺少初始属性（${row.id}）`, row.id);
    }
  }
  const found = new Set(rows.map((row) => row.id));
  for (const id of ['bud', 'crystal', 'tide']) {
    if (!found.has(id as SpeciesDef['id'])) {
      error(issues, 'species', `缺少族系「${id}」`, id);
    }
  }
}

/**
 * P-08 修订稿 §6 同步清单第 4 项：
 * `(artFamily, palette)` 唯一、`beast` 枚举合法、商城计数 == 3、来源分布 30 条。
 * 同时交叉校验 P-11 §4 的 30 只来客字段（favTags 2 个、periods 1–2 个）。
 */
function checkRoster(rows: RosterEntry[], issues: DataIssue[]): void {
  checkUnique(rows, 'roster', issues);

  const artSlots = new Set<string>();
  const perArt = new Map<string, Set<number>>();
  const kindCount = new Map<string, number>();

  for (const row of rows) {
    const expectedArt = ROSTER_FAMILY_ART[row.family];
    if (!expectedArt) {
      error(issues, 'roster', `族「${row.family}」未登记素体映射（${row.id}）`, row.id);
    } else if (row.artFamily !== expectedArt) {
      error(issues, 'roster', `族「${row.family}」应使用素体「${expectedArt}」（${row.id}）`, row.id);
    }
    if (!Number.isInteger(row.palette) || row.palette < 0 || row.palette >= PALETTE_COUNT) {
      error(issues, 'roster', `palette 应为 0–${PALETTE_COUNT - 1} 的整数（${row.id}）`, row.id);
    }
    const key = `${row.artFamily}:${row.palette}`;
    if (artSlots.has(key)) {
      error(issues, 'roster', `外观撞色「${key}」（${row.id}）`, row.id);
    } else {
      artSlots.add(key);
    }
    const set = perArt.get(row.artFamily) ?? new Set<number>();
    set.add(row.palette);
    perArt.set(row.artFamily, set);

    if (!ROSTER_KINDS.includes(row.unlock.kind)) {
      error(issues, 'roster', `来源「${row.unlock.kind}」不在 7 类之内（${row.id}）`, row.id);
    }
    kindCount.set(row.unlock.kind, (kindCount.get(row.unlock.kind) ?? 0) + 1);
  }

  for (const [kind, expected] of Object.entries(ROSTER_KIND_COUNTS)) {
    const actual = kindCount.get(kind) ?? 0;
    if (actual !== expected) {
      error(issues, 'roster', `来源「${kind}」应为 ${expected} 只，当前 ${actual} 只`);
    }
  }
  for (const art of Object.values(ROSTER_FAMILY_ART)) {
    const set = perArt.get(art);
    if (!set || set.size !== 10) {
      error(issues, 'roster', `素体「${art}」应有 10 只且主色两两不同，当前 ${set?.size ?? 0} 个`);
    }
  }

  checkBeastTraits(rows, issues);
}

/** P-11 §4：每只 2 个偏好标签、1–2 个时段，ID 与名册一致且不重复 */
function checkBeastTraits(roster: RosterEntry[], issues: DataIssue[]): void {
  const ids = new Set(roster.map((row) => row.id));
  const seen = new Set<string>();
  for (const traits of BEAST_TRAITS) {
    if (!ids.has(traits.id)) {
      error(issues, 'roster', `来客字段「${traits.id}」不在 30 只名册内`, traits.id);
    }
    if (seen.has(traits.id)) error(issues, 'roster', `来客字段「${traits.id}」重复`, traits.id);
    seen.add(traits.id);
    if (traits.favTags.length !== 2) {
      error(issues, 'roster', `偏好标签应为 2 个（${traits.id}）`, traits.id);
    }
    if (traits.periods.length < 1 || traits.periods.length > 2) {
      error(issues, 'roster', `到访时段应为 1–2 个（${traits.id}）`, traits.id);
    }
    for (const period of traits.periods) {
      if (!PERIODS.includes(period)) {
        error(issues, 'roster', `时段「${period}」不合法（${traits.id}）`, traits.id);
      }
    }
  }
  if (seen.size !== roster.length) {
    error(issues, 'roster', `来客字段 ${seen.size} 条，应与名册 ${roster.length} 条一致`);
  }
}


function checkSlots(rows: SlotDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'slots', issues);
  if (rows.length !== SLOT_IDS.length) {
    error(issues, 'slots', `槽位数量应为 ${SLOT_IDS.length}，当前 ${rows.length}`);
  }
  const ids = rows.map((row) => row.id);
  for (const id of SLOT_IDS) {
    if (!ids.includes(id)) error(issues, 'slots', `缺少槽位「${id}」`, id);
  }
  if (ids.length === SLOT_IDS.length && ids.join(',') !== SLOT_IDS.join(',')) {
    error(issues, 'slots', `槽位顺序应为 ${SLOT_IDS.join(' → ')}`);
  }
}

function checkParts(rows: PartDef[], slots: SlotDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'parts', issues);
  for (const row of rows) {
    if (!PART_SLOT_IDS.includes(row.slot)) {
      error(issues, 'parts', `槽位「${row.slot}」不能放部位装扮（${row.id}）`, row.id);
      continue;
    }
    const slot = slots.find((item) => item.id === row.slot);
    if (!slot || slot.kind !== 'part') {
      error(issues, 'parts', `槽位「${row.slot}」未定义或类型不对（${row.id}）`, row.id);
    }
    if (row.price < PART_PRICE_RANGE.min || row.price > PART_PRICE_RANGE.max) {
      warn(
        issues,
        'parts',
        `价格 ${row.price} 超出 ${PART_PRICE_RANGE.min}–${PART_PRICE_RANGE.max} 绒币（${row.id}）`,
        row.id
      );
    }
    if (!isNonEmpty(row.name) || !isNonEmpty(row.artKey) || !isNonEmpty(row.description)) {
      error(issues, 'parts', `名称、描述或资源键为空（${row.id}）`, row.id);
    }
    if (typeof row.freeWhenUnlocked !== 'boolean') {
      error(issues, 'parts', `缺少条件免费标记（${row.id}）`, row.id);
    }
    checkUnlock(row.unlock, 'parts', row.id, issues);
  }
}

function checkPatterns(rows: PatternDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'patterns', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.name) || !isNonEmpty(row.artKey) || !isNonEmpty(row.description)) {
      error(issues, 'patterns', `名称、描述或资源键为空（${row.id}）`, row.id);
    }
    if (row.price < 0) error(issues, 'patterns', `价格不能为负（${row.id}）`, row.id);
    checkUnlock(row.unlock, 'patterns', row.id, issues);
  }
}

function checkVisitors(rows: VisitorDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'visitors', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.name) || !isNonEmpty(row.intro) || !isNonEmpty(row.story)) {
      error(issues, 'visitors', `名称、介绍或故事为空（${row.id}）`, row.id);
    } else {
      const storyLength = Array.from(row.story).length;
      if (storyLength < 90 || storyLength > 150) {
        warn(issues, 'visitors', `故事 ${storyLength} 字，应在 90–150 字（${row.id}）`, row.id);
      }
    }
    if (!Array.isArray(row.tags) || row.tags.length === 0) {
      error(issues, 'visitors', `缺少小院标签（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.periods) || row.periods.length === 0) {
      error(issues, 'visitors', `缺少到访时段（${row.id}）`, row.id);
    } else if (row.periods.some((period) => !VISITOR_PERIODS.includes(period))) {
      error(issues, 'visitors', `到访时段不合法（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.arrivalLines) || row.arrivalLines.length === 0) {
      error(issues, 'visitors', `缺少到访台词（${row.id}）`, row.id);
    }
    if (!isNonEmpty(row.friendLine) || !isNonEmpty(row.giftLine) || !isNonEmpty(row.friendGiftId)) {
      error(issues, 'visitors', `朋友文案或礼物为空（${row.id}）`, row.id);
    }
    if (!(row.firstMeetCoins >= 0) || !(row.friendCoins >= 0)) {
      error(issues, 'visitors', `绒币奖励不能为负（${row.id}）`, row.id);
    }
  }
}

function checkVisitorGifts(
  visitors: VisitorDef[],
  furniture: FurnitureDef[],
  recipes: RecipeDef[],
  issues: DataIssue[]
): void {
  const furnitureIds = new Set(furniture.map((row) => row.id));
  const recipeIds = new Set(recipes.map((row) => row.id));
  for (const visitor of visitors) {
    if (!visitor.friendGiftId) continue;
    if (!furnitureIds.has(visitor.friendGiftId) && !recipeIds.has(visitor.friendGiftId)) {
      error(
        issues,
        'visitors',
        `朋友礼物「${visitor.friendGiftId}」不在家具或食谱表中（${visitor.id}）`,
        visitor.id
      );
    }
  }
}

/** 六标签白名单：气质面板与来院判定共用（G2/G3） */
export const YARD_TAG_WHITELIST = ['花香', '温暖', '安静', '向阳', '阴凉', '湿润'];

function checkFurniture(rows: FurnitureDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'furniture', issues);
  const artIds = new Set<string>();
  for (const row of rows) {
    if (!FURNITURE_CATEGORIES.includes(row.category)) {
      error(issues, 'furniture', `类别「${row.category}」不在 5 类之内（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.tags) || row.tags.length === 0) {
      error(issues, 'furniture', `缺少标签（${row.id}）`, row.id);
    } else {
      for (const tag of row.tags) {
        if (!YARD_TAG_WHITELIST.includes(tag)) {
          error(
            issues,
            'furniture',
            `标签「${tag}」不在 6 类白名单内（${row.id}，允许：${YARD_TAG_WHITELIST.join('/')}）`,
            row.id
          );
        }
      }
    }
    // A-12：artId 形如 fu-01-seat，全局唯一
    if (typeof row.artId !== 'string' || !/^fu-\d{2}-[a-z]+$/.test(row.artId)) {
      error(issues, 'furniture', `artId 缺失或格式不是 fu-NN-xxx（${row.id}）`, row.id);
    } else if (artIds.has(row.artId)) {
      error(issues, 'furniture', `artId 重复「${row.artId}」（${row.id}）`, row.id);
    } else {
      artIds.add(row.artId);
    }
    if (row.footprint !== 1 && row.footprint !== 2) {
      error(issues, 'furniture', `footprint 只能是 1 或 2（${row.id}）`, row.id);
    }
    if (row.rot !== 2 && row.rot !== 4) {
      error(issues, 'furniture', `rot 只能是 2 或 4（${row.id}）`, row.id);
    }
    if (row.layer !== 0 && row.layer !== 1) {
      error(issues, 'furniture', `layer 只能是 0 或 1（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.costs) || row.costs.length === 0) {
      error(issues, 'furniture', `缺少合成材料（${row.id}）`, row.id);
    } else {
      let total = 0;
      for (const cost of row.costs) {
        if (typeof cost.material !== 'string' || !MATERIAL_IDS.includes(cost.material)) {
          error(issues, 'furniture', `材料「${cost.material}」不在 4 类之内（${row.id}）`, row.id);
        }
        if (!(cost.amount > 0)) {
          error(issues, 'furniture', `材料数量应大于 0（${row.id}）`, row.id);
        } else if (cost.amount > 12) {
          warn(issues, 'furniture', `材料成本 ${cost.amount} 超出 1–12（${row.id}）`, row.id);
        }
        total += Math.max(0, cost.amount);
      }
      if (total < 3 || total > 12) {
        error(issues, 'furniture', `材料合计 ${total} 不在 3–12（${row.id}）`, row.id);
      }
    }
    if (typeof row.extraSource !== 'string') {
      error(issues, 'furniture', `缺少额外获得途径字段（${row.id}）`, row.id);
    }
    if (!isNonEmpty(row.artKey)) error(issues, 'furniture', `资源键为空（${row.id}）`, row.id);
    checkUnlock(row.unlock, 'furniture', row.id, issues);
  }
}

function checkRecipes(rows: RecipeDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'recipes', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.name) || !isNonEmpty(row.description) || !isNonEmpty(row.reaction)) {
      error(issues, 'recipes', `名称、描述或契兽反应为空（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.ingredients) || row.ingredients.length === 0) {
      error(issues, 'recipes', `缺少食材（${row.id}）`, row.id);
    } else {
      for (const ingredient of row.ingredients) {
        if (!isNonEmpty(ingredient.itemId) || !(ingredient.qty > 0)) {
          error(issues, 'recipes', `食材条目无效（${row.id}）`, row.id);
        }
      }
    }
    checkUnlock(row.unlock, 'recipes', row.id, issues);
  }
}

function checkMementos(rows: { id: string; name: string; kind: string; flavor: string }[], issues: DataIssue[]): void {
  checkUnique(rows, 'mementos', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.name) || !isNonEmpty(row.flavor)) {
      error(issues, 'mementos', `名称或文案为空（${row.id}）`, row.id);
    }
    if (row.kind !== 'decor' && row.kind !== 'sticker') {
      error(issues, 'mementos', `类别「${row.kind}」无效（${row.id}）`, row.id);
    }
  }
}

function checkJournal(rows: JournalTemplate[], issues: DataIssue[]): void {
  checkUnique(rows, 'journalTemplates', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.text) || !isNonEmpty(row.trigger)) {
      error(issues, 'journalTemplates', `文案或触发条件为空（${row.id}）`, row.id);
    } else if (Array.from(row.text).length > 40) {
      warn(issues, 'journalTemplates', `文案超过 40 字（${row.id}）`, row.id);
    }
    if (!JOURNAL_TIMES.includes(row.time)) {
      error(issues, 'journalTemplates', `时段「${row.time}」无效（${row.id}）`, row.id);
    }
    if (!WEATHERS.includes(row.weather)) {
      error(issues, 'journalTemplates', `天气「${row.weather}」无效（${row.id}）`, row.id);
    }
  }
}

function checkAchievements(rows: AchievementDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'achievements', issues);
  for (const row of rows) {
    if (
      !isNonEmpty(row.name) ||
      !isNonEmpty(row.description) ||
      !isNonEmpty(row.condition) ||
      !isNonEmpty(row.metric)
    ) {
      error(issues, 'achievements', `名称、条件、描述或指标为空（${row.id}）`, row.id);
    }
    if (!(row.target > 0)) error(issues, 'achievements', `目标值应大于 0（${row.id}）`, row.id);
    if (!(row.coins >= 0)) error(issues, 'achievements', `绒币奖励不能为负（${row.id}）`, row.id);
  }
}

function checkDialogue(rows: DialogueLine[], issues: DataIssue[]): void {
  checkUnique(rows, 'dialogue', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.text) || !isNonEmpty(row.trigger)) {
      error(issues, 'dialogue', `台词或触发为空（${row.id}）`, row.id);
    } else if (Array.from(row.text).length > 24) {
      warn(issues, 'dialogue', `台词超过 24 字（${row.id}）`, row.id);
    }
    if (!DIALOGUE_GROUPS.includes(row.group)) {
      error(issues, 'dialogue', `分组「${row.group}」无效（${row.id}）`, row.id);
    }
  }
}

function checkDailyGoals(rows: DailyGoalDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'dailyGoals', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.text) || !isNonEmpty(row.metric)) {
      error(issues, 'dailyGoals', `文案或指标为空（${row.id}）`, row.id);
    }
    if (row.kind !== 'always' && row.kind !== 'conditional') {
      error(issues, 'dailyGoals', `类型「${row.kind}」无效（${row.id}）`, row.id);
    }
    if (!(row.target > 0)) {
      error(issues, 'dailyGoals', `目标值应大于 0（${row.id}）`, row.id);
    }
  }
}

function checkConsumables(rows: ConsumableDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'consumables', issues);
  for (const row of rows) {
    if (!CONSUMABLE_CATEGORIES.includes(row.category)) {
      error(issues, 'consumables', `类别「${row.category}」无效（${row.id}）`, row.id);
    }
    if (row.price < 10 || row.price > 60) {
      warn(issues, 'consumables', `价格 ${row.price} 超出 10–60 绒币（${row.id}）`, row.id);
    }
    if (!isNonEmpty(row.name) || !isNonEmpty(row.description) || !isNonEmpty(row.effect)) {
      error(issues, 'consumables', `名称、描述或效果为空（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.grants) || row.grants.length === 0) {
      error(issues, 'consumables', `发放内容为空（${row.id}）`, row.id);
    } else {
      for (const grant of row.grants) {
        if (!isNonEmpty(grant.itemId) || !(grant.qty > 0)) {
          error(issues, 'consumables', `发放条目无效（${row.id}）`, row.id);
        }
      }
    }
    if (typeof row.repeatable !== 'boolean' || typeof row.freeWhenUnlocked !== 'boolean') {
      error(issues, 'consumables', `缺少可重复购买或条件免费标记（${row.id}）`, row.id);
    }
    if (!isNonEmpty(row.artKey)) error(issues, 'consumables', `资源键为空（${row.id}）`, row.id);
    checkUnlock(row.unlock, 'consumables', row.id, issues);
  }
}

function checkTargets(data: GameData, issues: DataIssue[]): void {
  const targets = data.targets;
  if (!targets || typeof targets !== 'object') {
    warn(issues, 'species', '缺少内容目标数量配置，跳过数量提示');
    return;
  }
  const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0);
  const actual: Record<string, number> = {
    species: count(data.species),
    roster: count(data.roster),
    slots: count(data.slots),
    parts: count(data.parts),
    patterns: count(data.patterns),
    visitors: count(data.visitors),
    furniture: count(data.furniture),
    recipes: count(data.recipes),
    mementos: count(data.mementos),
    journalTemplates: count(data.journalTemplates),
    achievements: count(data.achievements),
    dialogue: count(data.dialogue),
    dailyGoals: count(data.dailyGoals),
    consumables: count(data.consumables),
  };
  const mapping: Array<[DataTableId, number]> = [
    ['species', targets.species],
    ['roster', targets.roster],
    ['slots', targets.slots],
    ['parts', targets.parts],
    ['patterns', targets.patterns],
    ['visitors', targets.visitors],
    ['furniture', targets.furniture],
    ['recipes', targets.recipes],
    ['mementos', targets.mementos],
    ['journalTemplates', targets.journal],
    ['achievements', targets.achievements],
    ['dialogue', targets.dialogue],
    ['dailyGoals', targets.dailyGoals],
    ['consumables', targets.consumables],
  ];
  for (const [table, target] of mapping) {
    const count = actual[table];
    if (count < target) {
      warn(issues, table, `当前 ${count} / 目标 ${target}，内容尚未到位`, undefined);
    } else if (count > target) {
      warn(issues, table, `当前 ${count} 条，已超过首发目标 ${target}`, undefined);
    }
  }
}

export function validateGameData(data: GameData): DataIssue[] {
  const issues: DataIssue[] = [];
  for (const table of TABLE_KEYS) {
    const value = tableOf(data, table);
    if (!Array.isArray(value)) {
      error(issues, table, `数据表「${TABLE_LABELS[table]}」缺失或不是数组`);
    }
  }

  const species = Array.isArray(data.species) ? data.species : [];
  const roster = Array.isArray(data.roster) ? data.roster : [];
  const slots = Array.isArray(data.slots) ? data.slots : [];
  const parts = Array.isArray(data.parts) ? data.parts : [];
  const patterns = Array.isArray(data.patterns) ? data.patterns : [];
  const visitors = Array.isArray(data.visitors) ? data.visitors : [];
  const furniture = Array.isArray(data.furniture) ? data.furniture : [];
  const recipes = Array.isArray(data.recipes) ? data.recipes : [];
  const mementos = Array.isArray(data.mementos) ? data.mementos : [];
  const journal = Array.isArray(data.journalTemplates) ? data.journalTemplates : [];
  const achievements = Array.isArray(data.achievements) ? data.achievements : [];
  const dialogue = Array.isArray(data.dialogue) ? data.dialogue : [];
  const dailyGoals = Array.isArray(data.dailyGoals) ? data.dailyGoals : [];
  const consumables = Array.isArray(data.consumables) ? data.consumables : [];

  checkSpecies(species, issues);
  checkRoster(roster, issues);
  checkSlots(slots, issues);
  checkParts(parts, slots, issues);
  checkPatterns(patterns, issues);
  checkVisitors(visitors, issues);
  checkFurniture(furniture, issues);
  checkRecipes(recipes, issues);
  checkVisitorGifts(visitors, furniture, recipes, issues);
  checkMementos(mementos, issues);
  checkJournal(journal, issues);
  checkAchievements(achievements, issues);
  checkDialogue(dialogue, issues);
  checkDailyGoals(dailyGoals, issues);
  checkConsumables(consumables, issues);
  checkTargets(data, issues);
  return issues;
}
