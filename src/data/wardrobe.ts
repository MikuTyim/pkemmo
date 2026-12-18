import { SLOT_IDS, type SlotId } from '../core/constants.ts';
import { SLOT_TEXT } from '../core/strings.ts';
import type { PartDef, PatternDef, SlotDef } from './types.ts';

/** 8 个部位槽位：6 件穿戴 + 花纹 + 配色 */
export const SLOT_CATALOG: SlotDef[] = SLOT_IDS.map((id) => ({
  id,
  name: SLOT_TEXT[id],
  kind: id === 'pattern' ? 'pattern' : id === 'palette' ? 'palette' : 'part',
}));

/**
 * 24 件部位装扮（头 5、身 4、手 4、脚 3、背 4、饰品 4）与 6 种花纹。
 * 结构先落位，条目等 A-08 与 P-06 内容到位后填入；启动校验会把数量缺口报成可读提示。
 */
export const PART_CATALOG: PartDef[] = [];
export const PATTERN_CATALOG: PatternDef[] = [];

export const PART_PRICE_RANGE = { min: 40, max: 120 } as const;

/** 可穿戴槽位（不含花纹与配色） */
export const PART_SLOT_IDS: SlotId[] = SLOT_IDS.filter(
  (id) => id !== 'pattern' && id !== 'palette'
);
