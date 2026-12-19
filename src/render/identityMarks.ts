/**
 * A-2 族识标绘制（批次 9）：族冠、名牌、相册缩略图。
 *
 * 口径（A-12 v1.1／A2-IDENTITY-CLIENT §4）：
 *  - 族冠按 `family + stage` 取独立 webp（@2x），锚点 `anchor` 落在 512×640 素体帧上；
 *  - 名牌整张 320×88 @2x 作为边饰，不裁切、不压脸；
 *  - 相册缩略图只按家具元数据重绘，独立 96×64 逻辑尺寸，不加载全尺寸位图。
 */
import { COLORS } from '../core/constants.ts';
import { FURNITURE_CATALOG } from '../data/content.ts';
import { crownFor, nameplateFor, type CrownFamily, type CrownStage } from '../data/identityArt.ts';
import type { AlbumEntry } from '../core/save.ts';
import { artUrl } from './sprite.ts';

/** 素体帧逻辑尺寸：512×640 @2x → 256×320 */
const FRAME_LOGICAL_W = 256;
const FRAME_LOGICAL_H = 320;

const crownImages = new Map<string, HTMLImageElement>();

/** 取族冠图；未就绪返回 null，`onReady` 在同一次加载完成后回调 */
export function crownImage(
  family: CrownFamily,
  stage: CrownStage,
  onReady?: () => void
): HTMLImageElement | null {
  const art = crownFor(family, stage);
  if (!art) return null;
  let img = crownImages.get(art.artId);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onload = () => onReady?.();
    img.src = artUrl(art.file);
    crownImages.set(art.artId, img);
  }
  if (!img.complete || img.naturalWidth === 0) return null;
  return img;
}

export interface CrownLayout {
  /** 纸偶脚底中心的屏幕 x */
  x: number;
  /** 纸偶脚底的屏幕 y */
  groundY: number;
  /** 纸偶绘制高度（逻辑 px，与 drawPuppet 的 height 一致） */
  height: number;
}

/**
 * 在已画好的纸偶上叠族冠：锚点取 `CROWN_ART.anchor`（512×640 @2x 帧坐标）。
 * 返回 false 表示图未就绪，调用方可在 onReady 后重画。
 */
export function paintCrown(
  ctx: CanvasRenderingContext2D,
  family: CrownFamily,
  stage: CrownStage,
  layout: CrownLayout,
  onReady?: () => void
): boolean {
  const art = crownFor(family, stage);
  if (!art) return false;
  const img = crownImage(family, stage, onReady);
  if (!img) return false;

  const scale = layout.height / FRAME_LOGICAL_H;
  // 锚点在 @2x 帧内 → 相对脚底的逻辑偏移
  const anchorX = (art.anchor[0] / 2 - FRAME_LOGICAL_W / 2) * scale;
  const anchorY = layout.groundY - (FRAME_LOGICAL_H - art.anchor[1] / 2) * scale;
  const pivotX = art.pivot[0] / 2;
  const pivotY = art.pivot[1] / 2;
  const w = art.size[0] / 2;
  const hgt = art.size[1] / 2;

  ctx.drawImage(
    img,
    layout.x + anchorX - pivotX * scale,
    anchorY - pivotY * scale,
    w * scale,
    hgt * scale
  );
  return true;
}

/** 名牌整张作为边饰；返回 <img>，单文件版自动走 data URI */
export function createNameplate(family: CrownFamily): HTMLImageElement | null {
  const art = nameplateFor(family);
  if (!art) return null;
  const img = document.createElement('img');
  img.className = 'codex-nameplate';
  img.alt = '';
  img.decoding = 'async';
  img.src = artUrl(art.file);
  return img;
}

/** 相册缩略图逻辑尺寸（与全尺寸纸偶渲染区分，A2-B-05） */
export const ALBUM_THUMB = { width: 96, height: 64, scale: 2 } as const;

/**
 * 按条目里的 8 槽元数据重画一张缩略图：
 * 6×6 小院网格 + 家具块 + 客人位置点，不读取任何位图。
 */
export function paintAlbumThumb(
  canvas: HTMLCanvasElement,
  entry: AlbumEntry,
  subjectColor: string
): void {
  const { width, height, scale } = ALBUM_THUMB;
  const pixels = scale;
  if (canvas.width !== width * pixels || canvas.height !== height * pixels) {
    canvas.width = width * pixels;
    canvas.height = height * pixels;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const pad = 4;
  const cellW = (width - pad * 2) / 6;
  const cellH = (height - pad * 2) / 6;

  ctx.fillStyle = '#EFE7D8';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 6);
  ctx.fill();

  ctx.strokeStyle = 'rgba(43, 42, 40, 0.10)';
  ctx.lineWidth = 0.5;
  for (let i = 1; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(pad + i * cellW, pad);
    ctx.lineTo(pad + i * cellW, height - pad);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pad, pad + i * cellH);
    ctx.lineTo(width - pad, pad + i * cellH);
    ctx.stroke();
  }

  for (const slot of entry.slots) {
    const def = FURNITURE_CATALOG.find((item) => item.id === slot.furnitureId);
    const footprint = def?.footprint ?? 1;
    const x = pad + slot.cx * cellW + 1;
    const y = pad + slot.cy * cellH + 1;
    ctx.fillStyle = COLORS[slot.color] ?? COLORS[0];
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.roundRect(x, y, cellW * footprint - 2, cellH * footprint - 2, 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = subjectColor;
  ctx.beginPath();
  ctx.arc(width / 2, height - pad - 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FBF7EE';
  ctx.lineWidth = 1;
  ctx.stroke();
}
