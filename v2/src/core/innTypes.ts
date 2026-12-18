// G-01 客栈经营核心循环：数据契约、参数初值与世界视图。
// core/ 保持纯数据 + 纯函数：不 import 渲染库 / DOM，不读 Date.now()，
// 所有时间由调用方以 nowMs 传入，保证单测可确定性回放。

import type { TimeOfDay } from './types.ts';

/** 9 个客人状态（§2.2） */
export type GuestPhase =
  | 'arriving'
  | 'registering'
  | 'assigning'
  | 'walking'
  | 'staying'
  | 'checkout'
  | 'leaving'
  | 'waiting'
  | 'gone';

/** 状态原因（§2.2） */
export type GuestReason =
  | 'none'
  | 'no_room'
  | 'path_blocked'
  | 'room_removed'
  | 'period_closed'
  | 'stay_done';

/** 反馈/事件 id（§5.4，音频 id 仅引用 M-01 §3.4 草案） */
export type InnEventId =
  | 'guest_spawn'
  | 'guest_arrive'
  | 'guest_checkin'
  | 'guest_blocked'
  | 'stay_done'
  | 'settle_coin'
  | 'guest_complain'
  | 'guest_leave'
  | 'inn_room_open'
  | 'room_removed'
  | 'period_closed';

export interface GuestState {
  id: number;
  phase: GuestPhase;
  reason: GuestReason;
  /** 小数格坐标；渲染与深度用，寻路用整格（cellX/cellY） */
  gx: number;
  gy: number;
  /** 当前寻路路径（整格，不含起点）；pathIndex 指向下一个目标格 */
  path: Array<{ gx: number; gy: number }>;
  pathIndex: number;
  /** 本次行程已重算次数 */
  replans: number;
  /** 房间被拆后的改派次数；正常链路恒为 0 */
  reassignCount: number;
  roomId: string | null;
  innPlacementId: string | null;
  /** 状态进入时间（由 tick 传入的 nowMs） */
  enteredAt: number;
  /** 停留截止；null 表示未进入 staying */
  stayUntil: number | null;
  /** waiting 截止；null 表示不在 waiting */
  waitUntil: number | null;
  /** 基础满意度：入住时按环境分与设施供给计算 */
  satisfactionBase: number;
  /** 停留期间是否经历过 night；退房时据此加 0.05 */
  stayedNight: boolean;
  variant: string;
  seed: number;

  // ---------------------------------------------------------------- 实现补充
  /** 最近一次到达的整格（寻路起点）；gx/gy 是它到下一个目标格之间的插值 */
  cellX: number;
  cellY: number;
  /** 走向 path[pathIndex] 的起始时刻（按绝对时间推进） */
  segStartAt: number;
  /** waiting 恢复目标（T12） */
  resumePhase: GuestPhase;
  /** waiting 下次重试时刻 */
  retryAt: number;
  /** T8 是否已结算，防止重复结算 */
  settled: boolean;
  /** 最近一次落账的铜钱（T9 飘字用） */
  coinPaid: number;
}

/** §2.3：blocked 的唯一合法来源（v1.1 删除「超出全局 CAPACITY」） */
export type RoomBlockedReason =
  | 'door_occupied'
  | 'door_outside'
  | 'door_water'
  | 'door_unreachable';

export interface RoomState {
  /** `<innPlacementId>#r1` */
  id: string;
  innPlacementId: string;
  /** 房间在该客栈内的序号，0 起；用于确定性 tie-break */
  roomIndex: number;
  /** 房门格（客栈南侧外沿，可通行） */
  door: { gx: number; gy: number };
  /** null = 空闲；否则为在住/预定客人 id */
  guestId: number | null;
  status: 'free' | 'reserved' | 'occupied' | 'blocked';
  /** 仅 status='blocked' 时非 null；HUD/验收必须能读出原因 */
  blockedReason: RoomBlockedReason | null;
}

/** §6 参数表：全部走配置，不写死在状态机里 */
export interface InnParams {
  /** 每栋客栈客房数（可调 D-02） */
  roomsPerInn: number;
  /** 活动客人上限（锁死：BENCHMARK §9.2） */
  maxActiveGuests: number;
  /** 到店间隔基准，仅 day 生效 */
  arrivalGapMs: number;
  /** 到店抖动 ±25%（0.25） */
  arrivalJitter: number;
  /** 登记停留 */
  registerMs: number;
  /** 行走速度（格/s） */
  walkSpeed: number;
  /** 停留时长 */
  stayMs: number;
  /** 满房等待 */
  fullWaitMs: number;
  /** 无路等待 */
  pathWaitMs: number;
  /** 异常重试间隔 */
  retryMs: number;
  /** 单程最大重算 */
  maxReplans: number;
  /** 基础房费 */
  roomRate: number;
  /** 小费系数 */
  tipRate: number;
  /** 每客木耗 */
  woodPerGuest: number;
  /** 口碑初值 */
  repStart: number;
  repMin: number;
  repMax: number;
  repGainHigh: number;
  repGainLow: number;
  repLossLow: number;
  repLossAbort: number;
  /** 环境分参考上限 */
  eRef: number;
  /** 夜间照明加成 */
  nightBonus: number;
  /** 自动时段各段时长（含 450ms 过渡）；PM-02 未定，默认关闭自动流转 */
  dawnMs: number;
  dayMs: number;
  nightMs: number;
  transitionMs: number;
}

