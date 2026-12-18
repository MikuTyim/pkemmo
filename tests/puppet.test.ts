import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUPPET_ANCHORS,
  PUPPET_LAYER_ORDER,
  PUPPET_LAYER_SLOT,
  createManifestSkeleton,
  validatePuppetManifest,
} from '../src/render/puppet.ts';

test('纸偶层序与方案 §6.3 一致：13 层从背饰到手持', () => {
  assert.deepEqual(
    [...PUPPET_LAYER_ORDER],
    [
      'back',
      'tail',
      'body',
      'bodyWear',
      'belly',
      'pattern',
      'arms',
      'handWear',
      'face',
      'footWear',
      'accessory',
      'headWear',
      'held',
    ]
  );
});

test('锚点与方案一致：脚底中心 (256,480)、脸部 (256,220)、头饰 (256,120)', () => {
  assert.deepEqual(PUPPET_ANCHORS.foot, [256, 480]);
  assert.deepEqual(PUPPET_ANCHORS.face, [256, 220]);
  assert.deepEqual(PUPPET_ANCHORS.headWear, [256, 120]);
  assert.deepEqual(PUPPET_ANCHORS.bodyWear, [256, 300]);
  assert.deepEqual(PUPPET_ANCHORS.handLeft, [150, 330]);
  assert.deepEqual(PUPPET_ANCHORS.handRight, [362, 330]);
  assert.deepEqual(PUPPET_ANCHORS.footLeft, [210, 455]);
  assert.deepEqual(PUPPET_ANCHORS.footRight, [302, 455]);
  assert.deepEqual(PUPPET_ANCHORS.held, [360, 360]);
});

test('manifest 骨架可校验，跨阶段继承可读', () => {
  const stage0 = createManifestSkeleton('bud', 0);
  assert.deepEqual(validatePuppetManifest(stage0), []);
  assert.equal(stage0.inherits, null);
  const stage1 = createManifestSkeleton('crystal', 1);
  assert.equal(stage1.inherits, 'assets/creature/crystal/stage1/manifest.json');
  assert.deepEqual(validatePuppetManifest(stage1), []);
});

test('装扮层与 8 槽位映射：花纹走 pattern，手持归饰品', () => {
  assert.equal(PUPPET_LAYER_SLOT.headWear, 'head');
  assert.equal(PUPPET_LAYER_SLOT.bodyWear, 'body');
  assert.equal(PUPPET_LAYER_SLOT.handWear, 'hand');
  assert.equal(PUPPET_LAYER_SLOT.footWear, 'foot');
  assert.equal(PUPPET_LAYER_SLOT.back, 'back');
  assert.equal(PUPPET_LAYER_SLOT.accessory, 'accessory');
  assert.equal(PUPPET_LAYER_SLOT.pattern, 'pattern');
  assert.equal(PUPPET_LAYER_SLOT.held, 'accessory');
});

test('缺层或缺表情时返回可读错误', () => {
  const manifest = createManifestSkeleton('tide', 2);
  manifest.layers = manifest.layers.filter((layer) => layer.id !== 'face');
  manifest.expressions = [];
  const issues = validatePuppetManifest(manifest);
  assert.equal(issues.some((text) => text.includes('层数应为')), true);
  assert.equal(issues.some((text) => text.includes('缺少表情')), true);
});
