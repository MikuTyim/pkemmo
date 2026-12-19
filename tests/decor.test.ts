import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptPlacements,
  normalizeRot,
  occupiedCells,
  placementCells,
  placementConflict,
  type PlacementInput,
} from '../src/core/placement.ts';
import { Store } from '../src/core/store.ts';
import { newSave, type SaveData } from '../src/core/save.ts';
import { SaveRepository, type StorageLike } from '../src/core/saveStore.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { FURNITURE_FOOTPRINTS, yardCellSize } from '../src/data/yardGrid.ts';
import { cellRect, yardCellAt, yardLayout } from '../src/render/yard.ts';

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

function item(
  id: string,
  furnitureId: string,
  cx: number,
  cy: number,
  rot = 0
): PlacementInput {
  return {
    id,
    furnitureId,
    cx,
    cy,
    x: (cx + 0.5) / 6,
    y: (cy + 0.5) / 6,
    rot,
    layer: 0,
    color: 0,
  };
}

function fakeStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('格宽三档 ≥44：360/390/430 → 52/57/64，点按目标不小于 44', () => {
  assert.equal(yardCellSize(360), 52);
  assert.equal(yardCellSize(390), 57);
  assert.equal(yardCellSize(430), 64);
  for (const width of [360, 390, 430]) {
    const layout = yardLayout(width, 600);
    assert.equal(layout.cell >= 44, true);
    assert.equal(layout.width <= width - 2 * 12, true);
    const rect = cellRect(layout, 0, 0, 1);
    assert.equal(rect.width >= 44, true);
    assert.equal(rect.height >= 44, true);
  }
});

test('拖入落点：格内吸附、gap 归左格、格外出界返回 null', () => {
  const layout = yardLayout(360, 600);
  assert.deepEqual(yardCellAt(layout, layout.left, layout.top), { cx: 0, cy: 0 });
  assert.deepEqual(
    yardCellAt(layout, layout.left + layout.cell + 2, layout.top + 1),
    { cx: 0, cy: 0 }
  );
  assert.deepEqual(
    yardCellAt(layout, layout.left + layout.cell + layout.gap, layout.top + layout.cell + layout.gap),
    { cx: 1, cy: 1 }
  );
  assert.deepEqual(
    yardCellAt(layout, layout.left + layout.width - 1, layout.top + layout.height - 1),
    { cx: 5, cy: 5 }
  );
  assert.equal(yardCellAt(layout, layout.left - 1, layout.top), null);
  assert.equal(yardCellAt(layout, layout.left, layout.top - 1), null);
  assert.equal(yardCellAt(layout, layout.left + layout.width + layout.gap, layout.top), null);
  assert.equal(yardCellAt(layout, layout.left, layout.top + layout.height + layout.gap), null);
});

test('落点拦截：同格冲突、2×2 越界、坐标非法、未知家具、36 件上限', () => {
  const table2 = FURNITURE_CATALOG.find((def) => def.footprint === 2);
  assert.ok(table2);
  const placed = [item('A', table2.id, 2, 2)];
  assert.equal(placementConflict(placed, FURNITURE_CATALOG, item('B', 'FU-01', 3, 3)), 'occupied');
  assert.equal(placementConflict(placed, FURNITURE_CATALOG, item('B', 'FU-01', 4, 4)), null);
  assert.equal(placementConflict([], FURNITURE_CATALOG, item('B', table2.id, 5, 5)), 'bounds');
  assert.equal(placementConflict([], FURNITURE_CATALOG, item('B', 'FU-01', 1.5, 1)), 'coord');
  assert.equal(placementConflict([], FURNITURE_CATALOG, item('B', 'FU-99', 0, 0)), 'unknown');

  const full = Array.from({ length: 36 }, (_, index) =>
    item(`F-${index}`, 'FU-01', index % 6, Math.floor(index / 6))
  );
  assert.equal(placementConflict(full, FURNITURE_CATALOG, item('NEW', 'FU-01', 0, 0)), 'limit');
});

test('移动自身：拖到原占格不判冲突；2×2 覆盖 4 格可整体选中', () => {
  const table2 = FURNITURE_CATALOG.find((def) => def.footprint === 2);
  assert.ok(table2);
  const placed = [item('A', table2.id, 2, 2), item('B', 'FU-02', 0, 0)];
  assert.equal(placementConflict(placed, FURNITURE_CATALOG, item('A', table2.id, 3, 3)), null);
  assert.deepEqual(placementCells(placed[0], FURNITURE_CATALOG), [
    '2,2',
    '2,3',
    '3,2',
    '3,3',
  ]);
});

