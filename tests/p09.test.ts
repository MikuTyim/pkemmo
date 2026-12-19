import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { GAME_DATA, codexTarget, codexTotalTarget } from '../src/data/index.ts';
import { PAGE_IDS, Router } from '../src/ui/router.ts';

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

test('P09-CX-01 新档入册 3 只，总分母 50，食谱/家具不计入', () => {
  const data = fresh();
  assert.deepEqual(data.codex.creatures, ['CH-01', 'CH-06', 'CH-11']);
  assert.equal(codexTotalTarget(), 50);
  assert.equal(codexTarget(GAME_DATA, 'creatures'), 30);
  assert.equal(codexTarget(GAME_DATA, 'visitors'), 8);
  assert.equal(codexTarget(GAME_DATA, 'mementos'), 12);
});

test('P09-CX-03 等级/远行/图鉴总数三类来源可入册，写入去重', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  assert.deepEqual(store.syncCodex(NOW), []);

  data.level = 8;
  assert.equal(store.syncCodex(NOW).includes('CH-05'), true);

  data.adventure.totalCompleted = 1;
  const adventureAdded = store.syncCodex(NOW);
  assert.equal(adventureAdded.includes('CH-02'), true);
  // 图鉴门槛只数非契兽条目（访客/食谱/纪念），契兽与家具不计入
  data.codex.mementos = ['ME-01', 'ME-02'];
  data.codex.recipes = ['RC-01', 'RC-02', 'RC-03'];
  data.codex.furniture = ['FU-01', 'FU-02', 'FU-03'];
  assert.equal(store.syncCodex(NOW).includes('CH-09'), false);
  data.codex.mementos = ['ME-01', 'ME-02', 'ME-03', 'ME-04', 'ME-05'];
  assert.equal(store.syncCodex(NOW).includes('CH-09'), true);
  assert.equal(data.codex.creatures.includes('CH-04'), false);
  const again = store.syncCodex(NOW);
  assert.deepEqual(again, []);
});

test('P09-AC-02 成就指标与幂等发奖', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  const fresh0 = store.awardAchievements(NOW);
  assert.deepEqual(fresh0, ['AC-01']);
  const coins = data.wallet.coins;
  assert.deepEqual(store.awardAchievements(NOW), []);
  assert.equal(data.wallet.coins, coins);

  data.wardrobe.slots.head = 'DR-01';
  data.wardrobe.owned.push('DR-01');
  assert.equal(store.awardAchievements(NOW).includes('AC-02'), true);
  assert.equal(store.awardAchievements(NOW).includes('AC-02'), false);
});

test('P09-AC-06 手帐天数按唯一 dayKey，不按条目', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  data.journal = [
    { id: 'a', dayKey: '2026-12-19', seed: 1, weather: 'sunny', lines: ['a'], visitorIds: [], gains: [], stickerId: null, note: 'a', createdAt: 1 },
    { id: 'b', dayKey: '2026-12-19', seed: 1, weather: 'sunny', lines: ['b'], visitorIds: [], gains: [], stickerId: null, note: 'b', createdAt: 2 },
  ];
  assert.equal(store.achievementMetrics().journal_days, 1);
  data.journal.push({ id: 'c', dayKey: '2026-12-18', seed: 1, weather: 'sunny', lines: ['c'], visitorIds: [], gains: [], stickerId: null, note: 'c', createdAt: 3 });
  assert.equal(store.achievementMetrics().journal_days, 2);
});

test('P09-DR-05/06 装扮预设保存、穿上、清空，AC-07 达成', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  assert.equal(store.saveOutfitPreset(0, NOW), true);
  assert.equal(data.wardrobe.outfitPresets.length, 1);
  assert.equal(store.awardAchievements(NOW).includes('AC-07'), true);

  data.wardrobe.slots.head = 'DR-01';
  data.wardrobe.owned.push('DR-01');
  assert.equal(store.applyOutfitPreset(0, NOW), true);
  assert.equal(data.wardrobe.slots.head, null);

  assert.equal(store.clearOutfitPreset(0, NOW), true);
  assert.equal(data.wardrobe.outfitPresets.length, 0);
});

test('PM-GATE-02 商城契兽买后写图鉴并去重', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  data.wallet.coins = 500;
  assert.equal(store.buyCreature('CH-20', 120, NOW).ok, true);
  assert.equal(data.codex.creatures.includes('CH-20'), true);
  assert.equal(store.buyCreature('CH-20', 120, NOW).ok, false);
  assert.equal(data.codex.creatures.filter((id) => id === 'CH-20').length, 1);
});

test('PM-GATE-01 底栏 5 页签，商城返回装扮', () => {
  assert.deepEqual(PAGE_IDS, ['yard', 'daily', 'codex', 'dress', 'journal']);
  const router = new Router();
  router.select('dress');
  assert.equal(router.openSub('shop'), true);
  assert.equal(router.currentPage, 'shop');
  assert.equal(router.canBack, true);
  assert.equal(router.back(), true);
  assert.equal(router.currentPage, 'dress');
});
