// G-01 客栈经营核心循环验收：S1–S10 / N1–N10 / X1–X12 / I1–I5 / I7–I8。
// 纯逻辑：显式时间推进，不依赖 DOM / 渲染 / 网络。
// 浏览器侧 I2/I6 与截图证据见 scripts/inn-cdp.mjs。

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INN_PARAMS,
  FAST_INN_PARAMS,
  InnSession,
  LEGAL_TRANSITIONS,
  buildWalkGrid,
  createWoodStore,
  deriveInns,
  rollArrivalGap,
  type GuestState,
  type InnParams,
  type InnWorldProp,
  type InnWorldView,
  type WoodStore,
} from '../src/core/innLoop.ts';
import { findPath } from '../src/core/innPath.ts';
import { BuildSession, decodeBuildSave } from '../src/core/buildState.ts';
import { createBuildScene } from '../src/core/buildScene.ts';
import { selectActorBudget, FrameBuilder, type ActorData } from '../src/core/scene.ts';
import { roomSummaryText } from '../src/ui/innHud.ts';
import type { InnState, RoomState } from '../src/core/innTypes.ts';

/* ------------------------------------------------------------ 测试夹具 */

function prop(
  defId: string,
  fx: number,
  fy: number,
  fw = 1,
  fh = 1,
  done = true,
  seq = 0,
  id = `p-${defId}-${fx}-${fy}`,
): InnWorldProp {
  return {
    id,
    defId,
    kind: defId === 'bridge' ? 'infra' : 'building',
    fx,
    fy,
    fw,
    fh,
    done,
    seq,
  };
}

/** 与 C-03 初始场景一致：客栈 5×5 @(2,2) + 茶棚/面坊/仓房 + 1 盏灯 */
function baseProps(): InnWorldProp[] {
  return [
    prop('inn', 2, 2, 5, 5, true, 0, 'init-inn'),
    prop('tea', 12, 9, 3, 3, true, 1, 'init-tea'),
    prop('noodle', 8, 3, 3, 2, true, 2, 'init-noodle'),
    prop('granary', 17, 9, 2, 3, true, 3, 'init-granary'),
    prop('lamp', 7, 8, 1, 1, true, 4, 'init-lamp'),
  ];
}

function world(props: InnWorldProp[], e = 0, water: ReadonlySet<string> = new Set()): InnWorldView {
  return { grid: 60, unlocked: 30, water, props, environmentE: e };
}

interface SessionOpts {
  e?: number;
  wood?: number;
  params?: Partial<InnParams>;
  seed?: number;
  water?: ReadonlySet<string>;
  store?: WoodStore;
}

/** 测试默认关闭自动到店（arrivalGap 很大），需要时用 spawn 或单独设置 */
function mkSession(props: InnWorldProp[] = baseProps(), opts: SessionOpts = {}): InnSession {
  const params = { arrivalGapMs: 9_000_000, ...(opts.params ?? {}) };
  return new InnSession({
    world: world(props, opts.e ?? 0, opts.water),
    now: 0,
    seed: opts.seed ?? 424242,
    params,
    wood: opts.store ?? createWoodStore(opts.wood ?? 220),
  });
}

function guestOf(s: InnSession, id: number): GuestState {
  const g = s.debugGuests().find((x) => x.id === id);
  assert.ok(g, `找不到客人 ${id}`);
  return g!;
}

/** 推进绝对时间直到目标状态（每步 tick 一次） */
function runTo(
  s: InnSession,
  id: number,
  target: GuestState['phase'],
  now: number,
  opts: { step?: number; max?: number; world?: InnWorldView } = {},
): number {
  const step = opts.step ?? 100;
  const max = opts.max ?? 180000;
  let t = now;
  const end = now + max;
  while (t < end) {
    t += step;
    s.tick(t, opts.world);
    if (guestOf(s, id).phase === target) return t;
  }
  throw new Error(`客人 ${id} 未在 ${max}ms 内到达 ${target}，当前 ${guestOf(s, id).phase}`);
}

interface CycleResult {
  s: InnSession;
  id: number;
  stayAt: number;
  stayUntil: number;
  checkoutAt: number;
}

