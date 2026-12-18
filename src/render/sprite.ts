/**
 * 纸偶图层合成（v3.3 · 24 件独立装扮）
 *
 * 帧契约：512×640 @2x，脚底 (256,600)。
 * 层序：wear_back → body_base → wear_foot → wear_body → wear_pattern
 *      → head_base → face_brow → face_eye → face_mouth → wear_head
 *      → wear_hand → wear_acc → rim
 *
 * 素体、五官与六槽位默认件都是整帧层；24 件商城件是 trim 小图，按 box 贴回。
 * 染色只作用于 wear_*（素体/五官不参与）。
 */
import { COLORS } from '../core/constants.ts';
import type { WardrobeState } from '../core/save.ts';
import {
  ART_FRAME,
  BODY_ART,
  OUTFIT_SLOT_LAYER,
  OUTFIT_ART,
  PATTERN_ART,
  findOutfitArt,
  type ArtPiece,
  type BodyArtDef,
  type BodyGroup,
  type FamilyId,
  type WearSlot,
} from '../data/outfits.ts';

export type { BodyGroup, FamilyId, WearSlot };

export interface PuppetState {
  family: FamilyId;
  stage: BodyGroup;
  /** 六槽位当前穿戴的 DR id；null/未知 id 回落到素体默认件 */
  slots: Partial<Record<WearSlot, string | null>>;
  /** 主色索引，只染 wear_* */
  palettePrimary: number;
  /** 外观斑纹 0–2 */
  pattern: number;
  /** 穿戴的花纹 PT id；有值时优先于外观斑纹 */
  patternId?: string | null;
  /** 外观背饰 0–1 */
  back: number;
  /** 眼型 0–1 */
  eyes: number;
  mood: number;
}

export interface PuppetPose {
  t: number;
  happy: number;
  entrance: number;
  mood: number;
}

declare global {
  interface Window {
    __ART_INLINE__?: Record<string, string>;
  }
}

const FRAME_W = ART_FRAME.width / ART_FRAME.scale;
const FRAME_H = ART_FRAME.height / ART_FRAME.scale;
const FOOT_X = ART_FRAME.footX / ART_FRAME.scale;
const FOOT_Y = ART_FRAME.footY / ART_FRAME.scale;

/** 对外：资源路径（单文件版走 window.__ART_INLINE__ 的 data URI） */
export function artUrl(path: string): string {
  const inline = typeof window === 'undefined' ? null : window.__ART_INLINE__;
  return inline?.[path] ?? path;
}

const IMAGES = new Map<string, HTMLImageElement>();
let assetVersion = 0;

function image(path: string): HTMLImageElement | null {
  let img = IMAGES.get(path);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      assetVersion += 1;
      FRAME_CACHE.clear();
    };
    img.onerror = () => {
      IMAGES.delete(path);
    };
    img.src = artUrl(path);
    IMAGES.set(path, img);
  }
  if (!img.complete || img.naturalWidth === 0) return null;
  return img;
}

interface ResolvedLayers {
  body: BodyArtDef;
  back: ArtPiece | null;
  foot: ArtPiece;
  bodyWear: ArtPiece;
  head: ArtPiece;
  hand: ArtPiece;
  acc: ArtPiece;
  brow: string;
  eye: string;
  mouth: string;
  pattern: string | null;
}

/** 同一槽位二选一：商城件优先，否则回落到该族该体型的默认件 */
function resolvePiece(
  state: PuppetState,
  slot: WearSlot,
  bodyArt: BodyArtDef
): ArtPiece | null {
  const outfit = findOutfitArt(state.slots[slot]);
  if (outfit && outfit.slot === slot && OUTFIT_SLOT_LAYER[slot] === outfit.layer) {
    return outfit.pieces[state.stage];
  }
  // 背饰默认件跟随外观槽：外观背饰关闭时不贴
  if (slot === 'back' && state.back !== 1) return null;
  return bodyArt.wear[slot];
}

function faceKeys(state: PuppetState, pose: PuppetPose, t: number): {
  brow: string;
  eye: string;
  mouth: string;
} {
  const happy = pose.happy > 0.35 || state.mood >= 78;
  const sleepy = !happy && state.mood < 35;
  if (happy) return { brow: 'happy', eye: 'happy', mouth: 'happy' };
  if (sleepy) return { brow: 'sleepy', eye: 'sleepy', mouth: 'sleepy' };
  const blink = Math.sin((t * Math.PI * 2) / 4200) > 0.996;
  return {
    brow: 'calm',
    eye: blink ? 'closed' : state.eyes === 1 ? 'half' : 'open',
    mouth: 'calm',
  };
}

