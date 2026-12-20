import {
  ACHIEVEMENT_CATALOG,
  CONSUMABLE_CATALOG,
  DAILY_GOAL_CATALOG,
  DIALOGUE_CATALOG,
  FURNITURE_CATALOG,
  JOURNAL_CATALOG,
  MEMENTO_CATALOG,
  RECIPE_CATALOG,
  VISITOR_CATALOG,
} from './content.ts';
import { SPECIES_CATALOG } from './species.ts';
import { ROSTER } from './roster.ts';
import { PART_CATALOG, PATTERN_CATALOG, SLOT_CATALOG } from './wardrobe.ts';
import type { ContentTargets, DataIssue, GameData, PartDef, PatternDef, ShopCatalog, ShopEntry, SlotDef } from './types.ts';
import { DataValidationError, formatIssues, validateGameData } from './validate.ts';
import { buildShopCatalog, SHOP_PRICE_RANGE } from './shop.ts';

export const CONTENT_TARGETS: ContentTargets = {
  species: 3,
  roster: 30,
  slots: 8,
  parts: 24,
  patterns: 6,
  visitors: 8,
  furniture: 24,
  recipes: 12,
  mementos: 12,
  journal: 60,
  achievements: 12,
  dialogue: 100,
  dailyGoals: 8,
  consumables: 12,
};

export const GAME_DATA: GameData = {
  revision: 'v3.2-content',
  species: SPECIES_CATALOG,
  roster: ROSTER,
  slots: SLOT_CATALOG,
  parts: PART_CATALOG,
  patterns: PATTERN_CATALOG,
  visitors: VISITOR_CATALOG,
  furniture: FURNITURE_CATALOG,
  recipes: RECIPE_CATALOG,
  mementos: MEMENTO_CATALOG,
  journalTemplates: JOURNAL_CATALOG,
  achievements: ACHIEVEMENT_CATALOG,
  dialogue: DIALOGUE_CATALOG,
  dailyGoals: DAILY_GOAL_CATALOG,
  consumables: CONSUMABLE_CATALOG,
  targets: CONTENT_TARGETS,
};

/** 24 件家具配方：成本直接引用 FURNITURE_CATALOG.costs，不复制第二份材料表 */
export const FURNITURE_RECIPES = FURNITURE_CATALOG.map(({ id, name, costs }) => ({
  id,
  name,
  costs,
}));

export interface LoadedGameData {
  data: GameData;
  issues: DataIssue[];
}

/** 启动校验：结构错误会抛出可读的 DataValidationError，数量缺口只作为提示返回 */
export function loadGameData(source: GameData = GAME_DATA): LoadedGameData {
  const issues = validateGameData(source);
  const errors = issues.filter((issue) => issue.level === 'error');
  if (errors.length > 0) throw new DataValidationError(errors);
  return { data: source, issues };
}

export function findPart(data: GameData, id: string | null): PartDef | null {
  if (!id) return null;
  return data.parts.find((part) => part.id === id) ?? null;
}

export function findPattern(data: GameData, id: string | null): PatternDef | null {
  if (!id) return null;
  return data.patterns.find((pattern) => pattern.id === id) ?? null;
}

export function findSlot(data: GameData, id: SlotDef['id']): SlotDef | null {
  return data.slots.find((slot) => slot.id === id) ?? null;
}

export type CodexCategory =
  | 'creatures'
  | 'visitors'
  | 'recipes'
  | 'furniture'
  | 'mementos'
  | 'achievements';

export const CODEX_CATEGORY_IDS: CodexCategory[] = [
  'creatures',
  'visitors',
  'recipes',
  'furniture',
  'mementos',
  'achievements',
];

export function codexTarget(data: GameData, category: CodexCategory): number {
  switch (category) {
    case 'creatures':
      return codexTargets.creatures;
    case 'visitors':
      return codexTargets.visitors;
    case 'mementos':
      return codexTargets.mementos;
    case 'recipes':
      return data.targets.recipes;
    case 'furniture':
      return data.targets.furniture;
    case 'achievements':
      return data.achievements.length;
  }
}

/**
 * 图鉴总分母的单一来源（G1 闸门）。
 * 只计本版可集齐的三类：契兽 30 + 访客 8 + 纪念 12；
 * 食谱/家具即便开放，也只是分类页签，不进入分母。
 */
export const codexTargets = {
  creatures: 30,
  visitors: 8,
  mementos: 12,
} as const;

export type CodexCountedCategory = keyof typeof codexTargets;

/** 计入分母的分类固定为这三类，传入其它键一律忽略 */
export const CODEX_COUNTED_CATEGORIES: CodexCountedCategory[] = [
  'creatures',
  'visitors',
  'mementos',
];

/** 分母 = 三类之和；默认取 codexTargets，测试可注入改值验证「改数即红」 */
export function sumCodexTargets(
  targets: Partial<Record<CodexCountedCategory, number>> = codexTargets
): number {
  return CODEX_COUNTED_CATEGORIES.reduce((sum, key) => sum + (targets[key] ?? 0), 0);
}

/** 本版可获得类别：契兽 30 + 访客 8 + 纪念 12 + 家具 24 + 食谱 12（V3.3-A 开放） */
export const CODEX_OPEN_CATEGORIES: CodexCategory[] = [
  'creatures',
  'visitors',
  'mementos',
  'furniture',
  'recipes',
];

/** 本版未开放：保留页签但标“后续开放”，不计入总分母 */
export const CODEX_CLOSED_CATEGORIES: CodexCategory[] = [];

export function isCodexOpen(category: CodexCategory): boolean {
  return CODEX_OPEN_CATEGORIES.includes(category);
}

/** 总进度分母恒为三类之和，家具开放也不变 */
export function codexTotalTarget(): number {
  return sumCodexTargets();
}

export function codexTotalOwned(codex: {
  creatures: string[];
  visitors: string[];
  mementos: string[];
}): number {
  return codex.creatures.length + codex.visitors.length + codex.mementos.length;
}

export { DataValidationError, formatIssues, validateGameData };
export { buildShopCatalog, SHOP_PRICE_RANGE };
export { ROSTER, STARTER_ROSTER, rosterById, rosterIdForSpecies } from './roster.ts';
export type { RosterEntry, RosterFamily } from './roster.ts';
export type {
  DataIssue,
  GameData,
  PartDef,
  PatternDef,
  ShopCatalog,
  ShopEntry,
  SlotDef,
};
