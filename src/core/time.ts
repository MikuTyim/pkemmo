import { DAY_BOUNDARY_HOUR } from './constants.ts';

/** P-11 §1：时区固定 Asia/Shanghai（UTC+8），不读设备时区 */
const SHANGHAI_OFFSET_MINUTES = 8 * 60;

/**
 * 以北京时间 06:00 为界的逻辑日期键。
 * 用 UTC 存取偏移后的时刻，三时区下同一 `ts` 得到同一 `dayKey`（A2-G1-05）。
 */
export function dayKey(ts: number): string {
  const d = new Date(ts + (SHANGHAI_OFFSET_MINUTES - DAY_BOUNDARY_HOUR * 60) * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 下一个逻辑日 06:00（北京时间）的时间戳：兽客停留到此刻为止 */
export function nextDayStart(ts: number): number {
  const shifted = ts + (SHANGHAI_OFFSET_MINUTES - DAY_BOUNDARY_HOUR * 60) * 60 * 1000;
  const day = Math.floor(shifted / 86_400_000);
  return (day + 1) * 86_400_000 - (SHANGHAI_OFFSET_MINUTES - DAY_BOUNDARY_HOUR * 60) * 60 * 1000;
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

/** 2026-12-18 → 12月18日 */
export function formatDayLabel(key: string): string {
  const parts = key.split('-');
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(month) || !Number.isFinite(day)) return key;
  return `${month}月${day}日`;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** 2026-12-18 → 周五 */
export function weekdayLabel(key: string): string {
  const parts = key.split('-');
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(month) || !Number.isFinite(day)) return '';
  const date = new Date(`${key}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '' : WEEKDAYS[date.getDay()];
}

/** 第 N 天：createdAt 与当前逻辑日相差的天数 + 1 */
export function dayIndex(createdAt: number, now: number): number {
  const start = dayKey(createdAt).split('-').map(Number);
  const today = dayKey(now).split('-').map(Number);
  const startAt = Date.UTC(start[0], start[1] - 1, start[2]);
  const todayAt = Date.UTC(today[0], today[1] - 1, today[2]);
  const diff = Math.round((todayAt - startAt) / 86_400_000);
  return Math.max(1, diff + 1);
}

/** 当前时段：用于小院提示语轮换 */
export function periodOf(ts: number): 'morning' | 'day' | 'dusk' | 'night' {
  const hour = new Date(ts).getHours();
  if (hour >= 6 && hour < 10) return 'morning';
  if (hour >= 10 && hour < 16) return 'day';
  if (hour >= 16 && hour < 20) return 'dusk';
  return 'night';
}
