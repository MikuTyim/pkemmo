// A-04b 三十件装饰加载：读取 2x 交付页 + JSON，按 §3.2 / §8.2 的 trim 规则
// 降到 1x 后并入 atlas-main 的 DECOR 分区。
//
// 支点口径：按 trim 重排时使用 pivotTrimmed，不得把 2x pivot 再减一次 trim。

import { DECOR_A04B_ART } from '../core/decorA04b.generated.ts';
import type { SpriteDef } from './atlas.ts';

const DECOR_DIR = 'assets/scenery/';

interface DecorFrameJson {
  x: number;
  y: number;
  w: number;
  h: number;
  pivot: { x: number; y: number };
  pivotTrimmed: { x: number; y: number };
  trim: { x: number; y: number; w: number; h: number };
  footprint: { w: number; h: number };
  set: string;
  label: string;
  layer: string;
  scale: number;
}

interface DecorJson {
  meta: {
    image: string;
    size: { w: number; h: number };
    frame: { w: number; h: number };
    cell: { w: number; h: number };
    scale: number;
    anchor: { x: number; y: number };
  };
  frames: Record<string, DecorFrameJson>;
}

export interface DecorA04bLoadResult {
  sprites: SpriteDef[];
  frameKeys: readonly string[];
  json: DecorJson;
}

function resolveUrl(file: string): string {
  return new URL(`${DECOR_DIR}${file}`, document.baseURI).href;
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/**
 * 30 帧全部按 alpha>0 裁切框重排到 1x；帧 key 保持 `deco-<set>-<nn>`。
 * 缺帧、裁切越界、支点不一致都会抛错，避免 30 件里静默少画。
 */
export async function loadDecorA04bSprites(): Promise<DecorA04bLoadResult> {
  const jsonUrl = resolveUrl('deco-a04b-atlas@2x.json');
  const res = await fetch(jsonUrl);
  if (!res.ok) throw new Error(`A-04b 图集元数据加载失败：${jsonUrl}（${res.status}）`);
  const json = (await res.json()) as DecorJson;

  const scale = json.meta.scale;
  if (scale !== 2) throw new Error(`A-04b 交付倍率应为 2，实际 ${scale}`);
  if (json.meta.frame.w !== 80 || json.meta.frame.h !== 96) {
    throw new Error(`A-04b 逻辑帧应为 80×96，实际 ${json.meta.frame.w}×${json.meta.frame.h}`);
  }

  const img = await loadImage(resolveUrl(json.meta.image));
  if (img.naturalWidth !== json.meta.size.w || img.naturalHeight !== json.meta.size.h) {
    throw new Error(
      `A-04b 图集尺寸不符：期望 ${json.meta.size.w}×${json.meta.size.h}，实际 ${img.naturalWidth}×${img.naturalHeight}`,
    );
  }

  const keys = Object.keys(json.frames);
  if (keys.length !== 30) throw new Error(`A-04b 应为 30 帧，实际 ${keys.length}`);

  const sprites: SpriteDef[] = [];
  for (const key of keys) {
    const f = json.frames[key];
    const id = key.replace(/^deco-/, '');
    const meta = DECOR_A04B_ART[id];
    if (!meta) throw new Error(`A-04b 帧 ${key} 未登记到 core 元数据`);
    if (f.scale !== scale) throw new Error(`A-04b 帧 ${key} scale 应为 ${scale}`);
    if (f.layer !== 'ground') throw new Error(`A-04b 帧 ${key} layer 应为 ground`);

    const t = f.trim;
    if (t.w <= 0 || t.h <= 0) throw new Error(`A-04b 帧 ${key} trim 为空`);
    if (
      t.x < 0 ||
      t.y < 0 ||
      t.x + t.w > json.meta.frame.w ||
      t.y + t.h > json.meta.frame.h
    ) {
      throw new Error(`A-04b 帧 ${key} trim 越出 80×96 设计格`);
    }

    // 2x 页面内裁切矩形 = 帧左上 + trim × scale
    const sx = f.x + t.x * scale;
    const sy = f.y + t.y * scale;
    const sw = t.w * scale;
    const sh = t.h * scale;
    if (sx + sw > json.meta.size.w || sy + sh > json.meta.size.h) {
      throw new Error(`A-04b 帧 ${key} 裁切越出交付页`);
    }

    // 支点必须在 2x 下满足 pivotTrimmed = pivot - trim × scale；不满足说明交付 JSON 漂移
    const expectX = f.pivot.x - t.x * scale;
    const expectY = f.pivot.y - t.y * scale;
    if (
      Math.abs(f.pivotTrimmed.x - expectX) > 0.5 ||
      Math.abs(f.pivotTrimmed.y - expectY) > 0.5
    ) {
      throw new Error(
        `A-04b 帧 ${key} pivotTrimmed 不一致：${f.pivotTrimmed.x},${f.pivotTrimmed.y} vs ${expectX},${expectY}`,
      );
    }

    const canvas = document.createElement('canvas');
    canvas.width = t.w;
    canvas.height = t.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('A-04b 裁切画布创建失败');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, t.w, t.h);

    // pivotTrimmed 是 2x，降到 1x 才是精灵内锚点
    const ax = f.pivotTrimmed.x / scale;
    const ay = f.pivotTrimmed.y / scale;
    if (ax < 0 || ay < 0 || ax > t.w || ay > t.h) {
      throw new Error(`A-04b 帧 ${key} 1x 支点越出裁切框`);
    }
    sprites.push({ name: key, canvas, ax, ay });
  }

  return { sprites, frameKeys: keys, json };
}
