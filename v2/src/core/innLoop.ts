// G-01 客栈经营核心循环：9 状态 / 14 条合法转换、房间登记、到店节奏、结算与异常收敛。
// 纯逻辑：所有入口只接受 nowMs，内部绝不读 Date.now() / setTimeout。
//
// 单 tick 顺序（§9.2.7）：同步世界/房间 → 推进现有客人 → 到店刷新；
// 每客每 tick 最多 1 次状态转换，同帧最多 1 次结算，避免长暂停后爆发。

import type { TimeOfDay } from './types.ts';
import { mulberry32 } from './rng.ts';
import {
  cellKey,
  findPath,
  isWalkable,
  nearestWalkable,
  type Cell,
  type WalkGrid,
} from './innPath.ts';
import {
  DEFAULT_INN_PARAMS,
  INN_LOCKED_PARAMS,
  type GuestPhase,
  type GuestReason,
  type GuestSnapshot,
  type GuestState,
  type InnEconomy,
  type InnOptions,
  type InnParams,
  type InnRoomDebug,
  type InnState,
  type InnTransitionRecord,
  type InnWorldView,
  type RoomBlockedReason,
  type RoomState,
  type WoodStore,
} from './innTypes.ts';

export type { Cell, WalkGrid } from './innPath.ts';
export {
  DEFAULT_INN_PARAMS,
  FAST_INN_PARAMS,
  INN_LOCKED_PARAMS,
  type GuestPhase,
  type GuestReason,
  type GuestSnapshot,
  type GuestState,
  type InnEconomy,
  type InnEventId,
  type InnParams,
  type InnRoomDebug,
  type InnState,
  type InnTransitionRecord,
  type InnWorldProp,
  type InnWorldView,
  type RoomBlockedReason,
  type RoomState,
  type WoodStore,
} from './innTypes.ts';

export interface InnTickResult {
  changed: number;
  events: string[];
}

export interface InnInfo {
  id: string;
  seq: number;
  fx: number;
  fy: number;
  fw: number;
  fh: number;
  entrance: Cell;
}

/** 默认木料来源：经营侧独立记账，main 可换成 BuildSession 的木料 */
export function createWoodStore(initial = 220): WoodStore {
  let wood = Math.max(0, Math.floor(initial));
  return {
    get: () => wood,
    take: (amount: number): number => {
      const want = Math.max(0, Math.floor(amount));
      const taken = Math.min(wood, want);
      wood -= taken;
      return taken;
    },
  };
}

/** 默认经济来源：经营侧独立记账，main 会换成 BuildSession 的持久化经济 */
export function createEconomyStore(
  coin = 0,
  reputation = DEFAULT_INN_PARAMS.repStart,
): InnEconomy {
  let c = Math.max(0, Math.floor(coin));
  let r = clamp(reputation, DEFAULT_INN_PARAMS.repMin, DEFAULT_INN_PARAMS.repMax);
  return {
    getCoin: () => c,
    addCoin: (delta: number): void => {
      if (!Number.isFinite(delta)) return;
      c = Math.max(0, c + Math.floor(delta));
    },
    getReputation: () => r,
    setReputation: (value: number): void => {
      if (!Number.isFinite(value)) return;
      r = clamp(value, DEFAULT_INN_PARAMS.repMin, DEFAULT_INN_PARAMS.repMax);
    },
  };
}

/**
 * 到店间隔：基础 = ARRIVAL_GAP_MS × 种子抖动（±25%），
 * 实际 = 基础 × clamp(1.20 − 0.004×R, 0.80, 1.20)。
 */
export function rollArrivalGap(
  params: InnParams,
  reputation: number,
  seed: number,
  index: number,
): { base: number; jitter: number; mult: number; gap: number } {
  const rng = mulberry32((seed ^ (index * 2654435761)) >>> 0);
  const jitter = 1 - params.arrivalJitter + rng() * params.arrivalJitter * 2;
  const base = Math.round(params.arrivalGapMs * jitter);
  const mult = clamp(1.2 - 0.004 * reputation, 0.8, 1.2);
  return { base, jitter, mult, gap: Math.round(base * mult) };
}

/** 从世界视图推导已完工客栈（含初始演示建筑） */
export function deriveInns(world: InnWorldView): InnInfo[] {
  return world.props
    .filter((p) => p.defId === 'inn' && p.done)
    .map((p) => ({
      id: p.id,
      seq: p.seq,
      fx: p.fx,
      fy: p.fy,
      fw: p.fw,
      fh: p.fh,
      entrance: { gx: p.fx + Math.floor(p.fw / 2), gy: p.fy + p.fh },
    }))
    .sort((a, b) => a.seq - b.seq || a.id.localeCompare(b.id));
}

/** 可通行网格：解锁区内、非水、非 prop 占格；桥面可通行 */
export function buildWalkGrid(world: InnWorldView): WalkGrid {
  const blocked = new Set<string>();
  const bridges = new Set<string>();
  for (const p of world.props) {
    for (let dy = 0; dy < p.fh; dy += 1) {
      for (let dx = 0; dx < p.fw; dx += 1) {
        const key = cellKey(p.fx + dx, p.fy + dy);
        if (p.defId === 'bridge') bridges.add(key);
        else blocked.add(key);
      }
    }
  }
  return { grid: world.grid, unlocked: world.unlocked, water: world.water, blocked, bridges };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function cheb(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.gx - b.gx), Math.abs(a.gy - b.gy));
}

