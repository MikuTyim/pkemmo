import type { Store } from '../../core/store.ts';
import { DRESS, SHOP, SLOT_TEXT } from '../../core/strings.ts';
import type { GameData } from '../../data/index.ts';
import type { PartDef } from '../../data/types.ts';
import { artUrl } from '../../render/sprite.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

interface CardRef {
  part: PartDef;
  button: HTMLButtonElement;
  price: HTMLSpanElement;
  card: HTMLDivElement;
}

export class ShopPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private data: GameData;
  private cards: CardRef[] = [];
  private countChip: HTMLSpanElement;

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

    const panel = h('div', 'shop-panel');
    const sectionRow = h('div', 'shop-section-row');
    sectionRow.appendChild(h('span', 'section-title', SHOP.section));
    const toDress = h('button', 'btn btn-small btn-ghost', DRESS.wardrobe);
    toDress.type = 'button';
    toDress.addEventListener('click', () => this.onDress());
    sectionRow.appendChild(toDress);
    panel.appendChild(sectionRow);

    const grid = h('div', 'shop-grid');
    for (const part of data.parts) {
      const card = h('div', 'shop-card');
      const thumbWrap = h('div', 'shop-thumb-wrap');
      const img = document.createElement('img');
      img.className = 'shop-thumb';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = part.name;
      img.src = artUrl(`art/v3/thumbs/${part.id.toLowerCase()}.webp`);
      img.addEventListener('error', () => {
        thumbWrap.classList.add('is-missing');
      });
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
      button.addEventListener('click', () => this.act(part));
      card.appendChild(button);

      grid.appendChild(card);
      this.cards.push({ part, button, price, card });
    }
    panel.appendChild(grid);
    panel.appendChild(h('p', 'dress-note', SHOP.cardHint));
    this.el.appendChild(panel);
    this.update();
  }

  private act(part: PartDef): void {
    if (!this.store.ownsPart(part.id)) {
      const result = this.store.buyPart(part.id);
      if (!result.ok) {
        this.onToast(result.reason === 'coins' ? SHOP.coinsShort : SHOP.empty);
      } else {
        this.onToast(result.free ? SHOP.claimed : SHOP.bought);
      }
      this.update();
      return;
    }
    const equipped = this.store.data.wardrobe.slots[part.slot] === part.id;
    if (equipped) return;
    if (this.store.equipPart(part.slot, part.id)) {
      this.onToast(`${SHOP.equippedToast}：${part.name}`);
    }
    this.update();
  }

  update(): void {
    const wardrobe = this.store.data.wardrobe;
    const ownedCount = this.data.parts.filter((part) => wardrobe.owned.includes(part.id)).length;
    this.countChip.textContent = `${SHOP.outfitCount} · ${DRESS.ownedCount} ${ownedCount}/24`;
    for (const ref of this.cards) {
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
  }
}
