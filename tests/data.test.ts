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
import { UNLOCK_NOTES } from '../src/data/roster.ts';

test('启动数据：结构校验无错误，数量缺口为 0', () => {
  const issues = validateGameData(GAME_DATA);
  assert.deepEqual(issues, []);
  const loaded = loadGameData();
  assert.equal(loaded.data.revision, 'v3.2-content');
  assert.deepEqual(loaded.issues, []);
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

test('装扮与商城：24 件装扮与 12 件道具全部落库', () => {
  assert.equal(CONTENT_TARGETS.parts, 24);
  assert.equal(CONTENT_TARGETS.patterns, 6);
  assert.equal(CONTENT_TARGETS.consumables, 12);
  assert.equal(PART_CATALOG.length, 24);
  assert.equal(PATTERN_CATALOG.length, 6);
  assert.equal(findPart(GAME_DATA, 'DR-01')?.name, '芽冠发卡');
  assert.equal(findPart(GAME_DATA, 'not-exist'), null);
  assert.equal(findSlot(GAME_DATA, 'head')?.name, '头部');

  const shop = buildShopCatalog(GAME_DATA);
  assert.equal(shop.currency, 'coin');
  assert.deepEqual(shop.priceRange, {
    part: { min: 40, max: 120 },
    consumable: { min: 10, max: 60 },
  });
  assert.equal(shop.entries.length, 36);
  assert.equal(shop.entries.filter((entry) => entry.source === 'part').length, 24);
  assert.equal(shop.entries.filter((entry) => entry.source === 'consumable').length, 12);
  assert.equal(SHOP_PRICE_RANGE.part.max, 120);
  assert.equal(SHOP_PRICE_RANGE.consumable.min, 10);
});

test('图鉴 5 类目标数量与方案一致（成就为第 6 分类，不计入分母）', () => {
  assert.deepEqual(CODEX_CATEGORY_IDS, [
    'creatures',
    'visitors',
    'recipes',
    'furniture',
    'mementos',
    'achievements',
  ]);
  assert.equal(codexTarget(GAME_DATA, 'creatures'), 30);
  assert.equal(codexTarget(GAME_DATA, 'visitors'), 8);
  assert.equal(codexTarget(GAME_DATA, 'recipes'), 12);
  assert.equal(codexTarget(GAME_DATA, 'furniture'), 24);
  assert.equal(codexTarget(GAME_DATA, 'mementos'), 12);
  assert.equal(codexTarget(GAME_DATA, 'achievements'), 12);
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
        description: '测试',
        freeWhenUnlocked: false,
        unlock: { kind: 'default', note: '测试' },
        artKey: 'bad',
      },
    ],
  } as GameData;
  const badIssues = validateGameData(badPart);
  assert.equal(badIssues.some((item) => item.level === 'error' && /不能放/.test(item.message)), true);
});

test('P-05 首发数量：11 类内容全部到位', () => {
  const counts = {
    species: GAME_DATA.species.length,
    slots: GAME_DATA.slots.length,
    parts: GAME_DATA.parts.length,
    patterns: GAME_DATA.patterns.length,
    visitors: GAME_DATA.visitors.length,
    furniture: GAME_DATA.furniture.length,
    recipes: GAME_DATA.recipes.length,
    mementos: GAME_DATA.mementos.length,
    journal: GAME_DATA.journalTemplates.length,
    achievements: GAME_DATA.achievements.length,
    dialogue: GAME_DATA.dialogue.length,
    dailyGoals: GAME_DATA.dailyGoals.length,
    consumables: GAME_DATA.consumables.length,
  };
  assert.deepEqual(counts, {
    species: 3,
    slots: 8,
    parts: 24,
    patterns: 6,
    visitors: 8,
    furniture: 24,
    recipes: 12,
    mementos: 12,
    journal: 30,
    achievements: 12,
    dialogue: 100,
    dailyGoals: 8,
    consumables: 12,
  });
  assert.equal(GAME_DATA.visitors[0]?.id, 'VS-01');
  assert.equal(GAME_DATA.visitors.at(-1)?.id, 'VS-08');
  assert.equal(GAME_DATA.recipes[0]?.id, 'RC-01');
  assert.equal(GAME_DATA.recipes.at(-1)?.id, 'RC-12');
  assert.equal(GAME_DATA.journalTemplates[0]?.id, 'JN-01');
  assert.equal(GAME_DATA.journalTemplates.at(-1)?.id, 'JN-30');
  assert.equal(GAME_DATA.dialogue[0]?.id, 'A-01');
  assert.equal(GAME_DATA.dialogue.at(-1)?.id, 'G-10');
  assert.equal(GAME_DATA.dailyGoals.at(-1)?.id, 'DG-8');
});

