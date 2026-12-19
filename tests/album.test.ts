import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { addAlbumEntry } from '../src/core/placement.ts';
import { codexTotalOwned, codexTotalTarget } from '../src/data/index.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();

function fresh(): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

function withFurniture(save: SaveData): SaveData {
  save.homestead.placed = Array.from({ length: 10 }, (_, index) => ({
    id: `P-${String(index).padStart(2, '0')}`,
    furnitureId: 'FU-01',
    x: 0,
    y: 0,
    cx: index % 6,
    cy: Math.floor(index / 6),
    rot: index % 2 === 0 ? 0 : 90,
    layer: 0,
    color: index % 12,
  }));
  return save;
}

test('A2-B-03：合影记录 8 槽家具元数据（id／格坐标／旋转／主色），顺序稳定', () => {
  const store = new Store(withFurniture(fresh()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  const result = store.takePhoto(NOW);
  assert.ok(result);
  assert.equal(result.added, true);
  const entry = store.data.album.entries[0];
  assert.equal(entry.subjectId, 'CH-04');
  assert.equal(entry.subjectKind, 'beast');
  assert.equal(entry.dayKey, '2026-12-19');
  assert.equal(entry.slots.length, 8);
  assert.deepEqual(
    entry.slots.map((slot) => [slot.furnitureId, slot.cx, slot.cy, slot.rot, slot.color]),
    [
      ['FU-01', 0, 0, 0, 0],
      ['FU-01', 1, 0, 90, 1],
      ['FU-01', 2, 0, 0, 2],
      ['FU-01', 3, 0, 90, 3],
      ['FU-01', 4, 0, 0, 4],
      ['FU-01', 5, 0, 90, 5],
      ['FU-01', 0, 1, 0, 6],
      ['FU-01', 1, 1, 90, 7],
    ]
  );
});

test('A2-B-02：相册序列化文本无 data:image，只存元数据', () => {
  const store = new Store(withFurniture(fresh()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  store.takePhoto(NOW);
  const json = JSON.stringify(store.data.album);
  assert.ok(!json.includes('data:image'));
  assert.ok(json.length < 2000, `相册 JSON ${json.length} 字节`);
});

test('A2-B-11／B-12：连点合影 5 次只入册 1 条，且不改布置、不结束停留', () => {
  const store = new Store(withFurniture(fresh()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  const placedBefore = JSON.stringify(store.data.homestead.placed);
  const results = Array.from({ length: 5 }, () => store.takePhoto(NOW + 1000));
  assert.equal(results.filter((item) => item?.added).length, 1);
  assert.equal(store.data.album.entries.length, 1);
  assert.equal(JSON.stringify(store.data.homestead.placed), placedBefore);
  assert.equal(store.currentBeast(), 'CH-04');
  assert.equal(store.data.beast.current?.interacted, false);
  assert.equal(store.beastVisits('CH-04'), 1);
});

test('A2-B-15：相册来访次数与图鉴同源（beast.visits）', () => {
  const store = new Store(fresh(), NOW);
  store.debugArriveBeast('CH-04', NOW);
  store.takePhoto(NOW);
  store.debugArriveBeast('CH-04', NOW + 86_400_000);
  store.takePhoto(NOW + 86_400_000);
  assert.equal(store.data.album.entries.length, 2);
  assert.equal(store.albumVisits('CH-04'), 2);
  assert.equal(store.observationState('CH-04').visits, 2);
  assert.equal(store.observationState('CH-04').unlocked, true);
  assert.equal(store.observationState('CH-05').unlocked, false);
});

test('A2-B-01／B-16：满 30 条后仍可写入，最旧一条被淘汰，旧条目不损坏', () => {
  const store = new Store(withFurniture(fresh()), NOW);
  let entries = store.data.album.entries;
  for (let i = 0; i < 30; i += 1) {
    entries = addAlbumEntry(entries, {
      id: '',
      subjectId: `X-${String(i + 1).padStart(2, '0')}`,
      subjectKind: 'beast',
      dayKey: '2026-12-19',
      at: NOW + i,
      slots: [{ furnitureId: 'FU-01', cx: 0, cy: 0, rot: 0, color: 0 }],
    }).entries;
  }
  store.data.album.entries = entries;
  const survivor = entries[entries.length - 1];
  store.debugArriveBeast('CH-04', NOW);
  const result = store.takePhoto(NOW + 1000);
  assert.ok(result);
  assert.equal(store.data.album.entries.length, 30);
  assert.ok(!store.data.album.entries.some((entry) => entry.id === survivor.id));
  assert.ok(store.data.album.entries.every((entry) => Array.isArray(entry.slots)));
  assert.ok(JSON.stringify(store.data.album).length < 20_000);
});

test('A2-B-09：相册与图鉴二级不改变 50 分母', () => {
  const store = new Store(fresh(), NOW);
  const before = codexTotalOwned(store.data.codex);
  store.debugArriveBeast('CH-04', NOW);
  store.takePhoto(NOW);
  assert.equal(codexTotalTarget(), 50);
  assert.equal(codexTotalTarget(), 30 + 8 + 12);
  assert.ok(codexTotalOwned(store.data.codex) >= before);
});

test('无客在院时合影返回 null，不写存档', () => {
  const store = new Store(fresh(), NOW);
  assert.equal(store.takePhoto(NOW), null);
  assert.equal(store.data.album.entries.length, 0);
});
