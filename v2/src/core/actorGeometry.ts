// 19 层角色的几何契约：core 只描述「层名 / 支点 / 绘制盒」，不含任何绘制 API。
// render/sprites.ts 依据同一份几何生成 trim 后的图层精灵，保证两条渲染路径资产一致。

/** 角色局部坐标框（像素），脚底锚点位于 (32, 92) */
export const ACTOR_FRAME_W = 64;
export const ACTOR_FRAME_H = 96;
export const ACTOR_ANCHOR_X = 32;
export const ACTOR_ANCHOR_Y = 92;
/** 角色在场景中的默认缩放：96px 高约等于画面 1/9 */
export const ACTOR_SCALE = 1;

export type LayerRole = 'body' | 'eye' | 'rim';

export interface ActorLayerSpec {
  /** 图集中的图层名 */
  sprite: string;
  /** 中文名，仅用于调试 */
  label: string;
  /** 支点（局部坐标），旋转 / 缩放围绕该点 */
  pivotX: number;
  pivotY: number;
  /** 绘制盒（局部坐标），精灵生成时在此范围内作画 */
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  role: LayerRole;
}

/** 19 层，数组顺序即绘制顺序（由后到前） */
export const ACTOR_LAYERS: readonly ActorLayerSpec[] = [
  { sprite: 'hairBack', label: '后发', pivotX: 32, pivotY: 38, boxX: 14, boxY: 6, boxW: 36, boxH: 36, role: 'body' },
  { sprite: 'legB', label: '后腿', pivotX: 27, pivotY: 62, boxX: 20, boxY: 60, boxW: 12, boxH: 32, role: 'body' },
  { sprite: 'legF', label: '前腿', pivotX: 37, pivotY: 62, boxX: 32, boxY: 60, boxW: 12, boxH: 32, role: 'body' },
  { sprite: 'skirt', label: '下摆', pivotX: 32, pivotY: 52, boxX: 15, boxY: 49, boxW: 34, boxH: 27, role: 'body' },
  { sprite: 'torso', label: '躯干', pivotX: 32, pivotY: 55, boxX: 18, boxY: 30, boxW: 28, boxH: 26, role: 'body' },
  { sprite: 'armB', label: '后臂', pivotX: 16, pivotY: 36, boxX: 9, boxY: 34, boxW: 10, boxH: 27, role: 'body' },
  { sprite: 'armF', label: '前臂', pivotX: 48, pivotY: 36, boxX: 45, boxY: 34, boxW: 10, boxH: 27, role: 'body' },
  { sprite: 'neck', label: '颈', pivotX: 32, pivotY: 32, boxX: 28, boxY: 25, boxW: 8, boxH: 9, role: 'body' },
  { sprite: 'head', label: '头', pivotX: 32, pivotY: 26, boxX: 19, boxY: 7, boxW: 26, boxH: 24, role: 'body' },
  { sprite: 'earL', label: '左耳', pivotX: 20, pivotY: 18, boxX: 12, boxY: 11, boxW: 10, boxH: 9, role: 'body' },
  { sprite: 'earR', label: '右耳', pivotX: 44, pivotY: 18, boxX: 42, boxY: 11, boxW: 10, boxH: 9, role: 'body' },
  { sprite: 'hairFront', label: '前发', pivotX: 32, pivotY: 13, boxX: 18, boxY: 3, boxW: 28, boxH: 17, role: 'body' },
  { sprite: 'browL', label: '左眉', pivotX: 28, pivotY: 20, boxX: 23, boxY: 18, boxW: 9, boxH: 4, role: 'body' },
  { sprite: 'browR', label: '右眉', pivotX: 36, pivotY: 20, boxX: 32, boxY: 18, boxW: 9, boxH: 4, role: 'body' },
  { sprite: 'eyeL', label: '左眼', pivotX: 28.5, pivotY: 24.5, boxX: 24, boxY: 20, boxW: 9, boxH: 9, role: 'eye' },
  { sprite: 'eyeR', label: '右眼', pivotX: 35.5, pivotY: 24.5, boxX: 31, boxY: 20, boxW: 9, boxH: 9, role: 'eye' },
  { sprite: 'mouth', label: '嘴', pivotX: 32, pivotY: 30.5, boxX: 28, boxY: 28, boxW: 8, boxH: 5, role: 'body' },
  { sprite: 'rimOuter', label: '外轮廓光', pivotX: 32, pivotY: 46, boxX: 10, boxY: 1, boxW: 44, boxH: 92, role: 'rim' },
  { sprite: 'rimInner', label: '内轮廓光', pivotX: 32, pivotY: 26, boxX: 16, boxY: 5, boxW: 32, boxH: 42, role: 'rim' },
];

export const ACTOR_LAYER_COUNT = ACTOR_LAYERS.length; // 19

export function layerSpec(sprite: string): ActorLayerSpec {
  for (let i = 0; i < ACTOR_LAYERS.length; i += 1) {
    if (ACTOR_LAYERS[i].sprite === sprite) return ACTOR_LAYERS[i];
  }
  throw new Error(`未知图层: ${sprite}`);
}
