import test from 'node:test';
import assert from 'node:assert/strict';
import { DRY_FOOD_DAILY, DRY_FOOD_MAX } from '../src/core/constants.ts';
import { fullnessFactor, neatFactor, playExp, studyExp } from '../src/core/logic.ts';
import { ORDER_COINS, orderCoinsFor } from '../src/core/orders.ts';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { DAILY } from '../src/core/strings.ts';
import { dayKey } from '../src/core/time.ts';
import {
  VISITOR_BASE_CHANCE,
  VISITOR_FAVOR_CHANCE,
  VISITOR_GUARANTEE_DAYS,
  visitorById,
  visitorChance,
} from '../src/core/visitors.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();
const HOUR = 3_600_000;
const DAY = 86_400_000;
const noop = (): void => undefined;

function fresh(now = NOW): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 1,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now,
  });
}

test('W2-01 冷启动衰减：12h 封顶 6/45.6/60.4，48h 不再多扣', () => {
  const save = fresh();
  new Store(save, NOW + 12 * HOUR, noop, noop);
  assert.ok(Math.abs(save.creature.needs.fullness - 6) < 1e-6);
  assert.ok(Math.abs(save.creature.needs.mood - 45.6) < 1e-6);
  assert.ok(Math.abs(save.creature.needs.neat - 60.4) < 1e-6);

  const capped = fresh();
  new Store(capped, NOW + 48 * HOUR, noop, noop);
  assert.ok(Math.abs(capped.creature.needs.fullness - 6) < 1e-6);
  assert.ok(Math.abs(capped.creature.needs.neat - 60.4) < 1e-6);
});

test('W2-01 运行中衰减：挂机 30 分钟饱食 -1、心情 -0.6、整洁 -0.4', () => {
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  store.tick(NOW + 30 * 60_000);
  assert.ok(Math.abs(save.creature.needs.fullness - 29) < 1e-6);
  assert.ok(Math.abs(save.creature.needs.mood - 59.4) < 1e-6);
  assert.ok(Math.abs(save.creature.needs.neat - 69.6) < 1e-6);
});

test('W2-01 最低只到 0，不锁玩法', () => {
  const save = fresh();
  save.creature.needs = { fullness: 0.1, mood: 0.1, neat: 0.1 };
  const store = new Store(save, NOW + 12 * HOUR, noop, noop);
  assert.deepEqual(save.creature.needs, { fullness: 0, mood: 0, neat: 0 });
  assert.equal(store.canAct('study', NOW + 12 * HOUR).ok, true);
});

test('W2-01 出口一：饱食 <20 小游戏 ×0.75，20~49 ×0.9，≥50 全额', () => {
  assert.equal(fullnessFactor(10), 0.75);
  assert.equal(fullnessFactor(30), 0.9);
  assert.equal(fullnessFactor(80), 1);
  const low = fresh();
  low.creature.needs.fullness = 10;
  const lowStore = new Store(low, NOW, noop, noop);
  const lowReward = lowStore.finishStudy(1, 60_000, NOW);
  assert.equal(lowReward.factor, 0.75);
  assert.equal(lowReward.requested, 15);

  const full = fresh();
  full.creature.needs.fullness = 80;
  const fullStore = new Store(full, NOW, noop, noop);
  const fullReward = fullStore.finishStudy(1, 60_000, NOW);
  assert.equal(fullReward.factor, 1);
  assert.equal(fullReward.requested, 20);
});

test('W2-01 出口二：心情 ±5% 改到访概率，D2 起 0.45/0.65', () => {
  assert.equal(VISITOR_BASE_CHANCE, 0.45);
  assert.equal(VISITOR_FAVOR_CHANCE, 0.65);
  assert.equal(VISITOR_GUARANTEE_DAYS, 2);
  const paper = visitorById('VS-04');
  assert.ok(paper);
  assert.equal(visitorChance(paper, [], 80), 0.5);
  assert.equal(visitorChance(paper, [], 20), 0.4);
  const save = fresh();
  save.creature.needs.mood = 80;
  const store = new Store(save, NOW, noop, noop);
  assert.equal(store.visitorChanceToday(NOW), 50);
});

