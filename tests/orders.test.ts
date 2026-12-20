import test from 'node:test';
import assert from 'node:assert/strict';
import { COINS_GOAL_REWARD, DAILY_GOAL_EXP } from '../src/core/constants.ts';import {
  defaultOrderDay,
  defaultOrderDone,
  defaultOrderPicked,
  defaultOrderStreak,
  newSave,
  parseSaveText,
  type SaveData,
} from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { dayKey } from '../src/core/time.ts';
import { DAILY_GOAL_CATALOG } from '../src/data/content.ts';
import {
  ORDER_COINS,
  ORDER_COINS_STREAK_3,
  ORDER_COINS_STREAK_7,
  ORDER_DAILY_COIN_CAP,
  ORDER_DAILY_TOTAL_CAP,
  orderCoinsFor,
  orderDef,
  orderOptions,
  orderProgress,
  orderReachable,
  type OrderOption,
} from '../src/core/orders.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();
const DAY = 86_400_000;
const TODAY = dayKey(NOW);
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

function pushJournal(save: SaveData, tag: string): void {
  save.journal.push({
    id: `JN-${tag}-${NOW}-${save.journal.length}`,
    dayKey: save.dayKey,
    seed: 1,
    weather: 'sunny',
    lines: ['它记住了今天。'],
    visitorIds: [],
    gains: [],
    stickerId: null,
    note: '',
    createdAt: NOW,
  });
}

/** 按目标 metric 把当日进度补到 target，模拟玩家完成动作 */
function satisfy(save: SaveData, option: OrderOption): void {
  const def = orderDef(option.id)!;
  for (let i = 0; i < def.target; i++) {
    switch (def.metric) {
      case 'adventure':
        save.adventure.dayKey = save.dayKey;
        save.adventure.dailyCount = def.target;
        break;
      case 'play':
      case 'study':
        pushJournal(save, def.metric);
        break;
      case 'touch':
        save.touch.counts.head = def.target;
        break;
      case 'brush':
        save.touch.counts.brush = def.target;
        break;
      case 'visitor_interact':
        save.visitors.current = {
          id: 'VS-01',
          arrivedAt: NOW,
          leaveAt: NOW + 3_600_000,
          headCount: def.target,
        };
        break;
      case 'placed':
      case 'decorate_or_dress':
        save.homestead.placed.push({
          id: `p-${save.homestead.placed.length}`,
          furnitureId: 'FU-01',
          x: 0.1,
          y: 0.1,
          cx: 0,
          cy: 0,
          rot: 0,
          layer: 1,
          color: 0,
        });
        break;
      default:
        break;
    }
  }
}

function pickAndClaim(store: Store, now: number, index = 0): OrderOption {
  const option = store.orderOptions[index]!;
  assert.equal(store.pickOrder(option.id, now), true, option.id);
  satisfy(store.data, option);
  assert.equal(store.claimOrder(now), true, option.id);
  return option;
}

test('S3b 委托池：8 行全部可达，cook/walk/groom 死单已清除', () => {
  assert.equal(DAILY_GOAL_CATALOG.length, 8);
  assert.equal(new Set(DAILY_GOAL_CATALOG.map((row) => row.id)).size, 8);
  const metrics = new Set(DAILY_GOAL_CATALOG.map((row) => row.metric));
  for (const dead of ['cook', 'walk', 'groom']) assert.equal(metrics.has(dead), false, dead);

  const byId = new Map(DAILY_GOAL_CATALOG.map((row) => [row.id, row]));
  assert.equal(byId.get('DG-1')?.metric, 'adventure');
  assert.equal(byId.get('DG-5')?.metric, 'placed');
  assert.equal(byId.get('DG-6')?.metric, 'brush');
  assert.equal(byId.get('DG-7')?.metric, 'visitor_interact');
  assert.equal(byId.get('DG-7')?.kind, 'conditional');

  // 全部可达：有粮可远行、有体力可摸、有家具可摆、有在场访客
  const save = fresh();
  save.homestead.owned = ['FU-01'];
  save.visitors.current = {
    id: 'VS-01',
    arrivedAt: NOW,
    leaveAt: NOW + 3_600_000,
    headCount: 0,
  };
  for (const row of DAILY_GOAL_CATALOG) {
    assert.equal(orderReachable(save, row), true, row.id);
  }
});

