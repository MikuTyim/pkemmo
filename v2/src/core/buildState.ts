// C-03 建造会话：纯数据 + 数学，不 import 渲染库/DOM，可在 Node 下单测。
//
// 关键规则（顺序不可交换）：
// 1) 地图内且解锁；
// 2) 不重叠（占用只按 footprint，外挑不参与碰撞）；
// 3) 生产类不压水；
// 4) 桥两端接陆地；
// 5) 入口未连路 → 只警告，不阻止；
// 6) 稀有材料不足 → 需要确认，确认后仍可建造。
//
// 撤销：施工中 100%，完工 15s 内 80%，超时拆解 50%；只保留最近 5 步。

import type { PropData } from './scene.ts';
import type { GhostItem } from './scene.ts';
import { tileDepth, tileToWorld } from './iso.ts';
import {
  BRIDGE_DEF,
  REPEAT_DECAY,
  availableBuildings,
  decorArtOf,
  findBuildDef,
  findDecorDef,
  type AssetPack,
  type BuildCost,
  type BuildDef,
  type DecorDef,
  type DecorSetId,
} from './buildManifest.ts';
import {
  defaultOrientation,
  entranceCell,
  footprintOf,
  mirrorOrientation,
  rotateOrientation,
  spriteScaleX,
  type Orientation,
} from './orientation.ts';
import { buildingPropArt } from './propArt.ts';
import { LIMITS } from './limits.ts';

export const UNDO_WINDOW_MS = 15000;
export const UNDO_HISTORY = 5;
export const ENV_WEIGHTS = { ya: 0.4, qu: 0.35, feng: 0.25 } as const;

export interface BuildResources {
  wood: number;
  stone: number;
  rare: number;
}

/**
 * G-01 v1.1 §6.5：经济状态与建造同档持久化。
 * 铜钱独立于木/石/稀有，只有客栈消耗；口碑由经营结算维护。
 */
export interface BuildEconomy {
  coin: number;
  reputation: number;
}

export interface Placement {
  id: string;
  seq: number;
  defId: string;
  kind: 'building' | 'infra' | 'decor';
  fx: number;
  fy: number;
  fw: number;
  fh: number;
  gx: number;
  gy: number;
  dir: 0 | 1;
  mirror: boolean;
  /** 装饰微旋（度），建筑恒为 0 */
  microDeg: number;
  cost: BuildCost;
  placedAt: number;
  endsAt: number;
  completedAt: number | null;
  state: 'constructing' | 'done';
}

export interface CheckItem {
  id: 'bounds' | 'overlap' | 'water' | 'bridge' | 'entrance' | 'materials' | 'route';
  ok: boolean;
  /** 阻断原因；ok=true 时为空 */
  reason: string;
  /** 只提示不阻止 */
  warning: boolean;
}

export interface ValidationResult {
  ok: boolean;
  checks: CheckItem[];
  reason: string;
  warning: string | null;
  needsConfirm: boolean;
  /** 第一条失败项在规则顺序中的下标；全部通过为 -1 */
  failedAt: number;
  cells: Array<{ gx: number; gy: number }>;
  entrance: { gx: number; gy: number };
}

export interface GhostState {
  kind: 'building' | 'decor';
  defId: string;
  orientation: Orientation;
  microDeg: number;
  gx: number;
  gy: number;
  fx: number;
  fy: number;
  fw: number;
  fh: number;
  validation: ValidationResult;
}

export interface EnvironmentScore {
  ya: number;
  qu: number;
  feng: number;
  e: number;
}

export interface UndoResult {
  ok: boolean;
  label: string;
  rate: number;
  refund: BuildCost;
  reason: string;
}

export interface BuildSnapshot {
  resources: BuildResources;
  economy: BuildEconomy;
  packs: AssetPack[];
  placements: Placement[];
  environment: EnvironmentScore;
  undoSteps: number;
  ghost: GhostState | null;
  lastPlaceMs: number;
  lastMessage: string;
}

export interface BuildOptions {
  initialProps: readonly PropData[];
  water: ReadonlySet<string>;
  road: ReadonlySet<string>;
  packs?: readonly AssetPack[];
  resources?: BuildResources;
  /** 经济初值；缺省 coin=0 / reputation=20（§6.5.4 旧档兜底口径） */
  economy?: BuildEconomy;
  now?: number;
  /**
   * G-01 §4.2 建造提示：幽灵落位是否会挡住客人去路。
   * 只追加警告，不新增阻断级校验（C-03 校验顺序不变）。
   */
  routeGuard?: RouteGuard;
}

export interface RouteGuard {
  wouldBlock(cells: ReadonlyArray<{ gx: number; gy: number }>, defId: string): boolean;
}

interface DecorScore {
  ya: number;
  qu: number;
  feng: number;
  mult: number;
}

