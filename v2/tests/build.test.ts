import test from 'node:test';
import assert from 'node:assert/strict';
import { BuildSession, ENV_WEIGHTS, UNDO_HISTORY, cellKey } from '../src/core/buildState.ts';
import { createBuildScene, moveActorFree } from '../src/core/buildScene.ts';
import {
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
import { plaqueTransform, signPlacement, spriteKey } from '../src/core/orientation.ts';
import { BUILD_ART, BUILD_ART_ASSET_KEYS, BUILD_ART_ATLAS, DECOR_ART_ASSET_KEYS } from '../src/core/buildArt.generated.ts';

function session(opts: { packs?: Array<'A-02' | 'A-04a'>; rare?: number } = {}) {
  const b = createBuildScene();
  return new BuildSession({
    initialProps: b.scene.props,
    water: b.water,
    road: b.road,
    packs: opts.packs ?? ['A-02'],
    resources: { wood: 220, stone: 140, rare: opts.rare ?? 2 },
    // C-03 用例覆盖建造流程；G-01 v1.1 起客栈另需铜钱，测试给足额度
    economy: { coin: 600, reputation: 20 },
  });
}

test('manifest：A-02 4 类，A-04a 到位后 10 类，清单不写死', () => {
  assert.equal(availableBuildings(['A-02']).length, 4);
  assert.equal(availableBuildings(['A-02', 'A-04a']).length, 10);
  assert.equal(BUILDING_MANIFEST.length, 10);
  assert.equal(DECOR_MANIFEST.length, 35);
  const ids = new Set(BUILDING_MANIFEST.map((d) => d.id));
  for (const id of ['inn', 'pen', 'field', 'lamp', 'noodle', 'wood', 'granary', 'tea', 'lantern', 'gate']) {
    assert.ok(ids.has(id), `缺 ${id}`);
    assert.ok(BUILD_ART[id], `缺真图元数据 ${id}`);
  }
  for (const d of BUILDING_MANIFEST) {
    const art = BUILD_ART[d.id];
    assert.ok(d.overhangPx >= 0, `${d.id} 缺 overhangPx`);
    // manifest 的尺寸/外挑/匾额必须与图集生成数据一致，避免两边漂移
    assert.equal(d.w, art.w, `${d.id} w`);
    assert.equal(d.h, art.h, `${d.id} h`);
    assert.equal(d.overhangPx, art.overhangPx, `${d.id} overhang`);
    assert.equal(d.sign?.key ?? null, art.sign?.key ?? null, `${d.id} sign`);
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
  // 3 生产压水（田圃 3×3 放到 gy=22 水面）
  b.selectDef('field');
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
  b.selectDef('wood');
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
  const cells = [5, 7, 9, 11];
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

test('四态 sign_anchor 按 per-state 值生效：匾额层 flipX 恒为 1，只重算锚点', () => {
  const order = [
    { dir: 0, mirror: false },
    { dir: 1, mirror: false },
    { dir: 0, mirror: true },
    { dir: 1, mirror: true },
  ] as const;
  const expectX: Record<string, number[]> = {
    noodle: [-21.12, 21.12, 21.12, -21.12],
    granary: [-12.8, 12.8, 12.8, -12.8],
    tea: [-44, 44, 44, -44],
    gate: [-42.72, 42.72, 42.72, -42.72],
  };
  for (const [id, xs] of Object.entries(expectX)) {
    const def = findBuildDef(id)!;
    const pivot = { x: 100, y: 200 };
    const size = { w: def.w, h: def.h };
    order.forEach((o, i) => {
      const sign = signPlacement(def, o)!;
      assert.equal(sign.sprite, def.sign!.key);
      assert.equal(sign.flipX, 1);
      assert.ok(Math.abs(sign.dx - xs[i]) < 1e-6, `${id}/${id}-${i} dx=${sign.dx}`);
      const p = plaqueTransform(def, o, pivot, size);
      assert.equal(p.flipX, 1);
      assert.ok(Math.abs(p.offsetX - xs[i]) < 1e-6);
    });
    // 4 视觉态 = 2 视图 × 镜像；镜像不另出图
    const views = new Set(order.map((o) => spriteKey(def, o)));
    assert.deepEqual([...views].sort(), [`build-${id}-ne`, `build-${id}-nw`]);
  }
});

test('匾额层独立绘制：建筑可镜像，匾额 sprite 不翻转且锚点用 per-state 值', () => {
  const b = session({ packs: ['A-02', 'A-04a'] });
  b.selectDef('noodle');
  b.mirror(); // nw_m
  b.moveGhost(6, 17);
  const ghost = b.ghostItems();
  const signItem = ghost.find((g) => g.sprite === 'sign-mian')!;
  assert.ok(signItem, '幽灵预览应带真实匾额层');
  assert.equal(signItem.scaleX, 1, '匾额层 scaleX 必须为 1');
  assert.equal(b.confirm(0).ok, true);
  const prop = b.placedProps().find((p) => p.sprite === 'build-noodle-nw')!;
  assert.equal(prop.flipX, true, '建筑本体镜像');
  assert.equal(prop.signSprite, 'sign-mian');
  assert.ok(Math.abs((prop.signDx ?? 0) - 21.12) < 1e-6, `signDx=${prop.signDx}`);
  assert.ok((prop.ax ?? 0) >= 0 && (prop.ay ?? 0) >= 0, '建筑用 per-state 锚点');
});

test('四态锚点：镜像只做 x\' = W − x，再换回未翻转裁剪图坐标，运行时不会横移', () => {
  for (const art of Object.values(BUILD_ART)) {
    for (const view of ['nw', 'ne'] as const) {
      const base = art.states[view];
      const mirror = art.states[`${view}_m`];
      const trim = art.views[view];
      const eps = 0.011;
      // 非镜像：ax = pivot − trimX
      assert.ok(
        Math.abs(base.ax - (base.pivotX - trim.trimX)) < eps,
        `${art.id}/${view} ax=${base.ax} pivot=${base.pivotX} trimX=${trim.trimX}`,
      );
      assert.ok(
        Math.abs(base.ay - (base.pivotY - trim.trimY)) < eps,
        `${art.id}/${view} ay=${base.ay} pivotY=${base.pivotY} trimY=${trim.trimY}`,
      );
      // 镜像 manifest pivot 必须满足 x' = W − x
      assert.ok(
        Math.abs(mirror.pivotX - (art.canvasW - base.pivotX)) < eps,
        `${art.id}/${view}_m pivot=${mirror.pivotX} 应为 ${art.canvasW - base.pivotX}`,
      );
      assert.equal(mirror.flipX, true);
      assert.equal(mirror.view, view);
      // 镜像运行时锚点 = (W − pivot_mirror) − trimX，恒等于基准 ax；
      // 若直接拿 pivot_mirror − trimX 会二次镜像，是本用例要锁住的返工点。
      const flippedAx = art.canvasW - mirror.pivotX - trim.trimX;
      assert.ok(
        Math.abs(mirror.ax - flippedAx) < eps,
        `${art.id}/${view}_m ax=${mirror.ax} 应为 ${flippedAx}`,
      );
      assert.ok(
        Math.abs(mirror.ax - base.ax) < eps,
        `${art.id}/${view}_m ax=${mirror.ax} 应与基准 ${base.ax} 一致`,
      );
      // 匾额层不翻转，只按 per-state sign_anchor 重算，镜像后偏移取反
      if (base.signDx !== null && mirror.signDx !== null) {
        assert.ok(
          Math.abs(mirror.signDx + base.signDx) < eps,
          `${art.id}/${view}_m signDx=${mirror.signDx} 应为 ${-base.signDx}`,
        );
        assert.ok(Math.abs((mirror.signDy ?? 0) - (base.signDy ?? 0)) < eps);
      }
    }
  }
});

test('运行图集：1024 单页，帧表覆盖全部建筑/匾额/景致 key', () => {
  assert.equal(BUILD_ART_ATLAS.size, 1024);
  assert.equal(BUILD_ART_ATLAS.pagePx, 1024 * 1024);
  assert.ok(BUILD_ART_ATLAS.usedPx > 0 && BUILD_ART_ATLAS.usedPx <= BUILD_ART_ATLAS.pagePx);
  assert.ok(BUILD_ART_ATLAS.usedHeight > 0 && BUILD_ART_ATLAS.usedHeight <= 1024);
  assert.equal(
    BUILD_ART_ATLAS.frameCount,
    BUILD_ART_ASSET_KEYS.length + DECOR_ART_ASSET_KEYS.length,
  );
});

test('外挑不参与碰撞：屋顶越出 footprint 的格子仍可放 1×1', () => {
  const b = session();
  b.selectDef('inn');
  b.moveGhost(10, 16);
  assert.equal(b.confirm(0).ok, true);
  const inn = b.placementsState[0];
  assert.equal(inn.fw, 5);
  assert.equal(inn.fh, 5);
  // 占地右侧一格可放灯台；外挑精灵像素越界但不进入占用表
  b.selectDef('lamp');
  b.moveGhost(inn.fx + inn.fw, inn.fy + 1);
  assert.equal(b.ghostState!.validation.ok, true);
  const def = findBuildDef('inn')!;
  assert.ok(def.w > (def.fw + def.fh) * 16, '精灵宽应超过 footprint 等距宽');
  assert.equal(b.placementsState[0].fw * b.placementsState[0].fh, 25);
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

/** 渲染层启动时真正预出的资产 key：真图图集生成 key + 桥占位 + 匾额底板 */
function generatedKeys(): Set<string> {
  return new Set<string>([
    ...BUILD_ART_ASSET_KEYS,
    PLAQUE_ASSET_KEY,
    'build-bridge-nw',
    'build-bridge-ne',
  ]);
}

test('manifest 资产校验：当前清单只引用预出资产，启动通过', () => {
  const keys = generatedKeys();
  assert.deepEqual(missingAssetKeys(keys), []);
  assert.doesNotThrow(() => loadBuildManifestAssets(keys));
  // 默认引用两面真图 + 匾额层
  assert.deepEqual(
    buildAssetRefs(findBuildDef('inn')!).map((r) => r.key),
    ['build-inn-nw', 'build-inn-ne', 'sign-xieshan'],
  );
  const plaque = collectManifestAssetRefs().find((r) => r.key === PLAQUE_ASSET_KEY);
  assert.ok(plaque && !plaque.lazy, '匾额资产不能标 lazy');
});

test('manifest 资产校验：缺失且未标 lazy 即失败并给出缺失 key', () => {
  const refs: AssetRef[] = [{ key: 'build-x-nw' }, { key: 'build-x-ne' }];
  assert.deepEqual(missingAssetKeys(new Set(['build-x-nw']), refs), ['build-x-ne']);
  assert.throws(
    () => loadBuildManifestAssets(new Set(['build-x-nw']), refs),
    /build-x-ne/,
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
  const tea = findBuildDef('tea')!;
  const available = generatedKeys();
  // 茶棚竖幌只有 compact 档：引用集合里不能出现 standard
  const teaRefs = buildAssetRefs(tea).map((r) => r.key);
  assert.ok(teaRefs.includes('sign-cha-compact'));
  assert.ok(!teaRefs.some((k) => k.includes('standard')));
  assert.deepEqual(missingAssetKeys(available, buildAssetRefs(tea)), []);
  assert.doesNotThrow(() => loadBuildManifestAssets(available, buildAssetRefs(tea)));

  // 一旦引用未预出又没标 lazy 的 standard，启动失败并列出该 key
  const bad: BuildDef = {
    ...tea,
    assets: [...buildAssetRefs(tea), { key: 'sign-cha-standard' }],
  };
  assert.deepEqual(missingAssetKeys(available, buildAssetRefs(bad)), ['sign-cha-standard']);
  assert.throws(
    () => loadBuildManifestAssets(available, buildAssetRefs(bad)),
    /sign-cha-standard/,
  );

  // 标 lazy 后放行
  const lazy: BuildDef = {
    ...tea,
    assets: [...buildAssetRefs(tea), { key: 'sign-cha-standard', lazy: true }],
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
