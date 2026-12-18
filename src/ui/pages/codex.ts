import type { Store } from '../../core/store.ts';
import { CODEX } from '../../core/strings.ts';
import {
  CODEX_CATEGORY_IDS,
  codexTarget,
  type CodexCategory,
  type GameData,
  type RosterEntry,
} from '../../data/index.ts';
import { drawPuppet, type BodyGroup } from '../../render/sprite.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

interface CreatureCardRef {
  entry: RosterEntry;
  canvas: HTMLCanvasElement;
  owned: boolean;
}

const STAGE_KEYS: BodyGroup[] = ['s1', 's2', 's3'];

export class CodexPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private data: GameData;
  private category: CodexCategory = 'creatures';
  private chips = new Map<CodexCategory, HTMLButtonElement>();
  private grid: HTMLDivElement;
  private progress: HTMLSpanElement;
  private signature = '';
  private creatureRefs: CreatureCardRef[] = [];
  private detail: HTMLDivElement | null = null;
  private detailRefs: Array<{ canvas: HTMLCanvasElement; entry: RosterEntry; stage: BodyGroup; owned: boolean }> = [];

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
        this.closeDetail();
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
    this.paintCards();
    this.paintDetail();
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
        return this.data.roster.find((item) => item.id === id)?.name ?? id;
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
    this.creatureRefs = [];

    if (this.category === 'creatures') {
      for (const entry of this.data.roster) {
        const isOwned = owned.includes(entry.id);
        const card = h('div', `codex-card creature-card ${isOwned ? 'is-owned' : 'is-locked'}`);
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        const canvas = document.createElement('canvas');
        canvas.className = 'codex-card-art';
        canvas.width = 144;
        canvas.height = 176;
        card.appendChild(canvas);
        card.appendChild(h('span', 'codex-card-name', isOwned ? entry.name : CODEX.lockedName));
        card.appendChild(h('span', 'codex-card-sub', entry.familyLabel));
        const open = (): void => this.openDetail(entry, isOwned);
        card.addEventListener('click', open);
        card.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open();
          }
        });
        this.grid.appendChild(card);
        this.creatureRefs.push({ entry, canvas, owned: isOwned });
      }
      return;
    }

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

  private paintCards(): void {
    for (const ref of this.creatureRefs) this.paintCanvas(ref.canvas, ref.entry, 's1', ref.owned);
  }

  private paintCanvas(
    canvas: HTMLCanvasElement,
    entry: RosterEntry,
    stage: BodyGroup,
    owned: boolean
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width / 2;
    const hgt = canvas.height / 2;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    drawPuppet(
      ctx,
      {
        family: entry.artFamily,
        stage,
        slots: {},
        palettePrimary: entry.palette,
        pattern: 0,
        back: 0,
        eyes: 0,
        mood: 60,
      },
      { t: 0, happy: 0, entrance: 1, mood: 60 },
      w / 2,
      hgt - 2,
      { height: hgt - 8, silhouette: !owned }
    );
  }

  private openDetail(entry: RosterEntry, owned: boolean): void {
    this.closeDetail();
    const overlay = h('div', 'codex-detail');
    const panel = h('div', 'codex-detail-card');
    const close = h('button', 'codex-detail-close', CODEX.detailClose);
    close.type = 'button';
    close.addEventListener('click', () => this.closeDetail());
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) this.closeDetail();
    });
    panel.appendChild(close);

    const title = h('h2', 'codex-detail-title', owned ? entry.name : CODEX.lockedName);
    panel.appendChild(title);
    panel.appendChild(
      h('p', 'codex-detail-sub', `${entry.familyLabel} · ${entry.id}${owned ? '' : ` · ${CODEX.locked}`}`)
    );
    panel.appendChild(
      h('p', 'codex-detail-unlock', `${CODEX.unlock}：${entry.unlockNote}`)
    );

    const stages = h('div', 'codex-stages');
    this.detailRefs = [];
    STAGE_KEYS.forEach((stage, index) => {
      const stageCard = h('div', 'codex-stage');
      const canvas = document.createElement('canvas');
      canvas.className = 'codex-stage-art';
      canvas.width = 184;
      canvas.height = 240;
      stageCard.appendChild(canvas);
      stageCard.appendChild(h('span', 'codex-stage-name', entry.stageNames[index]));
      stageCard.appendChild(
        h('p', 'codex-stage-note', owned ? entry.stageNotes[index] : CODEX.lockedStage)
      );
      stages.appendChild(stageCard);
      this.detailRefs.push({ canvas, entry, stage, owned });
    });
    panel.appendChild(stages);

    overlay.appendChild(panel);
    this.el.appendChild(overlay);
    this.detail = overlay;
    this.paintDetail();
    window.setTimeout(() => this.paintDetail(), 400);
  }

  private paintDetail(): void {
    for (const ref of this.detailRefs) {
      this.paintCanvas(ref.canvas, ref.entry, ref.stage, ref.owned);
    }
  }

  private closeDetail(): void {
    if (this.detail) {
      this.detail.remove();
      this.detail = null;
      this.detailRefs = [];
    }
  }
}
