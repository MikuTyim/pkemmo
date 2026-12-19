import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave, type SaveData } from '../src/core/save.ts';

/**
 * A-1 批次 3：homestead.ver 写回 2 与旧档三档迁移。
 * 三档口径：
 *  ① 纯旧档：无 ver，placed 只有 x/y（无 cx/cy/rot）
 *  ② 半新档：ver=1，placed 已带 cx/cy/rot，x/y 仍是旧值
 *  ③ 已迁移：ver=2，placed 字段完整
 */

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();

function baseSave(): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

/** 用 JSON 往返拿到可改写的旧档结构 */
function rawSave(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(baseSave())) as Record<string, unknown>;
}

function parse(raw: Record<string, unknown>) {
  const parsed = parseSave(raw, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) throw new Error(parsed.detail);
  return parsed.data;
}

test('迁移① 纯旧档：无 ver 时折算 cx/cy，rot 补 0，x/y 原样保留，ver 写回 2', () => {
  const raw = rawSave();
  raw.homestead = {
    owned: ['FU-01'],
    placed: [
      { id: 'A', furnitureId: 'FU-01', x: 0.2, y: 0.4 },
      { id: 'B', furnitureId: 'FU-10', x: 0.9, y: 0.6 },
    ],
  };
  const data = parse(raw);
  assert.equal(data.homestead.ver, 2);
  assert.equal(data.homestead.owned[0], 'FU-01');
  assert.deepEqual(
    data.homestead.placed.map((item) => [item.id, item.cx, item.cy, item.rot]),
    [
      ['A', 1, 2, 0],
      ['B', 5, 3, 0],
    ]
  );
  // 旧坐标只读兼容，不按格坐标回写
  assert.equal(data.homestead.placed[0].x, 0.2);
  assert.equal(data.homestead.placed[0].y, 0.4);
  assert.equal(data.homestead.placed[1].x, 0.9);
});

test('迁移② 半新档：ver=1 已有 cx/cy/rot，保留格坐标，不重算 x/y，ver 写回 2', () => {
  const raw = rawSave();
  raw.homestead = {
    ver: 1,
    placed: [
      { id: 'A', furnitureId: 'FU-06', x: 0.1, y: 0.1, cx: 1, cy: 1, rot: 90 },
    ],
  };
  const data = parse(raw);
  assert.equal(data.homestead.ver, 2);
  const placed = data.homestead.placed[0];
  assert.equal(placed.cx, 1);
  assert.equal(placed.cy, 1);
  assert.equal(placed.rot, 90);
  assert.equal(placed.x, 0.1);
  assert.equal(placed.y, 0.1);
});

test('迁移③ 已迁移档：ver=2 完整字段原样保留，非法坐标仍被拦截', () => {
  const raw = rawSave();
  raw.homestead = {
    ver: 2,
    placed: [
      { id: 'A', furnitureId: 'FU-02', x: 0.5, y: 0.5, cx: 2, cy: 3, rot: 180, layer: 0, color: 2 },
      { id: 'B', furnitureId: 'FU-06', x: 0.5, y: 0.5, cx: 5, cy: 5, rot: 0 },
      { id: 'C', furnitureId: 'FU-01', x: 0.5, y: 0.5, cx: 1.5, cy: 1, rot: 0 },
    ],
  };
  const data = parse(raw);
  assert.equal(data.homestead.ver, 2);
  assert.deepEqual(
    data.homestead.placed.map((item) => [item.id, item.cx, item.cy, item.rot, item.color]),
    [['A', 2, 3, 180, 2]]
  );
});

test('旧档 tags 数组迁移：从 placed 重算为 Record<TagId, number>', () => {
  const raw = rawSave();
  raw.homestead = {
    ver: 2,
    tags: ['花香', '湿润'],
    placed: [
      { id: 'A', furnitureId: 'FU-10', x: 0.1, y: 0.1, cx: 0, cy: 0, rot: 0 },
      { id: 'B', furnitureId: 'FU-10', x: 0.2, y: 0.1, cx: 1, cy: 0, rot: 0 },
      { id: 'C', furnitureId: 'FU-10', x: 0.3, y: 0.1, cx: 2, cy: 0, rot: 0 },
    ],
  };
  const data = parse(raw);
  assert.deepEqual(data.homestead.tags, { flower: 3, damp: 3 });
  assert.deepEqual(Object.keys(data.homestead.tags).sort(), ['damp', 'flower']);
});

test('A1-MIG-07 旧档重叠件退回 owned，已下架 id 被白名单丢弃，合法件保留', () => {
  const raw = rawSave();
  raw.homestead = {
    ver: 1,
    owned: [],
    placed: [
      { id: 'A', furnitureId: 'FU-01', x: 0.1, y: 0.1, cx: 0, cy: 0 },
      // FU-03 占 (1,1)～(2,2)
      { id: 'B', furnitureId: 'FU-03', x: 0.2, y: 0.2, cx: 1, cy: 1 },
      // FU-02 与 FU-03 重叠
      { id: 'C', furnitureId: 'FU-02', x: 0.3, y: 0.3, cx: 2, cy: 2 },
      // FU-11 与 FU-03 同格重叠
      { id: 'D', furnitureId: 'FU-11', x: 0.2, y: 0.2, cx: 1, cy: 1 },
      // 已下架家具：不在当前 24 件表内
      { id: 'E', furnitureId: 'FU-99', x: 0.5, y: 0.5, cx: 5, cy: 5 },
    ],
  };
  const data = parse(raw);
  // 合法件保留：FU-01、FU-03
  assert.deepEqual(
    data.homestead.placed.map((item) => item.furnitureId),
    ['FU-01', 'FU-03']
  );
  // 重叠件不丢：退回 owned；已下架的 FU-99 不在 24 件表内，按 owned 白名单丢弃
  assert.deepEqual(
    data.homestead.owned.slice().sort(),
    ['FU-01', 'FU-02', 'FU-03', 'FU-11']
  );
  assert.equal(data.homestead.owned.includes('FU-99'), false);
  assert.equal(data.homestead.owned.length, 4);
  // 气质只按保留在院里的件重算
  assert.deepEqual(data.homestead.tags, { sun: 1, warm: 1 });
});

