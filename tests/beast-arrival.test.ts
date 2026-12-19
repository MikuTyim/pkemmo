import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import {
  BEAST_LINES,
  beastFeatureLine,
  beastLineIndex,
  beastMaterial,
  beastReasonLine,
} from '../src/core/beastArrival.ts';
import { dayKey } from '../src/core/time.ts';
import { ROSTER } from '../src/data/roster.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();
const DAY = 86_400_000;

function fresh(): SaveData {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  save.createdAt = NOW - DAY * 3;
  return save;
}

/** 找一组合法 dayKey，使材料份数分别为 1 / 2 */
function materialDay(id: string, seed: number, wanted: 1 | 2): string {
  for (let offset = 0; offset < 60; offset += 1) {
    const key = dayKey(NOW + offset * DAY);
    if (beastMaterial({}, id, key, seed).count === wanted) return key;
  }
  throw new Error(`找不到份数 ${wanted} 的 dayKey`);
}

test('A2-L-03 材料份数 ∈{1,2}，种类按最高命中标签', () => {
  const fiber = beastMaterial({ flower: 3, warm: 1 }, 'CH-03', '2026-12-19', 20261219);
  assert.ok(fiber.count === 1 || fiber.count === 2);
  assert.equal(fiber.itemId, 'fiber');
  assert.equal(fiber.tag, 'flower');

  // 两标签同时命中取计数最高者：sun 1 < flower 2，仍走 fiber
  const flower = beastMaterial({ sun: 1, flower: 2 }, 'CH-03', '2026-12-19', 20261219);
  assert.equal(flower.itemId, 'fiber');

  // 同分按 §2 排序号：sun(1) 先于 flower(2)
  const tie = beastMaterial({ sun: 1, flower: 1 }, 'CH-03', '2026-12-19', 20261219);
  assert.equal(tie.itemId, 'wood');
  assert.equal(tie.tag, 'sun');
});

test('A2-L-03 无命中走族回退：份数 1 第一材料、份数 2 第二材料', () => {
  const one = materialDay('CH-01', 20261219, 1);
  const two = materialDay('CH-01', 20261219, 2);
  const fallback1 = beastMaterial({}, 'CH-01', one, 20261219);
  const fallback2 = beastMaterial({}, 'CH-01', two, 20261219);
  assert.equal(fallback1.itemId, 'fiber'); // 绒芽族第一材料
  assert.equal(fallback2.itemId, 'dew'); // 绒芽族第二材料
  assert.equal(fallback1.tag, null);
});

test('A2-L-11 台词按到访次数循环，第 4 次回到第 1 条', () => {
  assert.equal(beastLineIndex(1), 0);
  assert.equal(beastLineIndex(2), 1);
  assert.equal(beastLineIndex(3), 2);
  assert.equal(beastLineIndex(4), 0);
  assert.equal(beastLineIndex(0), 0);
  assert.equal(new Set(BEAST_LINES).size, BEAST_LINES.length);
});

test('A2-L-12 来院卡三段齐全且无数字', () => {
  const entry = ROSTER.find((item) => item.id === 'CH-04');
  assert.ok(entry);
  const feature = beastFeatureLine('CH-04');
  assert.ok(entry.familyLabel.length > 0);
  assert.ok(entry.name.length > 0);
  assert.ok(feature.length > 0);
  assert.ok(!/\d/.test(`${entry.familyLabel}${entry.name}${feature}`));
  assert.ok(!/caught|概率|稀有/.test(feature));
});

test('A2-L-13 归因句与最高命中标签对应，无命中走族回退', () => {
  const hit = beastReasonLine('CH-04', { flower: 2, damp: 1 });
  assert.ok(hit.includes('花香'));
  assert.equal(hit.split('。').filter((part) => part.length > 0).length, 1);

  const fallback = beastReasonLine('CH-04', {});
  assert.ok(fallback.includes('绒芽族'));
  assert.ok(!fallback.includes('花香'));
});

test('A2-G2-01／L-10 兽客到院与互动：绒币 0、无门口包裹、材料直接入账', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  const coins = data.wallet.coins;
  data.homestead.tags = { flower: 3 };
  assert.equal(store.debugArriveBeast('CH-04', NOW), 'CH-04');
  assert.equal(data.wallet.coins, coins);
  assert.equal(data.visitors.doorQueue.length, 0);
  assert.equal(data.beast.visits['CH-04'], 1);

  const result = store.interactBeast(NOW + 1000);
  assert.ok(result?.ok);
  assert.equal(data.wallet.coins, coins);
  assert.equal(data.visitors.doorQueue.length, 0);
  assert.ok(result?.material);
  assert.equal(result?.material?.itemId, 'fiber');
  assert.ok([1, 2].includes(result?.material?.count ?? 0));
  assert.equal(data.inventory.fiber, result?.material?.count);
  assert.equal(store.currentBeast(), null);
});

