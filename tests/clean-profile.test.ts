import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave, parseSaveText, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { acceptPlacements, type PlacementInput } from '../src/core/placement.ts';

/**
 * B-A-008 · 新档最小保通（clean profile）
 * 新档首件家具 FU-01 只在新档默认值里发放；刷新 / 迁移不得重复发放，旧档不回填。
 */

const NOW = new Date('2026-12-20T10:00:00+08:00').getTime();

function fresh(): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261220 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

function place(id: string, cx: number, cy: number): PlacementInput {
  return { id, furnitureId: 'FU-01', cx, cy, rot: 0, x: cx / 6, y: cy / 6, layer: 0, color: 0 };
}

test('B-A-008 新档首件：homestead.owned 0→1，图鉴家具同步点亮', () => {
  const save = fresh();
  assert.deepEqual(save.homestead.owned, ['FU-01']);
  assert.deepEqual(save.codex.furniture, ['FU-01']);
  assert.equal(save.homestead.placed.length, 0);
  assert.equal(save.homestead.ver, 2);
});

test('B-A-008 FU-01 可摆：落格通过，保存补 owned 不去重成两件', () => {
  const direct = acceptPlacements([place('p1', 0, 0)]);
  assert.equal(direct.rejected.length, 0);
  assert.equal(direct.placed.length, 1);

  const store = new Store(fresh(), NOW);
  const result = store.saveYardLayout([place('p1', 0, 0)], NOW);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.placed.length, 1);
  assert.deepEqual(store.data.homestead.owned, ['FU-01']);
  assert.equal(store.data.homestead.placed.length, 1);
  assert.equal(store.data.homestead.ver, 2);
});

test('B-A-008 刷新不重复：导出→导入后 owned 仍 1 件，连续两次读档不增长', () => {
  const store = new Store(fresh(), NOW);
  store.saveYardLayout([place('p1', 0, 0)], NOW);

  const once = parseSaveText(JSON.stringify(store.data), NOW);
  assert.equal(once.ok, true);
  if (!once.ok) return;
  assert.deepEqual(once.data.homestead.owned, ['FU-01']);
  assert.deepEqual(once.data.codex.furniture, ['FU-01']);
  assert.equal(once.data.homestead.placed.length, 1);

  const twice = parseSaveText(JSON.stringify(once.data), NOW);
  assert.equal(twice.ok, true);
  if (!twice.ok) return;
  assert.deepEqual(twice.data.homestead.owned, ['FU-01']);
  assert.deepEqual(twice.data.codex.furniture, ['FU-01']);
  assert.equal(twice.data.homestead.placed.length, 1);
});

test('B-A-008 ver 只升不降：ver=1 的旧档迁移写回 2，重复读档不回退', () => {
  const raw = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  raw.homestead = {
    ver: 1,
    unlockedAreas: ['front'],
    owned: [],
    placed: [],
    presets: [],
    comfort: 0,
    tags: {},
  };

  const first = parseSave(raw, NOW);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.data.homestead.ver, 2);

  const second = parseSave(JSON.parse(JSON.stringify(first.data)), NOW);
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.data.homestead.ver, 2);
  assert.equal(second.data.version, first.data.version);
});

test('B-A-008 旧档不回填：owned 为空的存档不补首件，图鉴家具不补', () => {
  const raw = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  raw.homestead = {
    ver: 2,
    unlockedAreas: ['front'],
    owned: [],
    placed: [],
    presets: [],
    comfort: 0,
    tags: {},
  };
  raw.codex = { ...(raw.codex as Record<string, unknown>), furniture: [] };

  const parsed = parseSave(raw, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.data.homestead.owned, []);
  assert.deepEqual(parsed.data.codex.furniture, []);
  assert.equal(parsed.data.homestead.ver, 2);
});
