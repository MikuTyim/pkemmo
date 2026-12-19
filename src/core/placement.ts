/**
 * 布置与相册的存档校验（纯函数）。
 * 拦截：未知家具、非法坐标、2×2 越界、同格重复占位、重复实例 id、超 36 格。
 * 旧档只做读取折算，不回写 x/y。
 */
import { FURNITURE_CATALOG } from '../data/content.ts';
import { YARD_GRID, YARD_PLACED_LIMIT } from '../data/yardGrid.ts';

export interface FootprintSource {
  id: string;
  footprint: 1 | 2;
  rot: 2 | 4;
  layer: 0 | 1;
}

export interface PlacementInput {
  id: string;
  furnitureId: string;
  cx: number;
  cy: number;
  rot: number;
  x: number;
  y: number;
  layer: number;
  color: number;
}

export type PlacementRejectReason =
  | 'unknown'
  | 'coord'
  | 'bounds'
  | 'occupied'
  | 'duplicate'
  | 'limit';

export interface PlacementReject {
  id: string;
  reason: PlacementRejectReason;
}

export interface PlacementResult {
  placed: PlacementInput[];
  rejected: PlacementReject[];
}

/** 朝向归一到 0/90/180/270；只允许两向的件，90/270 折回 0/180 */
export function normalizeRot(rot: number, allowed: 2 | 4): number {
  if (!Number.isFinite(rot)) return 0;
  const snapped = ((Math.round(rot / 90) * 90) % 360 + 360) % 360;
  if (allowed === 2) return snapped % 180 === 0 ? snapped : snapped - 90;
  return snapped;
}

/** 一件家具覆盖的格子键（左下角为 cx/cy） */
export function occupiedCells(cx: number, cy: number, size: number): string[] {
  const cells: string[] = [];
  for (let dx = 0; dx < size; dx += 1) {
    for (let dy = 0; dy < size; dy += 1) {
      cells.push(`${cx + dx},${cy + dy}`);
    }
  }
  return cells;
}

export function footprintFitsGrid(cx: number, cy: number, size: number): boolean {
  return cx >= 0 && cy >= 0 && cx + size <= YARD_GRID.cols && cy + size <= YARD_GRID.rows;
}

/**
 * 逐条接纳：顺序即优先级，先放先占；被拒的条目原样返回原因，不静默改坐标。
 */
export function acceptPlacements(
  items: readonly PlacementInput[],
  catalog: readonly FootprintSource[] = FURNITURE_CATALOG
): PlacementResult {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const ids = new Set<string>();
  const cells = new Set<string>();
  const placed: PlacementInput[] = [];
  const rejected: PlacementReject[] = [];

  for (const item of items) {
    if (placed.length >= YARD_PLACED_LIMIT) {
      rejected.push({ id: item.id, reason: 'limit' });
      continue;
    }
    const def = byId.get(item.furnitureId);
    if (!def) {
      rejected.push({ id: item.id, reason: 'unknown' });
      continue;
    }
    if (ids.has(item.id)) {
      rejected.push({ id: item.id, reason: 'duplicate' });
      continue;
    }
    if (
      !Number.isInteger(item.cx) ||
      !Number.isInteger(item.cy) ||
      !Number.isFinite(item.rot) ||
      !Number.isFinite(item.x) ||
      !Number.isFinite(item.y)
    ) {
      rejected.push({ id: item.id, reason: 'coord' });
      continue;
    }
    if (!footprintFitsGrid(item.cx, item.cy, def.footprint)) {
      rejected.push({ id: item.id, reason: 'bounds' });
      continue;
    }
    const occupied = occupiedCells(item.cx, item.cy, def.footprint);
    if (occupied.some((cell) => cells.has(cell))) {
      rejected.push({ id: item.id, reason: 'occupied' });
      continue;
    }
    ids.add(item.id);
    for (const cell of occupied) cells.add(cell);
    placed.push({ ...item, rot: normalizeRot(item.rot, def.rot), layer: def.layer });
  }

  return { placed, rejected };
}

export interface PlacementRef {
  id: string;
  furnitureId: string;
  cx: number;
  cy: number;
}

/**
 * 单件落点预检：拖入／移动前先问一次，返回 null 表示可放。
 * 与 acceptPlacements 同口径，但允许把同一实例移到自身覆盖的格子上；
 * 已存在的实例不参与 36 件上限判断。
 */
export function placementConflict(
  items: readonly PlacementRef[],
  catalog: readonly FootprintSource[],
  candidate: PlacementRef
): PlacementRejectReason | null {
  const def = catalog.find((item) => item.id === candidate.furnitureId);
  if (!def) return 'unknown';
  if (!Number.isInteger(candidate.cx) || !Number.isInteger(candidate.cy)) return 'coord';
  if (!footprintFitsGrid(candidate.cx, candidate.cy, def.footprint)) return 'bounds';

  const exists = items.some((item) => item.id === candidate.id);
  if (!exists && items.length >= YARD_PLACED_LIMIT) return 'limit';

  const occupied = new Set<string>();
  for (const item of items) {
    if (item.id === candidate.id) continue;
    const other = catalog.find((row) => row.id === item.furnitureId);
    if (!other) continue;
    for (const cell of occupiedCells(item.cx, item.cy, other.footprint)) occupied.add(cell);
  }
  const target = occupiedCells(candidate.cx, candidate.cy, def.footprint);
  if (target.some((cell) => occupied.has(cell))) return 'occupied';

  return null;
}