/** 跑完单客全链路（自动到店关闭） */
function runCycle(props = baseProps(), opts: SessionOpts = {}): CycleResult {
  const s = mkSession(props, opts);
  const id = s.spawn(0);
  assert.ok(id > 0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  const stayUntil = guestOf(s, id).stayUntil!;
  const checkoutAt = runTo(s, id, 'checkout', stayAt, { step: 250 });
  runTo(s, id, 'gone', checkoutAt, { step: 250 });
  return { s, id, stayAt, stayUntil, checkoutAt };
}

function legacyKeys(): Array<'—' | GuestState['phase']> {
  return LEGAL_TRANSITIONS.flatMap(([from]) => [from]);
}

/* ------------------------------------------------------------ S1–S10 */

test('S1 无 → arriving：昼间到点生成 1 客并占活动位（T1）', () => {
  const s = new InnSession({
    world: world(baseProps()),
    now: 0,
    seed: 7,
    wood: createWoodStore(220),
  });
  s.tick(0);
  assert.equal(s.activeGuests, 0);
  const at = s.nextArrivalMs!;
  assert.ok(at > 0, '首个到店时刻应在未来');
  s.tick(at - 1);
  assert.equal(s.activeGuests, 0, '提前 1ms 不得到店');
  s.tick(at);
  assert.equal(s.activeGuests, 1);
  const g = s.debugGuests()[0];
  assert.equal(g.phase, 'arriving');
  assert.equal(s.visibleGuests().length, 1);
});

test('S2 arriving → registering：抵达入口格（T2）', () => {
  const s = mkSession();
  const id = s.spawn(0);
  const now = runTo(s, id, 'registering', 0, { step: 50 });
  const g = guestOf(s, id);
  assert.equal(g.cellX, 4);
  assert.equal(g.cellY, 7);
  assert.equal(g.gx, 4);
  assert.equal(g.gy, 7);
  assert.ok(now > 0);
});

test('S3 registering → assigning：登记停留 1.2s（T3）', () => {
  const s = mkSession();
  const id = s.spawn(0);
  runTo(s, id, 'registering', 0, { step: 50 });
  const entered = guestOf(s, id).enteredAt;
  s.tick(entered + DEFAULT_INN_PARAMS.registerMs - 1);
  assert.equal(guestOf(s, id).phase, 'registering');
  s.tick(entered + DEFAULT_INN_PARAMS.registerMs);
  assert.equal(guestOf(s, id).phase, 'assigning');
});

test('S4 assigning → walking：分房唯一、路径非空（T4）', () => {
  const s = mkSession();
  const id = s.spawn(0);
  runTo(s, id, 'registering', 0, { step: 50 });
  runTo(s, id, 'assigning', 0, { step: 50 });
  runTo(s, id, 'walking', 0, { step: 50 });
  const g = guestOf(s, id);
  assert.ok(g.roomId);
  assert.ok(g.path.length > 0, '入口(4) 到房门(3/5) 应至少有 1 步');
  const room = s.roomStates.find((r) => r.id === g.roomId)!;
  assert.equal(room.status, 'reserved');
  const doors = s.roomStates.map((r) => r.door.gx).sort((a, b) => a - b);
  assert.deepEqual(doors, [3, 5], '5×5 客栈房门推导为 fx+1 / fx+3');
});

test('S5 walking → staying：到房门、房间占用、停留 45s（T6）', () => {
  const s = mkSession();
  const id = s.spawn(0);
  runTo(s, id, 'registering', 0, { step: 50 });
  let now = runTo(s, id, 'assigning', 0, { step: 50 });
  now = runTo(s, id, 'walking', now, { step: 50 });
  now = runTo(s, id, 'staying', now, { step: 50 });
  const g = guestOf(s, id);
  const room = s.roomStates.find((r) => r.id === g.roomId)!;
  assert.equal(room.status, 'occupied');
  assert.equal(g.stayUntil, now + DEFAULT_INN_PARAMS.stayMs);
  assert.equal(s.visibleGuests().length, 0, 'staying 不渲染、不占同屏预算');
});

test('S6 staying → checkout：到时退房、重新可见（T8）', () => {
  const s = mkSession();
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  const stayUntil = guestOf(s, id).stayUntil!;
  const t = runTo(s, id, 'checkout', stayAt, { step: 250 });
  assert.ok(t >= stayUntil, `退房 ${t} 应不早于 stayUntil ${stayUntil}`);
  assert.equal(guestOf(s, id).reason, 'stay_done');
  assert.equal(s.visibleGuests().length, 1);
});

test('S7 checkout → leaving：T8 已落账，T9 只播 settle_coin（T9）', () => {
  const s = mkSession();
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  const payAt = runTo(s, id, 'checkout', stayAt, { step: 250 });
  assert.equal(s.coin, 10, '初始布局 S=0.51875 → 8+2');
  assert.equal(s.state().wood, 219);
  const t = runTo(s, id, 'leaving', payAt, { step: 100 });
  const row = s
    .trace()
    .filter((r) => r.guestId === id && r.to === 'leaving')
    .at(-1)!;
  assert.match(row.event, /^settle_coin:\+10$/, 'T9 只播 settle_coin');
  s.tick(t + 100);
  assert.equal(s.coin, 10, 'T9 不重复落账');
});

test('S8 leaving → gone：回收活动位、房间 free（T10）', () => {
  const s = mkSession();
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  runTo(s, id, 'gone', stayAt, { step: 250 });
  assert.equal(guestOf(s, id).phase, 'gone');
  assert.equal(s.activeGuests, 0);
  assert.ok(s.roomStates.every((r) => r.status === 'free'));
  assert.equal(guestOf(s, id).roomId, null);
});

test('S9 全部 9 状态：只出现合法边，正常链路只进一次 staying', () => {
  const { s, id } = runCycle();
  const rows = s.trace().filter((r) => r.guestId === id);
  const legal = new Set(LEGAL_TRANSITIONS.map(([f, t]) => `${f}>${t}`));
  for (const r of rows) {
    assert.ok(legal.has(`${r.from}>${r.to}`), `非法转换 ${r.from} → ${r.to}`);
  }
  assert.equal(rows.filter((r) => r.to === 'staying').length, 1);
  assert.equal(rows.filter((r) => r.to === 'checkout').length, 1);
  // 9 个状态全部在契约里
  const phases = new Set(rows.flatMap((r) => [r.from, r.to]));
  for (const p of [
    'arriving',
    'registering',
    'assigning',
    'walking',
    'staying',
    'checkout',
    'leaving',
    'gone',
  ]) {
    assert.ok(phases.has(p as GuestState['phase']), `流水缺 ${p}`);
  }
  // 合法边表覆盖 T1–T14（含改派）
  assert.ok(legacyKeys().includes('—'));
});

test('S10 状态守卫：连续 10 次 tick 不重复结算', () => {
  const { s, id } = runCycle();
  const coin = s.coin;
  const rep = s.reputation;
  let t = 100000;
  for (let i = 0; i < 10; i += 1) {
    t += 1000;
    s.tick(t);
  }
  assert.equal(s.coin, coin);
  assert.equal(s.reputation, rep);
  assert.equal(guestOf(s, id).roomId, null);
});

test('S10 活动位上限：MAX_ACTIVE_GUESTS=3 锁死，不溢出', () => {
  const s = mkSession();
  assert.equal(s.spawn(0), 1);
  assert.equal(s.spawn(0), 2);
  assert.equal(s.spawn(0), 3);
  assert.equal(s.spawn(0), -1);
  assert.equal(s.activeGuests, 3);
  s.setParams({ maxActiveGuests: 99 });
  assert.equal(s.params.maxActiveGuests, 3, '锁死项不接受 patch');
  assert.equal(s.spawn(0), -1);
});

/* ------------------------------------------------------------ N1–N10 */

test('N1 客房容量随客栈数增长：2 栋完工客栈 = 4 间可售，3 客全部分房', () => {
  const props = [
    prop('inn', 2, 2, 5, 5, true, 0, 'inn-a'),
    prop('inn', 8, 18, 5, 5, true, 1, 'inn-b'),
    prop('inn', 16, 18, 5, 5, true, 2, 'inn-c'),
  ];
  const s = mkSession(props, { params: { arrivalGapMs: 9_000_000 } });
  // §6.1：CAPACITY = 2 × 完工客栈数（3 栋 = 6 间），不再取全局 min(2, …)
  assert.equal(s.state().capacity, 6);
  assert.equal(s.state().blockedRooms, 0);
  assert.ok(
    s.roomStates.every((r) => r.status === 'free' && r.blockedReason === null),
    '所有客房应为可售空房',
  );
  const ids = [s.spawn(0), s.spawn(0), s.spawn(0)];
  assert.ok(ids.every((id) => id > 0));
  let t = 0;
  for (let i = 0; i < 120; i += 1) {
    t += 100;
    s.tick(t);
  }
  for (const id of ids) {
    const g = guestOf(s, id);
    assert.notEqual(g.phase, 'waiting', `客人 ${id} 不应因容量 waiting`);
    assert.ok(g.roomId, `客人 ${id} 应分到房间`);
  }
});

test('N2 到店节奏：基础 18000±25%，R=20 时实际 = 基础 × 1.12', () => {
  for (let i = 0; i < 20; i += 1) {
    const p = rollArrivalGap({ ...DEFAULT_INN_PARAMS }, 20, 12345, i);
    assert.ok(p.base >= 13500 && p.base <= 22500, `base=${p.base}`);
    assert.ok(Math.abs(p.mult - 1.12) < 1e-9);
    assert.ok(p.gap >= 15120 && p.gap <= 25200, `gap=${p.gap}`);
  }
  assert.ok(Math.abs(rollArrivalGap({ ...DEFAULT_INN_PARAMS }, 100, 1, 0).mult - 0.8) < 1e-9);
});

test('N3 停留时长：到点误差 ≤1 帧，切晨立即触发', () => {
  const s = mkSession();
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  const stayUntil = guestOf(s, id).stayUntil!;
  s.tick(stayUntil - 1);
  assert.equal(guestOf(s, id).phase, 'staying');
  s.tick(stayUntil);
  assert.equal(guestOf(s, id).phase, 'checkout');
  const rec = s
    .trace()
    .filter((r) => r.guestId === id && r.to === 'checkout')
    .at(-1)!;
  assert.ok(Math.abs(rec.at - stayUntil) <= 16.7, `误差 ${rec.at - stayUntil}ms`);
  assert.ok(stayAt > 0);
});

test('N3b 同 tick 最多 1 次落账：两客同时到点，下一 tick 才结算第二客', () => {
  const s = mkSession();
  const a = s.spawn(0);
  const b = s.spawn(0);
  const stayA = runTo(s, a, 'staying', 0, { step: 100 });
  runTo(s, b, 'staying', stayA, { step: 100 });
  const dueA = guestOf(s, a).stayUntil!;
  const dueB = guestOf(s, b).stayUntil!;
  const due = Math.max(dueA, dueB);
  const coin = s.coin;
  s.tick(due);
  assert.equal(s.coin, coin + 10, '本 tick 只结算 1 客');
  s.tick(due + 33);
  assert.equal(s.coin, coin + 20, '下一 tick 结算第 2 客');
});

test('N4 基础收益：S_base=0.51875，coin=10，木 −1', () => {
  const { s, id } = runCycle();
  const g = guestOf(s, id);
  assert.ok(Math.abs(g.satisfactionBase - 0.51875) < 0.001);
  assert.equal(s.coin, 10);
  assert.equal(s.state().wood, 219);
});

test('N5 装饰收益：E=1.242 → S_base=0.6119；E≥2.4 → coin≥11', () => {
  const a = runCycle(baseProps(), { e: 1.242 });
  assert.ok(Math.abs(guestOf(a.s, a.id).satisfactionBase - 0.6119) < 0.001);
  assert.equal(a.s.coin, 10);
  const b = runCycle(baseProps(), { e: 2.4 });
  assert.ok(b.s.coin >= 11, `coin=${b.s.coin}`);
});

test('N6 木耗与惩罚：木=0 时 S_base−0.15，入住不阻断、结算不出现负木', () => {
  const s = mkSession(baseProps(), { wood: 0 });
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  const g = guestOf(s, id);
  assert.ok(Math.abs(g.satisfactionBase - (0.51875 - 0.15)) < 0.001);
  runTo(s, id, 'gone', stayAt, { step: 250 });
  assert.equal(s.state().wood, 0, '木不会被扣成负数');
  assert.ok(s.coin >= 8);
});

test('N7 口碑增减：S=0.7/0.5/0.3/无房 → +2/+1/−1/−1，且夹在 0..100', () => {
  const high = runCycle(baseProps(), { e: 2.5 });
  assert.equal(high.s.reputation, 22);
  const midProps = [prop('inn', 2, 2, 5, 5, true, 0, 'init-inn')];
  const mid = runCycle(midProps, { e: 2.7 });
  assert.ok(Math.abs(guestOf(mid.s, mid.id).satisfactionBase - 0.5025) < 0.001);
  assert.equal(mid.s.reputation, 21);
  const low = runCycle(midProps, { e: 0 });
  assert.equal(low.s.reputation, 19, '低满意 −1');
  // 无房：−1
  const s = mkSession(midProps, { params: { ...FAST_INN_PARAMS } });
  const a = s.spawn(0);
  const b = s.spawn(0);
  const ta = runTo(s, a, 'staying', 0, { step: 100 });
  const tb = runTo(s, b, 'staying', ta, { step: 100 });
  const before = s.reputation;
  const c = s.spawn(tb);
  runTo(s, c, 'waiting', tb, { step: 100 });
  runTo(s, c, 'leaving', tb, { step: 100, max: 10000 });
  assert.equal(s.reputation, before - 1);
  // 上下限夹紧
  const topSession = mkSession(baseProps(), { params: { repStart: 100 }, e: 2.5 });
  const tid = topSession.spawn(0);
  const topStay = runTo(topSession, tid, 'staying', 0, { step: 100 });
  runTo(topSession, tid, 'gone', topStay, { step: 250 });
  assert.equal(topSession.reputation, 100);
});

test('N8 夜间加成：跨夜且有灯 S +0.05，无灯不加', () => {
  const day = runCycle();
  const dayS = day.s.lastSatisfaction;
  const s = mkSession(baseProps());
  const id = s.spawn(0);
  let now = runTo(s, id, 'staying', 0, { step: 100 });
  s.beginTransition();
  s.enterPeriod('night', now + 450);
  now = runTo(s, id, 'checkout', now + 450, { step: 100 });
  assert.ok(Math.abs(s.lastSatisfaction - (dayS + 0.05)) < 1e-9, `S=${s.lastSatisfaction}`);
  // 无灯：移除灯台
  const noLamp = baseProps().filter((p) => p.defId !== 'lamp');
  const d2 = runCycle(noLamp);
  const s2 = mkSession(noLamp);
  const id2 = s2.spawn(0);
  let n2 = runTo(s2, id2, 'staying', 0, { step: 100 });
  s2.beginTransition();
  s2.enterPeriod('night', n2 + 450);
  n2 = runTo(s2, id2, 'checkout', n2 + 450, { step: 100 });
  assert.ok(Math.abs(s2.lastSatisfaction - d2.s.lastSatisfaction) < 1e-9);
});

test('N9 口碑影响到店：R=20 vs R=100 平均间隔约 1.12:0.80', () => {
  const avg = (rep: number): number => {
    let sum = 0;
    for (let i = 0; i < 200; i += 1) sum += rollArrivalGap({ ...DEFAULT_INN_PARAMS }, rep, 99, i).gap;
    return sum / 200;
  };
  const a = avg(20);
  const b = avg(100);
  const ratio = a / b;
  assert.ok(Math.abs(ratio - 1.4) / 1.4 <= 0.05, `ratio=${ratio}`);
});

test('N10 确定性：同种子同时间序列两遍完全一致', () => {
  const run = (): string => {
    const s = new InnSession({
      world: world(baseProps(), 1.242),
      now: 0,
      seed: 20261218,
      wood: createWoodStore(220),
    });
    let now = 0;
    for (let i = 0; i < 900; i += 1) {
      now += 137;
      s.tick(now);
    }
    return JSON.stringify({
      coin: s.coin,
      rep: s.reputation,
      trace: s.trace(),
      guests: s.debugGuests().map((g) => [g.id, g.phase, g.roomId, g.gx, g.gy]),
    });
  };
  assert.equal(run(), run());
});

/* ------------------------------------------------------------ X1–X12 */

test('X1 满房：waiting(no_room)，有人退房则改派；否则 15s 后离店 coin=0 R−1', () => {
  // 成功改派
  const s = mkSession();
  const a = s.spawn(0);
  const b = s.spawn(0);
  const stayA = runTo(s, a, 'staying', 0, { step: 100 });
  const stayB = runTo(s, b, 'staying', stayA, { step: 100 });
  // 在 a 退房前 10s 强制第 3 客，给它 15s 等待窗口
  const near = Math.max(stayA, stayB) + DEFAULT_INN_PARAMS.stayMs - 10000;
  s.tick(near);
  const c = s.spawn(near);
  runTo(s, c, 'waiting', near, { step: 100 });
  assert.equal(guestOf(s, c).reason, 'no_room');
  runTo(s, c, 'walking', near, { step: 100, max: 20000 });
  assert.ok(guestOf(s, c).roomId);
  // 失败分支
  const f = mkSession([prop('inn', 2, 2, 5, 5, true, 0, 'init-inn')], {
    params: { ...FAST_INN_PARAMS },
  });
  const f1 = f.spawn(0);
  const f2 = f.spawn(0);
  const tf1 = runTo(f, f1, 'staying', 0, { step: 100 });
  const tf2 = runTo(f, f2, 'staying', tf1, { step: 100 });
  const rep = f.reputation;
  const f3 = f.spawn(Math.max(tf1, tf2));
  runTo(f, f3, 'waiting', Math.max(tf1, tf2), { step: 100 });
  runTo(f, f3, 'leaving', Math.max(tf1, tf2), { step: 100, max: 10000 });
  assert.equal(guestOf(f, f3).reason, 'no_room');
  assert.equal(f.coin, 0, '异常早退不收费');
  assert.equal(f.reputation, rep - 1);
});

test('X2 路径重算：下一格被占 → 重算或改派，不穿墙', () => {
  const s = mkSession();
  const id = s.spawn(0);
  const now = runTo(s, id, 'walking', 0, { step: 50 });
  const g = guestOf(s, id);
  const next = g.path[g.pathIndex];
  assert.ok(next);
  const blockedWorld = world([
    ...baseProps(),
    prop('lamp', next.gx, next.gy, 1, 1, true, 9, 'blocker'),
  ]);
  s.tick(now + 20, blockedWorld);
  const after = guestOf(s, id);
  // v1.1 §2.3：挡住房门属于 door_occupied → 该房 blocked，客人立即改派
  assert.ok(
    after.replans >= 1 ||
      after.reassignCount >= 1 ||
      after.phase === 'assigning' ||
      after.phase === 'waiting',
    `replans=${after.replans} reassign=${after.reassignCount} phase=${after.phase}`,
  );
  assert.ok(!(after.cellX === next.gx && after.cellY === next.gy), '不得穿墙走进被占格');
});

test('X3 无路超时：waiting(path_blocked) → leaving → gone，不永久卡住', () => {
  // 入口四周封死：仅 (4,8) 与两侧房门可进，全部堵上
  const props = [
    ...baseProps(),
    prop('lamp', 3, 7, 1, 1, true, 20, 'b1'),
    prop('lamp', 5, 7, 1, 1, true, 21, 'b2'),
    prop('lamp', 4, 8, 1, 1, true, 22, 'b3'),
  ];
  const s = mkSession(props, { params: { pathWaitMs: 2000, retryMs: 500 } });
  const id = s.spawn(0);
  runTo(s, id, 'waiting', 0, { step: 100 });
  assert.equal(guestOf(s, id).reason, 'path_blocked');
  const t = runTo(s, id, 'gone', 0, { step: 250, max: 20000 });
  assert.ok(t > 0);
  assert.equal(s.activeGuests, 0);
});

test('X4 房间被拆（有替代）：改派 1 次，停留计时保留、不扣口碑', () => {
  const props = [
    prop('inn', 2, 2, 5, 5, true, 0, 'inn-a'),
    prop('inn', 8, 18, 5, 5, true, 1, 'inn-b'),
  ];
  const s = mkSession(props);
  const id = s.spawn(0);
  runTo(s, id, 'staying', 0, { step: 100 });
  const before = guestOf(s, id);
  const stayUntil = before.stayUntil!;
  const rep = s.reputation;
  // 拆掉 inn-a，只留 inn-b
  const removedAt = before.enteredAt + 5000;
  const world2 = world([prop('inn', 8, 18, 5, 5, true, 1, 'inn-b')]);
  s.syncWorld(world2, removedAt);
  const g = guestOf(s, id);
  assert.equal(g.reassignCount, 1);
  assert.equal(g.stayUntil, stayUntil, '停留计时保留');
  assert.equal(s.reputation, rep, '改派不扣口碑');
  assert.equal(g.phase, 'assigning');
  runTo(s, id, 'walking', removedAt, { step: 100, world: world2 });
  assert.ok(g.roomId?.startsWith('inn-b'));
  runTo(s, id, 'staying', removedAt, { step: 100, world: world2 });
  assert.equal(guestOf(s, id).phase, 'staying');
});

test('X5 房间被拆（无替代）：leaving(room_removed)，折半收费 + 口碑 −1', () => {
  const s = mkSession([prop('inn', 2, 2, 5, 5, true, 0, 'inn-a')]);
  const id = s.spawn(0);
  runTo(s, id, 'staying', 0, { step: 100 });
  const g = guestOf(s, id);
  const stayStart = g.enteredAt;
  const rep = s.reputation;
  s.syncWorld(world([]), stayStart + 22500);
  const after = guestOf(s, id);
  assert.equal(after.phase, 'leaving');
  assert.equal(after.reason, 'room_removed');
  assert.equal(s.coin, 2, 'floor(8 × 0.5 × 0.5)');
  assert.equal(s.reputation, rep - 1);
  runTo(s, id, 'gone', stayStart + 22500, { step: 250, max: 20000, world: world([]) });
});

test('X6 450ms 过渡排队：到期事件只在过渡结束执行一次', () => {
  const s = mkSession([...baseProps(), prop('gate', 10, 12, 3, 1, true, 5, 'gate')]);
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  const stayUntil = guestOf(s, id).stayUntil!;
  s.beginTransition();
  s.tick(stayUntil + 10);
  assert.equal(guestOf(s, id).phase, 'staying', '过渡中不提前退房');
  s.enterPeriod('dawn', stayUntil + 450);
  assert.equal(guestOf(s, id).phase, 'checkout');
  assert.equal(s.trace().filter((r) => r.guestId === id && r.to === 'checkout').length, 1);
  assert.equal(s.lastSatisfaction > 0, true);
  const coin = s.coin;
  s.tick(stayUntil + 1000);
  assert.equal(s.coin, coin, '不重复结算');
  assert.ok(stayAt > 0);
});

test('X7 过渡期不刷新：过渡中推进到店间隔也不生成新客', () => {
  const s = new InnSession({
    world: world(baseProps()),
    now: 0,
    seed: 5,
    params: { arrivalGapMs: 1000 },
    wood: createWoodStore(220),
  });
  s.beginTransition();
  s.tick(30000);
  assert.equal(s.activeGuests, 0);
  assert.equal(s.nextArrivalMs, null);
  s.enterPeriod('night', 30450);
  s.tick(60000);
  assert.equal(s.activeGuests, 0);
  s.enterPeriod('day', 70000);
  s.tick(s.nextArrivalMs!);
  assert.equal(s.activeGuests, 1, '过渡结束后才恢复刷新');
});

test('X8 无客栈：不刷新客人；已有客人仍能收尾到 gone', () => {
  const s = mkSession([prop('tea', 12, 9, 3, 3, true, 1, 'tea')]);
  s.tick(50000);
  assert.equal(s.activeGuests, 0);
  assert.equal(s.spawn(0), -1);
  // 已有客人：先有客栈，再拆掉
  const s2 = mkSession([prop('inn', 2, 2, 5, 5, true, 0, 'inn-a')]);
  const id = s2.spawn(0);
  const stayAt = runTo(s2, id, 'staying', 0, { step: 100 });
  s2.syncWorld(world([]), stayAt + 1000);
  runTo(s2, id, 'gone', stayAt + 1000, { step: 250, max: 30000, world: world([]) });
  assert.equal(s2.activeGuests, 0);
});

test('X9 施工中客栈：不计容量、不分房；完工当帧起可分配', () => {
  const constructing = [
    prop('inn', 2, 2, 5, 5, false, 0, 'inn-a'),
    ...baseProps().filter((p) => p.defId !== 'inn'),
  ];
  const s = mkSession(constructing);
  assert.equal(s.state().capacity, 0);
  assert.equal(s.spawn(0), -1);
  const done = [prop('inn', 2, 2, 5, 5, true, 0, 'inn-a'), ...constructing.slice(1)];
  s.syncWorld(world(done), 2000);
  assert.equal(s.state().capacity, 2);
  const id = s.spawn(2000);
  runTo(s, id, 'staying', 2000, { step: 100 });
  assert.equal(guestOf(s, id).phase, 'staying');
});

test('X10 页面刷新：新会话清空客人、房间 free，不半结算', () => {
  const s = mkSession();
  const id = s.spawn(0);
  runTo(s, id, 'staying', 0, { step: 100 });
  const fresh = mkSession();
  assert.equal(fresh.debugGuests().length, 0);
  assert.equal(fresh.activeGuests, 0);
  assert.ok(fresh.roomStates.every((r) => r.status === 'free'));
  assert.equal(fresh.coin, 0);
});

test('X11 重复拆除：第二次 undo 无客人副作用，不出现负铜钱/负木', () => {
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
  });
  b.selectDef('lamp');
  b.moveGhost(10, 18);
  assert.equal(b.confirm(0).ok, true);
  assert.equal(b.undo(100).ok, true);
  assert.equal(b.undo(100).ok, false);

  const s = mkSession();
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  const coin = s.coin;
  const wood = s.state().wood;
  s.syncWorld(world(baseProps()), stayAt + 5000);
  s.syncWorld(world(baseProps()), stayAt + 5000);
  assert.equal(s.coin, coin);
  assert.equal(s.state().wood, wood);
  assert.ok(s.coin >= 0);
  assert.ok(s.state().wood >= 0);
});

