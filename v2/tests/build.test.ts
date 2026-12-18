import test from 'node:test';
import assert from 'node:assert/strict';
import { BuildSession, ENV_WEIGHTS, UNDO_HISTORY, cellKey } from '../src/core/buildState.ts';
import { createBuildScene, moveActorFree } from '../src/core/buildScene.ts';
import {
  BRIDGE_DEF,
  BUILDING_MANIFEST,
  DECOR_MANIFEST,
  PLAQUE_ASSET_KEY,
  availableBuildings,
  buildAssetRefs,
  collectManifestAssetRefs,
  findBuildDef,
  loadBuildManifestAssets,
  missingAssetKeys,
  type AssetRef,
  type BuildDef,
} from '../src/core/buildManifest.ts';
import { plaqueTransform, signPlacement, spriteKey, visualStates } from '../src/core/orientation.ts';
import { BUILD_ART, BUILD_ART_ASSET_KEYS } from '../src/core/buildArt.generated.ts';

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

/* ------------------------------------------------- manifest 资产引用校验 */

/** 渲染层启动时预出的资产 key：匾额底板 + 每个建筑两面 */
function generatedKeys(): Set<string> {
  const keys = new Set<string>([PLAQUE_ASSET_KEY]);
  for (const def of [...BUILDING_MANIFEST, BRIDGE_DEF]) {
    keys.add(`build-${def.id}-a`);
    keys.add(`build-${def.id}-b`);
  }
  return keys;
}

test('manifest 资产校验：当前清单只引用预出资产，启动通过', () => {
  const keys = generatedKeys();
  assert.deepEqual(missingAssetKeys(keys), []);
  assert.doesNotThrow(() => loadBuildManifestAssets(keys));
  // 默认引用两面精灵；匾额底板是共享 key 且必须预出
  assert.deepEqual(
    buildAssetRefs(findBuildDef('inn')!).map((r) => r.key),
    ['build-inn-a', 'build-inn-b'],
  );
  const plaque = collectManifestAssetRefs().find((r) => r.key === PLAQUE_ASSET_KEY);
  assert.ok(plaque && !plaque.lazy, '匾额资产不能标 lazy');
});

test('manifest 资产校验：缺失且未标 lazy 即失败并给出缺失 key', () => {
  const refs: AssetRef[] = [{ key: 'build-x-a' }, { key: 'build-x-b' }];
  assert.deepEqual(missingAssetKeys(new Set(['build-x-a']), refs), ['build-x-b']);
  assert.throws(
    () => loadBuildManifestAssets(new Set(['build-x-a']), refs),
    /build-x-b/,
  );
  // 显式 lazy 的不要求预出
  assert.deepEqual(
    missingAssetKeys(new Set<string>(), [{ key: 'build-y-standard', lazy: true }]),
    [],
  );
  assert.doesNotThrow(() =>
    loadBuildManifestAssets(new Set<string>(), [{ key: 'build-y-standard', lazy: true }]),
  );
});

test('manifest 资产校验：茶棚只引用 compact，未预出的 standard 不得被引用', () => {
  const tea: BuildDef = {
    ...findBuildDef('stall')!,
    id: 'tea',
    label: '茶棚',
    assets: [{ key: 'build-tea-compact' }],
  };
  const available = new Set(['build-tea-compact']);
  // 只引用 compact：即使 standard 没预出也通过，加载器不会隐式要求同名变体
  assert.deepEqual(missingAssetKeys(available, buildAssetRefs(tea)), []);
  assert.doesNotThrow(() => loadBuildManifestAssets(available, buildAssetRefs(tea)));

  // 一旦引用未预出又没标 lazy 的 standard，启动失败并列出该 key
  const bad: BuildDef = {
    ...tea,
    assets: [{ key: 'build-tea-compact' }, { key: 'build-tea-standard' }],
  };
  assert.deepEqual(missingAssetKeys(available, buildAssetRefs(bad)), ['build-tea-standard']);
  assert.throws(
    () => loadBuildManifestAssets(available, buildAssetRefs(bad)),
    /build-tea-standard/,
  );

  // 标 lazy 后放行
  const lazy: BuildDef = {
    ...tea,
    assets: [{ key: 'build-tea-compact' }, { key: 'build-tea-standard', lazy: true }],
  };
  assert.deepEqual(missingAssetKeys(available, buildAssetRefs(lazy)), []);
  assert.doesNotThrow(() => loadBuildManifestAssets(available, buildAssetRefs(lazy)));
});

test('契兽/居民自由站位：保留小数坐标、不吸附格，越界夹回解锁区且深度有序', () => {
  const { scene } = createBuildScene();
  const moved = moveActorFree(scene.actors, 0, 9.37, 13.62);
  assert.ok(moved);
  assert.equal(moved!.gx, 9.37);
  assert.equal(moved!.gy, 13.62);
  // 再移一次仍保留小数，说明没有整格/半格吸附
  moveActorFree(scene.actors, 0, 10.11, 11.49);
  assert.equal(scene.actors.find((a) => a.id === 0)!.gx, 10.11);
  // 越界夹回 30×30 解锁区内
  const clamped = moveActorFree(scene.actors, 1, -5, 99);
  assert.equal(clamped!.gx, 0.25);
  assert.equal(clamped!.gy, 29.75);
  // 角色数组按深度升序，保证三路归并口径
  for (let i = 1; i < scene.actors.length; i += 1) {
    assert.ok(scene.actors[i].depth >= scene.actors[i - 1].depth);
  }
  // 反复移动不会让错位量累加：回到同一格时深度与首次一致
  const back = moveActorFree(scene.actors, 0, 9.37, 13.62)!;
  const depthFirst = back.depth;
  for (let i = 0; i < 5; i += 1) {
    moveActorFree(scene.actors, 0, 2.5 + i, 3.5 + i);
  }
  const again = moveActorFree(scene.actors, 0, 9.37, 13.62)!;
  assert.equal(again.depth, depthFirst);
});
