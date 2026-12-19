/**
 * A-12 家具渲染：后景／前景两层离屏烘焙。
 *
 * 契约：
 *  - 1×1 画布 256×256 @2x，2×2 画布 512×512 @2x；
 *  - 锚点 bottom-center：图片底边中点对齐所在格下边中点；
 *  - 影子层先画（globalAlpha 0.35），本体后画；
 *  - 目录按 manifest 消费，美术图未到位时用契约尺寸的占位色块。
 *
 * 缓存与主宠帧分开：这里只持有自己的两层画布与图片表，
 * 不触碰 `sprite.ts` 的 FRAME_CACHE（主宠 LRU 32 帧）。
 */
import { FURNITURE_CATALOG } from '../data/content.ts';
import {
  FURNITURE_FOOTPRINTS,
  YARD_GRID,
  YARD_GRID_GAP,
  YARD_GRID_PADDING,
  yardCellSize,
  type FurnitureFootprint,
} from '../data/yardGrid.ts';
import type { FurnitureCategory, FurnitureDef } from '../data/types.ts';
import { artUrl } from './sprite.ts';
import type { Viewport } from './viewport.ts';

/** 契约画布尺寸（@2x） */
export const FURNITURE_ART_SIZE: Record<1 | 2, number> = { 1: 256, 2: 512 };
/** 单件体积上限（KB），供资源清单自检 */
export const FURNITURE_ART_LIMIT_KB: Record<1 | 2, number> = { 1: 18, 2: 35 };

/** 占格数 → 契约画布边长 */
export function placeItemSize(footprint: number): number {
  return FURNITURE_ART_SIZE[footprint === 2 ? 2 : 1];
}

export interface FurnitureArtEntry {
  artId: string;
  category: FurnitureCategory;
  footprint: 1 | 2;
  /** 契约画布边长：256 / 512 */
  size: number;
  /** 本体：art/v3/furniture/<category>/<artId>.webp */
  body: string;
  /** 独立影子层：…/<artId>-shadow.webp */
  shadow: string;
  /** 图标：…/icon/<artId>.webp */
  icon: string;
}

export interface FurnitureManifest {
  version: 1;
  base: string;
  furniture: FurnitureArtEntry[];
}

/** A-12 §3 目录与命名 */
export function furnitureArtPaths(artId: string, category: FurnitureCategory) {
  const dir = `art/v3/furniture/${category}`;
  return {
    body: `${dir}/${artId}.webp`,
    shadow: `${dir}/${artId}-shadow.webp`,
    icon: `${dir}/icon/${artId}.webp`,
  };
}

/** 由内容表 + 图纸占位表生成 manifest；美术侧只按这份清单出图 */
export function buildFurnitureManifest(
  catalog: readonly FurnitureDef[] = FURNITURE_CATALOG,
  footprints: readonly FurnitureFootprint[] = FURNITURE_FOOTPRINTS
): FurnitureManifest {
  const footprintById = new Map(footprints.map((item) => [item.furnitureId, item]));
  const furniture: FurnitureArtEntry[] = [];
  for (const item of catalog) {
    const footprint = footprintById.get(item.id);
    const size = footprint ? (footprint.w === 2 ? 2 : 1) : item.footprint === 2 ? 2 : 1;
    furniture.push({
      artId: item.artId,
      category: item.category,
      footprint: size,
      size: FURNITURE_ART_SIZE[size],
      ...furnitureArtPaths(item.artId, item.category),
    });
  }
  return { version: 1, base: 'art/v3/furniture', furniture };
}

export const FURNITURE_MANIFEST: FurnitureManifest = buildFurnitureManifest();

