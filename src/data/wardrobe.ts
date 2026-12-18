import { SLOT_IDS, type SlotId } from '../core/constants.ts';
import { SLOT_TEXT } from '../core/strings.ts';
import type { PartDef, PatternDef, SlotDef } from './types.ts';

/** 8 个部位槽位：6 件穿戴 + 花纹 + 配色 */
export const SLOT_CATALOG: SlotDef[] = SLOT_IDS.map((id) => ({
  id,
  name: SLOT_TEXT[id],
  kind: id === 'pattern' ? 'pattern' : id === 'palette' ? 'palette' : 'part',
}));

/** 24 件部位装扮（P-06 §4）与 6 种花纹（P-05 §6） */
export const PART_CATALOG: PartDef[] = [
  {
    "id": "DR-01",
    "name": "芽冠发卡",
    "slot": "head",
    "price": 60,
    "description": "两片小芽，戴上去像刚冒头。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，60 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-02",
    "name": "绒耳罩",
    "slot": "head",
    "price": 80,
    "description": "把耳朵整个包住，只露一点。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，80 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-03",
    "name": "星屑额饰",
    "slot": "head",
    "price": 100,
    "description": "碎星落在额前，走路时轻轻晃。",
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "codex",
      "category": "creatures",
      "target": 3,
      "note": "图鉴·契兽集齐 3/3 后免费拥有"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-04",
    "name": "小笠帽",
    "slot": "head",
    "price": 110,
    "description": "遮一点太阳，也遮一点害羞。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，110 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-05",
    "name": "月牙发梳",
    "slot": "head",
    "price": 120,
    "description": "把额前的毛梳到一边。",
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "visitorFriend",
      "value": 2,
      "note": "有 2 位访客成为朋友后免费拥有"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-06",
    "name": "苔纹斗篷",
    "slot": "body",
    "price": 90,
    "description": "下摆有一圈细细的苔边。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，90 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-07",
    "name": "针织小背心",
    "slot": "body",
    "price": 100,
    "description": "针脚有点歪，是暖的。",
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "level",
      "value": 5,
      "note": "等级达到 5 后免费拥有"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-08",
    "name": "云朵围兜",
    "slot": "body",
    "price": 110,
    "description": "吃饭时最实用的一件。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，110 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-09",
    "name": "藤蔓腰带",
    "slot": "body",
    "price": 80,
    "description": "松紧刚好，跑起来不会掉。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，80 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-10",
    "name": "铃铛手环",
    "slot": "hand",
    "price": 50,
    "description": "走一步，响一下。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，50 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-11",
    "name": "花枝腕带",
    "slot": "hand",
    "price": 60,
    "description": "细花枝绕了两圈。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，60 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-12",
    "name": "暖毛手套",
    "slot": "hand",
    "price": 70,
    "description": "前爪整个缩进去。",
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "bond",
      "value": 40,
      "note": "羁绊达到 40 后免费拥有"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-13",
    "name": "细藤手链",
    "slot": "hand",
    "price": 40,
    "description": "很细，几乎看不见。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，40 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-14",
    "name": "苔绿软靴",
    "slot": "foot",
    "price": 60,
    "description": "踩在石头上也没有声音。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，60 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-15",
    "name": "露珠脚环",
    "slot": "foot",
    "price": 50,
    "description": "走路时会掉一点水光。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，50 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-16",
    "name": "木屐",
    "slot": "foot",
    "price": 70,
    "description": "叩叩地响，它很喜欢。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，70 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-17",
    "name": "蝶翼披纱",
    "slot": "back",
    "price": 100,
    "description": "薄得透光，像两片翅膀。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，100 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-18",
    "name": "小竹篓",
    "slot": "back",
    "price": 70,
    "description": "出门时能装一点东西。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，70 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-19",
    "name": "纸伞",
    "slot": "back",
    "price": 90,
    "description": "下雨天也不怕（P1 天气）。",
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "visitorFriend",
      "value": 4,
      "note": "有 4 位访客成为朋友后免费拥有"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-20",
    "name": "星纹背带",
    "slot": "back",
    "price": 80,
    "description": "背上有几颗小星星。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，80 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-21",
    "name": "颈间铃铛",
    "slot": "accessory",
    "price": 60,
    "description": "低头时会响一声。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，60 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-22",
    "name": "单片眼镜",
    "slot": "accessory",
    "price": 90,
    "description": "戴上之后像在思考。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，90 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-23",
    "name": "蜜栗挂饰",
    "slot": "accessory",
    "price": 50,
    "description": "一颗真的栗子，别在腰间。",
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，50 绒币"
    },
    "artKey": "A-08"
  },
  {
    "id": "DR-24",
    "name": "共鸣坠子",
    "slot": "accessory",
    "price": 120,
    "description": "靠近时会有很轻的回响。",
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "codex",
      "category": "visitors",
      "target": 8,
      "note": "图鉴·访客集齐 8/8 后免费拥有"
    },
    "artKey": "A-08"
  }
];

export const PATTERN_CATALOG: PatternDef[] = [
  {
    "id": "PT-01",
    "name": "苔点",
    "price": 0,
    "description": "细小的苔绿斑点，低对比",
    "unlock": {
      "kind": "level",
      "value": 6,
      "note": "等级达到 6 后解锁"
    },
    "artKey": "A-08"
  },
  {
    "id": "PT-02",
    "name": "涟漪",
    "price": 0,
    "description": "浅色同心弧，随呼吸轻动",
    "unlock": {
      "kind": "bond",
      "value": 20,
      "note": "羁绊达到 20 后解锁"
    },
    "artKey": "A-08"
  },
  {
    "id": "PT-03",
    "name": "晶格",
    "price": 0,
    "description": "棱形碎线，发光较弱",
    "unlock": {
      "kind": "bond",
      "value": 60,
      "note": "羁绊达到 60 后解锁"
    },
    "artKey": "A-08"
  },
  {
    "id": "PT-04",
    "name": "蝶翅",
    "price": 0,
    "description": "对称翼纹，边缘渐变",
    "unlock": {
      "kind": "codex",
      "category": "recipes",
      "target": 6,
      "note": "图鉴·食谱达到 6/12 后解锁"
    },
    "artKey": "A-08"
  },
  {
    "id": "PT-05",
    "name": "云纹",
    "price": 0,
    "description": "国风卷云，弱描边",
    "unlock": {
      "kind": "visitorFriend",
      "value": 1,
      "note": "有 1 位访客成为朋友后解锁"
    },
    "artKey": "A-08"
  },
  {
    "id": "PT-06",
    "name": "星屑",
    "price": 0,
    "description": "稀疏亮点，夜间更明显",
    "unlock": {
      "kind": "codex",
      "category": "achievements",
      "target": 8,
      "note": "成就达到 8/12 后解锁"
    },
    "artKey": "A-08"
  }
];

export const PART_PRICE_RANGE = { min: 40, max: 120 } as const;

/** 花纹与辅色染色：可在商城单独购入，也可按 P-05 条件免费解锁 */
export const PATTERN_PRICE = 80;
export const DYE_PRICE = 60;
export const DYE_IDS = ['CL-01', 'CL-02', 'CL-03', 'CL-04', 'CL-05', 'CL-06'] as const;
export const DYE_NAMES = ['雾青', '蜜金', '暮紫', '雪白', '苔灰', '暮金'];

/** 可穿戴槽位（不含花纹与配色） */
export const PART_SLOT_IDS: SlotId[] = SLOT_IDS.filter(
  (id) => id !== 'pattern' && id !== 'palette'
);
