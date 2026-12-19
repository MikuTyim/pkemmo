import test from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE_RECIPES } from '../src/data/index.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { newSave } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();

test('24 件家具配方逐件派生，成本直接引用 content.ts 的 costs', () => {
  assert.equal(FURNITURE_RECIPES.length, 24);
  assert.equal(FURNITURE_RECIPES.length, FURNITURE_CATALOG.length);
  for (const [index, recipe] of FURNITURE_RECIPES.entries()) {
    const def = FURNITURE_CATALOG[index];
    assert.equal(recipe.id, def.id);
    assert.equal(recipe.name, def.name);
    // 同一个数组引用：不存在第二份成本表
    assert.equal(recipe.costs, def.costs);
    assert.deepEqual(recipe.costs, def.costs);
  }
});

test('codexNonCreatureCount 只数访客 + 食谱 + 纪念，家具不进门槛', () => {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  save.codex.visitors = ['VS-01', 'VS-02'];
  save.codex.recipes = ['RC-01'];
  save.codex.mementos = ['ME-01'];
  save.codex.furniture = ['FU-01', 'FU-02', 'FU-03'];
  const store = new Store(save, NOW, () => undefined);
  assert.equal(store.codexNonCreatureCount(), 4);

  save.codex.furniture = [];
  assert.equal(store.codexNonCreatureCount(), 4);
});
