// A-02 / A-04a 建筑真图运行页加载：导入期已把 10 类建筑 × 2 视图、4 匾额/竖幌、
// 5 套景致合成到一张 1024×1024 单页（public/assets/atlas/buildings@1x.png），
// 启动时直接作为图集基底，不再逐张解码 PNG，也不常驻 2048² 交付源页。
//
// 失败口径：单帧缺字段/越界直接抛错；manifest 引用的 key 是否存在由
// buildManifest 的加载器统一校验（缺失且未标 lazy 时启动即失败并列出 key）。

import type { AtlasFrame } from './types.ts';
import type { BaseAtlas } from './atlas.ts';
import { BUILD_ART_ATLAS } from '../core/buildArt.generated.ts';

const ATLAS_DIR = 'assets/atlas/';

interface BuildAtlasJson {
  image: string;
  size: number;
  usedHeight: number;
  usedPx: number;
  pagePx: number;
  frameCount: number;
  frames: Record<string, [number, number, number, number, number, number]>;
}

function resolveUrl(file: string): string {
  return new URL(`${ATLAS_DIR}${file}`, document.baseURI).href;
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/**
 * 读取导入期生成的 1024 单页图集与帧表。
 * 帧表格式：`[x, y, w, h, ax, ay]`，锚点相对帧左上角。
 */
export async function loadBuildArtAtlas(): Promise<BaseAtlas> {
  const jsonUrl = resolveUrl(BUILD_ART_ATLAS.image.replace(/\.png$/, '.json'));
  const res = await fetch(jsonUrl);
  if (!res.ok) throw new Error(`真图图集元数据加载失败：${jsonUrl}（${res.status}）`);
  const json = (await res.json()) as BuildAtlasJson;

  if (json.size !== BUILD_ART_ATLAS.size) {
    throw new Error(`真图图集尺寸不一致：元数据 ${json.size}，生成数据 ${BUILD_ART_ATLAS.size}`);
  }
  if (json.frameCount !== Object.keys(json.frames).length) {
    throw new Error(
      `真图图集帧数不一致：frameCount ${json.frameCount}，实际 ${Object.keys(json.frames).length}`,
    );
  }
  if (!(json.usedHeight > 0 && json.usedHeight <= json.size)) {
    throw new Error(`真图图集 usedHeight 越界：${json.usedHeight}`);
  }

  const imageUrl = resolveUrl(json.image);
  const img = await loadImage(imageUrl);
  if (img.naturalWidth !== json.size || img.naturalHeight !== json.size) {
    throw new Error(
      `真图图集页面尺寸不符：期望 ${json.size}×${json.size}，实际 ${img.naturalWidth}×${img.naturalHeight}`,
    );
  }

  const canvas = document.createElement('canvas');
  canvas.width = json.size;
  canvas.height = json.size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('真图图集画布创建失败');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  const frames = new Map<string, AtlasFrame>();
  for (const [name, rect] of Object.entries(json.frames)) {
    if (!Array.isArray(rect) || rect.length !== 6) {
      throw new Error(`真图图集帧 ${name} 格式错误`);
    }
    const [x, y, w, h, ax, ay] = rect;
    if (w <= 0 || h <= 0) throw new Error(`真图图集帧 ${name} 尺寸非法`);
    if (x < 0 || y < 0 || x + w > json.size || y + h > json.size) {
      throw new Error(`真图图集帧 ${name} 越出 ${json.size}² 页面`);
    }
    if (!Number.isFinite(ax) || !Number.isFinite(ay)) {
      throw new Error(`真图图集帧 ${name} 锚点非法`);
    }
    frames.set(name, { name, x, y, w, h, ax, ay });
  }

  return { canvas, size: json.size, frames, usedHeight: json.usedHeight };
}