/** 返回可读问题；空数组表示 manifest 与内容表／图纸一致 */
export function validateFurnitureManifest(
  manifest: FurnitureManifest = FURNITURE_MANIFEST,
  catalog: readonly FurnitureDef[] = FURNITURE_CATALOG,
  footprints: readonly FurnitureFootprint[] = FURNITURE_FOOTPRINTS
): string[] {
  const issues: string[] = [];
  if (manifest.version !== 1) issues.push('manifest 版本应为 1');
  if (manifest.furniture.length !== catalog.length) {
    issues.push(`manifest ${manifest.furniture.length} 条，应与家具表 ${catalog.length} 条一致`);
  }
  const expected = new Map(catalog.map((item) => [item.artId, item]));
  const seen = new Set<string>();
  for (const entry of manifest.furniture) {
    if (seen.has(entry.artId)) issues.push(`artId 重复「${entry.artId}」`);
    seen.add(entry.artId);
    const def = expected.get(entry.artId);
    if (!def) {
      issues.push(`manifest 多出「${entry.artId}」`);
      continue;
    }
    if (entry.category !== def.category) {
      issues.push(`「${entry.artId}」类目应为 ${def.category}`);
    }
    const size = def.footprint === 2 ? 2 : 1;
    if (entry.footprint !== size || entry.size !== FURNITURE_ART_SIZE[size]) {
      issues.push(`「${entry.artId}」尺寸应为 ${FURNITURE_ART_SIZE[size]}`);
    }
    if (!entry.body.includes(entry.artId) || !entry.shadow.includes(`${entry.artId}-shadow`)) {
      issues.push(`「${entry.artId}」资源命名不符合 A-12`);
    }
  }
  for (const def of catalog) {
    if (!seen.has(def.artId)) issues.push(`manifest 缺少「${def.artId}」`);
  }
  const footprintIds = new Set(footprints.map((item) => item.furnitureId));
  for (const def of catalog) {
    if (!footprintIds.has(def.id)) issues.push(`图纸缺少「${def.id}」占位`);
  }
  return issues;
}

/* ---------------- 网格几何 ---------------- */

export interface YardLayout {
  left: number;
  top: number;
  cell: number;
  gap: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
}

/** 6×6 网格铺在视口内：左右 12px 留白、格间 4px，底边对齐 bottom */
export function yardLayout(viewportWidth: number, bottom: number): YardLayout {
  const cell = yardCellSize(viewportWidth);
  const gap = YARD_GRID_GAP;
  const width = cell * YARD_GRID.cols + gap * (YARD_GRID.cols - 1);
  const height = cell * YARD_GRID.rows + gap * (YARD_GRID.rows - 1);
  return {
    left: YARD_GRID_PADDING,
    top: Math.max(0, bottom - height),
    cell,
    gap,
    cols: YARD_GRID.cols,
    rows: YARD_GRID.rows,
    width,
    height,
  };
}

/** 占格矩形：左下角 (cx, cy)，返回 CSS 像素下的左上角与宽高 */
export function cellRect(
  layout: YardLayout,
  cx: number,
  cy: number,
  footprint: 1 | 2
): { x: number; y: number; width: number; height: number } {
  return {
    x: layout.left + cx * (layout.cell + layout.gap),
    y: layout.top + cy * (layout.cell + layout.gap),
    width: layout.cell * footprint + layout.gap * (footprint - 1),
    height: layout.cell * footprint + layout.gap * (footprint - 1),
  };
}

/** 场景与布置页共用的网格位置：底边落在视口 80% 处，避开底栏 */
export function yardViewportLayout(vp: Viewport): YardLayout {
  const bottom = Math.min(vp.y(0.8), vp.contentBottom - vp.px(0.02));
  return yardLayout(vp.width, bottom);
}

/** 屏幕点 → 格坐标；落在网格外返回 null。gap 区吸附到左侧/上方格 */
export function yardCellAt(
  layout: YardLayout,
  x: number,
  y: number
): { cx: number; cy: number } | null {
  const cx = Math.floor((x - layout.left) / (layout.cell + layout.gap));
  const cy = Math.floor((y - layout.top) / (layout.cell + layout.gap));
  if (cx < 0 || cy < 0 || cx >= layout.cols || cy >= layout.rows) return null;
  return { cx, cy };
}

/* ---------------- 占位色块 ---------------- */

/** 标签 → 占位色（与纸感底色同族，避免高饱和） */
const TAG_COLORS: Record<string, string> = {
  花香: '#D9A7B4',
  温暖: '#D8B07A',
  安静: '#9FB0BE',
  向阳: '#D9C97E',
  阴凉: '#85A79B',
  湿润: '#8FB4CC',
};

const FALLBACK_COLOR = '#B9B1A4';

export function placeholderColor(artId: string, tags: readonly string[] = []): string {
  for (const tag of tags) {
    const color = TAG_COLORS[tag];
    if (color) return color;
  }
  let hash = 0;
  for (let i = 0; i < artId.length; i += 1) hash = (hash * 31 + artId.charCodeAt(i)) >>> 0;
  return Object.values(TAG_COLORS)[hash % Object.values(TAG_COLORS).length] ?? FALLBACK_COLOR;
}

