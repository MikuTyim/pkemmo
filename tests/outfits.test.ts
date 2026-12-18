import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { newSave, parseSave } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { PART_CATALOG } from '../src/data/wardrobe.ts';
import {
  ART_FRAME,
  ART_LAYER_ORDER,
  BODY_ART,
  OUTFIT_ART,
  OUTFIT_SLOT_LAYER,
  PATTERN_ART,
  stageForLevel,
  type BodyGroup,
  type FamilyId,
  type WearSlot,
} from '../src/data/outfits.ts';
import { puppetSlots } from '../src/render/sprite.ts';

const STAGES: BodyGroup[] = ['s1', 's2', 's3'];
const FAMILIES: FamilyId[] = ['bud', 'crystal', 'tide'];
const SLOTS: WearSlot[] = ['head', 'body', 'hand', 'foot', 'back', 'acc'];

function artwork(file: string): boolean {
  return existsSync(join(process.cwd(), 'public', file));
}

test('24 件装扮与 P-06 目录逐条对齐：id、槽位、价格、图层与 z', () => {
  const ids = Object.keys(OUTFIT_ART);
  assert.equal(ids.length, 24);
  assert.equal(PART_CATALOG.length, 24);
  for (const part of PART_CATALOG) {
    const art = OUTFIT_ART[part.id];
    assert.ok(art, `缺少 ${part.id} 的件层数据`);
    const slot: WearSlot = part.slot === 'accessory' ? 'acc' : (part.slot as WearSlot);
    assert.equal(art.slot, slot);
    assert.equal(art.price, part.price);
    assert.equal(art.layer, OUTFIT_SLOT_LAYER[slot]);
  }
  const total = PART_CATALOG.reduce((sum, part) => sum + part.price, 0);
  assert.equal(total, 1910);
});

test('层序与 13 层契约一致：背饰最底、五官之后才贴头/手/饰品', () => {
  assert.deepEqual(
    [...ART_LAYER_ORDER],
    [
      'wear_back',
      'body_base',
      'wear_foot',
      'wear_body',
      'wear_pattern',
      'head_base',
      'face_brow',
      'face_eye',
      'face_mouth',
      'wear_head',
      'wear_hand',
      'wear_acc',
      'rim',
    ]
  );
  assert.equal(OUTFIT_SLOT_LAYER.head, 'wear_head');
  assert.equal(OUTFIT_SLOT_LAYER.body, 'wear_body');
  assert.equal(OUTFIT_SLOT_LAYER.hand, 'wear_hand');
  assert.equal(OUTFIT_SLOT_LAYER.foot, 'wear_foot');
  assert.equal(OUTFIT_SLOT_LAYER.back, 'wear_back');
  assert.equal(OUTFIT_SLOT_LAYER.acc, 'wear_acc');
});

test('每件 × 三体型组：box 落在 512×640 帧内、无空洞、资源齐全', () => {
  for (const art of Object.values(OUTFIT_ART)) {
    assert.equal(art.gate.holes, 0, `${art.id} gate.holes`);
    assert.equal(art.gate.inFrame, true, `${art.id} gate.inFrame`);
    for (const stage of STAGES) {
      const piece = art.pieces[stage];
      assert.ok(piece, `${art.id} 缺少 ${stage}`);
      const [x0, y0, x1, y1] = piece.box;
      assert.ok(x0 >= 0 && y0 >= 0, `${art.id}/${stage} box 左上越界`);
      assert.ok(x1 <= ART_FRAME.width && y1 <= ART_FRAME.height, `${art.id}/${stage} box 右下越界`);
      assert.ok(x1 > x0 && y1 > y0, `${art.id}/${stage} box 为空`);
      assert.equal(artwork(piece.file), true, `缺少资源 ${piece.file}`);
    }
    assert.equal(artwork(art.thumb), true, `缺少卡面 ${art.thumb}`);
  }
});

test('素体、五官与六槽位默认件按三族三阶段齐全', () => {
  for (const family of FAMILIES) {
    for (const stage of STAGES) {
      const body = BODY_ART[family][stage];
      assert.equal(artwork(body.body), true, `${family}/${stage} 素体缺失`);
      for (const key of ['calm', 'happy', 'sleepy']) {
        assert.equal(artwork(body.face.brow[key]), true);
        assert.equal(artwork(body.face.mouth[key]), true);
      }
      for (const key of ['open', 'half', 'closed', 'happy', 'sleepy']) {
        assert.equal(artwork(body.face.eye[key]), true);
      }
      for (const slot of SLOTS) {
        const piece = body.wear[slot];
        assert.equal(artwork(piece.file), true, `${family}/${stage}/${slot} 默认件缺失`);
        const [x0, y0, x1, y1] = piece.box;
        assert.ok(x1 <= ART_FRAME.width && y1 <= ART_FRAME.height);
        assert.ok(x1 > x0 && y1 > y0);
      }
    }
    assert.equal(artwork(PATTERN_ART[family]), true);
  }
});