const DEFAULT_RESOURCES: BuildResources = { wood: 220, stone: 140, rare: 2 };
/** §6.5.4：新档 coin=0；口碑初值 20 */
export const DEFAULT_ECONOMY: BuildEconomy = { coin: 0, reputation: 20 };

/** 存档信封（§6.5.4）：经济与建造同档；客房/客人不写入 */
export interface BuildSaveData {
  saveVersion: number;
  resources: BuildResources | null;
  economy: BuildEconomy;
  placements: Placement[];
  actors: Array<{ id: number; gx: number; gy: number }>;
}

/**
 * 解析建造+经济存档。
 * - 旧档（v1，无 economy）按 coin=0 / reputation=20 兜底，不覆盖 resources/placements；
 * - 损坏或非对象返回 null。
 */
export function decodeBuildSave(raw: unknown): BuildSaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const placements = Array.isArray(o.placements) ? (o.placements as Placement[]) : [];
  const r = (o.resources ?? null) as Partial<BuildResources> | null;
  const resources =
    r &&
    Number.isFinite(r.wood) &&
    Number.isFinite(r.stone) &&
    Number.isFinite(r.rare)
      ? { wood: r.wood as number, stone: r.stone as number, rare: r.rare as number }
      : null;
  const e = (o.economy ?? null) as Partial<BuildEconomy> | null;
  const economy: BuildEconomy = {
    coin: Number.isFinite(e?.coin) ? Math.max(0, Math.floor(e!.coin as number)) : 0,
    reputation: Number.isFinite(e?.reputation)
      ? Math.max(0, Math.min(100, Math.round(e!.reputation as number)))
      : 20,
  };
  const actors = Array.isArray(o.actors)
    ? (o.actors as Array<{ id: number; gx: number; gy: number }>).filter(
        (a) => Number.isFinite(a?.id) && Number.isFinite(a?.gx) && Number.isFinite(a?.gy),
      )
    : [];
  return {
    saveVersion: typeof o.saveVersion === 'number' ? o.saveVersion : 1,
    resources,
    economy,
    placements,
    actors,
  };
}

export function cellKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

export function costCoin(c: BuildCost): number {
  return Math.max(0, Math.floor(c.coin ?? 0));
}

export function emptyCost(): BuildCost {
  return { wood: 0, stone: 0, rare: 0, coin: 0 };
}

export function addCost(a: BuildCost, b: BuildCost): BuildCost {
  return {
    wood: a.wood + b.wood,
    stone: a.stone + b.stone,
    rare: a.rare + b.rare,
    coin: costCoin(a) + costCoin(b),
  };
}

export function scaleCost(a: BuildCost, k: number): BuildCost {
  return {
    wood: Math.round(a.wood * k),
    stone: Math.round(a.stone * k),
    rare: Math.round(a.rare * k),
    coin: Math.round(costCoin(a) * k),
  };
}

export function costTotal(c: BuildCost): number {
  return c.wood + c.stone + c.rare + costCoin(c);
}

export class BuildSession {
  readonly initialProps: readonly PropData[];
  readonly water: ReadonlySet<string>;
  readonly road: ReadonlySet<string>;
  private packs: AssetPack[];
  private resources: BuildResources;
  private economyState: BuildEconomy;
  private placements: Placement[] = [];
  private history: Placement[] = [];
  private occupied = new Map<string, string>();
  private ghost: GhostState | null = null;
  private seq = 1;
  private decorScores = new Map<string, DecorScore>();
  private env: EnvironmentScore = { ya: 0, qu: 0, feng: 0, e: 0 };
  private lastPlaceMs = 0;
  private lastMessage = '';
  private readonly routeGuard: RouteGuard | null;

  constructor(opts: BuildOptions) {
    this.initialProps = opts.initialProps;
    this.water = opts.water;
    this.road = opts.road;
    this.routeGuard = opts.routeGuard ?? null;
    this.packs = [...(opts.packs ?? ['A-02'])];
    this.resources = { ...(opts.resources ?? DEFAULT_RESOURCES) };
    this.economyState = { ...(opts.economy ?? DEFAULT_ECONOMY) };
    for (const p of opts.initialProps) this.markOccupied(p.fx, p.fy, p.fw, p.fh, `init-${p.id}`);
  }

  get resourceState(): BuildResources {
    return { ...this.resources };
  }

  get economy(): BuildEconomy {
    return { ...this.economyState };
  }

  get coin(): number {
    return this.economyState.coin;
  }

  get reputation(): number {
    return this.economyState.reputation;
  }

  /** 铜钱只加不截断；负数由调用方保证不发生（结算恒为正） */
  addCoin(delta: number): void {
    if (!Number.isFinite(delta)) return;
    this.economyState.coin = Math.max(0, Math.floor(this.economyState.coin + delta));
  }

  setReputation(value: number): void {
    if (!Number.isFinite(value)) return;
    this.economyState.reputation = Math.max(0, Math.min(100, Math.round(value)));
  }

