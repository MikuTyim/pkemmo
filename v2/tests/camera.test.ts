import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Camera,
  DEFAULT_ZOOM,
  MAX_ZOOM,
  OVERVIEW_THRESHOLD,
  OVERVIEW_ZOOM,
} from '../src/core/camera.ts';
import { LOGICAL_H, LOGICAL_W } from '../src/core/types.ts';
import { fullMapWorldBounds } from '../src/core/iso.ts';

function makeCamera(): Camera {
  const cam = new Camera();
  cam.setViewport(LOGICAL_W, LOGICAL_H, 2);
  return cam;
}

test('相机默认 z=0.80，限幅 [0.40, 1.40]，0.55 以下为只读总览', () => {
  const cam = makeCamera();
  assert.equal(cam.zoom, DEFAULT_ZOOM);
  assert.equal(cam.zoom, 0.8);
  assert.equal(cam.isOverview, false);
  assert.equal(cam.canPlace, true);

  cam.setZoom(0.1);
  assert.equal(cam.zoom, OVERVIEW_ZOOM);
  assert.equal(cam.isOverview, true);
  assert.equal(cam.canPlace, false);

  cam.setZoom(9);
  assert.equal(cam.zoom, MAX_ZOOM);

  cam.setZoom(OVERVIEW_THRESHOLD);
  assert.equal(cam.isOverview, false, 'z=0.55 仍属可操作区间');
  cam.setZoom(0.549);
  assert.equal(cam.isOverview, true);
});

test('相机边界：四档 z × 四方向推极限都不露画布空白', () => {
  const cam = makeCamera();
  const b = cam.bounds;
  assert.deepEqual(b, fullMapWorldBounds());
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  const pushes: Array<[string, number, number]> = [
    ['left', b.x0 - 1e6, cy],
    ['right', b.x1 + 1e6, cy],
    ['top', cx, b.y0 - 1e6],
    ['bottom', cx, b.y1 + 1e6],
  ];
  for (const zoom of [0.4, 0.55, 0.8, 1.4]) {
    cam.setZoom(zoom);
    for (const [corner, x, y] of pushes) {
      cam.setCenter(x, y);
      const cov = cam.coverage();
      assert.equal(cov.ok, true, `z=${zoom} ${corner} 越界: ${JSON.stringify(cov)}`);
      assert.notEqual(cov.horizontal, 'overflow');
      assert.notEqual(cov.vertical, 'overflow');
    }
  }
});

test('双击回中：平滑回到全图中心与 0.80', () => {
  const cam = makeCamera();
  cam.setZoom(0.4);
  cam.setCenter(500, 100);
  cam.reset(1000);
  assert.equal(cam.animating, true);
  cam.advance(1000);
  assert.ok(cam.zoom >= 0.4);
  cam.advance(1130);
  assert.ok(cam.zoom > 0.4 && cam.zoom < 0.8, `中途 z=${cam.zoom}`);
  assert.equal(cam.advance(1260), false);
  assert.ok(Math.abs(cam.zoom - 0.8) < 1e-9);
  assert.ok(Math.abs(cam.x - 0) < 1e-9);
  assert.ok(Math.abs(cam.y - 472) < 1e-9);
});

test('建造入口：总览态平滑 zoom 回 0.80，期间不跳变', () => {
  const cam = makeCamera();
  cam.setZoom(0.4);
  cam.moveZoomTo(DEFAULT_ZOOM, 0, 300);
  cam.advance(0);
  assert.ok(cam.isOverview);
  cam.advance(150);
  assert.ok(cam.zoom > 0.4 && cam.zoom < 0.8, `中途 z=${cam.zoom}`);
  assert.equal(cam.advance(300), false);
  assert.ok(Math.abs(cam.zoom - 0.8) < 1e-9);
  assert.equal(cam.isOverview, false);
});

test('双指缩放锚点：缩放前后锚点世界坐标不变，且不越限', () => {
  const cam = makeCamera();
  const before = cam.screenToWorld(120, 300);
  cam.zoomAtScreen(1.75, 120, 300);
  const after = cam.screenToWorld(120, 300);
  assert.ok(Math.abs(cam.zoom - 1.4) < 1e-9);
  assert.ok(Math.abs(before.x - after.x) < 1e-6);
  assert.ok(Math.abs(before.y - after.y) < 1e-6);

  cam.zoomAtScreen(0.01, 195, 422);
  assert.equal(cam.zoom, OVERVIEW_ZOOM);
  cam.zoomAtScreen(100, 195, 422);
  assert.equal(cam.zoom, MAX_ZOOM);
});
