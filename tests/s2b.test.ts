/**
 * S2b · 布置页手作抽屉的客户端链路断言。
 *
 * 只看玩家真会走到的顺序：新档 owned 0 → 引导赠 1 → 手作 2；
 * 以及空态、差料、重复合成与门口包裹配额归零这四条边界。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { dayKey } from '../src/core/time.ts';

const NOW = new Date(2026, 11, 20, 12, 0, 0).getTime();
const TODAY = dayKey(NOW);

function fresh(): SaveData {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  save.lastSeenAt = NOW;
  save.dayKey = TODAY;
  return save;
}

/** 只给手作要用的四样料，不动食物与配额 */
function stock(save: SaveData, amount: number): SaveData {
  for (const id of ['wood', 'fiber', 'dew', 'ore']) save.inventory[id] = amount;
  return save;
}

test('真实新档：owned 0 → 1（引导赠）→ 2（手作），两次都唯一', () => {
  const save = fresh();
  const store = new Store(save, NOW, () => undefined);
  assert.deepEqual(store.data.homestead.owned, []);
  assert.deepEqual(store.data.homestead.placed, []);

  assert.equal(store.grantStarter(NOW), true);
  assert.deepEqual(store.data.homestead.owned, ['FU-01']);
  assert.equal(store.grantStarter(NOW), false);
  assert.equal(store.data.homestead.owned.length, 1);

  stock(store.data, 20);
  const crafted = store.craftFurniture('FU-02', NOW);
  assert.equal(crafted.ok, true);
  assert.deepEqual(store.data.homestead.owned, ['FU-01', 'FU-02']);
  assert.equal(new Set(store.data.homestead.owned).size, 2);
  // 扣料与 owned 同一次落盘：wood 20-5、fiber 20-4
  assert.equal(store.data.inventory.wood, 15);
  assert.equal(store.data.inventory.fiber, 16);
});

test('同一件重复手作：返回 owned，不重复入表也不二次扣料', () => {
  const save = stock(fresh(), 20);
  const store = new Store(save, NOW, () => undefined);
  assert.equal(store.craftFurniture('FU-02', NOW).ok, true);
  const again = store.craftFurniture('FU-02', NOW);
  assert.deepEqual(again, { ok: false, id: 'FU-02', reason: 'owned', missing: [] });
  assert.deepEqual(store.data.homestead.owned, ['FU-02']);
  assert.equal(store.data.inventory.wood, 15);
  assert.equal(store.data.inventory.fiber, 16);
});

test('料不足：给出逐项差额且一件都不扣', () => {
  const save = fresh();
  save.inventory.wood = 1;
  save.inventory.fiber = 0;
  const store = new Store(save, NOW, () => undefined);
  const result = store.craftFurniture('FU-02', NOW);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'materials');
  assert.deepEqual(result.missing, [
    { material: 'wood', amount: 4 },
    { material: 'fiber', amount: 4 },
  ]);
  assert.equal(store.data.inventory.wood, 1);
  assert.deepEqual(store.data.homestead.owned, []);
});

test('空态与配方表：新档 24 件全在可手作页，可手作列表 = 目录 - 已拥有', () => {
  const store = new Store(fresh(), NOW, () => undefined);
  const owned = new Set(store.data.homestead.owned);
  const craftable = FURNITURE_CATALOG.filter((def) => !owned.has(def.id));
  assert.equal(owned.size, 0);
  assert.equal(craftable.length, FURNITURE_CATALOG.length);
  // 每件都有可读材料与正整数用量，差料文案不会出现 undefined
  for (const def of craftable) {
    assert.ok(def.name.length > 0);
    assert.ok(def.costs.length > 0);
    for (const row of def.costs) assert.ok(row.amount > 0);
  }
});

test('门口包裹：配额为 0 时 count 为 0，≠0 时 toast 用真实入账数', () => {
  const save = fresh();
  save.inventoryQuotaLeft = 0;
  save.visitors.doorQueue = [
    { from: 'v-01', itemId: 'wood', dayKey: TODAY },
    { from: 'v-01', itemId: 'fiber', dayKey: TODAY },
  ];
  const store = new Store(save, NOW, () => undefined);
  const empty = store.claimDoorGift(NOW);
  assert.equal(empty?.itemId, 'wood');
  assert.equal(empty?.count, 0);
  assert.equal(store.data.inventory.wood, undefined);
  assert.equal(store.data.visitors.doorQueue.length, 1);

  store.data.inventoryQuotaLeft = 3;
  store.data.inventory.wood = 2;
  const got = store.claimDoorGift(NOW);
  assert.equal(got?.itemId, 'fiber');
  assert.equal(got?.count, 1);
  assert.equal(store.data.inventory.fiber, 1);
  assert.equal(store.data.inventory.wood, 2);
  assert.equal(store.data.inventoryQuotaLeft, 2);
  assert.equal(store.data.visitors.doorQueue.length, 0);
});

test('锁档时手作与赠件都不写', () => {
  const save = stock(fresh(), 20);
  save.lastSeenAt = NOW + 3600 * 1000;
  const store = new Store(save, NOW, () => undefined);
  assert.equal(store.locked, true);
  assert.deepEqual(store.craftFurniture('FU-02', NOW), {
    ok: false,
    id: 'FU-02',
    reason: 'locked',
    missing: [],
  });
  assert.equal(store.grantStarter(NOW), false);
  assert.equal(store.data.inventory.wood, 20);
  assert.deepEqual(store.data.homestead.owned, []);
});
