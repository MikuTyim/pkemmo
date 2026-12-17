import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, checkSceneLimits, assertSceneLimits, LIMIT_SUMMARY } from '../src/core/limits.ts';
import { createScene, type SceneData } from '../src/core/scene.ts';
import { ActorAnimator } from '../src/core/rig.ts';
import { tileDepth } from '../src/core/iso.ts';

function actor(id: number, gx: number, gy: number) {
  return {
    id,
    gx,
    gy,
    seed: id + 1,
    scale: 0.85,
    animator: new ActorAnimator(id + 1, 0),
    depth: tileDepth(gx, gy) + 2,
  };
}

test('规模上限锁定：30×30 / 建筑 60 / 契兽 3', () => {
  assert.equal(LIMITS.unlockedSize, 30);
  assert.equal(LIMITS.gridSize, 60);
  assert.equal(LIMITS.maxOnscreenBuildings, 60);
  assert.equal(LIMITS.maxOnscreenActors, 3);
  assert.equal(LIMITS.layersPerActor, 19);
  assert.equal(LIMIT_SUMMARY, '解锁 30×30 · 建筑 ≤ 60 · 契兽 ≤ 3×19 层');
});

test('默认场景恰好顶满上限且校验通过', () => {
  const scene = createScene(20261218);
  const report = checkSceneLimits(scene);
  assert.equal(report.ok, true, report.violations.join('；'));
  assert.equal(report.tilesTotal, 60 * 60);
  assert.equal(report.tilesUnlocked, 30 * 30);
  assert.equal(report.props, 60);
  assert.equal(report.actors, 3);
  assert.equal(report.layerItems, 57);
  assertSceneLimits(scene);
});

test('超出上限会被断言拦下（建筑 > 60）', () => {
  const base = createScene(7);
  const overProps: SceneData = {
    ...base,
    props: [...base.props, { ...base.props[0], id: 999 }],
  };
  const report = checkSceneLimits(overProps);
  assert.equal(report.ok, false);
  assert.match(report.violations.join('；'), /建筑 61 > 60/);
  assert.throws(() => assertSceneLimits(overProps), /场景超出锁定规模/);
});

test('超出上限会被断言拦下（契兽 > 3 / 解锁区域 > 30）', () => {
  const base = createScene(7);
  const overActors: SceneData = {
    ...base,
    actors: [...base.actors, actor(99, 2, 2)],
  };
  assert.equal(checkSceneLimits(overActors).ok, false);

  const overUnlocked: SceneData = { ...base, unlocked: 31 };
  const report = checkSceneLimits(overUnlocked);
  assert.equal(report.ok, false);
  assert.match(report.violations.join('；'), /解锁区域 31 > 30/);
});
