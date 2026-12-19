import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN_HEIGHT, DESIGN_WIDTH, DPR_MAX, Viewport } from '../src/render/viewport.ts';

const SIZES = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
];

test('四档视口：画布尺寸与归一化坐标都是有限正数', () => {
  const vp = new Viewport();
  for (const size of SIZES) {
    vp.update(size.width, size.height, 2);
    assert.equal(vp.width, size.width);
    assert.equal(vp.height, size.height);
    assert.equal(vp.backingWidth, size.width * 2);
    assert.equal(vp.backingHeight, size.height * 2);
    assert.equal(vp.x(0.5), size.width / 2);
    assert.equal(vp.y(0.5), size.height / 2);
    assert.equal(vp.u(size.width / 2), 0.5);
    assert.equal(vp.v(size.height / 2), 0.5);
    assert.equal(Number.isFinite(vp.px(0.16)), true);
    assert.equal(vp.px(0.16) > 0, true);
  }
});

test('坐标归一化：0–1 与 CSS 像素一一对应，无拉伸系数混用', () => {
  const vp = new Viewport();
  vp.update(390, 844, 2);
  assert.equal(vp.x(0), 0);
  assert.equal(vp.x(1), 390);
  assert.equal(vp.y(1), 844);
  assert.equal(vp.u(0), 0);
  assert.equal(vp.u(390), 1);
  assert.equal(vp.v(844), 1);
  assert.equal(vp.scale, 1);
});

test('安全区：内容区扣除上下安全边距并限制在画布内', () => {
  const vp = new Viewport();
  vp.update(390, 844, 2, { top: 47, right: 0, bottom: 34, left: 0 });
  assert.equal(vp.contentTop, 47);
  assert.equal(vp.contentBottom, 810);
  assert.equal(vp.contentHeight, 763);
  assert.equal(vp.clampY(0), 47);
  assert.equal(vp.clampY(9999), 810);
});

test('DPR 上限 2、下限 1，异常尺寸回退设计基准', () => {
  const vp = new Viewport();
  vp.update(390, 844, 3);
  assert.equal(vp.dpr, DPR_MAX);
  vp.update(390, 844, 0.5);
  assert.equal(vp.dpr, 1);
  vp.update(Number.NaN, -10, Number.NaN);
  assert.equal(vp.width, DESIGN_WIDTH);
  assert.equal(vp.height, DESIGN_HEIGHT);
  assert.equal(vp.dpr, 1);
});

test('设计基准尺寸与方案一致', () => {
  assert.equal(DESIGN_WIDTH, 390);
  assert.equal(DESIGN_HEIGHT, 844);
});
