// 场景数据与每帧绘制列表构建。
// 关键点：排序、裁剪、遮挡淡化全部在 core 内以纯数据完成，
// 两条渲染路径消费同一份 DrawItem 列表，保证对比口径一致。

import type { DrawItem, Frame, Viewport } from './types.ts';
import {
  HALF_TILE_H,
  HALF_TILE_W,
  UNLOCKED_SIZE,
  GRID_SIZE,
  isUnlocked,
  tileBounds,
  tileDepth,
  tileToWorld,
} from './iso.ts';
import type { DiscernClass } from './discernibility.ts';
import type { Camera } from './camera.ts';
import type { Palette } from './palette.ts';
import { mulberry32, hash2, shuffle, type Rng } from './rng.ts';
import { ACTOR_LAYERS, ACTOR_ANCHOR_X, ACTOR_ANCHOR_Y, ACTOR_SCALE } from './actorGeometry.ts';
import {
  COSTUME_SLOT_ORDER,
  actorDrawSequence,
  type ActorPart,
  type CollarState,
} from './costume.ts';
import { ActorAnimator, type LayerSample } from './rig.ts';
import { LIMITS, assertSceneLimits } from './limits.ts';

/**
 * 建筑占位精灵的数据契约：宽高与 render/sprites.ts 的作画范围一致。
 * fw×fh 为占地格数，决定等距投影宽度（3×3 → 96，3×1 → 64 世界像素）。
 */
export interface BuildingVariant {
  key: string;
  label: string;
  /** 精灵宽（世界像素） */
  w: number;
  /** 精灵高（世界像素） */
  h: number;
  /** 占地宽（格） */
  fw: number;
  /** 占地高（格） */
  fh: number;
  /** 可辨等级；仅 3×3 / 3×1 参与阈值判定 */
  discern: DiscernClass | null;
  floors: number;
  /** 1 = 木构暖色，0 = 白墙冷色 */
  warmth: number;
}

export const BUILDING_VARIANTS: readonly BuildingVariant[] = [
  { key: 'inn', label: '客栈', w: 96, h: 124, fw: 3, fh: 3, discern: '3x3', floors: 2, warmth: 0.85 },
  { key: 'shop', label: '杂货铺', w: 64, h: 96, fw: 2, fh: 2, discern: null, floors: 1, warmth: 0.7 },
  { key: 'stall', label: '长摊', w: 64, h: 62, fw: 3, fh: 1, discern: '3x1', floors: 1, warmth: 0.55 },
  { key: 'houseA', label: '民居甲', w: 64, h: 84, fw: 2, fh: 2, discern: null, floors: 1, warmth: 0.35 },
  { key: 'houseB', label: '民居乙', w: 64, h: 76, fw: 2, fh: 2, discern: null, floors: 1, warmth: 0.45 },
  { key: 'barn', label: '谷仓', w: 80, h: 88, fw: 3, fh: 2, discern: null, floors: 1, warmth: 0.75 },
  { key: 'tower', label: '鼓楼', w: 64, h: 112, fw: 2, fh: 2, discern: null, floors: 2, warmth: 0.4 },
  { key: 'shed', label: '柴房', w: 48, h: 58, fw: 2, fh: 1, discern: null, floors: 1, warmth: 0.6 },
];

/** 同屏建筑 / 契兽数量由 limits 锁定，禁止在此处上调 */
export const BUILDING_COUNT = LIMITS.maxOnscreenBuildings;
export const ACTOR_COUNT = LIMITS.maxOnscreenActors;

/** 地砖变体：0 草、1 深草、2 土路、3 石板、4 水面 */
export const TILE_VARIANTS = 5;

export interface TileData {
  gx: number;
  gy: number;
  variant: number;
  depth: number;
  /** 是否位于解锁区之外：渲染为暗色，仅可看不可建 */
  locked: boolean;
}

