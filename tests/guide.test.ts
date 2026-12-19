import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave, type SaveData } from '../src/core/save.ts';
import { TIPS } from '../src/core/strings.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();

function fresh(): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

test('P09-SET-01 新档默认：动效开、引导第 1 步、没有回归提示', () => {
  const data = fresh();
  assert.equal(data.ui.motion, true);
  assert.deepEqual(data.ui.guide, { step: 1, done: false, bought: false, viewed: false });
  assert.deepEqual(data.ui.tips, []);
});

test('P09-SET-01 旧档缺 ui 新字段时补默认值，不换存档 key', () => {
  const data = fresh() as unknown as Record<string, unknown>;
  const ui = { ...(data.ui as Record<string, unknown>) };
  delete ui.motion;
  delete ui.guide;
  delete ui.tips;
  data.ui = ui;
  const parsed = parseSave(data, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.ui.motion, true);
  // 旧档没有引导字段：视为已走完，不能被重置到 G1
  assert.equal(parsed.data.ui.guide.done, true);
  assert.equal(parsed.data.ui.guide.step, 4);
  assert.deepEqual(parsed.data.ui.tips, []);
});

test('P09-RET-02 回归提示最多 3 条，超出截断', () => {
  const data = fresh();
  data.ui.tips = ['TIP-1', 'TIP-2', 'TIP-3', 'TIP-4'];
  const parsed = parseSave(data, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.ui.tips.length, 3);
  assert.equal(TIPS.length, 3);
});

test('P09-SET-02 动效关闭后落档为 false，重新读档保持', () => {
  const data = fresh();
  data.ui.motion = false;
  const parsed = parseSave(data, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.ui.motion, false);
});
