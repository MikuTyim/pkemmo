/**
 * A-1 批次 4：独立布置页。
 *
 * 不做小院原地编辑：布置是独立子页，五个贴宠热区在 yard 页，不与其抢指针。
 * 交互：列表拖入／点选后点格落位、格吸附、同格与越界拦截、旋转、撤销、收起、保存。
 * 渲染：家具本体仍由 Scene 的两层离屏烘焙画（占位色块），本页只叠透明格子与拖拽反馈。
 */
import {
  placementCells,
  placementConflict,
  normalizeRot,
  type PlacementInput,
} from '../../core/placement.ts';
import type { Store } from '../../core/store.ts';
import { DECOR } from '../../core/strings.ts';
import { FURNITURE_CATALOG } from '../../data/content.ts';
import type { FurnitureDef } from '../../data/types.ts';
import { YARD_GRID } from '../../data/yardGrid.ts';
import { artUrl } from '../../render/sprite.ts';
import {
  FURNITURE_MANIFEST,
  placeholderColor,
  paintPlaceholder,
  yardCellAt,
  type FurnitureArtEntry,
  type YardLayout,
} from '../../render/yard.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

export interface DecorCallbacks {
  onToast(text: string): void;
  /** 当前小院网格的客户端坐标（已含画布偏移） */
  getYardLayout(): YardLayout;
  /** 把草稿交给 Scene 预览 */
  onPreview(items: readonly PlacementInput[]): void;
}

type ToolId = 'undo' | 'rotate' | 'remove' | 'save';

const GRID = YARD_GRID;

function conflictText(reason: string | null): string {
  if (reason === 'occupied') return DECOR.blockedOccupied;
  if (reason === 'bounds') return DECOR.blockedBounds;
  if (reason === 'limit') return DECOR.blockedLimit;
  return DECOR.blockedBounds;
}

function clonePlaced(items: readonly PlacementInput[]): PlacementInput[] {
  return items.map((item) => ({ ...item }));
}

