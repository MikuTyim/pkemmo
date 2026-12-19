import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultCozy,
  newSave,
  parseSaveText,
  type SaveData,
} from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { dayKey } from '../src/core/time.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import {
  COZY_HOLD_MS,
  COZY_INTERVAL_MS,
  COZY_PER_DAY,
  Showcase,
  cozyScene,
  commitCozy,
  showcaseSlot,
} from '../src/core/showcase.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();
const DAY = 86_400_000;
const TODAY = dayKey(NOW);
const noop = (): void => undefined;

function fresh(): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

function place(save: SaveData, ids: string[]): void {
  save.homestead.placed = ids.map((furnitureId, index) => ({
    id: `p-${index}`,
    furnitureId,
    x: 0.1,
    y: 0.1,
    cx: index,
    cy: 0,
    rot: 0,
    layer: 0,
    color: 0,
  }));
}

test('单槽优先级：morning > visitor > cozy > idle', () => {
  assert.equal(showcaseSlot(true, true, true), 'morning');
  assert.equal(showcaseSlot(false, true, true), 'visitor');
  assert.equal(showcaseSlot(false, false, true), 'cozy');
  assert.equal(showcaseSlot(false, false, false), 'idle');
});

test('4 类互动判定：爬摇椅／照影／让暖位／推落叶 + 通用动作', () => {
  const save = fresh();

  place(save, ['FU-02']);
  const climb = cozyScene(save, false)!;
  assert.equal(climb.kind, 'climb');
  assert.equal(climb.seatY, 0.5);

  place(save, ['FU-18']);
  const reflect = cozyScene(save, false)!;
  assert.equal(reflect.kind, 'reflect');
  assert.equal(reflect.scaleY, -0.55);
  assert.equal(reflect.alpha, 0.18);

  place(save, ['FU-08']);
  assert.equal(cozyScene(save, false)!.kind, 'stand');
  assert.equal(cozyScene(save, true)!.kind, 'yield');

  place(save, ['FU-01']);
  const leaves = cozyScene(save, false)!;
  assert.equal(leaves.kind, 'leaves');
  assert.equal(leaves.leaves, 2);

  // 最近 3 件没有互动件 → 最近 1 件通用动作
  place(save, ['FU-05']);
  const generic = cozyScene(save, false)!;
  assert.equal(generic.kind, 'stand');
  assert.equal(generic.furnitureId, 'FU-05');
});

test('同件每日 1 次，跨 06:00 后可再演', () => {
  const save = fresh();
  place(save, ['FU-01']);
  const scene = cozyScene(save, false)!;
  assert.equal(commitCozy(save, scene), true);
  assert.equal(save.cozy['FU-01'], TODAY);
  assert.equal(cozyScene(save, false), null);

  save.dayKey = dayKey(NOW + DAY);
  assert.equal(cozyScene(save, false)!.kind, 'leaves');
});

test('每日 ≤12 次：当日 cozy 键满 12 后不再出场景', () => {
  const save = fresh();
  for (const row of FURNITURE_CATALOG.slice(0, COZY_PER_DAY)) save.cozy[row.id] = TODAY;
  assert.equal(Object.keys(save.cozy).length, COZY_PER_DAY);
  assert.equal(cozyScene(save, false), null);
});

test('cozy 归一化：缺失/非法键/非法日/≤24 键 + round-trip', () => {
  const base = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  delete base.cozy;
  const missing = parseSaveText(JSON.stringify(base), NOW);
  assert.equal(missing.ok, true);
  if (missing.ok) assert.deepEqual(missing.data.cozy, defaultCozy());

  const bad = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  bad.cozy = { 'FU-01': TODAY, 'FU-99': TODAY, 'FU-02': 'bad', 'FU-03': 3 };
  const badParsed = parseSaveText(JSON.stringify(bad), NOW);
  assert.equal(badParsed.ok, true);
  if (badParsed.ok) assert.deepEqual(badParsed.data.cozy, { 'FU-01': TODAY });

  const many = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  many.cozy = Object.fromEntries(FURNITURE_CATALOG.map((row) => [row.id, TODAY]));
  const manyParsed = parseSaveText(JSON.stringify(many), NOW);
  assert.equal(manyParsed.ok, true);
  if (manyParsed.ok) assert.equal(Object.keys(manyParsed.data.cozy).length, 24);

  const once = parseSaveText(JSON.stringify(many), NOW);
  if (!once.ok) return;
  const twice = parseSaveText(JSON.stringify(once.data), NOW);
  assert.equal(twice.ok, true);
  if (twice.ok) assert.deepEqual(twice.data.cozy, once.data.cozy);
});

test('seatY：4 件座具落表；缺省退化为站立', () => {
  for (const id of ['FU-01', 'FU-02', 'FU-03', 'FU-04']) {
    assert.equal(typeof FURNITURE_CATALOG.find((row) => row.id === id)?.seatY, 'number', id);
  }
  const def = FURNITURE_CATALOG.find((row) => row.id === 'FU-02')!;
  const saved = def.seatY;
  const save = fresh();
  place(save, ['FU-02']);
  delete def.seatY;
  try {
    const fallback = cozyScene(save, false)!;
    assert.equal(fallback.kind, 'stand');
    assert.equal(fallback.seatY, null);
  } finally {
    def.seatY = saved;
  }
});

test('200ms 心跳：单槽保持、间隔触发、零收益、同件不重复', () => {
  let writes = 0;
  const save = fresh();
  place(save, ['FU-01']);
  const store = new Store(save, NOW, noop, () => {
    writes += 1;
  });
  const coins = save.wallet.coins;

  store.tick(NOW);
  assert.equal(store.showcase.slot, 'idle');

  store.tick(NOW + COZY_INTERVAL_MS + 1);
  assert.equal(store.showcase.slot, 'cozy');
  assert.equal(store.showcase.scene?.kind, 'leaves');
  assert.equal(save.cozy['FU-01'], TODAY);
  assert.equal(writes, 1);
  assert.equal(save.wallet.coins, coins);

  store.tick(NOW + COZY_INTERVAL_MS + COZY_HOLD_MS - 1);
  assert.equal(store.showcase.slot, 'cozy');

  store.tick(NOW + COZY_INTERVAL_MS + COZY_HOLD_MS + 1);
  assert.equal(store.showcase.slot, 'idle');

  store.tick(NOW + 2 * COZY_INTERVAL_MS + 2);
  assert.equal(store.showcase.slot, 'idle');
  assert.equal(writes, 1);
});

test('locked：不播不写；visitor / morning 抢占 cozy', () => {
  let writes = 0;
  const save = fresh();
  place(save, ['FU-01']);
  save.lastSeenAt = NOW + 10 * 60 * 1000;
  const locked = new Store(save, NOW, noop, () => {
    writes += 1;
  });
  assert.equal(locked.locked, true);
  locked.tick(NOW);
  assert.equal(locked.showcase.slot, 'idle');
  assert.deepEqual(save.cozy, {});
  assert.equal(writes, 0);

  const beat = new Showcase();
  const data = fresh();
  place(data, ['FU-01']);
  beat.beat(data, NOW, false);
  beat.beat(data, NOW + COZY_INTERVAL_MS + 1, true);
  assert.equal(beat.slot, 'visitor');
  assert.deepEqual(data.cozy, {});
  beat.beat(data, NOW + COZY_INTERVAL_MS + 2, false, true);
  assert.equal(beat.slot, 'morning');
});
