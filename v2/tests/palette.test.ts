import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PALETTES,
  lerpColor,
  lerpPalette,
  quantizeColor,
  samplePalette,
  type TimeState,
} from '../src/core/palette.ts';

test('三态调色板齐备且数值合法', () => {
  for (const key of ['dawn', 'day', 'night'] as const) {
    const p = PALETTES[key];
    for (const v of [p.skyTop, p.skyBottom, p.ambientColor, p.glowColor, p.rimLight]) {
      assert.ok(v >= 0 && v <= 0xffffff, `${key} 颜色越界: ${v}`);
    }
    for (const a of [p.ambientAlpha, p.glowAlpha, p.rimAlpha, p.shadowAlpha]) {
      assert.ok(a >= 0 && a <= 1, `${key} 透明度越界: ${a}`);
    }
  }
});

test('颜色插值端点精确', () => {
  assert.equal(lerpColor(0x102030, 0x405060, 0), 0x102030);
  assert.equal(lerpColor(0x102030, 0x405060, 1), 0x405060);
  assert.equal(lerpColor(0x000000, 0xffffff, 0.5), 0x808080);
});

test('调色板插值：t=0 与 t=1 分别等于两端', () => {
  const a = PALETTES.dawn;
  const b = PALETTES.night;
  assert.deepEqual(lerpPalette(a, b, 0), a);
  assert.deepEqual(lerpPalette(a, b, 1), b);
  const mid = lerpPalette(a, b, 0.5);
  assert.ok(mid.ambientAlpha > a.ambientAlpha && mid.ambientAlpha < b.ambientAlpha);
});

test('昼夜切换完成后直接返回目标调色板', () => {
  const state: TimeState = { from: 'dawn', to: 'night', mix: 1, startedAt: 0, durationMs: 450 };
  assert.equal(samplePalette(state), PALETTES.night);
});

test('tint 量化：同色系落在相同的 16 级台阶', () => {
  assert.equal(quantizeColor(0x123456, 16), quantizeColor(0x143456, 16));
  assert.notEqual(quantizeColor(0x00ff00, 16), quantizeColor(0x00f000, 16));
  for (const c of [0x000000, 0xffffff, 0xff8800, 0x9fc6ff]) {
    const q = quantizeColor(c, 16);
    assert.equal(q & 0xff, quantizeColor(q, 16) & 0xff);
    assert.ok(q >= 0 && q <= 0xffffff);
  }
});
