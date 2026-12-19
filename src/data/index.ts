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
  furniture: 20,
  recipes: 12,
  mementos: 12,
  journal: 30,
  achievements: 12,
  dialogue: 100,
  dailyGoals: 8,
  consumables: 12,
};

export const GAME_DATA: GameData = {
  revision: 'v3.1-content',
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
      return data.roster.length;
    case 'visitors':
      return data.targets.visitors;
    case 'recipes':
      return data.targets.recipes;
    case 'furniture':
      return data.targets.furniture;
    case 'mementos':
      return data.targets.mementos;
    case 'achievements':
      return data.achievements.length;
  }
}

/** 本版可获得类别：契兽 30 + 访客 8 + 纪念 12 = 50 */
export const CODEX_OPEN_CATEGORIES: CodexCategory[] = ['creatures', 'visitors', 'mementos'];

/** 本版未开放：保留页签但标“后续开放”，不计入总分母 */
export const CODEX_CLOSED_CATEGORIES: CodexCategory[] = ['recipes', 'furniture'];

export function isCodexOpen(category: CodexCategory): boolean {
  return CODEX_OPEN_CATEGORIES.includes(category);
}

export function codexTotalTarget(data: GameData): number {
  return CODEX_OPEN_CATEGORIES.reduce((sum, category) => sum + codexTarget(data, category), 0);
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
