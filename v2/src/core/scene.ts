// 场景数据与每帧绘制列表构建。
// 关键点：排序、裁剪、遮挡淡化全部在 core 内以纯数据完成，
// 两条渲染路径消费同一份 DrawItem 列表，保证对比口径一致。

import type { DrawItem, Frame, Viewport } from './types.ts';
import {
  HALF_TILE_H,
  UNLOCKED_SIZE,
  GRID_SIZE,
  tileBounds,
  tileDepth,
  tileToWorld,
} from './iso.ts';
import type { Camera } from './camera.ts';
import type { Palette } from './palette.ts';
import { mulberry32, hash2, shuffle, type Rng } from './rng.ts';
import { ACTOR_LAYERS, ACTOR_ANCHOR_X, ACTOR_ANCHOR_Y, ACTOR_SCALE } from './actorGeometry.ts';
import { ActorAnimator, type LayerSample } from './rig.ts';
import { LIMITS, assertSceneLimits } from './limits.ts';

/** 建筑占位精灵的数据契约：宽高与 render/sprites.ts 的作画范围一致 */
export interface BuildingVariant {
  key: string;
  label: string;
  /** 精灵宽（世界像素） */
  w: number;
  /** 精灵高（世界像素） */
  h: number;
  floors: number;
  /** 1 = 木构暖色，0 = 白墙冷色 */
  warmth: number;
}

export const BUILDING_VARIANTS: readonly BuildingVariant[] = [
  { key: 'inn', label: '客栈', w: 96, h: 124, floors: 2, warmth: 0.85 },
  { key: 'shop', label: '杂货铺', w: 80, h: 96, floors: 1, warmth: 0.7 },
  { key: 'stall', label: '摊位', w: 56, h: 62, floors: 1, warmth: 0.55 },
  { key: 'houseA', label: '民居甲', w: 72, h: 84, floors: 1, warmth: 0.35 },
  { key: 'houseB', label: '民居乙', w: 64, h: 76, floors: 1, warmth: 0.45 },
  { key: 'barn', label: '谷仓', w: 84, h: 88, floors: 1, warmth: 0.75 },
  { key: 'tower', label: '鼓楼', w: 64, h: 112, floors: 2, warmth: 0.4 },
  { key: 'shed', label: '柴房', w: 52, h: 58, floors: 1, warmth: 0.6 },
];

/** 同屏建筑 / 契兽数量由 limits 锁定，禁止在此处上调 */
export const BUILDING_COUNT = LIMITS.maxOnscreenBuildings;
export const ACTOR_COUNT = LIMITS.maxOnscreenActors;

/** 地砖变体：0 草、1 深草、2 土路、3 石板 */
export const TILE_VARIANTS = 4;

export interface TileData {
  gx: number;
  gy: number;
  variant: number;
  depth: number;
}

export interface PropData {
  id: number;
  gx: number;
  gy: number;
  variant: number;
  sprite: string;
  w: number;
  h: number;
  depth: number;
}

export interface ActorData {
  id: number;
  gx: number;
  gy: number;
  seed: number;
  scale: number;
  animator: ActorAnimator;
  depth: number;
}

export interface SceneData {
  tiles: TileData[];
  /** 已按深度升序预排 */
  props: PropData[];
  actors: ActorData[];
  unlocked: number;
  grid: number;
}

