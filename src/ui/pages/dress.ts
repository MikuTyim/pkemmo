import { COLORS, SECONDARY_COLORS, type SlotId } from '../../core/constants.ts';
import type { Store } from '../../core/store.ts';
import { DRESS, COLOR_NAMES } from '../../core/strings.ts';
import { findPart, findPattern, type GameData } from '../../data/index.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

interface SlotRef {
  value: HTMLElement;
  card: HTMLDivElement;
}

export class DressPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private data: GameData;
  private slots = new Map<SlotId, SlotRef>();
  private primaryDot: HTMLSpanElement;
  private secondaryDot: HTMLSpanElement;
  private primaryText: HTMLSpanElement;
  private secondaryText: HTMLSpanElement;

  constructor(store: Store, data: GameData) {
    this.store = store;
    this.data = data;
    this.el = h('div', 'page-dress');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', DRESS.title));
    head.appendChild(h('p', 'page-sub', DRESS.structureHint));
    this.el.appendChild(head);

    const panel = h('div', 'dress-panel');
    panel.appendChild(h('div', 'section-title', DRESS.slotsTitle));
    const grid = h('div', 'slot-grid');
    for (const slot of data.slots) {
      const card = h('div', `slot-card slot-${slot.id}`);
      card.appendChild(h('span', 'slot-name', slot.name));
      const value = h('span', 'slot-value', DRESS.emptySlot);
      card.appendChild(value);
      grid.appendChild(card);
      this.slots.set(slot.id, { value, card });
    }
    panel.appendChild(grid);
    this.el.appendChild(panel);

    const palette = h('div', 'palette-card');
    palette.appendChild(h('div', 'section-title', DRESS.palette));
    const primaryRow = h('div', 'palette-row');
    primaryRow.appendChild(h('span', 'palette-label', DRESS.primary));
    this.primaryDot = h('span', 'palette-dot');
    primaryRow.appendChild(this.primaryDot);
    this.primaryText = h('span', 'palette-text', '');
    primaryRow.appendChild(this.primaryText);
    palette.appendChild(primaryRow);

    const secondaryRow = h('div', 'palette-row');
    secondaryRow.appendChild(h('span', 'palette-label', DRESS.secondary));
    this.secondaryDot = h('span', 'palette-dot is-empty');
    secondaryRow.appendChild(this.secondaryDot);
    this.secondaryText = h('span', 'palette-text', DRESS.emptySlot);
    secondaryRow.appendChild(this.secondaryText);
    palette.appendChild(secondaryRow);
    this.el.appendChild(palette);

    const empty = h('div', 'dress-empty');
    empty.appendChild(h('div', 'empty-title', DRESS.emptyTitle));
    empty.appendChild(h('p', 'empty-hint', DRESS.emptyHint));
    this.el.appendChild(empty);

    this.el.appendChild(h('p', 'dress-note', DRESS.mallHint));

    this.update();
  }

  update(): void {
    const wardrobe = this.store.data.wardrobe;
    for (const slot of this.data.slots) {
      const ref = this.slots.get(slot.id);
      if (!ref) continue;
      const id = wardrobe.slots[slot.id];
      let text = DRESS.emptySlot;
      if (slot.kind === 'part') {
        text = findPart(this.data, id)?.name ?? DRESS.emptySlot;
      } else if (slot.kind === 'pattern') {
        text = findPattern(this.data, id)?.name ?? DRESS.emptySlot;
      }
      ref.value.textContent = text;
      ref.card.classList.toggle('is-filled', text !== DRESS.emptySlot);
    }

    const primary = wardrobe.palette.primary;
    this.primaryDot.style.background = COLORS[primary] ?? COLORS[0];
    this.primaryDot.classList.remove('is-empty');
    this.primaryText.textContent = COLOR_NAMES[primary] ?? `${primary + 1} 号主色`;

    const secondary = wardrobe.palette.secondary;
    if (secondary === null) {
      this.secondaryDot.style.background = 'transparent';
      this.secondaryDot.classList.add('is-empty');
      this.secondaryText.textContent = DRESS.emptySlot;
    } else {
      this.secondaryDot.style.background = SECONDARY_COLORS[secondary] ?? SECONDARY_COLORS[0];
      this.secondaryDot.classList.remove('is-empty');
      this.secondaryText.textContent = `辅色 ${secondary + 1}`;
    }
  }
}