export interface PropData {
  id: number;
  /** 占地中心（格，可为 .5） */
  gx: number;
  gy: number;
  /** 占地左上角（格，整数） */
  fx: number;
  fy: number;
  /** 占地格数 */
  fw: number;
  fh: number;
  discern: DiscernClass | null;
  variant: number;
  sprite: string;
  /** 精灵宽/高（世界像素，已含外挑；碰撞仍按 fw×fh） */
  w: number;
  h: number;
  depth: number;
  /** 建筑/景致/基础设施；初始演示场景默认 building */
  kind?: 'building' | 'decor' | 'infra';
  /** 装饰所属美术包；D1 整组关闭按 A-04b 组处理 */
  decorGroup?: 'A-04a' | 'A-04b';
  /** 文字层占位与调试用 */
  label?: string;
  /** 装饰微旋（弧度）；建筑默认 0 */
  rotation?: number;
  /** 镜像；只有精灵翻转，匾额层另行处理 */
  flipX?: boolean;
  /** 施工中 < 1，完成 = 1 */
  alpha?: number;
  /** manifest 的外挑像素，供 QA/渲染核对 */
  overhangPx?: number;
  /** 建造会话 id，用于撤销/施工态回溯 */
  sourceId?: string;
  /** per-state 锚点覆盖（真图裁剪图内像素） */
  ax?: number;
  ay?: number;
  /** 匾额/竖幌层：独立精灵 + 相对锚点偏移，永不随建筑翻转 */
  signSprite?: string;
  signDx?: number;
  signDy?: number;
}

export interface ActorData {
  id: number;
  gx: number;
  gy: number;
  seed: number;
  scale: number;
  animator: ActorAnimator;
  depth: number;
  /** A-05 换装变体（v1–v8）；未指定时由 FrameBuilder 按 id 轮换 */
  costumeVariant?: string;
}

export interface SceneData {
  tiles: TileData[];
  /** 已按深度升序预排 */
  props: PropData[];
  actors: ActorData[];
  unlocked: number;
  grid: number;
}