export function createScene(seed = 20261218): SceneData {
  const rng = mulberry32(seed);
  const tiles: TileData[] = [];
  for (let gy = 0; gy < UNLOCKED_SIZE; gy += 1) {
    for (let gx = 0; gx < UNLOCKED_SIZE; gx += 1) {
      const n = hash2(gx, gy, seed);
      let variant = 0;
      if (n > 0.9) variant = 1;
      else if (n > 0.86) variant = 3;
      tiles.push({ gx, gy, variant, depth: tileDepth(gx, gy) });
    }
  }
  tiles.sort((a, b) => a.depth - b.depth || a.gx - b.gx);

  const actorCells: Array<[number, number]> = [
    [14, 15],
    [10, 18],
    [18, 11],
  ];
  const occupied = new Set<number>();
  for (const [gx, gy] of actorCells) occupied.add(gy * UNLOCKED_SIZE + gx);

  // 60 个建筑位置：确定性打乱后取前 60 个未被角色占用的格子
  const cells: number[] = [];
  for (let i = 0; i < UNLOCKED_SIZE * UNLOCKED_SIZE; i += 1) {
    if (!occupied.has(i)) cells.push(i);
  }
  shuffle(rng, cells);

  const props: PropData[] = [];
  for (let i = 0; i < BUILDING_COUNT; i += 1) {
    const cell = cells[i];
    const gx = cell % UNLOCKED_SIZE;
    const gy = Math.floor(cell / UNLOCKED_SIZE);
    const variant = pickVariant(rng);
    const v = BUILDING_VARIANTS[variant];
    props.push({
      id: i,
      gx,
      gy,
      variant,
      sprite: `bld-${v.key}`,
      w: v.w,
      h: v.h,
      depth: tileDepth(gx, gy) + 1,
    });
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

const MAX_ITEMS = 4096;
const CULL_PAD = 96;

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
  private readonly headBoxes: Array<{ x0: number; y0: number; x1: number; y1: number; depth: number }> =
    [];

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

    for (let i = 0; i < this.scene.tiles.length; i += 1) {
      const t = this.scene.tiles[i];
      const b = tileBounds(t.gx, t.gy);
      if (b.x0 > view.x1 || b.x1 < view.x0 || b.y0 > view.y1 || b.y1 < view.y0) continue;
      this.visibleTiles.push(t);
    }

    for (let i = 0; i < this.scene.props.length; i += 1) {
      const p = this.scene.props[i];
      const c = tileToWorld(p.gx, p.gy);
      const x0 = c.x - p.w / 2;
      const x1 = c.x + p.w / 2;
      const y0 = c.y - p.h;
      const y1 = c.y + HALF_TILE_H;
      if (x0 > view.x1 || x1 < view.x0 || y0 > view.y1 || y1 < view.y0) continue;
      this.visibleProps.push(p);
    }

    const s = ACTOR_SCALE;
    for (let i = 0; i < this.scene.actors.length; i += 1) {
      const a = this.scene.actors[i];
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
    item.hasTint = false;
    item.blend = 'normal';
    item.depth = t.depth;
    item.kind = 'tile';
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
    shadow.scaleX = p.w / 64;
    shadow.scaleY = (p.w * 0.34) / 20;
    shadow.rotation = 0;
    shadow.alpha = palette.shadowAlpha * (faded ? 0.4 : 0.85);
    shadow.hasTint = false;
    shadow.blend = 'normal';
    shadow.depth = p.depth;
    shadow.kind = 'prop';

    const body = this.nextItem();
    body.sprite = p.sprite;
    body.x = c.x;
    body.y = c.y;
    body.scaleX = 1;
    body.scaleY = 1;
    body.rotation = 0;
    body.alpha = faded ? 0.35 : 1;
    body.hasTint = false;
    body.blend = 'normal';
    body.depth = p.depth;
    body.kind = 'prop';
    return faded;
  }

  private emitActor(a: ActorData, nowMs: number, palette: Palette): void {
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

    const samples = a.animator.sample(nowMs);
    for (let i = 0; i < ACTOR_LAYERS.length; i += 1) {
      const spec = ACTOR_LAYERS[i];
      const smp: LayerSample = samples[i];
      const px = c.x + (spec.pivotX - ACTOR_ANCHOR_X) * s;
      const py = c.y + (spec.pivotY - ACTOR_ANCHOR_Y) * s;

      const item = this.nextItem();
      item.sprite = spec.sprite;
      item.x = px + smp.dx * s;
      item.y = py + smp.dy * s;
      item.scaleX = smp.sx * s;
      item.scaleY = smp.sy * s;
      item.rotation = smp.rot;
      item.depth = a.depth + i * 0.002;
      item.kind = 'actor';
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