  /** 铜钱扣除：返回实际扣除量；调用方先用校验保证足够，绝不产生负数 */
  takeCoin(amount: number): number {
    const want = Math.max(0, Math.floor(amount));
    const taken = Math.min(this.economyState.coin, want);
    this.economyState.coin -= taken;
    return taken;
  }

  get packsState(): readonly AssetPack[] {
    return this.packs;
  }

  get placementsState(): readonly Placement[] {
    return this.placements;
  }

  get ghostState(): GhostState | null {
    return this.ghost;
  }

  get environment(): EnvironmentScore {
    return { ...this.env };
  }

  get undoSteps(): number {
    return this.history.length;
  }

  get placeMs(): number {
    return this.lastPlaceMs;
  }

  get message(): string {
    return this.lastMessage;
  }

  /** G-01 经营木耗：从建造资源扣除，返回实际扣除量；不改其它字段 */
  takeWood(amount: number): number {
    const want = Math.max(0, Math.floor(amount));
    const taken = Math.min(this.resources.wood, want);
    this.resources.wood -= taken;
    return taken;
  }

  get catalog(): readonly BuildDef[] {
    return availableBuildings(this.packs);
  }

  setPacks(packs: readonly AssetPack[]): void {
    this.packs = [...packs];
    if (this.ghost) {
      const def = findBuildDef(this.ghost.defId);
      if (def && !this.packs.includes(def.pack) && def.id !== BRIDGE_DEF.id) this.ghost = null;
    }
  }

  /** 当前资产包下是否可见（桥始终可用） */
  owns(def: BuildDef): boolean {
    return def.id === BRIDGE_DEF.id || this.packs.includes(def.pack);
  }

  selectDef(defId: string): GhostState | null {
    const def = findBuildDef(defId);
    if (!def || !this.owns(def)) return null;
    const o = defaultOrientation();
    const fp = footprintOf(def, o);
    const gx = Math.floor(this.centerCell().gx);
    const gy = Math.floor(this.centerCell().gy);
    return this.setGhostBuilding(def, o, gx, gy, 0, fp);
  }

  selectDecor(defId: string): GhostState | null {
    const def = findDecorDef(defId);
    if (!def) return null;
    const c = this.centerCell();
    return this.setGhostDecor(def, Math.round(c.gx * 2) / 2, Math.round(c.gy * 2) / 2, 0);
  }

  clearSelection(): void {
    this.ghost = null;
  }

  moveGhost(gx: number, gy: number): GhostState | null {
    if (!this.ghost) return null;
    if (this.ghost.kind === 'decor') {
      const def = findDecorDef(this.ghost.defId);
      if (!def) return null;
      return this.setGhostDecor(def, Math.round(gx * 2) / 2, Math.round(gy * 2) / 2, this.ghost.microDeg);
    }
    const def = findBuildDef(this.ghost.defId);
    if (!def) return null;
    return this.setGhostBuilding(
      def,
      this.ghost.orientation,
      Math.floor(gx),
      Math.floor(gy),
      this.ghost.microDeg,
    );
  }

  rotate(): void {
    if (!this.ghost) return;
    const def = findBuildDef(this.ghost.defId);
    if (!def) return;
    const o = rotateOrientation(this.ghost.orientation);
    this.setGhostBuilding(
      def,
      o,
      this.ghost.fx,
      this.ghost.fy,
      this.ghost.microDeg,
    );
  }

  mirror(): void {
    if (!this.ghost) return;
    const def = findBuildDef(this.ghost.defId);
    if (!def) return;
    this.setGhostBuilding(
      def,
      mirrorOrientation(this.ghost.orientation),
      this.ghost.fx,
      this.ghost.fy,
      this.ghost.microDeg,
    );
  }

  /** 装饰 ±15° 微旋：-15 → 0 → 15 → -15 */
  microRotate(): void {
    if (!this.ghost || this.ghost.kind !== 'decor') return;
    const def = findDecorDef(this.ghost.defId);
    if (!def) return;
    const next = this.ghost.microDeg === -15 ? 0 : this.ghost.microDeg === 0 ? 15 : -15;
    this.setGhostDecor(def, this.ghost.gx, this.ghost.gy, next);
  }

