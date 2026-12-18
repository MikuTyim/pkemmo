// A-05 服饰图集加载 + 领扣 38px 测量。
// 只负责把 2x 交付页按 JSON 帧矩形 NEAREST 降到 1x，产出与程序化精灵同名的 SpriteDef，
// 由启动阶段统一打进 atlas-actor（单页、单纹理），不新增纹理切换。

import { ACTOR_ANCHOR_X, ACTOR_ANCHOR_Y, ACTOR_LAYERS } from '../core/actorGeometry.ts';
import {
  BODY_SUPPORT_LAYERS,
  COLLAR_THRESHOLDS,
  COSTUME_SLOT_ORDER,
  COSTUME_VARIANT_IDS,
  costumeFrameKey,
  isContractAnchor,
  isContractFrame,
  judgeCollarStates,
  type CollarMeasurement,
  type CostumeMeta,
  type CostumeSlot,
  type CostumeVariantId,
  type CostumeVariantMeta,
} from '../core/costume.ts';
import type { SpriteDef } from './atlas.ts';
import { sliceFrame } from './atlas.ts';
import type { SpriteAtlas } from './types.ts';

const COSTUME_DIR = 'assets/actor/costume/';

interface CostumeFrameJson {
  x: number;
  y: number;
  w: number;
  h: number;
  pivot: { x: number; y: number };
  sheet: string;
  scale: number;
}

interface CostumeJson {
  meta: {
    image: string;
    size: { w: number; h: number };
    frame: { w: number; h: number };
    scale: number;
    anchor: { x: number; y: number };
  };
  layerOrder: string[];
  variants: Record<
    string,
    { index: number; name: string; paletteIndex: number; coat: string }
  >;
  frames: Record<string, CostumeFrameJson>;
}

export interface CostumeAtlas {
  meta: CostumeMeta;
  /** 1x 全帧精灵（64×96），帧名与 JSON 完全一致 */
  sprites: SpriteDef[];
  /** 40 个帧 key（5 部件 × 8 变体） */
  frameKeys: readonly string[];
  /** 原始 JSON，供接口/取证读取 paletteIndex 与 layerOrder */
  json: CostumeJson;
}

function resolveUrl(file: string): string {
  return new URL(`${COSTUME_DIR}${file}`, document.baseURI).href;
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/**
 * 读取 costume-atlas@2x.json 与 PNG，按 meta.frame / meta.anchor 校验后降到 1x。
 * 任一帧尺寸、支点或变体映射不符合 A-05 契约即抛错，避免换稿时静默错位。
 */
export async function loadCostumeAtlas(): Promise<CostumeAtlas> {
  const jsonUrl = resolveUrl('costume-atlas@2x.json');
  const res = await fetch(jsonUrl);
  if (!res.ok) throw new Error(`A-05 图集元数据加载失败：${jsonUrl}（${res.status}）`);
  const json = (await res.json()) as CostumeJson;

  const scale = json.meta.scale;
  if (scale !== 2) throw new Error(`A-05 交付倍率应为 2，实际 ${scale}`);
  if (!isContractFrame(json.meta.frame.w, json.meta.frame.h)) {
    throw new Error(`A-05 逻辑帧应为 64×96，实际 ${json.meta.frame.w}×${json.meta.frame.h}`);
  }
  if (!isContractAnchor(json.meta.anchor)) {
    throw new Error(
      `A-05 锚点应为 (${ACTOR_ANCHOR_X}, ${ACTOR_ANCHOR_Y})，实际 (${json.meta.anchor.x}, ${json.meta.anchor.y})`,
    );
  }

  const layerOrder = json.layerOrder as CostumeSlot[];
  if (
    layerOrder.length !== COSTUME_SLOT_ORDER.length ||
    COSTUME_SLOT_ORDER.some((slot, i) => layerOrder[i] !== slot)
  ) {
    throw new Error(`A-05 layerOrder 不符合契约：${json.layerOrder.join(', ')}`);
  }

  const variants: CostumeVariantMeta[] = COSTUME_VARIANT_IDS.map((id) => {
    const v = json.variants[id];
    if (!v) throw new Error(`A-05 缺少变体 ${id}`);
    if (!Number.isInteger(v.paletteIndex) || v.paletteIndex < 0 || v.paletteIndex > 7) {
      throw new Error(`A-05 变体 ${id} 的 paletteIndex 非法：${v.paletteIndex}`);
    }
    return { id, paletteIndex: v.paletteIndex, name: v.name, coat: v.coat };
  });
  const paletteIndexes = new Set(variants.map((v) => v.paletteIndex));
  if (paletteIndexes.size !== variants.length) {
    throw new Error('A-05 paletteIndex 必须 8 个变体唯一');
  }

  const img = await loadImage(resolveUrl(json.meta.image));
  if (img.naturalWidth !== json.meta.size.w || img.naturalHeight !== json.meta.size.h) {
    throw new Error(
      `A-05 图集尺寸不符：期望 ${json.meta.size.w}×${json.meta.size.h}，实际 ${img.naturalWidth}×${img.naturalHeight}`,
    );
  }

  const frameW = json.meta.frame.w;
  const frameH = json.meta.frame.h;
  const anchorX = json.meta.anchor.x;
  const anchorY = json.meta.anchor.y;
  const sprites: SpriteDef[] = [];
  const frameKeys: string[] = [];

  for (const slot of layerOrder) {
    for (const variant of variants) {
      const key = costumeFrameKey(slot, variant.id);
      const f = json.frames[key];
      if (!f) throw new Error(`A-05 图集缺少帧 ${key}`);
      if (f.scale !== scale) throw new Error(`A-05 帧 ${key} scale 应为 ${scale}`);
      if (f.w !== frameW * scale || f.h !== frameH * scale) {
        throw new Error(`A-05 帧 ${key} 尺寸与逻辑帧不符：${f.w}×${f.h}`);
      }
      if (f.pivot.x !== anchorX * scale || f.pivot.y !== anchorY * scale) {
        throw new Error(
          `A-05 帧 ${key} 支点应为 (${anchorX * scale}, ${anchorY * scale})，实际 (${f.pivot.x}, ${f.pivot.y})`,
        );
      }

      const canvas = document.createElement('canvas');
      canvas.width = frameW;
      canvas.height = frameH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('A-05 图集切帧画布创建失败');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, frameW, frameH);
      sprites.push({ name: key, canvas, ax: anchorX, ay: anchorY });
      frameKeys.push(key);
    }
  }

  return {
    meta: {
      frame: { w: frameW, h: frameH },
      anchor: { x: anchorX, y: anchorY },
      scale,
      layerOrder,
      variants,
    },
    sprites,
    frameKeys,
    json,
  };
}

