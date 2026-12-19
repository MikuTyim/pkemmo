/**
 * A-2 门口双客牌绘制（批次 8）。
 *
 * 口径（A2-IDENTITY-CLIENT.md §4）：
 *  - 一块底牌 + 一枚族徽，两次 `drawImage` 叠放，不做 tint、不合成组合图；
 *  - 族徽按 `socket.emblemRect`（相对牌左上角 @2x）叠入，插槽留 2px 缝；
 *  - 线性采样打开；不生成 mipmap（64 逻辑 px 下会糊掉 2px 描边）；
 *  - 牌 128 逻辑 px，最低 96；画布按 2 倍像素绘制，保证 @2x 不软。
 */
import {
  A2_ATLAS,
  A2_DOOR_SIGNS,
  cellOf,
  emblemFor,
  type A2Family,
  type A2Guest,
} from '../data/identityA2.ts';
import { artUrl } from './sprite.ts';

let atlas: HTMLImageElement | null = null;
let atlasReady = false;
const waiters = new Set<() => void>();

function loadAtlas(): void {
  if (atlas) return;
  atlas = new Image();
  atlas.decoding = 'async';
  atlas.onload = () => {
    atlasReady = true;
    for (const fn of waiters) fn();
  };
  atlas.onerror = () => {
    atlas = null;
    atlasReady = false;
  };
  atlas.src = artUrl(A2_ATLAS.path);
}

/** 图集就绪回调；返回取消订阅函数。已就绪时立即执行一次。 */
export function onAtlasReady(fn: () => void): () => void {
  loadAtlas();
  if (atlasReady) {
    fn();
    return () => undefined;
  }
  waiters.add(fn);
  return () => waiters.delete(fn);
}

export function atlasIsReady(): boolean {
  return atlasReady;
}

/**
 * 画一张门口牌（牌 + 族徽）。
 * `logical` 为 CSS 逻辑 px；缺省按 manifest 的 128，低于 96 时抬到 96。
 * 返回 false 表示图集尚未就绪，调用方可在 onAtlasReady 后重画。
 */
export function paintGuestSign(
  canvas: HTMLCanvasElement,
  guest: A2Guest,
  family: string | null,
  logical = A2_DOOR_SIGNS[guest].displayLogical
): boolean {
  loadAtlas();
  const sign = A2_DOOR_SIGNS[guest];
  const size = Math.max(sign.minLogical, Math.round(logical));
  const pixels = size * 2;
  if (canvas.width !== pixels || canvas.height !== pixels) {
    canvas.width = pixels;
    canvas.height = pixels;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, pixels, pixels);
  if (!atlasReady || !atlas) return false;

  const cell = cellOf(sign.artId);
  if (!cell) return false;
  // 关 mipmap：不建缩略层，直接按 2 倍像素线性缩放
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(atlas, cell.x, cell.y, cell.w, cell.h, 0, 0, pixels, pixels);

  const emblem = emblemFor(family);
  if (emblem) {
    const emblemCell = cellOf(emblem.artId);
    if (emblemCell) {
      const ratio = pixels / cell.w;
      const rect = sign.socket.emblemRect;
      ctx.drawImage(
        atlas,
        emblemCell.x,
        emblemCell.y,
        emblemCell.w,
        emblemCell.h,
        rect[0] * ratio,
        rect[1] * ratio,
        rect[2] * ratio,
        rect[3] * ratio
      );
    }
  }
  return true;
}

/** 人客没有 `family` 字段：按 id 稳定取一枚族徽作牌面装饰，不写存档 */
const HUMAN_FAMILIES: A2Family[] = ['bud', 'crystal', 'tide', 'ember', 'chime', 'gloomcap'];

export function humanEmblemFamily(id: string): A2Family {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return HUMAN_FAMILIES[hash % HUMAN_FAMILIES.length];
}

/**
 * 单枚族徽（图鉴二级用）：64 逻辑 px 起，按 2 倍像素绘制。
 * 查表键是 `family`，未知族返回 false（不回落 artFamily）。
 */
export function paintEmblem(
  canvas: HTMLCanvasElement,
  family: string | null,
  logical = 64
): boolean {
  loadAtlas();
  const emblem = emblemFor(family);
  if (!emblem) return false;
  const size = Math.max(24, Math.round(logical));
  const pixels = size * 2;
  if (canvas.width !== pixels || canvas.height !== pixels) {
    canvas.width = pixels;
    canvas.height = pixels;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, pixels, pixels);
  if (!atlasReady || !atlas) return false;
  const cell = cellOf(emblem.artId);
  if (!cell) return false;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(atlas, cell.x, cell.y, cell.w, cell.h, 0, 0, pixels, pixels);
  return true;
}
