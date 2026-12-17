// 共享类型与常量。core/ 内只允许出现纯数据与数学，不得 import 任何渲染库或 DOM API。

/** 逻辑分辨率：390 × 844 竖屏 */
export const LOGICAL_W = 390;
export const LOGICAL_H = 844;

/** 渲染器种类，运行时可在两者间切换 */
export type RendererKind = 'canvas2d' | 'pixi';

export const RENDERER_KINDS: readonly RendererKind[] = ['canvas2d', 'pixi'];

export const RENDERER_LABEL: Record<RendererKind, string> = {
  canvas2d: 'Canvas 2D',
  pixi: 'PixiJS 8 (WebGL)',
};

/** 昼夜三态 */
export type TimeOfDay = 'dawn' | 'day' | 'night';

export const TIME_OF_DAY_ORDER: readonly TimeOfDay[] = ['dawn', 'day', 'night'];

export const TIME_OF_DAY_LABEL: Record<TimeOfDay, string> = {
  dawn: '晨',
  day: '昼',
  night: '夜',
};

export type BlendMode = 'normal' | 'add';

/** 绘制条目所属类别，仅用于统计与调试 */
export type DrawKind = 'tile' | 'prop' | 'actor';

/**
 * 单条绘制指令。字段可变以便对象池复用（每帧只改字段、不新建对象）。
 * 坐标系统一为「世界坐标（等距像素）」；相机变换由渲染层负责。
 */
export interface DrawItem {
  sprite: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  alpha: number;
  /** 0xRRGGBB；仅当 hasTint 为 true 时生效 */
  tint: number;
  hasTint: boolean;
  blend: BlendMode;
  /** 画家算法排序键，越小越先画（越靠后/靠上） */
  depth: number;
  kind: DrawKind;
}

export interface FrameStats {
  tilesTotal: number;
  tilesVisible: number;
  propsTotal: number;
  propsVisible: number;
  actorsTotal: number;
  items: number;
  /** 因遮挡被淡化的建筑数量 */
  fadedProps: number;
}

/** 一帧的绘制列表（复用缓冲区，count 为有效长度） */
export interface Frame {
  items: DrawItem[];
  count: number;
  stats: FrameStats;
}

export interface Viewport {
  width: number;
  height: number;
  dpr: number;
}

/** 相机状态：世界坐标中心 + 缩放 */
export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}