export function createScene(seed = 20261218, buildingCount = BUILDING_COUNT): SceneData {
  const rng = mulberry32(seed);
  const tiles: TileData[] = [];
  // 60×60 全图都铺地砖：解锁区正常着色，锁区压暗，保证相机边界内不出现画布空白
  for (let gy = 0; gy < GRID_SIZE; gy += 1) {
    for (let gx = 0; gx < GRID_SIZE; gx += 1) {
      const n = hash2(gx, gy, seed);
      let variant = 0;
      if (n > 0.9) variant = 1;
      else if (n > 0.86) variant = 3;
      tiles.push({
        gx,
        gy,
        variant,
        depth: tileDepth(gx, gy),
        locked: !isUnlocked(gx, gy),
      });
    }
  }
  tiles.sort((a, b) => a.depth - b.depth || a.gx - b.gx);

  const actorCells: Array<[number, number]> = [
    [14, 15],
    [10, 18],
    [18, 11],
  ];
  const blocked = new Set<number>();
  for (const [gx, gy] of actorCells) blocked.add(gy * UNLOCKED_SIZE + gx);

  // 60 个建筑位置：确定性打乱后逐个尝试放占地，放不下就跳过该格
  const cells: number[] = [];
  for (let i = 0; i < UNLOCKED_SIZE * UNLOCKED_SIZE; i += 1) {
    if (!blocked.has(i)) cells.push(i);
  }
  shuffle(rng, cells);

  const used = new Set<number>(blocked);
  const props: PropData[] = [];
  for (const cell of cells) {
    if (props.length >= buildingCount) break;
    const fx = cell % UNLOCKED_SIZE;
    const fy = Math.floor(cell / UNLOCKED_SIZE);
    // 前两栋固定为 3×3 客栈与 3×1 长摊，保证可辨阈值一定有实测样本
    const variant = props.length === 0 ? 0 : props.length === 1 ? 2 : pickVariant(rng);
    const v = BUILDING_VARIANTS[variant];
    if (fx + v.fw > UNLOCKED_SIZE || fy + v.fh > UNLOCKED_SIZE) continue;

    let free = true;
    for (let dy = 0; dy < v.fh && free; dy += 1) {
      for (let dx = 0; dx < v.fw; dx += 1) {
        if (used.has((fy + dy) * UNLOCKED_SIZE + fx + dx)) {
          free = false;
          break;
        }
      }
    }
    if (!free) continue;

    for (let dy = 0; dy < v.fh; dy += 1) {
      for (let dx = 0; dx < v.fw; dx += 1) {
        used.add((fy + dy) * UNLOCKED_SIZE + fx + dx);
      }
    }

    const ax = fx + (v.fw - 1) / 2;
    const ay = fy + (v.fh - 1) / 2;
    props.push({
      id: props.length,
      gx: ax,
      gy: ay,
      fx,
      fy,
      fw: v.fw,
      fh: v.fh,
      discern: v.discern,
      variant,
      sprite: `bld-${v.key}`,
      w: v.w,
      h: v.h,
      depth: tileDepth(ax, ay) + 1,
      kind: 'building',
      label: v.label,
      overhangPx: 0,
    });
  }
  if (props.length < buildingCount) {
    throw new Error(`解锁区容纳不下 ${buildingCount} 栋建筑（已放 ${props.length} 栋）`);
  }
  props.sort((a, b) => a.depth - b.depth || a.gx - b.gx);

  const actors: ActorData[] = actorCells.map(([gx, gy], i) => ({
    id: i,
    gx,
    gy,
    seed: seed + i * 977,
    scale: ACTOR_SCALE,
    animator: new ActorAnimator(seed + i * 977, 0),
    depth: tileDepth(gx, gy) + 2,
  }));
  actors.sort((a, b) => a.depth - b.depth);
  // 同深度的角色整体错开一个极小量，保证「深度列表单调不减」这一画家算法前提
  for (let i = 0; i < actors.length; i += 1) actors[i].depth += i * 0.05;

  const scene = { tiles, props, actors, unlocked: UNLOCKED_SIZE, grid: GRID_SIZE };
  assertSceneLimits(scene);
  return scene;
}

function pickVariant(rng: Rng): number {
  // 摊位/民居权重更高，形成村镇密度感
  const r = rng();
  if (r < 0.18) return 0;
  if (r < 0.32) return 1;
  if (r < 0.42) return 2;
  if (r < 0.58) return 3;
  if (r < 0.74) return 4;
  if (r < 0.85) return 5;
  if (r < 0.93) return 6;
  return 7;
}

const MAX_ITEMS = 8192;
const CULL_PAD = 96;
/** 未解锁地块的压暗 tint：保留地砖纹理，但明显区别于可建区，也不是画布空白 */
const LOCKED_TINT = 0x9ba295;

/**
 * 运行时换装状态。enabled=false 时不叠加 R-WEAR，保留 19 层素体路径用于接入前后对比；
 * 19 层 Rig / 几何契约本身不因换装改变。
 */
export interface CostumeRuntimeState {
  enabled: boolean;
  /** 图集 layerOrder；启动时从 costume-atlas@2x.json 读入 */
  layerOrder: readonly string[];
  /** 图集可用变体（v1–v8） */
  variants: readonly string[];
  /** 全局变体覆盖；null = 按角色自身 costumeVariant / id 轮换 */
  variant: string | null;
  collarState: CollarState;
}

const DEFAULT_COSTUME: CostumeRuntimeState = {
  enabled: false,
  layerOrder: COSTUME_SLOT_ORDER,
  variants: [],
  variant: null,
  collarState: 'collarClasp',
};

