/**
 * §6 分层纸偶准备：客户端先用这套 schema 接占位图，
 * C-04 再把 procedural 与 sprite 两种实现收敛到同一个 CreatureLook 接口。
 */
import type { SlotId, SpeciesId } from '../core/constants.ts';

export const PUPPET_CANVAS = 512;

/** 从后到前的层序，与方案 §6.3 一致 */
export const PUPPET_LAYER_ORDER = [
  'back',
  'tail',
  'body',
  'bodyWear',
  'belly',
  'pattern',
  'arms',
  'handWear',
  'face',
  'footWear',
  'accessory',
  'headWear',
  'held',
] as const;

export type PuppetLayerId = (typeof PUPPET_LAYER_ORDER)[number];

export const PUPPET_ANCHORS = {
  center: [256, 256],
  foot: [256, 480],
  face: [256, 220],
  headWear: [256, 120],
  bodyWear: [256, 300],
  handLeft: [150, 330],
  handRight: [362, 330],
  footLeft: [210, 455],
  footRight: [302, 455],
  held: [360, 360],
} as const;

export type PuppetAnchorId = keyof typeof PUPPET_ANCHORS;

/** 层与部位槽位的对应关系；花纹与配色通过换色通道处理 */
export const PUPPET_LAYER_SLOT: Partial<Record<PuppetLayerId, SlotId>> = {
  back: 'back',
  bodyWear: 'body',
  handWear: 'hand',
  footWear: 'foot',
  accessory: 'accessory',
  headWear: 'head',
  pattern: 'pattern',
  held: 'accessory',
};

export interface PuppetLayerDef {
  id: PuppetLayerId;
  /** 例：assets/creature/bud/stage1/body@2x.webp */
  asset: string;
  anchor: PuppetAnchorId;
  size: { width: number; height: number };
  visible: boolean;
  slot?: SlotId;
  /** 表情键，仅脸部层使用 */
  expressions?: string[];
  recolor?: { primary?: boolean; secondary?: boolean };
  /** 跨阶段继承时的像素偏移 */
  offset?: { x: number; y: number };
}

export interface PuppetManifest {
  species: SpeciesId;
  stage: 0 | 1 | 2;
  canvas: { width: number; height: number };
  /** 继承的上一阶段 manifest 路径；stage 0 为 null */
  inherits: string | null;
  layers: PuppetLayerDef[];
  expressions: string[];
}

const EXPRESSIONS = ['calm', 'happy', 'curious', 'sleepy', 'shy', 'expect'];

/** 起手用的空 manifest 骨架，A-02 按 schema 填资源与锚点 */
export function createManifestSkeleton(species: SpeciesId, stage: 0 | 1 | 2): PuppetManifest {
  return {
    species,
    stage,
    canvas: { width: PUPPET_CANVAS, height: PUPPET_CANVAS },
    inherits: stage === 0 ? null : `assets/creature/${species}/stage${stage}/manifest.json`,
    layers: PUPPET_LAYER_ORDER.map((id) => ({
      id,
      asset: `assets/creature/${species}/stage${stage + 1}/${id}@2x.webp`,
      anchor:
        id === 'face'
          ? 'face'
          : id === 'headWear'
            ? 'headWear'
            : id === 'bodyWear'
              ? 'bodyWear'
              : id === 'handWear'
                ? 'handLeft'
                : id === 'footWear'
                  ? 'footLeft'
                  : id === 'held'
                    ? 'held'
                    : 'center',
      size: { width: PUPPET_CANVAS, height: PUPPET_CANVAS },
      visible: id !== 'held',
      slot: PUPPET_LAYER_SLOT[id],
      expressions: id === 'face' ? EXPRESSIONS.slice() : undefined,
      recolor: { primary: true, secondary: id === 'pattern' || id === 'bodyWear' },
    })),
    expressions: EXPRESSIONS.slice(),
  };
}

/** 返回可读错误；空数组表示 manifest 可用 */
export function validatePuppetManifest(manifest: PuppetManifest): string[] {
  const issues: string[] = [];
  if (manifest.canvas.width !== PUPPET_CANVAS || manifest.canvas.height !== PUPPET_CANVAS) {
    issues.push(`画布应为 ${PUPPET_CANVAS} × ${PUPPET_CANVAS}`);
  }
  if (manifest.stage !== 0 && !manifest.inherits) {
    issues.push('非幼体阶段缺少 inherits');
  }
  const ids = manifest.layers.map((layer) => layer.id);
  if (ids.length !== PUPPET_LAYER_ORDER.length) {
    issues.push(`层数应为 ${PUPPET_LAYER_ORDER.length}，当前 ${ids.length}`);
  }
  PUPPET_LAYER_ORDER.forEach((id, index) => {
    if (ids[index] !== id) issues.push(`第 ${index + 1} 层应为「${id}」，当前为「${ids[index] ?? '空'}」`);
  });
  for (const layer of manifest.layers) {
    if (!(layer.anchor in PUPPET_ANCHORS)) {
      issues.push(`层「${layer.id}」锚点「${layer.anchor}」未定义`);
    }
    if (!layer.asset) issues.push(`层「${layer.id}」缺少资源路径`);
    if (layer.id === 'face' && (!layer.expressions || layer.expressions.length === 0)) {
      issues.push('脸部层缺少表情键');
    }
  }
  for (const key of EXPRESSIONS) {
    if (!manifest.expressions.includes(key)) issues.push(`缺少表情「${key}」`);
  }
  return issues;
}
