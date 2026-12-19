import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FURNITURE_OWNED_LIMIT,
  INVENTORY_ITEM_MAX,
  INVENTORY_QUOTA_DAILY,
  INVENTORY_QUOTA_MAX,
} from '../src/core/constants.ts';
import {
  defaultInventoryQuota,
  newSave,
  parseSave,
  type SaveData,
} from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { buildOfflinePlan } from '../src/core/adventure.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { dayKey } from '../src/core/time.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();
const TODAY = dayKey(NOW);
const MATERIALS = ['wood', 'fiber', 'dew', 'ore'] as const;

function fresh(options: { lastSeenAt?: number } = {}): SaveData {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  if (options.lastSeenAt !== undefined) save.lastSeenAt = options.lastSeenAt;
  return save;
}

function stock(save: SaveData, amount = 999): SaveData {
  for (const id of MATERIALS) save.inventory[id] = amount;
  return save;
}

function rawOf(save: SaveData): Record<string, unknown> {
  return JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
}

test('G1 24 件家具逐件可合成，扣料与 owned 同时更新', () => {
  const save = stock(fresh());
  const store = new Store(save, NOW, () => undefined);
  const spent: Record<string, number> = {};
  for (const def of FURNITURE_CATALOG) {
    const result = store.craftFurniture(def.id, NOW);
    assert.equal(result.ok, true, def.id);
    for (const cost of def.costs) {
      spent[cost.material] = (spent[cost.material] ?? 0) + cost.amount;
      assert.equal(store.data.inventory[cost.material], 999 - spent[cost.material]);
    }
  }
  assert.equal(store.data.homestead.owned.length, FURNITURE_CATALOG.length);
  assert.equal(new Set(store.data.homestead.owned).size, FURNITURE_CATALOG.length);
});

test('四边界：料不足、已拥有、中途退出、负值都不写半笔', () => {
  // 料不足：缺料清单逐项给出，不落盘
  let writes = 0;
  const poor = fresh();
  const poorStore = new Store(poor, NOW, () => undefined, () => {
    writes += 1;
  });
  poorStore.data.inventory.wood = 1;
  poorStore.data.inventory.fiber = 0;
  const short = poorStore.craftFurniture('FU-01', NOW);
  assert.equal(short.ok, false);
  assert.equal(short.reason, 'materials');
  assert.deepEqual(short.missing, [
    { material: 'wood', amount: 1 },
    { material: 'fiber', amount: 2 },
  ]);
  assert.deepEqual(poorStore.data.homestead.owned, []);
  assert.equal(writes, 0);

  // 已拥有：幂等，不再扣料、不再写档
  const owned = stock(fresh());
  owned.homestead.owned = ['FU-01'];
  const ownedStore = new Store(owned, NOW, () => undefined, () => {
    writes += 1;
  });
  const again = ownedStore.craftFurniture('FU-01', NOW);
  assert.deepEqual(again, { ok: false, id: 'FU-01', reason: 'owned', missing: [] });
  assert.equal(ownedStore.data.inventory.wood, 999);
  assert.equal(writes, 0);

  // 中途退出：扣料与写 owned 必须在同一份落盘快照里，且只落一次
  const snapshots: Array<{ wood: number; owned: string[] }> = [];
  const atomic = stock(fresh());
  const atomicStore = new Store(atomic, NOW, () => undefined, (data) => {
    snapshots.push({ wood: data.inventory.wood, owned: data.homestead.owned.slice() });
  });
  const ok = atomicStore.craftFurniture('FU-01', NOW);
  assert.equal(ok.ok, true);
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].wood, 997);
  assert.deepEqual(snapshots[0].owned, ['FU-01']);

  // 负值：负数库存按 0 处理，不会越扣越多
  const negative = fresh();
  negative.inventory.wood = -5;
  negative.inventory.fiber = 10;
  negative.inventoryQuotaLeft = 12;
  const negativeStore = new Store(negative, NOW, () => undefined, () => {
    writes += 1;
  });
  const neg = negativeStore.craftFurniture('FU-01', NOW);
  assert.equal(neg.ok, false);
  assert.equal(neg.reason, 'materials');
  assert.deepEqual(neg.missing, [{ material: 'wood', amount: 2 }]);
  assert.deepEqual(negativeStore.data.homestead.owned, []);
  assert.equal(writes, 0);
});

test('grantStarter 只在新档空院时赠一次，刷新不双赠', () => {
  const save = fresh();
  const first = new Store(save, NOW, () => undefined);
  assert.equal(first.grantStarter(NOW), true);
  assert.deepEqual(first.data.homestead.owned, ['FU-01']);
  assert.equal(first.grantStarter(NOW), false);

  const reload = new Store(first.data, NOW, () => undefined);
  assert.equal(reload.grantStarter(NOW), false);
  assert.deepEqual(reload.data.homestead.owned, ['FU-01']);

  const oldSave = fresh();
  oldSave.homestead.placed = [
    {
      id: 'A',
      furnitureId: 'FU-02',
      x: 0.1,
      y: 0.1,
      cx: 0,
      cy: 0,
      rot: 0,
      layer: 0,
      color: 0,
    },
  ];
  const oldStore = new Store(oldSave, NOW, () => undefined);
  assert.equal(oldStore.grantStarter(NOW), false);
  assert.deepEqual(oldStore.data.homestead.owned, []);
});

