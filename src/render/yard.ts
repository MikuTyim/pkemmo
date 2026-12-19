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
import { FURNITURE_ART, type FurnitureArtSource } from '../data/furnitureArt.ts';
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

/** 单件体积上限（KB），供资源清单自检 */
export const FURNITURE_ART_LIMIT_KB: Record<1 | 2, number> = { 1: 18, 2: 35 };

export interface FurnitureArtEntry {
  artId: string;
  category: FurnitureCategory;
  footprint: 1 | 2;
  /** 0=back（契兽之后），1=front（契兽之前） */
  layer: 0 | 1;
  rot: 2 | 4;
  /** 契约画布原始尺寸 @2x */
  size: [number, number];
  /** 件层裁切框，相对 footprint 左上角 @2x */
  box: [number, number, number, number];
  /** 影子裁切框，同坐标系 @2x */
  shadowBox: [number, number, number, number];
  /** 锚点在图片内的像素位置 @2x */
  pivot: [number, number];
  /** 锚点在 footprint 坐标系的位置 @2x */
  pivotLocal: [number, number];
  /** 本体：art/v3/furniture/<category>/<artId>@2x.webp */
  body: string;
  /** 独立影子层：art/v3/furniture/shadow/<artId>-shadow@2x.png */
  shadow: string;
  /** 图标：art/v3/furniture/icon/<artId>-icon.webp */
  icon: string;
}

export interface FurnitureManifest {
  version: 1;
  base: string;
  furniture: FurnitureArtEntry[];
}

/** A-13 目录与命名（运行时 WebP） */
export function furnitureArtPaths(artId: string, category: FurnitureCategory) {
  const dir = `art/v3/furniture/${category}`;
  return {
    body: `${dir}/${artId}@2x.webp`,
    shadow: `art/v3/furniture/shadow/${artId}-shadow@2x.png`,
    icon: `art/v3/furniture/icon/${artId}-icon.webp`,
  };
}

function entryFromSource(source: FurnitureArtSource): FurnitureArtEntry {
  return {
    artId: source.artId,
    category: source.category as FurnitureCategory,
    footprint: source.footprint,
    layer: source.layer,
    rot: source.rot,
    size: source.size,
    box: source.box,
    shadowBox: source.shadowBox,
    pivot: source.pivot,
    pivotLocal: source.pivotLocal,
    body: source.body,
    shadow: source.shadow,
    icon: source.icon,
  };
}

