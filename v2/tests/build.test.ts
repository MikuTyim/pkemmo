import test from 'node:test';
import assert from 'node:assert/strict';
import { BuildSession, ENV_WEIGHTS, UNDO_HISTORY, cellKey } from '../src/core/buildState.ts';
import { createBuildScene } from '../src/core/buildScene.ts';
import {
  BUILDING_MANIFEST,
  DECOR_MANIFEST,
  availableBuildings,
  findBuildDef,
} from '../src/core/buildManifest.ts';
import { plaqueTransform, spriteKey, visualStates } from '../src/core/orientation.ts';

function session(opts: { packs?: Array<'A-02' | 'A-04a'>; rare?: number } = {}) {
  const b = createBuildScene();
  return new BuildSession({
    initialProps: b.scene.props,
    water: b.water,
    road: b.road,
    packs: opts.packs ?? ['A-02'],
    resources: { wood: 220, stone: 140, rare: opts.rare ?? 2 },
  });
}

test('manifest：A-02 4 类，A-04a 到位后 10 类，清单不写死', () => {
  assert.equal(availableBuildings(['A-02']).length, 4);
  assert.equal(availableBuildings(['A-02', 'A-04a']).length, 10);
  assert.equal(BUILDING_MANIFEST.length, 10);
  assert.equal(DECOR_MANIFEST.length, 5);
  const ids = new Set(BUILDING_MANIFEST.map((d) => d.id));
  assert.ok(ids.has('inn') && ids.has('beast') && ids.has('farm') && ids.has('lamp'));
  for (const d of BUILDING_MANIFEST) {
    assert.ok(d.overhangPx >= 0, `${d.id} 缺 overhangPx`);
    assert.ok(d.w > (d.fw + d.fh) * 16 || d.overhangPx > 0, `${d.id} 外挑尺寸异常`);
  }
});

test('校验顺序：地图内 → 不重叠 → 生产不压水 → 桥两端陆地 → 入口提示 → 稀有材料确认', () => {
  const b = session();
  // 1 地图外
  b.selectDef('lamp');
  b.moveGhost(-1, 5);
  assert.equal(b.ghostState!.validation.failedAt, 0);
  assert.match(b.ghostState!.validation.reason, /地图|解锁/);
  // 2 重叠（客栈初始占 2..4）
  b.moveGhost(3, 3);
  assert.equal(b.ghostState!.validation.failedAt, 1);
  // 3 生产压水（田圃 3×2 放到 gy=22 水面）
  b.selectDef('farm');
  b.moveGhost(10, 22);
  assert.equal(b.ghostState!.validation.failedAt, 2);
  // 4 桥端不接陆地（桥 1×3 放在 23..25，上端 22 是水）
  b.selectDef('bridge');
  b.moveGhost(10, 23);
  assert.equal(b.ghostState!.validation.failedAt, 3);
  // 桥正确落点：22..24，两端 21/25 是陆地
  b.moveGhost(10, 22);
  assert.equal(b.ghostState!.validation.ok, true);
  assert.ok(b.ghostState!.validation.warning, '入口未连路应提示');
  const bridge = b.confirm(0);
  assert.equal(bridge.ok, true);
  // 5 入口未连路只提示不阻止
  b.selectDef('lamp');
  b.moveGhost(5, 18);
  assert.equal(b.ghostState!.validation.ok, true);
  assert.match(b.ghostState!.validation.warning ?? '', /入口未连路/);
  assert.equal(b.confirm(0).ok, true);
});

test('稀有材料不足：先返回 needsConfirm，force 后才建造', () => {
  const b = session({ packs: ['A-02', 'A-04a'], rare: 0 });
  b.selectDef('shrine');
  b.moveGhost(12, 18);
  assert.equal(b.ghostState!.validation.ok, true);
  assert.equal(b.ghostState!.validation.needsConfirm, true);
  const first = b.confirm(0, false);
  assert.equal(first.ok, false);
  assert.equal(first.needsConfirm, true);
  assert.equal(b.placementsState.length, 0);
  const second = b.confirm(0, true);
  assert.equal(second.ok, true);
  assert.equal(b.placementsState.length, 1);
});

test('景致重复递减 1.0/0.6/0.36/0.2 与 E=0.4雅+0.35趣+0.25丰', () => {
  const b = session();
  const cells = [5, 6, 7, 8];
  for (const gx of cells) {
    b.selectDecor('bamboo');
    b.moveGhost(gx, 18);
    const r = b.confirm(0);
    assert.equal(r.ok, true);
  }
  assert.equal(b.placementsState.filter((p) => p.kind === 'decor').length, 4);
  const env = b.environment;
  const sum = 1 + 0.6 + 0.36 + 0.2;
  assert.ok(Math.abs(env.ya - 0.9 * sum) < 1e-6, `ya=${env.ya}`);
  assert.ok(Math.abs(env.qu - 0.4 * sum) < 1e-6, `qu=${env.qu}`);
  assert.ok(Math.abs(env.feng - 0.3 * sum) < 1e-6, `feng=${env.feng}`);
  const e = ENV_WEIGHTS.ya * env.ya + ENV_WEIGHTS.qu * env.qu + ENV_WEIGHTS.feng * env.feng;
  assert.ok(Math.abs(env.e - e) < 1e-6, `E=${env.e}`);
  assert.ok(b.placeMs < 50, `增量放置耗时 ${b.placeMs}ms 超过 50ms`);
});

