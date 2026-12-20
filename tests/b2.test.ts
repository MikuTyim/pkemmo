import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVENTURE_TIERS, findTier } from '../src/core/adventure.ts';
import { APP_VERSION } from '../src/core/constants.ts';
import { newSave } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();

function fresh() {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

test('B2-T0：院门口的小径 3 分钟、首日可派、固定木 2 纤维 2', () => {
  const tier = findTier('AD-T0');
  assert.ok(tier);
  assert.equal(tier.minutes, 3);
  assert.equal(tier.unlockLevel, 1);
  assert.equal(tier.eventCount, 0);
  const store = new Store(fresh(), NOW);
  assert.equal(store.canDispatch('AD-T0').ok, true);
  const active = store.dispatchAdventure('AD-T0', store.defaultFood(), NOW, 7);
  assert.ok(active);
  assert.equal(active.returnAt - NOW, 3 * 60 * 1000);
  assert.deepEqual(active.events, []);
  const beforeWood = store.data.inventory.wood ?? 0;
  const beforeFiber = store.data.inventory.fiber ?? 0;
  const pending = store.checkAdventureReturn(NOW + 3 * 60 * 1000);
  assert.ok(pending);
  const claimed = store.claimAdventure(NOW + 3 * 60 * 1000);
  assert.ok(claimed);
  assert.equal((store.data.inventory.wood ?? 0) - beforeWood, 2);
  assert.equal((store.data.inventory.fiber ?? 0) - beforeFiber, 2);
});

test('B2-VS：首日首次手作后 60 秒固定 VS-01 到访', () => {
  const save = fresh();
  save.inventory.wood = 10;
  save.inventory.fiber = 10;
  const store = new Store(save, NOW);
  assert.equal(store.currentVisitor(), null);
  const crafted = store.craftFurniture('FU-02', NOW);
  assert.equal(crafted.ok, true);
  assert.equal(store.data.visitors.welcomeDueAt, NOW + 60_000);
  store.visitorTick(NOW + 59_999, false);
  assert.equal(store.currentVisitor(), null);
  store.visitorTick(NOW + 60_000, false);
  assert.equal(store.currentVisitor()?.id, 'VS-01');
  assert.equal(store.data.visitors.welcomeDone, true);
});

test('B2-ALBUM：人客相册条目不显示来过 0 次', () => {
  const store = new Store(fresh(), NOW);
  store.debugForceVisitor('VS-01', NOW);
  store.takePhoto(NOW);
  assert.equal(store.data.album.entries.length, 1);
  assert.equal(store.albumVisits('VS-01', 'visitor'), 1);
});

test('B2-CLOCK：回拨锁定后一键恢复，不再等真实时间', () => {
  const save = fresh();
  save.lastSeenAt = NOW + 60 * 60 * 1000;
  const store = new Store(save, NOW);
  assert.equal(store.locked, true);
  assert.equal(store.recoverClock(NOW), true);
  assert.equal(store.locked, false);
  assert.equal(store.data.lastSeenAt, NOW);
});

test('B2-VERSION：版本号统一为 V3.2', () => {
  assert.equal(APP_VERSION, 'V3.2');
  assert.deepEqual(
    ADVENTURE_TIERS.map((tier) => tier.id),
    ['AD-T0', 'AD-T1', 'AD-T2', 'AD-T3', 'AD-T4']
  );
});