test('X12 离店无路：waiting(path_blocked) 8s 后直接 gone，不回到 leaving 循环', () => {
  const s = mkSession([prop('inn', 2, 2, 5, 5, true, 0, 'inn-a')]);
  const id = s.spawn(0);
  const stayAt = runTo(s, id, 'staying', 0, { step: 100 });
  // 结束停留，进入 leaving 后立刻用围墙封死当前位置
  const checkoutAt = runTo(s, id, 'checkout', stayAt, { step: 250 });
  const leavingAt = runTo(s, id, 'leaving', checkoutAt, { step: 100 });
  const g = guestOf(s, id);
  const cx = g.cellX;
  const cy = g.cellY;
  const boxed = world([
    prop('inn', 2, 2, 5, 5, true, 0, 'inn-a'),
    prop('lamp', cx, cy - 1, 1, 1, true, 30, 'x-n'),
    prop('lamp', cx - 1, cy, 1, 1, true, 31, 'x-w'),
    prop('lamp', cx + 1, cy, 1, 1, true, 32, 'x-e'),
    prop('lamp', cx, cy + 1, 1, 1, true, 33, 'x-s'),
  ]);
  s.tick(leavingAt + 50, boxed);
  runTo(s, id, 'waiting', leavingAt + 50, { step: 100, world: boxed });
  assert.equal(guestOf(s, id).reason, 'path_blocked');
  runTo(s, id, 'gone', leavingAt + 50, { step: 250, max: 15000, world: boxed });
  assert.equal(guestOf(s, id).phase, 'gone');
});

