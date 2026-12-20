import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';

const NOW = new Date(2026, 11, 20, 12, 0, 0).getTime();
const noop = (): void => undefined;

function fresh(now = NOW): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now,
  });
}

test('W1-01 结算先落盘：finishStudy 立即写入，不等 1 秒防抖', () => {
  let immediate = 0;
  const store = new Store(fresh(), NOW, noop, () => {
    immediate += 1;
  });
  const reward = store.finishStudy(4, 1000, NOW);
  assert.ok(reward.gained > 0);
  assert.equal(immediate, 1);
  assert.equal(store.data.dailyExp, reward.gained);
});

test('W1-01 十局逐局入账：总增量等于逐局实际获得之和，不重发', () => {
  let immediate = 0;
  const store = new Store(fresh(), NOW, noop, () => {
    immediate += 1;
  });
  let gained = 0;
  for (let i = 0; i < 10; i++) {
    gained += store.finishStudy(4, 1000, NOW + i).gained;
  }
  assert.equal(immediate, 10);
  assert.equal(store.data.dailyExp, gained);
});

test('W1-02 升级奖励独立链路：不碰 feedCount / 食物库存 / 手帐', () => {
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  const feedBefore = save.feedCount;
  const inventoryBefore = JSON.stringify(save.inventory);
  const journalBefore = save.journal.length;
  const fullnessBefore = save.creature.needs.fullness;
  const bondBefore = save.creature.bond;

  const reward = store.grantLevelReward([2]);

  assert.equal(reward.fullnessDelta, 30);
  assert.equal(reward.bondDelta, 2);
  assert.equal(save.creature.needs.fullness, fullnessBefore + 30);
  assert.equal(save.creature.bond, bondBefore + 2);
  assert.equal(save.feedCount, feedBefore);
  assert.equal(JSON.stringify(save.inventory), inventoryBefore);
  assert.equal(save.journal.length, journalBefore);
  assert.deepEqual(save.touch.counts, { head: 0, tease: 0, feed: 0, brush: 0, chat: 0, photo: 0 });
});

test('W1-02 小游戏升级面板：奖励只来自独立链路，喂食手帐不新增', () => {
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  const feedBefore = save.feedCount;
  const inventoryBefore = JSON.stringify(save.inventory);
  const reward = store.finishStudy(4, 1000, NOW);
  assert.deepEqual(reward.levels, [2]);
  assert.equal(reward.fullnessDelta, 30);
  assert.equal(reward.bondDelta, 2);
  assert.equal(save.feedCount, feedBefore);
  assert.equal(JSON.stringify(save.inventory), inventoryBefore);
  assert.equal(save.journal.filter((entry) => entry.id.startsWith('JN-feed-')).length, 0);
});
