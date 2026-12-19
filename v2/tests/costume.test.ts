import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BODY_SUPPORT_LAYERS,
  COLLAR_STATES,
  COLLAR_THRESHOLDS,
  COSTUME_SLOT_ORDER,
  COSTUME_VARIANT_IDS,
  actorDrawSequence,
  costumeFrameKey,
  judgeCollarStates,
  paletteIndexFor,
} from '../src/core/costume.ts';
import { ACTOR_LAYERS } from '../src/core/actorGeometry.ts';
import { FrameBuilder, createScene } from '../src/core/scene.ts';
import { Camera } from '../src/core/camera.ts';
import { PALETTES } from '../src/core/palette.ts';
import { LOGICAL_H, LOGICAL_W } from '../src/core/types.ts';

const atlas = JSON.parse(
  readFileSync(new URL('../../public/assets/actor/costume/costume-atlas@2x.json', import.meta.url), 'utf8'),
) as {
  meta: {
    frame: { w: number; h: number };
    anchor: { x: number; y: number };
    scale: number;
  };
  layerOrder: string[];
  variants: Record<string, { paletteIndex: number; name: string; coat: string }>;
  frames: Record<string, { w: number; h: number; pivot: { x: number; y: number }; scale: number }>;
};

test('A-05：帧 64×96、锚点 (32,92)、5 部件 × 8 变体共 40 帧', () => {
  assert.deepEqual(atlas.meta.frame, { w: 64, h: 96 });
  assert.deepEqual(atlas.meta.anchor, { x: 32, y: 92 });
  assert.equal(atlas.meta.scale, 2);
  assert.deepEqual(atlas.layerOrder, [...COSTUME_SLOT_ORDER]);
  assert.deepEqual(Object.keys(atlas.variants), [...COSTUME_VARIANT_IDS]);
  assert.equal(Object.keys(atlas.frames).length, 40);
  for (const slot of COSTUME_SLOT_ORDER) {
    for (const variant of COSTUME_VARIANT_IDS) {
      const key = costumeFrameKey(slot, variant);
      const f = atlas.frames[key];
      assert.ok(f, `缺帧 ${key}`);
      assert.equal(f.w, 128);
      assert.equal(f.h, 192);
      assert.deepEqual(f.pivot, { x: 64, y: 184 });
      assert.equal(f.scale, 2);
    }
  }
});

test('A-05：variant → paletteIndex 8/8 唯一可达，不按列号硬编码', () => {
  const meta = COSTUME_VARIANT_IDS.map((id) => ({
    id,
    paletteIndex: atlas.variants[id].paletteIndex,
    name: atlas.variants[id].name,
    coat: atlas.variants[id].coat,
  }));
  assert.equal(new Set(meta.map((v) => v.paletteIndex)).size, 8);
  meta.forEach((v, i) => {
    assert.equal(paletteIndexFor(meta, v.id), i, `${v.id} 的 paletteIndex 应为 ${i}`);
    assert.equal(atlas.variants[v.id].paletteIndex, i);
  });
  assert.equal(paletteIndexFor(meta, 'v9'), null, '未登记变体不得静默回退');
});

test('A-05：R-WEAR 插在 neck 之后，不改 19 层素体数量', () => {
  assert.equal(ACTOR_LAYERS.length, 19);
  const seq = actorDrawSequence(COSTUME_SLOT_ORDER, ACTOR_LAYERS, 'collarClasp');
  assert.equal(seq.length, 24);
  const neckAt = seq.findIndex((p) => p.kind === 'body' && ACTOR_LAYERS[p.index].sprite === 'neck');
  const headAt = seq.findIndex((p) => p.kind === 'body' && ACTOR_LAYERS[p.index].sprite === 'head');
  assert.ok(neckAt >= 0 && headAt > neckAt);
  const wearAt = seq.findIndex((p) => p.kind === 'wear');
  assert.ok(wearAt > neckAt && wearAt < headAt, 'R-WEAR 必须插在 neck 与 head 之间');
  const wear = seq.filter((p) => p.kind === 'wear').map((p) => (p.kind === 'wear' ? p.slot : ''));
  assert.deepEqual(wear, [...COSTUME_SLOT_ORDER]);
  const bodyCount = seq.filter((p) => p.kind === 'body').length;
  assert.equal(bodyCount, 19);
});