test('旋转：4 向按 90°，2 向按 180°，非法角度回落 0', () => {
  assert.equal(normalizeRot(90, 4), 90);
  assert.equal(normalizeRot(270, 4), 270);
  assert.equal(normalizeRot(360, 4), 0);
  assert.equal(normalizeRot(90, 2), 0);
  assert.equal(normalizeRot(180, 2), 180);
  assert.equal(normalizeRot(-90, 4), 270);
});

test('保存→刷新：ver=2、cx/cy/rot 还原、气质重算、非法件被拦', () => {
  const storage = fakeStorage();
  const repo = new SaveRepository(storage);
  const data = baseSave();
  const store = new Store(data, NOW, (next) => repo.write(next, NOW));
  const table2 = FURNITURE_CATALOG.find((def) => def.footprint === 2);
  assert.ok(table2);
  const saved = store.saveYardLayout(
    [
      item('A', 'FU-10', 0, 0, 90),
      item('B', table2.id, 2, 2, 180),
      // 2×2 越界：应被 acceptPlacements 拦掉
      item('C', table2.id, 5, 5, 0),
    ],
    NOW
  );
  assert.equal(saved.placed.length, 2);
  assert.equal(saved.rejected.length, 1);
  assert.equal(saved.rejected[0].reason, 'bounds');
  assert.equal(store.data.homestead.ver, 2);
  assert.deepEqual(store.data.homestead.tags, {
    flower: 1,
    quiet: 1,
    sun: 1,
    damp: 1,
  });

  // 模拟一次刷新：新建仓储从同一份 localStorage 读取
  const refreshed = new SaveRepository(storage).load(NOW);
  assert.equal(refreshed.status, 'ok');
  if (refreshed.status !== 'ok') return;
  assert.equal(refreshed.data.homestead.ver, 2);
  assert.deepEqual(
    refreshed.data.homestead.placed.map((entry) => [
      entry.id,
      entry.furnitureId,
      entry.cx,
      entry.cy,
      entry.rot,
    ]),
    [
      ['A', 'FU-10', 0, 0, 90],
      ['B', table2.id, 2, 2, 180],
    ]
  );
  assert.deepEqual(refreshed.data.homestead.tags, {
    flower: 1,
    quiet: 1,
    sun: 1,
    damp: 1,
  });
});

test('9 件 2×2 填满 36 格，第 10 件被拒', () => {
  const table2 = FURNITURE_CATALOG.find((def) => def.footprint === 2);
  assert.ok(table2);
  // 3×3 个 2×2 块，左上角落在 0/2/4，正好覆盖 6×6 全部 36 格
  const nine: PlacementInput[] = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      nine.push(item(`B-${row}-${col}`, table2.id, col * 2, row * 2));
    }
  }
  const cells = new Set<string>();
  for (const entry of nine) {
    for (const key of occupiedCells(entry.cx, entry.cy, 2)) cells.add(key);
  }
  assert.equal(cells.size, 36);

  const accepted = acceptPlacements(nine);
  assert.equal(accepted.placed.length, 9);
  assert.equal(accepted.rejected.length, 0);

  const tenth = item('TENTH', table2.id, 0, 0);
  const overflow = acceptPlacements([...nine, tenth]);
  assert.equal(overflow.placed.length, 9);
  assert.deepEqual(overflow.rejected, [{ id: 'TENTH', reason: 'occupied' }]);
  assert.equal(placementConflict(nine, FURNITURE_CATALOG, tenth), 'occupied');
});

test('保存 36 件满格：全部落盘，第 37 件被上限拦截', () => {
  const store = new Store(baseSave(), NOW, () => undefined);
  const full = Array.from({ length: 36 }, (_, index) =>
    item(`F-${index}`, 'FU-01', index % 6, Math.floor(index / 6))
  );
  const saved = store.saveYardLayout(full, NOW);
  assert.equal(saved.placed.length, 36);
  assert.equal(saved.rejected.length, 0);
  const extra = store.saveYardLayout([...full, item('EXTRA', 'FU-01', 0, 0)], NOW);
  assert.equal(extra.placed.length, 36);
  assert.equal(extra.rejected.at(-1)?.reason, 'limit');
});

test('落点尺寸与图纸一致：任一 2×2 家具的落点不越过 6×6', () => {
  for (const def of FURNITURE_CATALOG) {
    const footprint = FURNITURE_FOOTPRINTS.find((row) => row.furnitureId === def.id);
    assert.ok(footprint);
    assert.equal(footprint.w, def.footprint);
    assert.equal(footprint.h, def.footprint);
  }
});
