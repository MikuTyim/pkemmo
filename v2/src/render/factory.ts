// 渲染器工厂：运行时按 kind 创建，切换 = 销毁旧实例 + 新建（共享 core 状态与图集）。

import type { RendererKind } from '../core/types.ts';
import type { Renderer, SkySet, SpriteAtlas } from './types.ts';
import { Canvas2DRenderer } from './canvas2d/Canvas2DRenderer.ts';
import { PixiRenderer } from './pixi/PixiRenderer.ts';

export async function createRenderer(
  kind: RendererKind,
  host: HTMLElement,
  atlas: SpriteAtlas,
  sky: SkySet,
  dpr: number,
): Promise<Renderer> {
  const renderer: Renderer = kind === 'pixi' ? new PixiRenderer() : new Canvas2DRenderer();
  await renderer.init(host, atlas, sky);
  renderer.resize(dpr);
  return renderer;
}