/** 按契约尺寸生成占位画布：外框 + 斜纹 + 底边压深，一眼能看出占格 */
export function paintPlaceholder(
  canvas: HTMLCanvasElement,
  color: string,
  size: number
): HTMLCanvasElement {
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const pad = Math.round(size * 0.08);
  const radius = Math.round(size * 0.09);
  g.fillStyle = color;
  g.globalAlpha = 0.9;
  g.beginPath();
  g.roundRect(pad, pad, size - pad * 2, size - pad * 2, radius);
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(43,42,40,0.24)';
  g.lineWidth = Math.max(2, size * 0.012);
  g.stroke();
  g.save();
  g.beginPath();
  g.roundRect(pad, pad, size - pad * 2, size - pad * 2, radius);
  g.clip();
  g.strokeStyle = 'rgba(43,42,40,0.10)';
  for (let x = -size; x < size * 2; x += size * 0.16) {
    g.beginPath();
    g.moveTo(x, size);
    g.lineTo(x + size, 0);
    g.stroke();
  }
  g.restore();
  return canvas;
}

/* ---------------- 两层烘焙 ---------------- */

export interface YardItem {
  id: string;
  furnitureId: string;
  cx: number;
  cy: number;
  rot: number;
  /** 0=地面层（主宠之后），1=桌面/挂件（主宠之前） */
  layer: number;
}

/** 摆放 → 家具表的映射（只取渲染需要的字段） */
const FURNITURE_BY_ID = new Map(FURNITURE_CATALOG.map((item) => [item.id, item]));
const MANIFEST_BY_ART = new Map(FURNITURE_MANIFEST.furniture.map((item) => [item.artId, item]));

function normalizeYardItem(item: YardItem): YardItem | null {
  if (!FURNITURE_BY_ID.has(item.furnitureId)) return null;
  if (!Number.isInteger(item.cx) || !Number.isInteger(item.cy)) return null;
  if (item.cx < 0 || item.cy < 0 || item.cx >= YARD_GRID.cols || item.cy >= YARD_GRID.rows) {
    return null;
  }
  return {
    id: item.id,
    furnitureId: item.furnitureId,
    cx: item.cx,
    cy: item.cy,
    rot: ((Math.round((item.rot || 0) / 90) * 90) % 360 + 360) % 360,
    layer: item.layer === 1 ? 1 : 0,
  };
}

/**
 * 后景／前景两层离屏烘焙器。
 * 只在「摆放变化 / 视口变化 / 图片加载完成」时重建，其余帧直接 drawImage。
 * 缓存完全独立于主宠 `FRAME_CACHE`，不会挤掉主宠帧。
 */
export class YardPainter {
  private items: YardItem[] = [];
  private key = '';
  private back: HTMLCanvasElement | null = null;
  private front: HTMLCanvasElement | null = null;
  private images = new Map<string, HTMLImageElement>();
  /** 图片加载完成计数：变化时触发一次重建 */
  private epoch = 0;

  setItems(items: readonly YardItem[]): void {
    const next: YardItem[] = [];
    for (const item of items.slice(0, YARD_GRID.cells)) {
      const normalized = normalizeYardItem(item);
      if (normalized) next.push(normalized);
    }
    this.items = next;
  }

  clear(): void {
    this.items = [];
    this.key = '';
  }

  /** 画其中一层；没有摆放时不建画布 */
  draw(ctx: CanvasRenderingContext2D, layer: 'back' | 'front', vp: Viewport): void {
    if (this.items.length === 0) return;
    const layout = yardViewportLayout(vp);
    const key = [
      vp.backingWidth,
      vp.backingHeight,
      layout.left,
      layout.top,
      layout.cell,
      layout.gap,
      this.epoch,
      this.items
        .map((item) => `${item.id}:${item.furnitureId}:${item.cx}:${item.cy}:${item.rot}:${item.layer}`)
        .join('|'),
    ].join('#');
    if (key !== this.key) this.bake(vp, layout, key);
    const canvas = layer === 'back' ? this.back : this.front;
    if (canvas) ctx.drawImage(canvas, 0, 0, vp.width, vp.height);
  }

