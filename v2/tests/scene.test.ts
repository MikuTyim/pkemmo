import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../src/core/camera.ts';
import { PALETTES } from '../src/core/palette.ts';
import { FrameBuilder, createScene, type SceneData } from '../src/core/scene.ts';
import { ActorAnimator } from '../src/core/rig.ts';
import { tileDepth } from '../src/core/iso.ts';
import { LOGICAL_H, LOGICAL_W } from '../src/core/types.ts';

function cameraAt(zoom: number, x = 0, y = 240): Camera {
  const cam = new Camera(30);
  cam.setViewport(LOGICAL_W, LOGICAL_H, 2);
  cam.setCenter(x, y);
  cam.setZoom(zoom);
  return cam;
}

test('场景规模：900 块地砖 / 60 个建筑 / 3 只角色', () => {
  const scene = createScene(1);
  assert.equal(scene.tiles.length, 30 * 30);
  assert.equal(scene.props.length, 60);
  assert.equal(scene.actors.length, 3);
  for (const p of scene.props) {
    assert.equal(p.w <= 320 && p.h <= 320, true);
  }
});

test('同一 seed 的场景完全一致，不同 seed 布局不同', () => {
  const a = createScene(7);
  const b = createScene(7);
  const c = createScene(8);
  assert.deepEqual(
    a.props.map((p) => [p.gx, p.gy, p.variant]),
    b.props.map((p) => [p.gx, p.gy, p.variant]),
  );
  assert.notDeepEqual(
    a.props.map((p) => [p.gx, p.gy]),
    c.props.map((p) => [p.gx, p.gy]),
  );
});

test('绘制列表按深度非递减（画家算法前提）', () => {
  const scene = createScene(3);
  const builder = new FrameBuilder(scene);
  const frame = builder.build(cameraAt(1.15), 1000, PALETTES.day, { width: LOGICAL_W, height: LOGICAL_H, dpr: 2 });
  assert.ok(frame.count > 0);
  let prev = -Infinity;
  for (let i = 0; i < frame.count; i += 1) {
    const d = frame.items[i].depth;
    assert.ok(d >= prev - 1e-9, `第 ${i} 项深度回退: ${prev} → ${d}`);
    prev = d;
  }
  assert.equal(frame.stats.tilesTotal, 900);
  assert.equal(frame.stats.propsTotal, 60);
});

test('视锥裁剪：放大后可见地砖显著减少', () => {
  const scene = createScene(3);
  const builder = new FrameBuilder(scene);
  const wideFrame = builder.build(cameraAt(1.15), 1000, PALETTES.day, { width: LOGICAL_W, height: LOGICAL_H, dpr: 2 });
  const wide = { tiles: wideFrame.stats.tilesVisible, items: wideFrame.count };
  const zoomedFrame = builder.build(cameraAt(3.6), 1000, PALETTES.day, { width: LOGICAL_W, height: LOGICAL_H, dpr: 2 });
  const zoomed = { tiles: zoomedFrame.stats.tilesVisible, items: zoomedFrame.count };
  assert.ok(wide.tiles > 0);
  assert.ok(zoomed.tiles < wide.tiles, `${zoomed.tiles} 应小于 ${wide.tiles}`);
  assert.ok(zoomed.items < wide.items, `${zoomed.items} 应小于 ${wide.items}`);
});

test('遮挡淡化：挡住角色头部的建筑降到 0.35 α', () => {
  const scene: SceneData = {
    tiles: [],
    props: [
      {
        id: 0,
        gx: 5,
        gy: 5,
        variant: 0,
        sprite: 'bld-inn',
        w: 96,
        h: 124,
        depth: tileDepth(5, 5) + 1,
      },
    ],
    actors: [
      {
        id: 0,
        gx: 4,
        gy: 4,
        seed: 1,
        scale: 0.85,
        animator: new ActorAnimator(1, 0),
        depth: tileDepth(4, 4) + 2,
      },
    ],
    unlocked: 30,
    grid: 60,
  };
  const builder = new FrameBuilder(scene);
  const frame = builder.build(cameraAt(1.6, 0, 80), 100, PALETTES.night, {
    width: LOGICAL_W,
    height: LOGICAL_H,
    dpr: 2,
  });
  assert.equal(frame.stats.fadedProps, 1);
  let bodyAlpha = -1;
  for (let i = 0; i < frame.count; i += 1) {
    if (frame.items[i].sprite === 'bld-inn') bodyAlpha = frame.items[i].alpha;
  }
  assert.equal(bodyAlpha, 0.35);
});

test('轮廓光层：带 tint、加算混合，透明度受调色板控制', () => {
  const scene = createScene(4);
  const builder = new FrameBuilder(scene);
  const frame = builder.build(cameraAt(2.5), 500, PALETTES.night, {
    width: LOGICAL_W,
    height: LOGICAL_H,
    dpr: 2,
  });
  let rimCount = 0;
  for (let i = 0; i < frame.count; i += 1) {
    const item = frame.items[i];
    if (item.kind === 'actor' && item.blend === 'add') {
      rimCount += 1;
      assert.equal(item.hasTint, true);
      assert.equal(item.tint, PALETTES.night.rimLight);
      assert.ok(item.alpha <= PALETTES.night.rimAlpha + 1e-9);
    }
  }
  assert.equal(rimCount, scene.actors.length * 2, '每只角色应有 2 层轮廓光');
});
