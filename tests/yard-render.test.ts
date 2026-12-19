import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FURNITURE_ART_SIZE,
  FURNITURE_MANIFEST,
  cellRect,
  furnitureArtPaths,
  placeholderColor,
  validateFurnitureManifest,
  yardLayout,
} from '../src/render/yard.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';

test('A-12 manifest：24 条与内容表／图纸逐行对应，0 缺 0 多', () => {
  assert.equal(FURNITURE_MANIFEST.furniture.length, 24);
  assert.deepEqual(validateFurnitureManifest(), []);
  assert.deepEqual(
    FURNITURE_MANIFEST.furniture.map((entry) => entry.artId),
    FURNITURE_CATALOG.map((item) => item.artId)
  );
});

test('A-12 尺寸：1×1 画布 256，2×2 画布 512', () => {
  const byFootprint = (size: number) =>
    FURNITURE_MANIFEST.furniture.filter((entry) => entry.size === size).length;
  assert.equal(byFootprint(FURNITURE_ART_SIZE[1]), 19);
  assert.equal(byFootprint(FURNITURE_ART_SIZE[2]), 5);
  assert.deepEqual(furnitureArtPaths('fu-01-seat', 'seat'), {
    body: 'art/v3/furniture/seat/fu-01-seat.webp',
    shadow: 'art/v3/furniture/seat/fu-01-seat-shadow.webp',
    icon: 'art/v3/furniture/seat/icon/fu-01-seat.webp',
  });
});

test('A-12 锚点：格矩形按左下角 (cx,cy) 展开，底边中点对齐格下边', () => {
  const layout = yardLayout(360, 600);
  assert.equal(layout.cell, 52);
  assert.equal(layout.left, 12);
  assert.equal(layout.gap, 4);
  assert.equal(layout.width, 52 * 6 + 4 * 5);
  assert.equal(layout.top, 600 - (52 * 6 + 4 * 5));
  const one = cellRect(layout, 0, 0, 1);
  assert.deepEqual(one, { x: 12, y: layout.top, width: 52, height: 52 });
  const two = cellRect(layout, 2, 3, 2);
  assert.equal(two.width, 52 * 2 + 4);
  assert.equal(two.height, 52 * 2 + 4);
  assert.equal(two.x, 12 + 2 * 56);
  assert.equal(two.y, layout.top + 3 * 56);
  // 2×2 右下角仍在 6×6 网格内
  assert.equal(layout.left + 5 * (layout.cell + layout.gap) + layout.cell, layout.left + layout.width);
});

test('A-12 占位：按标签取色，未知标签按 artId 稳定取色', () => {
  assert.equal(placeholderColor('fu-01-seat', ['温暖']), '#D8B07A');
  assert.equal(placeholderColor('fu-10-plant', ['花香', '湿润']), '#D9A7B4');
  const first = placeholderColor('fu-99-plant', []);
  assert.equal(first, placeholderColor('fu-99-plant', []));
  assert.match(first, /^#[0-9A-F]{6}$/i);
});