/** 9 状态与 14 条合法边（§3.2），用于 S9 断言 */
export const LEGAL_TRANSITIONS: ReadonlyArray<readonly [GuestPhase | '—', GuestPhase]> = [
  ['—', 'arriving'], // T1
  ['arriving', 'registering'], // T2
  ['registering', 'assigning'], // T3
  ['assigning', 'walking'], // T4
  ['assigning', 'waiting'], // T5
  ['walking', 'staying'], // T6
  ['arriving', 'waiting'], // T7
  ['walking', 'waiting'], // T7
  ['checkout', 'waiting'], // T7
  ['leaving', 'waiting'], // T7
  ['staying', 'checkout'], // T8
  ['checkout', 'leaving'], // T9
  ['leaving', 'gone'], // T10
  ['waiting', 'assigning'], // T11
  ['waiting', 'arriving'], // T12
  ['waiting', 'walking'], // T12
  ['waiting', 'checkout'], // T12
  ['waiting', 'leaving'], // T12 / T13
  ['staying', 'assigning'], // §4.3 改派（同客最多 1 次）
  ['staying', 'leaving'], // §4.3 无替代
  ['walking', 'assigning'], // §4.3 改派
  ['walking', 'leaving'], // §4.3 无替代
  ['assigning', 'leaving'], // §4.3 / T14
  ['registering', 'leaving'], // T14 时段关闭
  ['arriving', 'leaving'], // T14 时段关闭
  ['walking', 'leaving'], // T14 时段关闭
  ['waiting', 'gone'], // T13 原目标为 leaving
];

const ARRIVAL_PHASES: ReadonlySet<GuestPhase> = new Set([
  'arriving',
  'registering',
  'assigning',
  'walking',
  'waiting',
]);

export class InnSession {
  params: InnParams;
  /** 最近一次退房结算的满意度（验收 N8 对拍用，不参与存档） */
  lastSatisfaction = 0;
  readonly seed: number;
  period: TimeOfDay;
  /** 自动时段：PM-02 未排期，默认关闭，玩家侧走 §5.3.3 手动兜底 */
  readonly autoPeriod: boolean;
  periodEndsAt = 0;
  transitioning = false;
  lastEvent = '';

  private world: InnWorldView;
  private walk: WalkGrid;
  private inns: InnInfo[] = [];
  private rooms: RoomState[] = [];
  private guests: GuestState[] = [];
  private nextGuestId = 1;
  private arrivalIndex = 0;
  private nextArrivalAt: number | null = null;
  private lastGap = 0;
  private prevInnCount = 0;
  private readonly wood: WoodStore;
  private readonly economy: InnEconomy;
  private changeCount = 0;
  private pending: string[] = [];
  private transitioned = new Set<number>();
  private traceLog: InnTransitionRecord[] = [];
  /** 同 tick 最多 1 次落账（§4.4）；多客到点下一 tick 继续 */
  private settleBudget = 0;
  /** enterPeriod 已落账时锁住紧随其后的 tick，避免同一帧两次结算 */
  private settleLock = false;
  private settleCount = 0;

  constructor(opts: InnOptions) {
    this.params = { ...DEFAULT_INN_PARAMS, ...(opts.params ?? {}) };
    this.seed = opts.seed ?? 20261218;
    this.period = opts.tod ?? 'day';
    this.autoPeriod = opts.autoPeriod ?? false;
    this.wood = opts.wood ?? createWoodStore();
    this.economy =
      opts.economy ?? createEconomyStore(0, clamp(this.params.repStart, this.params.repMin, this.params.repMax));
    this.world = opts.world;
    this.walk = buildWalkGrid(opts.world);
    this.applyWorld(opts.world, opts.now);
    this.periodEndsAt = this.autoPeriod ? opts.now + this.periodDuration(this.period) : 0;
    this.nextArrivalAt = this.period === 'day' ? opts.now + this.arrivalGap() : null;
    // 初始场景不播「客房开放」提示
    this.pending = [];
    this.lastEvent = '';
  }

  /* ------------------------------------------------------------ 对外查询 */

  /** 铜钱/口碑读写走经济适配器：main 接到建造存档后刷新仍保留（§6.5.4） */
  get coin(): number {
    return this.economy.getCoin();
  }

  get reputation(): number {
    return this.economy.getReputation();
  }

  get worldView(): InnWorldView {
    return this.world;
  }

  get roomStates(): readonly RoomState[] {
    return this.rooms;
  }

  get activeGuests(): number {
    return this.guests.reduce((n, g) => (g.phase === 'gone' ? n : n + 1), 0);
  }

  get lastArrivalGapMs(): number {
    return this.lastGap;
  }

  get nextArrivalMs(): number | null {
    return this.nextArrivalAt;
  }

  /** 可见客人：staying 在房内不占同屏预算，gone 已回收 */
  visibleGuests(): GuestState[] {
    return this.guests.filter((g) => g.phase !== 'staying' && g.phase !== 'gone');
  }

  /** 含 gone 的调试视图（S8 需要看到最终 phase） */
  debugGuests(): GuestState[] {
    return this.guests;
  }

  trace(): readonly InnTransitionRecord[] {
    return this.traceLog;
  }

  state(): InnState {
    const blocked = this.rooms.filter((r) => r.status === 'blocked');
    return {
      coin: this.coin,
      reputation: this.reputation,
      capacity: this.rooms.length - blocked.length,
      blockedRooms: blocked.length,
      inns: this.inns.length,
      constructingInns: this.world.props.filter((p) => p.defId === 'inn' && !p.done).length,
      activeGuests: this.activeGuests,
      rooms: this.rooms.map((r) => ({
        ...r,
        door: { ...r.door },
        blockedReason: r.blockedReason,
      })),
      guests: this.guests.filter((g) => g.phase !== 'gone').map(snapshotOf),
      period: this.period,
      autoPeriod: this.autoPeriod,
      periodEndsAt: Math.round(this.periodEndsAt),
      transitioning: this.transitioning,
      lastEvent: this.lastEvent,
      wood: this.wood.get(),
      visibleGuests: this.visibleGuests().length,
    };
  }

  /** §9.1 P0-1 排查入口：逐间输出 blockedReason 与入口→房门可达性/路径长度 */
  debugRooms(): InnRoomDebug[] {
    const from = this.inns[0]?.entrance ?? null;
    return this.rooms.map((r) => {
      const inn = this.inns.find((i) => i.id === r.innPlacementId);
      const start = inn?.entrance ?? from;
      const path = start ? findPath(this.walk, start, r.door) : null;
      return {
        id: r.id,
        innPlacementId: r.innPlacementId,
        status: r.status,
        blockedReason: r.blockedReason,
        door: { ...r.door },
        reachable: path !== null,
        pathLen: path === null ? null : path.length,
      };
    });
  }

