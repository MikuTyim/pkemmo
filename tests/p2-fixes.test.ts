import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVENTURE_TIERS, adventureRisk } from '../src/core/adventure.ts';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';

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

test('P09-ADV-01 风险显示与数据表同口径：近郊 0%，不叠加需求惩罚', () => {
  const near = ADVENTURE_TIERS[0];
  assert.equal(near.risk, 0);
  assert.equal(adventureRisk(near), 0);
  for (const tier of ADVENTURE_TIERS) {
    assert.equal(adventureRisk(tier), Math.min(0.4, tier.risk));
  }
});

test('P09-JN-01 朋友留言盖「同行」，首次到访盖「初见」', () => {
  const data = fresh();
  data.visitors.affinity['VS-01'] = 2;
  const store = new Store(data, NOW);
  store.debugForceVisitor('VS-01', NOW);
  const friendEntry = data.journal[data.journal.length - 1];
  assert.ok(friendEntry.id.startsWith('JN-visitor-friend'));
  assert.ok(friendEntry.visitorIds.includes('VS-01'));

  const other = fresh();
  const store2 = new Store(other, NOW);
  store2.debugForceVisitor('VS-03', NOW);
  const firstEntry = other.journal[other.journal.length - 1];
  assert.ok(firstEntry.id.startsWith('JN-visitor-'));
  assert.equal(firstEntry.id.startsWith('JN-visitor-friend'), false);
});

test('P09-JN-02 同一天同一位访客不重复写 arrivalLine', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  store.debugForceVisitor('VS-03', NOW);
  const before = data.journal.length;
  data.visitors.current = null;
  store.debugForceVisitor('VS-03', NOW + 60_000);
  assert.equal(data.journal.length, before);
});
