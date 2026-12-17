import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID_SIZE,
  TILE_H,
  TILE_W,
  UNLOCKED_SIZE,
  footprintWidth,
  fullMapWorldBounds,
  isUnlocked,
  mapWorldBounds,
  tileBounds,
  tileDepth,
  tileToWorld,
  worldToTile,
} from '../src/core/iso.ts';

test('等距投影：格子中心可逆', () => {
  for (const [gx, gy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [29, 29],
    [17, 3],
  ]) {
    const w = tileToWorld(gx, gy);
    const back = worldToTile(w.x, w.y);
    assert.ok(Math.abs(back.gx - gx) < 1e-9, `gx ${gx} → ${back.gx}`);
    assert.ok(Math.abs(back.gy - gy) < 1e-9, `gy ${gy} → ${back.gy}`);
  }
});

test('瓦片尺寸与深度键：32×16，深度随 gx+gy 递增', () => {
  assert.equal(TILE_W, 32);
  assert.equal(TILE_H, 16);
  assert.ok(tileDepth(1, 1) > tileDepth(0, 1));
  assert.equal(tileDepth(3, 4), tileDepth(4, 3));
});

test('地砖包围盒尺寸正确且相邻砖无缝拼接', () => {
  const b = tileBounds(5, 7);
  assert.equal(b.x1 - b.x0, TILE_W);
  assert.equal(b.y1 - b.y0, TILE_H);

  const a = tileToWorld(2, 3);
  const right = tileToWorld(3, 3);
  const down = tileToWorld(2, 4);
  assert.equal(right.x - a.x, TILE_W / 2);
  assert.equal(right.y - a.y, TILE_H / 2);
  assert.equal(down.x - a.x, -TILE_W / 2);
  assert.equal(down.y - a.y, TILE_H / 2);
});

test('解锁区域与整图规模', () => {
  assert.equal(UNLOCKED_SIZE, 30);
  assert.equal(GRID_SIZE, 60);
  assert.equal(isUnlocked(0, 0), true);
  assert.equal(isUnlocked(29, 29), true);
  assert.equal(isUnlocked(30, 0), false);

  const bounds = mapWorldBounds();
  assert.equal(bounds.x0, -480);
  assert.equal(bounds.x1, 480);
  assert.equal(bounds.y0, 0);
  assert.equal(bounds.y1, 480);
});

test('整图相机边界精确贴合 60×60 地面外沿', () => {
  const b = fullMapWorldBounds();
  assert.deepEqual(b, { x0: -960, y0: -8, x1: 960, y1: 952 });
  for (const [gx, gy] of [
    [0, 0],
    [59, 0],
    [0, 59],
    [59, 59],
  ]) {
    const t = tileBounds(gx, gy);
    assert.ok(
      t.x0 >= b.x0 && t.x1 <= b.x1 && t.y0 >= b.y0 && t.y1 <= b.y1,
      `角落地砖 ${gx},${gy} 越出相机边界`,
    );
  }
});

test('占地投影宽度：3×3 = 96、3×1 = 64 世界像素', () => {
  assert.equal(footprintWidth(3, 3), 96);
  assert.equal(footprintWidth(3, 1), 64);
  assert.equal(footprintWidth(1, 1), 32);
  assert.ok(Math.abs(footprintWidth(3, 3) * 0.8 - 76.8) < 1e-9);
  assert.ok(Math.abs(footprintWidth(3, 1) * 0.8 - 51.2) < 1e-9);
});