  private bake(vp: Viewport, layout: YardLayout, key: string): void {
    const width = vp.backingWidth;
    const height = vp.backingHeight;
    this.back = document.createElement('canvas');
    this.back.width = width;
    this.back.height = height;
    this.front = document.createElement('canvas');
    this.front.width = width;
    this.front.height = height;

    const backCtx = this.back.getContext('2d');
    const frontCtx = this.front.getContext('2d');
    if (!backCtx || !frontCtx) return;
    for (const g of [backCtx, frontCtx]) {
      g.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
    }

    // 同层内按 cy 从后往前，保证下方家具压住上方
    const ordered = this.items
      .slice()
      .sort((a, b) => (a.cy === b.cy ? a.cx - b.cx : a.cy - b.cy));
    for (const item of ordered) {
      const def = FURNITURE_BY_ID.get(item.furnitureId);
      if (!def) continue;
      const entry = MANIFEST_BY_ART.get(def.artId);
      if (!entry) continue;
      const rect = cellRect(layout, item.cx, item.cy, entry.footprint);
      const g = item.layer === 1 ? frontCtx : backCtx;
      this.paintItem(g, entry, def.tags, rect, item.rot);
    }
    this.key = key;
  }

  private paintItem(
    g: CanvasRenderingContext2D,
    entry: FurnitureArtEntry,
    tags: readonly string[],
    rect: { x: number; y: number; width: number; height: number },
    rot: number
  ): void {
    const shadow = this.image(entry.shadow);
    const body = this.image(entry.body);
    const centerX = rect.x + rect.width / 2;
    const centerY = rect.y + rect.height / 2;
    const bottomY = rect.y + rect.height;
    const rotated = rot === 90 || rot === 270;
    const drawW = rotated ? rect.height : rect.width;
    const drawH = rotated ? rect.width : rect.height;

    // 影子固定在占格下边中点，不随摆件旋转
    if (shadow) {
      g.globalAlpha = 0.35;
      g.drawImage(shadow, centerX - rect.width / 2, bottomY - rect.height, rect.width, rect.height);
      g.globalAlpha = 1;
    } else {
      g.fillStyle = 'rgba(43,42,40,0.14)';
      g.beginPath();
      g.ellipse(centerX, bottomY - rect.height * 0.03, rect.width * 0.42, rect.height * 0.07, 0, 0, Math.PI * 2);
      g.fill();
    }

    // 本体绕占格中心旋转，保证 90/180/270 后仍落在同一占格内
    g.save();
    g.translate(centerX, centerY);
    if (rot !== 0) g.rotate((rot * Math.PI) / 180);
    if (body) {
      g.drawImage(body, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      const canvas = this.placeholder(entry, tags);
      g.drawImage(canvas, -drawW / 2, -drawH / 2, drawW, drawH);
    }
    g.restore();
  }

  private placeholder(entry: FurnitureArtEntry, tags: readonly string[]): HTMLCanvasElement {
    const key = `${entry.artId}:${tags.join(',')}`;
    const cached = PLACEHOLDER_CACHE.get(key);
    if (cached) return cached;
    const canvas = paintPlaceholder(
      document.createElement('canvas'),
      placeholderColor(entry.artId, tags),
      entry.size
    );
    PLACEHOLDER_CACHE.set(key, canvas);
    return canvas;
  }

  private image(path: string): HTMLImageElement | null {
    if (!path) return null;
    let img = this.images.get(path);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.epoch += 1;
      };
      img.onerror = () => {
        this.images.delete(path);
      };
      img.src = artUrl(path);
      this.images.set(path, img);
    }
    if (!img.complete || img.naturalWidth === 0) return null;
    return img;
  }
}

/** 占位画布按 artId + 标签缓存；不与主宠帧共用 */
const PLACEHOLDER_CACHE = new Map<string, HTMLCanvasElement>();

/** 家具渲染占位统计：给占位资源替换点清单用 */
export function placeholderReport(): Array<{ artId: string; name: string; size: number; body: string }> {
  return FURNITURE_CATALOG.map((item) => ({
    artId: item.artId,
    name: item.name,
    size: FURNITURE_ART_SIZE[item.footprint === 2 ? 2 : 1],
    body: furnitureArtPaths(item.artId, item.category).body,
  }));
}
