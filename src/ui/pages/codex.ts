import type { Store } from '../../core/store.ts';
import { CODEX, EMPTY } from '../../core/strings.ts';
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
import { onAtlasReady, paintEmblem } from '../../render/guestSign.ts';
import { createNameplate, paintCrown } from '../../render/identityMarks.ts';
import { observationFor } from '../../data/observations.ts';
import type { CrownFamily, CrownStage } from '../../data/identityArt.ts';
import { emptyState } from '../components.ts';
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
  private tabsEl: HTMLDivElement;
  private grid: HTMLDivElement;
  private progress: HTMLSpanElement;
  private progressFill: HTMLDivElement;
  private signature = '';
  private achievementSignature = '';
  private creatureRefs: CreatureCardRef[] = [];
  private detail: HTMLDivElement | null = null;
  private detailRefs: Array<{ canvas: HTMLCanvasElement; entry: RosterEntry; stage: BodyGroup; owned: boolean }> = [];
  private detailEmblem: HTMLCanvasElement | null = null;
  private detailAtlasOff: (() => void) | null = null;
  /** A2-G4 判读：单只 × 单档大图（仅 dev + ?debug=1 由 App 调起） */
  private stageView: HTMLDivElement | null = null;
  private stageViewArt: HTMLCanvasElement | null = null;
  private stageViewEmblem: HTMLCanvasElement | null = null;
  private stageViewRef: { entry: RosterEntry; stage: BodyGroup } | null = null;
  private stageViewAtlasOff: (() => void) | null = null;

  constructor(store: Store, data: GameData) {
    this.store = store;
    this.data = data;
    this.el = h('div', 'page-codex');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', CODEX.title));
    head.appendChild(h('p', 'page-sub', CODEX.sub));
    this.el.appendChild(head);

    const tabs = h('div', 'codex-tabs');
    this.tabsEl = tabs;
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
        this.signature = '';
        this.achievementSignature = '';
        this.syncChips();
        this.render(true);
        this.revealChip(chip);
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

  /** 6 个分类在 360 宽需要横滑：选中后把 chip 滚进可视区 */
  private revealChip(chip: HTMLButtonElement): void {
    const tabs = this.tabsEl;
    const left = chip.offsetLeft;
    const right = left + chip.offsetWidth;
    if (left < tabs.scrollLeft) {
      tabs.scrollLeft = Math.max(0, left - 8);
    } else if (right > tabs.scrollLeft + tabs.clientWidth) {
      tabs.scrollLeft = right - tabs.clientWidth + 8;
    }
  }

  private owned(category: CodexCategory): string[] {
    if (category === 'achievements') return [];
    return this.store.data.codex[category];
  }

  private syncChips(): void {
    for (const id of CODEX_CATEGORY_IDS) {
      const chip = this.chips.get(id);
      if (!chip) continue;
      chip.classList.toggle('is-current', id === this.category);
      const count = chip.querySelector('.codex-chip-count');
      if (!count) continue;
      if (id === 'achievements') {
        // 成就第 6 分类，不计入 50 分母
        count.textContent = `${this.store.data.achievements.claimed.length}/${this.data.achievements.length}`;
        chip.classList.remove('is-closed');
      } else if (isCodexOpen(id)) {
        count.textContent = `${this.owned(id).length}/${codexTarget(this.data, id)}`;
        chip.classList.remove('is-closed');
      } else {
        count.textContent = CODEX.openLater;
        chip.classList.add('is-closed');
      }
    }
    if (this.category === 'achievements') {
      const got = this.store.data.achievements.claimed.length;
      const total = this.data.achievements.length;
      this.progress.textContent = `${CODEX.achievementCount} ${got}/${total}`;
      this.progressFill.style.width = `${Math.min(100, (got / Math.max(1, total)) * 100).toFixed(1)}%`;
      return;
    }
    const total = codexTotalTarget();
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
      case 'achievements':
        return this.data.achievements.find((item) => item.id === id)?.name ?? id;
    }
  }

  private render(force: boolean): void {
    if (this.category === 'achievements') {
      this.grid.classList.add('is-achievements');
      this.renderAchievements(force);
      return;
    }
    this.grid.classList.remove('is-achievements');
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
        if (isOwned) card.appendChild(this.cardStamps(entry));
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

  /* ---------------- 印记（本版 2 枚，另 2 枚留灰位） ---------------- */

  /** 初见=已入册；同行=通过远行或访客来源入册；知味/同框等名册切换版本 */
  private stampState(entry: RosterEntry): { first: boolean; together: boolean } {
    const owned = this.store.data.codex.creatures.includes(entry.id);
    const kind = entry.unlock.kind;
    return { first: owned, together: owned && (kind === 'adventure' || kind === 'visitor') };
  }

  private cardStamps(entry: RosterEntry): HTMLElement {
    const state = this.stampState(entry);
    const row = h('span', 'codex-stamp-dots');
    row.appendChild(h('i', `stamp-dot${state.first ? ' is-on' : ''}`));
    row.appendChild(h('i', `stamp-dot${state.together ? ' is-on' : ''}`));
    return row;
  }

  private detailStamps(entry: RosterEntry): HTMLElement {
    const state = this.stampState(entry);
    const row = h('div', 'codex-stamps');
    const defs: Array<[string, boolean, boolean]> = [
      [CODEX.stampFirst, state.first, false],
      [CODEX.stampTogether, state.together, false],
      [CODEX.stampTaste, false, true],
      [CODEX.stampFrame, false, true],
    ];
    for (const [label, on, later] of defs) {
      const node = h('span', `codex-stamp${on ? ' is-on' : ''}${later ? ' is-later' : ''}`);
      node.appendChild(h('i', 'stamp-mark'));
      node.appendChild(h('span', 'stamp-label', label));
      if (later) node.title = CODEX.stampLater;
      row.appendChild(node);
    }
    return row;
  }

  /* ---------------- 成就：图鉴第 6 分类，不计入 50 分母 ---------------- */

  private renderAchievements(force: boolean): void {
    const metrics = this.store.achievementMetrics();
    const claimed = this.store.data.achievements.claimed;
    const signature = `${claimed.join(',')}|${this.data.achievements
      .map((item) => Math.min(item.target, metrics[item.metric] ?? 0))
      .join(',')}`;
    if (!force && signature === this.achievementSignature) {
      this.syncChips();
      return;
    }
    this.achievementSignature = signature;
    this.syncChips();
    this.grid.replaceChildren();
    this.creatureRefs = [];

    if (this.data.achievements.length === 0) {
      this.grid.appendChild(
        emptyState({ title: EMPTY.achievementTitle, hint: EMPTY.achievementHint })
      );
      return;
    }

    for (const item of this.data.achievements) {
      const done = claimed.includes(item.id);
      const value = Math.min(item.target, Math.max(0, metrics[item.metric] ?? 0));
      const card = h('article', `achievement-card${done ? ' is-done' : ''}`);
      card.appendChild(h('span', 'achievement-seal', done ? CODEX.achievementSealDone : CODEX.achievementSealTodo));

      const body = h('div', 'achievement-body');
      body.appendChild(h('h3', 'achievement-name', item.name));
      body.appendChild(h('p', 'achievement-cond', item.condition));

      const track = h('div', 'achievement-track');
      const fill = h('div', 'achievement-fill');
      fill.style.width = `${Math.round((value / Math.max(1, item.target)) * 100)}%`;
      track.appendChild(fill);
      body.appendChild(track);

      const meta = h('div', 'achievement-meta');
      meta.appendChild(h('span', 'achievement-progress', `${value}/${item.target}`));
      meta.appendChild(
        h(
          'span',
          'achievement-reward',
          `${CODEX.achievementReward} ${item.coins} ${CODEX.achievementRewardUnit}`
        )
      );
      body.appendChild(meta);
      card.appendChild(body);
      card.appendChild(
        h(
          'span',
          `achievement-state${done ? ' is-done' : ''}`,
          done ? CODEX.achievementDone : CODEX.achievementDoing
        )
      );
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
    // 族冠只在已入册时挂，剪影不泄露族别
    if (owned) {
      paintCrown(
        ctx,
        entry.family as CrownFamily,
        stage as CrownStage,
        { x: w / 2, groundY: hgt - 2, height: hgt - 8 },
        () => this.paintDetail()
      );
    }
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

    // 二级头：族徽（64 逻辑 px）＋ 名字/族名；未入册只出剪影，不挂徽与冠
    const head = h('div', 'codex-detail-head');
    this.detailEmblem = document.createElement('canvas');
    this.detailEmblem.className = 'codex-detail-emblem';
    this.detailEmblem.width = 128;
    this.detailEmblem.height = 128;
    head.appendChild(this.detailEmblem);
    const headText = h('div', 'codex-detail-headtext');
    headText.appendChild(h('h2', 'codex-detail-title', owned ? entry.name : CODEX.lockedName));
    headText.appendChild(h('p', 'codex-detail-sub', entry.familyLabel));
    head.appendChild(headText);
    panel.appendChild(head);

    if (owned) {
      const plate = createNameplate(entry.family as CrownFamily);
      if (plate) panel.appendChild(plate);
    }
    panel.appendChild(h('p', 'codex-detail-source', `${CODEX.source}：${entry.unlockNote}`));
    panel.appendChild(this.detailStamps(entry));

    // 观察：到访 0 次只出占位，不泄露观察文与名字（A2-B-07）；重复到访不重复解锁
    if (owned) {
      const state = this.store.observationState(entry.id);
      const observation = h('div', 'codex-observation');
      observation.appendChild(h('span', 'codex-observation-label', CODEX.observation));
      const text = state.unlocked ? observationFor(entry.id)?.text ?? '' : '';
      observation.appendChild(
        h(
          'p',
          `codex-observation-text${state.unlocked ? '' : ' is-locked'}`,
          state.unlocked ? text : CODEX.observationHint
        )
      );
      observation.appendChild(
        h(
          'span',
          'codex-observation-meta',
          `${CODEX.visits} ${state.visits} ${CODEX.visitsUnit}`
        )
      );
      panel.appendChild(observation);
    }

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
    this.detailAtlasOff = onAtlasReady(() => this.paintDetail());
    window.setTimeout(() => this.paintDetail(), 400);
  }

  private paintDetail(): void {
    for (const ref of this.detailRefs) {
      this.paintCanvas(ref.canvas, ref.entry, ref.stage, ref.owned);
    }
    if (this.detailEmblem && this.detailRefs[0]?.owned) {
      // 图鉴二级不按 artFamily 回落：族徽查表键是 family
      paintEmblem(this.detailEmblem, this.detailRefs[0].entry.family, 64);
    }
  }

  private closeDetail(): void {
    if (this.detail) {
      this.detail.remove();
      this.detail = null;
      this.detailRefs = [];
      this.detailEmblem = null;
    }
    if (this.detailAtlasOff) {
      this.detailAtlasOff();
      this.detailAtlasOff = null;
    }
  }

  /**
   * A2-G4 人工判读：把任意一只名册成员锁到指定档位，出单张大图。
   *
   * - 只给 dev 构建 + `?debug=1` 的调试桥调用，正式游玩没有任何入口；
   * - 只改 DOM，不写存档、不动图鉴解锁状态；
   * - 未入册的只也按「已入册」口径出族冠/族徽/名牌，保证六族判读不被解锁进度挡住；
   * - `artFamily` 决定体型（三素体），`family` 决定族冠===族徽配色，两者分开标注。
   */
  debugStageView(id: string, stage: string): boolean {
    const entry = this.data.roster.find((item) => item.id === id) ?? null;
    if (!entry) return false;
    if (stage !== 's1' && stage !== 's2' && stage !== 's3') return false;
    this.debugCloseStageView();

    const bodyStage = stage as BodyGroup;
    const index = STAGE_KEYS.indexOf(bodyStage);
    const overlay = h('div', 'codex-stageview');
    overlay.dataset.beastId = entry.id;
    overlay.dataset.stage = bodyStage;
    overlay.dataset.family = entry.family;
    overlay.dataset.artFamily = entry.artFamily;

    const card = h('div', 'codex-stageview-card');
    const head = h('div', 'codex-stageview-head');
    const emblem = document.createElement('canvas');
    emblem.className = 'codex-stageview-emblem';
    emblem.width = 128;
    emblem.height = 128;
    head.appendChild(emblem);

    const label = h('div', 'codex-stageview-label');
    label.appendChild(h('h2', 'codex-stageview-title', `${entry.id} · ${entry.name}`));
    label.appendChild(
      h(
        'p',
        'codex-stageview-sub',
        `${entry.familyLabel} · ${entry.stageNames[index]} · ${bodyStage}`
      )
    );
    head.appendChild(label);

    const close = h('button', 'codex-stageview-close', '关闭');
    close.type = 'button';
    close.addEventListener('click', () => this.debugCloseStageView());
    head.appendChild(close);
    card.appendChild(head);

    const art = document.createElement('canvas');
    art.className = 'codex-stageview-art';
    art.width = 600;
    art.height = 780;
    card.appendChild(art);

    const plate = createNameplate(entry.family as CrownFamily);
    if (plate) card.appendChild(plate);

    card.appendChild(
      h(
        'p',
        'codex-stageview-meta',
        `族冠 ${entry.family}·${bodyStage} ｜ 体型 ${entry.artFamily} ｜ 档位 ${index + 1}/3`
      )
    );
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    this.stageView = overlay;
    this.stageViewArt = art;
    this.stageViewEmblem = emblem;
    this.stageViewRef = { entry, stage: bodyStage };
    this.paintStageView();
    this.stageViewAtlasOff = onAtlasReady(() => this.paintStageView());
    window.setTimeout(() => this.paintStageView(), 400);
    return true;
  }

  /** 关闭判读大图；未打开时返回 false */
  debugCloseStageView(): boolean {
    if (!this.stageView) return false;
    this.stageView.remove();
    this.stageView = null;
    this.stageViewArt = null;
    this.stageViewEmblem = null;
    this.stageViewRef = null;
    if (this.stageViewAtlasOff) {
      this.stageViewAtlasOff();
      this.stageViewAtlasOff = null;
    }
    return true;
  }

  /** 当前判读大图的锁档状态，供 QA 脚本断言 */
  debugStageViewInfo(): { id: string; stage: BodyGroup } | null {
    if (!this.stageViewRef) return null;
    return { id: this.stageViewRef.entry.id, stage: this.stageViewRef.stage };
  }

  private paintStageView(): void {
    const ref = this.stageViewRef;
    const canvas = this.stageViewArt;
    if (!ref || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width / 2;
    const hgt = canvas.height / 2;
    const groundY = hgt - 18;
    const height = hgt - 44;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    drawPuppet(
      ctx,
      {
        family: ref.entry.artFamily,
        stage: ref.stage,
        slots: {},
        palettePrimary: ref.entry.palette,
        pattern: 0,
        back: 0,
        eyes: 0,
        mood: 60,
      },
      { t: 0, happy: 0, entrance: 1, mood: 60 },
      w / 2,
      groundY,
      { height }
    );
    paintCrown(
      ctx,
      ref.entry.family as CrownFamily,
      ref.stage as CrownStage,
      { x: w / 2, groundY, height },
      () => this.paintStageView()
    );
    if (this.stageViewEmblem) paintEmblem(this.stageViewEmblem, ref.entry.family, 64);
  }
}
