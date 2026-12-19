import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COINS_ACHIEVEMENT,
  COINS_GOAL_REWARD,
  COINS_INITIAL,
  COINS_JOURNAL_REWARD,
  COINS_VISITOR_FIRST,
  COINS_VISITOR_FRIEND,
  FEED_DAILY_LIMIT,
} from '../src/core/constants.ts';
import { newSave } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();

function makeStore(): Store {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  return new Store(save, NOW, () => undefined);
}

test('新档绒币 60，领取每日目标后 +30', () => {
  assert.equal(COINS_INITIAL, 60);
  assert.equal(COINS_GOAL_REWARD, 30);
  assert.equal(COINS_JOURNAL_REWARD, 5);
  assert.equal(COINS_VISITOR_FIRST, 10);
  assert.equal(COINS_VISITOR_FRIEND, 10);
  assert.equal(COINS_ACHIEVEMENT, 20);
  const store = makeStore();
  assert.equal(store.data.wallet.coins, COINS_INITIAL);
  store.data.dailyExp = 100;
  const id = store.goalCandidates[0];
  assert.equal(store.claimGoal(id, NOW), true);
  assert.equal(store.data.wallet.coins, COINS_INITIAL + COINS_GOAL_REWARD);
  assert.equal(store.data.wallet.earnedTotal, COINS_INITIAL + COINS_GOAL_REWARD);
  assert.deepEqual(store.data.collection, [id]);
  assert.deepEqual(store.data.codex.mementos, [id]);
  assert.equal(store.claimGoal(id, NOW), false);
});

test('进食次数与食物库存限制；饱食 100 仍可喂食（P-07）', () => {
  const store = makeStore();
  assert.deepEqual(store.canAct('study', NOW), { ok: true });
  store.data.feedCount = FEED_DAILY_LIMIT;
  assert.deepEqual(store.canAct('feed', NOW), { ok: false, reason: 'feedLimit' });
  store.data.feedCount = 0;
  store.data.creature.needs.fullness = 100;
  assert.deepEqual(store.canAct('feed', NOW), { ok: true });
  for (const id of ['moss', 'candy', 'jelly']) store.data.inventory[id] = 0;
  assert.deepEqual(store.canAct('feed', NOW), { ok: false, reason: 'noFood' });
  assert.deepEqual(store.canAct('play', NOW), { ok: true });
});

test('跨天只重置日常字段，不重置需求与属性', () => {
  const store = makeStore();
  store.data.dayKey = '2026-12-17';
  store.data.feedCount = 2;
  store.data.dailyExp = 88;
  store.data.creature.needs.mood = 77;
  store.data.stats.wit = 33;
  assert.equal(store.rolloverIfNeeded(NOW), true);
  assert.equal(store.data.dayKey, '2026-12-18');
  assert.equal(store.data.feedCount, 0);
  assert.equal(store.data.dailyExp, 0);
  assert.equal(store.data.creature.needs.mood, 77);
  assert.equal(store.data.stats.wit, 33);
});

test('时间回拨时进入锁定，动作不可用', () => {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW + 3_600_000,
  });
  const store = new Store(save, NOW, () => undefined);
  assert.equal(store.locked, true);
  assert.deepEqual(store.canAct('study', NOW), { ok: false, reason: 'locked' });
});

test('冷启动回拨：persist／settleBoot 不写低 lastSeenAt，锁定期不判', () => {
  const seen = NOW;
  const rolled = seen - 24 * 3_600_000;
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: seen,
  });
  const writes: Array<{ at: number; lastSeenAt: number }> = [];
  const store = new Store(save, rolled, (data, at) => {
    writes.push({ at, lastSeenAt: data.lastSeenAt });
  });
  assert.equal(store.locked, true);

  // 回拨期间页隐藏／关键时点落盘：不得把水位写低
  store.persist(rolled + 1_000);
  store.persistImmediate(rolled + 2_000);
  assert.equal(store.data.lastSeenAt, seen);
  assert.equal(writes.at(-1)?.lastSeenAt, seen);

  // 冷启动结算：锁定期间返回空、不判、不动 missStreak
  const miss = store.data.beast.missStreak;
  const settled = store.settleBoot(seen, rolled + 2_000);
  assert.equal(settled.adventure, null);
  assert.deepEqual(settled.offline, []);
  assert.deepEqual(settled.slices, { totalMs: 0, adventureMs: 0, idleMs: 0 });
  assert.equal(store.locked, true);
  assert.equal(store.beastTick(rolled + 2_000, true), false);
  assert.equal(store.data.beast.missStreak, miss);
  assert.equal(store.data.lastSeenAt, seen);

  // 时间恢复后解锁，水位只前进不后退
  store.tick(seen + 1_000);
  assert.equal(store.locked, false);
  assert.equal(store.data.lastSeenAt, seen + 1_000);

  // 容差内回拨（未锁定）：settleBoot 同样不把水位写低
  const save2 = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: seen,
  });
  const store2 = new Store(save2, seen - 60_000, () => undefined);
  assert.equal(store2.locked, false);
  const settled2 = store2.settleBoot(seen, seen - 60_000);
  assert.deepEqual(settled2.offline, []);
  assert.equal(store2.data.lastSeenAt, seen);
});

test('运行中回拨：锁定期间 persist 不覆写 lastSeenAt，恢复后横幅收起', () => {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  const writes: Array<{ at: number; lastSeenAt: number }> = [];
  const record = (data: typeof save, at: number): void => {
    writes.push({ at, lastSeenAt: data.lastSeenAt });
  };
  const store = new Store(save, NOW, record, record);
  assert.equal(store.locked, false);

  const rolled = NOW - 24 * 3_600_000;
  store.tick(rolled);
  assert.equal(store.locked, true);

  store.persist(rolled + 1_000);
  store.persistImmediate(rolled + 2_000);
  assert.equal(store.data.lastSeenAt, NOW);
  assert.equal(writes.at(-1)?.lastSeenAt, NOW);

  const miss = store.data.beast.missStreak;
  assert.equal(store.beastTick(rolled + 2_000, true), false);
  assert.equal(store.data.beast.missStreak, miss);
  store.tick(rolled + 3_000);
  assert.equal(store.locked, true);
  assert.equal(store.data.lastSeenAt, NOW);

  // 时间恢复：横幅条件（locked）收起，水位前进
  store.tick(NOW + 6_000);
  assert.equal(store.locked, false);
  assert.equal(store.data.lastSeenAt, NOW + 6_000);
});
