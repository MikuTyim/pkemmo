import { REWARD_ORDER, REWARDS } from '../core/strings.ts';
import type {
  AchievementDef,
  ConsumableDef,
  DailyGoalDef,
  DialogueLine,
  FurnitureDef,
  JournalTemplate,
  MementoDef,
  RecipeDef,
  VisitorDef,
} from './types.ts';

/** 以下内容表由 P-03 文案与 P-06 商城数值填充；结构、类型与目标数量先落位。 */

export const VISITOR_CATALOG: VisitorDef[] = [];
export const FURNITURE_CATALOG: FurnitureDef[] = [];
export const RECIPE_CATALOG: RecipeDef[] = [];
export const JOURNAL_CATALOG: JournalTemplate[] = [];
export const ACHIEVEMENT_CATALOG: AchievementDef[] = [];
export const DIALOGUE_CATALOG: DialogueLine[] = [];
export const DAILY_GOAL_CATALOG: DailyGoalDef[] = [];
export const CONSUMABLE_CATALOG: ConsumableDef[] = [];

/** V1 已有的 6 件纪念品先接入；V3 目标为 12 件 */
export const MEMENTO_CATALOG: MementoDef[] = REWARD_ORDER.map((id) => ({
  id,
  name: REWARDS[id].name,
  kind: REWARDS[id].kind === '贴纸' ? 'sticker' : 'decor',
}));