  /** 幽灵预览绘制项（占地格 + 建筑/装饰 + 入口箭头 + 正字匾额占位） */
  ghostItems(): GhostItem[] {
    const g = this.ghost;
    if (!g) return [];
    const out: GhostItem[] = [];
    const ok = g.validation.ok;
    const tint = ok ? 0x8fe3a1 : 0xf07d6a;
    for (const c of g.validation.cells) {
      const p = tileToWorld(c.gx + 0.5, c.gy + 0.5);
      out.push({
        sprite: 'ghost-tile',
        x: p.x,
        y: p.y,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: 0.34,
        tint,
        hasTint: true,
        blend: 'normal',
      });
    }
    if (g.kind === 'decor') {
      const def = findDecorDef(g.defId)!;
      const art = decorArtOf(def.id);
      const c = tileToWorld(g.gx + (g.fw - 1) / 2, g.gy + (g.fh - 1) / 2);
      out.push({
        sprite: `deco-${def.id}`,
        x: c.x,
        y: c.y,
        scaleX: 1,
        scaleY: 1,
        rotation: (g.microDeg * Math.PI) / 180,
        alpha: 0.72,
        tint,
        hasTint: true,
        blend: 'normal',
        ax: art?.ax,
        ay: art?.ay,
      });
      return out;
    }
    const def = findBuildDef(g.defId)!;
    const o = g.orientation;
    const c = tileToWorld(g.gx + (g.fw - 1) / 2, g.gy + (g.fh - 1) / 2);
    const art = buildingPropArt(def, o);
    out.push({
      sprite: art.sprite,
      x: c.x,
      y: c.y,
      scaleX: spriteScaleX(o),
      scaleY: 1,
      rotation: 0,
      alpha: 0.58,
      tint: ok ? 0xffffff : 0xffb3a6,
      hasTint: !ok,
      blend: 'normal',
      ax: art.ax,
      ay: art.ay,
    });
    // 匾额/竖幌层：独立精灵、flipX 恒为 1，位置按 per-state 锚点重算
    if (art.signSprite) {
      out.push({
        sprite: art.signSprite,
        x: c.x + (art.signDx ?? 0),
        y: c.y + (art.signDy ?? 0),
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: 0.8,
        tint: ok ? 0xffffff : 0xffb3a6,
        hasTint: !ok,
        blend: 'normal',
      });
    }
    // 入口箭头
    const e = g.validation.entrance;
    const ec = tileToWorld(e.gx + 0.5, e.gy + 0.5);
    out.push({
      sprite: 'arrow',
      x: ec.x,
      y: ec.y,
      scaleX: 1,
      scaleY: 1,
      rotation: arrowRotation(def.entrance),
      alpha: 0.9,
      tint: g.validation.warning ? 0xffc46a : 0x8fe3a1,
      hasTint: true,
      blend: 'normal',
    });
    return out;
  }

  /** 确认建造。needsConfirm 时需 force=true（UI 的「仍然建造」）。 */
  confirm(now = Date.now(), force = false): { ok: boolean; reason: string; needsConfirm: boolean; placement: Placement | null } {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const g = this.ghost;
    if (!g) return { ok: false, reason: '未选择建造项', needsConfirm: false, placement: null };
    const v = g.validation;
    if (!v.ok) return { ok: false, reason: v.reason, needsConfirm: false, placement: null };
    if (v.needsConfirm && !force) {
      return { ok: false, reason: '稀有材料不足，需要确认', needsConfirm: true, placement: null };
    }
    const def = g.kind === 'decor' ? null : findBuildDef(g.defId);
    const decor = g.kind === 'decor' ? findDecorDef(g.defId) : null;
    if (!decor) {
      const count = this.initialProps.length + this.placements.filter((p) => p.kind !== 'decor').length;
      if (count >= LIMITS.maxOnscreenBuildings) {
        return { ok: false, reason: `建筑上限 ${LIMITS.maxOnscreenBuildings} 栋`, needsConfirm: false, placement: null };
      }
    }
    const cost = def ? def.cost : decor!.cost;
    // §6.5.2：铜钱不足是阻断项，force 也不能绕过；confirm 前再校验一次，避免幽灵预览过期
    if (this.economyState.coin < costCoin(cost)) {
      return {
        ok: false,
        reason: `铜钱不足（需 ${costCoin(cost)}）`,
        needsConfirm: false,
        placement: null,
      };
    }
    const kind: Placement['kind'] = decor ? 'decor' : def!.bridge ? 'infra' : 'building';
    const buildMs = def ? def.buildMs : 0;
    const placement: Placement = {
      id: `p-${this.seq}`,
      seq: this.seq,
      defId: g.defId,
      kind,
      fx: g.fx,
      fy: g.fy,
      fw: g.fw,
      fh: g.fh,
      gx: g.gx,
      gy: g.gy,
      dir: g.orientation.dir,
      mirror: g.orientation.mirror,
      microDeg: g.microDeg,
      cost: { ...cost },
      placedAt: now,
      endsAt: now + buildMs,
      completedAt: buildMs <= 0 ? now : null,
      state: buildMs <= 0 ? 'done' : 'constructing',
    };
    this.seq += 1;
    this.spend(cost);
    this.placements.push(placement);
    this.markOccupied(placement.fx, placement.fy, placement.fw, placement.fh, placement.id);
    this.history.push(placement);
    if (this.history.length > UNDO_HISTORY) this.history.shift();
    if (placement.kind === 'decor') this.recomputeNear(placement.gx, placement.gy);
    this.lastMessage = `已放置 ${decor ? decor.label : def!.label}`;
    this.ghost = null;
    this.lastPlaceMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return { ok: true, reason: '', needsConfirm: false, placement };
  }