  drainEvents(): string[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  /* ------------------------------------------------------------ 参数/重置 */

  setParams(patch: Partial<InnParams>): void {
    for (const key of Object.keys(patch) as Array<keyof InnParams>) {
      if (INN_LOCKED_PARAMS.includes(key)) continue;
      const value = patch[key];
      if (typeof value === 'number' && Number.isFinite(value)) this.params[key] = value;
    }
    this.economy.setReputation(
      clamp(this.economy.getReputation(), this.params.repMin, this.params.repMax),
    );
  }

  /** 刷新页面口径（D-05=A）：清空活动客人，房间恢复 free；经济保持刷新前值 */
  reset(now: number, world?: InnWorldView): void {
    if (world) this.world = world;
    this.walk = buildWalkGrid(this.world);
    this.guests = [];
    this.rooms = [];
    this.nextGuestId = 1;
    this.arrivalIndex = 0;
    this.prevInnCount = 0;
    this.traceLog = [];
    this.lastEvent = '';
    this.pending = [];
    this.settleBudget = 0;
    this.settleLock = false;
    this.settleCount = 0;
    this.transitioning = false;
    this.applyWorld(this.world, now);
    this.periodEndsAt = this.autoPeriod ? now + this.periodDuration(this.period) : 0;
    this.nextArrivalAt = this.period === 'day' ? now + this.arrivalGap() : null;
  }

  /* ------------------------------------------------------------ 世界同步 */

  /**
   * 建造/撤销后同一帧调用：重算房间并立即处理「房间被拆」。
   * @returns 本次同步造成的状态变化数
   */
  syncWorld(world: InnWorldView, now: number): number {
    const before = this.changeCount;
    this.applyWorld(world, now);
    return this.changeCount - before;
  }

  private applyWorld(world: InnWorldView, now: number): void {
    this.world = world;
    this.walk = buildWalkGrid(world);
    const inns = deriveInns(world);
    this.inns = inns;

    // 占格表：房门格是否被其它 prop（含初始演示建筑/装饰）占用
    const occupied = new Set<string>();
    for (const p of world.props) {
      for (let dy = 0; dy < p.fh; dy += 1) {
        for (let dx = 0; dx < p.fw; dx += 1) {
          occupied.add(cellKey(p.fx + dx, p.fy + dy));
        }
      }
    }

    const prevRooms = this.rooms;
    const rooms: RoomState[] = [];
    // §6.1 / §9.2：每栋完工客栈登记 roomsPerInn 间房；不再按全局 CAPACITY 切片
    for (const inn of inns) {
      for (let i = 0; i < this.params.roomsPerInn; i += 1) {
        const id = `${inn.id}#r${i + 1}`;
        const door = { gx: inn.fx + 1 + 2 * i, gy: inn.fy + inn.fh };
        const blockedReason = this.roomBlockedReason(inn, door, occupied);
        rooms.push({
          id,
          innPlacementId: inn.id,
          roomIndex: i,
          door,
          guestId: null,
          status: blockedReason ? 'blocked' : 'free',
          blockedReason,
        });
      }
    }
    this.rooms = rooms;

    // 绑定仍在房内/在途的客人（同 id 且未被结构性 blocked）
    for (const r of rooms) {
      if (r.status === 'blocked') continue;
      const g = this.guests.find((x) => x.roomId === r.id && x.phase !== 'gone');
      if (!g) continue;
      r.guestId = g.id;
      r.status = g.phase === 'staying' ? 'occupied' : 'reserved';
    }

    // 房间消失或变为 blocked：立刻改派 / 折半离店（§4.3）
    const liveIds = new Set(rooms.filter((r) => r.status !== 'blocked').map((r) => r.id));
    for (const old of prevRooms) {
      if (liveIds.has(old.id)) continue;
      const g = this.guests.find((x) => x.roomId === old.id && x.phase !== 'gone');
      if (g) this.handleRoomRemoved(g, old, now);
    }

    if (inns.length > this.prevInnCount) this.emit('inn_room_open');
    this.prevInnCount = inns.length;
  }

  /**
   * 单间房结构性不可用判定（§2.3）：越界 → 水 → 被占 → 入口不可达。
   * 「超出全局 CAPACITY」不再是 blocked 理由。
   */
  private roomBlockedReason(
    inn: InnInfo,
    door: { gx: number; gy: number },
    occupied: ReadonlySet<string>,
  ): RoomBlockedReason | null {
    const u = this.walk.unlocked;
    if (door.gx < 0 || door.gy < 0 || door.gx >= u || door.gy >= u) return 'door_outside';
    const key = cellKey(door.gx, door.gy);
    if (this.walk.water.has(key)) return 'door_water';
    if (occupied.has(key)) return 'door_occupied';
    if (findPath(this.walk, inn.entrance, door) === null) return 'door_unreachable';
    return null;
  }

  /* ------------------------------------------------------------ 时段事件 */

  /** 各段总时长（含 450ms 过渡，§5.3.1） */
  private periodDuration(tod: TimeOfDay): number {
    if (tod === 'dawn') return this.params.dawnMs;
    if (tod === 'night') return this.params.nightMs;
    return this.params.dayMs;
  }

  private nextPeriod(tod: TimeOfDay): TimeOfDay {
    return tod === 'dawn' ? 'day' : tod === 'day' ? 'night' : 'dawn';
  }

  /** 450ms 过渡开始：关闭到店；到点事件由 tick/enterPeriod 延后处理 */
  beginTransition(): void {
    this.transitioning = true;
    this.nextArrivalAt = null;
  }

  /**
   * 过渡结束：先应用排队事件，再按新时段规则放行。
   * dawn 强制退房（正常结算）；未入住者转 leaving(period_closed)；
   * night 标记 stayedNight；day 恢复刷新。
   */
  enterPeriod(tod: TimeOfDay, now: number): void {
    this.transitioning = false;
    this.period = tod;
    this.transitioned.clear();
    const settledBefore = this.settleCount;

    // 1) 应用过渡期间到点的排队事件（同一 tick 已转换过的客人不再重复处理）
    for (const g of [...this.guests]) {
      if (this.transitioned.has(g.id)) continue;
      if (g.phase === 'staying' && g.stayUntil !== null && now >= g.stayUntil) {
        this.beginCheckout(g, now);
      } else if (g.phase === 'waiting' && g.waitUntil !== null && now >= g.waitUntil) {
        this.timeoutWaiting(g, now);
      }
    }

    // 2) 新时段规则
    if (tod === 'dawn') {
      for (const g of [...this.guests]) {
        if (this.transitioned.has(g.id)) continue;
        if (g.phase === 'staying') {
          this.beginCheckout(g, now);
        } else if (ARRIVAL_PHASES.has(g.phase)) {
          this.emit('period_closed');
          this.sendLeaving(g, now, 'period_closed');
        }
      }
      this.nextArrivalAt = null;
    } else if (tod === 'night') {
      for (const g of this.guests) {
        if (g.phase === 'staying') g.stayedNight = true;
      }
      this.nextArrivalAt = null;
    } else {
      this.nextArrivalAt = now + this.arrivalGap();
    }

    // 自动模式：下一段从当前时刻重新计时（过渡计入段内）
    if (this.autoPeriod) this.periodEndsAt = now + this.periodDuration(tod);

    // 过渡结束已落账：紧随其后的 tick 不再结算，保证同一帧最多 1 次
    if (this.settleCount > settledBefore) this.settleLock = true;
  }

  /* ------------------------------------------------------------ 主循环 */

  tick(now: number, world?: InnWorldView): InnTickResult {
    this.changeCount = 0;
    this.transitioned.clear();
    this.settleBudget = this.settleLock ? 0 : 1;
    this.settleLock = false;
    if (world) this.applyWorld(world, now);

    // 1) 推进现有客人（房间/时段异常已在 applyWorld 内即时处理）
    for (const g of [...this.guests]) this.advance(g, now);

    // 2) 时段事件：自动轮转（N13/N14）；PM-02 未排期时由玩家「住一晚」手动触发
    this.advanceAutoPeriod(now);

    // 3) 到店刷新（先释放活动位再生成新客；过渡/暂停最多补 1 客）
    this.refreshArrival(now);

    return { changed: this.changeCount, events: this.drainEvents() };
  }

  /** 自动时段：段尾前 transitionMs 开始过渡，段尾切下一段（暂停后最多补 1 次） */
  private advanceAutoPeriod(now: number): void {
    if (!this.autoPeriod) return;
    if (this.periodEndsAt <= 0) {
      this.periodEndsAt = now + this.periodDuration(this.period);
      return;
    }
    if (!this.transitioning && now >= this.periodEndsAt - this.params.transitionMs) {
      this.beginTransition();
    }
    if (this.transitioning && now >= this.periodEndsAt) {
      this.enterPeriod(this.nextPeriod(this.period), now);
    }
  }

  /**
   * 强制到店 1 客，绕过到店间隔（验收 S1 / X1 / X9）。
   * 仍受活动位上限与「存在可用客栈」约束。
   */
  spawn(now: number, seedOverride?: number, force = true): number {
    if (!force && (this.transitioning || this.period !== 'day')) return -1;
    if (this.activeGuests >= this.params.maxActiveGuests) return -1;
    if (this.inns.length === 0) return -1;
    const start = this.arrivalPoint();
    if (!start) return -1;
    // §9.2.9：登记入口格 = 距到店点最近的已完成客栈入口；分房随后可跨客栈
    const inn = this.nearestInn(start);
    if (!inn) return -1;

    const id = this.nextGuestId;
    this.nextGuestId += 1;
    const seed = seedOverride ?? (this.seed + id * 977 + this.arrivalIndex * 131);
    const rng = mulberry32((seed + 17) >>> 0);
    const guest: GuestState = {
      id,
      phase: 'arriving',
      reason: 'none',
      gx: start.gx,
      gy: start.gy,
      path: [],
      pathIndex: 0,
      replans: 0,
      reassignCount: 0,
      roomId: null,
      innPlacementId: inn.id,
      enteredAt: now,
      stayUntil: null,
      waitUntil: null,
      satisfactionBase: 0,
      stayedNight: false,
      variant: `v${1 + (Math.floor(rng() * 8) % 8)}`,
      seed,
      cellX: start.gx,
      cellY: start.gy,
      segStartAt: now,
      resumePhase: 'arriving',
      retryAt: now,
      settled: false,
      coinPaid: 0,
    };
    this.guests.push(guest);
    this.emit('guest_spawn');

    const path = findPath(this.walk, start, inn.entrance);
    if (path === null) {
      this.enterWaiting(guest, 'path_blocked', now, this.params.pathWaitMs, 'arriving');
    } else {
      guest.path = path;
      guest.segStartAt = now;
    }
    return id;
  }

  private refreshArrival(now: number): void {
    if (this.transitioning || this.period !== 'day') return;
    if (this.activeGuests >= this.params.maxActiveGuests) return;
    if (this.nextArrivalAt === null) {
      this.nextArrivalAt = now + this.arrivalGap();
      return;
    }
    if (now < this.nextArrivalAt) return;
    this.spawn(now, undefined, false);
    this.nextArrivalAt = now + this.arrivalGap();
  }

  private arrivalGap(): number {
    const plan = rollArrivalGap(this.params, this.reputation, this.seed, this.arrivalIndex);
    this.arrivalIndex += 1;
    this.lastGap = plan.gap;
    return plan.gap;
  }

  /* ------------------------------------------------------------ 单客推进 */

  private advance(g: GuestState, now: number): void {
    if (g.phase === 'gone') return;
    // 每客每 tick 最多 1 次状态转换
    if (this.transitioned.has(g.id)) return;

    switch (g.phase) {
      case 'arriving': {
        if (this.moveAlong(g, now)) {
          const entrance = this.entranceOf(g.innPlacementId) ?? { gx: g.cellX, gy: g.cellY };
          g.cellX = entrance.gx;
          g.cellY = entrance.gy;
          g.gx = entrance.gx;
          g.gy = entrance.gy;
          this.setPhase(g, 'registering', now, 'none', 'guest_arrive');
        }
        return;
      }
      case 'registering': {
        if (now - g.enteredAt >= this.params.registerMs) {
          this.setPhase(g, 'assigning', now, 'none');
        }
        return;
      }
      case 'assigning': {
        this.tryAssign(g, now);
        return;
      }
      case 'walking': {
        const room = this.rooms.find((r) => r.id === g.roomId);
        if (!room) {
          this.handleRoomRemoved(g, null, now);
          return;
        }
        if (this.moveAlong(g, now)) {
          g.cellX = room.door.gx;
          g.cellY = room.door.gy;
          g.gx = room.door.gx;
          g.gy = room.door.gy;
          room.status = 'occupied';
          room.guestId = g.id;
          if (g.stayUntil === null) g.stayUntil = now + this.params.stayMs;
          this.setPhase(g, 'staying', now, 'none');
        }
        return;
      }
      case 'staying': {
        if (this.transitioning) return; // T8 在过渡期排队
        if (g.stayUntil !== null && now >= g.stayUntil) {
          this.beginCheckout(g, now);
        } else if (this.period === 'dawn') {
          this.beginCheckout(g, now);
        }
        return;
      }
      case 'checkout': {
        if (this.moveAlong(g, now)) {
          const entrance = this.entranceOf(g.innPlacementId);
          if (entrance) {
            g.cellX = entrance.gx;
            g.cellY = entrance.gy;
            g.gx = entrance.gx;
            g.gy = entrance.gy;
          }
          this.setPhase(g, 'leaving', now, g.reason, `settle_coin:+${g.coinPaid}`);
          const exit = this.exitPoint(g);
          const path = exit ? findPath(this.walk, { gx: g.cellX, gy: g.cellY }, exit) : null;
          if (path) {
            g.path = path;
            g.pathIndex = 0;
            g.segStartAt = now;
          } else {
            this.sendLeaving(g, now, g.reason);
          }
        }
        return;
      }
      case 'leaving': {
        if (this.moveAlong(g, now)) this.gone(g, now);
        return;
      }
      case 'waiting': {
        this.advanceWaiting(g, now);
        return;
      }
      default:
        return;
    }
  }

  /**
   * 沿 path 按绝对时间推进；到达终点返回 true。
   * 下一格不可走时重算（最多 MAX_REPLANS 次），超过转 waiting(path_blocked)。
   */
  private moveAlong(g: GuestState, now: number): boolean {
    const stepMs = 1000 / this.params.walkSpeed;
    let guard = 0;
    while (g.pathIndex < g.path.length) {
      const next = g.path[g.pathIndex];
      if (!isWalkable(this.walk, next.gx, next.gy)) {
        this.replan(g, now);
        return false;
      }
      const arriveAt = g.segStartAt + stepMs;
      if (now < arriveAt) {
        const from =
          g.pathIndex > 0 ? g.path[g.pathIndex - 1] : { gx: g.cellX, gy: g.cellY };
        const k = clamp((now - g.segStartAt) / stepMs, 0, 1);
        g.gx = from.gx + (next.gx - from.gx) * k;
        g.gy = from.gy + (next.gy - from.gy) * k;
        return false;
      }
      g.cellX = next.gx;
      g.cellY = next.gy;
      g.gx = next.gx;
      g.gy = next.gy;
      g.pathIndex += 1;
      g.segStartAt = arriveAt;
      guard += 1;
      if (guard > 256) break;
    }
    return true;
  }

  private replan(g: GuestState, now: number): void {
    const dest = this.destinationFor(g);
    g.replans += 1;
    if (!dest || g.replans > this.params.maxReplans) {
      this.enterWaiting(g, 'path_blocked', now, this.params.pathWaitMs, g.phase);
      return;
    }
    let start: Cell = { gx: g.cellX, gy: g.cellY };
    if (!isWalkable(this.walk, start.gx, start.gy)) {
      const near = nearestWalkable(this.walk, start, 3);
      if (!near) {
        this.sendLeaving(g, now, 'path_blocked');
        return;
      }
      start = near;
      g.cellX = near.gx;
      g.cellY = near.gy;
      g.gx = near.gx;
      g.gy = near.gy;
    }
    const path = findPath(this.walk, start, dest);
    if (path === null) {
      this.enterWaiting(g, 'path_blocked', now, this.params.pathWaitMs, g.phase);
      return;
    }
    g.path = path;
    g.pathIndex = 0;
    g.segStartAt = now;
  }

  private destinationFor(g: GuestState): Cell | null {
    switch (g.phase) {
      case 'arriving':
        return this.entranceOf(g.innPlacementId);
      case 'walking': {
        const room = this.rooms.find((r) => r.id === g.roomId);
        return room ? room.door : null;
      }
      case 'checkout':
        return this.entranceOf(g.innPlacementId);
      case 'leaving':
        return this.exitPoint(g);
      default:
        return null;
    }
  }

  /* ------------------------------------------------------------ 分房 */

  private tryAssign(g: GuestState, now: number): void {
    const found = this.pickRoom(g);
    if (!found) {
      const hasFree = this.rooms.some((r) => r.status === 'free' && r.guestId === null);
      if (hasFree) {
        this.enterWaiting(g, 'path_blocked', now, this.params.pathWaitMs, 'assigning');
      } else {
        this.enterWaiting(g, 'no_room', now, this.params.fullWaitMs, 'assigning');
      }
      return;
    }
    const { room, path } = found;
    const inn = this.inns.find((i) => i.id === room.innPlacementId);
    room.guestId = g.id;
    room.status = 'reserved';
    g.roomId = room.id;
    g.innPlacementId = room.innPlacementId;
    g.satisfactionBase = this.satisfactionBase(inn?.entrance ?? null);
    if (this.period === 'night') g.stayedNight = true;
    g.replans = 0;
    g.path = path;
    g.pathIndex = 0;
    g.segStartAt = now;
    this.setPhase(g, 'walking', now, 'none', 'guest_checkin');
  }

  /**
   * §4.1.2 多客栈分房（确定性）：全客栈候选，不按全局 CAPACITY 截断。
   * 排序键：入住率升序 → 空闲可售房数降序 → 路径长度升序 → 客栈 seq 升序 → 房间 roomIndex 升序。
   */
  private pickRoom(g: GuestState): { room: RoomState; path: Cell[] } | null {
    const start: Cell = { gx: g.cellX, gy: g.cellY };
    const candidates: Array<{
      room: RoomState;
      path: Cell[];
      occ: number;
      free: number;
      seq: number;
    }> = [];
    for (const room of this.rooms) {
      if (room.status !== 'free' || room.guestId !== null || room.blockedReason !== null) continue;
      const path = findPath(this.walk, start, room.door);
      if (path === null) continue;
      const stats = this.innStats(room.innPlacementId);
      candidates.push({ room, path, occ: stats.occ, free: stats.free, seq: stats.seq });
    }
    candidates.sort(
      (a, b) =>
        a.occ - b.occ ||
        b.free - a.free ||
        a.path.length - b.path.length ||
        a.seq - b.seq ||
        a.room.roomIndex - b.room.roomIndex,
    );
    const best = candidates[0];
    return best ? { room: best.room, path: best.path } : null;
  }

  /** 某栋客栈的入住率与空闲可售房数；每分出一间立即反映（同 tick 顺序分房） */
  private innStats(innId: string): { occ: number; free: number; seq: number } {
    const inn = this.inns.find((i) => i.id === innId);
    let sellable = 0;
    let busy = 0;
    let free = 0;
    for (const r of this.rooms) {
      if (r.innPlacementId !== innId || r.status === 'blocked') continue;
      sellable += 1;
      if (r.status === 'free' && r.guestId === null) free += 1;
      else busy += 1;
    }
    return { occ: sellable === 0 ? 0 : busy / sellable, free, seq: inn?.seq ?? 0 };
  }

  /** 距到店点最近的已完成客栈（登记入口格）；A* 不可达时退回切比雪夫距离 */
  private nearestInn(from: Cell): InnInfo | null {
    let best: InnInfo | null = null;
    let bestCost = Number.POSITIVE_INFINITY;
    for (const inn of this.inns) {
      const path = findPath(this.walk, from, inn.entrance);
      const cost = path === null ? 1000 + cheb(from, inn.entrance) : path.length;
      if (cost < bestCost || (cost === bestCost && best !== null && inn.seq < best.seq)) {
        best = inn;
        bestCost = cost;
      }
    }
    return best;
  }

  /* ------------------------------------------------------------ 结算 */

  private satisfactionBase(entrance: Cell | null): number {
    const eNorm = Math.min(1, this.world.environmentE / this.params.eRef);
    const fNorm = Math.min(1, this.facilityRaw(entrance) / 4);
    const woodPenalty = this.wood.get() < 1 ? 0.15 : 0;
    return clamp(0.3 + 0.45 * eNorm + 0.25 * fNorm - woodPenalty, 0, 1);
  }

  private facilityRaw(entrance: Cell | null): number {
    let raw = 0;
    for (const p of this.world.props) {
      if (!p.done) continue;
      if (p.defId === 'tea' || p.defId === 'noodle' || p.defId === 'granary') raw += 1;
    }
    if (entrance) raw += Math.min(2, this.lampsNear(entrance)) * 0.5;
    return raw;
  }

  private lampsNear(entrance: Cell): number {
    let n = 0;
    for (const p of this.world.props) {
      if (!p.done || (p.defId !== 'lamp' && p.defId !== 'lantern')) continue;
      const center = {
        gx: p.fx + (p.fw - 1) / 2,
        gy: p.fy + (p.fh - 1) / 2,
      };
      if (cheb(center, entrance) <= 6) n += 1;
    }
    return n;
  }

  private beginCheckout(g: GuestState, now: number): boolean {
    // 同 tick 只允许 1 次落账；其余到点客人保持 staying，下一 tick 继续
    if (!g.settled && this.settleBudget <= 0) return false;
    const room = this.rooms.find((r) => r.id === g.roomId);
    const innId = room?.innPlacementId ?? g.innPlacementId;
    const entrance = this.entranceOf(innId);
    let cell: Cell = room ? { ...room.door } : { gx: g.cellX, gy: g.cellY };
    if (!isWalkable(this.walk, cell.gx, cell.gy)) {
      const near = nearestWalkable(this.walk, cell);
      if (near) cell = near;
    }

    if (!g.settled) {
      this.settle(g, entrance);
      this.settleBudget -= 1;
    }
    this.releaseRoom(g);
    g.cellX = cell.gx;
    g.cellY = cell.gy;
    g.gx = cell.gx;
    g.gy = cell.gy;
    g.path = [];
    g.pathIndex = 0;
    g.replans = 0;
    g.waitUntil = null;
    this.setPhase(g, 'checkout', now, 'stay_done', 'stay_done');

    if (!entrance) {
      this.sendLeaving(g, now, 'path_blocked');
      return true;
    }
    const path = findPath(this.walk, cell, entrance);
    if (path === null) {
      this.enterWaiting(g, 'path_blocked', now, this.params.pathWaitMs, 'checkout');
      return true;
    }
    g.path = path;
    g.segStartAt = now;
    return true;
  }

  private settle(g: GuestState, entrance: Cell | null): void {
    const bonus = g.stayedNight && entrance && this.lampsNear(entrance) > 0 ? this.params.nightBonus : 0;
    const s = clamp(g.satisfactionBase + bonus, 0, 1);
    const coin = this.params.roomRate + Math.round(this.params.roomRate * this.params.tipRate * s);
    this.economy.addCoin(coin);
    this.wood.take(this.params.woodPerGuest);
    if (s >= 0.6) this.addRep(this.params.repGainHigh);
    else if (s >= 0.4) this.addRep(this.params.repGainLow);
    else {
      this.addRep(this.params.repLossLow);
      this.emit('guest_complain');
    }
    g.settled = true;
    g.coinPaid = coin;
    this.lastSatisfaction = s;
    this.settleCount += 1;
  }

  private addRep(delta: number): void {
    this.economy.setReputation(
      clamp(this.economy.getReputation() + delta, this.params.repMin, this.params.repMax),
    );
  }

  /* ------------------------------------------------------------ 异常 */

  private enterWaiting(
    g: GuestState,
    reason: GuestReason,
    now: number,
    waitMs: number,
    resumePhase: GuestPhase,
  ): void {
    // 满房不占房；path_blocked 保留预定，便于恢复后继续走向原房门
    if (reason === 'no_room') this.releaseRoom(g);
    g.waitUntil = now + waitMs;
    g.retryAt = now + this.params.retryMs;
    g.resumePhase = resumePhase;
    this.setPhase(g, 'waiting', now, reason, `guest_blocked:${reason}`);
  }

  private advanceWaiting(g: GuestState, now: number): void {
    if (!this.transitioning && g.waitUntil !== null && now >= g.waitUntil) {
      this.timeoutWaiting(g, now);
      return;
    }
    if (now < g.retryAt) return;
    g.retryAt = now + this.params.retryMs;

    if (g.reason === 'no_room') {
      const found = this.pickRoom(g);
      if (found) {
        g.waitUntil = null;
        this.setPhase(g, 'assigning', now, 'none');
      }
      return;
    }

    // 分房时房门不可达：重试分房（T11 同口径），避免误判为超时
    if (g.resumePhase === 'assigning') {
      const found = this.pickRoom(g);
      if (found) {
        g.waitUntil = null;
        this.setPhase(g, 'assigning', now, 'none');
      }
      return;
    }

    const dest = this.destinationFor(g);
    if (!dest) {
      if (g.resumePhase !== 'leaving') this.timeoutWaiting(g, now);
      return;
    }
    let start: Cell = { gx: g.cellX, gy: g.cellY };
    if (!isWalkable(this.walk, start.gx, start.gy)) {
      const near = nearestWalkable(this.walk, start, 3);
      if (!near) {
        this.timeoutWaiting(g, now);
        return;
      }
      start = near;
      g.cellX = near.gx;
      g.cellY = near.gy;
      g.gx = near.gx;
      g.gy = near.gy;
    }
    const path = findPath(this.walk, start, dest);
    if (path === null) return;

    g.waitUntil = null;
    g.replans = 0;
    g.path = path;
    g.pathIndex = 0;
    g.segStartAt = now;
    this.setPhase(g, g.resumePhase, now, 'none');
  }

  private timeoutWaiting(g: GuestState, now: number): void {
    // X12：原目标就是 leaving 时直接 gone，避免 leaving ↔ waiting 循环
    if (g.resumePhase === 'leaving' || g.phase === 'leaving') {
      this.gone(g, now);
      return;
    }
    const reason = g.reason;
    if (!g.settled) {
      this.addRep(this.params.repLossAbort);
      this.emit('guest_complain');
    }
    this.sendLeaving(g, now, reason === 'none' ? 'path_blocked' : reason);
  }

  private handleRoomRemoved(g: GuestState, oldRoom: RoomState | null, now: number): void {
    this.emit('room_removed');
    if (g.phase === 'staying' || g.phase === 'walking' || g.phase === 'assigning') {
      // 停留/在途：先挪到入口或最近可走格，再尝试改派 1 次
      const entrance = this.entranceOf(g.innPlacementId ?? oldRoom?.innPlacementId ?? null);
      const from = entrance ?? { gx: g.cellX, gy: g.cellY };
      const spot = nearestWalkable(this.walk, from) ?? from;
      g.cellX = spot.gx;
      g.cellY = spot.gy;
      g.gx = spot.gx;
      g.gy = spot.gy;
      g.roomId = null;
      g.innPlacementId = null;

      const reassignable = g.reassignCount < 1 && this.rooms.some((r) => r.status === 'free' && r.guestId === null);
      if (reassignable) {
        g.reassignCount += 1;
        g.enteredAt = now;
        g.replans = 0;
        this.setPhase(g, 'assigning', now, 'room_removed');
        return;
      }
      // 无替代：已停留按 §4.3 折半收费，口碑 −1；在途直接 0
      if (g.phase === 'staying' && g.stayUntil !== null) {
        const stayed = clamp(now - (g.stayUntil - this.params.stayMs), 0, this.params.stayMs);
        const coin = Math.floor(this.params.roomRate * Math.min(1, stayed / this.params.stayMs) * 0.5);
        if (coin > 0) this.economy.addCoin(coin);
        g.coinPaid = coin;
      }
      if (!g.settled) {
        g.settled = true;
        this.addRep(this.params.repLossAbort);
        this.emit('guest_complain');
      }
      this.sendLeaving(g, now, 'room_removed');
      return;
    }

    if (g.phase === 'waiting' && g.reason === 'no_room' && this.inns.length === 0) {
      this.addRep(this.params.repLossAbort);
      this.emit('guest_complain');
      this.sendLeaving(g, now, 'room_removed');
    }
  }

  private sendLeaving(g: GuestState, now: number, reason: GuestReason): void {
    this.releaseRoom(g);
    const exit = this.exitPoint(g);
    let path: Cell[] | null = null;
    if (exit) {
      let start: Cell = { gx: g.cellX, gy: g.cellY };
      if (!isWalkable(this.walk, start.gx, start.gy)) {
        const near = nearestWalkable(this.walk, start, 3);
        if (near) {
          start = near;
          g.cellX = near.gx;
          g.cellY = near.gy;
          g.gx = near.gx;
          g.gy = near.gy;
        }
      }
      path = findPath(this.walk, start, exit);
    }
    if (path === null) {
      // 已经因为无路进入 waiting：再超时就直接回收，避免 waiting → waiting 非法边
      if (g.phase === 'waiting' || g.resumePhase === 'leaving') {
        this.gone(g, now);
        return;
      }
      this.enterWaiting(g, 'path_blocked', now, this.params.pathWaitMs, 'leaving');
      return;
    }
    g.path = path;
    g.pathIndex = 0;
    g.segStartAt = now;
    g.replans = 0;
    g.waitUntil = null;
    this.setPhase(g, 'leaving', now, reason);
  }

  private gone(g: GuestState, now: number): void {
    this.releaseRoom(g);
    g.roomId = null;
    g.innPlacementId = null;
    g.path = [];
    g.pathIndex = 0;
    g.waitUntil = null;
    this.setPhase(g, 'gone', now, 'none', 'guest_leave');
  }

  private releaseRoom(g: GuestState): void {
    if (!g.roomId) return;
    const room = this.rooms.find((r) => r.id === g.roomId);
    if (room) {
      room.guestId = null;
      if (room.status !== 'blocked') room.status = 'free';
    }
    g.roomId = null;
  }

  /* ------------------------------------------------------------ 到店点/出口 */

  private arrivalPoint(): Cell | null {
    const inn = this.inns[0];
    if (!inn) return null;
    const gates = this.world.props.filter((p) => p.done && p.defId === 'gate');
    let target: Cell;
    if (gates.length > 0) {
      const scored = gates
        .map((p) => ({ p, cell: { gx: p.fx + Math.floor(p.fw / 2), gy: p.fy + p.fh } }))
        .sort((a, b) => cheb(a.cell, inn.entrance) - cheb(b.cell, inn.entrance) || a.p.seq - b.p.seq);
      target = scored[0].cell;
    } else {
      target = {
        gx: inn.entrance.gx,
        gy: Math.min(this.walk.unlocked - 1, inn.entrance.gy + 7),
      };
    }
    return nearestWalkable(this.walk, target, 12);
  }

  private exitPoint(g: GuestState): Cell | null {
    const normal = this.arrivalPoint();
    if (normal) return normal;
    // 无客栈（被拆光）时退到最近地图边缘，保证客人仍能收敛到 gone
    const u = this.walk.unlocked - 1;
    const x = clamp(Math.round(g.cellX), 0, u);
    const y = clamp(Math.round(g.cellY), 0, u);
    const dists: Array<[number, Cell]> = [
      [x, { gx: 0, gy: y }],
      [u - x, { gx: u, gy: y }],
      [y, { gx: x, gy: 0 }],
      [u - y, { gx: x, gy: u }],
    ];
    dists.sort((a, b) => a[0] - b[0]);
    return nearestWalkable(this.walk, dists[0][1], 12);
  }

  private entranceOf(innId: string | null): Cell | null {
    if (innId) {
      const inn = this.inns.find((i) => i.id === innId);
      if (inn) return { ...inn.entrance };
    }
    return this.inns[0] ? { ...this.inns[0].entrance } : null;
  }

  /* ------------------------------------------------------------ 建造警告 */

  /**
   * 幽灵落位是否会挡住客人去路（§4.2 建造提示，仅警告不阻断）：
   * 1) 覆盖任一活动客人当前格；
   * 2) 切断「入口 → 任一空房门」的全部路径。
   * 桥不阻挡通行，直接返回 false。
   */
  wouldBlock(cells: readonly Cell[], defId = ''): boolean {
    if (defId === 'bridge') return false;
    const keys = new Set(cells.map((c) => cellKey(c.gx, c.gy)));
    for (const g of this.guests) {
      if (g.phase === 'gone' || g.phase === 'staying') continue;
      if (keys.has(cellKey(g.cellX, g.cellY))) return true;
      if (keys.has(cellKey(Math.round(g.gx), Math.round(g.gy)))) return true;
    }
    const blocked = new Set(this.walk.blocked);
    for (const k of keys) blocked.add(k);
    const hypothetical: WalkGrid = { ...this.walk, blocked };

    // 到店点 → 客栈入口：唯一通路被切断也算挡住客人
    const inn = this.inns[0];
    const start = this.arrivalPoint();
    if (inn && start) {
      const before = findPath(this.walk, start, inn.entrance) !== null;
      const after = findPath(hypothetical, start, inn.entrance) !== null;
      if (before && !after) return true;
    }

    const freeRooms = this.rooms.filter((r) => r.status === 'free' && r.guestId === null);
    if (freeRooms.length === 0) return false;
    const reachableBefore = freeRooms.some((r) => {
      const owner = this.inns.find((i) => i.id === r.innPlacementId);
      return owner ? findPath(this.walk, owner.entrance, r.door) !== null : false;
    });
    if (!reachableBefore) return false;
    const reachableAfter = freeRooms.some((r) => {
      const owner = this.inns.find((i) => i.id === r.innPlacementId);
      return owner ? findPath(hypothetical, owner.entrance, r.door) !== null : false;
    });
    return !reachableAfter;
  }

  /* ------------------------------------------------------------ 内部工具 */

  private setPhase(
    g: GuestState,
    phase: GuestPhase,
    now: number,
    reason: GuestReason,
    event?: string,
  ): void {
    const from = g.phase;
    g.phase = phase;
    g.reason = reason;
    g.enteredAt = now;
    this.changeCount += 1;
    this.transitioned.add(g.id);
    this.traceLog.push({
      at: now,
      guestId: g.id,
      from,
      to: phase,
      reason,
      coin: this.coin,
      reputation: this.reputation,
      event: event ?? '',
    });
    if (this.traceLog.length > 4000) this.traceLog.shift();
    if (event) this.emit(event);
  }

  private emit(event: string): void {
    this.pending.push(event);
    this.lastEvent = event;
  }
}

function snapshotOf(g: GuestState): GuestSnapshot {
  return {
    id: g.id,
    phase: g.phase,
    reason: g.reason,
    gx: round3(g.gx),
    gy: round3(g.gy),
    roomId: g.roomId,
    innPlacementId: g.innPlacementId,
    replans: g.replans,
    reassignCount: g.reassignCount,
    satisfactionBase: round4(g.satisfactionBase),
    stayedNight: g.stayedNight,
    stayUntil: g.stayUntil === null ? null : Math.round(g.stayUntil),
    waitUntil: g.waitUntil === null ? null : Math.round(g.waitUntil),
    variant: g.variant,
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