test('W2-01 出口三：整洁 <40 互动收益 ×0.7，≥70 全额', () => {
  assert.equal(neatFactor(30), 0.7);
  assert.equal(neatFactor(50), 0.85);
  assert.equal(neatFactor(80), 1);
  const low = fresh();
  low.creature.needs.neat = 30;
  const lowStore = new Store(low, NOW, noop, noop);
  const lowTouch = lowStore.touch('head', NOW);
  assert.equal(lowTouch.factor, 0.7);
  assert.equal(lowTouch.mood, 1);

  const high = fresh();
  high.creature.needs.neat = 80;
  const highStore = new Store(high, NOW, noop, noop);
  const highTouch = highStore.touch('head', NOW);
  assert.equal(highTouch.factor, 1);
  assert.equal(highTouch.mood, 2);
});

test('W2-02 干粮：每日 +2、上限 6，远行优先扣干粮', () => {
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  assert.equal(store.dryFoodCount(), DRY_FOOD_DAILY);
  store.tick(NOW + DAY);
  assert.equal(store.dryFoodCount(), 4);
  store.tick(NOW + 2 * DAY);
  assert.equal(store.dryFoodCount(), DRY_FOOD_MAX);
  store.tick(NOW + 3 * DAY);
  assert.equal(store.dryFoodCount(), DRY_FOOD_MAX);

  save.adventure.active = null;
  const moss = store.foodCount('moss');
  const dry = store.dryFoodCount();
  assert.ok(store.dispatchAdventure('AD-T0', 'moss', NOW + 3 * DAY + 1000));
  assert.equal(store.dryFoodCount(), dry - 1);
  assert.equal(store.foodCount('moss'), moss);
});

test('W2-02 断粮兜底：正餐清零时门口包裹每日补 1 份', () => {
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  for (const id of ['moss', 'candy', 'jelly']) save.inventory[id] = 0;
  save.adventure.dryFood = 0;
  store.tick(NOW + DAY);
  const gifts = save.visitors.doorQueue.filter((gift) => gift.dayKey === dayKey(NOW + DAY));
  assert.equal(gifts.length, 1);
  assert.equal(gifts[0].itemId, 'moss');
  assert.ok(store.foodTotal() > 0);
});

test('W2-04 委托：30 基础，连签 3 天 40、7 天 50', () => {
  assert.equal(ORDER_COINS, 30);
  assert.equal(orderCoinsFor(1), 30);
  assert.equal(orderCoinsFor(2), 30);
  assert.equal(orderCoinsFor(3), 40);
  assert.equal(orderCoinsFor(6), 40);
  assert.equal(orderCoinsFor(7), 50);
  assert.equal(orderCoinsFor(30), 50);
});

test('W2-06 小游戏收益与文案同源：学习 20~45、玩闹 0 或 15~40', () => {
  assert.equal(studyExp(0, 60_000), 0);
  assert.equal(studyExp(1, 60_000), 20);
  assert.equal(studyExp(4, 60_000), 45);
  assert.equal(playExp(0, 1), 0);
  assert.equal(playExp(1, 1), 16);
  assert.equal(playExp(25, 2), 40);
  assert.ok(DAILY.activityMeta.study.includes('20~45'));
  assert.ok(DAILY.activityMeta.play.includes('0 或 +15~40'));
});

test('W2-07 回访小结字段：新档当日未弹，归一化补默认', () => {
  const save = fresh();
  assert.equal(save.ui.summaryDay, '');
  save.ui.summaryDay = dayKey(NOW);
  const store = new Store(save, NOW, noop, noop);
  assert.equal(store.data.ui.summaryDay, dayKey(NOW));
  assert.equal(store.doorGiftCount(), 0);
});
