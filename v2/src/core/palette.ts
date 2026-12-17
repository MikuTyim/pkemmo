// 昼夜三态调色与插值。纯数值，不依赖 DOM。

import type { TimeOfDay } from './types.ts';
import { TIME_OF_DAY_ORDER } from './types.ts';

export interface Palette {
  /** 天空渐变的上下端颜色 0xRRGGBB */
  skyTop: number;
  skyBottom: number;
  /** 全屏乘算环境色（压暗 / 暖化） */
  ambientColor: number;
  ambientAlpha: number;
  /** 全屏加算光晕（晨光 / 夜蓝） */
  glowColor: number;
  glowAlpha: number;
  /** 角色轮廓光 tint */
  rimLight: number;
  rimAlpha: number;
  /** 角色脚下投影不透明度 */
  shadowAlpha: number;
}

export const PALETTES: Record<TimeOfDay, Palette> = {
  dawn: {
    skyTop: 0x2f3b52,
    skyBottom: 0xf6d3ae,
    ambientColor: 0xffe3c4,
    ambientAlpha: 0.1,
    glowColor: 0xffc06a,
    glowAlpha: 0.16,
    rimLight: 0xffd39a,
    rimAlpha: 0.42,
    shadowAlpha: 0.16,
  },
  day: {
    skyTop: 0x9fcfe0,
    skyBottom: 0xe9f2e2,
    ambientColor: 0xffffff,
    ambientAlpha: 0,
    glowColor: 0xfff4d2,
    glowAlpha: 0.05,
    rimLight: 0xfff3cf,
    rimAlpha: 0.16,
    shadowAlpha: 0.2,
  },
  night: {
    skyTop: 0x0d1524,
    skyBottom: 0x2b3a57,
    ambientColor: 0x44557c,
    ambientAlpha: 0.72,
    glowColor: 0x6f9fe0,
    glowAlpha: 0.14,
    rimLight: 0x9fc6ff,
    rimAlpha: 0.6,
    shadowAlpha: 0.3,
  },
};

/** 一次昼夜切换的插值状态 */
export interface TimeState {
  from: TimeOfDay;
  to: TimeOfDay;
  /** 0→1，1 表示切换完成 */
  mix: number;
  /** 本次切换的起始时间戳（ms） */
  startedAt: number;
  durationMs: number;
}

export function createTimeState(tod: TimeOfDay, now: number): TimeState {
  return { from: tod, to: tod, mix: 1, startedAt: now, durationMs: 0 };
}

/** 采样当前调色板（state.mix 由 UI/基准驱动更新） */
export function samplePalette(state: TimeState): Palette {
  if (state.mix >= 1 || state.from === state.to || state.durationMs <= 0) {
    return PALETTES[state.to];
  }
  const mix = clamp01(state.mix);
  return lerpPalette(PALETTES[state.from], PALETTES[state.to], smoothstep(mix));
}

export function timeStateProgress(state: TimeState, now: number): number {
  if (state.durationMs <= 0) return 1;
  return clamp01((now - state.startedAt) / state.durationMs);
}

export function lerpPalette(a: Palette, b: Palette, t: number): Palette {
  return {
    skyTop: lerpColor(a.skyTop, b.skyTop, t),
    skyBottom: lerpColor(a.skyBottom, b.skyBottom, t),
    ambientColor: lerpColor(a.ambientColor, b.ambientColor, t),
    ambientAlpha: lerpNum(a.ambientAlpha, b.ambientAlpha, t),
    glowColor: lerpColor(a.glowColor, b.glowColor, t),
    glowAlpha: lerpNum(a.glowAlpha, b.glowAlpha, t),
    rimLight: lerpColor(a.rimLight, b.rimLight, t),
    rimAlpha: lerpNum(a.rimAlpha, b.rimAlpha, t),
    shadowAlpha: lerpNum(a.shadowAlpha, b.shadowAlpha, t),
  };
}

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(lerpNum(ar, br, t));
  const g = Math.round(lerpNum(ag, bg, t));
  const bl = Math.round(lerpNum(ab, bb, t));
  return (r << 16) | (g << 8) | bl;
}

/** 把颜色按固定步长量化，供 Canvas 2D 的 tint 缓存复用 */
export function quantizeColor(color: number, step = 16): number {
  const q = (v: number) => Math.min(255, Math.round(v / step) * step);
  const r = q((color >> 16) & 0xff);
  const g = q((color >> 8) & 0xff);
  const b = q(color & 0xff);
  return (r << 16) | (g << 8) | b;
}

export function colorToCss(color: number): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgb(${r},${g},${b})`;
}

export function nextTimeOfDay(tod: TimeOfDay): TimeOfDay {
  const i = TIME_OF_DAY_ORDER.indexOf(tod);
  return TIME_OF_DAY_ORDER[(i + 1) % TIME_OF_DAY_ORDER.length];
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}
