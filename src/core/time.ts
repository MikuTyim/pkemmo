import { DAY_BOUNDARY_HOUR } from './constants';

/** 以本地 06:00 为界的逻辑日期键 */
export function dayKey(ts: number): string {
  const d = new Date(ts - DAY_BOUNDARY_HOUR * 3600 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 秒级剩余，向上取整，用于冷却展示 */
export function cooldownSeconds(remainMs: number): number {
  return Math.max(0, Math.ceil(remainMs / 1000));
}

export function formatTimer(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