  /** 离线/在线施工计时：按真实时间到点完工 */
  tick(now = Date.now()): number {
    let changed = 0;
    for (const p of this.placements) {
      if (p.state === 'constructing' && now >= p.endsAt) {
        p.state = 'done';
        p.completedAt = p.endsAt;
        changed += 1;
      }
    }
    return changed;
  }

  undo(now = Date.now()): UndoResult {
    const p = this.history.pop();
    if (!p) return { ok: false, label: '', rate: 0, refund: emptyCost(), reason: '没有可撤销的操作' };
    this.unmarkOccupied(p.fx, p.fy, p.fw, p.fh);
    const idx = this.placements.findIndex((x) => x.id === p.id);
    if (idx >= 0) this.placements.splice(idx, 1);
    let rate = 0.5;
    let reason = '超时拆解退 50%';
    if (p.state === 'constructing') {
      rate = 1;
      reason = '施工中撤销退 100%';
    } else if (p.completedAt !== null && now - p.completedAt <= UNDO_WINDOW_MS) {
      rate = 0.8;
      reason = '完工 15s 内撤销退 80%';
    }
    const refund = scaleCost(p.cost, rate);
    this.resources.wood += refund.wood;
    this.resources.stone += refund.stone;
    this.resources.rare += refund.rare;
    this.economyState.coin += costCoin(refund);
    if (p.kind === 'decor') this.recomputeNear(p.gx, p.gy);
    this.lastMessage = `${reason}（${p.defId}）`;
    return { ok: true, label: p.defId, rate, refund, reason };
  }

  /** 从存档恢复：重建占用与景致分，施工中的 endsAt 保留，tick() 可离线完工 */
  restore(
    placements: readonly Placement[],
    resources?: BuildResources,
    economy?: BuildEconomy,
  ): void {
    this.placements = [];
    this.history = [];
    this.occupied.clear();
    for (const p of this.initialProps) this.markOccupied(p.fx, p.fy, p.fw, p.fh, `init-${p.id}`);
    this.seq = 1;
    for (const raw of placements) {
      const p: Placement = { ...raw, cost: { ...raw.cost } };
      this.placements.push(p);
      this.markOccupied(p.fx, p.fy, p.fw, p.fh, p.id);
      this.seq = Math.max(this.seq, p.seq + 1);
    }
    if (resources) this.resources = { ...resources };
    // §6.5.4：旧档没有 economy 时按 coin=0 / reputation=20 兜底，不覆盖已有建造数据
    if (economy) this.economyState = { ...economy };
    this.decorScores.clear();
    this.recomputeNear(14, 14, 999);
  }

  /** 当前场景全部 prop：初始演示建筑 + 建造/景致 */
  allProps(): PropData[] {
    return [...this.initialProps, ...this.placedProps()].sort(
      (a, b) => a.depth - b.depth || a.gx - b.gx,
    );
  }

  placedProps(): PropData[] {
    const out: PropData[] = [];
    for (const p of this.placements) {
      if (p.kind === 'decor') {
        const def = findDecorDef(p.defId);
        if (!def) continue;
        const art = decorArtOf(def.id);
        const cx = p.fx + (def.fw - 1) / 2;
        const cy = p.fy + (def.fh - 1) / 2;
        out.push({
          id: 10000 + p.seq,
          gx: cx,
          gy: cy,
          fx: p.fx,
          fy: p.fy,
          fw: p.fw,
          fh: p.fh,
          discern: null,
          variant: 0,
          sprite: `deco-${def.id}`,
          w: def.w,
          h: def.h,
          depth: tileDepth(cx, cy) + 0.5,
          kind: 'decor',
          label: def.label,
          rotation: (p.microDeg * Math.PI) / 180,
          flipX: false,
          alpha: 1,
          overhangPx: def.overhangPx,
          decorGroup: def.pack,
          sourceId: p.id,
          ax: art?.ax,
          ay: art?.ay,
        });
        continue;
      }
      const def = findBuildDef(p.defId);
      if (!def) continue;
      const o: Orientation = { dir: p.dir, mirror: p.mirror };
      const art = buildingPropArt(def, o);
      const cx = p.fx + (p.fw - 1) / 2;
      const cy = p.fy + (p.fh - 1) / 2;
      out.push({
        id: 10000 + p.seq,
        gx: cx,
        gy: cy,
        fx: p.fx,
        fy: p.fy,
        fw: p.fw,
        fh: p.fh,
        discern: def.fw === 3 && def.fh === 3 ? '3x3' : def.fw === 3 && def.fh === 1 ? '3x1' : null,
        variant: 0,
        sprite: art.sprite,
        w: art.w,
        h: art.h,
        depth: tileDepth(cx, cy) + 1,
        kind: def.bridge ? 'infra' : 'building',
        label: def.label,
        rotation: 0,
        flipX: p.mirror,
        alpha: p.state === 'done' ? 1 : 0.55,
        overhangPx: def.overhangPx,
        sourceId: p.id,
        ax: art.ax,
        ay: art.ay,
        signSprite: art.signSprite,
        signDx: art.signDx,
        signDy: art.signDy,
      });
    }
    return out;
  }

