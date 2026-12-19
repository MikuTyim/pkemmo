/** G14 共处时刻：单槽调度、4 类互动与 cozy 计次（服务端唯一来源） */
import { FURNITURE_CATALOG } from '../data/content.ts';
import type { SaveData } from './save.ts';

export type ShowcaseSlot = 'morning' | 'visitor' | 'cozy' | 'idle';
export type CozyKind = 'climb' | 'reflect' | 'yield' | 'leaves' | 'stand';

export interface CozyScene {
  kind: CozyKind;
  furnitureId: string;
  seatY: number | null;
  scaleY: number;
  alpha: number;
  leaves: number;
}

/** 每 2–4 分钟一次，单次 ≤2.5 s，每日 ≤12 次，同件每日 1 次 */
export const COZY_INTERVAL_MS = 150_000;
export const COZY_HOLD_MS = 2500;
export const COZY_PER_DAY = 12;

/** 互动件：爬摇椅／照影／让暖位／推落叶 */
const ACTIONS: Record<string, CozyKind> = {
  'FU-01': 'leaves',
  'FU-02': 'climb',
  'FU-08': 'yield',
  'FU-18': 'reflect',
};

/** 单槽优先级：morning > visitor > cozy > idle，同一 tick 只出一个 */
export function showcaseSlot(morning: boolean, visitor: boolean, cozy: boolean): ShowcaseSlot {
  return morning ? 'morning' : visitor ? 'visitor' : cozy ? 'cozy' : 'idle';
}

function seatY(id: string): number | null {
  return FURNITURE_CATALOG.find((row) => row.id === id)?.seatY ?? null;
}

function scene(kind: CozyKind, id: string): CozyScene {
  const y = kind === 'climb' ? seatY(id) : null;
  return {
    kind: kind === 'climb' && y === null ? 'stand' : kind,
    furnitureId: id,
    seatY: y,
    scaleY: kind === 'reflect' ? -0.55 : 1,
    alpha: kind === 'reflect' ? 0.18 : 1,
    leaves: kind === 'leaves' ? 2 : 0,
  };
}

/** 舞台：placed 最近 3 件 ∩ 互动件；空则最近 1 件通用动作；空院退 self */
export function cozyScene(data: SaveData, visitor: boolean): CozyScene | null {
  const used = data.cozy;
  const today = data.dayKey;
  if (Object.values(used).filter((day) => day === today).length >= COZY_PER_DAY) return null;
  const placed = data.homestead.placed;
  const recent = placed.slice(-3);
  for (let i = recent.length - 1; i >= 0; i--) {
    const id = recent[i].furnitureId;
    const kind = ACTIONS[id];
    if (!kind || used[id] === today || (kind === 'yield' && !visitor)) continue;
    return scene(kind, id);
  }
  const last = placed.length ? placed[placed.length - 1].furnitureId : '';
  return last && used[last] === today ? null : scene('stand', last);
}

/** 写入 cozy：同件每日 1 次；键来自 24 件 catalog，天然 ≤24 */
export function commitCozy(data: SaveData, next: CozyScene): boolean {
  const id = next.furnitureId;
  if (!id) return false;
  data.cozy[id] = data.dayKey;
  return true;
}

/** 200ms 心跳：保持单槽；locked 期间不写不播 */
export class Showcase {
  slot: ShowcaseSlot = 'idle';
  scene: CozyScene | null = null;
  private until = 0;
  private last = 0;

  beat(data: SaveData, now: number, visitor: boolean, morning = false, locked = false): boolean {
    if (locked) {
      this.slot = 'idle';
      this.scene = null;
      return false;
    }
    if (now < this.until) return false;
    this.scene = null;
    this.slot = showcaseSlot(morning, visitor, false);
    if (this.slot !== 'idle') return false;
    if (!this.last) {
      this.last = now;
      return false;
    }
    if (now - this.last < COZY_INTERVAL_MS) return false;
    const next = cozyScene(data, visitor);
    if (!next) return false;
    this.last = now;
    this.until = now + COZY_HOLD_MS;
    this.slot = 'cozy';
    this.scene = next;
    commitCozy(data, next);
    return true;
  }
}
