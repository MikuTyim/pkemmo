import {
  AP_MAX,
  FULLNESS_DAILY,
  FULLNESS_MAX,
  SAVE_KEY,
  SAVE_VERSION,
  SETTINGS_KEY,
  type SpeciesId,
} from './constants';
import type { Appearance } from './rng';
import { dayKey } from './time';

export type ActionId = 'study' | 'play' | 'feed';

export interface Stats {
  vigor: number;
  wit: number;
  bond: number;
}

export interface SaveData {
  version: number;
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  level: number;
  exp: number;
  stats: Stats;
  mood: number;
  ap: number;
  fullness: number;
  feedCount: number;
  dailyExp: number;
  goalClaimed: boolean;
  goalPicked: string | null;
  collection: string[];
  cooldowns: Record<ActionId, number>;
  dayKey: string;
  lastSeenAt: number;
  createdAt: number;
}

export interface Settings {
  volume: number;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function newSave(input: {
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  stats: Stats;
  now: number;
}): SaveData {
  return {
    version: SAVE_VERSION,
    name: input.name,
    species: input.species,
    colorIndex: input.colorIndex,
    appearance: input.appearance,
    level: 1,
    exp: 0,
    stats: { ...input.stats },
    mood: 60,
    ap: AP_MAX,
    fullness: FULLNESS_DAILY,
    feedCount: 0,
    dailyExp: 0,
    goalClaimed: false,
    goalPicked: null,
    collection: [],
    cooldowns: { study: 0, play: 0, feed: 0 },
    dayKey: dayKey(input.now),
    lastSeenAt: input.now,
    createdAt: input.now,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** 读取存档并对缺项做兼容补全 */
export function loadSave(): SaveData | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const p = parsed;
  if (
    typeof p.name !== 'string' ||
    (p.species !== 'bud' && p.species !== 'crystal' && p.species !== 'tide') ||
    typeof p.level !== 'number' ||
    typeof p.exp !== 'number' ||
    !isRecord(p.stats) ||
    !isRecord(p.appearance)
  ) {
    return null;
  }
  const cooldowns = isRecord(p.cooldowns) ? p.cooldowns : {};
  const data: SaveData = {
    version: SAVE_VERSION,
    name: p.name,
    species: p.species,
    colorIndex: typeof p.colorIndex === 'number' ? p.colorIndex : 0,
    appearance: {
      crown: Number(p.appearance.crown) || 0,
      back: Number(p.appearance.back) || 0,
      pattern: Number(p.appearance.pattern) || 0,
      eyes: Number(p.appearance.eyes) || 0,
      seed: Number(p.appearance.seed) || 1,
    },
    level: clamp(Math.round(p.level), 1, 10),
    exp: Math.max(0, Math.round(p.exp)),
    stats: {
      vigor: clamp(Number(p.stats.vigor) || 0, 0, 1000),
      wit: clamp(Number(p.stats.wit) || 0, 0, 1000),
      bond: clamp(Number(p.stats.bond) || 0, 0, 1000),
    },
    mood: clamp(Number(p.mood) || 0, 0, 100),
    ap: clamp(Number(p.ap) || 0, 0, AP_MAX),
    fullness: clamp(Number(p.fullness) || 0, 0, FULLNESS_MAX),
    feedCount: clamp(Number(p.feedCount) || 0, 0, 3),
    dailyExp: clamp(Number(p.dailyExp) || 0, 0, 180),
    goalClaimed: p.goalClaimed === true,
    goalPicked: typeof p.goalPicked === 'string' ? p.goalPicked : null,
    collection: Array.isArray(p.collection)
      ? p.collection.filter((x): x is string => typeof x === 'string')
      : [],
    cooldowns: {
      study: Number(cooldowns.study) || 0,
      play: Number(cooldowns.play) || 0,
      feed: Number(cooldowns.feed) || 0,
    },
    dayKey: typeof p.dayKey === 'string' ? p.dayKey : dayKey(Date.now()),
    lastSeenAt: typeof p.lastSeenAt === 'number' ? p.lastSeenAt : Date.now(),
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
  };
  return data;
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // 存储不可用时静默失败，游戏仍可继续本次会话
  }
}

export function clearStoredSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { volume: 60 };
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && typeof parsed.volume === 'number') {
      return { volume: clamp(Math.round(parsed.volume), 0, 100) };
    }
  } catch {
    // ignore
  }
  return { volume: 60 };
}

export function persistSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
