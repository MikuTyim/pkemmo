import test from 'node:test';
import assert from 'node:assert/strict';
import { CROWN_ART, NAMEPLATE_ART, crownFor, nameplateFor } from '../src/data/identityArt.ts';
import { newSave, parseSave, type SaveData } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';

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

test('族冠资源：6 族 × 3 体型 = 18 张，路径与挂点齐备', () => {
  assert.equal(CROWN_ART.length, 18);
  assert.equal(new Set(CROWN_ART.map((item) => item.artId)).size, 18);
  for (const family of ['bud', 'crystal', 'tide', 'ember', 'chime', 'gloomcap'] as const) {
    for (const stage of ['s1', 's2', 's3'] as const) {
      const crown = crownFor(family, stage);
      assert.ok(crown, `${family}-${stage}`);
      assert.match(crown.file, /^art\/v3\/identity\/crown\/.+@2x\.webp$/);
      assert.equal(crown.pivot.length, 2);
      assert.equal(crown.anchor.length, 2);
    }
  }
  assert.equal(NAMEPLATE_ART.length, 6);
  assert.ok(nameplateFor('bud'));
  assert.match(nameplateFor('bud')?.file ?? '', /nameplate-bud@2x\.webp$/);
});

test('同槽互斥：戴族冠先卸 v1 头饰，戴头饰先卸族冠', () => {
  const store = new Store(baseSave(), NOW, () => undefined);
  store.data.wardrobe.owned.push('DR-01');
  assert.equal(store.equipPart('head', 'DR-01', NOW), true);
  assert.equal(store.data.wardrobe.slots.head, 'DR-01');

  assert.equal(store.equipCrown('crown-bud-s1', NOW), true);
  assert.equal(store.data.wardrobe.crown, 'crown-bud-s1');
  assert.equal(store.data.wardrobe.slots.head, null);

  assert.equal(store.equipPart('head', 'DR-01', NOW), true);
  assert.equal(store.data.wardrobe.crown, null);
  assert.equal(store.data.wardrobe.slots.head, 'DR-01');
});

test('族冠：未知 id 拒绝、null 只卸冠不动头饰', () => {
  const store = new Store(baseSave(), NOW, () => undefined);
  store.data.wardrobe.owned.push('DR-01');
  store.equipPart('head', 'DR-01', NOW);
  assert.equal(store.equipCrown('crown-unknown-s1', NOW), false);
  assert.equal(store.data.wardrobe.crown, null);
  assert.equal(store.data.wardrobe.slots.head, 'DR-01');

  store.equipCrown('crown-tide-s2', NOW);
  assert.equal(store.equipCrown(null, NOW), true);
  assert.equal(store.data.wardrobe.crown, null);
  assert.equal(store.data.wardrobe.slots.head, null);
});

test('存档归一化：合法族冠保留，未知族冠丢弃且不影响旧档', () => {
  const raw = JSON.parse(JSON.stringify(baseSave())) as Record<string, unknown>;
  const wardrobe = raw.wardrobe as Record<string, unknown>;
  wardrobe.crown = 'crown-chime-s3';
  const parsed = parseSave(raw, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.wardrobe.crown, 'crown-chime-s3');

  const bad = JSON.parse(JSON.stringify(baseSave())) as Record<string, unknown>;
  (bad.wardrobe as Record<string, unknown>).crown = 'crown-fake-s1';
  const rejected = parseSave(bad, NOW);
  assert.equal(rejected.ok, true);
  if (!rejected.ok) return;
  assert.equal(rejected.data.wardrobe.crown, null);
});
