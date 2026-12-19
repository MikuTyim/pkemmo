import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ARRIVAL_PERIODS, beastPoolReport, newSaveBeastPool, pickBeast, rng01 } from '../src/core/beast.ts';
import { arrivalPool, periodPool } from '../src/data/arrival.ts';
import { INITIAL_ROSTER, ROSTER } from '../src/data/roster.ts';
import { dayKey } from '../src/core/time.ts';

const DAY = '2026-12-19';

/** 在固定 dayKey 下找满足掷点条件的 seed，避免把概率写死在断言里 */
function seedWith(day: string, predicate: (roll: number) => boolean): number {
  for (let seed = 1; seed <= 200000; seed += 1) {
    if (predicate(rng01(`${day}|${seed}|arrive`))) return seed;
  }
  throw new Error('找不到满足条件的 seed');
}

test('A2-G1-01 同 dayKey 重开 10 次同 id、同 reason', () => {
  const pool = newSaveBeastPool();
  const first = pickBeast(DAY, 20261219, 'day', {}, pool, 0);
  for (let i = 0; i < 10; i += 1) {
    assert.deepEqual(pickBeast(DAY, 20261219, 'day', {}, pool, 0), first, `第 ${i + 1} 次重开`);
  }
});

test('A2-G1-02 reason 五分支各一条用例', () => {
  const passSeed = seedWith(DAY, (roll) => roll < 0.55);
  const baseSeed = seedWith(DAY, (roll) => roll < 0.3);
  const missSeed = seedWith(DAY, (roll) => roll >= 0.3);

  // tag2：两只候选的两个偏好标签都亮
  const tag2 = pickBeast(DAY, passSeed, 'day', { sun: 1, flower: 1 }, ['CH-03', 'CH-07'], 0);
  assert.equal(tag2.reason, 'tag2');
  assert.ok(tag2.id === 'CH-03' || tag2.id === 'CH-07');

  // tag1：只亮一个偏好标签
  const tag1 = pickBeast(DAY, passSeed, 'day', { flower: 1 }, ['CH-03', 'CH-07'], 0);
  assert.equal(tag1.reason, 'tag1');
  assert.ok(tag1.id === 'CH-03' || tag1.id === 'CH-07');

  // pool：空院无标签命中，掷点成功
  const pool = pickBeast(DAY, baseSeed, 'day', {}, ['CH-03'], 0);
  assert.deepEqual(pool, { id: 'CH-03', reason: 'pool' });

  // none：空院无标签命中，掷点失败
  const none = pickBeast(DAY, missSeed, 'day', {}, ['CH-03'], 0);
  assert.deepEqual(none, { id: null, reason: 'none' });

  // pity：连续 3 天无客，第 4 天必出且不掷点
  const pity = pickBeast(DAY, missSeed, 'day', {}, newSaveBeastPool(), 3);
  assert.equal(pity.reason, 'pity');
  assert.ok(pity.id);
});

test('A2-G1-03 新档候选池 == 6（已解锁 3 ∪ 来院专属 3）', () => {
  const pool = newSaveBeastPool();
  assert.equal(pool.length, 6);
  assert.equal(new Set(pool).size, 6);
  for (const id of INITIAL_ROSTER) assert.ok(pool.includes(id), `缺少已解锁 ${id}`);
  for (const id of ['CH-04', 'CH-14', 'CH-18']) assert.ok(pool.includes(id), `缺少来院专属 ${id}`);
});

test('A2-G1-04 新档四时段候选各 3', () => {
  const pool = newSaveBeastPool();
  for (const period of ARRIVAL_PERIODS) {
    assert.equal(periodPool(pool, period).length, 3, `${period} 候选数`);
  }
});

test('A2-G1-05 固定 seed 前 5 天不连续重复同一只（10 轮）', () => {
  const pool = newSaveBeastPool();
  for (let round = 0; round < 10; round += 1) {
    const seed = 900001 + round;
    let last: string | null = null;
    for (let day = 0; day < 5; day += 1) {
      const key = `2026-12-${String(10 + day).padStart(2, '0')}`;
      const pick = pickBeast(key, seed, 'day', { damp: 2 }, pool, 0, { lastBeastId: last });
      if (pick.id && last) {
        assert.notEqual(pick.id, last, `第 ${round + 1} 轮第 ${day + 1} 天连续同只`);
      }
      if (pick.id) last = pick.id;
    }
  }
});

test('A2-G1-06 三时区下 dayKey 一致（固定 UTC+8）', () => {
  const target = pathToFileURL(resolve(process.cwd(), 'src/core/time.ts')).href;
  const ts = Date.parse('2026-12-19T10:00:00+08:00');
  const code = `const m = await import(${JSON.stringify(target)}); console.log(m.dayKey(${ts}));`;
  const zones = ['UTC', 'America/New_York', 'Asia/Shanghai'];
  const keys = zones.map((tz) =>
    execFileSync(process.execPath, ['--input-type=module', '-e', code], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    }).trim()
  );
  assert.deepEqual(keys, ['2026-12-19', '2026-12-19', '2026-12-19']);
  assert.equal(dayKey(ts), '2026-12-19');
});

