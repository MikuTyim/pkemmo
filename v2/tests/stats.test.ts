import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fpsBuckets,
  fpsFromFrameTimes,
  frameJitter,
  maxOf,
  mean,
  minOf,
  percentile,
} from '../src/core/stats.ts';

test('基础统计', () => {
  assert.equal(mean([1, 2, 3, 4]), 2.5);
  assert.equal(mean([]), 0);
  assert.equal(minOf([5, 2, 9]), 2);
  assert.equal(maxOf([5, 2, 9]), 9);
  assert.equal(percentile([], 0.5), 0);
  assert.equal(percentile([10, 20, 30, 40], 0), 10);
  assert.equal(percentile([10, 20, 30, 40], 1), 40);
  assert.equal(percentile([10, 20, 30, 40], 0.5), 25);
});

test('帧间隔 → 平均 FPS（60fps 的 100 帧）', () => {
  const times = new Array(100).fill(1000 / 60);
  assert.ok(Math.abs(fpsFromFrameTimes(times) - 60) < 1e-6);
  assert.equal(fpsFromFrameTimes([]), 0);
});

test('每秒分桶：稳定 60fps 时每桶 60 帧；卡顿桶被识别为最低值', () => {
  const stamps: number[] = [];
  let t = 1000;
  for (let sec = 0; sec < 3; sec += 1) {
    const frames = sec === 1 ? 20 : 60;
    const step = 1000 / frames;
    for (let i = 0; i < frames; i += 1) {
      stamps.push(t);
      t += step;
    }
    t = 1000 + (sec + 1) * 1000;
  }
  const buckets = fpsBuckets(stamps, 3000);
  assert.equal(buckets.length, 3);
  assert.equal(buckets[0], 60);
  assert.equal(buckets[1], 20);
  assert.equal(minOf(buckets), 20);
});

test('抖动率：均匀帧间隔为 0，波动越大值越大', () => {
  assert.equal(frameJitter([]), 0);
  assert.equal(frameJitter([16, 16, 16]), 0);
  const jittery = frameJitter([8, 24, 8, 24]);
  assert.ok(jittery > 0.4);
});