test('A2-L-04 到院羁绊 0、首次互动 +1、再次互动 +0', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  const bond = data.creature.bond;
  store.debugArriveBeast('CH-01', NOW);
  assert.equal(data.creature.bond, bond);

  const first = store.interactBeast(NOW + 1000);
  assert.equal(first?.bond, 1);
  assert.equal(data.creature.bond, bond + 1);

  const again = store.interactBeast(NOW + 2000);
  assert.equal(again, null);
  assert.equal(data.creature.bond, bond + 1);
});

test('A2-L-01 兽客停留到次日 06:00，跨日后离开且不补发', () => {
  const data = fresh();
  const late = new Date('2026-12-19T23:59:00+08:00').getTime();
  const store = new Store(data, late);
  store.debugForceBeast('CH-01');
  assert.equal(store.beastTick(late, true), true);
  assert.equal(store.currentBeast(), 'CH-01');

  const morning = new Date('2026-12-20T06:00:01+08:00').getTime();
  store.tick(morning);
  assert.equal(store.currentBeast(), null);
});

test('A2-L-06 跨 06:00 恰判 1 次，重复进入不重复加 visits', () => {
  const data = fresh();
  const late = new Date('2026-12-19T23:59:00+08:00').getTime();
  const store = new Store(data, late);
  store.debugForceBeast('CH-01');
  store.beastTick(late, true);
  assert.equal(data.beast.visits['CH-01'], 1);
  const totalAfterDay1 = Object.values(data.beast.visits).reduce((sum, n) => sum + n, 0);

  const morning = new Date('2026-12-20T06:00:01+08:00').getTime();
  store.tick(morning);
  store.debugForceBeast('CH-02');
  store.beastTick(morning, true);
  const totalAfterCross = Object.values(data.beast.visits).reduce((sum, n) => sum + n, 0);
  assert.equal(totalAfterCross, totalAfterDay1 + 1);

  // 同日重进 3 次：缓存命中，不再判定
  store.beastTick(morning + 1000, true);
  store.beastTick(morning + 2000, true);
  store.beastTick(morning + 3000, true);
  const totalAgain = Object.values(data.beast.visits).reduce((sum, n) => sum + n, 0);
  assert.equal(totalAgain, totalAfterCross);
  assert.equal(data.beast.lastJudgeDayKey, dayKey(morning));
});

test('A2-L-07 离线 3 天只判当日 1 次，missStreak 最多 +1', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  data.beast.lastJudgeDayKey = dayKey(NOW);
  data.beast.missStreak = 0;
  data.beast.current = null;

  const later = NOW + DAY * 3;
  store.tick(later);
  store.beastTick(later, true);
  assert.equal(data.beast.lastJudgeDayKey, dayKey(later));
  assert.ok(data.beast.missStreak <= 1);

  const before = data.beast.missStreak;
  store.beastTick(later + 1000, true);
  assert.equal(data.beast.missStreak, before);
});

test('A2-L-08 回拨锁定期间不判，解除后同 dayKey 不重判', () => {
  const data = fresh();
  data.lastSeenAt = NOW + DAY;
  const store = new Store(data, NOW);
  store.debugForceBeast('CH-01');
  store.beastTick(NOW, true);
  assert.equal(data.beast.lastJudgeDayKey, '');
  assert.equal(store.currentBeast(), null);

  data.lastSeenAt = NOW;
  store.tick(NOW);
  data.beast.lastJudgeDayKey = dayKey(NOW);
  const judged = data.beast.lastJudgeDayKey;
  store.beastTick(NOW, true);
  assert.equal(data.beast.lastJudgeDayKey, judged);
});