/** 一件家具覆盖的格子键（用于布置页高亮与点击选中） */
export function placementCells(
  item: PlacementRef,
  catalog: readonly FootprintSource[]
): string[] {
  const def = catalog.find((row) => row.id === item.furnitureId);
  if (!def) return [];
  return occupiedCells(item.cx, item.cy, def.footprint);
}

/** 每条合影最多记录 8 件家具；相册最多 30 条 */
export const ALBUM_SLOT_LIMIT = 8;
export const ALBUM_LIMIT = 30;

export interface AlbumSlotMetaInput {
  furnitureId: string;
  cx: number;
  cy: number;
  rot: number;
  color: number;
}

export interface AlbumEntryInput {
  id: string;
  subjectId: string;
  subjectKind: 'visitor' | 'beast';
  dayKey: string;
  at: number;
  slots: AlbumSlotMetaInput[];
}

export interface AlbumAcceptResult {
  entries: Array<AlbumEntryInput>;
  rejected: number;
}

/** 幂等键：同一只、同一天只留一条合影 */
export function albumEntryId(
  subjectKind: 'visitor' | 'beast',
  subjectId: string,
  dayKey: string
): string {
  return `${subjectKind}:${subjectId}:${dayKey}`;
}

function acceptAlbumSlots(raw: unknown): AlbumSlotMetaInput[] {
  if (!Array.isArray(raw)) return [];
  const slots: AlbumSlotMetaInput[] = [];
  for (const item of raw.slice(0, ALBUM_SLOT_LIMIT)) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    const furnitureId = typeof record.furnitureId === 'string' ? record.furnitureId : '';
    const cx = typeof record.cx === 'number' && Number.isFinite(record.cx) ? Math.round(record.cx) : null;
    const cy = typeof record.cy === 'number' && Number.isFinite(record.cy) ? Math.round(record.cy) : null;
    const rot = typeof record.rot === 'number' && Number.isFinite(record.rot) ? Math.round(record.rot) : null;
    const color =
      typeof record.color === 'number' && Number.isFinite(record.color) ? Math.round(record.color) : 0;
    if (!furnitureId || cx === null || cy === null || rot === null) continue;
    slots.push({ furnitureId, cx, cy, rot, color });
  }
  return slots;
}

/** 新在前：at 倒序；同 at 时 id 大者在前（小 id 视为更旧，先被淘汰） */
function sortAlbum(entries: readonly AlbumEntryInput[]): AlbumEntryInput[] {
  return entries.slice().sort((a, b) => {
    if (b.at !== a.at) return b.at - a.at;
    if (a.id === b.id) return 0;
    return a.id < b.id ? 1 : -1;
  });
}

/** 读档校验：逐条过滤脏数据、同 id 只留第一条、排序后截断 30 */
export function acceptAlbumEntries(raw: readonly unknown[]): AlbumAcceptResult {
  const entries: AlbumEntryInput[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      rejected += 1;
      continue;
    }
    const record = item as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id : '';
    const subjectId = typeof record.subjectId === 'string' ? record.subjectId : '';
    const dayKey = typeof record.dayKey === 'string' ? record.dayKey : '';
    const at = typeof record.at === 'number' && Number.isFinite(record.at) ? record.at : 0;
    const subjectKind = record.subjectKind === 'visitor' ? 'visitor' : 'beast';
    if (!id || !subjectId || at <= 0 || seen.has(id)) {
      rejected += 1;
      continue;
    }
    seen.add(id);
    entries.push({
      id,
      subjectId,
      subjectKind,
      dayKey,
      at,
      slots: acceptAlbumSlots(record.slots),
    });
  }
  if (entries.length > ALBUM_LIMIT) rejected += entries.length - ALBUM_LIMIT;
  return { entries: sortAlbum(entries).slice(0, ALBUM_LIMIT), rejected };
}

/**
 * 写一条合影：同 subjectKind + subjectId + dayKey 只入册一次（幂等）；
 * 超过 30 条时淘汰最旧一条（同 at 按 id 小者先淘汰）。
 */
export function addAlbumEntry(
  entries: readonly AlbumEntryInput[],
  input: AlbumEntryInput
): { entries: AlbumEntryInput[]; entry: AlbumEntryInput; added: boolean; evicted: number } {
  const key = albumEntryId(input.subjectKind, input.subjectId, input.dayKey);
  const existing = entries.find((item) => item.id === key);
  if (existing) {
    return { entries: entries.slice(), entry: existing, added: false, evicted: 0 };
  }
  const next = sortAlbum([{ ...input, id: key, slots: acceptAlbumSlots(input.slots) }, ...entries]);
  const evicted = Math.max(0, next.length - ALBUM_LIMIT);
  return {
    entries: next.slice(0, ALBUM_LIMIT),
    entry: next[0],
    added: true,
    evicted,
  };
}

/** 旧档 8 槽 → 条目（旧照片没有家具元数据，slots 记空，不丢 dayKey/at） */
export function migrateAlbumSlots(raw: readonly unknown[]): AlbumEntryInput[] {
  const entries: AlbumEntryInput[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id : '';
    const subjectId = typeof record.subjectId === 'string' ? record.subjectId : '';
    const at = typeof record.at === 'number' && Number.isFinite(record.at) ? record.at : 0;
    if (!id || !subjectId || at <= 0) continue;
    const dayKey = typeof record.dayKey === 'string' ? record.dayKey : '';
    entries.push({
      id,
      subjectId,
      subjectKind: 'beast',
      dayKey,
      at,
      slots: [],
    });
  }
  return entries;
}