test('P-06 价格：装扮 1910、道具 346、6 件条件免费 600', () => {
  const partTotal = GAME_DATA.parts.reduce((sum, part) => sum + part.price, 0);
  const freeParts = GAME_DATA.parts.filter((part) => part.freeWhenUnlocked);
  const freeTotal = freeParts.reduce((sum, part) => sum + part.price, 0);
  const itemTotal = GAME_DATA.consumables.reduce((sum, item) => sum + item.price, 0);
  assert.equal(partTotal, 1910);
  assert.equal(freeParts.length, 6);
  assert.equal(freeTotal, 600);
  assert.equal(partTotal - freeTotal, 1310);
  assert.equal(itemTotal, 346);
  assert.deepEqual(
    GAME_DATA.parts.map((part) => part.id),
    Array.from({ length: 24 }, (_, index) => `DR-${String(index + 1).padStart(2, '0')}`)
  );
  assert.deepEqual(
    GAME_DATA.consumables.map((item) => item.id),
    Array.from({ length: 12 }, (_, index) => `IT-${String(index + 1).padStart(2, '0')}`)
  );
  const categories = GAME_DATA.consumables.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(categories, { food: 4, material: 3, sticker: 3, postcard: 2 });
  for (const part of GAME_DATA.parts) {
    assert.equal(part.price >= 40 && part.price <= 120, true, part.id);
    assert.equal(part.artKey, 'A-08');
    assert.equal(part.unlock.note.length > 0, true);
  }
  const freeIds = freeParts.map((part) => part.id);
  assert.deepEqual(freeIds, ['DR-03', 'DR-05', 'DR-07', 'DR-12', 'DR-19', 'DR-24']);
  assert.equal(GAME_DATA.consumables.filter((item) => item.freeWhenUnlocked).length, 2);
  assert.equal(
    GAME_DATA.achievements.reduce((sum, achievement) => sum + achievement.coins, 0),
    240
  );
  assert.equal(GAME_DATA.consumables.filter((item) => item.repeatable).length, 10);
});

test('P-03 文案：访客故事、食谱、手帐、成就、纪念、台词可读', () => {
  for (const visitor of GAME_DATA.visitors) {
    assert.equal(visitor.arrivalLines.length >= 1, true, visitor.id);
    const length = Array.from(visitor.story).length;
    assert.equal(length >= 90 && length <= 150, true, `${visitor.id}:${length}`);
    assert.equal(visitor.friendGiftId.startsWith('FU-') || visitor.friendGiftId.startsWith('RC-'), true);
    assert.equal(visitor.firstMeetCoins, 10);
    assert.equal(visitor.friendCoins, 10);
  }
  for (const recipe of GAME_DATA.recipes) {
    assert.equal(recipe.ingredients.length > 0, true, recipe.id);
    assert.equal(recipe.description.length > 0, true, recipe.id);
    assert.equal(recipe.reaction.length > 0, true, recipe.id);
  }
  for (const entry of GAME_DATA.journalTemplates) {
    assert.equal(entry.trigger.length > 0, true, entry.id);
    assert.equal(Array.from(entry.text).length <= 40, true, entry.id);
  }
  for (const achievement of GAME_DATA.achievements) {
    assert.equal(achievement.coins, 20, achievement.id);
    assert.equal(achievement.condition.length > 0, true, achievement.id);
  }
  for (const memento of GAME_DATA.mementos) {
    assert.equal(memento.flavor.length > 0, true, memento.id);
  }
  for (const line of GAME_DATA.dialogue) {
    assert.equal(Array.from(line.text).length <= 24, true, line.id);
    assert.equal(line.trigger.length > 0, true, line.id);
  }
  assert.deepEqual(
    GAME_DATA.mementos.map((memento) => memento.id),
    Array.from({ length: 12 }, (_, index) => `ME-${String(index + 1).padStart(2, '0')}`)
  );
});

