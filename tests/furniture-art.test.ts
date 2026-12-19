import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { FURNITURE_ART } from '../src/data/furnitureArt.ts';
import { FURNITURE_CATALOG } from '../src/data/content.ts';
import { FURNITURE_MANIFEST, validateFurnitureManifest } from '../src/render/yard.ts';

const ROOT = process.cwd();

test('A-12 逐件核对：24 件的占格、朝向、层级与内容表一致', () => {
  assert.equal(FURNITURE_ART.length, 24);
  assert.deepEqual(validateFurnitureManifest(), []);
  for (const art of FURNITURE_ART) {
    const def = FURNITURE_CATALOG.find((item) => item.artId === art.artId);
    assert.ok(def, `内容表缺少 ${art.artId}`);
    assert.equal(art.footprint, def.footprint, `${art.artId} 占格`);
    assert.equal(art.rot, def.rot, `${art.artId} 朝向`);
    assert.equal(art.layer, def.layer, `${art.artId} 层级`);
    assert.equal(art.pivotLocal[0], (art.footprint === 2 ? 176 : 88) / 2, `${art.artId} pivotX`);
    assert.equal(art.pivotLocal[1], art.footprint === 2 ? 176 : 88, `${art.artId} pivotY`);
    assert.equal(art.size[0] > 0 && art.size[1] > 0, true, `${art.artId} 图片尺寸`);
  }
});

test('D-A-007 七件改口径家具：2×2 且 pivotLocal [88,176]', () => {
  const changed = ['FU-02', 'FU-03', 'FU-07', 'FU-11', 'FU-13', 'FU-16', 'FU-19'];
  for (const id of changed) {
    const def = FURNITURE_CATALOG.find((item) => item.id === id);
    assert.ok(def, `内容表缺少 ${id}`);
    assert.equal(def.footprint, 2, `${id} 占格应为 2×2`);
    const art = FURNITURE_ART.find((item) => item.artId === def.artId);
    assert.ok(art, `furnitureArt 缺少 ${id}`);
    assert.equal(art.footprint, 2, `${id} manifest 占格`);
    assert.deepEqual(art.pivotLocal, [88, 176], `${id} pivotLocal`);
  }
});

test('A-12 前后景：4 件桌台 front，其余 20 件 back', () => {
  const front = FURNITURE_ART.filter((item) => item.layer === 1).map((item) => item.artId);
  assert.deepEqual(front.sort(), [
    'fu-05-table',
    'fu-06-table',
    'fu-07-table',
    'fu-08-table',
  ]);
  assert.equal(FURNITURE_ART.filter((item) => item.layer === 0).length, 20);
});

test('A-12 旋转：rot:2 仅藤编摇椅/石砌灶台/旧木信箱/风车小旗', () => {
  const two = FURNITURE_ART.filter((item) => item.rot === 2).map((item) => item.artId);
  assert.deepEqual(two.sort(), [
    'fu-02-seat',
    'fu-08-table',
    'fu-17-decor',
    'fu-19-decor',
  ]);
  assert.equal(FURNITURE_ART.filter((item) => item.rot === 4).length, 20);
});

test('A-12 资源：24 件本体／影子／图标全部到位且命名符合契约', () => {
  for (const entry of FURNITURE_MANIFEST.furniture) {
    for (const path of [entry.body, entry.shadow, entry.icon]) {
      assert.equal(path.includes(entry.artId), true, `${entry.artId} 命名`);
      const full = resolve(ROOT, 'public', path);
      assert.equal(existsSync(full), true, `缺少 ${path}`);
      assert.equal(statSync(full).size > 0, true, `空文件 ${path}`);
    }
    assert.match(entry.body, /@2x\.webp$/);
    assert.match(entry.shadow, /-shadow@2x\.png$/);
    assert.match(entry.icon, /-icon\.webp$/);
  }
});
