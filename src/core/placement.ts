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

export interface AlbumPhotoInput {
  id: string;
  subjectId: string;
  dayKey: string;
  at: number;
}export interface AlbumResult {
  slots: Array<AlbumPhotoInput | null>;
  rejected: number;
}

/** 相册固定 8 槽：非法项置空、同 id 只保留第一张、其余槽位补 null */
export function acceptAlbumSlots(raw: readonly unknown[], slotCount = 8): AlbumResult {
  const slots: Array<AlbumPhotoInput | null> = Array.from({ length: slotCount }, () => null);
  const seen = new Set<string>();
  let rejected = 0;
  for (let i = 0; i < slotCount; i += 1) {
    const item = raw[i];
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id : '';
    const subjectId = typeof record.subjectId === 'string' ? record.subjectId : '';
    const at = typeof record.at === 'number' && Number.isFinite(record.at) ? record.at : 0;
    if (!id || !subjectId || at <= 0 || seen.has(id)) {
      rejected += 1;
      continue;
    }
    seen.add(id);
    slots[i] = {
      id,
      subjectId,
      dayKey: typeof record.dayKey === 'string' ? record.dayKey : '',
      at,
    };
  }
  if (raw.length > slotCount) rejected += raw.length - slotCount;
  return { slots, rejected };
}