export class DecorPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private cb: DecorCallbacks;
  private draft: PlacementInput[] = [];
  private history: PlacementInput[][] = [];
  private selectedId: string | null = null;
  /** 列表里点选、等待点格落位的家具 id */
  private pickedId: string | null = null;
  private active = false;
  private seq = 0;
  private readonly grid: HTMLDivElement;
  private readonly cells: HTMLButtonElement[] = [];
  private readonly panel: HTMLDivElement;
  private readonly count: HTMLSpanElement;
  private readonly hint: HTMLParagraphElement;
  private readonly tools: Record<ToolId, HTMLButtonElement> = {
    undo: h('button', 'btn btn-ghost decor-tool'),
    rotate: h('button', 'btn btn-ghost decor-tool'),
    remove: h('button', 'btn btn-ghost decor-tool'),
    save: h('button', 'btn btn-primary decor-tool'),
  };
  private readonly cards = new Map<string, HTMLButtonElement>();
  private ownedKey = '';
  private ghost: HTMLDivElement | null = null;
  private drag: {
    furnitureId: string;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null = null;
  private suppressClick = false;

  constructor(store: Store, cb: DecorCallbacks) {
    this.store = store;
    this.cb = cb;
    this.el = h('div', 'page-decor');

    const head = h('div', 'decor-head');
    const title = h('div', 'decor-title');
    title.appendChild(h('h2', 'page-title', DECOR.title));
    this.count = h('span', 'decor-count', `0/${GRID.cells}`);
    title.appendChild(this.count);
    head.appendChild(title);

    const tools = h('div', 'decor-tools');
    this.tools.undo.type = 'button';
    this.tools.undo.textContent = DECOR.undo;
    this.tools.undo.addEventListener('click', () => this.undo());
    this.tools.rotate.type = 'button';
    this.tools.rotate.textContent = DECOR.rotate;
    this.tools.rotate.addEventListener('click', () => this.rotate());
    this.tools.remove.type = 'button';
    this.tools.remove.textContent = DECOR.remove;
    this.tools.remove.addEventListener('click', () => this.remove());
    this.tools.save.type = 'button';
    this.tools.save.textContent = DECOR.save;
    this.tools.save.addEventListener('click', () => this.save());
    for (const id of ['undo', 'rotate', 'remove', 'save'] as ToolId[]) {
      tools.appendChild(this.tools[id]);
    }
    head.appendChild(tools);
    this.el.appendChild(head);

    this.hint = h('p', 'decor-hint', DECOR.hint);
    this.el.appendChild(this.hint);
    this.el.appendChild(h('div', 'decor-stage'));

    // 透明格层：只做命中与选中反馈，家具本体由画布烘焙
    this.grid = h('div', 'decor-grid');
    this.grid.setAttribute('aria-label', DECOR.title);
    for (let index = 0; index < GRID.cells; index += 1) {
      const cell = h('button', 'decor-cell');
      cell.type = 'button';
      cell.dataset.cell = `${index % GRID.cols},${Math.floor(index / GRID.cols)}`;
      cell.addEventListener('click', () => this.onCell(index));
      this.grid.appendChild(cell);
      this.cells.push(cell);
    }
    this.el.appendChild(this.grid);

    const panel = h('div', 'decor-panel');
    panel.appendChild(h('span', 'decor-panel-label', DECOR.panel));
    this.panel = h('div', 'decor-list');
    panel.appendChild(this.panel);
    this.el.appendChild(panel);

    window.addEventListener('resize', () => this.syncGeometry());
    this.syncItems();
    this.refresh();
  }

  /** Shell 每次切到本页都会调用；首次进入时从存档加载草稿 */
  update(): void {
    if (!this.el.classList.contains('is-active')) return;
    if (!this.active) this.enter();
    this.syncGeometry();
    this.refresh();
  }

  enter(): void {
    this.active = true;
    this.draft = clonePlaced(this.store.data.homestead.placed);
    this.history = [];
    this.selectedId = null;
    this.pickedId = null;
    this.refresh();
    this.cb.onPreview(this.draft);
  }

  leave(): void {
    this.active = false;
    this.endDrag();
    this.pickedId = null;
  }

  /** 布置中给 App 的预览；不在布置页返回 null，让 App 用存档值 */
  previewItems(): readonly PlacementInput[] | null {
    return this.active ? this.draft : null;
  }

  private syncGeometry(): void {
    if (!this.el.classList.contains('is-active')) return;
    const page = this.el.getBoundingClientRect();
    const layout = this.cb.getYardLayout();
    this.grid.style.left = `${layout.left - page.left}px`;
    this.grid.style.top = `${layout.top - page.top}px`;
    this.grid.style.setProperty('--decor-cell', `${layout.cell}px`);
    this.grid.style.setProperty('--decor-gap', `${layout.gap}px`);
    this.grid.style.width = `${layout.width}px`;
    this.grid.style.height = `${layout.height}px`;
  }

  /** 列表只列已拥有；拥有变化时整体重建 */
  private syncItems(): void {
    const owned = new Set(this.store.data.homestead.owned);
    const list = FURNITURE_CATALOG.filter((def) => owned.has(def.id));
    const key = list.map((def) => def.id).join(',');
    if (key === this.ownedKey && this.panel.childElementCount > 0) return;
    this.ownedKey = key;
    this.cards.clear();
    this.selectedId = null;
    this.pickedId = null;
    this.panel.replaceChildren();
    if (list.length === 0) {
      this.panel.appendChild(h('span', 'decor-empty', DECOR.noFurniture));
      return;
    }
    for (const def of list) {
      const card = h('button', 'decor-item');
      card.type = 'button';
      card.dataset.furniture = def.id;
      card.setAttribute('aria-label', def.name);
      card.addEventListener('dragstart', (event) => event.preventDefault());
      const entry = FURNITURE_MANIFEST.furniture.find((item) => item.artId === def.artId);
      card.appendChild(this.swatchNode(entry, def));
      card.appendChild(h('span', 'decor-item-name', def.name));
      card.addEventListener('pointerdown', (event) => this.startDrag(event, def.id));
      card.addEventListener('click', () => this.onCardClick(def.id));
      this.cards.set(def.id, card);
      this.panel.appendChild(card);
    }
  }

  private swatchNode(
    entry: FurnitureArtEntry | undefined,
    def: FurnitureDef
  ): HTMLImageElement | HTMLCanvasElement {
    if (entry && entry.icon) {
      const img = document.createElement('img');
      img.className = 'decor-swatch';
      img.src = artUrl(entry.icon);
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      img.draggable = false;
      return img;
    }
    const canvas = document.createElement('canvas');
    canvas.className = 'decor-swatch';
    paintPlaceholder(canvas, placeholderColor(def.artId, def.tags), 128);
    return canvas;
  }

  private refresh(): void {
    this.syncItems();
    const occupancy = new Map<string, string>();
    for (const item of this.draft) {
      for (const key of placementCells(item, FURNITURE_CATALOG)) occupancy.set(key, item.id);
    }
    for (const [index, cell] of this.cells.entries()) {
      const key = `${index % GRID.cols},${Math.floor(index / GRID.cols)}`;
      const itemId = occupancy.get(key) ?? '';
      cell.dataset.itemId = itemId;
      cell.classList.toggle('is-occupied', itemId !== '');
      cell.classList.toggle('is-selected', itemId !== '' && itemId === this.selectedId);
      cell.setAttribute(
        'aria-label',
        itemId ? `${key} ${DECOR.selected}` : `${key}`
      );
    }
    for (const [id, card] of this.cards) {
      card.classList.toggle('is-picked', id === this.pickedId);
    }
    this.count.textContent = `${this.draft.length}/${GRID.cells}`;
    this.tools.undo.disabled = this.history.length === 0;
    const selected = this.draft.find((item) => item.id === this.selectedId) ?? null;
    this.tools.rotate.disabled = !selected;
    this.tools.remove.disabled = !selected;
    this.tools.save.disabled = this.draft.length === 0 && this.store.data.homestead.placed.length === 0;
    if (this.draft.length === 0) this.hint.textContent = DECOR.empty;
    else if (selected) this.hint.textContent = `${this.nameOf(selected.furnitureId)} · ${DECOR.selected}`;
    else this.hint.textContent = DECOR.hint;
  }

  private nameOf(furnitureId: string): string {
    return FURNITURE_CATALOG.find((item) => item.id === furnitureId)?.name ?? furnitureId;
  }

  private onCell(index: number): void {
    const cx = index % GRID.cols;
    const cy = Math.floor(index / GRID.cols);
    if (this.pickedId) {
      this.placeFurniture(this.pickedId, cx, cy);
      return;
    }
    const itemId = this.cells[index].dataset.itemId ?? '';
    this.selectedId = itemId || null;
    this.refresh();
  }

  private onCardClick(furnitureId: string): void {
    if (this.suppressClick) return;
    this.pickedId = this.pickedId === furnitureId ? null : furnitureId;
    this.selectedId = null;
    this.refresh();
  }

  private pushHistory(): void {
    this.history.push(clonePlaced(this.draft));
    if (this.history.length > 20) this.history.shift();
  }

  private placeFurniture(furnitureId: string, cx: number, cy: number): boolean {
    const def = FURNITURE_CATALOG.find((item) => item.id === furnitureId);
    if (!def) return false;
    const id = `${furnitureId}-${Date.now().toString(36)}-${this.seq++}`;
    const candidate: PlacementInput = {
      id,
      furnitureId,
      cx,
      cy,
      x: (cx + 0.5) / GRID.cols,
      y: (cy + 0.5) / GRID.rows,
      rot: 0,
      layer: def.layer,
      color: 0,
    };
    const conflict = placementConflict(this.draft, FURNITURE_CATALOG, candidate);
    if (conflict) {
      this.cb.onToast(conflictText(conflict));
      return false;
    }
    this.pushHistory();
    this.draft.push(candidate);
    this.selectedId = id;
    this.pickedId = null;
    this.refresh();
    this.cb.onPreview(this.draft);
    return true;
  }

  private rotate(): void {
    const selected = this.draft.find((item) => item.id === this.selectedId);
    if (!selected) return;
    const def = FURNITURE_CATALOG.find((item) => item.id === selected.furnitureId);
    if (!def) return;
    this.pushHistory();
    const step = def.rot === 2 ? 180 : 90;
    selected.rot = normalizeRot(selected.rot + step, def.rot);
    this.refresh();
    this.cb.onPreview(this.draft);
  }

  private remove(): void {
    const selected = this.draft.find((item) => item.id === this.selectedId);
    if (!selected) return;
    this.pushHistory();
    this.draft = this.draft.filter((item) => item.id !== selected.id);
    this.selectedId = null;
    this.refresh();
    this.cb.onPreview(this.draft);
  }

  private undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.draft = previous;
    this.selectedId = null;
    this.pickedId = null;
    this.refresh();
    this.cb.onPreview(this.draft);
  }

  private save(): void {
    const result = this.store.saveYardLayout(this.draft);
    if (result.rejected.length > 0) {
      this.cb.onToast(conflictText(result.rejected[0].reason));
      return;
    }
    this.draft = clonePlaced(result.placed);
    this.history = [];
    this.selectedId = null;
    this.pickedId = null;
    this.refresh();
    this.cb.onPreview(this.draft);
    this.cb.onToast(DECOR.saved);
  }

  /* ---------------- 列表拖入 ---------------- */

  private startDrag(event: PointerEvent, furnitureId: string): void {
    if (event.button !== 0) return;
    this.endDrag();
    this.drag = {
      furnitureId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
      drag.moved = true;
      this.suppressClick = true;
      this.showGhost(drag.furnitureId);
    }
    this.moveGhost(event.clientX, event.clientY);
    event.preventDefault();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    this.endDrag();
    if (drag.moved) {
      const layout = this.cb.getYardLayout();
      const cell = yardCellAt(layout, event.clientX, event.clientY);
      if (cell) this.placeFurniture(drag.furnitureId, cell.cx, cell.cy);
      window.setTimeout(() => {
        this.suppressClick = false;
      }, 0);
    }
  };

  private readonly onPointerCancel = (): void => {
    this.endDrag();
  };

  private endDrag(): void {
    if (this.drag) {
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerCancel);
    }
    this.drag = null;
    if (this.ghost) {
      this.ghost.remove();
      this.ghost = null;
    }
  }

  private showGhost(furnitureId: string): void {
    const def = FURNITURE_CATALOG.find((item) => item.id === furnitureId);
    if (!def) return;
    const entry = FURNITURE_MANIFEST.furniture.find((item) => item.artId === def.artId);
    const ghost = h('div', 'decor-ghost');
    const node = entry?.icon
      ? document.createElement('img')
      : document.createElement('canvas');
    if (entry?.icon && node instanceof HTMLImageElement) {
      node.src = artUrl(entry.icon);
      node.alt = '';
      node.draggable = false;
    } else if (node instanceof HTMLCanvasElement) {
      paintPlaceholder(node, placeholderColor(def.artId, def.tags), 128);
    }
    const size = def.footprint === 2 ? '96px' : '64px';
    node.style.width = size;
    node.style.height = size;
    ghost.appendChild(node);
    document.body.appendChild(ghost);
    this.ghost = ghost;
  }

  private moveGhost(x: number, y: number): void {
    if (!this.ghost) return;
    this.ghost.style.left = `${x}px`;
    this.ghost.style.top = `${y}px`;
  }
}
