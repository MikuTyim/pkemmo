import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_DATA } from '../src/data/index.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { recomputeYardTags, tagLevel } from '../src/core/homestead.ts';

const catalog = GAME_DATA.furniture;

test('G2 空院：气质返回 []，六标签全灰', () => {
  const result = recomputeYardTags([], catalog);
  assert.deepEqual(result.tags, []);
  assert.deepEqual(result.hits, []);
  assert.equal(result.total, 0);
  assert.deepEqual(Object.values(result.levels), [0, 0, 0, 0, 0, 0]);
});

test('G2 满格：36 件 1×1 全部计入，三档亮度按件数判定', () => {
  const placed = Array.from({ length: 36 }, (_, index) => ({
    id: `P-${index}`,
    furnitureId: 'FU-01',
  }));
  const result = recomputeYardTags(placed, catalog);
  assert.equal(result.total, 36);
  assert.deepEqual(result.tags, ['温暖']);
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
  assert.equal(different.hits[0].count, 2);
});

test('G2 六标签全命中：按件数降序、同件数按白名单顺序', () => {
  const placed = [
    { id: 'A', furnitureId: 'FU-10' }, // 花香 湿润
    { id: 'B', furnitureId: 'FU-12' }, // 花香 阴凉
    { id: 'C', furnitureId: 'FU-06' }, // 温暖 安静
    { id: 'D', furnitureId: 'FU-14' }, // 温暖 阴凉
    { id: 'E', furnitureId: 'FU-03' }, // 向阳
    { id: 'F', furnitureId: 'FU-02' }, // 安静 向阳
  ];
  const result = recomputeYardTags(placed, catalog);
  assert.deepEqual(result.tags, ['花香', '温暖', '安静', '向阳', '阴凉', '湿润']);
  assert.deepEqual(
    result.hits.map((hit) => hit.count),
    [2, 2, 2, 2, 2, 1]
  );
  assert.equal(result.levels['湿润'], 1);
  assert.equal(result.levels['花香'], 1);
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
  assert.deepEqual(result.tags, ['温暖']);
});

test('G2 内容表：24 件、artId 唯一、标签在六类白名单内', () => {
  assert.equal(FURNITURE_CATALOG.length, 24);
  assert.equal(new Set(FURNITURE_CATALOG.map((item) => item.artId)).size, 24);
  const whitelist = ['花香', '温暖', '安静', '向阳', '阴凉', '湿润'];
  for (const item of FURNITURE_CATALOG) {
    for (const tag of item.tags) assert.equal(whitelist.includes(tag), true, `${item.id} ${tag}`);
  }
});