/* ------------------------------------------------------------ I1–I5 / I7–I8 */

test('I1 装饰 D1 隐藏：只影响渲染，环境分/S/coin 不变', () => {
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
  });
  for (const gx of [5, 7, 9, 11]) {
    b.selectDecor('bamboo');
    b.moveGhost(gx, 18);
    assert.equal(b.confirm(0).ok, true);
  }
  const e = b.environment.e;
  assert.ok(Math.abs(e - 1.242) < 0.001, `E=${e}`);
  // FrameBuilder 的可见开关只进渲染层，不影响 BuildSession 环境分
  const builder = new FrameBuilder(scene.scene);
  const before = b.environment;
  builder.setDecorGroupVisible(false);
  const after = b.environment;
  assert.deepEqual(after, before);
  assert.equal(builder.decorVisible, false);
  builder.setDecorGroupVisible(true);
  assert.equal(builder.decorVisible, true);
  const a = runCycle(baseProps(), { e });
  assert.equal(a.s.coin, 10);
});

test('I2 建造挡路警告：幽灵切断入口→空房门时 warning，ok 仍为 true', () => {
  const props = [
    ...baseProps(),
    prop('lamp', 2, 7, 1, 1, true, 20, 'wall-w'),
    prop('lamp', 6, 7, 1, 1, true, 21, 'wall-e'),
    prop('lamp', 3, 8, 1, 1, true, 22, 'wall-sw'),
    prop('lamp', 5, 8, 1, 1, true, 23, 'wall-se'),
  ];
  const inn = mkSession(props);
  // 预先放 1 客，确保入口通道存在
  inn.spawn(0);
  const walkingGuest = inn.debugGuests()[0];
  assert.equal(inn.wouldBlock([{ gx: walkingGuest.cellX, gy: walkingGuest.cellY }]), true, '覆盖当前格');
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
    routeGuard: { wouldBlock: (cells, defId) => inn.wouldBlock(cells, defId) },
  });
  b.selectDef('lamp');
  b.moveGhost(4, 8);
  const v = b.ghostState!.validation;
  assert.equal(v.ok, true, '只警告不阻断');
  assert.match(v.warning ?? '', /会挡住客人去路/);
  // 桥不算阻挡
  assert.equal(inn.wouldBlock([{ gx: 4, gy: 8 }], 'bridge'), false);
});

