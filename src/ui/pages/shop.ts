import type { Store } from '../../core/store.ts';
import { DRESS, SHOP, SLOT_TEXT } from '../../core/strings.ts';
import type { GameData } from '../../data/index.ts';
import type { PartDef, PatternDef } from '../../data/types.ts';
import { DYE_NAMES, DYE_PRICE, PATTERN_PRICE } from '../../data/wardrobe.ts';
import { artUrl, drawPuppet } from '../../render/sprite.ts';
import { ROSTER } from '../../data/roster.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

type ShopCategory = 'part' | 'pattern' | 'dye' | 'creature';

/** 商城契兽 3 只（CH-20/25/30），单价读名册 unlock.value，与图鉴同源 */
const CREATURE_PRICE = 120;

function creaturePrice(id: string): number {
  return ROSTER.find((entry) => entry.id === id)?.unlock.value ?? CREATURE_PRICE;
}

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
  { id: 'creature', label: SHOP.creatureSection },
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
  private creatureRefs: Array<{
    id: string;
    name: string;
    canvas: HTMLCanvasElement;
    button: HTMLButtonElement;
    price: HTMLSpanElement;
    card: HTMLDivElement;
  }> = [];
  private countChip: HTMLSpanElement;
  private sectionLabel: HTMLSpanElement;

  constructor(
    store: Store,
    data: GameData,
    private readonly onToast: (text: string) => void,
    private readonly onDress: () => void,
    /** 引导 G3 降级用：玩家操作了某个商品即算「查看一件商品」 */
    private readonly onInspect?: (id: string) => void
  ) {
    this.store = store;
    this.data = data;
    this.el = h('div', 'page-shop');
    // 卡片本身可点：G3 降级只要求「查看一件商品」，不强制购买
    this.el.addEventListener('click', (event) => {
      const card = (event.target as HTMLElement).closest<HTMLElement>('[data-sku]');
      const sku = card?.dataset.sku;
      if (sku) this.onInspect?.(sku);
    });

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
    this.grids.set('creature', this.buildCreatureGrid());
    for (const grid of this.grids.values()) panel.appendChild(grid);
    this.el.appendChild(panel);

    this.syncTabs();
    this.update();
  }

  private buildPartGrid(): HTMLDivElement {
    const grid = h('div', 'shop-grid');
    for (const part of this.data.parts) {
      const card = h('div', 'shop-card');
      card.dataset.sku = part.id;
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
      thumbWrap.dataset.initial = part.name.charAt(0);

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
      card.dataset.sku = pattern.id;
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
      card.dataset.sku = `dye-${index}`;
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

  private buildCreatureGrid(): HTMLDivElement {
    const grid = h('div', 'shop-grid');
    for (const entry of ROSTER.filter((item) => item.unlock.kind === 'shop')) {
      const card = h('div', 'shop-card');
      card.dataset.sku = entry.id;
      const thumbWrap = h('div', 'shop-thumb-wrap creature-thumb');
      thumbWrap.dataset.initial = entry.name.charAt(0);
      const canvas = document.createElement('canvas');
      canvas.className = 'shop-creature';
      canvas.width = 160;
      canvas.height = 160;
      drawPuppet(
        canvas.getContext('2d') as CanvasRenderingContext2D,
        {
          family: entry.artFamily,
          stage: 's1',
          slots: {},
          palettePrimary: entry.palette,
          pattern: 0,
          back: 0,
          eyes: 0,
          mood: 60,
        },
        { t: 0, happy: 0, entrance: 1, mood: 60 },
        80,
        156,
        { height: 140, silhouette: !this.store.data.codex.creatures.includes(entry.id) }
      );
      thumbWrap.appendChild(canvas);
      card.appendChild(thumbWrap);
      card.appendChild(h('div', 'shop-name', entry.name));
      const meta = h('div', 'shop-meta');
      meta.appendChild(h('span', 'shop-slot', entry.familyLabel));
      const price = h('span', 'shop-price', `${creaturePrice(entry.id)} ${SHOP.priceUnit}`);
      meta.appendChild(price);
      card.appendChild(meta);

      const button = h('button', 'shop-buy', SHOP.buy);
      button.type = 'button';
      button.addEventListener('click', () => this.actCreature(entry.id));
      card.appendChild(button);
      grid.appendChild(card);
      this.creatureRefs.push({ id: entry.id, name: entry.name, canvas, button, price, card });
    }
    return grid;
  }

  private actCreature(id: string): void {
    this.onInspect?.(id);
    if (this.store.data.codex.creatures.includes(id)) return;
    const price = creaturePrice(id);
    const result = this.store.buyCreature(id, price);
    this.onToast(
      result.ok ? SHOP.bought : result.reason === 'coins' ? SHOP.coinsShort : SHOP.empty
    );
    this.update();
  }

  private actPart(part: PartDef): void {
    this.onInspect?.(part.id);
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
    this.onInspect?.(pattern.id);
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
    this.onInspect?.(`dye-${index}`);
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
    const coins = this.store.data.wallet.coins;
    const ownedCount = this.data.parts.filter((part) => wardrobe.owned.includes(part.id)).length;
    const patternCount = this.data.patterns.filter((pattern) => wardrobe.owned.includes(pattern.id)).length;
    const dyeCount = DYE_NAMES.filter((_, index) => this.store.hasDye(index)).length;
    const creatureCount = this.store.data.codex.creatures.length;
    if (this.category === 'part') {
      this.countChip.textContent = `${SHOP.outfitCount} ${ownedCount}/${this.data.parts.length}`;
    } else if (this.category === 'pattern') {
      this.countChip.textContent = `${SHOP.patternSection} ${patternCount}/${this.data.patterns.length}`;
    } else if (this.category === 'dye') {
      this.countChip.textContent = `${SHOP.dyeSection} ${dyeCount}/${DYE_NAMES.length}`;
    } else {
      this.countChip.textContent = `${SHOP.creatureSection} ${creatureCount}/${this.data.roster.length}`;
    }

    for (const ref of this.partRefs) {
      const owned = wardrobe.owned.includes(ref.part.id);
      const equipped = owned && wardrobe.slots[ref.part.slot] === ref.part.id;
      const free = !owned && this.store.isPartFree(ref.part.id);
      const canBuy = coins >= ref.part.price;
      ref.price.textContent = free
        ? SHOP.freeClaim
        : owned
          ? SHOP.owned
          : `${ref.part.price} ${SHOP.priceUnit}`;
      ref.card.classList.toggle('is-owned', owned);
      ref.card.classList.toggle('is-equipped', equipped);
      ref.price.classList.toggle('is-free', free);
      ref.button.textContent = equipped
        ? SHOP.equipped
        : owned
          ? SHOP.equip
          : free
            ? SHOP.freeClaim
            : canBuy
              ? SHOP.buy
              : SHOP.needCoins;
      ref.button.disabled = equipped || (!owned && !free && !canBuy);
      ref.button.classList.toggle('is-equipped', equipped);
      ref.button.classList.toggle('is-free', free);
    }

    for (const ref of this.patternRefs) {
      const available = this.store.hasPattern(ref.pattern.id);
      const equipped = available && wardrobe.slots.pattern === ref.pattern.id;
      const owned = wardrobe.owned.includes(ref.pattern.id);
      const canBuy = coins >= PATTERN_PRICE;
      ref.price.textContent = available && !owned ? SHOP.unlocked : owned ? SHOP.owned : `${PATTERN_PRICE} ${SHOP.priceUnit}`;
      ref.card.classList.toggle('is-owned', available);
      ref.card.classList.toggle('is-equipped', equipped);
      ref.price.classList.toggle('is-free', available && !owned);
      ref.button.textContent = equipped
        ? SHOP.equipped
        : available
          ? SHOP.equip
          : canBuy
            ? SHOP.buy
            : SHOP.needCoins;
      ref.button.disabled = equipped || (!available && !canBuy);
      ref.button.classList.toggle('is-equipped', equipped);
    }

    for (const ref of this.dyeRefs) {
      const available = this.store.hasDye(ref.index);
      const active = wardrobe.palette.secondary === ref.index;
      const owned = wardrobe.owned.includes(`CL-0${ref.index + 1}`);
      const canBuy = coins >= DYE_PRICE;
      ref.price.textContent = available && !owned ? SHOP.unlocked : owned ? SHOP.owned : `${DYE_PRICE} ${SHOP.priceUnit}`;
      ref.card.classList.toggle('is-owned', available);
      ref.card.classList.toggle('is-equipped', active);
      ref.price.classList.toggle('is-free', available && !owned);
      ref.button.textContent = active
        ? SHOP.inUse
        : available
          ? SHOP.useDye
          : canBuy
            ? SHOP.buy
            : SHOP.needCoins;
      ref.button.disabled = active || (!available && !canBuy);
      ref.button.classList.toggle('is-equipped', active);
    }

    for (const ref of this.creatureRefs) {
      const owned = this.store.data.codex.creatures.includes(ref.id);
      const price = creaturePrice(ref.id);
      const canBuy = coins >= price;
      ref.card.classList.toggle('is-owned', owned);
      ref.price.textContent = owned ? SHOP.owned : `${price} ${SHOP.priceUnit}`;
      ref.button.textContent = owned ? SHOP.owned : canBuy ? SHOP.buy : SHOP.needCoins;
      ref.button.disabled = owned || !canBuy;
    }
  }
}