test('旧档缺 tags：从 placed 重算，空院得到 {}', () => {
  const raw = rawSave();
  raw.homestead = { ver: 2, placed: [] };
  const data = parse(raw);
  assert.deepEqual(data.homestead.tags, {});

  const furnished = rawSave();
  furnished.homestead = {
    ver: 2,
    placed: [{ id: 'A', furnitureId: 'FU-01', x: 0.5, y: 0.5, cx: 2, cy: 2, rot: 0 }],
  };
  const parsed = parse(furnished);
  assert.deepEqual(parsed.homestead.tags, { warm: 1 });
});

test('旧档门口包裹：doorGift 迁到 doorQueue 队首，与已有队列串行不覆盖', () => {
  const raw = rawSave();
  const visitors = raw.visitors as Record<string, unknown>;
  visitors.doorGift = { from: 'VS-01', itemId: 'wood', dayKey: '2026-12-18' };
  visitors.doorQueue = [{ from: 'CH-04', itemId: 'dew', dayKey: '2026-12-19' }];
  const data = parse(raw);
  assert.deepEqual(
    data.visitors.doorQueue.map((gift) => `${gift.from}:${gift.itemId}`),
    ['VS-01:wood', 'CH-04:dew']
  );
});

test('旧档门口包裹：只有 doorGift 时迁成单元素队列；重复迁移不重复入队', () => {
  const raw = rawSave();
  const visitors = raw.visitors as Record<string, unknown>;
  visitors.doorGift = { from: 'VS-02', itemId: 'fiber', dayKey: '2026-12-18' };
  const once = parse(raw);
  assert.deepEqual(
    once.visitors.doorQueue.map((gift) => gift.from),
    ['VS-02']
  );
  const twice = parse(JSON.parse(JSON.stringify(once)) as Record<string, unknown>);
  assert.deepEqual(
    twice.visitors.doorQueue.map((gift) => gift.from),
    ['VS-02']
  );
});

test('相册迁移：旧 8 槽转条目，超出 30 条截断（新在前）', () => {
  const short = rawSave();
  short.album = {
    slots: [{ id: 'P-1', subjectId: 'CH-01', dayKey: '2026-12-18', at: NOW }],
  };
  const migrated = parse(short);
  assert.equal(migrated.album.entries.length, 1);
  assert.equal(migrated.album.entries[0]?.id, 'P-1');
  assert.equal(migrated.album.entries[0]?.slots.length, 0);

  const long = rawSave();
  long.album = {
    slots: Array.from({ length: 40 }, (_, index) => ({
      id: `P-${index}`,
      subjectId: 'CH-01',
      dayKey: '2026-12-18',
      at: NOW + index,
    })),
  };
  const trimmed = parse(long);
  assert.equal(trimmed.album.entries.length, 30);
  assert.equal(trimmed.album.entries[0]?.id, 'P-39');
  assert.equal(trimmed.album.entries[29]?.id, 'P-10');
});

function pendingFixture(metVisitors: number): Record<string, unknown> {
  const raw = rawSave();
  raw.homestead = { ver: 2, owned: [], placed: [] };
  raw.visitors = {
    ...(raw.visitors as Record<string, unknown>),
    pendingGift: ['FU-09', 'FU-10', 'FU-15', 'FU-16', 'FU-20', 'RC-04', 'RC-06', 'RC-07'].map(
      (id) => ({ id, from: id.startsWith('FU') ? 'VS-01' : 'VS-02', dayKey: '2026-12-18' })
    ),
  };
  raw.codex = {
    ...(raw.codex as Record<string, unknown>),
    visitors: ['VS-01', 'VS-02', 'VS-03', 'VS-04', 'VS-05'].slice(0, metVisitors),
  };
  return raw;
}

test('pendingGift 补发：5 件家具幂等移入 owned，3 食谱保留，读两次不增长', () => {
  const raw = pendingFixture(4);
  const first = parse(raw);
  assert.deepEqual(first.homestead.owned.slice().sort(), [
    'FU-09',
    'FU-10',
    'FU-15',
    'FU-16',
    'FU-18',
    'FU-20',
  ]);
  assert.deepEqual(
    first.visitors.pendingGift.map((gift) => gift.id).sort(),
    ['RC-04', 'RC-06', 'RC-07']
  );

  const second = parse(raw);
  assert.deepEqual(second.homestead.owned, first.homestead.owned);
  assert.deepEqual(second.visitors.pendingGift, first.visitors.pendingGift);
});

test('FU-18 条件发放：访客 <4 不发，达到 4 后幂等补发', () => {
  const raw = pendingFixture(3);
  const before = parse(raw);
  assert.equal(before.homestead.owned.includes('FU-18'), false);
  assert.equal(before.homestead.owned.length, 5);

  (raw.codex as Record<string, unknown>).visitors = ['VS-01', 'VS-02', 'VS-03', 'VS-04'];
  const after = parse(raw);
  assert.equal(after.homestead.owned.includes('FU-18'), true);
  assert.equal(after.homestead.owned.length, 6);

  const again = parse(raw);
  assert.deepEqual(again.homestead.owned, after.homestead.owned);
});