test('owned 归一化：去重、家具表白名单、24 上限', () => {
  const raw = rawOf(fresh());
  raw.homestead = { ver: 2, owned: ['FU-99', 'FU-01', 'FU-01'], placed: [] };
  const parsed = parseSave(raw, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.data.homestead.owned, ['FU-01']);

  const full = rawOf(fresh());
  full.homestead = {
    ver: 2,
    owned: [...FURNITURE_CATALOG.map((item) => item.id), 'FU-01', 'FU-99'],
    placed: [],
  };
  const fullParsed = parseSave(full, NOW);
  assert.equal(fullParsed.ok, true);
  if (!fullParsed.ok) return;
  assert.equal(fullParsed.data.homestead.owned.length, FURNITURE_OWNED_LIMIT);
  assert.equal(new Set(fullParsed.data.homestead.owned).size, FURNITURE_OWNED_LIMIT);
  assert.equal(fullParsed.data.homestead.owned.includes('FU-99'), false);
});

test('inventory 归一化：白名单、负数归零、单种上界', () => {
  const raw = rawOf(fresh());
  raw.inventory = {
    wood: -3,
    fiber: 5000,
    'ing-dew': 2,
    'food-rc-01': 1,
    mystery: 9,
    moss: 0,
    candy: 2,
    jelly: 2,
  };
  const parsed = parseSave(raw, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.inventory.wood, undefined);
  assert.equal(parsed.data.inventory.fiber, INVENTORY_ITEM_MAX);
  assert.equal(parsed.data.inventory['ing-dew'], 2);
  assert.equal(parsed.data.inventory['food-rc-01'], 1);
  assert.equal('mystery' in parsed.data.inventory, false);
  assert.equal(parsed.data.inventory.moss, 0);
});

test('材料配额旧档默认 12/今天，字段越界夹到 0–24', () => {
  assert.deepEqual(defaultInventoryQuota(NOW), {
    left: INVENTORY_QUOTA_DAILY,
    day: TODAY,
  });
  const base = fresh();
  assert.equal(base.inventoryQuotaLeft, INVENTORY_QUOTA_DAILY);
  assert.equal(base.inventoryQuotaDay, TODAY);

  const old = rawOf(fresh());
  delete old.inventoryQuotaLeft;
  delete old.inventoryQuotaDay;
  const oldParsed = parseSave(old, NOW);
  assert.equal(oldParsed.ok, true);
  if (!oldParsed.ok) return;
  assert.equal(oldParsed.data.inventoryQuotaLeft, 12);
  assert.equal(oldParsed.data.inventoryQuotaDay, TODAY);

  const over = rawOf(fresh());
  over.inventoryQuotaLeft = 99;
  over.inventoryQuotaDay = '2026-12-17';
  const overParsed = parseSave(over, NOW);
  assert.equal(overParsed.ok, true);
  if (!overParsed.ok) return;
  assert.equal(overParsed.data.inventoryQuotaLeft, INVENTORY_QUOTA_MAX);
  assert.equal(overParsed.data.inventoryQuotaDay, '2026-12-17');

  const below = rawOf(fresh());
  below.inventoryQuotaLeft = -4;
  below.inventoryQuotaDay = '';
  const belowParsed = parseSave(below, NOW);
  assert.equal(belowParsed.ok, true);
  if (!belowParsed.ok) return;
  assert.equal(belowParsed.data.inventoryQuotaLeft, 0);
  assert.equal(belowParsed.data.inventoryQuotaDay, TODAY);
});

test('配额桶跨日 +12、前拨多天也只 +12、上限 24', () => {
  const save = fresh();
  save.inventoryQuotaLeft = 5;
  save.inventoryQuotaDay = '2026-12-17';
  save.dayKey = '2026-12-17';
  const store = new Store(save, NOW, () => undefined);
  // 构造时已跨日：5 + 12 = 17
  assert.equal(store.data.inventoryQuotaLeft, 17);
  assert.equal(store.data.inventoryQuotaDay, TODAY);

  const cap = fresh();
  cap.inventoryQuotaLeft = 24;
  cap.inventoryQuotaDay = '2026-12-01';
  cap.dayKey = '2026-12-01';
  const capStore = new Store(cap, NOW, () => undefined);
  assert.equal(capStore.data.inventoryQuotaLeft, 24);

  const jump = fresh();
  jump.inventoryQuotaLeft = 3;
  jump.inventoryQuotaDay = '2026-12-01';
  jump.dayKey = '2026-12-01';
  const jumpStore = new Store(jump, NOW, () => undefined);
  assert.equal(jumpStore.data.inventoryQuotaLeft, 15);

  const same = fresh();
  same.inventoryQuotaLeft = 5;
  same.inventoryQuotaDay = TODAY;
  const sameStore = new Store(same, NOW, () => undefined);
  assert.equal(sameStore.rolloverIfNeeded(NOW), false);
  assert.equal(sameStore.data.inventoryQuotaLeft, 5);
});

