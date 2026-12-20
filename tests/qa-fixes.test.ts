import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave } from '../src/core/save.ts';
import { studyExp } from '../src/core/logic.ts';
import { Store } from '../src/core/store.ts';

function save(now: number) {
  return newSave({
    name: '测试',
    species: 'bud',
    colorIndex: 2,
    appearance: { crown: 0, back: 1, pattern: 1, eyes: 0, seed: 7 },
    stats: { vigor: 10, wit: 10, bond: 10 },
    now,
  });
}

test('学习共鸣：0 对不发奖，完成 1~4 对落在 20~45', () => {
  assert.equal(studyExp(0, 60000), 0);
  assert.equal(studyExp(0, 0), 0);
  assert.equal(studyExp(1, 60000), 20);
  assert.equal(studyExp(4, 60000), 45);
  assert.equal(studyExp(4, 0), 35);
});

test('学习 0 对不写手帐；完成学习与进食后手帐有记录', () => {
  const now = Date.now();
  const data = save(now);
  const store = new Store(data, now);
  store.finishStudy(0, 30000, now);
  assert.equal(data.journal.length, 0);
  store.finishStudy(2, 30000, now + 1);
  assert.equal(data.journal.length, 1);
  assert.ok(data.journal[0].note.length > 0);
  const fed = store.finishFeed('moss', now + 2);
  assert.ok(fed);
  assert.equal(data.journal.length, 2);
});

test('配色：主色 12 选 1，辅色 Lv3 解锁，购买染色后可选用', () => {
  const now = Date.now();
  const data = save(now);
  data.wallet.coins = 500;
  const store = new Store(data, now);
  assert.equal(store.setPalette(5, 0), false);
  assert.equal(store.setPalette(5, null), true);
  assert.equal(data.wardrobe.palette.primary, 5);

  data.level = 3;
  assert.equal(store.setPalette(5, 0), true);
  assert.equal(data.wardrobe.palette.secondary, 0);

  assert.equal(store.hasDye(3), false);
  assert.deepEqual(store.buyDye(3, now), { ok: true, free: false });
  assert.equal(store.hasDye(3), true);
  assert.equal(store.setPalette(5, 3), true);
  assert.equal(data.wardrobe.palette.secondary, 3);
});

test('花纹：等级达标可解锁穿戴，未达标不可穿', () => {
  const now = Date.now();
  const data = save(now);
  const store = new Store(data, now);
  assert.equal(store.equipPattern('PT-06'), false);
  data.level = 6;
  assert.equal(store.isPatternUnlocked('PT-01'), true);
  assert.equal(store.equipPattern('PT-01', now), true);
  assert.equal(data.wardrobe.slots.pattern, 'PT-01');
  assert.equal(data.wardrobe.owned.includes('PT-01'), true);
});

test('旧档契兽 id 迁移到 30 只名册，并补齐三只初始伙伴', () => {
  const now = Date.now();
  const data = save(now);
  data.codex.creatures = ['bud'];
  const parsed = parseSave(JSON.parse(JSON.stringify(data)), now);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.data.codex.creatures, ['CH-01', 'CH-06', 'CH-11']);
});
