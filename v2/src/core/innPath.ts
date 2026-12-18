// G-01 寻路：30×30 四邻接 A*、可通行判定、最近可走格 BFS。
// 纯函数、确定性 tie-break：四邻接顺序固定「上 → 左 → 右 → 下」；
// f 相同取 h 小，再取 gy 小、gx 小；展开节点上限 900（30×30 全图），超限视为无路。

export interface Cell {
  gx: number;
  gy: number;
}

/** 可通行网格：解锁区内、非水、非任何 prop 占格；桥面按桥 placement 视为可通行 */
export interface WalkGrid {
  grid: number;
  unlocked: number;
  water: ReadonlySet<string>;
  /** 除桥以外的所有 prop 占格（施工中同样阻挡） */
  blocked: ReadonlySet<string>;
  /** 桥占格：压水也视为可通行 */
  bridges: ReadonlySet<string>;
}

export function cellKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

export function isWalkable(grid: WalkGrid, gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= grid.unlocked || gy >= grid.unlocked) return false;
  const key = cellKey(gx, gy);
  if (grid.bridges.has(key)) return true;
  if (grid.blocked.has(key)) return false;
  if (grid.water.has(key)) return false;
  return true;
}

/** 固定四邻接顺序：上、左、右、下（§9.2.3） */
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];

interface HeapNode {
  idx: number;
  gx: number;
  gy: number;
  f: number;
  h: number;
}

/** 最小堆：f → h → gy → gx，保证完全确定性 */
class MinHeap {
  private readonly a: HeapNode[] = [];

  get size(): number {
    return this.a.length;
  }

  push(n: HeapNode): void {
    const a = this.a;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (less(a[i], a[p])) {
        const t = a[i];
        a[i] = a[p];
        a[p] = t;
        i = p;
      } else break;
    }
  }

  pop(): HeapNode | undefined {
    const a = this.a;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && less(a[l], a[m])) m = l;
        if (r < a.length && less(a[r], a[m])) m = r;
        if (m === i) break;
        const t = a[i];
        a[i] = a[m];
        a[m] = t;
        i = m;
      }
    }
    return top;
  }
}

function less(a: HeapNode, b: HeapNode): boolean {
  if (a.f !== b.f) return a.f < b.f;
  if (a.h !== b.h) return a.h < b.h;
  if (a.gy !== b.gy) return a.gy < b.gy;
  if (a.gx !== b.gx) return a.gx < b.gx;
  return a.idx < b.idx;
}

/**
 * 四邻接 A*，返回不含起点的路径（起点 === 终点时返回空数组）。
 * 起点允许本身不可通行（客人可能被新 prop 覆盖），但仍需从起点走出去；
 * 终点必须可通行，否则返回 null。
 */
export function findPath(grid: WalkGrid, from: Cell, to: Cell, limit = 900): Cell[] | null {
  if (!isWalkable(grid, to.gx, to.gy)) return null;
  if (from.gx === to.gx && from.gy === to.gy) return [];

  const size = grid.grid * grid.grid;
  const startIdx = from.gy * grid.grid + from.gx;
  const goalIdx = to.gy * grid.grid + to.gx;
  const gScore = new Float64Array(size).fill(Infinity);
  const cameFrom = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const open = new MinHeap();

  const hOf = (gx: number, gy: number): number => Math.abs(gx - to.gx) + Math.abs(gy - to.gy);
  gScore[startIdx] = 0;
  open.push({ idx: startIdx, gx: from.gx, gy: from.gy, f: hOf(from.gx, from.gy), h: hOf(from.gx, from.gy) });

  let expanded = 0;
  while (open.size > 0) {
    const node = open.pop()!;
    if (closed[node.idx]) continue;
    if (node.idx === goalIdx) return reconstruct(cameFrom, grid.grid, startIdx, goalIdx);
    closed[node.idx] = 1;
    expanded += 1;
    if (expanded > limit) return null;

    for (const [dx, dy] of DIRS) {
      const nx = node.gx + dx;
      const ny = node.gy + dy;
      if (!isWalkable(grid, nx, ny)) continue;
      const nIdx = ny * grid.grid + nx;
      if (closed[nIdx]) continue;
      const tentative = gScore[node.idx] + 1;
      if (tentative >= gScore[nIdx]) continue;
      gScore[nIdx] = tentative;
      cameFrom[nIdx] = node.idx;
      const h = hOf(nx, ny);
      open.push({ idx: nIdx, gx: nx, gy: ny, f: tentative + h, h });
    }
  }
  return null;
}

function reconstruct(cameFrom: Int32Array, width: number, startIdx: number, goalIdx: number): Cell[] {
  const out: Cell[] = [];
  let cur = goalIdx;
  while (cur !== startIdx && cur >= 0) {
    out.push({ gx: cur % width, gy: Math.floor(cur / width) });
    cur = cameFrom[cur];
  }
  out.reverse();
  return out;
}

/**
 * 从 from 出发找最近可通行格（4 邻域 BFS，最多 steps 步）。
 * from 本身可通行时直接返回 from。
 */
export function nearestWalkable(grid: WalkGrid, from: Cell, steps = 12): Cell | null {
  if (isWalkable(grid, from.gx, from.gy)) return { gx: from.gx, gy: from.gy };
  interface Q {
    gx: number;
    gy: number;
    d: number;
  }
  const queue: Q[] = [{ gx: from.gx, gy: from.gy, d: 0 }];
  const seen = new Set<string>([cellKey(from.gx, from.gy)]);
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (isWalkable(grid, cur.gx, cur.gy)) return { gx: cur.gx, gy: cur.gy };
    if (cur.d >= steps) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.gx + dx;
      const ny = cur.gy + dy;
      if (nx < 0 || ny < 0 || nx >= grid.unlocked || ny >= grid.unlocked) continue;
      const key = cellKey(nx, ny);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ gx: nx, gy: ny, d: cur.d + 1 });
    }
  }
  return null;
}

/** 把格子夹到解锁区内（阶段切换/拆除兜底用） */
export function clampCell(grid: WalkGrid, cell: Cell): Cell {
  return {
    gx: Math.min(grid.unlocked - 1, Math.max(0, Math.round(cell.gx))),
    gy: Math.min(grid.unlocked - 1, Math.max(0, Math.round(cell.gy))),
  };
}