test('A2-G1-08 missStreak=3 下一次必出，且优先未入册的来院专属', () => {
  const pool = newSaveBeastPool();
  const pick = pickBeast(DAY, 20261219, 'day', {}, pool, 3, {
    unlocked: INITIAL_ROSTER,
    visits: {},
  });
  assert.equal(pick.reason, 'pity');
  assert.ok(['CH-04', 'CH-14', 'CH-18'].includes(pick.id ?? ''), `实际 ${pick.id}`);
});

test('A2-G1-09 空院 tags={} 不报错，走 pool', () => {
  const seed = seedWith(DAY, (roll) => roll < 0.3);
  const pick = pickBeast(DAY, seed, 'night', {}, newSaveBeastPool(), 0);
  assert.equal(pick.reason, 'pool');
  assert.ok(pick.id);
});

test('A2-G1-10 全解锁池 == 30 且 ID 唯一', () => {
  const pool = arrivalPool(
    ROSTER.map((item) => item.id),
    ROSTER
  );
  assert.equal(pool.length, 30);
  assert.equal(new Set(pool).size, 30);
});

test('A2-G1-11 非法时段抛错，未知 ID 过滤，空池返回 none', () => {
  assert.throws(
    () => pickBeast(DAY, 1, 'noon' as unknown as 'day', {}, ['CH-03'], 0),
    TypeError
  );
  assert.deepEqual(pickBeast(DAY, 1, 'day', {}, ['CH-99'], 0), { id: null, reason: 'none' });
  assert.deepEqual(pickBeast(DAY, 1, 'day', {}, [], 0), { id: null, reason: 'none' });
});

test('A2-G1-12 新档池 6 只，四时段常规分支可出来院专属', () => {
  const pool = newSaveBeastPool();
  const tags = { flower: 3, warm: 3, quiet: 3, sun: 3, shade: 3, damp: 3 };
  const context = { unlocked: INITIAL_ROSTER };
  const seenByPeriod: Record<string, string[]> = {};

  for (const period of ARRIVAL_PERIODS) {
    const report = beastPoolReport(period, tags, pool, 0, context);
    assert.equal(report.pool.length, 6, `${period} 候选池应为 6`);
    assert.equal(report.fallback, false, `${period} 不应回退全池`);
    assert.equal(report.rows.length, report.inPeriod.length);
    assert.ok(report.rows.every((row) => row.hit === 2), `${period} 全标签下应全命中 2`);

    const seen = new Set<string>();
    for (let seed = 1; seed <= 400; seed += 1) {
      const pick = pickBeast(DAY, seed, period, tags, pool, 0, context);
      if (pick.id) seen.add(pick.id);
    }
    seenByPeriod[period] = [...seen].sort();
  }

  assert.deepEqual(seenByPeriod.day, ['CH-01', 'CH-06', 'CH-11']);
  assert.ok(seenByPeriod.dawn.includes('CH-04'), `dawn 实际 ${seenByPeriod.dawn}`);
  assert.ok(seenByPeriod.dusk.includes('CH-14'), `dusk 实际 ${seenByPeriod.dusk}`);
  assert.ok(seenByPeriod.dusk.includes('CH-18'), `dusk 实际 ${seenByPeriod.dusk}`);
  assert.ok(seenByPeriod.night.includes('CH-14'), `night 实际 ${seenByPeriod.night}`);
  assert.ok(seenByPeriod.night.includes('CH-18'), `night 实际 ${seenByPeriod.night}`);
});

test('A2-G1-13 beastPoolReport：未知 ID 过滤、去重、时段空回退、保底顺位', () => {
  const dirty = beastPoolReport('night', {}, ['CH-03', 'CH-99', 'CH-01', 'CH-03'], 0);
  assert.deepEqual(dirty.pool, ['CH-03', 'CH-01']);
  assert.deepEqual(dirty.dropped, ['CH-99']);
  assert.deepEqual(dirty.inPeriod, ['CH-03', 'CH-01']);
  assert.equal(dirty.fallback, true);
  assert.equal(dirty.p, 0.3);
  assert.deepEqual(dirty.poolTier, ['CH-01', 'CH-03']);

  const pity = beastPoolReport('night', {}, newSaveBeastPool(), 3, {
    unlocked: INITIAL_ROSTER,
  });
  assert.equal(pity.pityActive, true);
  assert.equal(pity.pity.tier, 'beast');
  assert.deepEqual(pity.pity.ids, ['CH-14', 'CH-18']);
  assert.equal(beastPoolReport('night', {}, newSaveBeastPool(), 2).pityActive, false);
});

test('A2-G1-14 missStreak／pity 优先顺序：达到 3 即必出，未达到走常规分级', () => {
  const tags = { flower: 3, damp: 3 };
  const pool = newSaveBeastPool();
  const pity = pickBeast(DAY, 1, 'day', tags, pool, 3, { unlocked: INITIAL_ROSTER });
  assert.equal(pity.reason, 'pity');
  assert.ok(pity.id);

  const normal = pickBeast(DAY, seedWith(DAY, (roll) => roll < 0.55), 'day', tags, pool, 2, {
    unlocked: INITIAL_ROSTER,
  });
  assert.notEqual(normal.reason, 'pity');
  assert.ok(normal.id);
});