  snapshot(): BuildSnapshot {
    return {
      resources: this.resourceState,
      economy: this.economy,
      packs: [...this.packs],
      placements: this.placements.map((p) => ({ ...p, cost: { ...p.cost } })),
      environment: this.environment,
      undoSteps: this.history.length,
      ghost: this.ghost,
      lastPlaceMs: this.lastPlaceMs,
      lastMessage: this.lastMessage,
    };
  }

  /** 60 建筑压力场景：跳过材料/校验，铺 1×1 灯台/石灯到 60 栋，仅用于性能采样 */
  stressFill(total = 60, now = Date.now()): number {
    const currentBuildings = this.placements.filter((p) => p.kind !== 'decor').length;
    const target = Math.max(0, total - this.initialProps.length - currentBuildings);
    let added = 0;
    for (let gy = 0; gy < 30 && added < target; gy += 1) {
      for (let gx = 0; gx < 30 && added < target; gx += 1) {
        if (this.occupied.has(cellKey(gx, gy))) continue;
        const p: Placement = {
          id: `s-${this.seq}`,
          seq: this.seq,
          defId: added % 2 === 0 ? 'lamp' : 'lantern',
          kind: 'building',
          fx: gx,
          fy: gy,
          fw: 1,
          fh: 1,
          gx,
          gy,
          dir: 0,
          mirror: added % 2 === 0,
          microDeg: 0,
          cost: emptyCost(),
          placedAt: now,
          endsAt: now,
          completedAt: now,
          state: 'done',
        };
        this.seq += 1;
        this.placements.push(p);
        this.markOccupied(gx, gy, 1, 1, p.id);
        added += 1;
      }
    }
    return added;
  }

  // ------------------------------------------------------------- 内部

  private centerCell(): { gx: number; gy: number } {
    return { gx: 14, gy: 14 };
  }

  private setGhostBuilding(
    def: BuildDef,
    o: Orientation,
    fxIn: number,
    fyIn: number,
    microDeg: number,
    fp = footprintOf(def, o),
  ): GhostState {
    const fx = Math.round(fxIn);
    const fy = Math.round(fyIn);
    const g: GhostState = {
      kind: 'building',
      defId: def.id,
      orientation: o,
      microDeg,
      gx: fx,
      gy: fy,
      fx,
      fy,
      fw: fp.fw,
      fh: fp.fh,
      validation: this.validate(def, o, fx, fy, fp, null),
    };
    this.ghost = g;
    return g;
  }

  private setGhostDecor(def: DecorDef, gx: number, gy: number, microDeg: number): GhostState {
    const fx = Math.floor(gx);
    const fy = Math.floor(gy);
    const g: GhostState = {
      kind: 'decor',
      defId: def.id,
      orientation: defaultOrientation(),
      microDeg,
      gx,
      gy,
      fx,
      fy,
      fw: def.fw,
      fh: def.fh,
      validation: this.validateDecor(def, fx, fy),
    };
    this.ghost = g;
    return g;
  }

  private cellsOf(fx: number, fy: number, fw: number, fh: number): Array<{ gx: number; gy: number }> {
    const out: Array<{ gx: number; gy: number }> = [];
    for (let dy = 0; dy < fh; dy += 1) {
      for (let dx = 0; dx < fw; dx += 1) out.push({ gx: fx + dx, gy: fy + dy });
    }
    return out;
  }

