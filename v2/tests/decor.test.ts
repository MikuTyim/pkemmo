import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DECOR_A04B_ART,
  DECOR_A04B_ASSET_KEYS,
} from '../src/core/decorA04b.generated.ts';
import {
  DECOR_MANIFEST,
  DECOR_SET_LABEL,
  type DecorSetId,
  findDecorDef,
} from '../src/core/buildManifest.ts';
import { FrameBuilder, type SceneData } from '../src/core/scene.ts';
import { Camera } from '../src/core/camera.ts';
import { PALETTES } from '../src/core/palette.ts';
import { LOGICAL_H, LOGICAL_W } from '../src/core/types.ts';
import { tileDepth } from '../src/core/iso.ts';

const json = JSON.parse(
  readFileSync(new URL('../../public/assets/scenery/deco-a04b-atlas@2x.json', import.meta.url), 'utf8'),
) as {
  meta: {
    frame: { w: number; h: number };
    cell: { w: number; h: number };
    scale: number;
    anchor: { x: number; y: number };
  };
  frames: Record<
    string,
    {
      x: number;
      y: number;
      w: number;
      h: number;
      pivot: { x: number; y: number };
      pivotTrimmed: { x: number; y: number };
      trim: { x: number; y: number; w: number; h: number };
      footprint: { w: number; h: number };
      set: string;
      label: string;
      layer: string;
      scale: number;
    }
  >;
};

const SETS: DecorSetId[] = ['bamboo', 'moss', 'autumn', 'chess', 'flowers'];

function cameraAt(zoom: number, x = 0, y = 240): Camera {
  const cam = new Camera();
  cam.setViewport(LOGICAL_W, LOGICAL_H, 2);
  cam.setCenter(x, y);
  cam.setZoom(zoom);
  return cam;
}

test('A-04b：30 帧、5 套 × 6 件、80×96 设计格、全为 ground', () => {
  assert.deepEqual(json.meta.frame, { w: 80, h: 96 });
  assert.deepEqual(json.meta.cell, { w: 160, h: 192 });
  assert.equal(json.meta.scale, 2);
  assert.deepEqual(json.meta.anchor, { x: 40, y: 92 });
  const keys = Object.keys(json.frames);
  assert.equal(keys.length, 30);
  const perSet = new Map<string, number>();
  for (const [key, f] of Object.entries(json.frames)) {
    assert.match(key, /^deco-(bamboo|moss|autumn|chess|flowers)-\d{2}$/);
    assert.equal(f.layer, 'ground');
    assert.equal(f.scale, 2);
    assert.ok(f.trim.w > 0 && f.trim.h > 0, `${key} trim 为空`);
    assert.ok(f.trim.x >= 0 && f.trim.y >= 0, `${key} trim 越界`);
    assert.ok(f.trim.x + f.trim.w <= 80 && f.trim.y + f.trim.h <= 96, `${key} trim 越界`);
    assert.equal(
      f.pivotTrimmed.x,
      f.pivot.x - f.trim.x * 2,
      `${key} pivotTrimmed.x 必须 = pivot.x - trim.x×2`,
    );
    assert.equal(
      f.pivotTrimmed.y,
      f.pivot.y - f.trim.y * 2,
      `${key} pivotTrimmed.y 必须 = pivot.y - trim.y×2`,
    );
    perSet.set(f.set, (perSet.get(f.set) ?? 0) + 1);
  }
  assert.deepEqual([...perSet.keys()].sort(), [...SETS].sort());
  for (const set of SETS) assert.equal(perSet.get(set), 6, `${set} 应为 6 件`);
});

