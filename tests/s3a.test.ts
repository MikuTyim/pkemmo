/**
 * S3a · 晨间定场（morning.ts）的取词与回退断言。
 *
 * 覆盖：5 个锚点按已摆家具回退、06:00 逻辑日边界、7 日正文不重复、
 * 以及正文/锚点文案不出现任何家具名。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MORNING_ANCHORS,
  MORNING_BODY,
  pickMorning,
  RECENT_DAYS,
} from '../src/data/morning.ts';
import { dayKey } from '../src/core/time.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';

const DAY = 86_400_000;
const NOON = Date.parse('2026-12-20T12:00:00+08:00');

test('5 个锚点：self + 灶 / 窗（两件成套）/ 门', () => {
  const ids = MORNING_ANCHORS.map((row) => row.id);
  assert.deepEqual(ids, ['self', 'FU-07', 'FU-08', 'FU-17', 'FU-23']);
  const windowPair = MORNING_ANCHORS.filter((row) => row.id === 'FU-07' || row.id === 'FU-23');
  assert.equal(windowPair.length, 2);
  for (const row of windowPair) assert.deepEqual(row.needs, ['FU-07', 'FU-23']);
  assert.deepEqual(MORNING_ANCHORS.find((row) => row.id === 'FU-08')?.needs, ['FU-08']);
  assert.deepEqual(MORNING_ANCHORS.find((row) => row.id === 'FU-17')?.needs, ['FU-17']);
  assert.deepEqual(MORNING_ANCHORS[0].needs, []);
});

test('按已摆家具回退：没摆到就用 self，摆到才出对应锚点', () => {
  assert.equal(pickMorning('2026-12-20', 0, { placed: [] }).anchorId, 'self');
  assert.equal(pickMorning('2026-12-20', 0, { placed: ['FU-01'] }).anchorId, 'self');
  // 窗是两件套：只摆一件不算
  assert.equal(pickMorning('2026-12-20', 0, { placed: ['FU-07'] }).anchorId, 'self');
  assert.equal(pickMorning('2026-12-20', 0, { placed: ['FU-23'] }).anchorId, 'self');

  const stove = pickMorning('2026-12-20', 0, { placed: ['FU-08'] });
  assert.equal(stove.anchorId, 'FU-08');
  assert.ok(stove.text.includes('灶'));
  const door = pickMorning('2026-12-20', 0, { placed: ['FU-17'] });
  assert.equal(door.anchorId, 'FU-17');
  assert.ok(door.text.includes('门口'));
  const window = pickMorning('2026-12-20', 0, { placed: ['FU-07', 'FU-23'] });
  assert.ok(['FU-07', 'FU-23'].includes(window.anchorId));
  assert.ok(window.text.includes('窗'));
});

test('06:00 边界：05:59:59 仍算前一日，06:00 换新一场', () => {
  const before = Date.parse('2026-12-20T05:59:59+08:00');
  const after = Date.parse('2026-12-20T06:00:00+08:00');
  assert.equal(dayKey(before), '2026-12-19');
  assert.equal(dayKey(after), '2026-12-20');
  const a = pickMorning(dayKey(before), 0, { placed: [] });
  const b = pickMorning(dayKey(after), 0, { placed: [] });
  assert.equal(a.bodyId === b.bodyId && a.anchorId === b.anchorId, false);
  assert.equal(b.text.startsWith(MORNING_BODY.find((row) => row.id === b.bodyId)?.text ?? '?'), true);
});

test('7 日正文不重复：逐日把用过的 id 压进历史并只留最近 6 条', () => {
  let used: string[] = [];
  const seen: string[] = [];
  for (let day = 0; day < RECENT_DAYS + 1; day += 1) {
    const key = dayKey(NOON + day * DAY);
    const pick = pickMorning(key, 0, { used, placed: [] });
    assert.equal(used.includes(pick.bodyId), false);
    seen.push(pick.bodyId);
    used = [pick.bodyId, ...used].slice(0, RECENT_DAYS);
    assert.ok(used.length <= RECENT_DAYS);
  }
  assert.equal(new Set(seen).size, RECENT_DAYS + 1);
});

test('文案不出现未获得家具名：18 句正文与 5 个锚点都不含家具表名称', () => {
  const texts = [
    ...MORNING_BODY.map((row) => row.text),
    ...MORNING_ANCHORS.map((row) => row.text),
  ];
  for (const def of FURNITURE_CATALOG) {
    for (const text of texts) assert.equal(text.includes(def.name), false, `${def.name} @ ${text}`);
  }
  // 未摆家具时，句子只由正文 + self 锚点组成
  const bare = pickMorning('2026-12-20', 0, { placed: [] });
  const anchor = MORNING_ANCHORS.find((row) => row.id === 'self');
  assert.equal(bare.text.endsWith(anchor?.text ?? '?'), true);
});