test('等级 → 体型组边界：1–4 幼体、5–9 成长体、10 成熟体', () => {
  for (const level of [1, 2, 3, 4]) assert.equal(stageForLevel(level), 's1');
  for (const level of [5, 6, 7, 8, 9]) assert.equal(stageForLevel(level), 's2');
  for (const level of [10, 11, 99]) assert.equal(stageForLevel(level), 's3');
});

test('老档直接读到新表现：owned/slots 原样保留，未知 id 交给渲染层回落', () => {
  const now = Date.now();
  const data = newSave({
    name: '测试',
    species: 'bud',
    colorIndex: 2,
    appearance: { crown: 0, back: 1, pattern: 1, eyes: 0, seed: 7 },
    stats: { vigor: 10, wit: 10, bond: 10 },
    now,
  });
  data.level = 6;
  data.wardrobe.owned = ['DR-01', 'DR-07', 'DR-17'];
  data.wardrobe.slots.head = 'DR-01';
  data.wardrobe.slots.body = 'DR-07';
  data.wardrobe.slots.back = 'DR-17';
  data.wardrobe.slots.hand = 'BASE';
  data.wardrobe.slots.accessory = 'not-exist';
  data.wardrobe.palette.primary = 5;

  const parsed = parseSave(JSON.parse(JSON.stringify(data)), now);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.data.wardrobe.owned, ['DR-01', 'DR-07', 'DR-17']);
  assert.equal(parsed.data.wardrobe.slots.head, 'DR-01');
  assert.equal(parsed.data.wardrobe.slots.hand, 'BASE');
  assert.equal(parsed.data.wardrobe.palette.primary, 5);

  const slots = puppetSlots(parsed.data.wardrobe);
  assert.equal(slots.head, 'DR-01');
  assert.equal(slots.body, 'DR-07');
  assert.equal(slots.back, 'DR-17');
  assert.equal(slots.acc, 'not-exist');
  assert.equal(OUTFIT_ART['BASE'], undefined);
  assert.equal(OUTFIT_ART['not-exist'], undefined);
});

test('商城购买与穿戴：扣绒币、记流水、重复购买不重复扣钱', () => {
  const now = Date.now();
  const data = newSave({
    name: '测试',
    species: 'crystal',
    colorIndex: 1,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 3 },
    stats: { vigor: 10, wit: 10, bond: 10 },
    now,
  });
  data.wallet.coins = 1000;
  const store = new Store(data, now);
  const coins = data.wallet.coins;

  const first = store.buyPart('DR-06', now);
  assert.deepEqual(first, { ok: true, free: false });
  assert.equal(store.ownsPart('DR-06'), true);
  assert.equal(data.wallet.coins, coins - 90);
  assert.equal(data.wallet.purchases.at(-1)?.itemId, 'DR-06');

  const again = store.buyPart('DR-06', now);
  assert.deepEqual(again, { ok: false, reason: 'owned' });
  assert.equal(data.wallet.coins, coins - 90);
});

test('穿戴校验：只能穿已拥有且槽位匹配的件，脱下回默认件', () => {
  const now = Date.now();
  const data = newSave({
    name: '测试',
    species: 'tide',
    colorIndex: 0,
    appearance: { crown: 2, back: 1, pattern: 0, eyes: 0, seed: 5 },
    stats: { vigor: 10, wit: 10, bond: 10 },
    now,
  });
  data.wallet.coins = 1000;
  const store = new Store(data, now);

  assert.equal(store.equipPart('head', 'DR-01'), false);
  store.buyPart('DR-01');
  assert.equal(store.equipPart('head', 'DR-01'), true);
  assert.equal(data.wardrobe.slots.head, 'DR-01');
  assert.equal(store.equipPart('body', 'DR-01'), false);
  assert.equal(store.equipPart('head', null), true);
  assert.equal(data.wardrobe.slots.head, null);
});

test('条件免费：等级达标后按 0 绒币入手，未达标仍按原价', () => {
  const now = Date.now();
  const data = newSave({
    name: '测试',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 9 },
    stats: { vigor: 10, wit: 10, bond: 10 },
    now,
  });
  data.wallet.coins = 500;
  data.level = 1;
  const store = new Store(data, now);
  assert.equal(store.isPartFree('DR-07'), false);

  data.level = 5;
  assert.equal(store.isPartFree('DR-07'), true);
  const result = store.buyPart('DR-07', now);
  assert.deepEqual(result, { ok: true, free: true });
  assert.equal(data.wallet.coins, 500);
  assert.equal(store.ownsPart('DR-07'), true);
});