/** 幽灵预览的绘制项：不参与地图深度归并，统一压在最上层 */
export interface GhostItem {
  sprite: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  alpha: number;
  tint: number;
  hasTint: boolean;
  blend: 'normal' | 'add';
  /** per-state 锚点覆盖（真图四态 pivot 不同） */
  ax?: number;
  ay?: number;
}

/**
 * 同屏全身角色预算（G-01 §5.5）：客人优先占位，居民按 id 升序让位。
 * staying 客人不进列表；返回按深度升序（同深度按 id 升序）的可见角色。
 */
export function selectActorBudget(
  residents: readonly ActorData[],
  guests: readonly ActorData[],
  max = LIMITS.maxOnscreenActors,
): ActorData[] {
  const visibleGuests = guests.slice(0, max);
  const quota = Math.max(0, max - visibleGuests.length);
  const keepResidents = [...residents].sort((a, b) => a.id - b.id).slice(0, quota);
  return [...visibleGuests, ...keepResidents].sort((a, b) => a.depth - b.depth || a.id - b.id);
}

/**
 * 每帧构建绘制列表：
 * 1) 视锥裁剪（地砖 / 建筑 / 角色按世界包围盒剔除）
 * 2) 深度归并（tiles / props / actors 三路有序归并，无需每帧排序）
 * 3) 遮挡淡化（挡住角色头部的建筑降到 0.35 α）
 */
export class FrameBuilder {
  readonly scene: SceneData;
  private readonly items: DrawItem[] = [];
  private count = 0;
  private readonly frame: Frame;
  private readonly visibleTiles: TileData[] = [];
  private readonly visibleProps: PropData[] = [];
  private readonly visibleActors: ActorData[] = [];
  private ghost: readonly GhostItem[] = [];
  /** G-01 客人渲染列表：与居民共享同屏预算，不写入 scene.actors */
  private guestActors: readonly ActorData[] = [];
  /** 上一帧实际发出的客人角色数（验收 I4 取证用） */
  lastGuestEmitted = 0;
  private readonly headBoxes: Array<{ x0: number; y0: number; x1: number; y1: number; depth: number }> =
    [];
  private costume: CostumeRuntimeState = {
    ...DEFAULT_COSTUME,
    layerOrder: [...COSTUME_SLOT_ORDER],
    variants: [],
  };
  private readonly sequenceCache = new Map<CollarState, ActorPart[]>();
  private bodyOnlySequence: ActorPart[] | null = null;
  private decorGroupVisible = true;

  constructor(scene: SceneData) {
    this.scene = scene;
    this.frame = {
      items: this.items,
      count: 0,
      stats: {
        tilesTotal: scene.tiles.length,
        tilesVisible: 0,
        propsTotal: scene.props.length,
        propsVisible: 0,
        actorsTotal: scene.actors.length,
        items: 0,
        fadedProps: 0,
      },
    };
  }

  /** 幽灵预览：BuildSession 只在光标/朝向变化时重设，不每帧新建 */
  setGhost(items: readonly GhostItem[]): void {
    this.ghost = items;
  }

  /**
   * G-01 客人角色：每帧由 main 同步（含小数坐标与深度）。
   * 不 append 进 scene.actors，避免突破 LIMITS.maxOnscreenActors。
   */
  setGuestActors(actors: readonly ActorData[]): void {
    this.guestActors = actors;
  }

  /** 换装接入：layerOrder / variants 由启动阶段从图集 JSON 读入后注入 */
  setCostume(next: Partial<CostumeRuntimeState>): void {
    this.costume = {
      ...this.costume,
      ...next,
      layerOrder: next.layerOrder ? [...next.layerOrder] : this.costume.layerOrder,
      variants: next.variants ? [...next.variants] : this.costume.variants,
    };
    this.sequenceCache.clear();
  }

  setCostumeVariant(variant: string | null): void {
    this.costume = { ...this.costume, variant };
  }

