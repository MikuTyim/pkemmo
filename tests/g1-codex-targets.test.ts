import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODEX_COUNTED_CATEGORIES,
  GAME_DATA,
  codexTarget,
  codexTargets,
  codexTotalTarget,
  sumCodexTargets,
} from '../src/data/index.ts';

test('G1 分母单一来源：三类之和 = 50', () => {
  assert.deepEqual(CODEX_COUNTED_CATEGORIES, ['creatures', 'visitors', 'mementos']);
  assert.equal(sumCodexTargets(), 50);
  assert.equal(codexTotalTarget(), 50);
});

test('G1 常量与内容表一致：契兽 30 / 访客 8 / 纪念 12', () => {
  assert.equal(codexTargets.creatures, GAME_DATA.roster.length);
  assert.equal(codexTargets.visitors, GAME_DATA.visitors.length);
  assert.equal(codexTargets.mementos, GAME_DATA.mementos.length);
  assert.equal(codexTarget(GAME_DATA, 'creatures'), 30);
  assert.equal(codexTarget(GAME_DATA, 'visitors'), 8);
  assert.equal(codexTarget(GAME_DATA, 'mementos'), 12);
});

test('G1 放开家具后总分母仍是 50（家具不进分母）', () => {
  // 家具作为分类可用、有 20 项目标，但不参与总分母
  assert.equal(codexTarget(GAME_DATA, 'furniture'), GAME_DATA.targets.furniture);
  assert.equal(sumCodexTargets({ ...codexTargets, furniture: 24 }), 50);
  assert.equal(codexTotalTarget(), 50);
});

test('G1 改数即红：契兽改 31 时合计变 51', () => {
  assert.equal(sumCodexTargets({ ...codexTargets, creatures: 31 }), 51);
  assert.notEqual(sumCodexTargets({ ...codexTargets, creatures: 31 }), 50);
});