test('今日三选一：固定 3 条、当日确定、只从可达集抽', () => {
  const save = fresh();
  const options = orderOptions(save);
  assert.equal(options.length, 3);
  assert.equal(new Set(options.map((option) => option.id)).size, 3);
  assert.deepEqual(
    options.map((option) => option.id),
    orderOptions(save).map((option) => option.id)
  );
  // 新档无家具、无访客：placed / visitor_interact 不应入池
  const metrics = options.map((option) => orderDef(option.id)!.metric);
  assert.equal(metrics.includes('placed'), false);
  assert.equal(metrics.includes('visitor_interact'), false);
  for (const metric of metrics) {
    assert.ok(['adventure', 'play', 'study', 'touch', 'brush'].includes(metric));
  }
});

test('未完成前可改选，完成后锁定；非法 id 不写档', () => {
  let writes = 0;
  const store = new Store(fresh(), NOW, noop, () => {
    writes += 1;
  });
  const [first, second] = store.orderOptions;
  assert.equal(store.pickOrder(first!.id, NOW), true);
  assert.equal(store.data.orderPicked, first!.id);
  assert.equal(writes, 1);
  assert.equal(store.pickOrder(second!.id, NOW), true);
  assert.equal(store.data.orderPicked, second!.id);
  assert.equal(writes, 2);
  assert.equal(store.pickOrder('DG-99', NOW), false);
  assert.equal(store.data.orderPicked, second!.id);
  satisfy(store.data, second!);
  assert.equal(store.claimOrder(NOW), true);
  assert.equal(store.pickOrder(first!.id, NOW), false);
  assert.equal(store.data.orderPicked, second!.id);
  assert.equal(writes, 3);
});

test('默认选中第一项：未手动选单时也可直接结算', () => {
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  const first = store.orderOptions[0]!;
  assert.equal(save.orderPicked, null);
  satisfy(save, first);
  assert.equal(store.claimOrder(NOW), true);
  assert.equal(save.orderPicked, first.id);
  assert.equal(save.orderDone, true);
});

test('W1-10 池过滤：Lv<3 无远行单，无家具无摆家具单', () => {
  const save = fresh();
  save.level = 1;
  save.homestead.owned = [];
  save.homestead.placed = [];
  for (let seed = 1; seed <= 40; seed++) {
    save.appearance.seed = seed;
    const metrics = orderOptions(save).map((option) => orderDef(option.id)!.metric);
    assert.equal(metrics.includes('adventure'), false, `seed ${seed}`);
    assert.equal(metrics.includes('placed'), false, `seed ${seed}`);
    assert.equal(metrics.length, 3);
  }
});

test('结算：基础 30 绒币/单，重复领取 0 币，单日总上限 30+50=80', () => {
  assert.equal(ORDER_COINS, 30);
  assert.equal(ORDER_DAILY_COIN_CAP, 50);
  assert.equal(ORDER_DAILY_TOTAL_CAP, 80);
  assert.equal(COINS_GOAL_REWARD + ORDER_DAILY_COIN_CAP, 80);
  assert.equal(orderCoinsFor(1), ORDER_COINS);
  assert.equal(orderCoinsFor(3), ORDER_COINS_STREAK_3);
  assert.equal(orderCoinsFor(7), ORDER_COINS_STREAK_7);
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  const before = save.wallet.coins;
  const option = store.orderOptions[0]!;
  assert.equal(store.pickOrder(option.id, NOW), true);

  // 未完成 0 币
  assert.equal(store.claimOrder(NOW), false);
  assert.equal(save.wallet.coins, before);

  satisfy(save, option);
  assert.equal(store.claimOrder(NOW), true);
  assert.equal(save.wallet.coins, before + ORDER_COINS);
  assert.equal(save.orderDone, true);
  // 幂等：再领不发币
  assert.equal(store.claimOrder(NOW), false);
  assert.equal(save.wallet.coins, before + ORDER_COINS);

  // legacy goal* 不被委托写脏
  assert.equal(save.goalClaimed, false);
  assert.equal(save.goalPicked, null);
  assert.equal(save.goalClaims, 0);

  // legacy 保底 30 同领，互不影响
  save.dailyExp = DAILY_GOAL_EXP;
  assert.equal(store.claimGoal(store.goalCandidates[0]!, NOW), true);
  assert.equal(save.wallet.coins, before + ORDER_COINS + COINS_GOAL_REWARD);
  assert.equal(save.goalClaims, 1);
});