  setCollarState(state: CollarState): void {
    this.costume = { ...this.costume, collarState: state };
  }

  get costumeState(): CostumeRuntimeState {
    return {
      ...this.costume,
      layerOrder: [...this.costume.layerOrder],
      variants: [...this.costume.variants],
    };
  }

  /** D1：A-04b 三十件同属一个 DECOR 组，支持一次性关闭 */
  setDecorGroupVisible(visible: boolean): void {
    this.decorGroupVisible = visible;
  }

  get decorVisible(): boolean {
    return this.decorGroupVisible;
  }

  private drawSequence(): ActorPart[] {
    if (!this.costume.enabled) {
      if (!this.bodyOnlySequence) {
        this.bodyOnlySequence = ACTOR_LAYERS.map((_, index) => ({ kind: 'body', index }));
      }
      return this.bodyOnlySequence;
    }
    const cached = this.sequenceCache.get(this.costume.collarState);
    if (cached) return cached;
    const seq = actorDrawSequence(this.costume.layerOrder, ACTOR_LAYERS, this.costume.collarState);
    this.sequenceCache.set(this.costume.collarState, seq);
    return seq;
  }

  private variantOf(a: ActorData): string {
    if (this.costume.variant) return this.costume.variant;
    if (a.costumeVariant) return a.costumeVariant;
    const list = this.costume.variants;
    return list.length > 0 ? list[a.id % list.length] : 'v1';
  }

  build(camera: Camera, nowMs: number, palette: Palette, viewport: Viewport): Frame {
    const base = camera.viewRect;
    const view = {
      x0: base.x0 - CULL_PAD,
      y0: base.y0 - CULL_PAD,
      x1: base.x1 + CULL_PAD,
      y1: base.y1 + CULL_PAD,
    };
    void viewport;
    this.count = 0;
    this.visibleTiles.length = 0;
    this.visibleProps.length = 0;
    this.visibleActors.length = 0;
    this.headBoxes.length = 0;
    this.lastGuestEmitted = 0;

    for (let i = 0; i < this.scene.tiles.length; i += 1) {
      const t = this.scene.tiles[i];
      const b = tileBounds(t.gx, t.gy);
      if (b.x0 > view.x1 || b.x1 < view.x0 || b.y0 > view.y1 || b.y1 < view.y0) continue;
      this.visibleTiles.push(t);
    }

    for (let i = 0; i < this.scene.props.length; i += 1) {
      const p = this.scene.props[i];
      if (p.decorGroup === 'A-04b' && !this.decorGroupVisible) continue;
      const c = tileToWorld(p.gx, p.gy);
      const x0 = c.x - p.w / 2;
      const x1 = c.x + p.w / 2;
      const y0 = c.y - p.h;
      const y1 = c.y + HALF_TILE_H;
      if (x0 > view.x1 || x1 < view.x0 || y0 > view.y1 || y1 < view.y0) continue;
      this.visibleProps.push(p);
    }

    const s = ACTOR_SCALE;
    // 同屏预算：客人优先、居民按 id 让位；返回已按深度升序（同深度按 id）
    const budget = selectActorBudget(
      this.scene.actors,
      this.guestActors,
      LIMITS.maxOnscreenActors,
    );
    for (let i = 0; i < budget.length; i += 1) {
      const a = budget[i];
      const c = tileToWorld(a.gx, a.gy);
      const halfW = 22 * s;
      const top = c.y - 96 * s;
      if (c.x + halfW < view.x0 || c.x - halfW > view.x1) continue;
      if (c.y + 8 < view.y0 || top > view.y1) continue;
      this.visibleActors.push(a);
      this.headBoxes.push({
        x0: c.x - 20 * s,
        y0: c.y - 92 * s,
        x1: c.x + 20 * s,
        y1: c.y - 8 * s,
        depth: a.depth,
      });
    }

    // 三路归并
    let ti = 0;
    let pi = 0;
    let ai = 0;
    let faded = 0;
    while (ti < this.visibleTiles.length || pi < this.visibleProps.length || ai < this.visibleActors.length) {
      const td = ti < this.visibleTiles.length ? this.visibleTiles[ti].depth : Infinity;
      const pd = pi < this.visibleProps.length ? this.visibleProps[pi].depth : Infinity;
      const ad = ai < this.visibleActors.length ? this.visibleActors[ai].depth : Infinity;

      if (td <= pd && td <= ad) {
        this.emitTile(this.visibleTiles[ti]);
        ti += 1;
      } else if (pd <= ad) {
        if (this.emitProp(this.visibleProps[pi], palette)) faded += 1;
        pi += 1;
      } else {
        this.emitActor(this.visibleActors[ai], nowMs, palette);
        ai += 1;
      }
    }

    const stats = this.frame.stats;
    stats.tilesVisible = this.visibleTiles.length;
    stats.propsVisible = this.visibleProps.length;

    for (let i = 0; i < this.ghost.length; i += 1) {
      const g = this.ghost[i];
      const item = this.nextItem();
      item.sprite = g.sprite;
      item.x = g.x;
      item.y = g.y;
      item.scaleX = g.scaleX;
      item.scaleY = g.scaleY;
      item.rotation = g.rotation;
      item.alpha = g.alpha;
      item.tint = g.tint;
      item.hasTint = g.hasTint;
      item.blend = g.blend;
      item.depth = 1e9;
      item.kind = 'prop';
      item.ax = g.ax;
      item.ay = g.ay;
    }

    stats.items = this.count;
    stats.fadedProps = faded;
    this.frame.count = this.count;
    return this.frame;
  }