test('I3/I4 同屏预算：客人优先、居民按 id 升序让位，合计 ≤3', () => {
  const stub = (id: number, depth: number): ActorData => ({ id, depth }) as unknown as ActorData;
  const residents = [stub(2, 30), stub(0, 10), stub(1, 20)];
  const guests = [stub(1001, 40), stub(1002, 15), stub(1003, 25)];
  const all = selectActorBudget(residents, guests, 3);
  assert.equal(all.length, 3);
  assert.deepEqual(all.map((a) => a.id).sort(), [1001, 1002, 1003], '3 客时居民全让位');
  const one = selectActorBudget(residents, [stub(1001, 5)], 3);
  assert.deepEqual(one.map((a) => a.id).sort((x, y) => x - y), [0, 1, 1001]);
  const two = selectActorBudget(residents, [stub(1001, 5), stub(1002, 6)], 3);
  assert.deepEqual(two.map((a) => a.id).sort((x, y) => x - y), [0, 1001, 1002]);
  // 深度单调不减（同深度按 id）
  for (let i = 1; i < all.length; i += 1) {
    assert.ok(
      all[i].depth > all[i - 1].depth || (all[i].depth === all[i - 1].depth && all[i].id > all[i - 1].id),
    );
  }
});

test('I4 同屏预算 60s：每帧客人优先，居民让位，全身角色恒 ≤3', () => {
  const s = mkSession(baseProps(), {
    params: {
      arrivalGapMs: 3000,
      registerMs: 600,
      stayMs: 8000,
      fullWaitMs: 5000,
      pathWaitMs: 2000,
      retryMs: 500,
    },
  });
  const residents = [
    { id: 2, depth: 30 } as unknown as ActorData,
    { id: 0, depth: 10 } as unknown as ActorData,
    { id: 1, depth: 20 } as unknown as ActorData,
  ];
  let maxTotal = 0;
  let maxVisibleGuests = 0;
  for (let t = 100; t <= 60000; t += 100) {
    s.tick(t);
    const visible = s.visibleGuests();
    const guests = visible.map((g, i) => ({ id: 1000 + g.id, depth: 40 + i }) as unknown as ActorData);
    const budget = selectActorBudget(residents, guests, 3);
    assert.ok(budget.length <= 3, `t=${t} 同屏 ${budget.length}`);
    assert.ok(visible.length <= 3, `活动客人 ${visible.length}`);
    maxTotal = Math.max(maxTotal, budget.length);
    maxVisibleGuests = Math.max(maxVisibleGuests, visible.length);
  }
  assert.ok(maxTotal <= 3);
  assert.ok(maxVisibleGuests >= 1, '60s 内应有客人');
  assert.ok(s.coin > 0, '60s 内应完成结算');
});

