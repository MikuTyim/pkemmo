import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALBUM_LIMIT,
  addAlbumEntry,
  acceptAlbumEntries,
  migrateAlbumSlots,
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

test('存档校验：相册条目过滤脏数据、同 id 只留一条', () => {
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
  const result = acceptAlbumEntries(raw);
  assert.equal(result.entries.length, 6);
  assert.deepEqual(
    result.entries.map((item) => item.id).sort(),
    ['P-1', 'P-4', 'P-6', 'P-7', 'P-8', 'P-9']
  );
  assert.equal(result.rejected, 3);
});

test('A2-B-01：相册 ≤30 条，第 31 条淘汰最旧（同 at 按 id 小者先淘汰）', () => {
  let entries: ReturnType<typeof addAlbumEntry>['entries'] = [];
  for (let i = 0; i < ALBUM_LIMIT; i += 1) {
    const result = addAlbumEntry(entries, {
      id: '',
      subjectId: `CH-${i}`,
      subjectKind: 'beast',
      dayKey: '2026-12-19',
      at: NOW + i,
      slots: [],
    });
    entries = result.entries;
  }
  assert.equal(entries.length, ALBUM_LIMIT);
  const oldest = entries[entries.length - 1];
  const added = addAlbumEntry(entries, {
    id: '',
    subjectId: 'CH-NEW',
    subjectKind: 'beast',
    dayKey: '2026-12-20',
    at: NOW + 100,
    slots: [],
  });
  assert.equal(added.added, true);
  assert.equal(added.evicted, 1);
  assert.equal(added.entries.length, ALBUM_LIMIT);
  assert.ok(!added.entries.some((item) => item.id === oldest.id), '最旧一条应被淘汰');

  // 同 at：id 小者视为更旧，先被淘汰
  const sameAt = Array.from({ length: ALBUM_LIMIT }, (_, index) => ({
    id: `A-${String(index).padStart(2, '0')}`,
    subjectId: `CH-${index}`,
    subjectKind: 'beast' as const,
    dayKey: 'D',
    at: NOW,
    slots: [],
  }));
  const tie = addAlbumEntry(sameAt, {
    id: '',
    subjectId: 'CH-NEW',
    subjectKind: 'beast',
    dayKey: 'D',
    at: NOW,
    slots: [],
  });
  assert.equal(tie.evicted, 1);
  assert.ok(!tie.entries.some((item) => item.id === 'A-00'), '同 at 时最小 id 先淘汰');
  assert.ok(tie.entries.some((item) => item.id === 'A-29'));
});

test('A2-B-11：同一对同一日重复合影幂等，只留一条', () => {
  const first = addAlbumEntry([], {
    id: '',
    subjectId: 'CH-04',
    subjectKind: 'beast',
    dayKey: '2026-12-19',
    at: NOW,
    slots: [{ furnitureId: 'FU-01', cx: 1, cy: 1, rot: 0, color: 2 }],
  });
  assert.equal(first.added, true);
  let entries = first.entries;
  for (let i = 0; i < 4; i += 1) {
    const again = addAlbumEntry(entries, {
      id: '',
      subjectId: 'CH-04',
      subjectKind: 'beast',
      dayKey: '2026-12-19',
      at: NOW + i,
      slots: [],
    });
    assert.equal(again.added, false);
    entries = again.entries;
  }
  assert.equal(entries.length, 1);
  assert.equal(entries[0].slots.length, 1);
});

test('相册旧档 8 槽迁移为条目，不丢 dayKey/at', () => {
  const entries = migrateAlbumSlots([
    { id: 'P-1', subjectId: 'CH-01', dayKey: '2026-12-18', at: NOW },
    null,
    { id: '', subjectId: 'CH-02', dayKey: '2026-12-18', at: NOW },
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'P-1');
  assert.equal(entries[0].dayKey, '2026-12-18');
  assert.equal(entries[0].slots.length, 0);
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
  save.homestead.tags = {};
  save.album.entries = [];
  const parsed = parseSave(save, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(
    parsed.data.homestead.placed.map((item) => item.id),
    ['A', 'C']
  );
  const store = new Store(parsed.data, NOW);
  assert.deepEqual(store.yardTags(), ['花香', '温暖', '湿润']);
  assert.equal(parsed.data.album.entries.length, 0);
  assert.equal(GAME_DATA.furniture.length, 24);
});