  private nextItem(): DrawItem {
    let item = this.items[this.count];
    if (!item) {
      item = {
        sprite: '',
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: 1,
        tint: 0xffffff,
        hasTint: false,
        blend: 'normal',
        depth: 0,
        kind: 'tile',
      };
      this.items[this.count] = item;
    }
    this.count += 1;
    if (this.count > MAX_ITEMS) throw new Error('绘制条目超出对象池容量');
    return item;
  }

  private emitTile(t: TileData): void {
    const c = tileToWorld(t.gx, t.gy);
    const item = this.nextItem();
    item.sprite = `tile-${t.variant}`;
    item.x = c.x;
    item.y = c.y;
    item.scaleX = 1;
    item.scaleY = 1;
    item.rotation = 0;
    item.alpha = 1;
    item.hasTint = t.locked;
    item.tint = t.locked ? LOCKED_TINT : 0xffffff;
    item.blend = 'normal';
    item.depth = t.depth;
    item.kind = 'tile';
    item.ax = undefined;
    item.ay = undefined;
  }

  /** @returns 是否触发遮挡淡化 */
  private emitProp(p: PropData, palette: Palette): boolean {
    const c = tileToWorld(p.gx, p.gy);
    const px0 = c.x - p.w / 2;
    const px1 = c.x + p.w / 2;
    const py0 = c.y - p.h;
    let faded = false;
    for (let i = 0; i < this.headBoxes.length; i += 1) {
      const hb = this.headBoxes[i];
      if (hb.depth >= p.depth) continue;
      if (px0 <= hb.x1 && px1 >= hb.x0 && py0 <= hb.y1 && c.y >= hb.y0) {
        faded = true;
        break;
      }
    }

    const shadow = this.nextItem();
    shadow.sprite = 'shadow';
    shadow.x = c.x;
    shadow.y = c.y + 2;
    shadow.scaleX = ((p.fw + p.fh) * HALF_TILE_W) / 64;
    shadow.scaleY = ((p.fw + p.fh) * HALF_TILE_W * 0.34) / 20;
    shadow.rotation = 0;
    shadow.alpha = palette.shadowAlpha * (faded ? 0.4 : 0.85);
    shadow.hasTint = false;
    shadow.blend = 'normal';
    shadow.depth = p.depth;
    shadow.kind = 'prop';
    shadow.ax = undefined;
    shadow.ay = undefined;

    const body = this.nextItem();
    body.sprite = p.sprite;
    body.x = c.x;
    body.y = c.y;
    body.scaleX = p.flipX ? -1 : 1;
    body.scaleY = 1;
    body.rotation = p.rotation ?? 0;
    body.alpha = (p.alpha ?? 1) * (faded ? 0.35 : 1);
    body.hasTint = false;
    body.blend = 'normal';
    body.depth = p.depth;
    body.kind = 'prop';
    body.ax = p.ax;
    body.ay = p.ay;

    // 匾额/竖幌层：独立精灵，flipX 恒为 1；位置随视觉态重算
    if (p.signSprite) {
      const sign = this.nextItem();
      sign.sprite = p.signSprite;
      sign.x = c.x + (p.signDx ?? 0);
      sign.y = c.y + (p.signDy ?? 0);
      sign.scaleX = 1;
      sign.scaleY = 1;
      sign.rotation = 0;
      sign.alpha = (p.alpha ?? 1) * (faded ? 0.35 : 1);
      sign.hasTint = false;
      sign.blend = 'normal';
      sign.depth = p.depth + 0.02;
      sign.kind = 'prop';
      sign.ax = undefined;
      sign.ay = undefined;
    }
    return faded;
  }