/** 锁死项：innSetParams 不接受这些字段的 patch */
export const INN_LOCKED_PARAMS: readonly (keyof InnParams)[] = ['maxActiveGuests'];

/** §6.1 / §6.2 默认初值 */
export const DEFAULT_INN_PARAMS: Readonly<InnParams> = Object.freeze({
  roomsPerInn: 2,
  maxActiveGuests: 3,
  arrivalGapMs: 18000,
  arrivalJitter: 0.25,
  registerMs: 1200,
  walkSpeed: 2.2,
  stayMs: 45000,
  fullWaitMs: 15000,
  pathWaitMs: 8000,
  retryMs: 2000,
  maxReplans: 3,
  roomRate: 8,
  tipRate: 0.5,
  woodPerGuest: 1,
  repStart: 20,
  repMin: 0,
  repMax: 100,
  repGainHigh: 2,
  repGainLow: 1,
  repLossLow: -1,
  repLossAbort: -1,
  eRef: 6,
  nightBonus: 0.05,
  dawnMs: 15000,
  dayMs: 60000,
  nightMs: 45000,
  transitionMs: 450,
});

/** §6.4 自动化快参：仅测试/演示，不写正式存档 */
export const FAST_INN_PARAMS: Readonly<Partial<InnParams>> = Object.freeze({
  arrivalGapMs: 6000,
  stayMs: 15000,
  registerMs: 600,
  fullWaitMs: 3000,
  pathWaitMs: 2000,
});

/** 世界里的一个占位（建筑 / 景致 / 基础设施） */
export interface InnWorldProp {
  id: string;
  defId: string;
  kind: 'building' | 'decor' | 'infra';
  fx: number;
  fy: number;
  fw: number;
  fh: number;
  /** state === 'done'；施工中不提供容量、但占格仍不可通行 */
  done: boolean;
  /** 客栈排序用：初始演示建筑为负值，保证排在新建之前 */
  seq: number;
}

/**
 * 经营模块只读这份世界视图，不 import BuildSession / PixiJS。
 * 由 main 每帧（或建造变更后）从 BuildSession + 场景组装。
 */
export interface InnWorldView {
  grid: number;
  unlocked: number;
  water: ReadonlySet<string>;
  props: readonly InnWorldProp[];
  /** C-03 §5 的环境分 E；经营侧只读，不重算 */
  environmentE: number;
}

/** 木料来源：默认内部记账，main 可接到 BuildSession 的木料 */
export interface WoodStore {
  get(): number;
  /** 返回实际扣除量（库存不足时扣到 0） */
  take(amount: number): number;
}

/**
 * 经济适配器（§6.5）：默认内部记账；main 接到 BuildSession，
 * 让 coin/reputation 与建造同档持久化，刷新后保留。
 */
export interface InnEconomy {
  getCoin(): number;
  addCoin(delta: number): void;
  getReputation(): number;
  setReputation(value: number): void;
}

export interface InnOptions {
  world: InnWorldView;
  now: number;
  params?: Partial<InnParams>;
  tod?: TimeOfDay;
  seed?: number;
  wood?: WoodStore;
  economy?: InnEconomy;
  /** 自动时段轮转；PM-02 未排期，默认 false（手动兜底上线） */
  autoPeriod?: boolean;
}

/** 客人快照（可序列化，去掉 path 等内部字段） */
export interface GuestSnapshot {
  id: number;
  phase: GuestPhase;
  reason: GuestReason;
  gx: number;
  gy: number;
  roomId: string | null;
  innPlacementId: string | null;
  replans: number;
  reassignCount: number;
  satisfactionBase: number;
  stayedNight: boolean;
  stayUntil: number | null;
  waitUntil: number | null;
  variant: string;
}

/** 对外状态（§9.1） */
export interface InnState {
  coin: number;
  reputation: number;
  capacity: number;
  /** blocked 房间数；不并入 capacity */
  blockedRooms: number;
  /** 已完工客栈数 / 施工中客栈数（HUD 区分「未营业 / 准备中」） */
  inns: number;
  constructingInns: number;
  activeGuests: number;
  rooms: RoomState[];
  guests: GuestSnapshot[];
  period: TimeOfDay;
  autoPeriod: boolean;
  periodEndsAt: number;
  transitioning: boolean;
  lastEvent: string;
  wood: number;
  visibleGuests: number;
}

/** innDebugRooms()：P0-1 排查入口（§9.1） */
export interface InnRoomDebug {
  id: string;
  innPlacementId: string;
  status: string;
  blockedReason: string | null;
  door: { gx: number; gy: number };
  reachable: boolean;
  pathLen: number | null;
}

/** 每次状态转换的流水，用于 S9 与 g01-inn.json 证据 */
export interface InnTransitionRecord {
  at: number;
  guestId: number;
  from: GuestPhase;
  to: GuestPhase;
  reason: GuestReason;
  coin: number;
  reputation: number;
  event: string;
}
