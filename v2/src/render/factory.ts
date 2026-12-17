// 渲染器工厂 + WebGL 能力门禁。
// 只提供 PixiJS 8 / WebGL 一条路径；不支持时由上层展示「当前设备不支持」页，不做自动降级。

import type { Renderer, SkySet, SpriteAtlas } from './types.ts';
import { PixiRenderer } from './pixi/PixiRenderer.ts';

export interface WebGLSupport {
  ok: boolean;
  /** 不支持时的可展示原因 */
  reason: string;
}

/** 启动能力检测：能否创建 WebGL2 上下文（老设备 / 被禁用 / 显存分配失败都会失败） */
export function detectWebGL(): WebGLSupport {
  if (typeof document === 'undefined') {
    return { ok: false, reason: '当前环境没有 DOM，无法创建 WebGL 上下文' };
  }
  let canvas: HTMLCanvasElement | null = null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return {
        ok: false,
        reason: 'WebGL2 上下文创建失败（设备不支持、浏览器未启用 WebGL 或显存分配失败）',
      };
    }
    // 立刻释放探测用的上下文，避免占用设备的上下文配额
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ok: true, reason: '' };
  } catch (err) {
    return {
      ok: false,
      reason: `WebGL2 初始化异常：${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    canvas = null;
  }
}

/** 创建唯一的运行时渲染器；初始化失败会抛出，由上层转成「不支持」提示 */
export async function createRenderer(
  host: HTMLElement,
  atlas: SpriteAtlas,
  sky: SkySet,
  dpr: number,
): Promise<Renderer> {
  const renderer = new PixiRenderer();
  await renderer.init(host, atlas, sky);
  renderer.resize(dpr);
  return renderer;
}
