import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SCENE_GRID_WIDTH,
  SCENE_LAYERS,
  SCENE_STAGE_BOTTOM,
} from '../src/data/scene.ts';

const DIR = new URL('../public/art/v3/scene/', import.meta.url);
const read = (name: string): Buffer => readFileSync(new URL(name, DIR));
const manifest = JSON.parse(read('manifest.json').toString('utf8')) as {
  layers: Array<{ id: string; file: string; canvas: number[]; z: number }>;
};

test('W3 场景 manifest 与运行时表同源：11 件、顺序与裁切一致', () => {
  assert.equal(manifest.layers.length, 11);
  assert.equal(SCENE_LAYERS.length, 11);
  manifest.layers.forEach((row, i) => {
    const layer = SCENE_LAYERS[i];
    assert.equal(layer.id, row.id);
    assert.equal(`art/v3/scene/${layer.file}`, row.file);
    assert.deepEqual([layer.x, layer.y, layer.w, layer.h], row.canvas);
    assert.equal(layer.z, row.z);
  });
});

test('W3 场景位图与 manifest 不超预算', () => {
  let base64 = 0;
  for (const layer of SCENE_LAYERS) {
    base64 += read(layer.file).toString('base64').length + 23;
  }
  const manifestBytes = read('manifest.json').length;
  assert.ok(base64 <= 119_408, `场景 ${base64} B 超 119,408`);
  assert.ok(base64 + manifestBytes <= 119_408, `场景+manifest 超 119,408`);
  assert.ok(manifestBytes <= 7_387, `manifest ${manifestBytes} B 超 7,387`);
});

test('三档脚底误差 ≤2px：场景按网格缩放而非视口拉伸', () => {
  for (const [w, h] of [
    [360, 800],
    [390, 844],
    [430, 932],
  ]) {
    const cell = Math.floor((w - 12 * 2 - 4 * 5) / 6);
    const gridWidth = cell * 6 + 4 * 5;
    const gridBottom = Math.min(h * 0.8, h - w * 0.02);
    const scale = gridWidth / SCENE_GRID_WIDTH;
    const y = gridBottom - Math.round(SCENE_STAGE_BOTTOM * scale);
    const sceneFoot = 599 * scale + y;
    const runtimeFoot = h * 0.71;
    assert.ok(
      Math.abs(sceneFoot - runtimeFoot) <= 2,
      `${w}×${h} 脚底误差 ${(sceneFoot - runtimeFoot).toFixed(2)}px`
    );
  }
});
