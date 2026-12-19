import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptAlbumSlots,
  acceptPlacements,
  normalizeRot,
  occupiedCells,
  type PlacementInput,
} from '../src/core/placement.ts';
import { newSave, parseSave } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { GAME_DATA } from '../src/data/index.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();

function place(id: string, furnitureId: string, cx: number, cy: number, rot = 0): PlacementInput {
  return { id, furnitureId, cx, cy, rot, x: cx / 6, y: cy / 6, layer: 0, color: 0 };
}

test('存档校验：非法坐标被拦截（非整数 / 非有限值）', () => {
  const result = acceptPlacements([
    place('A', 'FU-01', 1.5, 2),
    { ...place('B', 'FU-01', 2, 2), rot: Number.NaN },
    place('C', 'FU-01', 3, 3),
  ]);
  assert.equal(result.placed.length, 1);
  assert.equal(result.placed[0].id, 'C');
  assert.deepEqual(
    result.rejected.map((item) => item.reason),
    ['coord', 'coord']
  );
});

test('存档校验：2×2 越界被拦截，1×1 边界内可放', () => {
  const result = acceptPlacements([place('A', 'FU-06', 5, 5), place('B', 'FU-01', 5, 5)]);
  assert.equal(result.placed.length, 1);
  assert.equal(result.placed[0].id, 'B');
  assert.deepEqual(result.rejected, [{ id: 'A', reason: 'bounds' }]);
});

test('存档校验：同格重复占位被拦截，2×2 覆盖的格子也算占用', () => {
  const result = acceptPlacements([
    place('A', 'FU-06', 2, 2),
    place('B', 'FU-01', 3, 3),
    place('C', 'FU-01', 0, 0),
  ]);
  assert.deepEqual(
    result.placed.map((item) => item.id),
    ['A', 'C']
  );
  assert.deepEqual(result.rejected, [{ id: 'B', reason: 'occupied' }]);
});

test('存档校验：重复实例 id 与未知家具被拦截，超 36 件被拒', () => {
  const duplicate = acceptPlacements([place('A', 'FU-01', 0, 0), place('A', 'FU-01', 1, 1)]);
  assert.equal(duplicate.placed.length, 1);
  assert.deepEqual(duplicate.rejected, [{ id: 'A', reason: 'duplicate' }]);

  const unknown = acceptPlacements([place('X', 'FU-99', 0, 0)]);
  assert.deepEqual(unknown.rejected, [{ id: 'X', reason: 'unknown' }]);

  const many = Array.from({ length: 40 }, (_, index) =>
    place(`P-${index}`, 'FU-01', index % 6, Math.floor(index / 6))
  );
  const limited = acceptPlacements(many);
  assert.equal(limited.placed.length, 36);
  assert.equal(limited.rejected.filter((item) => item.reason === 'limit').length, 4);
});

test('存档校验：朝向归一到 0/90/180/270，两向件折回 0/180', () => {
  assert.equal(normalizeRot(370, 4), 0);
  assert.equal(normalizeRot(-90, 4), 270);
  assert.equal(normalizeRot(90, 2), 0);
  assert.equal(normalizeRot(270, 2), 180);
  assert.equal(normalizeRot(180, 2), 180);
});

test('存档校验：2×2 占格展开为 4 个格子键', () => {
  assert.deepEqual(occupiedCells(1, 1, 2), ['1,1', '1,2', '2,1', '2,2']);
});

test('存档校验：相册固定 8 槽，重复 id 与非法项置空', () => {
  const raw = [
    { id: 'P-1', subjectId: 'CH-01', dayKey: '2026-12-19', at: NOW },
    { id: 'P-1', subjectId: 'CH-02', dayKey: '2026-12-19', at: NOW },
    { id: 'P-3', subjectId: '', dayKey: '2026-12-19', at: NOW },
    { id: 'P-4', subjectId: 'VS-01', dayKey: '2026-12-19', at: NOW },
    null,
    { id: 'P-6', subjectId: 'CH-06', dayKey: '2026-12-19', at: NOW },
    { id: 'P-7', subjectId: 'CH-11', dayKey: '2026-12-19', at: NOW },
    { id: 'P-8', subjectId: 'VS-02', dayKey: '2026-12-19', at: NOW },
    { id: 'P-9', subjectId: 'VS-03', dayKey: '2026-12-19', at: NOW },
  ];
  const result = acceptAlbumSlots(raw);
  assert.equal(result.slots.length, 8);
  assert.deepEqual(
    result.slots.map((item) => item?.id ?? null),
    ['P-1', null, null, 'P-4', null, 'P-6', 'P-7', 'P-8']
  );
  assert.equal(result.rejected, 3);
});

test('存档校验：旧档越界/重复摆放读档时被丢弃，tags 由 store 重算', () => {
  const save = newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
  save.homestead.placed = [
    { id: 'A', furnitureId: 'FU-01', x: 0.1, y: 0.1, cx: 0, cy: 0, rot: 0, layer: 0, color: 0 },
    { id: 'A', furnitureId: 'FU-01', x: 0.2, y: 0.2, cx: 1, cy: 1, rot: 0, layer: 0, color: 0 },
    { id: 'B', furnitureId: 'FU-06', x: 0.9, y: 0.9, cx: 5, cy: 5, rot: 0, layer: 0, color: 0 },
    { id: 'C', furnitureId: 'FU-10', x: 0.3, y: 0.3, cx: 2, cy: 2, rot: 90, layer: 0, color: 0 },
  ];
  save.homestead.tags = [];
  save.album.slots = Array.from({ length: 8 }, () => null);
  const parsed = parseSave(save, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(
    parsed.data.homestead.placed.map((item) => item.id),
    ['A', 'C']
  );
  const store = new Store(parsed.data, NOW);
  assert.deepEqual(store.yardTags(), ['花香', '温暖', '湿润']);
  assert.equal(parsed.data.album.slots.length, 8);
  assert.equal(GAME_DATA.furniture.length, 24);
});
