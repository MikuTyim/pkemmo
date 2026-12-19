import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARRIVAL,
  BEAST_TAG_LABEL,
  BEAST_TAG_LEVEL,
  BEAST_TRAITS,
  arrivalPool,
  beastBaseScore,
  beastScore,
  beastTagHits,
  beastTraits,
  periodPool,
  tagWeight,
  type ArrivalPeriod,
} from '../src/data/arrival.ts';
import { ROSTER } from '../src/data/roster.ts';
import { tagLevel } from '../src/core/homestead.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();

test('P-11 §4：30 只来客字段与名册一一对应，每只 2 标签、1–2 时段', () => {
  assert.equal(BEAST_TRAITS.length, 30);
  assert.equal(new Set(BEAST_TRAITS.map((item) => item.id)).size, 30);
  const rosterIds = new Set(ROSTER.map((entry) => entry.id));
  for (const traits of BEAST_TRAITS) {
    assert.equal(rosterIds.has(traits.id), true, traits.id);
    assert.equal(traits.favTags.length, 2, traits.id);
    assert.equal(traits.periods.length >= 1 && traits.periods.length <= 2, true, traits.id);
  }
  const tagCount = BEAST_TRAITS.reduce((sum, item) => sum + item.favTags.length, 0);
  assert.equal(tagCount, 60);
  const periods: ArrivalPeriod[] = ['dawn', 'day', 'dusk', 'night'];
  assert.deepEqual(
    periods.map((period) => BEAST_TRAITS.filter((item) => item.periods.includes(period)).length),
    [11, 16, 11, 14]
  );
});

test('P-11 §5：新档候选池 6 只，四时段各 3 只；全解锁 30 只', () => {
  const newSaveUnlocked = ['CH-01', 'CH-06', 'CH-11'];
  const pool = arrivalPool(newSaveUnlocked, ROSTER);
  assert.equal(pool.length, ARRIVAL.poolNewSave);
  assert.deepEqual(pool, ['CH-01', 'CH-06', 'CH-11', 'CH-04', 'CH-14', 'CH-18']);
  const periods: ArrivalPeriod[] = ['dawn', 'day', 'dusk', 'night'];
  assert.deepEqual(
    periods.map((period) => periodPool(pool, period).length),
    [3, 3, 3, 3]
  );
  const all = arrivalPool(
    ROSTER.map((entry) => entry.id),
    ROSTER
  );
  assert.equal(all.length, 30);
  assert.equal(new Set(all).size, 30);
});

test('P-11 §8：单标签权重封顶 6，负数与非数按 0', () => {
  assert.equal(tagWeight(0), 0);
  assert.equal(tagWeight(2.9), 2);
  assert.equal(tagWeight(6), 6);
  assert.equal(tagWeight(9), 6);
  assert.equal(tagWeight(-3), 0);
  assert.equal(tagWeight(Number.NaN), 0);
});

test('P-11 §8：命中 2 标签取权重和，命中 1 标签取单权重，空命中为 1', () => {
  const tags = { sun: 5, flower: 2, quiet: 9 } as const;
  // CH-03：向阳 + 花香 = 5 + 2
  assert.equal(beastTagHits(tags, 'CH-03'), 2);
  assert.equal(beastBaseScore(tags, 'CH-03'), 7);
  // CH-09：阴凉 + 安静，只命中安静且封顶 6
  assert.equal(beastTagHits(tags, 'CH-09'), 1);
  assert.equal(beastBaseScore(tags, 'CH-09'), 6);
  // CH-05：温暖 + 安静，只命中安静
  assert.equal(beastBaseScore(tags, 'CH-05'), 6);
  // 全不命中回落到 1
  assert.equal(beastBaseScore({ damp: 1 }, 'CH-05'), 1);
  assert.equal(beastBaseScore(tags, 'CH-99'), 0);
});

test('P-11 §8：新鲜度 ×2，昨日同只在有替代时权重 0，唯一候选不降权', () => {
  const tags = { sun: 5, flower: 2 } as const;
  const fresh = beastScore({
    tags,
    id: 'CH-03',
    visits: 0,
    lastBeastId: null,
    candidateCount: 3,
  });
  assert.equal(fresh, 14);
  const repeat = beastScore({
    tags,
    id: 'CH-03',
    visits: 2,
    lastBeastId: null,
    candidateCount: 3,
  });
  assert.equal(repeat, 7);
  const yesterday = beastScore({
    tags,
    id: 'CH-03',
    visits: 0,
    lastBeastId: 'CH-03',
    candidateCount: 3,
  });
  assert.equal(yesterday, 0);
  const onlyOne = beastScore({
    tags,
    id: 'CH-03',
    visits: 0,
    lastBeastId: 'CH-03',
    candidateCount: 1,
  });
  assert.equal(onlyOne, 14);
});

test('P-11 §2：三档阈值与 homestead 同源（0／1–2／≥3）', () => {
  assert.equal(BEAST_TAG_LEVEL.unlit, 0);
  assert.equal(BEAST_TAG_LEVEL.softMin, 1);
  assert.equal(BEAST_TAG_LEVEL.softMax, 2);
  assert.equal(BEAST_TAG_LEVEL.litMin, 3);
  assert.equal(tagLevel(0), BEAST_TAG_LEVEL.unlit);
  assert.equal(tagLevel(1), 1);
  assert.equal(tagLevel(2), 1);
  assert.equal(tagLevel(3), 2);
  assert.deepEqual(Object.values(BEAST_TAG_LABEL), ['花香', '温暖', '安静', '向阳', '阴凉', '湿润']);
  assert.equal(beastTraits('CH-04')?.favTags.join(','), 'damp,flower');
  assert.equal(beastTraits('CH-99'), null);
  assert.equal(ARRIVAL.baseP, 0.3);
  assert.equal(ARRIVAL.tagP, 0.55);
  assert.equal(ARRIVAL.pityThreshold, 3);
  assert.equal(ARRIVAL.yesterdayMult, 0);
  assert.equal(NOW > 0, true);
});
