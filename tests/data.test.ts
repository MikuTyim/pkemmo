import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOT_IDS } from '../src/core/constants.ts';
import {
  CODEX_CATEGORY_IDS,
  CONTENT_TARGETS,
  GAME_DATA,
  SHOP_PRICE_RANGE,
  buildShopCatalog,
  codexTarget,
  findPart,
  findSlot,
  loadGameData,
  validateGameData,
  type GameData,
} from '../src/data/index.ts';
import { PART_CATALOG, PATTERN_CATALOG, SLOT_CATALOG } from '../src/data/wardrobe.ts';

test('启动数据：结构校验无错误，数量缺口只报提示', () => {
  const issues = validateGameData(GAME_DATA);
  assert.deepEqual(
    issues.filter((issue) => issue.level === 'error'),
    []
  );
  assert.equal(issues.some((issue) => issue.level === 'warn'), true);
  const loaded = loadGameData();
  assert.equal(loaded.data.revision, 'v3.1-scaffold');
});

test('8 个部位槽位：顺序、类型与标签完整', () => {
  assert.deepEqual(
    SLOT_CATALOG.map((slot) => slot.id),
    [...SLOT_IDS]
  );
  assert.equal(SLOT_CATALOG.length, 8);
  assert.equal(SLOT_CATALOG.find((slot) => slot.id === 'pattern')?.kind, 'pattern');
  assert.equal(SLOT_CATALOG.find((slot) => slot.id === 'palette')?.kind, 'palette');
  assert.equal(SLOT_CATALOG.filter((slot) => slot.kind === 'part').length, 6);
  for (const slot of SLOT_CATALOG) assert.equal(slot.name.length > 0, true);
});

test('装扮与商城结构预留：24 件装扮与 12 件道具的目标已定义', () => {
  assert.equal(CONTENT_TARGETS.parts, 24);
  assert.equal(CONTENT_TARGETS.patterns, 6);
  assert.equal(CONTENT_TARGETS.consumables, 12);
  assert.equal(PART_CATALOG.length, 0);
  assert.equal(PATTERN_CATALOG.length, 0);
  assert.equal(findPart(GAME_DATA, 'not-exist'), null);
  assert.equal(findSlot(GAME_DATA, 'head')?.name, '头部');

  const shop = buildShopCatalog(GAME_DATA);
  assert.equal(shop.currency, 'coin');
  assert.deepEqual(shop.priceRange, {
    part: { min: 40, max: 120 },
    consumable: { min: 10, max: 60 },
  });
  assert.equal(shop.entries.length, GAME_DATA.parts.length + GAME_DATA.consumables.length);
  assert.equal(SHOP_PRICE_RANGE.part.max, 120);
  assert.equal(SHOP_PRICE_RANGE.consumable.min, 10);
});

test('图鉴 5 类目标数量与方案一致', () => {
  assert.deepEqual(CODEX_CATEGORY_IDS, [
    'creatures',
    'visitors',
    'recipes',
    'furniture',
    'mementos',
  ]);
  assert.equal(codexTarget(GAME_DATA, 'creatures'), 3);
  assert.equal(codexTarget(GAME_DATA, 'visitors'), 8);
  assert.equal(codexTarget(GAME_DATA, 'recipes'), 12);
  assert.equal(codexTarget(GAME_DATA, 'furniture'), 20);
  assert.equal(codexTarget(GAME_DATA, 'mementos'), 12);
});

test('缺表报错可读：包含表名与缺失原因', () => {
  const broken = { ...GAME_DATA, visitors: undefined } as unknown as GameData;
  const issues = validateGameData(broken);
  const issue = issues.find((item) => item.table === 'visitors' && item.level === 'error');
  assert.notEqual(issue, undefined);
  assert.match(issue?.message ?? '', /访客/);
  assert.match(issue?.message ?? '', /缺失/);
  assert.throws(() => loadGameData(broken), /访客/);
});

test('重复 id 与非法槽位会阻止启动', () => {
  const duplicated = {
    ...GAME_DATA,
    slots: [...GAME_DATA.slots, GAME_DATA.slots[0]],
  } as GameData;
  const issues = validateGameData(duplicated);
  assert.equal(issues.some((item) => item.level === 'error' && /重复/.test(item.message)), true);

  const badPart = {
    ...GAME_DATA,
    parts: [
      {
        id: 'bad',
        name: '错位装扮',
        slot: 'pattern',
        price: 50,
        unlock: { kind: 'default' },
        artKey: 'bad',
      },
    ],
  } as GameData;
  const badIssues = validateGameData(badPart);
  assert.equal(badIssues.some((item) => item.level === 'error' && /不能放/.test(item.message)), true);
});