test('A-05：领扣四档只切领口带/领扣，外层服饰始终保留', () => {
  const count = (state: 'void' | 'body' | 'collarBand' | 'collarClasp'): number =>
    actorDrawSequence(COSTUME_SLOT_ORDER, ACTOR_LAYERS, state).filter((p) => p.kind === 'wear').length;
  assert.equal(count('void'), 3);
  assert.equal(count('body'), 3);
  assert.equal(count('collarBand'), 4);
  assert.equal(count('collarClasp'), 5);
  assert.deepEqual([...COLLAR_STATES], ['void', 'body', 'collarBand', 'collarClasp']);
});

test('A-05：38px 窗口 / alpha≥128 / S0–S3 对应关系', () => {
  assert.deepEqual(COLLAR_THRESHOLDS.roi, { x: 13, y: 13, w: 38, h: 38 });
  assert.equal(COLLAR_THRESHOLDS.alphaCut, 128);
  assert.equal(COLLAR_THRESHOLDS.roi.x + COLLAR_THRESHOLDS.roi.w / 2, 32);
  assert.equal(COLLAR_THRESHOLDS.roi.y + COLLAR_THRESHOLDS.roi.h / 2, 32);
  assert.deepEqual(COLLAR_THRESHOLDS.states.map((s) => s.id), ['S0', 'S1', 'S2', 'S3']);
  assert.deepEqual(COLLAR_THRESHOLDS.states.map((s) => s.key), [
    'void',
    'body',
    'collarBand',
    'collarClasp',
  ]);
  assert.deepEqual([...BODY_SUPPORT_LAYERS], [
    'head',
    'neck',
    'torso',
    'armB',
    'armF',
    'legB',
    'legF',
    'skirt',
  ]);
});

test('A-05：四档判定边界（0 / 1145 / 68 / 27 为 PASS）', () => {
  const pass = judgeCollarStates({ void: 0, body: 1145, collarBand: 68, collarClasp: 27 });
  assert.equal(pass.verdict, 'PASS');
  assert.deepEqual(pass.states.map((s) => s.opaquePx), [0, 1145, 68, 27]);

  assert.equal(judgeCollarStates({ void: 1, body: 1145, collarBand: 68, collarClasp: 27 }).verdict, 'FAIL');
  assert.equal(judgeCollarStates({ void: 0, body: 899, collarBand: 68, collarClasp: 27 }).verdict, 'FAIL');
  assert.equal(judgeCollarStates({ void: 0, body: 1145, collarBand: 221, collarClasp: 27 }).verdict, 'FAIL');
  assert.equal(judgeCollarStates({ void: 0, body: 1145, collarBand: 68, collarClasp: 97 }).verdict, 'FAIL');
  assert.equal(judgeCollarStates({ void: 0, body: 900, collarBand: 60, collarClasp: 12 }).verdict, 'PASS');
  assert.equal(judgeCollarStates({ void: 0, body: 1300, collarBand: 220, collarClasp: 96 }).verdict, 'PASS');
});

test('A-05：FrameBuilder 叠加 R-WEAR 后 19 层素体数量不变', () => {
  const scene = createScene(2);
  const builder = new FrameBuilder(scene);
  builder.setCostume({
    enabled: true,
    layerOrder: [...COSTUME_SLOT_ORDER],
    variants: [...COSTUME_VARIANT_IDS],
    collarState: 'collarClasp',
  });
  const cam = new Camera();
  cam.setViewport(LOGICAL_W, LOGICAL_H, 2);
  cam.setCenter(0, 240);
  cam.setZoom(1.5);

  const count = (): { body: number; wear: number } => {
    const frame = builder.build(cam, 100, PALETTES.day, {
      width: LOGICAL_W,
      height: LOGICAL_H,
      dpr: 2,
    });
    const bodyNames = new Set(ACTOR_LAYERS.map((l) => l.sprite));
    let body = 0;
    let wear = 0;
    for (let i = 0; i < frame.count; i += 1) {
      const s = frame.items[i].sprite;
      if (bodyNames.has(s)) body += 1;
      if (s.startsWith('wear_')) wear += 1;
    }
    return { body, wear };
  };

  const clasp = count();
  assert.equal(clasp.body, scene.actors.length * 19);
  assert.equal(clasp.wear, scene.actors.length * 5);

  builder.setCollarState('collarBand');
  const band = count();
  assert.equal(band.body, scene.actors.length * 19);
  assert.equal(band.wear, scene.actors.length * 4);

  builder.setCollarState('body');
  const body = count();
  assert.equal(body.body, scene.actors.length * 19);
  assert.equal(body.wear, scene.actors.length * 3);
});