test('P-01 每日目标池：DG-1 至 DG-8，DG-7 为条件型', () => {
  assert.deepEqual(
    GAME_DATA.dailyGoals.map((goal) => goal.id),
    Array.from({ length: 8 }, (_, index) => `DG-${index + 1}`)
  );
  assert.equal(GAME_DATA.dailyGoals.filter((goal) => goal.kind === 'conditional').length, 1);
  assert.equal(GAME_DATA.dailyGoals[6]?.metric, 'visitor_interact');
});

test('P-08 修订稿：30 组外观两两不同，来源 3／6／6／6／3／3／3', () => {
  const roster = GAME_DATA.roster;
  assert.equal(roster.length, 30);
  assert.equal(new Set(roster.map((entry) => entry.id)).size, 30);
  assert.equal(new Set(roster.map((entry) => `${entry.artFamily}:${entry.palette}`)).size, 30);
  for (const art of ['bud', 'crystal', 'tide']) {
    assert.equal(roster.filter((entry) => entry.artFamily === art).length, 10);
  }
  assert.deepEqual(
    ['CH-01', 'CH-06', 'CH-11'].map((id) => roster.find((entry) => entry.id === id)?.palette),
    [2, 1, 0]
  );
  assert.equal('rarity' in roster[0], false);
  const counts = roster.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.unlock.kind] = (acc[entry.unlock.kind] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(counts, {
    starter: 3,
    level: 6,
    adventure: 6,
    visitor: 6,
    codex: 3,
    shop: 3,
    beast: 3,
  });
  assert.deepEqual(
    roster.filter((entry) => entry.unlock.kind === 'beast').map((entry) => entry.id),
    ['CH-04', 'CH-14', 'CH-18']
  );
  // V31-D-006：CH-28 图鉴门槛 24 → 20（家具不写 codex.furniture，分子须可达）
  assert.deepEqual(
    roster.filter((entry) => entry.unlock.kind === 'codex').map((entry) => entry.unlock.value),
    [8, 16, 20]
  );
  const shop = roster.filter((entry) => entry.unlock.kind === 'shop');
  assert.deepEqual(
    shop.map((entry) => entry.id),
    ['CH-20', 'CH-25', 'CH-30']
  );
  assert.equal(shop.reduce((sum, entry) => sum + (entry.unlock.value ?? 0), 0), 360);
  for (const entry of roster) {
    assert.equal(entry.unlockNote, UNLOCK_NOTES[entry.unlock.kind]);
  }
});

test('P-14 家具：24 件、材料合计 125、六标签 6/7/7/6/6/6', () => {
  const furniture = GAME_DATA.furniture;
  assert.equal(furniture.length, 24);
  assert.equal(new Set(furniture.map((item) => item.artId)).size, 24);
  const total = furniture.reduce(
    (sum, item) => sum + item.costs.reduce((cost, entry) => cost + entry.amount, 0),
    0
  );
  assert.equal(total, 125);
  const tags = furniture.reduce<Record<string, number>>((acc, item) => {
    for (const tag of item.tags) acc[tag] = (acc[tag] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(tags, { 花香: 6, 温暖: 7, 安静: 7, 向阳: 6, 阴凉: 6, 湿润: 6 });
  assert.equal(furniture.filter((item) => item.rot === 2).length, 4);
  assert.equal(furniture.filter((item) => item.rot === 4).length, 20);
  assert.deepEqual(
    furniture.filter((item) => ['FU-21', 'FU-22', 'FU-23', 'FU-24'].includes(item.id)).map((item) => [
      item.name,
      item.category,
      item.artId,
      item.costs.reduce((sum, cost) => sum + cost.amount, 0),
    ]),
    [
      ['花枝挂架', 'plant', 'fu-21-plant', 3],
      ['湿苔石盆', 'plant', 'fu-22-plant', 3],
      ['香草晾台', 'decor', 'fu-23-decor', 4],
      ['干花小束', 'decor', 'fu-24-decor', 4],
    ]
  );
});