test('A-04b：core 元数据与交付 JSON 逐件一致', () => {
  assert.equal(Object.keys(DECOR_A04B_ART).length, 30);
  assert.equal(DECOR_A04B_ASSET_KEYS.length, 30);
  for (const key of DECOR_A04B_ASSET_KEYS) {
    const f = json.frames[key];
    assert.ok(f, `JSON 缺 ${key}`);
    const id = key.replace(/^deco-/, '');
    const art = DECOR_A04B_ART[id];
    assert.ok(art, `core 缺 ${id}`);
    assert.equal(art.set, f.set, `${id} set`);
    assert.equal(art.label, f.label, `${id} label`);
    assert.equal(art.fw, f.footprint.w, `${id} fw`);
    assert.equal(art.fh, f.footprint.h, `${id} fh`);
    assert.equal(art.w, f.trim.w, `${id} w`);
    assert.equal(art.h, f.trim.h, `${id} h`);
    assert.equal(art.ax, f.pivotTrimmed.x / 2, `${id} ax`);
    assert.equal(art.ay, f.pivotTrimmed.y / 2, `${id} ay`);
  }
});

test('DECOR_MANIFEST：5 条扩到 35 条，套系 id 仍只有现有 5 个', () => {
  assert.equal(DECOR_MANIFEST.length, 35);
  assert.equal(DECOR_MANIFEST.filter((d) => d.pack === 'A-04a').length, 5);
  assert.equal(DECOR_MANIFEST.filter((d) => d.pack === 'A-04b').length, 30);
  const ids = new Set(DECOR_MANIFEST.map((d) => d.id));
  assert.equal(ids.size, 35, 'id 必须唯一');
  const sets = new Set(DECOR_MANIFEST.map((d) => d.set));
  assert.deepEqual([...sets].sort(), [...SETS].sort());
  for (const set of SETS) {
    assert.equal(
      DECOR_MANIFEST.filter((d) => d.set === set).length,
      7,
      `${DECOR_SET_LABEL[set]} 应为 1 件主景 + 6 件增量`,
    );
  }
  for (const d of DECOR_MANIFEST) {
    assert.ok(SETS.includes(d.set), `${d.id} 套系非法`);
    assert.ok(d.fw >= 1 && d.fh >= 1, `${d.id} 占地非法`);
    const art = d.pack === 'A-04b' ? DECOR_A04B_ART[d.id] : null;
    if (art) {
      assert.equal(d.w, art.w, `${d.id} w`);
      assert.equal(d.h, art.h, `${d.id} h`);
      assert.equal(d.fw, art.fw, `${d.id} fw`);
      assert.equal(d.fh, art.fh, `${d.id} fh`);
      assert.equal(d.label, art.label, `${d.id} label`);
    }
    assert.ok(findDecorDef(d.id), `${d.id} 查询失败`);
  }
});

test('A-04b：30 件同属一个 DECOR 组，D1 可整组关闭', () => {
  const decor = {
    id: 1,
    gx: 20,
    gy: 20,
    fx: 20,
    fy: 20,
    fw: 2,
    fh: 2,
    discern: null,
    variant: 0,
    sprite: 'deco-bamboo-01',
    w: 64,
    h: 73,
    depth: tileDepth(20, 20) + 0.5,
    kind: 'decor' as const,
    decorGroup: 'A-04b' as const,
  };
  const scene: SceneData = {
    tiles: [],
    props: [decor],
    actors: [],
    unlocked: 30,
    grid: 60,
  };
  const builder = new FrameBuilder(scene);
  const view = { width: LOGICAL_W, height: LOGICAL_H, dpr: 2 };
  const cam = cameraAt(1, 0, 320);
  const frameOn = builder.build(cam, 0, PALETTES.day, view);
  assert.equal(frameOn.stats.propsVisible, 1);
  assert.ok(frameOn.items.slice(0, frameOn.count).some((i) => i.sprite === 'deco-bamboo-01'));

  builder.setDecorGroupVisible(false);
  const frameOff = builder.build(cam, 0, PALETTES.day, view);
  assert.equal(frameOff.stats.propsVisible, 0);
  assert.ok(!frameOff.items.slice(0, frameOff.count).some((i) => i.sprite === 'deco-bamboo-01'));
});