  private emitActor(a: ActorData, nowMs: number, palette: Palette): void {
    if (a.id >= 1000) this.lastGuestEmitted += 1;
    const c = tileToWorld(a.gx, a.gy);
    const s = a.scale;

    const shadow = this.nextItem();
    shadow.sprite = 'shadow';
    shadow.x = c.x;
    shadow.y = c.y + 2;
    shadow.scaleX = (44 * s) / 64;
    shadow.scaleY = (15 * s) / 20;
    shadow.rotation = 0;
    shadow.alpha = palette.shadowAlpha;
    shadow.hasTint = false;
    shadow.blend = 'normal';
    shadow.depth = a.depth;
    shadow.kind = 'actor';
    shadow.ax = undefined;
    shadow.ay = undefined;

    const samples = a.animator.sample(nowMs);
    const seq = this.drawSequence();
    const variant = this.variantOf(a);
    for (let step = 0; step < seq.length; step += 1) {
      const part = seq[step];
      const item = this.nextItem();
      item.depth = a.depth + step * 0.002;
      item.kind = 'actor';
      item.ax = undefined;
      item.ay = undefined;

      if (part.kind === 'wear') {
        // R-WEAR 是独立换装层：只跟随角色根锚点与缩放，不参与 19 层轨道采样
        item.sprite = `${part.slot}_${variant}`;
        item.x = c.x;
        item.y = c.y;
        item.scaleX = s;
        item.scaleY = s;
        item.rotation = 0;
        item.alpha = 1;
        item.hasTint = false;
        item.blend = 'normal';
        continue;
      }

      const spec = ACTOR_LAYERS[part.index];
      const smp: LayerSample = samples[part.index];
      const px = c.x + (spec.pivotX - ACTOR_ANCHOR_X) * s;
      const py = c.y + (spec.pivotY - ACTOR_ANCHOR_Y) * s;

      item.sprite = spec.sprite;
      item.x = px + smp.dx * s;
      item.y = py + smp.dy * s;
      item.scaleX = smp.sx * s;
      item.scaleY = smp.sy * s;
      item.rotation = smp.rot;
      if (spec.role === 'rim') {
        item.alpha = smp.alpha * palette.rimAlpha;
        item.tint = palette.rimLight;
        item.hasTint = true;
        item.blend = 'add';
      } else {
        item.alpha = smp.alpha;
        item.hasTint = false;
        item.blend = 'normal';
      }
    }
  }
}