test('A2-L-08 冷启动回拨：启动期落盘不回退 lastSeenAt，锁定不解除、不补判', () => {
  const data = fresh();
  data.lastSeenAt = NOW;
  data.beast.lastJudgeDayKey = dayKey(NOW);
  data.beast.missStreak = 2;
  const rolled = NOW - DAY;
  const store = new Store(data, rolled);

  assert.equal(store.locked, true);
  // 启动期任意落盘（迁移、离线结算、自动存档）不得把锁定依据改成回拨时间
  store.persist(rolled);
  store.persistImmediate(rolled);
  assert.equal(data.lastSeenAt, NOW, 'lastSeenAt 被回拨时间覆盖');
  assert.equal(store.locked, true, '落盘后锁定被自动解除');

  store.beastTick(rolled, true);
  store.tick(rolled);
  assert.equal(store.locked, true);
  assert.equal(data.beast.lastJudgeDayKey, dayKey(NOW), '回拨期间补判了一天');
  assert.equal(data.beast.missStreak, 2, '回拨期间 missStreak 被改写');
  assert.equal(store.currentBeast(), null);

  // 时间恢复后解锁，同 dayKey 不重判
  store.tick(NOW + 1000);
  assert.equal(store.locked, false);
  store.beastTick(NOW + 1000, true);
  assert.equal(data.beast.lastJudgeDayKey, dayKey(NOW));
});

test('A2-L-08 运行中回拨：tick 立即上锁，后续落盘保持单调，恢复后不重判', () => {
  const data = fresh();
  data.lastSeenAt = NOW;
  data.beast.lastJudgeDayKey = dayKey(NOW);
  data.beast.missStreak = 2;
  const store = new Store(data, NOW);
  assert.equal(store.locked, false);

  let lockedEvents = 0;
  store.subscribe(() => {
    if (store.locked) lockedEvents += 1;
  });

  const rolled = NOW - DAY;
  store.tick(rolled);
  assert.equal(store.locked, true);
  assert.ok(lockedEvents >= 1, '未发出锁定事件（时钟横幅不亮）');

  store.persist(rolled);
  store.persistImmediate(rolled);
  assert.equal(data.lastSeenAt, NOW);
  store.tick(rolled);
  assert.equal(store.locked, true);

  store.beastTick(rolled, true);
  assert.equal(data.beast.lastJudgeDayKey, dayKey(NOW));
  assert.equal(data.beast.missStreak, 2);

  store.tick(NOW + 1000);
  assert.equal(store.locked, false);
  store.beastTick(NOW + 1000, true);
  assert.equal(data.beast.lastJudgeDayKey, dayKey(NOW));
});

test('debug 池：新档 6 只、脏数据过滤、上下文来自真实存档', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  const report = store.debugPool(NOW, {});
  assert.equal(report.pool.length, 6);

  const dirty = store.debugPool(NOW, { pool: ['CH-99', 'CH-01', 'CH-01'] });
  assert.deepEqual(dirty.pool, ['CH-01']);
  assert.deepEqual(dirty.dropped, ['CH-99']);

  data.beast.visits['CH-01'] = 2;
  data.beast.lastBeastId = 'CH-01';
  const contextual = store.debugPool(NOW, { period: 'day', pool: ['CH-01', 'CH-06'] });
  const row = contextual.rows.find((item) => item.id === 'CH-01');
  assert.equal(row?.visits, 2);
  assert.equal(row?.score, 0);
});

test('MIG B8 旧档缺 beast 时补默认值，脏 ID 被过滤', () => {
  const save = fresh();
  const raw = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
  delete raw.beast;
  const parsed = parseSave(raw, NOW);
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.data.beast, {
    lastJudgeDayKey: '',
    lastPick: null,
    missStreak: 0,
    lastBeastId: null,
    visits: {},
    lastVisitDay: {},
    current: null,
  });

  raw.beast = {
    lastJudgeDayKey: '2026-12-19',
    lastPick: { id: 'CH-99', reason: 'pity' },
    lastBeastId: 'CH-99',
    visits: { 'CH-99': 5, 'CH-01': 2 },
    lastVisitDay: { 'CH-99': '2026-12-18', 'CH-01': '2026-12-18' },
    current: { id: 'CH-99', arrivedAt: NOW },
  };
  const dirty = parseSave(raw, NOW);
  assert.ok(dirty.ok);
  if (!dirty.ok) return;
  assert.deepEqual(dirty.data.beast.visits, { 'CH-01': 2 });
  assert.deepEqual(dirty.data.beast.lastVisitDay, { 'CH-01': '2026-12-18' });
  assert.equal(dirty.data.beast.current, null);
  assert.equal(dirty.data.beast.lastBeastId, null);
  assert.equal(dirty.data.beast.lastPick, null);
});

test('A2-G2-05 存档无 caught 字段', () => {
  const data = fresh();
  const store = new Store(data, NOW);
  assert.equal(JSON.stringify(store.data).includes('caught'), false);
});
