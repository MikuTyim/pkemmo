import {
  BACKUP_DAYS,
  BACKUP_KEY,
  SAVE_KEY,
  TELEMETRY_KEY,
  V1_SAVE_KEY,
} from './constants.ts';
import { parseSave, parseSaveText, type SaveData } from './save.ts';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function browserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface BackupEntry {
  dayKey: string;
  at: number;
  data: SaveData;
}

export type CorruptReason = 'json' | 'shape' | 'version' | 'core';

export type LoadResult =
  | { status: 'empty' }
  | { status: 'ok'; data: SaveData; migratedFrom: number | null }
  | { status: 'corrupt'; raw: string; reason: CorruptReason; detail: string }
  | { status: 'unavailable'; detail: string };

export interface ImportResult {
  ok: boolean;
  detail: string;
  data?: SaveData;
  migratedFrom?: number | null;
}

function read(storage: StorageLike, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(storage: StorageLike, key: string, value: string): boolean {
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function cloneSave(data: SaveData): SaveData {
  return JSON.parse(JSON.stringify(data)) as SaveData;
}

export class SaveRepository {
  private storage: StorageLike | null;
  private pending: SaveData | null = null;
  private pendingNow = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(storage: StorageLike | null) {
    this.storage = storage;
  }

  get available(): boolean {
    return this.storage !== null;
  }

  load(now: number): LoadResult {
    if (!this.storage) {
      return { status: 'unavailable', detail: '当前环境无法访问本地存储，本次会话不会落盘' };
    }
    const rawV3 = read(this.storage, SAVE_KEY);
    if (rawV3 !== null) {
      const parsed = parseSaveText(rawV3, now);
      if (parsed.ok) {
        return { status: 'ok', data: parsed.data, migratedFrom: parsed.migratedFrom };
      }
      return { status: 'corrupt', raw: rawV3, reason: parsed.reason, detail: parsed.detail };
    }
    const rawV1 = read(this.storage, V1_SAVE_KEY);
    if (rawV1 !== null) {
      const parsed = parseSaveText(rawV1, now);
      if (parsed.ok) {
        return { status: 'ok', data: parsed.data, migratedFrom: parsed.migratedFrom };
      }
      return { status: 'corrupt', raw: rawV1, reason: parsed.reason, detail: parsed.detail };
    }
    return { status: 'empty' };
  }

  /** 立即写入 */
  write(data: SaveData, now: number): boolean {
    if (!this.storage) return false;
    this.cancelScheduled();
    this.pending = null;
    this.backupIfNewDay(data, now);
    return writeRaw(this.storage, SAVE_KEY, JSON.stringify(data));
  }

  /** 1 秒防抖写入；页面隐藏或卸载前调用 flush */
  scheduleWrite(data: SaveData, now: number): void {
    if (!this.storage) return;
    this.pending = data;
    this.pendingNow = now;
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush(this.pendingNow);
    }, 1000);
  }

  flush(now: number): boolean {
    this.cancelScheduled();
    const data = this.pending;
    this.pending = null;
    if (!this.storage) return false;
    if (!data) return true;
    this.backupIfNewDay(data, now);
    return writeRaw(this.storage, SAVE_KEY, JSON.stringify(data));
  }

  clear(): void {
    this.cancelScheduled();
    this.pending = null;
    if (!this.storage) return;
    try {
      this.storage.removeItem(SAVE_KEY);
      this.storage.removeItem(V1_SAVE_KEY);
      this.storage.removeItem(BACKUP_KEY);
      // 埋点独立 key，清档同删
      this.storage.removeItem(TELEMETRY_KEY);
    } catch {
      // 忽略清理失败
    }
  }

  /** 每天首次写入时留一份备份，最多保留 3 天 */
  backupIfNewDay(data: SaveData, now: number): void {
    if (!this.storage) return;
    const backups = this.listBackups();
    const last = backups[backups.length - 1];
    if (last && last.dayKey === data.dayKey) return;
    backups.push({ dayKey: data.dayKey, at: now, data: cloneSave(data) });
    const kept = backups.slice(-BACKUP_DAYS);
    writeRaw(this.storage, BACKUP_KEY, JSON.stringify(kept));
  }

  listBackups(): BackupEntry[] {
    if (!this.storage) return [];
    const raw = read(this.storage, BACKUP_KEY);
    if (!raw) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
    if (!Array.isArray(parsed)) return [];
    const out: BackupEntry[] = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const entry = item as { dayKey?: unknown; at?: unknown; data?: unknown };
      if (typeof entry.dayKey !== 'string') continue;
      const save = parseSave(entry.data, typeof entry.at === 'number' ? entry.at : Date.now());
      if (!save.ok) continue;
      out.push({
        dayKey: entry.dayKey,
        at: typeof entry.at === 'number' ? entry.at : 0,
        data: save.data,
      });
    }
    return out;
  }

  /** 从备份恢复；index 为 listBackups 的下标，成功时写回当前档 */
  restoreBackup(index: number, now: number): SaveData | null {
    const backups = this.listBackups();
    const entry = backups[index];
    if (!entry) return null;
    if (!this.write(entry.data, now)) return null;
    return entry.data;
  }

  exportText(data: SaveData): string {
    return JSON.stringify(data, null, 2);
  }

  /** 导入失败不覆盖原档 */
  importText(text: string, now: number): ImportResult {
    const parsed = parseSaveText(text, now);
    if (!parsed.ok) {
      return { ok: false, detail: parsed.detail };
    }
    const written = this.write(parsed.data, now);
    if (!written) {
      return { ok: false, detail: '本地存储不可用，导入没有写入' };
    }
    return { ok: true, detail: '存档已导入', data: parsed.data, migratedFrom: parsed.migratedFrom };
  }

  dispose(): void {
    this.cancelScheduled();
  }

  private cancelScheduled(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