test('撤销退款：施工 100%、完工 15s 内 80%、超时 50%，最多连续 5 步', () => {
  // 施工中
  const a = session();
  a.selectDef('inn');
  a.moveGhost(8, 18);
  assert.equal(a.confirm(0).ok, true);
  assert.equal(a.resourceState.wood, 190);
  const r1 = a.undo(1000);
  assert.equal(r1.rate, 1);
  assert.equal(a.resourceState.wood, 220);

  // 完工 15s 内
  const c = session();
  c.selectDef('inn');
  c.moveGhost(8, 18);
  c.confirm(0);
  c.tick(3000);
  assert.equal(c.placementsState[0].state, 'done');
  const r2 = c.undo(4000);
  assert.equal(r2.rate, 0.8);
  assert.equal(c.resourceState.wood, 190 + 24);

  // 超时拆解
  const d = session();
  d.selectDef('inn');
  d.moveGhost(8, 18);
  d.confirm(0);
  d.tick(3000);
  const r3 = d.undo(19001);
  assert.equal(r3.rate, 0.5);
  assert.equal(d.resourceState.wood, 190 + 15);

  // 连续 5 步
  const e = session();
  for (let i = 0; i < 6; i += 1) {
    e.selectDef('lamp');
    e.moveGhost(2 + i, 18);
    assert.equal(e.confirm(0).ok, true);
  }
  assert.equal(e.undoSteps, UNDO_HISTORY);
  for (let i = 0; i < 5; i += 1) assert.equal(e.undo(100).ok, true);
  assert.equal(e.undo(100).ok, false);
});

test('镜像正字：4 视觉态，匾额层 flipX 恒为 1，锚点随镜像重算', () => {
  const def = findBuildDef('inn')!;
  const states = visualStates();
  assert.equal(states.length, 4);
  const keys = new Set(states.map((s) => `${spriteKey(def, s)}|${s.mirror ? -1 : 1}`));
  assert.equal(keys.size, 4, '应有 4 个不同视觉态');
  const pivot = { x: 100, y: 200 };
  const size = { w: def.w, h: def.h };
  const offsets = states.map((s) => plaqueTransform(def, s, pivot, size));
  for (const o of offsets) assert.equal(o.flipX, 1);
  assert.notEqual(offsets[0].offsetX, offsets[1].offsetX, '镜像应重算锚点偏移');
  assert.notEqual(offsets[0].offsetX, offsets[2].offsetX, '转向应重算锚点偏移');
});

test('外挑不参与碰撞：屋顶越出 footprint 的格子仍可放 1×1', () => {
  const b = session();
  b.selectDef('inn');
  b.moveGhost(10, 6);
  assert.equal(b.confirm(0).ok, true);
  const inn = b.placementsState[0];
  assert.equal(inn.fw, 3);
  assert.equal(inn.fh, 3);
  // 占地右侧一格可放灯台；外挑精灵像素越界但不进入占用表
  b.selectDef('lamp');
  b.moveGhost(inn.fx + inn.fw, inn.fy + 1);
  assert.equal(b.ghostState!.validation.ok, true);
  const def = findBuildDef('inn')!;
  assert.ok(def.w > (def.fw + def.fh) * 16, '精灵宽应超过 footprint 等距宽');
  assert.equal(b.placementsState[0].fw * b.placementsState[0].fh, 9);
});

test('离线施工：tick 用真实时间到点完工，不依赖帧数', () => {
  const b = session();
  b.selectDef('lamp');
  b.moveGhost(4, 18);
  b.confirm(1000);
  assert.equal(b.placementsState[0].state, 'constructing');
  assert.equal(b.tick(1899), 0);
  assert.equal(b.tick(1900), 1);
  assert.equal(b.placementsState[0].state, 'done');
  assert.equal(b.placementsState[0].completedAt, 1900);
});

test('占用键按 footprint：桥跨水时水面格不被当作建筑占用', () => {
  const b = session();
  b.selectDef('bridge');
  b.moveGhost(10, 22);
  assert.equal(b.confirm(0).ok, true);
  const bridge = b.placementsState[0];
  assert.equal(bridge.fw * bridge.fh, 3);
  assert.equal(bridge.fx, 10);
  assert.equal(bridge.fy, 22);
  assert.ok(!b.placementsState.some((p) => cellKey(p.fx, p.fy) === cellKey(24, 24)));
});
