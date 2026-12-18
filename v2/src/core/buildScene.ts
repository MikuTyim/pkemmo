// C-03 建造演示场景：30×30 解锁区里留出一块可建空地，并预置一条路、一段水。
// 与 createScene 的 60 栋基准场景分开，避免 C-02 的基准数据被玩法改动影响。

import type { ActorData, PropData, SceneData, TileData } from './scene.ts';
import {
  GRID_SIZE,
  HALF_TILE_H,
  HALF_TILE_W,
  UNLOCKED_SIZE,
  isUnlocked,
  tileDepth,
  tileToWorld,
} from './iso.ts';
import { ACTOR_SCALE } from './actorGeometry.ts';
import { ActorAnimator } from './rig.ts';
import { findBuildDef } from './buildManifest.ts';
import { defaultOrientation } from './orientation.ts';
import { buildingPropArt } from './propArt.ts';

/** 东西向河道：gy 22..24；桥需要跨过它 */
export const WATER_ROWS = new Set([22, 23, 24]);
/** 主路：gy 14 一整行；入口未连路只提示不阻止 */
export const ROAD_ROW = 14;

export interface BuildScene {
  scene: SceneData;
  /** 水面格 key `gx,gy` */
  water: Set<string>;
  /** 道路格 key `gx,gy` */
  road: Set<string>;
}

const INITIAL: Array<{ defId: string; fx: number; fy: number }> = [
  { defId: 'inn', fx: 2, fy: 2 },
  { defId: 'noodle', fx: 8, fy: 3 },
  { defId: 'field', fx: 13, fy: 3 },
  { defId: 'pen', fx: 18, fy: 4 },
  { defId: 'lamp', fx: 7, fy: 8 },
  { defId: 'tea', fx: 12, fy: 9 },
  { defId: 'granary', fx: 17, fy: 9 },
  { defId: 'wood', fx: 3, fy: 11 },
];

export function createBuildScene(seed = 20261218): BuildScene {
  const water = new Set<string>();
  const road = new Set<string>();
  const tiles: TileData[] = [];
  for (let gy = 0; gy < GRID_SIZE; gy += 1) {
    for (let gx = 0; gx < GRID_SIZE; gx += 1) {
      const locked = !isUnlocked(gx, gy);
      let variant = 0;
      if (!locked && WATER_ROWS.has(gy)) {
        variant = 4;
        water.add(`${gx},${gy}`);
      } else if (!locked && gy === ROAD_ROW) {
        variant = 2;
        road.add(`${gx},${gy}`);
      } else if (locked) {
        variant = 1;
      }
      tiles.push({ gx, gy, variant, depth: tileDepth(gx, gy), locked });
    }
  }
  tiles.sort((a, b) => a.depth - b.depth || a.gx - b.gx);

  const props: PropData[] = [];
  for (const item of INITIAL) {
    const def = findBuildDef(item.defId);
    if (!def) continue;
    const ax = item.fx + (def.fw - 1) / 2;
    const ay = item.fy + (def.fh - 1) / 2;
    const art = buildingPropArt(def, defaultOrientation());
    props.push({
      id: props.length,
      gx: ax,
      gy: ay,
      fx: item.fx,
      fy: item.fy,
      fw: def.fw,
      fh: def.fh,
      discern: def.fw === 3 && def.fh === 3 ? '3x3' : def.fw === 3 && def.fh === 1 ? '3x1' : null,
      variant: 0,
      sprite: art.sprite,
      w: art.w,
      h: art.h,
      depth: tileDepth(ax, ay) + 1,
      kind: 'building',
      label: def.label,
      rotation: 0,
      flipX: false,
      alpha: 1,
      overhangPx: def.overhangPx,
      ax: art.ax,
      ay: art.ay,
      signSprite: art.signSprite,
      signDx: art.signDx,
      signDy: art.signDy,
    });
  }
  props.sort((a, b) => a.depth - b.depth || a.gx - b.gx);

  const actorCells: Array<[number, number]> = [
    [10, 12],
    [16, 12],
    [21, 12],
  ];
  const actorVariants = ['v1', 'v4', 'v6'];
  const actors: ActorData[] = actorCells.map(([gx, gy], i) => ({
    id: i,
    gx,
    gy,
    seed: seed + i * 977,
    scale: ACTOR_SCALE,
    animator: new ActorAnimator(seed + i * 977, 0),
    depth: tileDepth(gx, gy) + 2 + i * 0.05,
    costumeVariant: actorVariants[i % actorVariants.length],
  }));
  actors.sort((a, b) => a.depth - b.depth);

  return {
    scene: { tiles, props, actors, unlocked: UNLOCKED_SIZE, grid: GRID_SIZE },
    water,
    road,
  };
}

/** 水面格中心世界坐标（渲染水纹/调试用） */
export function waterCellWorld(gx: number, gy: number): { x: number; y: number } {
  const c = tileToWorld(gx, gy);
  return { x: c.x, y: c.y + HALF_TILE_H * 0.1 };
}

/** 角色展示名：与网格无关，仅用于面板卡片 */
export const ACTOR_LABELS: readonly string[] = ['居民·阿禾', '居民·小满', '契兽·墨团'];

/** 自由站位的边界：保留 0.25 格内边距，避免贴到解锁区边缘被裁切 */
const ACTOR_MIN = 0.25;
const ACTOR_MAX = UNLOCKED_SIZE - 0.25;

/**
 * 契兽/居民自由站位：保留小数坐标、不做整格/半格吸附，只限制在 30×30 解锁区内。
 * 移动后按深度重排角色数组，保证 FrameBuilder 三路归并仍是有序的。
 */
export function moveActorFree(
  actors: ActorData[],
  id: number,
  gx: number,
  gy: number,
): ActorData | null {
  const actor = actors.find((a) => a.id === id);
  if (!actor) return null;
  actor.gx = Math.min(ACTOR_MAX, Math.max(ACTOR_MIN, gx));
  actor.gy = Math.min(ACTOR_MAX, Math.max(ACTOR_MIN, gy));
  // 先按基础深度归一化再排序，避免反复移动时错位量累加
  for (const a of actors) a.depth = tileDepth(a.gx, a.gy) + 2;
  actors.sort((a, b) => a.depth - b.depth || a.id - b.id);
  for (let i = 0; i < actors.length; i += 1) actors[i].depth += i * 0.05;
  return actor;
}

export { HALF_TILE_W };
