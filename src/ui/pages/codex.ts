import type { Store } from '../../core/store.ts';
import { CODEX } from '../../core/strings.ts';
import {
  CODEX_CATEGORY_IDS,
  codexTarget,
  type CodexCategory,
  type GameData,
} from '../../data/index.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

export class CodexPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private data: GameData;
  private category: CodexCategory = 'creatures';
  private chips = new Map<CodexCategory, HTMLButtonElement>();
  private grid: HTMLDivElement;
  private progress: HTMLSpanElement;
  private signature = '';

  constructor(store: Store, data: GameData) {
    this.store = store;
    this.data = data;
    this.el = h('div', 'page-codex');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', CODEX.title));
    head.appendChild(h('p', 'page-sub', CODEX.sub));
    this.el.appendChild(head);

    const tabs = h('div', 'codex-tabs');
    for (const id of CODEX_CATEGORY_IDS) {
      const chip = h('button', 'codex-chip');
      chip.type = 'button';
      chip.dataset.category = id;
      chip.appendChild(h('span', 'codex-chip-name', CODEX.categories[id]));
      const count = h('span', 'codex-chip-count', '0/0');
      chip.appendChild(count);
      chip.addEventListener('click', () => {
        this.category = id;
        this.syncChips();
        this.render(true);
      });
      tabs.appendChild(chip);
      this.chips.set(id, chip);
    }
    this.el.appendChild(tabs);

    const progressRow = h('div', 'codex-progress');
    progressRow.appendChild(h('span', 'codex-progress-label', CODEX.progress));
    this.progress = h('span', 'codex-progress-value', '');
    progressRow.appendChild(this.progress);
    this.el.appendChild(progressRow);

    this.grid = h('div', 'codex-grid');
    this.el.appendChild(this.grid);

    this.update();
  }

  update(): void {
    this.render(false);
  }

  private owned(category: CodexCategory): string[] {
    return this.store.data.codex[category];
  }

  private syncChips(): void {
    for (const id of CODEX_CATEGORY_IDS) {
      const chip = this.chips.get(id);
      if (!chip) continue;
      chip.classList.toggle('is-current', id === this.category);
      const count = chip.querySelector('.codex-chip-count');
      if (count) count.textContent = `${this.owned(id).length}/${codexTarget(this.data, id)}`;
    }
  }

  private nameFor(category: CodexCategory, id: string): string {
    switch (category) {
      case 'creatures':
        return this.data.species.find((item) => item.id === id)?.name ?? id;
      case 'visitors':
        return this.data.visitors.find((item) => item.id === id)?.name ?? id;
      case 'recipes':
        return this.data.recipes.find((item) => item.id === id)?.name ?? id;
      case 'furniture':
        return this.data.furniture.find((item) => item.id === id)?.name ?? id;
      case 'mementos':
        return this.data.mementos.find((item) => item.id === id)?.name ?? id;
    }
  }

  private render(force: boolean): void {
    const owned = this.owned(this.category);
    const target = codexTarget(this.data, this.category);
    const signature = `${this.category}:${owned.join(',')}:${target}`;
    if (!force && signature === this.signature) {
      this.syncChips();
      return;
    }
    this.signature = signature;
    this.syncChips();
    this.progress.textContent = `${CODEX.owned} ${owned.length} / ${target}`;

    this.grid.replaceChildren();
    owned.forEach((id) => {
      const card = h('div', 'codex-card is-owned');
      card.appendChild(h('span', 'codex-card-mark', '◆'));
      card.appendChild(h('span', 'codex-card-name', this.nameFor(this.category, id)));
      this.grid.appendChild(card);
    });
    const locked = Math.max(0, target - owned.length);
    for (let i = 0; i < locked; i++) {
      const card = h('div', 'codex-card is-locked');
      card.appendChild(h('span', 'codex-card-q', '?'));
      card.appendChild(h('span', 'codex-card-lock', CODEX.locked));
      this.grid.appendChild(card);
    }
  }
}