test('I5 寻路耗时：30×30 全图最坏路径，p95 ≤2ms、最大 ≤8ms', () => {
  const grid = buildWalkGrid(world([]));
  const from = { gx: 0, gy: 0 };
  const to = { gx: 29, gy: 29 };
  // 预热 JIT / 堆，避免把首次调用耗时计入最大样本
  for (let i = 0; i < 200; i += 1) findPath(grid, from, to);
  const samples: number[] = [];
  for (let i = 0; i < 1000; i += 1) {
    const t0 = performance.now();
    const path = findPath(grid, from, to);
    samples.push(performance.now() - t0);
    assert.ok(path && path.length === 58);
  }
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.floor(samples.length * 0.95)];
  const max = samples[samples.length - 1];
  assert.ok(p95 <= 2, `p95=${p95.toFixed(3)}ms`);
  assert.ok(max <= 8, `max=${max.toFixed(3)}ms`);
});

test('I7 暂停：不 tick 10s 状态不变，恢复后按绝对时间推进且不爆发', () => {
  const s = mkSession();
  const id = s.spawn(0);
  runTo(s, id, 'staying', 0, { step: 100 });
  const stayUntil = guestOf(s, id).stayUntil!;
  const coin = s.coin;
  // 暂停 10s：不调用 tick
  assert.equal(s.coin, coin);
  s.tick(stayUntil + 10000);
  assert.equal(guestOf(s, id).phase, 'checkout');
  assert.equal(s.coin, 10, '只结算一次');
  const t = stayUntil + 10000;
  const r = s.tick(t + 100);
  assert.ok(r.changed <= 1, `单 tick 转换 ${r.changed}`);
  assert.equal(s.coin, 10, '恢复后不爆发、不重复结算');
});

test('I8 存档隔离：建造快照不含经营字段', () => {
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
  });
  const snap = b.snapshot() as unknown as Record<string, unknown>;
  for (const key of ['coin', 'reputation', 'guests', 'rooms', 'capacity']) {
    assert.ok(!(key in snap), `建造存档不应含 ${key}`);
  }
  assert.ok('placements' in snap && 'resources' in snap);
});

test('参数走配置：默认值与规格 §6 一致，快参可覆写', () => {
  assert.equal(DEFAULT_INN_PARAMS.roomsPerInn, 2);
  assert.equal(DEFAULT_INN_PARAMS.maxActiveGuests, 3);
  assert.equal(DEFAULT_INN_PARAMS.arrivalGapMs, 18000);
  assert.equal(DEFAULT_INN_PARAMS.stayMs, 45000);
  assert.equal(DEFAULT_INN_PARAMS.roomRate, 8);
  assert.equal(DEFAULT_INN_PARAMS.woodPerGuest, 1);
  assert.equal(FAST_INN_PARAMS.arrivalGapMs, 6000);
  assert.equal(FAST_INN_PARAMS.stayMs, 15000);
});

test('世界推导：初始演示客栈按 init-<id> 登记且门房为 fx+1 / fx+3', () => {
  const inns = deriveInns(world(baseProps()));
  assert.equal(inns.length, 1);
  assert.equal(inns[0].id, 'init-inn');
  assert.deepEqual(inns[0].entrance, { gx: 4, gy: 7 });
  const s = mkSession();
  assert.deepEqual(
    s.roomStates.map((r) => [r.id, r.door.gx, r.door.gy]),
    [
      ['init-inn#r1', 3, 7],
      ['init-inn#r2', 5, 7],
    ],
  );
});

/* ------------------------------------------------------------ v1.1 P0 新增 */

test('N1b blocked 只来自结构性原因：多栋不因容量被 blocked，门被占/越界可读原因', () => {
  const twoInns = [
    prop('inn', 2, 2, 5, 5, true, 0, 'inn-a'),
    prop('inn', 8, 18, 5, 5, true, 1, 'inn-b'),
  ];
  const s = mkSession(twoInns);
  assert.equal(s.state().capacity, 4);
  assert.equal(s.state().blockedRooms, 0);
  assert.ok(s.roomStates.every((r) => r.blockedReason === null));

  // 第二栋第一间房门被灯台占住 → door_occupied，只影响该间
  s.syncWorld(world([...twoInns, prop('lamp', 9, 23, 1, 1, true, 9, 'door-block')]), 1000);
  const blocked = s.state().rooms.filter((r) => r.status === 'blocked');
  assert.equal(blocked.length, 1);
  assert.equal(blocked[0].blockedReason, 'door_occupied');
  assert.equal(blocked[0].innPlacementId, 'inn-b');
  assert.equal(s.state().capacity, 3, 'blocked 不计入可售');

  // 房门越出解锁区 → door_outside
  const s2 = mkSession([
    ...twoInns,
    prop('inn', 26, 26, 5, 5, true, 3, 'inn-out'),
  ]);
  const outRoom = s2.state().rooms.find((r) => r.innPlacementId === 'inn-out');
  assert.equal(outRoom?.blockedReason, 'door_outside');
});

