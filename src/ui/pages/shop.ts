import type { Store } from '../../core/store.ts';
import { DRESS, SHOP, SLOT_TEXT } from '../../core/strings.ts';
import type { GameData } from '../../data/index.ts';
import type { PartDef, PatternDef } from '../../data/types.ts';
import { DYE_NAMES, DYE_PRICE, PATTERN_PRICE } from '../../data/wardrobe.ts';
import { artUrl } from '../../render/sprite.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

type ShopCategory = 'part' | 'pattern' | 'dye';

interface PartRef {
  part: PartDef;
  button: HTMLButtonElement;
  price: HTMLSpanElement;
  card: HTMLDivElement;
}

interface PatternRef {
  pattern: PatternDef;
  button: HTMLButtonElement;
  price: HTMLSpanElement;
  card: HTMLDivElement;
}

interface DyeRef {
  index: number;
  button: HTMLButtonElement;
  price: HTMLSpanElement;
  card: HTMLDivElement;
}

const TABS: Array<{ id: ShopCategory; label: string }> = [
  { id: 'part', label: SHOP.section },
  { id: 'pattern', label: SHOP.patternSection },
  { id: 'dye', label: SHOP.dyeSection },
];

function paintPattern(canvas: HTMLCanvasElement, index: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const hh = canvas.height;
  ctx.clearRect(0, 0, w, hh);
  ctx.fillStyle = 'rgba(242, 237, 228, 0.9)';
  ctx.fillRect(0, 0, w, hh);
  ctx.strokeStyle = 'rgba(58, 82, 54, 0.55)';
  ctx.fillStyle = 'rgba(58, 82, 54, 0.4)';
  ctx.lineWidth = 2;
  if (index === 0) {
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.arc(20 + (i % 4) * 34, 20 + Math.floor(i / 4) * 34, 5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (index === 1) {
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(w / 2, hh / 2, 12 + i * 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (index === 2) {
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 24, 10);
      ctx.lineTo(w / 2 + i * 24 + 40, hh - 10);
      ctx.stroke();
    }
  } else if (index === 3) {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(w / 2 + dir * 22, hh / 2, 18, 30, dir * 0.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (index === 4) {
    ctx.beginPath();
    ctx.arc(w / 2, hh / 2, 30, 0.2, Math.PI * 1.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, hh / 2, 18, Math.PI * 1.1, Math.PI * 2.7);
    ctx.stroke();
  } else {
    for (let i = 0; i < 14; i++) {
      const x = 14 + ((i * 53) % (w - 28));
      const y = 14 + ((i * 97) % (hh - 28));
      ctx.beginPath();
      ctx.arc(x, y, i % 3 === 0 ? 2.5 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export class ShopPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private data: GameData;
  private category: ShopCategory = 'part';
  private tabs = new Map<ShopCategory, HTMLButtonElement>();
  private grids = new Map<ShopCategory, HTMLDivElement>();
  private partRefs: PartRef[] = [];
  private patternRefs: PatternRef[] = [];
  private dyeRefs: DyeRef[] = [];
  private countChip: HTMLSpanElement;
  private sectionLabel: HTMLSpanElement;

  constructor(
    store: Store,
    data: GameData,
    private readonly onToast: (text: string) => void,
    private readonly onDress: () => void
  ) {
    this.store = store;
    this.data = data;
    this.el = h('div', 'page-shop');

    const head = h('div', 'page-head');
    const titleRow = h('div', 'shop-title-row');
    titleRow.appendChild(h('h1', 'page-title', SHOP.title));
    this.countChip = h('span', 'shop-count', '');
    titleRow.appendChild(this.countChip);
    head.appendChild(titleRow);
    head.appendChild(h('p', 'page-sub', SHOP.sub));
    this.el.appendChild(head);

    const tabs = h('div', 'shop-tabs');
    for (const tab of TABS) {
      const button = h('button', 'shop-tab', tab.label);
      button.type = 'button';
      button.addEventListener('click', () => {
        this.category = tab.id;
        this.syncTabs();
      });
      tabs.appendChild(button);
      this.tabs.set(tab.id, button);
    }
    this.el.appendChild(tabs);

    const panel = h('div', 'shop-panel');
    const sectionRow = h('div', 'shop-section-row');
    this.sectionLabel = h('span', 'section-title', SHOP.section);
    sectionRow.appendChild(this.sectionLabel);
    const toDress = h('button', 'btn btn-small btn-ghost', DRESS.wardrobe);
    toDress.type = 'button';
    toDress.addEventListener('click', () => this.onDress());
    sectionRow.appendChild(toDress);
    panel.appendChild(sectionRow);

    this.grids.set('part', this.buildPartGrid());
    this.grids.set('pattern', this.buildPatternGrid());
    this.grids.set('dye', this.buildDyeGrid());
    for (const grid of this.grids.values()) panel.appendChild(grid);
    panel.appendChild(h('p', 'dress-note', SHOP.cardHint));
    this.el.appendChild(panel);

    this.syncTabs();
    this.update();
  }

  private buildPartGrid(): HTMLDivElement {
    const grid = h('div', 'shop-grid');
    for (const part of this.data.parts) {
      const card = h('div', 'shop-card');
      const thumbWrap = h('div', 'shop-thumb-wrap');
      const img = document.createElement('img');
      img.className = 'shop-thumb';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = part.name;
      img.src = artUrl(`art/v3/thumbs/${part.id.toLowerCase()}.webp`);
      img.addEventListener('error', () => thumbWrap.classList.add('is-missing'));
      thumbWrap.appendChild(img);
      card.appendChild(thumbWrap);

      card.appendChild(h('div', 'shop-name', part.name));
      const meta = h('div', 'shop-meta');
      meta.appendChild(h('span', 'shop-slot', SLOT_TEXT[part.slot]));
      const price = h('span', 'shop-price', `${part.price} ${SHOP.priceUnit}`);
      meta.appendChild(price);
      card.appendChild(meta);

      const button = h('button', 'shop-buy', SHOP.buy);
      button.type = 'button';
      button.addEventListener('click', () => this.actPart(part));
      card.appendChild(button);

      grid.appendChild(card);
      this.partRefs.push({ part, button, price, card });
    }
    return grid;
  }

  private buildPatternGrid(): HTMLDivElement {
    const grid = h('div', 'shop-grid');
    this.data.patterns.forEach((pattern, index) => {
      const card = h('div', 'shop-card');
      const thumbWrap = h('div', 'shop-thumb-wrap');
      const canvas = document.createElement('canvas');
      canvas.className = 'shop-pattern';
      canvas.width = 160;
      canvas.height = 160;
      paintPattern(canvas, index);
      thumbWrap.appendChild(canvas);
      card.appendChild(thumbWrap);

      card.appendChild(h('div', 'shop-name', pattern.name));
      const meta = h('div', 'shop-meta');
      meta.appendChild(h('span', 'shop-slot', pattern.unlock.note));
      const price = h('span', 'shop-price', `${PATTERN_PRICE} ${SHOP.priceUnit}`);
      meta.appendChild(price);
      card.appendChild(meta);

      const button = h('button', 'shop-buy', SHOP.buy);
      button.type = 'button';
      button.addEventListener('click', () => this.actPattern(pattern));
      card.appendChild(button);
      grid.appendChild(card);
      this.patternRefs.push({ pattern, button, price, card });
    });
    return grid;
  }

  private buildDyeGrid(): HTMLDivElement {
    const grid = h('div', 'shop-grid');
    DYE_NAMES.forEach((name, index) => {
      const card = h('div', 'shop-card');
      const thumbWrap = h('div', 'shop-thumb-wrap dye-thumb');
      const dot = h('span', 'dye-dot');
      dot.style.background = ['#8FA98A', '#9FB3C4', '#8FC0BE', '#D6BC8C', '#C99A86', '#A295B5'][index];
      thumbWrap.appendChild(dot);
      card.appendChild(thumbWrap);

      card.appendChild(h('div', 'shop-name', name));
      const meta = h('div', 'shop-meta');
      meta.appendChild(h('span', 'shop-slot', SHOP.dyeSlot));
      const price = h('span', 'shop-price', `${DYE_PRICE} ${SHOP.priceUnit}`);
      meta.appendChild(price);
      card.appendChild(meta);

      const button = h('button', 'shop-buy', SHOP.buy);
      button.type = 'button';
      button.addEventListener('click', () => this.actDye(index));
      card.appendChild(button);
      grid.appendChild(card);
      this.dyeRefs.push({ index, button, price, card });
    });
    return grid;
  }

  private actPart(part: PartDef): void {
    if (!this.store.ownsPart(part.id)) {
      const result = this.store.buyPart(part.id);
      this.onToast(
        result.ok ? (result.free ? SHOP.claimed : SHOP.bought) : result.reason === 'coins' ? SHOP.coinsShort : SHOP.empty
      );
      this.update();
      return;
    }
    if (this.store.data.wardrobe.slots[part.slot] === part.id) return;
    if (this.store.equipPart(part.slot, part.id)) {
      this.onToast(`${SHOP.equippedToast}：${part.name}`);
    }
    this.update();
  }

  private actPattern(pattern: PatternDef): void {
    if (!this.store.hasPattern(pattern.id)) {
      const result = this.store.buyPattern(pattern.id);
      this.onToast(result.ok ? SHOP.bought : result.reason === 'coins' ? SHOP.coinsShort : SHOP.empty);
      this.update();
      return;
    }
    if (this.store.data.wardrobe.slots.pattern === pattern.id) return;
    if (this.store.equipPattern(pattern.id)) this.onToast(`${SHOP.equippedToast}：${pattern.name}`);
    this.update();
  }

  private actDye(index: number): void {
    if (!this.store.hasDye(index)) {
      const result = this.store.buyDye(index);
      this.onToast(result.ok ? SHOP.bought : result.reason === 'coins' ? SHOP.coinsShort : SHOP.empty);
      this.update();
      return;
    }
    const palette = this.store.data.wardrobe.palette;
    if (this.store.setPalette(palette.primary, index)) {
      this.onToast(`${SHOP.equippedToast}：${DYE_NAMES[index]}`);
    }
    this.update();
  }

  private syncTabs(): void {
    for (const [id, button] of this.tabs) button.classList.toggle('is-current', id === this.category);
    for (const [id, grid] of this.grids) grid.style.display = id === this.category ? '' : 'none';
    const current = TABS.find((tab) => tab.id === this.category);
    if (current) this.sectionLabel.textContent = current.label;
    this.update();
  }

  update(): void {
    const wardrobe = this.store.data.wardrobe;
    const ownedCount = this.data.parts.filter((part) => wardrobe.owned.includes(part.id)).length;
    const patternCount = this.data.patterns.filter((pattern) => this.store.hasPattern(pattern.id)).length;
    const dyeCount = DYE_NAMES.filter((_, index) => this.store.hasDye(index)).length;
    this.countChip.textContent =
      this.category === 'part'
        ? `${SHOP.outfitCount} · ${DRESS.ownedCount} ${ownedCount}/24`
        : this.category === 'pattern'
          ? `${SHOP.patternSection} · ${patternCount}/6`
          : `${SHOP.dyeSection} · ${dyeCount}/6`;

    for (const ref of this.partRefs) {
      const owned = wardrobe.owned.includes(ref.part.id);
      const equipped = owned && wardrobe.slots[ref.part.slot] === ref.part.id;
      const free = !owned && this.store.isPartFree(ref.part.id);
      ref.price.textContent = free
        ? SHOP.freeClaim
        : owned
          ? SHOP.owned
          : `${ref.part.price} ${SHOP.priceUnit}`;
      ref.card.classList.toggle('is-owned', owned);
      ref.card.classList.toggle('is-equipped', equipped);
      ref.price.classList.toggle('is-free', free);
      ref.button.textContent = equipped ? SHOP.equipped : owned ? SHOP.equip : free ? SHOP.freeClaim : SHOP.buy;
      ref.button.disabled = equipped;
      ref.button.classList.toggle('is-equipped', equipped);
      ref.button.classList.toggle('is-free', free);
    }

    for (const ref of this.patternRefs) {
      const available = this.store.hasPattern(ref.pattern.id);
      const equipped = available && wardrobe.slots.pattern === ref.pattern.id;
      const owned = wardrobe.owned.includes(ref.pattern.id);
      ref.price.textContent = available && !owned ? SHOP.unlocked : owned ? SHOP.owned : `${PATTERN_PRICE} ${SHOP.priceUnit}`;
      ref.card.classList.toggle('is-owned', available);
      ref.card.classList.toggle('is-equipped', equipped);
      ref.price.classList.toggle('is-free', available && !owned);
      ref.button.textContent = equipped ? SHOP.equipped : available ? SHOP.equip : SHOP.buy;
      ref.button.disabled = equipped;
      ref.button.classList.toggle('is-equipped', equipped);
    }

    for (const ref of this.dyeRefs) {
      const available = this.store.hasDye(ref.index);
      const active = wardrobe.palette.secondary === ref.index;
      const owned = wardrobe.owned.includes(`CL-0${ref.index + 1}`);
      ref.price.textContent = available && !owned ? SHOP.unlocked : owned ? SHOP.owned : `${DYE_PRICE} ${SHOP.priceUnit}`;
      ref.card.classList.toggle('is-owned', available);
      ref.card.classList.toggle('is-equipped', active);
      ref.price.classList.toggle('is-free', available && !owned);
      ref.button.textContent = active ? SHOP.inUse : available ? SHOP.useDye : SHOP.buy;
      ref.button.disabled = active;
      ref.button.classList.toggle('is-equipped', active);
    }
  }
}