  private validate(
    def: BuildDef,
    o: Orientation,
    fx: number,
    fy: number,
    fp: { fw: number; fh: number },
    _unused: null,
  ): ValidationResult {
    const cells = this.cellsOf(fx, fy, fp.fw, fp.fh);
    const entrance = entranceCell(def, o, fx, fy);
    const checks: CheckItem[] = [];

    const boundsOk = cells.every((c) => c.gx >= 0 && c.gy >= 0 && c.gx < 30 && c.gy < 30);
    checks.push({
      id: 'bounds',
      ok: boundsOk,
      reason: boundsOk ? '' : '超出地图或未解锁区域',
      warning: false,
    });

    const overlap = cells.some((c) => this.occupied.has(cellKey(c.gx, c.gy)));
    checks.push({
      id: 'overlap',
      ok: !overlap,
      reason: overlap ? '与已有建筑/景致重叠' : '',
      warning: false,
    });

    const onWater = cells.some((c) => this.water.has(cellKey(c.gx, c.gy)));
    const waterOk = !(def.production && onWater);
    checks.push({
      id: 'water',
      ok: waterOk,
      reason: waterOk ? '' : '生产类建筑不能压水',
      warning: false,
    });

    const bridgeOk = def.bridge ? this.bridgeEndsLand(def, o, fx, fy, fp) : true;
    checks.push({
      id: 'bridge',
      ok: bridgeOk,
      reason: bridgeOk ? '' : '桥两端必须接陆地',
      warning: false,
    });

    const entranceOk = this.road.has(cellKey(entrance.gx, entrance.gy));
    checks.push({
      id: 'entrance',
      ok: true,
      reason: entranceOk ? '' : '入口未连路（仅提示，不阻止建造）',
      warning: !entranceOk,
    });

    const woodEnough = this.resources.wood >= def.cost.wood;
    const stoneEnough = this.resources.stone >= def.cost.stone;
    const rareEnough = this.resources.rare >= def.cost.rare;
    const coinEnough = this.economyState.coin >= costCoin(def.cost);
    const materialsOk = woodEnough && stoneEnough && coinEnough;
    checks.push({
      id: 'materials',
      ok: materialsOk,
      reason: materialsOk
        ? ''
        : !woodEnough || !stoneEnough
          ? '木材/石料不足'
          : `铜钱不足（需 ${costCoin(def.cost)}）`,
      warning: false,
    });

    const failedAt = checks.findIndex((c) => !c.ok);
    // G-01：路线警告只在不阻断时追加，排在校验顺序之后，不改变 failedAt
    if (failedAt === -1 && this.routeGuard?.wouldBlock(cells, def.id)) {
      checks.push({ id: 'route', ok: true, warning: true, reason: '会挡住客人去路' });
    }
    const warning = joinWarnings(checks);
    return {
      ok: failedAt === -1,
      checks,
      reason: failedAt === -1 ? '' : checks[failedAt].reason,
      warning,
      needsConfirm: failedAt === -1 && !rareEnough,
      failedAt,
      cells,
      entrance,
    };
  }

  private validateDecor(def: DecorDef, fx: number, fy: number): ValidationResult {
    const cells = this.cellsOf(fx, fy, def.fw, def.fh);
    const boundsOk = cells.every((c) => c.gx >= 0 && c.gy >= 0 && c.gx < 30 && c.gy < 30);
    const overlap = cells.some((c) => this.occupied.has(cellKey(c.gx, c.gy)));
    const checks: CheckItem[] = [
      {
        id: 'bounds',
        ok: boundsOk,
        reason: boundsOk ? '' : '超出地图或未解锁区域',
        warning: false,
      },
      { id: 'overlap', ok: !overlap, reason: overlap ? '该格已被占用' : '', warning: false },
      { id: 'water', ok: true, reason: '', warning: false },
      { id: 'bridge', ok: true, reason: '', warning: false },
      { id: 'entrance', ok: true, reason: '', warning: false },
      {
        id: 'materials',
        ok:
          this.resources.wood >= def.cost.wood &&
          this.resources.stone >= def.cost.stone &&
          this.economyState.coin >= costCoin(def.cost),
        reason:
          this.resources.wood >= def.cost.wood && this.resources.stone >= def.cost.stone
            ? this.economyState.coin >= costCoin(def.cost)
              ? ''
              : `铜钱不足（需 ${costCoin(def.cost)}）`
            : '木材/石料不足',
        warning: false,
      },
    ];
    const failedAt = checks.findIndex((c) => !c.ok);
    if (failedAt === -1 && this.routeGuard?.wouldBlock(cells, def.id)) {
      checks.push({ id: 'route', ok: true, warning: true, reason: '会挡住客人去路' });
    }
    return {
      ok: failedAt === -1,
      checks,
      reason: failedAt === -1 ? '' : checks[failedAt].reason,
      warning: joinWarnings(checks),
      needsConfirm: failedAt === -1 && this.resources.rare < def.cost.rare,
      failedAt,
      cells,
      entrance: { gx: fx + Math.floor(def.fw / 2), gy: fy + def.fh },
    };
  }

  /** 桥的两端：沿 footprint 长边外扩一格，必须在地图内、解锁且非水 */
  private bridgeEndsLand(
    def: BuildDef,
    o: Orientation,
    fx: number,
    fy: number,
    fp: { fw: number; fh: number },
  ): boolean {
    void def;
    const vertical = !def.rotateFootprint || o.dir === 0;
    const ends = vertical
      ? [
          { gx: fx, gy: fy - 1 },
          { gx: fx, gy: fy + fp.fh },
        ]
      : [
          { gx: fx - 1, gy: fy },
          { gx: fx + fp.fw, gy: fy },
        ];
    return ends.every(
      (c) =>
        c.gx >= 0 &&
        c.gy >= 0 &&
        c.gx < 30 &&
        c.gy < 30 &&
        !this.water.has(cellKey(c.gx, c.gy)),
    );
  }