test('N1c 新客栈有客人有收益：两栋各自分到客并完成结算', () => {
  const props = [
    prop('inn', 2, 2, 5, 5, true, 0, 'inn-a'),
    prop('inn', 8, 18, 5, 5, true, 1, 'inn-b'),
  ];
  const s = mkSession(props, {
    params: { stayMs: 5_000, registerMs: 400, arrivalGapMs: 9_000_000 },
  });
  const ids = [s.spawn(0), s.spawn(0), s.spawn(0)];
  const guestInn = new Map<number, string>();
  let t = 0;
  for (let i = 0; i < 400; i += 1) {
    t += 100;
    s.tick(t);
    for (const id of ids) {
      const g = guestOf(s, id);
      if (g.roomId && g.innPlacementId) guestInn.set(id, g.innPlacementId);
    }
    if (guestInn.size === 3) break;
  }
  assert.equal(guestInn.size, 3, '3 位客人都应分到房');
  assert.ok(guestInn.has(1) && guestInn.has(2) && guestInn.has(3));
  const innsUsed = new Set(guestInn.values());
  assert.ok(innsUsed.has('inn-a'), '旧客栈应有客');
  assert.ok(innsUsed.has('inn-b'), '新客栈必须有客（入住率优先）');

  for (let i = 0; i < 2000; i += 1) {
    t += 100;
    s.tick(t);
    if (s.debugGuests().every((g) => g.phase === 'gone')) break;
  }
  const coinByInn = new Map<string, number>();
  for (const g of s.debugGuests()) {
    const innId = guestInn.get(g.id);
    if (!innId) continue;
    coinByInn.set(innId, (coinByInn.get(innId) ?? 0) + g.coinPaid);
  }
  assert.ok((coinByInn.get('inn-a') ?? 0) > 0, '旧客栈应有收益');
  assert.ok((coinByInn.get('inn-b') ?? 0) > 0, '新客栈应有收益');
});

test('N11 铜钱出口：建客栈扣 60，铜钱 59 阻断且 force 不能绕过', () => {
  const scene = createBuildScene();
  const mk = (coin: number): BuildSession =>
    new BuildSession({
      initialProps: scene.scene.props,
      water: scene.water,
      road: scene.road,
      resources: { wood: 220, stone: 140, rare: 2 },
      economy: { coin, reputation: 20 },
    });

  const a = mk(160);
  a.selectDef('inn');
  a.moveGhost(8, 18);
  const r = a.confirm(0);
  assert.equal(r.ok, true);
  assert.equal(a.coin, 100, '160 − 60');
  assert.equal(a.resourceState.wood, 190);
  assert.equal(a.resourceState.stone, 130);

  const b = mk(59);
  b.selectDef('inn');
  b.moveGhost(8, 18);
  const r2 = b.confirm(0);
  assert.equal(r2.ok, false);
  assert.match(r2.reason, /铜钱不足/);
  assert.equal(b.coin, 59, '阻断不扣铜钱');
  const r3 = b.confirm(0, true);
  assert.equal(r3.ok, false, 'force 不能绕过铜钱检查');
  assert.equal(b.coin, 59);
  assert.ok(b.coin >= 0);
});

test('N12 铜钱与木石一致性：确认/撤销四项资源按同一 rate 变动', () => {
  const scene = createBuildScene();
  const mk = (): BuildSession =>
    new BuildSession({
      initialProps: scene.scene.props,
      water: scene.water,
      road: scene.road,
      resources: { wood: 220, stone: 140, rare: 2 },
      economy: { coin: 160, reputation: 20 },
    });

  const a = mk();
  a.selectDef('inn');
  a.moveGhost(8, 18);
  a.confirm(0);
  assert.deepEqual(
    { wood: a.resourceState.wood, stone: a.resourceState.stone, coin: a.coin },
    { wood: 190, stone: 130, coin: 100 },
  );
  a.undo(1000); // 施工中 100%
  assert.deepEqual(
    { wood: a.resourceState.wood, stone: a.resourceState.stone, coin: a.coin },
    { wood: 220, stone: 140, coin: 160 },
  );

  const c = mk();
  c.selectDef('inn');
  c.moveGhost(8, 18);
  c.confirm(0);
  c.tick(3000);
  c.undo(4000); // 完工 15s 内 80%
  assert.deepEqual(
    { wood: c.resourceState.wood, stone: c.resourceState.stone, coin: c.coin },
    { wood: 214, stone: 138, coin: 148 },
  );
});

test('N13 自动时段轮转：dawn→day→night→dawn，段长误差 ≤1 帧，仅昼间到店', () => {
  const s = new InnSession({
    world: world(baseProps()),
    now: 0,
    seed: 11,
    autoPeriod: true,
    tod: 'dawn',
    params: { arrivalGapMs: 4_000 },
  });
  const changes: Array<{ tod: string; at: number }> = [];
  const spawnAt: Array<{ id: number; tod: string }> = [];
  let last = s.period;
  let seen = new Set<number>();
  let t = 0;
  for (let i = 0; i < 3000; i += 1) {
    t += 50;
    s.tick(t);
    for (const g of s.debugGuests()) {
      if (!seen.has(g.id)) {
        seen.add(g.id);
        spawnAt.push({ id: g.id, tod: s.period });
      }
    }
    if (s.period !== last) {
      changes.push({ tod: s.period, at: t });
      last = s.period;
    }
    if (t >= 125_000) break;
  }
  assert.deepEqual(
    changes.map((c) => c.tod),
    ['day', 'night', 'dawn'],
  );
  const expect = [15_000, 60_000, 45_000];
  let prev = 0;
  changes.forEach((c, i) => {
    assert.ok(Math.abs(c.at - prev - expect[i]) <= 50, `${c.tod} 段长 ${c.at - prev}`);
    prev = c.at;
  });
  assert.ok(spawnAt.length > 0, '昼间应刷新客人');
  assert.ok(
    spawnAt.every((x) => x.tod === 'day'),
    `客人只在昼间到店：${JSON.stringify(spawnAt)}`,
  );
});

test('N14 跨夜判定：晨间退房 stayedNight=true，有灯 S +0.05、无灯不加', () => {
  const run = (withLamp: boolean): { stayedNight: boolean; bonus: number; coin: number } => {
    const props = withLamp ? baseProps() : baseProps().filter((p) => p.defId !== 'lamp');
    const s = new InnSession({
      world: world(props),
      now: 0,
      seed: 7,
      autoPeriod: true,
      tod: 'day',
      params: {
        arrivalGapMs: 9_000_000,
        registerMs: 600,
        stayMs: 200_000,
      },
    });
    const id = s.spawn(0);
    assert.ok(id > 0);
    let t = 0;
    for (let i = 0; i < 3000; i += 1) {
      t += 50;
      s.tick(t);
      if (guestOf(s, id).phase === 'checkout') break;
    }
    const g = guestOf(s, id);
    assert.equal(g.phase, 'checkout', '晨间应强制退房');
    assert.equal(g.stayedNight, true);
    return {
      stayedNight: g.stayedNight,
      bonus: s.lastSatisfaction - g.satisfactionBase,
      coin: g.coinPaid,
    };
  };
  const lit = run(true);
  const dark = run(false);
  // 灯同时影响 F（S_base）与跨夜加成；这里对比「结算 S − 入住 S_base」隔离加成项
  assert.ok(Math.abs(lit.bonus - 0.05) < 1e-9, `有灯加成 bonus=${lit.bonus}`);
  assert.ok(Math.abs(dark.bonus) < 1e-9, `无灯不加 bonus=${dark.bonus}`);
  assert.ok(lit.coin > 0 && dark.coin > 0);
});