test('lock：回拨锁定期间选单与结算都不写档', () => {
  let writes = 0;
  const save = fresh();
  save.lastSeenAt = NOW + 10 * 60 * 1000;
  const store = new Store(save, NOW, noop, () => {
    writes += 1;
  });
  assert.equal(store.locked, true);
  const snapshot = JSON.stringify(save);
  assert.equal(store.pickOrder(store.orderOptions[0]!.id, NOW), false);
  assert.equal(store.claimOrder(NOW), false);
  assert.equal(store.claimGoal(store.goalCandidates[0]!, NOW), false);
  assert.equal(JSON.stringify(save), snapshot);
  assert.equal(writes, 0);
});

test('回拨日：nowDay < orderDay 时不改状态、不发奖、不重置池', () => {
  let writes = 0;
  const save = fresh();
  save.orderDay = dayKey(NOW + 2 * DAY);
  save.orderPicked = 'DG-2';
  save.orderStreak = 4;
  const store = new Store(save, NOW, noop, () => {
    writes += 1;
  });
  const snapshot = JSON.stringify(save);
  assert.equal(store.pickOrder('DG-3', NOW), false);
  assert.equal(store.claimOrder(NOW), false);
  assert.equal(JSON.stringify(save), snapshot);
  assert.equal(writes, 0);
});

test('连击：连续完成 +1，断天归零，断签后回基础档', () => {
  const save = fresh();
  const store = new Store(save, NOW, noop, noop);
  const start = save.wallet.coins;

  pickAndClaim(store, NOW);
  assert.equal(save.orderStreak, 1);

  store.tick(NOW + DAY);
  pickAndClaim(store, NOW + DAY);
  assert.equal(save.orderStreak, 2);

  // 跳过第 3 天，第 4 天连击清零后从 1 起
  store.tick(NOW + 3 * DAY);
  assert.equal(save.orderStreak, 0);
  pickAndClaim(store, NOW + 3 * DAY);
  assert.equal(save.orderStreak, 1);

  // 三单都落在基础档（第 3 单是断签重算），共 90 币
  assert.equal(save.wallet.coins, start + 3 * ORDER_COINS);
  assert.equal(ORDER_COINS_STREAK_3, 40);
  assert.equal(ORDER_COINS_STREAK_7, 50);
});

test('归一化：4 字段缺失/非法/合法 + round-trip 幂等', () => {
  const base = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  delete base.orderDay;
  delete base.orderPicked;
  delete base.orderDone;
  delete base.orderStreak;
  const missing = parseSaveText(JSON.stringify(base), NOW);
  assert.equal(missing.ok, true);
  if (missing.ok) {
    assert.equal(missing.data.orderDay, defaultOrderDay());
    assert.equal(missing.data.orderPicked, defaultOrderPicked());
    assert.equal(missing.data.orderDone, defaultOrderDone());
    assert.equal(missing.data.orderStreak, defaultOrderStreak());
  }

  const bad = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  bad.orderDay = 'not-a-day';
  bad.orderPicked = 'DG-99';
  bad.orderDone = 'yes';
  bad.orderStreak = -3;
  const badParsed = parseSaveText(JSON.stringify(bad), NOW);
  assert.equal(badParsed.ok, true);
  if (badParsed.ok) {
    assert.equal(badParsed.data.orderDay, '');
    assert.equal(badParsed.data.orderPicked, null);
    assert.equal(badParsed.data.orderDone, false);
    assert.equal(badParsed.data.orderStreak, 0);
  }

  const good = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  good.orderDay = TODAY;
  good.orderPicked = 'DG-3';
  good.orderDone = true;
  good.orderStreak = 7;
  const once = parseSaveText(JSON.stringify(good), NOW);
  assert.equal(once.ok, true);
  if (!once.ok) return;
  assert.equal(once.data.orderDay, TODAY);
  assert.equal(once.data.orderPicked, 'DG-3');
  assert.equal(once.data.orderDone, true);
  assert.equal(once.data.orderStreak, 7);

  const twice = parseSaveText(JSON.stringify(once.data), NOW);
  assert.equal(twice.ok, true);
  if (twice.ok) {
    assert.equal(twice.data.orderDay, once.data.orderDay);
    assert.equal(twice.data.orderPicked, once.data.orderPicked);
    assert.equal(twice.data.orderDone, once.data.orderDone);
    assert.equal(twice.data.orderStreak, once.data.orderStreak);
  }
  assert.equal(orderProgress(once.data, 'placed'), once.data.homestead.placed.length);
});
