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

const TABLE_KEYS: DataTableId[] = [
  'species',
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
const JOURNAL_TIMES = ['morning', 'day', 'night', 'any'];
const WEATHERS = ['sunny', 'rainy', 'foggy', 'any'];
const DIALOGUE_GROUPS = ['greeting', 'personality', 'mood', 'time', 'weather', 'visitor'];
const CONSUMABLE_CATEGORIES = ['food', 'material', 'sticker', 'postcard'];
const UNLOCK_KINDS = ['default', 'level', 'bond', 'codex', 'visitorFriend', 'shop', 'guide'];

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
  unlock: { kind?: string } | undefined,
  table: DataTableId,
  id: string,
  issues: DataIssue[]
): void {
  if (!unlock || typeof unlock.kind !== 'string' || !UNLOCK_KINDS.includes(unlock.kind)) {
    error(issues, table, `解锁条件无效（${id}）`, id);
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
    if (!isNonEmpty(row.name) || !isNonEmpty(row.artKey)) {
      error(issues, 'parts', `名称或资源键为空（${row.id}）`, row.id);
    }
    checkUnlock(row.unlock, 'parts', row.id, issues);
  }
}

function checkPatterns(rows: PatternDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'patterns', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.name) || !isNonEmpty(row.artKey)) {
      error(issues, 'patterns', `名称或资源键为空（${row.id}）`, row.id);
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
    }
    if (!Array.isArray(row.tags) || row.tags.length === 0) {
      error(issues, 'visitors', `缺少小院标签（${row.id}）`, row.id);
    }
    if (row.from < 0 || row.to > 24 || row.from >= row.to) {
      error(issues, 'visitors', `到访时段不合法 ${row.from}–${row.to}（${row.id}）`, row.id);
    }
  }
}

function checkFurniture(rows: FurnitureDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'furniture', issues);
  for (const row of rows) {
    if (!FURNITURE_CATEGORIES.includes(row.category)) {
      error(issues, 'furniture', `类别「${row.category}」不在 5 类之内（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.tags) || row.tags.length === 0) {
      error(issues, 'furniture', `缺少标签（${row.id}）`, row.id);
    }
    const material = row.cost?.material;
    if (typeof material !== 'string' || !MATERIAL_IDS.includes(material)) {
      error(issues, 'furniture', `材料「${material}」不在 4 类之内（${row.id}）`, row.id);
    } else if (row.cost.amount < 3 || row.cost.amount > 12) {
      warn(issues, 'furniture', `材料成本 ${row.cost.amount} 超出 3–12（${row.id}）`, row.id);
    }
    if (!isNonEmpty(row.artKey)) error(issues, 'furniture', `资源键为空（${row.id}）`, row.id);
    checkUnlock(row.unlock, 'furniture', row.id, issues);
  }
}

function checkRecipes(rows: RecipeDef[], issues: DataIssue[]): void {
  checkUnique(rows, 'recipes', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.name) || !isNonEmpty(row.note)) {
      error(issues, 'recipes', `名称或说明为空（${row.id}）`, row.id);
    }
    if (!Array.isArray(row.ingredients) || row.ingredients.length === 0) {
      error(issues, 'recipes', `缺少食材（${row.id}）`, row.id);
    }
    checkUnlock(row.unlock, 'recipes', row.id, issues);
  }
}

function checkMementos(rows: { id: string; name: string; kind: string }[], issues: DataIssue[]): void {
  checkUnique(rows, 'mementos', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.name)) error(issues, 'mementos', `名称为空（${row.id}）`, row.id);
    if (row.kind !== 'decor' && row.kind !== 'sticker') {
      error(issues, 'mementos', `类别「${row.kind}」无效（${row.id}）`, row.id);
    }
  }
}

function checkJournal(rows: JournalTemplate[], issues: DataIssue[]): void {
  checkUnique(rows, 'journalTemplates', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.text)) error(issues, 'journalTemplates', `文案为空（${row.id}）`, row.id);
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
    if (!isNonEmpty(row.name) || !isNonEmpty(row.description) || !isNonEmpty(row.metric)) {
      error(issues, 'achievements', `名称、描述或指标为空（${row.id}）`, row.id);
    }
    if (!(row.target > 0)) error(issues, 'achievements', `目标值应大于 0（${row.id}）`, row.id);
    if (!(row.coins >= 0)) error(issues, 'achievements', `绒币奖励不能为负（${row.id}）`, row.id);
  }
}

function checkDialogue(rows: DialogueLine[], issues: DataIssue[]): void {
  checkUnique(rows, 'dialogue', issues);
  for (const row of rows) {
    if (!isNonEmpty(row.text)) error(issues, 'dialogue', `台词为空（${row.id}）`, row.id);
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
    if (!(row.target > 0)) error(issues, 'dailyGoals', `目标值应大于 0（${row.id}）`, row.id);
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
    if (!row.grant || !isNonEmpty(row.grant.itemId) || !(row.grant.qty > 0)) {
      error(issues, 'consumables', `发放内容无效（${row.id}）`, row.id);
    }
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
  checkSlots(slots, issues);
  checkParts(parts, slots, issues);
  checkPatterns(patterns, issues);
  checkVisitors(visitors, issues);
  checkFurniture(furniture, issues);
  checkRecipes(recipes, issues);
  checkMementos(mementos, issues);
  checkJournal(journal, issues);
  checkAchievements(achievements, issues);
  checkDialogue(dialogue, issues);
  checkDailyGoals(dailyGoals, issues);
  checkConsumables(consumables, issues);
  checkTargets(data, issues);
  return issues;
}
