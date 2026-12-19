import type { SlotId, SpeciesId } from '../core/constants.ts';
import type { Stats, WeatherId } from '../core/save.ts';

export type CodexCategory =
  | 'creatures'
  | 'visitors'
  | 'recipes'
  | 'furniture'
  | 'mementos'
  | 'achievements';

export type UnlockKind =
  | 'default'
  | 'level'
  | 'bond'
  | 'codex'
  | 'visitorFriend'
  | 'shop'
  | 'guide'
  | 'craft'
  | 'condition';

/** 所有解锁条件都带一句人话，直接用于详情页展示 */
export interface UnlockCondition {
  kind: UnlockKind;
  /** codex 类条件对应的图鉴页签 */
  category?: CodexCategory;
  /** 等级、羁绊值、朋友人数、访客 id 或条件键 */
  value?: number | string;
  /** 图鉴类条件的达成目标 */
  target?: number;
  note: string;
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
  description: string;
  /** 条件达成后自动拥有，也可在商城原价购买 */
  freeWhenUnlocked: boolean;
  unlock: UnlockCondition;
  artKey: string;
}

export interface PatternDef {
  id: string;
  name: string;
  price: number;
  description: string;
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
  costs: Array<{ material: MaterialId; amount: number }>;
  /** 访客/引导/图鉴奖励等额外获得途径 */
  extraSource: string;
  unlock: UnlockCondition;
  artKey: string;
  /** A-12 资源 id：fu-NN-<category>，全局唯一 */
  artId: string;
  /** 占格：1=1×1，2=2×2 */
  footprint: 1 | 2;
  /** 可用朝向档位：4=四向，2=两向 */
  rot: 2 | 4;
  /** 层级：0=地面，1=桌面/挂件 */
  layer: 0 | 1;
  /** 座面高度（占 footprint 高度的 0–1 比例）；仅 4 件座具有，缺省退化为站立 */
  seatY?: number;
}

export type VisitorPeriod = 'morning' | 'day' | 'dusk' | 'night';

export interface VisitorDef {
  id: string;
  name: string;
  tags: string[];
  periods: VisitorPeriod[];
  intro: string;
  story: string;
  arrivalLines: string[];
  friendLine: string;
  giftLine: string;
  /** FU-xx 或 RC-xx，朋友阶段直接入库 */
  friendGiftId: string;
  firstMeetCoins: number;
  friendCoins: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  ingredients: Array<{ itemId: string; qty: number }>;
  description: string;
  reaction: string;
  unlock: UnlockCondition;
}

export interface MementoDef {
  id: string;
  name: string;
  kind: 'decor' | 'sticker';
  flavor: string;
}

export type JournalTime = 'morning' | 'day' | 'night' | 'any';

export interface JournalTemplate {
  id: string;
  trigger: string;
  text: string;
  tags: string[];
  time: JournalTime;
  weather: WeatherId | 'any';
}

export interface AchievementDef {
  id: string;
  name: string;
  condition: string;
  description: string;
  metric: string;
  target: number;
  coins: number;
}

export type DialogueGroup =
  | 'greeting'
  | 'personality'
  | 'mood'
  | 'time'
  | 'weather'
  | 'visitor'
  | 'interact'
  | 'activity'
  | 'wardrobe';

export interface DialogueLine {
  id: string;
  group: DialogueGroup;
  trigger: string;
  text: string;
}

export interface DailyGoalDef {
  id: string;
  text: string;
  kind: 'always' | 'conditional';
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
  description: string;
  effect: string;
  grants: Array<{ itemId: string; qty: number }>;
  /** 食物、材料包、贴纸可重复购买；边框为永久 */
  repeatable: boolean;
  freeWhenUnlocked: boolean;
  unlock: UnlockCondition;
  artKey: string;
}

/** 商城统一目录：只收绒币，不接真实付费 */
export interface ShopEntry {
  key: string;
  refId: string;
  source: 'part' | 'consumable';
  category: ShopCategory;
  name: string;
  description: string;
  price: number;
  currency: 'coin';
  freeWhenUnlocked: boolean;
  unlock: UnlockCondition;
}

export interface ShopCatalog {
  currency: 'coin';
  priceRange: Record<'part' | 'consumable', { min: number; max: number }>;
  entries: ShopEntry[];
}

import type { RosterEntry } from './roster.ts';

export interface ContentTargets {
  species: number;
  roster: number;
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
  roster: RosterEntry[];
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
  | 'roster'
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
  roster: '契兽名册',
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