/** 把单个帧切到 64×96 画布，按指定支点对齐，供测量与取证复用 */
function drawFrameAtPivot(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  name: string,
  pivotX: number,
  pivotY: number,
): void {
  const f = atlas.frames.get(name);
  if (!f) throw new Error(`领扣测量缺少图集帧：${name}`);
  const c = sliceFrame(atlas, name);
  ctx.drawImage(c, pivotX - f.ax, pivotY - f.ay);
}

function countOpaque(
  draw: (ctx: CanvasRenderingContext2D) => void,
  roi: { x: number; y: number; w: number; h: number },
  alphaCut: number,
): number {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('领扣测量画布创建失败');
  draw(ctx);
  const data = ctx.getImageData(roi.x, roi.y, roi.w, roi.h).data;
  let n = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] >= alphaCut) n += 1;
  }
  return n;
}

/**
 * 四档领扣覆盖测量（THR-A05-10 ~ THR-A05-14）：
 * 每档只测本档图层、以 VOID 为基准，不把承托层并入被测覆盖。
 */
export function measureCollar(
  atlas: SpriteAtlas,
  variant: CostumeVariantId = 'v1',
): CollarMeasurement {
  const roi = COLLAR_THRESHOLDS.roi;
  const alphaCut = COLLAR_THRESHOLDS.alphaCut;

  const s0 = 0;
  const s1 = countOpaque(
    (ctx) => {
      for (const name of BODY_SUPPORT_LAYERS) {
        const spec = ACTOR_LAYERS.find((l) => l.sprite === name);
        if (!spec || !atlas.frames.has(name)) continue;
        // 素体层各有自己的局部支点（例如 head 的 pivotY=26），不能统一按脚底锚点摆放
        drawFrameAtPivot(ctx, atlas, name, spec.pivotX, spec.pivotY);
      }
    },
    roi,
    alphaCut,
  );
  const bandName = costumeFrameKey('wear_collar_band', variant);
  const claspName = costumeFrameKey('wear_collar_clasp', variant);
  const s2 = countOpaque(
    (ctx) => drawFrameAtPivot(ctx, atlas, bandName, ACTOR_ANCHOR_X, ACTOR_ANCHOR_Y),
    roi,
    alphaCut,
  );
  const s3 = countOpaque(
    (ctx) => drawFrameAtPivot(ctx, atlas, claspName, ACTOR_ANCHOR_X, ACTOR_ANCHOR_Y),
    roi,
    alphaCut,
  );

  return judgeCollarStates({
    void: s0,
    body: s1,
    collarBand: s2,
    collarClasp: s3,
  });
}
