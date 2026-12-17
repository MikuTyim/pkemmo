import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTOR_LAYERS, ACTOR_LAYER_COUNT, layerSpec } from '../src/core/actorGeometry.ts';
import { ActorAnimator, blinkEnvelope, buildActorRig, sampleTrack } from '../src/core/rig.ts';

test('角色为 19 层，且层名唯一', () => {
  assert.equal(ACTOR_LAYER_COUNT, 19);
  const names = new Set(ACTOR_LAYERS.map((l) => l.sprite));
  assert.equal(names.size, 19);
  assert.equal(layerSpec('eyeL').role, 'eye');
  assert.equal(layerSpec('rimOuter').role, 'rim');
});

test('每条轨道循环无缝：t 与 t+loop 采样一致', () => {
  const rig = buildActorRig(42);
  for (const track of rig.tracks) {
    const a = sampleTrack(track, 123, { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1 });
    const snapshot = { ...a };
    const b = sampleTrack(track, 123 + track.loopMs, { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1 });
    assert.ok(Math.abs(snapshot.dy - b.dy) < 1e-6, `${track.sprite} dy 不连续`);
    assert.ok(Math.abs(snapshot.sy - b.sy) < 1e-6, `${track.sprite} sy 不连续`);
    assert.ok(Math.abs(snapshot.alpha - b.alpha) < 1e-6, `${track.sprite} alpha 不连续`);
  }
});

test('呼吸：躯干 sy 在周期内出现大于 1 的峰值', () => {
  const rig = buildActorRig(7);
  const torso = rig.tracks.find((t) => t.sprite === 'torso');
  assert.ok(torso);
  const out = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1 };
  let peak = 0;
  for (let t = 0; t < rig.breathMs; t += 16) {
    sampleTrack(torso, t, out);
    if (out.sy > peak) peak = out.sy;
  }
  assert.ok(peak > 1.008, `呼吸峰值过小: ${peak}`);
  assert.ok(peak < 1.05, `呼吸幅度过大: ${peak}`);
});

test('眨眼包络：0 → 1 → 0，且时长为 0 时不触发', () => {
  assert.equal(blinkEnvelope(0, 150), 0);
  assert.ok(blinkEnvelope(75, 150) > 0.95);
  assert.equal(blinkEnvelope(150, 150), 0);
  assert.equal(blinkEnvelope(-1, 150), 0);
  assert.equal(blinkEnvelope(10, 0), 0);
});

test('眨眼会使眼睛层 Y 轴压缩，且 6 秒内至少眨一次', () => {
  const anim = new ActorAnimator(99, 0);
  const samples = anim.sample(0);
  assert.equal(samples.length, 19);

  let blinked = false;
  let minEyeSy = 1;
  for (let t = 0; t <= 6000; t += 10) {
    const s = anim.sample(t);
    const eye = s[ACTOR_LAYERS.findIndex((l) => l.sprite === 'eyeL')];
    if (eye.sy < minEyeSy) minEyeSy = eye.sy;
    if (eye.sy < 0.5) blinked = true;
  }
  assert.ok(blinked, '6 秒内未检测到眨眼');
  assert.ok(minEyeSy > 0.05, '眨眼压缩过度');
});

test('同一 seed 的动画完全可复现，不同 seed 相位不同', () => {
  const a = new ActorAnimator(5, 0).sample(777);
  const b = new ActorAnimator(5, 0).sample(777);
  const c = new ActorAnimator(6, 0).sample(777);
  for (let i = 0; i < a.length; i += 1) {
    assert.equal(a[i].dy, b[i].dy);
    assert.equal(a[i].alpha, b[i].alpha);
  }
  let differs = false;
  for (let i = 0; i < a.length; i += 1) {
    if (Math.abs(a[i].dy - c[i].dy) > 1e-9) differs = true;
  }
  assert.ok(differs, '不同 seed 的待机动画应错峰');
});
