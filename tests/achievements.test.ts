import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { GAME_DATA, codexTarget, codexTotalTarget } from '../src/data/index.ts';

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

test('P09-AC-01 成就第 6 分类 12 条，不计入 50 分母', () => {
  assert.equal(codexTarget(GAME_DATA, 'achievements'), 12);
  assert.equal(codexTotalTarget(GAME_DATA), 50);
});

test('P09-AC-02 三条重映射指标：第一件衣裳 / 三样照看 / 三样花纹', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  assert.equal(store.achievementMetrics().parts_equipped, 0);
  data.wardrobe.owned.push('DR-01');
  data.wardrobe.slots.head = 'DR-01';
  assert.equal(store.achievementMetrics().parts_equipped, 1);

  data.touch.counts.head = 1;
  data.touch.counts.tease = 1;
  data.feedCount = 1;
  assert.equal(store.achievementMetrics().care_kinds, 3);

  data.level = 6;
  data.creature.bond = 60;
  assert.ok(store.achievementMetrics().patterns_unlocked >= 3);
});

test('P09-AC-03 AC-06 按唯一 dayKey 计天，同日 7 条不算 7 天', () => {
  const data = fresh();
  for (let i = 0; i < 7; i += 1) {
    data.journal.push({
      id: `JN-study-${i}`,
      dayKey: '2026-12-19',
      seed: 1,
      weather: 'sunny',
      lines: ['同一天'],
      visitorIds: [],
      gains: [],
      stickerId: null,
      note: '同一天',
      createdAt: NOW + i,
    });
  }
  const store = new Store(data, NOW);
  assert.equal(store.achievementMetrics().journal_days, 1);
  assert.equal(store.awardAchievements(NOW).includes('AC-06'), false);
  data.journal.push({
    id: 'JN-study-x',
    dayKey: '2026-12-20',
    seed: 1,
    weather: 'sunny',
    lines: ['第二天'],
    visitorIds: [],
    gains: [],
    stickerId: null,
    note: '第二天',
    createdAt: NOW + 100,
  });
  assert.equal(store.achievementMetrics().journal_days, 2);
});

test('P09-AC-04 达成即入账 20 绒币，重复调用不重复发', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  const coins = data.wallet.coins;
  const first = store.awardAchievements(NOW);
  assert.ok(first.includes('AC-01'));
  assert.equal(data.wallet.coins, coins + first.length * 20);
  const again = store.awardAchievements(NOW + 1);
  assert.deepEqual(again, []);
  assert.equal(data.wallet.coins, coins + first.length * 20);
  assert.ok(data.achievements.claimed.includes('AC-01'));
});

test('P09-AC-04 AC-07 随预设：保存 1 套搭配即达成，不碰家具预设', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  assert.equal(data.homestead.presets.length, 0);
  store.saveOutfitPreset(0, NOW);
  const metrics = store.achievementMetrics();
  assert.equal(metrics.wardrobe_presets, 1);
  assert.ok(store.awardAchievements(NOW).includes('AC-07'));
  assert.equal(data.homestead.presets.length, 0);
  assert.equal(data.wardrobe.outfitPresets.length, 1);
});
