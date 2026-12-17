// 渲染层对外契约。core/ 不依赖本文件；本文件也不依赖任何具体渲染库。

import type { Frame, RendererKind, TimeOfDay } from '../core/types.ts';
import type { Palette } from '../core/palette.ts';

/** 图集内单帧：src 为图集像素矩形，ax/ay 为锚点相对帧左上角的偏移 */
export interface AtlasFrame {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

export interface SpriteAtlas {
  canvas: HTMLCanvasElement;
  size: number;
  frames: Map<string, AtlasFrame>;
}

export interface SkySet {
  dawn: HTMLCanvasElement;
  day: HTMLCanvasElement;
  night: HTMLCanvasElement;
  white: HTMLCanvasElement;
}

/** 每帧渲染视图参数：调色板 + 天空交叉淡入 + 相机 */
export interface RenderView {
  palette: Palette;
  skyFrom: HTMLCanvasElement;
  skyTo: HTMLCanvasElement;
  skyFromKey: TimeOfDay;
  skyToKey: TimeOfDay;
  skyMix: number;
  camera: { x: number; y: number; zoom: number };
}

export interface Renderer {
  readonly kind: RendererKind;
  /** 运行时信息：WebGL 渲染器字符串 / Canvas2D 后端说明 */
  readonly info: string;
  /** 上一帧的绘制指令数（Canvas 2D: drawImage/fillRect 次数；WebGL: gl draw call 次数） */
  readonly drawCalls: number;
  init(host: HTMLElement, atlas: SpriteAtlas, sky: SkySet): Promise<void>;
  resize(dpr: number): void;
  draw(frame: Frame, view: RenderView): void;
  dispose(): void;
}
