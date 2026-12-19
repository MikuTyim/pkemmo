import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_DATA } from '../src/data/index.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { recomputeYardTags, tagLevel, yardTagLabels } from '../src/core/homestead.ts';

const catalog = GAME_DATA.furniture;

test('G2 空院：气质计数为 {}，六标签全未亮', () => {
  const result = recomputeYardTags([], catalog);
  assert.deepEqual(result.tags, {});
  assert.deepEqual(result.hits, []);
  assert.equal(result.total, 0);
  assert.deepEqual(Object.values(result.levels), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(yardTagLabels(result.tags), []);
});

test('G2 满格：36 件 1×1 全部计入，三档亮度按件数判定', () => {
  const placed = Array.from({ length: 36 }, (_, index) => ({
    id: `P-${index}`,
    furnitureId: 'FU-01',
  }));
  const result = recomputeYardTags(placed, catalog);
  assert.equal(result.total, 36);
  assert.deepEqual(result.tags, { warm: 36 });
  assert.equal(result.hits[0].tag, 'warm');
  assert.equal(result.hits[0].count, 36);
  assert.equal(result.hits[0].level, 2);
  assert.equal(tagLevel(1), 1);
  assert.equal(tagLevel(2), 1);
  assert.equal(tagLevel(3), 2);
});

test('G2 重复放置：同一实例 id 只算一次，不同实例同款各算一次', () => {
  const sameInstance = recomputeYardTags(
    [
      { id: 'P-1', furnitureId: 'FU-10' },
      { id: 'P-1', furnitureId: 'FU-10' },
    ],
    catalog
  );
  assert.equal(sameInstance.total, 1);
  assert.equal(sameInstance.hits[0].count, 1);

  const different = recomputeYardTags(
    [
      { id: 'P-1', furnitureId: 'FU-10' },
      { id: 'P-2', furnitureId: 'FU-10' },
    ],
    catalog
  );
  assert.equal(different.total, 2);
  assert.deepEqual(different.tags, { flower: 2, damp: 2 });
  assert.equal(different.levels.flower, 1);
  assert.equal(different.levels.damp, 1);
});

test('G2 六标签全命中：按件数降序、同件数按 P-11 排序号', () => {
  const placed = [
    { id: 'A', furnitureId: 'FU-10' }, // 花香 湿润
    { id: 'B', furnitureId: 'FU-12' }, // 花香 阴凉
    { id: 'C', furnitureId: 'FU-06' }, // 温暖 安静
    { id: 'D', furnitureId: 'FU-14' }, // 温暖 阴凉
    { id: 'E', furnitureId: 'FU-03' }, // 向阳
    { id: 'F', furnitureId: 'FU-02' }, // 安静 向阳
  ];
  const result = recomputeYardTags(placed, catalog);
  // P-11 排序号：向阳 1、花香 2、安静 3、湿润 4、温暖 5、阴凉 6
  assert.deepEqual(result.hits.map((hit) => hit.tag), [
    'sun',
    'flower',
    'quiet',
    'warm',
    'shade',
    'damp',
  ]);
  assert.deepEqual(
    result.hits.map((hit) => hit.count),
    [2, 2, 2, 2, 2, 1]
  );
  assert.deepEqual(result.tags, {
    sun: 2,
    flower: 2,
    quiet: 2,
    warm: 2,
    shade: 2,
    damp: 1,
  });
  assert.equal(result.levels.damp, 1);
  assert.equal(result.levels.flower, 1);
});

test('G2 三件同标签转明亮：1–2 微亮，≥3 明亮', () => {
  const two = recomputeYardTags(
    [
      { id: 'A', furnitureId: 'FU-10' },
      { id: 'B', furnitureId: 'FU-10' },
    ],
    catalog
  );
  assert.equal(two.levels.flower, 1);
  assert.equal(two.levels.damp, 1);

  const three = recomputeYardTags(
    [
      { id: 'A', furnitureId: 'FU-10' },
      { id: 'B', furnitureId: 'FU-10' },
      { id: 'C', furnitureId: 'FU-10' },
    ],
    catalog
  );
  assert.equal(three.levels.flower, 2);
  assert.equal(three.levels.damp, 2);
  assert.deepEqual(three.tags, { flower: 3, damp: 3 });
});

test('G2 确定性：同输入同输出，输入顺序不影响结果', () => {
  const placed = [
    { id: 'A', furnitureId: 'FU-10' },
    { id: 'B', furnitureId: 'FU-06' },
    { id: 'C', furnitureId: 'FU-03' },
  ];
  const first = recomputeYardTags(placed, catalog);
  const second = recomputeYardTags(placed, catalog);
  const reversed = recomputeYardTags(placed.slice().reverse(), catalog);
  assert.deepEqual(first, second);
  assert.deepEqual(first.tags, reversed.tags);
  assert.deepEqual(first.hits, reversed.hits);
});

test('G2 未知家具忽略，不进件数也不进标签', () => {
  const result = recomputeYardTags(
    [
      { id: 'A', furnitureId: 'FU-99' },
      { id: 'B', furnitureId: 'FU-01' },
    ],
    catalog
  );
  assert.equal(result.total, 1);
  assert.deepEqual(result.tags, { warm: 1 });
});

test('G2 内容表：24 件、artId 唯一、标签在六类白名单内', () => {
  assert.equal(FURNITURE_CATALOG.length, 24);
  assert.equal(new Set(FURNITURE_CATALOG.map((item) => item.artId)).size, 24);
  const whitelist = ['花香', '温暖', '安静', '向阳', '阴凉', '湿润'];
  for (const item of FURNITURE_CATALOG) {
    for (const tag of item.tags) assert.equal(whitelist.includes(tag), true, `${item.id} ${tag}`);
  }
});