function ptPatternIndex(id: string | null | undefined): number {
  if (!id || !id.startsWith('PT-')) return 0;
  const n = Number(id.slice(3));
  return Number.isFinite(n) && n >= 1 && n <= 6 ? n : 0;
}

/** PT-01…06 的纹样直接画在纸偶上，不再借用族基线花纹图 */
function paintPtPattern(index: number, bodyImg: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.strokeStyle = 'rgba(43, 42, 40, 0.68)';
  g.fillStyle = 'rgba(43, 42, 40, 0.68)';
  g.lineWidth = 6;
  g.lineCap = 'round';
  const w = FRAME_W;
  const h = FRAME_H;
  if (index === 1) {
    for (let y = 24; y < h; y += 30) {
      for (let x = 18 + ((y / 30) % 2) * 15; x < w; x += 30) {
        g.beginPath();
        g.arc(x, y, 3 + ((x + y) % 3), 0, Math.PI * 2);
        g.fill();
      }
    }
  } else if (index === 2) {
    for (let r = 22; r <= 110; r += 22) {
      g.beginPath();
      g.arc(w / 2, h * 0.56, r, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
      g.beginPath();
      g.arc(w / 2, h * 0.56, r * 0.72, 1.15 * Math.PI, 1.85 * Math.PI);
      g.stroke();
    }
  } else if (index === 3) {
    for (let x = -h; x < w + h; x += 26) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + h, h);
      g.stroke();
    }
  } else if (index === 4) {
    for (const dir of [-1, 1]) {
      g.beginPath();
      g.ellipse(w / 2 + dir * 34, h * 0.56, 24, 52, dir * 0.55, 0, Math.PI * 2);
      g.stroke();
    }
  } else if (index === 5) {
    for (let arm = 0; arm < 3; arm++) {
      g.beginPath();
      for (let a = 0; a < Math.PI * 2.4; a += 0.12) {
        const r = 8 + a * 8;
        const x = w / 2 + Math.cos(a + arm * 2.1) * r * 0.6;
        const y = h * 0.56 + Math.sin(a + arm * 2.1) * r * 0.6;
        if (a === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
  } else {
    for (let i = 0; i < 46; i++) {
      const x = 14 + ((i * 71) % (w - 28));
      const y = 14 + ((i * 131) % (h - 28));
      g.beginPath();
      g.arc(x, y, i % 4 === 0 ? 3 : 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(bodyImg, 0, 0, w, h);
  return canvas;
}

function pickFace(part: Record<string, string>, key: string, fallback: string): string {
  return part[key] ?? part[fallback] ?? Object.values(part)[0] ?? '';
}

function resolve(state: PuppetState, pose: PuppetPose): ResolvedLayers {
  const body = BODY_ART[state.family]?.[state.stage] ?? BODY_ART.bud.s1;
  const keys = faceKeys(state, pose, pose.t);
  return {
    body,
    back: resolvePiece(state, 'back', body),
    foot: resolvePiece(state, 'foot', body) ?? body.wear.foot,
    bodyWear: resolvePiece(state, 'body', body) ?? body.wear.body,
    head: resolvePiece(state, 'head', body) ?? body.wear.head,
    hand: resolvePiece(state, 'hand', body) ?? body.wear.hand,
    acc: resolvePiece(state, 'acc', body) ?? body.wear.acc,
    brow: pickFace(body.face.brow, keys.brow, 'calm'),
    eye: pickFace(body.face.eye, keys.eye, 'open'),
    mouth: pickFace(body.face.mouth, keys.mouth, 'calm'),
    pattern: state.pattern > 0 || state.patternId ? PATTERN_ART[state.family] ?? null : null,
  };
}

const FRAME_CACHE = new Map<string, HTMLCanvasElement>();
const VISIBLE_CACHE = new WeakMap<
  HTMLCanvasElement,
  { x0: number; y0: number; x1: number; y1: number }
>();

function frameKey(state: PuppetState, slots: string, expr: string): string {
  return [
    state.family,
    state.stage,
    slots,
    state.palettePrimary,
    state.pattern,
    state.patternId ?? '',
    state.back,
    state.eyes,
    expr,
  ].join('|');
}

function slotKey(state: PuppetState): string {
  return (['head', 'body', 'hand', 'foot', 'back', 'acc'] as WearSlot[])
    .map((slot) => `${slot}:${state.slots[slot] ?? ''}`)
    .join(',');
}

/** @2x box → 1x 画布坐标 */
function tinted(
  img: HTMLImageElement,
  piece: ArtPiece,
  color: string,
  alpha = 0.55
): HTMLCanvasElement {
  const [x0, y0, x1, y1] = piece.box;
  const w = Math.max(1, Math.round((x1 - x0) / 2));
  const h = Math.max(1, Math.round((y1 - y0) / 2));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) {
    g.drawImage(img, 0, 0, w, h);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
  }
  return c;
}

function buildFrame(state: PuppetState, pose: PuppetPose): HTMLCanvasElement | null {
  const layers = resolve(state, pose);
  const keys = faceKeys(state, pose, pose.t);
  const slotText = slotKey(state);
  const key = frameKey(state, slotText, `${keys.brow}/${keys.eye}/${keys.mouth}`);
  const cached = FRAME_CACHE.get(key);
  if (cached) return cached;

  const bodyImg = image(layers.body.body);
  const browImg = image(layers.brow);
  const eyeImg = image(layers.eye);
  const mouthImg = image(layers.mouth);
  const backImg = layers.back ? image(layers.back.file) : null;
  const footImg = image(layers.foot.file);
  const bodyWearImg = image(layers.bodyWear.file);
  const headImg = image(layers.head.file);
  const handImg = image(layers.hand.file);
  const accImg = image(layers.acc.file);
  const patternImg = layers.pattern ? image(layers.pattern) : null;
  if (
    !bodyImg ||
    !browImg ||
    !eyeImg ||
    !mouthImg ||
    !footImg ||
    !bodyWearImg ||
    !headImg ||
    !handImg ||
    !accImg ||
    (layers.back && !backImg) ||
    (layers.pattern && !patternImg)
  ) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const tintColor = COLORS[state.palettePrimary] ?? COLORS[0];

  // 1 wear_back（最底）
  if (layers.back && backImg) {
    g.drawImage(tinted(backImg, layers.back, tintColor), layers.back.box[0] / 2, layers.back.box[1] / 2);
  }
  // 2 body_base
  g.drawImage(bodyImg, 0, 0, FRAME_W, FRAME_H);
  // 3 wear_foot
  g.drawImage(tinted(footImg, layers.foot, tintColor), layers.foot.box[0] / 2, layers.foot.box[1] / 2);
  // 4 wear_body
  g.drawImage(
    tinted(bodyWearImg, layers.bodyWear, tintColor),
    layers.bodyWear.box[0] / 2,
    layers.bodyWear.box[1] / 2
  );
  // 5 wear_pattern：PT 花纹按纹样程序化绘制，素材花纹按矩形平铺，再按素体 alpha 裁切
  if (layers.pattern) {
    const pt = ptPatternIndex(state.patternId);
    const pat = document.createElement('canvas');
    pat.width = FRAME_W;
    pat.height = FRAME_H;
    const pg = pat.getContext('2d');
    if (pg) {
      if (pt > 0) {
        pat.getContext('2d')?.drawImage(paintPtPattern(pt, bodyImg), 0, 0);
      } else if (patternImg) {
        for (let y = 0; y < FRAME_H; y += 256) {
          pg.drawImage(patternImg, 0, y, 256, 256);
        }
        pg.globalCompositeOperation = 'destination-in';
        pg.drawImage(bodyImg, 0, 0, FRAME_W, FRAME_H);
      }
      g.globalAlpha = pt > 0 ? 1 : state.patternId ? 0.46 : state.pattern === 2 ? 0.42 : 0.28;
      g.globalCompositeOperation = 'multiply';
      g.drawImage(pat, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
  }
  // 6 head_base：族征已烘进 body_base，无独立层
  // 7–9 五官
  g.drawImage(browImg, 0, 0, FRAME_W, FRAME_H);
  g.drawImage(eyeImg, 0, 0, FRAME_W, FRAME_H);
  g.drawImage(mouthImg, 0, 0, FRAME_W, FRAME_H);
  // 10 wear_head
  g.drawImage(tinted(headImg, layers.head, tintColor), layers.head.box[0] / 2, layers.head.box[1] / 2);
  // 11 wear_hand
  g.drawImage(tinted(handImg, layers.hand, tintColor), layers.hand.box[0] / 2, layers.hand.box[1] / 2);
  // 12 wear_acc
  g.drawImage(tinted(accImg, layers.acc, tintColor), layers.acc.box[0] / 2, layers.acc.box[1] / 2);
  // 13 rim：由引擎按主光统一加轮廓光，这里不贴图

  if (FRAME_CACHE.size > 32) {
    const first = FRAME_CACHE.keys().next().value;
    if (first) FRAME_CACHE.delete(first);
  }
  FRAME_CACHE.set(key, canvas);
  return canvas;
}

export interface DrawPuppetOptions {
  /** 目标高度（逻辑像素）；脚底对准 groundY */
  height: number;
  alpha?: number;
  /** 未解锁图鉴：只画纯色剪影 */
  silhouette?: boolean;
}

const SILHOUETTES = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

function silhouetteOf(frame: HTMLCanvasElement): HTMLCanvasElement {
  const cached = SILHOUETTES.get(frame);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const g = canvas.getContext('2d');
  if (g) {
    g.drawImage(frame, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#2B2A28';
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  SILHOUETTES.set(frame, canvas);
  return canvas;
}

/**
 * 把纸偶画到画布：脚底对准 (x, groundY)，整体按 height/320 缩放。
 * 返回 false 表示资源尚未就绪（调用方可回退到程序化绘制）。
 */
export function drawPuppet(
  ctx: CanvasRenderingContext2D,
  state: PuppetState,
  pose: PuppetPose,
  x: number,
  groundY: number,
  opts: DrawPuppetOptions
): boolean {
  const built = buildFrame(state, pose);
  if (!built) return false;
  const frame = opts.silhouette ? silhouetteOf(built) : built;
  const enter = Math.max(0, Math.min(1, pose.entrance));
  const scale = (opts.height / FRAME_H) * (0.82 + 0.18 * enter);
  const bob = Math.sin(pose.t * 0.0016) * 4;
  const jump = pose.happy > 0 ? Math.abs(Math.sin(pose.t * 0.011)) * 26 * pose.happy : 0;
  const squash = 1 + Math.sin(pose.t * 0.0016 + 1.1) * 0.012;

  ctx.save();
  ctx.globalAlpha *= Math.min(1, enter * 1.8) * (opts.alpha ?? 1);
  ctx.translate(x, groundY - jump * (opts.height / 300) + bob);
  ctx.scale(scale, scale * squash);
  ctx.drawImage(frame, -FOOT_X, -FOOT_Y);
  ctx.restore();
  return true;
}

/** 换装页预览：按容器 DPR 绘制，脚底落在底部留白之上 */
export function drawPuppetPreview(
  canvas: HTMLCanvasElement,
  state: PuppetState,
  pose: PuppetPose,
  cssHeight: number
): boolean {
  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const cssWidth = canvas.clientWidth || 220;
  const w = Math.round(cssWidth * dpr);
  const h = Math.round(cssHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  return drawPuppet(
    ctx,
    state,
    { ...pose, entrance: 1 },
    cssWidth / 2,
    cssHeight - 10,
    { height: cssHeight * 0.78 }
  );
}

/** 当前纸偶实际不透明区域（归一化 0–1），用于点触热区贴合本体 */
export function puppetVisibleBounds(
  state: PuppetState,
  pose: PuppetPose
): { x: number; y: number; width: number; height: number } | null {
  const frame = buildFrame(state, pose);
  if (!frame) return null;
  let box = VISIBLE_CACHE.get(frame);
  if (!box) {
    const g = frame.getContext('2d');
    if (!g) return null;
    const data = g.getImageData(0, 0, frame.width, frame.height).data;
    let x0 = frame.width;
    let y0 = frame.height;
    let x1 = 0;
    let y1 = 0;
    for (let y = 0; y < frame.height; y += 2) {
      for (let x = 0; x < frame.width; x += 2) {
        if (data[(y * frame.width + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 <= x0 || y1 <= y0) return null;
    box = { x0, y0, x1, y1 };
    VISIBLE_CACHE.set(frame, box);
  }
  return {
    x: box.x0 / frame.width,
    y: box.y0 / frame.height,
    width: (box.x1 - box.x0) / frame.width,
    height: (box.y1 - box.y0) / frame.height,
  };
}

/** 8 槽位存档 → 六槽位图层（palette/pattern 不走件层） */
export function puppetSlots(wardrobe: WardrobeState): Partial<Record<WearSlot, string | null>> {
  return {
    head: wardrobe.slots.head,
    body: wardrobe.slots.body,
    hand: wardrobe.slots.hand,
    foot: wardrobe.slots.foot,
    back: wardrobe.slots.back,
    acc: wardrobe.slots.accessory,
  };
}

/** 商城缩略图 */
export function thumbFor(id: string): string {
  return artUrl(OUTFIT_ART[id]?.thumb ?? '');
}

export function assetReady(): boolean {
  return assetVersion > 0;
}
