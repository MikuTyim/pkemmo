import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import {
  VISITOR_BASE_CHANCE,
  VISITOR_FAVOR_CHANCE,
  VISITOR_STAY_MS,
  visitorChance,
  visitorById,
} from '../src/core/visitors.ts';
import { dayKey } from '../src/core/time.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();
const DAY = 86_400_000;

function fresh(createdAt = NOW - DAY * 3): SaveData {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  save.createdAt = createdAt;
  return save;
}

test('P09-VS-01 新档首日不判定，只写判定标记', () => {
  const data = fresh(NOW);
  const store = new Store(data, NOW);
  store.visitorTick(NOW, true);
  assert.equal(data.visitors.current, null);
  assert.equal(data.visitors.judgeDay, dayKey(NOW));
});

test('W2-05 连续 2 天无客后第 3 天保底到访', () => {
  const data = fresh();
  data.visitors.missStreak = 2;
  const store = new Store(data, NOW);
  store.visitorTick(NOW, true);
  assert.ok(data.visitors.current);
  assert.equal(data.visitors.missStreak, 0);
  assert.equal(data.visitors.today.length, 1);
  assert.equal(data.visitors.lastVisitDay, dayKey(NOW));
});

test('W2-01 概率：基础 45%，偏爱匹配 65%，心情 ±5%', () => {
  assert.equal(VISITOR_BASE_CHANCE, 0.45);
  assert.equal(VISITOR_FAVOR_CHANCE, 0.65);
  const paper = visitorById('VS-04');
  assert.ok(paper);
  assert.equal(visitorChance(paper, ['安静', '温暖']), VISITOR_FAVOR_CHANCE);
  assert.equal(visitorChance(paper, ['花香']), VISITOR_BASE_CHANCE);
  assert.equal(visitorChance(paper, ['花香'], 80), VISITOR_BASE_CHANCE + 0.05);
  assert.equal(visitorChance(paper, ['花香'], 20), VISITOR_BASE_CHANCE - 0.05);
  assert.equal(visitorChance(paper, ['安静'], 80), Math.min(1, VISITOR_FAVOR_CHANCE + 0.05));
});

test('P09-VS-03 同一天只来一位，离开后不重复判定', () => {
  const data = fresh();
  data.visitors.missStreak = 3;
  const store = new Store(data, NOW);
  store.visitorTick(NOW, true);
  const first = data.visitors.current?.id ?? '';
  assert.ok(first);
  store.visitorTick(NOW + 1000, true);
  assert.equal(data.visitors.current?.id, first);
  store.visitorTick(NOW + VISITOR_STAY_MS + 1, true);
  assert.equal(data.visitors.current, null);
  assert.equal(data.visitors.today.length, 1);
});

test('P09-VS-04 每位每日最多 2 次互动，首次 +3 羁绊', () => {
  const data = fresh();
  data.visitors.missStreak = 3;
  const store = new Store(data, NOW);
  store.visitorTick(NOW, true);
  const before = data.creature.bond;
  const first = store.interactVisitor(NOW + 1000);
  assert.equal(first?.ok, true);
  assert.equal(first?.bond, 3);
  assert.equal(data.creature.bond, before + 3);
  const second = store.interactVisitor(NOW + 2000);
  assert.equal(second?.ok, true);
  assert.equal(second?.bond, 0);
  const third = store.interactVisitor(NOW + 3000);
  assert.equal(third?.exhausted, true);
  assert.equal(data.visitors.current?.headCount, 2);
});

test('P09-VS-05 第三次到访成朋友，朋友礼只写 pendingGift', () => {
  const data = fresh();
  data.visitors.affinity['VS-01'] = 2;
  const store = new Store(data, NOW);
  assert.equal(store.debugForceVisitor('VS-01', NOW), 'VS-01');
  assert.deepEqual(data.visitors.friends, ['VS-01']);
  assert.equal(data.visitors.pendingGift.length, 1);
  assert.equal(data.visitors.pendingGift[0].id, 'FU-09');
  assert.equal(data.visitors.pendingGift[0].from, 'VS-01');
  assert.equal(data.codex.furniture.length, 0);
  assert.equal(data.codex.recipes.length, 0);
  assert.equal(data.codex.visitors.includes('VS-01'), true);
});

test('P09-VS-05 首次到访发 10 绒币，图鉴与手帐同步', () => {
  const data = fresh();
  const coins = data.wallet.coins;
  const store = new Store(data, NOW);
  store.debugForceVisitor('VS-03', NOW);
  assert.equal(data.wallet.coins, coins + 10);
  assert.equal(data.codex.visitors.length, 1);
  assert.ok(data.journal.some((entry) => entry.visitorIds.includes('VS-03')));
  const achieved = store.awardAchievements(NOW);
  assert.ok(achieved.includes('AC-03'));
});

test('P09-VS-06 离开后门口留包裹，可领取且未领状态持久化', () => {
  const data = fresh();
  data.visitors.missStreak = 3;
  const store = new Store(data, NOW);
  store.visitorTick(NOW, true);
  store.visitorTick(NOW + VISITOR_STAY_MS + 1, true);
  const gift = data.visitors.doorQueue[0];
  assert.ok(gift);
  const before = data.inventory[gift.itemId] ?? 0;
  const claim = store.claimDoorGift(NOW + VISITOR_STAY_MS + 2);
  assert.equal(claim?.itemId, gift.itemId);
  assert.equal(data.inventory[gift.itemId], before + 1);
  assert.equal(data.visitors.doorQueue.length, 0);
  assert.equal(store.claimDoorGift(NOW + VISITOR_STAY_MS + 3), null);
});

test('P09-VS-06 跨 06:00 清当天到访，在场访客留下包裹', () => {
  const data = fresh();
  data.visitors.missStreak = 3;
  const store = new Store(data, NOW);
  store.visitorTick(NOW, true);
  assert.ok(data.visitors.current);
  const next = new Date('2026-12-20T07:00:00+08:00').getTime();
  store.tick(next);
  assert.equal(data.visitors.today.length, 0);
  assert.equal(data.visitors.current, null);
  assert.ok(data.visitors.doorQueue.length > 0);
  assert.equal(data.visitors.friends.length, 0);
});

test('P09-VS-04 访客默认按小院气质（安静 + 温暖）匹配', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  assert.deepEqual(store.yardTags(), []);
});

test('PM-GATE-03 访客锁死的 3 件装扮 / 1 花纹随到访解锁', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  assert.equal(store.isPartFree('DR-05'), false);
  data.visitors.friends = ['VS-01', 'VS-02'];
  assert.equal(store.isPartFree('DR-05'), true);
  assert.equal(store.isPatternUnlocked('PT-05'), true);
  assert.equal(store.isPartFree('DR-19'), false);
  data.visitors.friends = ['VS-01', 'VS-02', 'VS-03', 'VS-04'];
  assert.equal(store.isPartFree('DR-19'), true);
  assert.equal(store.isPartFree('DR-24'), false);
  data.codex.visitors = ['VS-01', 'VS-02', 'VS-03', 'VS-04', 'VS-05', 'VS-06', 'VS-07', 'VS-08'];
  assert.equal(store.isPartFree('DR-24'), true);
});
