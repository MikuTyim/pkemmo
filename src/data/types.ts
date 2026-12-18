import type { SlotId, SpeciesId } from '../core/constants.ts';
import type { Stats, WeatherId } from '../core/save.ts';

export type UnlockKind = 'default' | 'level' | 'bond' | 'codex' | 'visitorFriend' | 'shop' | 'guide';

export interface UnlockCondition {
  kind: UnlockKind;
  /** 等级、羁绊值、图鉴数量或访客 id */
  value?: number | string;
  note?: string;
}

export interface SpeciesDef {
  id: SpeciesId;
  name: string;
  motif: string;
  tendency: string;
  intro: string;
  stages: readonly [string, string, string];
  baseStats: Stats;
}

export interface SlotDef {
  id: SlotId;
  name: string;
  kind: 'part' | 'pattern' | 'palette';
}

export interface PartDef {
  id: string;
  name: string;
  slot: SlotId;
  price: number;
  unlock: UnlockCondition;
  artKey: string;
}

export interface PatternDef {
  id: string;
  name: string;
  price: number;
  unlock: UnlockCondition;
  artKey: string;
}

export type FurnitureCategory = 'seat' | 'table' | 'plant' | 'lamp' | 'decor';
export type MaterialId = 'wood' | 'fiber' | 'dew' | 'ore';

export interface FurnitureDef {
  id: string;
  name: string;
  category: FurnitureCategory;
  tags: string[];
  cost: { material: MaterialId; amount: number };
  unlock: UnlockCondition;
  artKey: string;
}

export interface VisitorDef {
  id: string;
  name: string;
  tags: string[];
  intro: string;
  story: string;
  giftItemId: string;
  friendPartId: string;
  /** 到访时段，0–24 点 */
  from: number;
  to: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  ingredients: Array<{ itemId: string; qty: number }>;
  note: string;
  unlock: UnlockCondition;
}

export interface MementoDef {
  id: string;
  name: string;
  kind: 'decor' | 'sticker';
}

export type JournalTime = 'morning' | 'day' | 'night' | 'any';

export interface JournalTemplate {
  id: string;
  text: string;
  tags: string[];
  time: JournalTime;
  weather: WeatherId | 'any';
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  metric: string;
  target: number;
  coins: number;
}

export type DialogueGroup = 'greeting' | 'personality' | 'mood' | 'time' | 'weather' | 'visitor';

export interface DialogueLine {
  id: string;
  group: DialogueGroup;
  text: string;
}

export interface DailyGoalDef {
  id: string;
  text: string;
  metric: string;
  target: number;
}

export type ConsumableCategory = 'food' | 'material' | 'sticker' | 'postcard';
export type ShopCategory = 'part' | ConsumableCategory;

export interface ConsumableDef {
  id: string;
  name: string;
  category: ConsumableCategory;
  price: number;
  grant: { itemId: string; qty: number };
  unlock: UnlockCondition;
}

/** 商城统一目录：只收绒币，不接真实付费 */
export interface ShopEntry {
  key: string;
  refId: string;
  source: 'part' | 'consumable';
  category: ShopCategory;
  name: string;
  price: number;
  currency: 'coin';
  unlock: UnlockCondition;
}

export interface ShopCatalog {
  currency: 'coin';
  priceRange: Record<'part' | 'consumable', { min: number; max: number }>;
  entries: ShopEntry[];
}

export interface ContentTargets {
  species: number;
  slots: number;
  parts: number;
  patterns: number;
  visitors: number;
  furniture: number;
  recipes: number;
  mementos: number;
  journal: number;
  achievements: number;
  dialogue: number;
  dailyGoals: number;
  consumables: number;
}

export interface GameData {
  revision: string;
  species: SpeciesDef[];
  slots: SlotDef[];
  parts: PartDef[];
  patterns: PatternDef[];
  visitors: VisitorDef[];
  furniture: FurnitureDef[];
  recipes: RecipeDef[];
  mementos: MementoDef[];
  journalTemplates: JournalTemplate[];
  achievements: AchievementDef[];
  dialogue: DialogueLine[];
  dailyGoals: DailyGoalDef[];
  consumables: ConsumableDef[];
  targets: ContentTargets;
}

export type DataTableId =
  | 'species'
  | 'slots'
  | 'parts'
  | 'patterns'
  | 'visitors'
  | 'furniture'
  | 'recipes'
  | 'mementos'
  | 'journalTemplates'
  | 'achievements'
  | 'dialogue'
  | 'dailyGoals'
  | 'consumables';

export interface DataIssue {
  table: DataTableId;
  level: 'error' | 'warn';
  message: string;
  id?: string;
}

export const TABLE_LABELS: Record<DataTableId, string> = {
  species: '物种',
  slots: '部位槽位',
  parts: '部位装扮',
  patterns: '花纹',
  visitors: '访客',
  furniture: '家具',
  recipes: '食谱',
  mementos: '纪念品',
  journalTemplates: '手帐模板',
  achievements: '成就',
  dialogue: '台词',
  dailyGoals: '每日目标',
  consumables: '商城道具',
};
