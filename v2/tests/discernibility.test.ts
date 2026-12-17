import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCERN_CLASSES,
  countDiscernibleInView,
  evaluateDiscern,
  footprintScreenWidth,
} from '../src/core/discernibility.ts';
import { LayerFade, OVERVIEW_FADE_MS } from '../src/core/layers.ts';
import { Camera } from '../src/core/camera.ts';
import { createScene } from '../src/core/scene.ts';
import { LOGICAL_H, LOGICAL_W } from '../src/core/types.ts';

test('可辨阈值：3×3 76.8 / 3×1 51.2，5% 容差 73.0 / 48.6', () => {
  assert.equal(DISCERN_CLASSES['3x3'].theoryPx, 76.8);
  assert.equal(DISCERN_CLASSES['3x3'].minPx, 73.0);
  assert.equal(DISCERN_CLASSES['3x1'].theoryPx, 51.2);
  assert.equal(DISCERN_CLASSES['3x1'].minPx, 48.6);

  assert.equal(footprintScreenWidth(3, 3, 0.8), 76.8);
  assert.equal(footprintScreenWidth(3, 1, 0.8), 51.2);

  assert.equal(evaluateDiscern('3x3', 76.8).pass, true);
  assert.equal(evaluateDiscern('3x3', 73.0).pass, true);
  assert.equal(evaluateDiscern('3x3', 72.9).pass, false);
  assert.equal(evaluateDiscern('3x1', 51.2).pass, true);
  assert.equal(evaluateDiscern('3x1', 48.6).pass, true);
  assert.equal(evaluateDiscern('3x1', 48.59).pass, false);
});

test('z=0.80 首屏可辨建筑 ≥ 8（390×844 竖屏、默认居中）', () => {
  const cam = new Camera();
  cam.setViewport(LOGICAL_W, LOGICAL_H, 2);
  const scene = createScene(20261218);
  const placements = scene.props.map((p) => ({
    id: p.id,
    gx: p.gx,
    gy: p.gy,
    w: p.w,
    discern: p.discern,
  }));
  const report = countDiscernibleInView(placements, cam.viewRect, cam.zoom);
  assert.equal(report.zoom, 0.8);
  assert.equal(report.ok, true, `可辨 ${report.discernible} < ${report.required}`);
  assert.ok(report.discernible >= 8);
  assert.ok(report.buildings.length >= 8);
  assert.ok(
    report.buildings.every((b) => b.pass),
    '首屏内 3×3 / 3×1 建筑都应达到理论阈值',
  );
});

test('总览交叉淡入：跨 0.55 阈值 150ms 完成，不硬切', () => {
  assert.equal(OVERVIEW_FADE_MS, 150);
  const fade = new LayerFade(0.55);
  fade.update(0.8, 0);
  assert.equal(fade.value, 0);
  assert.equal(fade.normalOpacity, 1);

  fade.update(0.5, 1000);
  assert.ok(fade.value < 1e-9, '刚跨阈值时不应立刻切到总览');
  fade.update(0.5, 1075);
  assert.ok(Math.abs(fade.value - 0.5) < 1e-6, `75ms 应为 0.5，实际 ${fade.value}`);
  fade.update(0.5, 1149);
  assert.ok(fade.value > 0.9 && fade.value < 1);
  fade.update(0.5, 1150);
  assert.equal(fade.value, 1);
  assert.equal(fade.normalOpacity, 0);
  assert.equal(fade.overviewTarget, true);
});

test('总览交叉淡入：中途反向跨越从当前值折返，不跳变', () => {
  const fade = new LayerFade(0.55);
  fade.update(0.5, 0);
  fade.update(0.5, 75);
  assert.ok(Math.abs(fade.value - 0.5) < 1e-6);
  fade.update(0.8, 100);
  assert.ok(Math.abs(fade.value - 0.5) < 1e-6, '反向瞬间保持当前透明度');
  fade.update(0.8, 175);
  assert.ok(Math.abs(fade.value - 0.25) < 1e-6, `反向 75ms 应为 0.25，实际 ${fade.value}`);
  fade.update(0.8, 250);
  assert.equal(fade.value, 0);
  assert.equal(fade.overviewTarget, false);
});