  private spend(cost: BuildCost): void {
    this.resources.wood = Math.max(0, this.resources.wood - cost.wood);
    this.resources.stone = Math.max(0, this.resources.stone - cost.stone);
    this.resources.rare = Math.max(0, this.resources.rare - cost.rare);
    // 铜钱为阻断项：校验已保证足够；这里仍夹到 0，任何路径都不出现负铜钱
    this.economyState.coin = Math.max(0, this.economyState.coin - costCoin(cost));
  }

  private markOccupied(fx: number, fy: number, fw: number, fh: number, id: string): void {
    for (let dy = 0; dy < fh; dy += 1) {
      for (let dx = 0; dx < fw; dx += 1) this.occupied.set(cellKey(fx + dx, fy + dy), id);
    }
  }

  private unmarkOccupied(fx: number, fy: number, fw: number, fh: number): void {
    for (let dy = 0; dy < fh; dy += 1) {
      for (let dx = 0; dx < fw; dx += 1) this.occupied.delete(cellKey(fx + dx, fy + dy));
    }
  }

  /** 增量判定：只重算受影响格 +2 邻域内的景致（2×2 占地取中心，半径放宽到 3） */
  private recomputeNear(gx: number, gy: number, radius = 3): void {
    let ya = 0;
    let qu = 0;
    let feng = 0;
    const decors = this.placements.filter((p) => p.kind === 'decor');
    for (const p of decors) {
      if (Math.max(Math.abs(p.gx - gx), Math.abs(p.gy - gy)) <= radius) {
        this.decorScores.set(p.id, this.scoreDecor(p, decors));
      }
    }
    for (const p of decors) {
      const s = this.decorScores.get(p.id) ?? this.scoreDecor(p, decors);
      this.decorScores.set(p.id, s);
      ya += s.ya;
      qu += s.qu;
      feng += s.feng;
    }
    this.env = {
      ya: round3(ya),
      qu: round3(qu),
      feng: round3(feng),
      e: round3(ENV_WEIGHTS.ya * ya + ENV_WEIGHTS.qu * qu + ENV_WEIGHTS.feng * feng),
    };
  }

  /** 景致占格集合（2×2 套系按 fx/fy 展开） */
  private decorCells(p: Placement): Array<{ gx: number; gy: number }> {
    const def = findDecorDef(p.defId);
    const fw = def?.fw ?? 1;
    const fh = def?.fh ?? 1;
    return this.cellsOf(p.fx, p.fy, fw, fh);
  }

  /** 同套系正交连通簇内、序号更小的数量决定系数：1.0/0.6/0.36/0.2 */
  private scoreDecor(p: Placement, all: readonly Placement[]): DecorScore {
    const def = findDecorDef(p.defId);
    if (!def) return { ya: 0, qu: 0, feng: 0, mult: 1 };
    const same = all.filter((q) => {
      if (q.kind !== 'decor') return false;
      const qd = findDecorDef(q.defId);
      return qd?.set === def.set;
    });
    // 正交连通簇：沿上下左右把同套系连成一片（2×2 占地按格集合判定接触）。
    const seen = new Set<string>([p.id]);
    const queue: Placement[] = [p];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      const curCells = this.decorCells(cur);
      for (const q of same) {
        if (seen.has(q.id)) continue;
        if (cellsTouch(curCells, this.decorCells(q))) {
          seen.add(q.id);
          queue.push(q);
        }
      }
    }
    let prior = 0;
    for (const q of same) {
      if (q.id === p.id) continue;
      if (!seen.has(q.id)) continue;
      if (q.seq < p.seq) prior += 1;
    }
    const mult = REPEAT_DECAY[Math.min(prior, REPEAT_DECAY.length - 1)];
    return {
      ya: def.base.ya * mult,
      qu: def.base.qu * mult,
      feng: def.base.feng * mult,
      mult,
    };
  }
}

/** 两个占格集合是否存在正交相邻的一对格子 */
function cellsTouch(
  a: readonly { gx: number; gy: number }[],
  b: readonly { gx: number; gy: number }[],
): boolean {
  for (const p of a) {
    for (const q of b) {
      if (Math.abs(p.gx - q.gx) + Math.abs(p.gy - q.gy) === 1) return true;
    }
  }
  return false;
}

function arrowRotation(side: BuildDef['entrance']): number {
  if (side === 'north') return Math.PI;
  if (side === 'east') return -Math.PI / 2;
  if (side === 'west') return Math.PI / 2;
  return 0;
}

/** 多条只提示不阻断的警告合并成一行（去重、保持校验顺序） */
function joinWarnings(checks: readonly CheckItem[]): string | null {
  const out: string[] = [];
  for (const c of checks) {
    if (c.warning && !out.includes(c.reason)) out.push(c.reason);
  }
  return out.length > 0 ? out.join('；') : null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export type { BuildDef, DecorDef, DecorSetId };