test('材料统一入口：所有水源共用配额，超桶不发且不产生负数', () => {
  const save = fresh();
  save.inventoryQuotaLeft = 3;
  const store = new Store(save, NOW, () => undefined);
  assert.deepEqual(store.grantMaterials({ wood: 5, mystery: 2, fiber: -1 }), {
    wood: 3,
  });
  assert.equal(store.data.inventory.wood, 3);
  assert.equal(store.data.inventoryQuotaLeft, 0);
  assert.deepEqual(store.grantMaterials({ fiber: 1 }), {});
  assert.equal(store.data.inventory.fiber, undefined);

  const nearFull = fresh();
  nearFull.inventory.wood = INVENTORY_ITEM_MAX - 1;
  nearFull.inventoryQuotaLeft = 5;
  const fullStore = new Store(nearFull, NOW, () => undefined);
  assert.deepEqual(fullStore.grantMaterials({ wood: 5 }), { wood: 1 });
  assert.equal(fullStore.data.inventory.wood, INVENTORY_ITEM_MAX);
  assert.equal(fullStore.data.inventoryQuotaLeft, 4);
});

test('远行领取走配额：材料被截断，食材照常入账', () => {
  const save = fresh();
  save.inventoryQuotaLeft = 2;
  save.adventure.pendingResult = {
    tierId: 'AD-T1',
    dispatchedAt: NOW - 1000,
    returnedAt: NOW,
    base: { materials: 5, ingredients: 0, resonance: 0 },
    bonus: { materials: 0, ingredients: 0, resonance: 0 },
    materialItems: { wood: 5 },
    ingredientItems: { 'ing-dew': 3 },
    rareId: null,
    eventIds: [],
    earlyReturn: false,
    bigSuccess: false,
    recalled: false,
    claimed: false,
  };
  const store = new Store(save, NOW, () => undefined);
  const claimed = store.claimAdventure(NOW);
  assert.ok(claimed);
  assert.deepEqual(claimed?.pending.materialItems, { wood: 2 });
  assert.equal(store.data.inventory.wood, 2);
  assert.equal(store.data.inventory['ing-dew'], 3);
  assert.equal(store.data.inventoryQuotaLeft, 0);
});

test('离线材料：不足 2 小时不发，满 2 小时一次；超桶事件卡照旧', () => {
  const short = buildOfflinePlan(30 * 60 * 1000, 99, NOW);
  assert.deepEqual(short.materials, {});
  assert.equal(short.events.length, 1);
  assert.notEqual(short.events[0].kind, 'material');

  const long = buildOfflinePlan(2 * 3600 * 1000, 99, NOW);
  assert.ok(Object.values(long.materials).reduce((sum, n) => sum + n, 0) >= 1);
  assert.equal(long.events[0].kind, 'material');

  const save = fresh({ lastSeenAt: NOW - 3 * 3600 * 1000 });
  save.inventoryQuotaLeft = 0;
  save.inventoryQuotaDay = TODAY;
  save.offline.lastLeftAt = NOW - 3 * 3600 * 1000;
  for (const id of MATERIALS) save.inventory[id] = 0;
  const store = new Store(save, NOW - 3 * 3600 * 1000, () => undefined);
  const settled = store.settleBoot(NOW - 3 * 3600 * 1000, NOW);
  assert.equal(settled.offline.some((event) => event.kind === 'material'), true);
  for (const id of MATERIALS) assert.equal(store.data.inventory[id], 0);
  assert.equal(store.data.inventoryQuotaLeft, 0);
});

test('locked 时合成、领目标、赠件、发料全部拒绝写入', () => {
  const save = stock(fresh({ lastSeenAt: NOW + 3600 * 1000 }));
  let writes = 0;
  const store = new Store(save, NOW, () => undefined, () => {
    writes += 1;
  });
  assert.equal(store.locked, true);
  const craft = store.craftFurniture('FU-01', NOW);
  assert.deepEqual(craft, { ok: false, id: 'FU-01', reason: 'locked', missing: [] });
  assert.equal(store.grantStarter(NOW), false);
  assert.deepEqual(store.grantMaterials({ wood: 1 }), {});
  store.data.dailyExp = 100;
  assert.equal(store.claimGoal(store.goalCandidates[0], NOW), false);
  assert.equal(store.data.wallet.coins, 60);
  assert.equal(writes, 0);
});