/** 由生成表 + 内容表生成 manifest；美术侧只按这份清单出图 */
export function buildFurnitureManifest(
  catalog: readonly FurnitureDef[] = FURNITURE_CATALOG,
  source: readonly FurnitureArtSource[] = FURNITURE_ART
): FurnitureManifest {
  const sourceById = new Map(source.map((item) => [item.artId, item]));
  const furniture: FurnitureArtEntry[] = [];
  for (const item of catalog) {
    const art = sourceById.get(item.artId);
    if (art) {
      furniture.push(entryFromSource(art));
      continue;
    }
    const paths = furnitureArtPaths(item.artId, item.category);
    const size = item.footprint === 2 ? 88 : 44;
    furniture.push({
      artId: item.artId,
      category: item.category,
      footprint: item.footprint,
      layer: item.layer,
      rot: item.rot,
      size: [size, size],
      box: [0, 0, size, size],
      shadowBox: [0, size * 0.82, size, size],
      pivot: [size / 2, size],
      pivotLocal: [size / 2, size],
      ...paths,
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
    if (entry.footprint !== def.footprint || entry.rot !== def.rot || entry.layer !== def.layer) {
      issues.push(`「${entry.artId}」占格/朝向/层级与内容表不一致`);
    }
    const side = entry.footprint === 2 ? 176 : 88;
    if (entry.pivotLocal[0] !== side / 2 || entry.pivotLocal[1] !== side) {
      issues.push(`「${entry.artId}」pivotLocal 应为 [${side / 2},${side}]`);
    }
    if (entry.size[0] <= 0 || entry.size[1] <= 0) {
      issues.push(`「${entry.artId}」图片尺寸无效`);
    }
    if (!entry.body.includes(entry.artId) || !entry.body.endsWith('@2x.webp')) {
      issues.push(`「${entry.artId}」本体命名不符合 A-12`);
    }
    if (!entry.shadow.includes(`${entry.artId}-shadow`) || !entry.shadow.endsWith('.png')) {
      issues.push(`「${entry.artId}」影子命名不符合 A-12`);
    }
    if (!entry.icon.includes(`${entry.artId}-icon`)) {
      issues.push(`「${entry.artId}」图标命名不符合 A-12`);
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
 * 朝向落到画布变换：旋 180 或水平镜像。
 * P-11 裁定：rot:4 的 90 = 0 的镜像、270 = 180 的镜像；rot:2 只允许 0/180 且不镜像。
 * 镜像轴取 pivotLocal.x，即绕锚点竖线翻转。
 */
export function furnitureOrientation(
  rot: number,
  allowed: 2 | 4
): { rotate: 0 | 180; mirror: boolean } {
  const snapped = ((Math.round(rot / 90) * 90) % 360 + 360) % 360;
  if (allowed === 2) return { rotate: snapped >= 180 ? 180 : 0, mirror: false };
  if (snapped === 90) return { rotate: 0, mirror: true };
  if (snapped === 270) return { rotate: 180, mirror: true };
  return { rotate: snapped === 180 ? 180 : 0, mirror: false };
}

/** 把朝向落到画布：先移到锚点，再决定旋转 180 与水平镜像；镜像轴即 pivot 竖线 */
export function applyFurnitureOrientation(
  g: Pick<CanvasRenderingContext2D, 'translate' | 'rotate' | 'scale'>,
  orientation: { rotate: 0 | 180; mirror: boolean },
  pivotX: number,
  pivotY: number
): void {
  g.translate(pivotX, pivotY);
  if (orientation.rotate !== 0) g.rotate(Math.PI);
  if (orientation.mirror) g.scale(-1, 1);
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

    // 同层内按 cy 从后往前、同 cy 按 artId，保证下方家具压住上方
    const ordered = this.items.slice().sort((a, b) => {
      const defA = FURNITURE_BY_ID.get(a.furnitureId);
      const defB = FURNITURE_BY_ID.get(b.furnitureId);
      const entryA = defA ? MANIFEST_BY_ART.get(defA.artId) : null;
      const entryB = defB ? MANIFEST_BY_ART.get(defB.artId) : null;
      const layerA = entryA?.layer ?? a.layer;
      const layerB = entryB?.layer ?? b.layer;
      if (layerA !== layerB) return layerA - layerB;
      if (a.cy !== b.cy) return a.cy - b.cy;
      return (entryA?.artId ?? '').localeCompare(entryB?.artId ?? '');
    });
    for (const item of ordered) {
      const def = FURNITURE_BY_ID.get(item.furnitureId);
      if (!def) continue;
      const entry = MANIFEST_BY_ART.get(def.artId);
      if (!entry) continue;
      const g = entry.layer === 1 ? frontCtx : backCtx;
      this.paintItem(g, entry, def.tags, layout, item);
    }
    this.key = key;
  }

  private paintItem(
    g: CanvasRenderingContext2D,
    entry: FurnitureArtEntry,
    tags: readonly string[],
    layout: YardLayout,
    item: YardItem
  ): void {
    // 美术按 1 格 = 44 逻辑 px 出图；运行时空格 52/57/64 等比放大
    const scale = layout.cell / 44;
    const fx = layout.left + item.cx * (layout.cell + layout.gap);
    const fy = layout.top + item.cy * (layout.cell + layout.gap);
    const pivotX = fx + (entry.pivotLocal[0] / 2) * scale;
    const pivotY = fy + (entry.pivotLocal[1] / 2) * scale;
    const orient = furnitureOrientation(item.rot, entry.rot);

    g.save();
    applyFurnitureOrientation(g, orient, pivotX, pivotY);

    const shadow = this.image(entry.shadow);
    if (shadow) {
      const sx = ((entry.shadowBox[0] - entry.pivotLocal[0]) / 2) * scale;
      const sy = ((entry.shadowBox[1] - entry.pivotLocal[1]) / 2) * scale;
      const sw = ((entry.shadowBox[2] - entry.shadowBox[0]) / 2) * scale;
      const sh = ((entry.shadowBox[3] - entry.shadowBox[1]) / 2) * scale;
      g.drawImage(shadow, sx, sy, sw, sh);
    } else {
      g.fillStyle = 'rgba(43,42,40,0.14)';
      g.beginPath();
      g.ellipse(0, -layout.cell * 0.04, layout.cell * entry.footprint * 0.4, layout.cell * 0.07, 0, 0, Math.PI * 2);
      g.fill();
    }

    const body = this.image(entry.body);
    if (body) {
      const bx = ((entry.box[0] - entry.pivotLocal[0]) / 2) * scale;
      const by = ((entry.box[1] - entry.pivotLocal[1]) / 2) * scale;
      const bw = (entry.size[0] / 2) * scale;
      const bh = (entry.size[1] / 2) * scale;
      g.drawImage(body, bx, by, bw, bh);
    } else {
      const side = layout.cell * entry.footprint;
      const canvas = this.placeholder(entry, tags);
      g.drawImage(canvas, -side / 2, -side, side, side);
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
      Math.round(entry.size[0])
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

