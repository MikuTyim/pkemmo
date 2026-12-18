// A-05 R-WEAR 换装契约（纯数据，可在 Node 下单测）。
//
// 口径来源：v2/docs/A-05-COSTUME.md §3–§6、v2/docs/THRESHOLDS-A05.md。
// - 帧固定 64×96 @1x，脚底锚点 (32, 92)，与 A-03 的 19 层 Rig 同一坐标框；
// - R-WEAR 是独立换装层，叠加在 19 层之上，不改 19 层数量与轨道；
// - 变体只能通过 variant → paletteIndex 映射取帧，禁止按列号硬编码；
// - 领扣四档 S0 VOID / S1 素体 / S2 领口带 / S3 领扣，统一在 38px 窗口按 alpha≥128 测量。

import { ACTOR_ANCHOR_X, ACTOR_ANCHOR_Y, ACTOR_FRAME_H, ACTOR_FRAME_W } from './actorGeometry.ts';

/** 帧名 = `<slot>_<variant>`；顺序即 R-WEAR 内部绘制顺序（由后到前） */
export const COSTUME_SLOT_ORDER = [
  'wear_outer_coat',
  'wear_belt',
  'wear_collar_band',
  'wear_collar_clasp',
  'wear_sleeve_cuff',
] as const;

export type CostumeSlot = (typeof COSTUME_SLOT_ORDER)[number];

export type CostumeVariantId =
  | 'v1'
  | 'v2'
  | 'v3'
  | 'v4'
  | 'v5'
  | 'v6'
  | 'v7'
  | 'v8';

export const COSTUME_VARIANT_IDS: readonly CostumeVariantId[] = [
  'v1',
  'v2',
  'v3',
  'v4',
  'v5',
  'v6',
  'v7',
  'v8',
];

/** 48px 设计框（1x）只用于调试与文档核对；运行时以图集帧矩形为准 */
export const COSTUME_SLOT_BOX: Record<CostumeSlot, { x: number; y: number; w: number; h: number }> = {
  wear_outer_coat: { x: 10, y: 27, w: 45, h: 13 },
  wear_belt: { x: 18, y: 48, w: 29, h: 5 },
  wear_collar_band: { x: 23, y: 29, w: 19, h: 5 },
  wear_collar_clasp: { x: 26, y: 28, w: 12, h: 12 },
  wear_sleeve_cuff: { x: 8, y: 54, w: 49, h: 8 },
};

/** R-WEAR 插在素体第 7 层（neck）之后、head 之前：衣领在颈前，头/发压在最上 */
export const COSTUME_INSERT_AFTER = 'neck';

export type CollarState = 'void' | 'body' | 'collarBand' | 'collarClasp';

export const COLLAR_STATES: readonly CollarState[] = [
  'void',
  'body',
  'collarBand',
  'collarClasp',
];

/** 领扣项总口径（THRESHOLDS-A05 §2） */
export const COLLAR_THRESHOLDS = {
  reference: 'VOID',
  support: ['body', 'collarBand'] as const,
  supportExcludes: ['outerCoat', 'belt', 'torsoRobe'] as const,
  /** 38 × 38 px @1x；左上角 (13,13)，窗口中心 (32,32) */
  roi: { x: 13, y: 13, w: 38, h: 38 },
  alphaCut: 128,
  states: [
    { id: 'S0', key: 'void', name: 'VOID', min: 0, max: 0 },
    { id: 'S1', key: 'body', name: '素体', min: 900, max: 1300 },
    { id: 'S2', key: 'collarBand', name: '领口带', min: 60, max: 220 },
    { id: 'S3', key: 'collarClasp', name: '领扣', min: 12, max: 96 },
  ] as const,
} as const;

/**
 * S1 素体只统计基础身体层（头/颈/躯干/四肢/下摆），
 * 不含后发、耳、五官与轮廓光，避免把头发与灯光计进“素体”覆盖。
 */
export const BODY_SUPPORT_LAYERS = [
  'head',
  'neck',
  'torso',
  'armB',
  'armF',
  'legB',
  'legF',
  'skirt',
] as const;

export interface CostumeVariantMeta {
  id: CostumeVariantId;
  /** 图集列序；运行时只通过该映射取帧 */
  paletteIndex: number;
  name: string;
  coat: string;
}

