import type { Store } from '../../core/store.ts';
import { CODEX } from '../../core/strings.ts';
import {
  CODEX_CATEGORY_IDS,
  codexTarget,
  codexTotalOwned,
  codexTotalTarget,
  isCodexOpen,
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
  private progressFill: HTMLDivElement;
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
      const count = h('span', 'codex-chip-count', '');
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

    // 总进度：只统计本版可获得的三类
    const progressRow = h('div', 'codex-progress');
    const progressHead = h('div', 'codex-progress-head');
    progressHead.appendChild(h('span', 'codex-progress-label', CODEX.progress));
    this.progress = h('span', 'codex-progress-value', '');
    progressHead.appendChild(this.progress);
    progressRow.appendChild(progressHead);
    const track = h('div', 'codex-progress-track');
    this.progressFill = h('div', 'codex-progress-fill');
    track.appendChild(this.progressFill);
    progressRow.appendChild(track);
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
      if (!count) continue;
      if (isCodexOpen(id)) {
        count.textContent = `${this.owned(id).length}/${codexTarget(this.data, id)}`;
        chip.classList.remove('is-closed');
      } else {
        count.textContent = CODEX.openLater;
        chip.classList.add('is-closed');
      }
    }
    const total = codexTotalTarget(this.data);
    const got = codexTotalOwned(this.store.data.codex);
    this.progress.textContent = `${CODEX.totalPrefix} ${got}/${total}`;
    this.progressFill.style.width = `${Math.min(100, (got / Math.max(1, total)) * 100).toFixed(1)}%`;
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
        // 锁定卡只留一句来源，不再重复“尚未相遇”
        card.appendChild(
          h('span', 'codex-card-sub', isOwned ? entry.familyLabel : entry.unlockNote)
        );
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
      const note = this.noteFor(this.category, id);
      if (note) card.appendChild(h('span', 'codex-card-sub', note));
      this.grid.appendChild(card);
    });
    if (!isCodexOpen(this.category)) return;
    const source = CODEX.lockSource[this.category];
    const locked = Math.max(0, target - owned.length);
    for (let i = 0; i < locked; i++) {
      const card = h('div', 'codex-card is-locked');
      card.appendChild(h('span', 'codex-card-q', CODEX.lockedName));
      card.appendChild(h('span', 'codex-card-sub', source));
      this.grid.appendChild(card);
    }
  }

  /** 已收集卡片的一句说明：访客写介绍，纪念写味道 */
  private noteFor(category: CodexCategory, id: string): string {
    if (category === 'visitors') {
      return this.data.visitors.find((item) => item.id === id)?.intro ?? '';
    }
    if (category === 'mementos') {
      return this.data.mementos.find((item) => item.id === id)?.flavor ?? '';
    }
    return '';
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
    panel.appendChild(h('p', 'codex-detail-sub', entry.familyLabel));
    panel.appendChild(h('p', 'codex-detail-source', `${CODEX.source}：${entry.unlockNote}`));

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

    if (owned) {
      const remaining = Math.max(0, this.data.roster.length - this.owned('creatures').length);
      panel.appendChild(
        h('p', 'codex-detail-remaining', `${CODEX.remaining} ${remaining} ${CODEX.remainingUnit}`)
      );
    }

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
