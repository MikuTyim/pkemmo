import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OBSERVATIONS,
  OBSERVATION_UNLOCK_VISITS,
  observationFor,
  observationUnlocked,
} from '../src/data/observations.ts';
import { ROSTER } from '../src/data/roster.ts';

const HAN = /[\u4e00-\u9fa5]/g;

test('A2-B-06 / P12-01～05：30 段齐、字数达标、全表与锚点去重', () => {
  assert.equal(OBSERVATIONS.length, 30);
  assert.equal(new Set(OBSERVATIONS.map((item) => item.id)).size, 30);
  assert.deepEqual(
    OBSERVATIONS.map((item) => item.id).sort(),
    ROSTER.map((item) => item.id).sort()
  );
  for (const item of OBSERVATIONS) {
    const han = (item.text.match(HAN) ?? []).length;
    assert.ok(han >= 60 && han <= 90, `${item.id} 汉字 ${han}`);
    assert.ok(Array.from(item.text).length <= 90, `${item.id} 总字符越界`);
  }
  assert.equal(new Set(OBSERVATIONS.map((item) => item.text)).size, 30);
  assert.equal(new Set(OBSERVATIONS.map((item) => item.anchor)).size, 30);
});

test('P12-11：单段逗号 ≤6（V1.1 润色后 30/30）', () => {
  const rows = OBSERVATIONS.map((item) => ({
    id: item.id,
    count: (item.text.match(/，/g) ?? []).length,
  }));
  const bad = rows.filter((row) => row.count > 6);
  assert.deepEqual(bad, [], `逗号超标：${bad.map((row) => `${row.id}=${row.count}`).join('、')}`);
  assert.ok(Math.min(...rows.map((row) => row.count)) >= 4);
});

test('A2-B-06 / P12-06～08：禁用词、阈值词与族/性格对齐', () => {
  const banned = ['颜色', '换色', '配色', '染色', '稀有', '概率', '捕捉', '失败', '错过', '来不及'];
  for (const item of OBSERVATIONS) {
    for (const token of banned) assert.ok(!item.text.includes(token), `${item.id} 含 ${token}`);
    assert.ok(!/[0-9０-９]|版本|概率|稀有/.test(item.text), `${item.id} 含阈值/版本词`);
    const roster = ROSTER.find((row) => row.id === item.id);
    assert.ok(roster, `${item.id} 不在名册`);
    assert.equal(item.family, roster.family);
    assert.equal(item.name, roster.name);
  }
});

test('A2-B-08 / P12-12：观察文按到访次数解锁，0 次不出文案', () => {
  assert.equal(OBSERVATION_UNLOCK_VISITS, 1);
  assert.equal(observationUnlocked(0), false);
  assert.equal(observationUnlocked(1), true);
  assert.equal(observationUnlocked(2), true);
  assert.equal(observationUnlocked(9), true);
  assert.equal(observationUnlocked(Number.NaN), false);
  assert.equal(observationFor('CH-01')?.id, 'CH-01');
  assert.equal(observationFor('CH-99'), null);
  assert.equal(observationFor(null), null);
});
