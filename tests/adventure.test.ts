import test from 'node:test';
import assert from 'node:assert/strict';
import { TOUCH_DAILY_LIMIT } from '../src/core/constants.ts';
import { computeOfflineSlices, findTier, tierDurationMs } from '../src/core/adventure.ts';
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

test('摸头每日 3 次：前 3 次加心情/羁绊，第 4 次数值为 0', () => {
  const store = makeStore();
  const moodBefore = store.data.creature.needs.mood;
  const bondBefore = store.data.creature.bond;
  for (let i = 0; i < TOUCH_DAILY_LIMIT.head; i += 1) {
    store.touch('head', NOW + i * 6000);
  }
  assert.equal(store.data.touch.counts.head, 3);
  assert.equal(store.data.creature.needs.mood, moodBefore + 6);
  assert.equal(store.data.creature.bond, bondBefore + 3);
  const fourth = store.touch('head', NOW + 30000);
  assert.equal(fourth.applied, false);
  assert.equal(fourth.reason, 'exhausted');
  assert.equal(fourth.mood, 0);
  assert.equal(fourth.bond, 0);
  assert.equal(store.data.touch.counts.head, 3);
});

test('软冷却：6 秒内再摸只出冷却台词，数值不增加且不刷新冷却', () => {
  const store = makeStore();
  store.touch('head', NOW);
  const second = store.touch('head', NOW + 2000);
  assert.equal(second.reason, 'cooldown');
  assert.equal(second.lineId, 'D-30');
  assert.equal(store.data.creature.needs.mood, 62);
  store.touch('head', NOW + 6000);
  assert.equal(store.data.creature.needs.mood, 64);
});

test('10 秒内命中点击超过 12 次进入 5 秒躲开状态', () => {
  const store = makeStore();
  let result = store.touch('head', NOW);
  for (let i = 1; i < 13; i += 1) {
    result = store.touch('head', NOW + i * 10);
  }
  assert.equal(result.reason, 'antispam');
  assert.equal(result.lineId, 'D-31');
  const until = store.data.touch.antiSpamUntil;
  assert.equal(until, NOW + 12 * 10 + 5000);
  const during = store.touch('tease', NOW + 200);
  assert.equal(during.reason, 'antispam');
  assert.equal(during.mood, 0);
  const after = store.touch('tease', until + 1);
  assert.notEqual(after.reason, 'antispam');
});

test('06:00 跨天重置四类次数、防刷状态与远行次数', () => {
  const store = makeStore();
  store.touch('head', NOW);
  store.data.touch.antiSpamUntil = NOW + 5000;
  store.data.adventure.dailyCount = 2;
  store.data.dayKey = '2026-12-17';
  store.data.touch.dayKey = '2026-12-17';
  store.data.adventure.dayKey = '2026-12-17';
  assert.equal(store.rolloverIfNeeded(NOW), true);
  assert.equal(store.data.touch.counts.head, 0);
  assert.equal(store.data.touch.antiSpamUntil, 0);
  assert.equal(store.data.adventure.dailyCount, 0);
  assert.equal(store.data.touch.dayKey, store.data.dayKey);
});

test('T1 派遣扣 1 份路粮，归来领取只发一次奖', () => {
  const store = makeStore();
  store.data.level = 3;
  const tier = findTier('AD-T1');
  assert.ok(tier);
  const foodBefore = store.foodCount('moss');
  const dryBefore = store.dryFoodCount();
  const active = store.dispatchAdventure('AD-T1', 'moss', NOW, 12345);
  assert.ok(active);
  if (!active) return;
  // W2-02：干粮优先，正餐不被路粮占用
  assert.equal(store.dryFoodCount(), dryBefore - 1);
  assert.equal(store.foodCount('moss'), foodBefore);
  assert.equal(active.returnAt - NOW, tierDurationMs(tier));
  assert.equal(store.data.adventure.dailyCount, 1);

  const pending = store.checkAdventureReturn(active.returnAt);
  assert.ok(pending);
  if (!pending) return;
  assert.ok(pending.base.materials >= 1);
  assert.ok(pending.eventIds.length >= 1);

  const woodBefore = store.data.inventory.wood ?? 0;
  const claim = store.claimAdventure(active.returnAt);
  assert.ok(claim);
  assert.ok((store.data.inventory.wood ?? 0) + (store.data.inventory.fiber ?? 0) >= woodBefore);
  assert.equal(store.data.adventure.pendingResult, null);
  assert.equal(store.claimAdventure(active.returnAt), null);
});

test('召回按已走时长比例 ×0.5 结算，无事件与稀有掉落', () => {
  const store = makeStore();
  store.data.level = 7;
  store.data.creature.bond = 40;
  const tier = findTier('AD-T4');
  assert.ok(tier);
  const active = store.dispatchAdventure('AD-T4', 'moss', NOW, 999);
  assert.ok(active);
  if (!active) return;
  const recalled = store.recallAdventure(NOW + 5 * 60 * 1000);
  assert.ok(recalled);
  if (!recalled) return;
  assert.equal(recalled.recalled, true);
  assert.deepEqual(recalled.eventIds, []);
  assert.equal(recalled.rareId, null);
  assert.ok(recalled.base.materials >= 1);
  assert.ok(recalled.base.resonance >= 1);
});

test('离线时间切片：冒险 1 小时 + 离线小事 2 小时，不重叠不重复', () => {
  const store = makeStore();
  store.data.level = 3;
  const active = store.dispatchAdventure('AD-T2', 'moss', NOW, 777);
  assert.ok(active);
  if (!active) return;
  const slices = computeOfflineSlices(NOW, store.data.adventure.active, NOW + 3 * 3600 * 1000);
  assert.equal(slices.totalMs, 3 * 3600 * 1000);
  assert.equal(slices.adventureMs, 3600 * 1000);
  assert.equal(slices.idleMs, 2 * 3600 * 1000);

  // 模拟重开：lastSeenAt 仍是派遣时刻
  const reload = new Store(store.data, NOW, () => undefined);
  const settled = reload.settleBoot(NOW, NOW + 3 * 3600 * 1000);
  assert.ok(settled.adventure);
  assert.equal(settled.offline.length, 2);
  assert.equal(settled.slices.adventureMs, 3600 * 1000);
  assert.equal(settled.slices.idleMs, 2 * 3600 * 1000);

  // 同一次登录再次结算：切片为 0，不重复发奖
  const again = reload.settleBoot(reload.data.lastSeenAt, NOW + 3 * 3600 * 1000);
  assert.equal(again.adventure, null);
  assert.equal(again.offline.length, 0);
  assert.equal(again.slices.totalMs, 0);
});

test('冒险进行中日常与点触禁用，归来后恢复', () => {
  const store = makeStore();
  store.data.level = 3;
  const active = store.dispatchAdventure('AD-T1', 'moss', NOW, 42);
  assert.ok(active);
  if (!active) return;
  assert.deepEqual(store.canAct('study', NOW), { ok: false, reason: 'away' });
  assert.equal(store.touch('head', NOW).reason, 'away');
  store.checkAdventureReturn(active.returnAt);
  assert.deepEqual(store.canAct('study', active.returnAt), { ok: true });
});
