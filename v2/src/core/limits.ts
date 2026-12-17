// 规模上限（项目经理裁定：D7 前锁死，两次 60s 基准都达标才允许上调）。
// 这里同时提供运行时断言，避免后续改动悄悄突破上限。

import { GRID_SIZE, UNLOCKED_SIZE } from './iso.ts';
import type { SceneData } from './scene.ts';

export const LIMITS = {
  /** 整张地图格数（边长） */
  gridSize: GRID_SIZE,
  /** 已解锁格数（边长） */
  unlockedSize: UNLOCKED_SIZE,
  /** 同屏建筑上限 */
  maxOnscreenBuildings: 60,
  /** 同屏契兽上限 */
  maxOnscreenActors: 3,
  /** 每只契兽的图层数 */
  layersPerActor: 19,
} as const;

export const LIMIT_SUMMARY = `解锁 ${LIMITS.unlockedSize}×${LIMITS.unlockedSize} · 建筑 ≤ ${LIMITS.maxOnscreenBuildings} · 契兽 ≤ ${LIMITS.maxOnscreenActors}×${LIMITS.layersPerActor} 层`;

export interface SceneLimitsReport {
  tilesTotal: number;
  tilesUnlocked: number;
  props: number;
  actors: number;
  layerItems: number;
  ok: boolean;
  violations: string[];
}

/** 校验场景是否在锁定的规模内（单测与基准启动时都会调用） */
export function checkSceneLimits(scene: SceneData): SceneLimitsReport {
  const violations: string[] = [];
  const maxTiles = LIMITS.gridSize * LIMITS.gridSize;
  const maxUnlockedTiles = LIMITS.unlockedSize * LIMITS.unlockedSize;
  let tilesUnlocked = 0;
  for (let i = 0; i < scene.tiles.length; i += 1) {
    if (!scene.tiles[i].locked) tilesUnlocked += 1;
  }
  if (scene.unlocked > LIMITS.unlockedSize) {
    violations.push(`解锁区域 ${scene.unlocked} > ${LIMITS.unlockedSize}`);
  }
  if (scene.grid > LIMITS.gridSize) {
    violations.push(`地图 ${scene.grid} > ${LIMITS.gridSize}`);
  }
  if (tilesUnlocked > maxUnlockedTiles) {
    violations.push(`解锁区地砖 ${tilesUnlocked} > ${maxUnlockedTiles}`);
  }
  if (scene.tiles.length > maxTiles) {
    violations.push(`地砖 ${scene.tiles.length} > ${maxTiles}`);
  }
  if (scene.props.length > LIMITS.maxOnscreenBuildings) {
    violations.push(`建筑 ${scene.props.length} > ${LIMITS.maxOnscreenBuildings}`);
  }
  if (scene.actors.length > LIMITS.maxOnscreenActors) {
    violations.push(`契兽 ${scene.actors.length} > ${LIMITS.maxOnscreenActors}`);
  }
  return {
    tilesTotal: scene.tiles.length,
    tilesUnlocked,
    props: scene.props.length,
    actors: scene.actors.length,
    layerItems: scene.actors.length * LIMITS.layersPerActor,
    ok: violations.length === 0,
    violations,
  };
}

export function assertSceneLimits(scene: SceneData): void {
  const report = checkSceneLimits(scene);
  if (!report.ok) {
    throw new Error(`场景超出锁定规模：${report.violations.join('；')}`);
  }
}