export interface CostumeMeta {
  /** 帧逻辑尺寸（1x） */
  frame: { w: number; h: number };
  /** 脚底锚点（1x） */
  anchor: { x: number; y: number };
  /** 交付倍率（2x） */
  scale: number;
  /** 绘制顺序（来自图集 JSON layerOrder） */
  layerOrder: readonly CostumeSlot[];
  variants: readonly CostumeVariantMeta[];
}

/** 默认锚点必须与 A-03 契约一致，防止图集换稿时锚点漂移 */
export function isContractAnchor(anchor: { x: number; y: number }): boolean {
  return anchor.x === ACTOR_ANCHOR_X && anchor.y === ACTOR_ANCHOR_Y;
}

export function isContractFrame(w: number, h: number): boolean {
  return w === ACTOR_FRAME_W && h === ACTOR_FRAME_H;
}

export function costumeFrameKey(slot: string, variant: string): string {
  return `${slot}_${variant}`;
}

/** variant → paletteIndex；未命中返回 null，由调用方显式报错，不做静默回退 */
export function paletteIndexFor(
  variants: readonly CostumeVariantMeta[],
  variant: string,
): number | null {
  const hit = variants.find((v) => v.id === variant);
  return hit ? hit.paletteIndex : null;
}

/** 某档领扣状态下实际绘制的 R-WEAR 部件（外层/腰带/袖口始终保留，只切领口带与领扣） */
export function wearSlotsForCollar(
  layerOrder: readonly string[],
  state: CollarState,
): string[] {
  return layerOrder.filter((slot) => {
    if (slot === 'wear_collar_band') return state === 'collarBand' || state === 'collarClasp';
    if (slot === 'wear_collar_clasp') return state === 'collarClasp';
    return true;
  });
}

export type ActorPart =
  | { kind: 'body'; index: number }
  | { kind: 'wear'; slot: CostumeSlot };

/**
 * 角色绘制序列：19 层素体为底，R-WEAR 按图集 layerOrder 插在 neck 之后。
 * 只返回顺序，不改 ACTOR_LAYERS / Rig 轨道。
 */
export function actorDrawSequence(
  layerOrder: readonly string[],
  bodyLayers: readonly { sprite: string }[],
  state: CollarState,
): ActorPart[] {
  const insertAt = bodyLayers.findIndex((l) => l.sprite === COSTUME_INSERT_AFTER);
  if (insertAt < 0) throw new Error(`素体缺少插入锚层: ${COSTUME_INSERT_AFTER}`);
  const out: ActorPart[] = [];
  for (let i = 0; i <= insertAt; i += 1) out.push({ kind: 'body', index: i });
  for (const slot of wearSlotsForCollar(layerOrder, state)) {
    out.push({ kind: 'wear', slot: slot as CostumeSlot });
  }
  for (let i = insertAt + 1; i < bodyLayers.length; i += 1) out.push({ kind: 'body', index: i });
  return out;
}

export interface CollarStateMeasurement {
  id: string;
  key: CollarState;
  name: string;
  opaquePx: number;
  min: number;
  max: number;
  pass: boolean;
}

export interface CollarMeasurement {
  reference: 'VOID';
  support: readonly string[];
  roi: { x: number; y: number; w: number; h: number };
  alphaCut: number;
  states: CollarStateMeasurement[];
  verdict: 'PASS' | 'FAIL';
}

/** 纯数据判定：把四档实测像素数按 THRESHOLDS-A05 的区间判 PASS/FAIL */
export function judgeCollarStates(
  opaque: Record<CollarState, number>,
  thresholds = COLLAR_THRESHOLDS,
): CollarMeasurement {
  const states = thresholds.states.map((s) => {
    const px = opaque[s.key];
    return {
      id: s.id,
      key: s.key,
      name: s.name,
      opaquePx: px,
      min: s.min,
      max: s.max,
      pass: px >= s.min && px <= s.max,
    };
  });
  return {
    reference: 'VOID',
    support: thresholds.support,
    roi: thresholds.roi,
    alphaCut: thresholds.alphaCut,
    states,
    verdict: states.every((s) => s.pass) ? 'PASS' : 'FAIL',
  };
}