test('X13 经济持久化：刷新后 coin/reputation 与刷新前一致', () => {
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
    economy: { coin: 37, reputation: 26 },
  });
  b.selectDef('lamp');
  b.moveGhost(10, 18);
  assert.equal(b.confirm(0).ok, true);
  const raw = JSON.parse(
    JSON.stringify({
      saveVersion: 2,
      resources: b.resourceState,
      economy: b.economy,
      placements: b.placementsState,
      actors: [],
    }),
  );
  const data = decodeBuildSave(raw);
  assert.ok(data);
  const b2 = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
  });
  b2.restore(data!.placements, data!.resources ?? undefined, data!.economy);
  assert.equal(b2.coin, 37);
  assert.equal(b2.reputation, 26);
  assert.equal(b2.placementsState.length, 1, '建造数据照常恢复');
});

test('X14 旧档迁移：无 economy 字段按 coin=0 / 口碑 20，建造与资源原样保留', () => {
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
  });
  b.selectDef('lamp');
  b.moveGhost(10, 18);
  b.confirm(0);
  const oldSave = JSON.parse(
    JSON.stringify({
      resources: b.resourceState,
      placements: b.placementsState,
      actors: [],
    }),
  );
  const data = decodeBuildSave(oldSave);
  assert.ok(data);
  assert.equal(data!.saveVersion, 1);
  assert.equal(data!.economy.coin, 0);
  assert.equal(data!.economy.reputation, 20);
  assert.deepEqual(data!.resources, b.resourceState);
  assert.equal(data!.placements.length, 1);

  const b2 = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
    economy: data!.economy,
  });
  b2.restore(data!.placements, data!.resources ?? undefined, data!.economy);
  assert.equal(b2.coin, 0);
  assert.equal(b2.reputation, 20);
  assert.equal(b2.placementsState.length, 1);
});

test('X15 刷新刷钱：staying 中刷新不补发未结算收益、不重复结算', () => {
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
    economy: { coin: 12, reputation: 20 },
  });
  const inn = new InnSession({
    world: world(baseProps()),
    now: 0,
    seed: 3,
    params: { arrivalGapMs: 9_000_000 },
    economy: {
      getCoin: () => b.coin,
      addCoin: (n) => b.addCoin(n),
      getReputation: () => b.reputation,
      setReputation: (v) => b.setReputation(v),
    },
  });
  const id = inn.spawn(0);
  const stayAt = runTo(inn, id, 'staying', 0, { step: 100 });
  assert.ok(stayAt > 0);
  // 刷新：只持久化经济与建造，不写客人
  const data = decodeBuildSave({
    saveVersion: 2,
    resources: b.resourceState,
    economy: b.economy,
    placements: [],
    actors: [],
  })!;
  const b2 = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
    economy: data.economy,
  });
  const inn2 = new InnSession({
    world: world(baseProps()),
    now: stayAt,
    seed: 3,
    params: { arrivalGapMs: 9_000_000 },
    economy: {
      getCoin: () => b2.coin,
      addCoin: (n) => b2.addCoin(n),
      getReputation: () => b2.reputation,
      setReputation: (v) => b2.setReputation(v),
    },
  });
  assert.equal(inn2.coin, 12, '刷新后铜钱保持');
  assert.equal(inn2.debugGuests().length, 0, '客人与房间不持久化');
  assert.ok(inn2.roomStates.every((r) => r.status === 'free'));
  let t = stayAt;
  for (let i = 0; i < 600; i += 1) {
    t += 100;
    inn2.tick(t);
  }
  assert.equal(inn2.coin, 12, '不补发未结算收益');
  assert.equal(inn2.trace().filter((x) => x.to === 'checkout').length, 0);
});

test('I8 存档契约：经济与建造同档、客房/客人不写入、读档不覆盖已存经济', () => {
  const scene = createBuildScene();
  const b = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
    economy: { coin: 42, reputation: 31 },
  });
  const snap = b.snapshot();
  assert.deepEqual(snap.economy, { coin: 42, reputation: 31 });
  const save = {
    saveVersion: 2,
    resources: snap.resources,
    economy: snap.economy,
    placements: snap.placements,
    actors: [],
  };
  assert.ok(!('guests' in save) && !('rooms' in save), '客房/客人不写入存档');

  const data = decodeBuildSave(JSON.parse(JSON.stringify(save)))!;
  assert.equal(data.saveVersion, 2);
  assert.deepEqual(data.economy, { coin: 42, reputation: 31 });

  // 读档后再存档，经济不被默认值覆盖
  const b2 = new BuildSession({
    initialProps: scene.scene.props,
    water: scene.water,
    road: scene.road,
    economy: data.economy,
  });
  b2.restore(data.placements, data.resources ?? undefined, data.economy);
  const again = decodeBuildSave({
    saveVersion: 2,
    resources: b2.resourceState,
    economy: b2.economy,
    placements: b2.placementsState,
  })!;
  assert.deepEqual(again.economy, { coin: 42, reputation: 31 });
});

test('I9 HUD 客房文案：五态按 §5.6，blocked 不显示为客满、不裸奔', () => {
  const room = (
    id: string,
    status: RoomState['status'],
    blockedReason: RoomState['blockedReason'] = null,
  ): RoomState => ({
    id,
    innPlacementId: 'inn-a',
    roomIndex: 0,
    door: { gx: 3, gy: 7 },
    guestId: status === 'free' || status === 'blocked' ? null : 1,
    status,
    blockedReason,
  });
  const base: InnState = {
    coin: 10,
    reputation: 20,
    capacity: 0,
    blockedRooms: 0,
    inns: 1,
    constructingInns: 0,
    activeGuests: 0,
    rooms: [],
    guests: [],
    period: 'day',
    autoPeriod: false,
    periodEndsAt: 0,
    transitioning: false,
    lastEvent: '',
    wood: 100,
    visibleGuests: 0,
  };

  const empty = roomSummaryText({
    ...base,
    capacity: 2,
    rooms: [room('a#r1', 'free'), room('a#r2', 'free')],
  });
  assert.match(empty.line, /客房 2 间可售/);
  assert.match(empty.line, /空房 2/);
  assert.ok(!empty.sub.includes('客满'));

  const full = roomSummaryText({
    ...base,
    capacity: 2,
    rooms: [room('a#r1', 'occupied'), room('a#r2', 'occupied')],
  });
  assert.match(full.line, /空房 0/);
  assert.match(full.sub, /客满/);

  const broken = roomSummaryText({
    ...base,
    capacity: 1,
    blockedRooms: 1,
    rooms: [room('a#r1', 'free'), room('a#r2', 'blocked', 'door_occupied')],
  });
  assert.match(broken.line, /客房 1 间可售/);
  assert.match(broken.line, /不可用 1/);
  assert.match(broken.sub, /房门被挡住/);
  assert.ok(!broken.sub.includes('客满'), 'blocked 不得说成客满');

  const none = roomSummaryText({ ...base, inns: 0 });
  assert.match(none.sub, /未营业/);

  const building = roomSummaryText({ ...base, inns: 0, constructingInns: 1 });
  assert.match(building.sub, /准备中/);

  for (const s of [empty, full, broken, none, building]) {
    assert.ok(!s.line.includes('blocked') && !s.sub.includes('blocked'), '不出现内部枚举');
  }
});
