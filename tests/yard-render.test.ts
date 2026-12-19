import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FURNITURE_MANIFEST,
  cellRect,
  furnitureArtPaths,
  furnitureOrientation,
  applyFurnitureOrientation,
  placeholderColor,
  validateFurnitureManifest,
  yardLayout,
} from '../src/render/yard.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { normalizeRot } from '../src/core/placement.ts';

test('A-12 manifest：24 条与内容表／图纸逐行对应，0 缺 0 多', () => {
  assert.equal(FURNITURE_MANIFEST.furniture.length, 24);
  assert.deepEqual(validateFurnitureManifest(), []);
  assert.deepEqual(
    FURNITURE_MANIFEST.furniture.map((entry) => entry.artId),
    FURNITURE_CATALOG.map((item) => item.artId)
  );
});

test('A-12 尺寸与占格：12 件 1×1、12 件 2×2，box/pivot/shadowBox 齐备', () => {
  const one = FURNITURE_MANIFEST.furniture.filter((entry) => entry.footprint === 1);
  const two = FURNITURE_MANIFEST.furniture.filter((entry) => entry.footprint === 2);
  assert.equal(one.length, 12);
  assert.equal(two.length, 12);
  for (const entry of FURNITURE_MANIFEST.furniture) {
    assert.equal(entry.box.length, 4);
    assert.equal(entry.shadowBox.length, 4);
    assert.equal(entry.pivot.length, 2);
    const side = entry.footprint === 2 ? 176 : 88;
    assert.deepEqual(entry.pivotLocal, [side / 2, side]);
    assert.equal(entry.size[0] > 0 && entry.size[1] > 0, true);
  }
  assert.deepEqual(furnitureArtPaths('fu-01-seat', 'seat'), {
    body: 'art/v3/furniture/seat/fu-01-seat@2x.webp',
    shadow: 'art/v3/furniture/shadow/fu-01-seat-shadow@2x.png',
    icon: 'art/v3/furniture/icon/fu-01-seat-icon.webp',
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

test('P-11 裁定：rot:4 的 90/270 用水平镜像，不再整帧旋转', () => {
  assert.deepEqual(furnitureOrientation(0, 4), { rotate: 0, mirror: false });
  assert.deepEqual(furnitureOrientation(90, 4), { rotate: 0, mirror: true });
  assert.deepEqual(furnitureOrientation(180, 4), { rotate: 180, mirror: false });
  assert.deepEqual(furnitureOrientation(270, 4), { rotate: 180, mirror: true });
  // 负数与超界同样归一
  assert.deepEqual(furnitureOrientation(-90, 4), { rotate: 180, mirror: true });
  assert.deepEqual(furnitureOrientation(450, 4), { rotate: 0, mirror: true });
});

test('P-11 裁定：rot:2 只出 0/180 且禁止镜像', () => {
  for (const rot of [0, 90, 180, 270, -90, 450]) {
    const orient = furnitureOrientation(rot, 2);
    assert.equal(orient.mirror, false);
    assert.equal(orient.rotate === 0 || orient.rotate === 180, true);
  }
  assert.deepEqual(furnitureOrientation(90, 2), { rotate: 0, mirror: false });
  assert.deepEqual(furnitureOrientation(270, 2), { rotate: 180, mirror: false });
});

test('P-11 裁定：镜像轴落在 pivotLocal.x，90 只 translate+scale，不 rotate', () => {
  const calls: string[] = [];
  const ctx = {
    translate: (x: number, y: number) => calls.push(`translate(${x},${y})`),
    rotate: (rad: number) => calls.push(`rotate(${rad.toFixed(3)})`),
    scale: (x: number, y: number) => calls.push(`scale(${x},${y})`),
  };
  applyFurnitureOrientation(ctx, furnitureOrientation(90, 4), 38.5, 69.8);
  assert.deepEqual(calls, ['translate(38.5,69.8)', 'scale(-1,1)']);

  calls.length = 0;
  applyFurnitureOrientation(ctx, furnitureOrientation(270, 4), 38.5, 69.8);
  assert.deepEqual(calls, ['translate(38.5,69.8)', 'rotate(3.142)', 'scale(-1,1)']);

  calls.length = 0;
  applyFurnitureOrientation(ctx, furnitureOrientation(90, 2), 38.5, 69.8);
  assert.deepEqual(calls, ['translate(38.5,69.8)']);
});

test('P-11 裁定：存档仍存 0/90/180/270，rot:4 四向不折算', () => {
  for (const rot of [0, 90, 180, 270]) {
    assert.equal(normalizeRot(rot, 4), rot);
  }
  // rot:2 只收 0/180（旧档 90/270 折回，属于既有归一，不是本轮迁移）
  assert.equal(normalizeRot(90, 2), 0);
  assert.equal(normalizeRot(270, 2), 180);
});
