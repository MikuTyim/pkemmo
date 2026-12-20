import type { Store } from '../../core/store.ts';
import { COOK_RECIPE_IDS } from '../../core/constants.ts';
import { INGREDIENT_NAMES } from '../../core/adventure.ts';
import { CODEX, EMPTY, RECIPE } from '../../core/strings.ts';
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
import type { RecipeDef } from '../../data/types.ts';
import { h } from '../dom.ts';
import { button as kitButton, meter, panel } from '../kit.ts';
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
  private progressLabel: HTMLSpanElement;
  private progress: HTMLSpanElement;
  private progressFill: HTMLDivElement;
  private signature = '';
  private achievementSignature = '';
  private recipeSignature = '';
  private creatureRefs: CreatureCardRef[] = [];
  private detail: HTMLDivElement | null = null;
  private detailRefs: Array<{ canvas: HTMLCanvasElement; entry: RosterEntry; stage: BodyGroup; owned: boolean }> = [];
  private detailEmblem: HTMLCanvasElement | null = null;
  private detailAtlasOff: (() => void) | null = null;

  constructor(store: Store, data: GameData) {
    this.store = store;
    this.data = data;
    this.el = h('div', 'page-codex');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', CODEX.title));
    head.appendChild(h('p', 'page-sub', CODEX.sub));
    this.el.appendChild(head);

    const tabs = h('div', 'kit-segmented codex-tabs');
    this.tabsEl = tabs;
    for (const id of CODEX_CATEGORY_IDS) {
      const chip = h('button', 'kit-segmented__item codex-chip');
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
    const progress = meter({ label: CODEX.progress, value: 0, max: 1 });
    progress.classList.add('codex-progress');
    this.progressLabel = progress.querySelector('.kit-meter__label') as HTMLSpanElement;
    this.progress = progress.querySelector('.kit-meter__value') as HTMLSpanElement;
    this.progressFill = progress.querySelector('.kit-meter__fill') as HTMLDivElement;
    this.el.appendChild(progress);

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
    // W4-06：家具图鉴按已拥有件陈列，不写 codex.furniture（G1 口径）
    if (category === 'furniture') return this.store.data.homestead.owned;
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
      this.progressLabel.textContent = CODEX.achievementCount;
      this.progress.textContent = `${got}/${total}`;
      this.progressFill.style.width = `${Math.min(100, (got / Math.max(1, total)) * 100).toFixed(1)}%`;
      return;
    }
    const total = codexTotalTarget();
    const got = codexTotalOwned(this.store.data.codex);
    this.progressLabel.textContent = CODEX.progress;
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
    if (this.category === 'recipes') {
      this.grid.classList.remove('is-achievements');
      this.grid.classList.remove('is-wall');
      this.renderRecipes(force);
      return;
    }
    if (this.category === 'achievements') {
      this.grid.classList.add('is-achievements');
      this.renderAchievements(force);
      return;
    }
    this.grid.classList.remove('is-achievements');
    this.grid.classList.toggle('is-wall', this.category === 'mementos');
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
        const canvas = document.createElement('canvas');
        canvas.className = 'codex-card-art';
        canvas.width = 144;
        canvas.height = 176;
        const open = (): void => this.openDetail(entry, isOwned);
        const card = panel({
          variant: 'flat',
          tappable: true,
          children: [
            canvas,
            h('span', 'codex-card-name', isOwned ? entry.name : CODEX.lockedName),
            // 锁定卡只留一句来源，不再重复“尚未相遇”
            h('span', 'codex-card-sub', isOwned ? entry.familyLabel : entry.unlockNote),
            ...(isOwned ? [this.cardStamps(entry)] : []),
          ],
          onClick: open,
        });
        card.classList.add('codex-card', 'creature-card', isOwned ? 'is-owned' : 'is-locked');
        this.grid.appendChild(card);
        this.creatureRefs.push({ entry, canvas, owned: isOwned });
      }
      return;
    }

    owned.forEach((id) => {
      const note = this.noteFor(this.category, id);
      const card = panel({
        variant: 'flat',
        children: [
          h('span', 'codex-card-mark', '◆'),
          h('span', 'codex-card-name', this.nameFor(this.category, id)),
          ...(note ? [h('span', 'codex-card-sub', note)] : []),
        ],
      });
      card.classList.add('codex-card', 'is-owned');
      // W4-04 纪念墙：点一下端详，展开一句文案
      if (this.category === 'mementos') {
        card.classList.add('is-tappable');
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.addEventListener('click', () => card.classList.toggle('is-muse'));
      }
      this.grid.appendChild(card);
    });
    if (!isCodexOpen(this.category)) return;
    const source = CODEX.lockSource[this.category];
    const locked = Math.max(0, target - owned.length);
    // W4-04 纪念墙 6 列：卡内宽只有 30–44px，「？？？」（66px）会撑破格子，锁位改用单字
    const lockedLabel = this.category === 'mementos' ? '？' : CODEX.lockedName;
    for (let i = 0; i < locked; i++) {
      const card = panel({
        variant: 'flat',
        children: [h('span', 'codex-card-q', lockedLabel), h('span', 'codex-card-sub', source)],
      });
      card.classList.add('codex-card', 'is-locked');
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
      const node = h('span', `kit-step${on ? ' is-done' : ''}${later ? ' is-later' : ''}`);
      node.appendChild(h('i', 'kit-step__dot'));
      node.appendChild(h('span', 'stamp-label', label));
      if (later) node.title = CODEX.stampLater;
      row.appendChild(node);
    }
    return row;
  }

  /* ---------------- V3.3-A 食谱：6 道开放，选料 → 开火 → 收下 ---------------- */

  private renderRecipes(force: boolean): void {
    this.store.ensurePantry();
    const signature = COOK_RECIPE_IDS.map((id) => {
      const check = this.store.cookCheck(id);
      return `${id}:${check.ok ? 1 : 0}:${this.store.data.codex.recipes.includes(id) ? 1 : 0}`;
    }).join(',');
    if (!force && signature === this.recipeSignature) {
      this.syncChips();
      return;
    }
    this.recipeSignature = signature;
    this.syncChips();
    this.grid.replaceChildren();
    this.creatureRefs = [];
    this.grid.appendChild(h('p', 'recipe-hint', RECIPE.hint));

    for (const id of COOK_RECIPE_IDS) {
      const recipe = this.data.recipes.find((item) => item.id === id);
      if (!recipe) continue;
      const check = this.store.cookCheck(id);
      const done = this.store.data.codex.recipes.includes(id);
      const card = panel({
        variant: 'flat',
        tappable: true,
        children: [
          h('span', 'recipe-mark', check.ok ? '◆' : '◇'),
          h('span', 'codex-card-name', recipe.name),
          h(
            'span',
            'codex-card-sub',
            recipe.ingredients
              .map((item) => `${INGREDIENT_NAMES[item.itemId] ?? item.itemId}×${item.qty}`)
              .join(' · ')
          ),
          h(
            'span',
            `recipe-state${check.ok ? ' is-ready' : ''}${done ? ' is-done' : ''}`,
            done ? RECIPE.done : check.ok ? RECIPE.ready : RECIPE.missing
          ),
        ],
        onClick: () => this.openRecipe(recipe),
      });
      card.classList.add('codex-card', 'recipe-card');
      if (done) card.classList.add('is-owned');
      this.grid.appendChild(card);
    }
  }

  private openRecipe(recipe: RecipeDef): void {
    this.closeDetail();
    const overlay = h('div', 'codex-detail recipe-detail');
    const sheet = h('div', 'kit-sheet codex-detail-card recipe-sheet');
    const close = kitButton({
      label: RECIPE.close,
      variant: 'ghost',
      size: 'sm',
      onClick: () => this.closeDetail(),
    });
    close.classList.add('codex-detail-close');
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) this.closeDetail();
    });
    sheet.appendChild(close);
    sheet.appendChild(h('h2', 'codex-detail-title', recipe.name));
    sheet.appendChild(h('p', 'codex-detail-sub', recipe.description));

    const list = h('div', 'recipe-stock');
    for (const item of recipe.ingredients) {
      const have = this.store.data.inventory[item.itemId] ?? 0;
      const row = h('div', `recipe-stock-row${have < item.qty ? ' is-short' : ''}`);
      row.appendChild(h('span', 'recipe-stock-name', INGREDIENT_NAMES[item.itemId] ?? item.itemId));
      row.appendChild(h('span', 'recipe-stock-num', `${RECIPE.stock} ${have} / ${RECIPE.need} ${item.qty}`));
      list.appendChild(row);
    }
    sheet.appendChild(list);

    const check = this.store.cookCheck(recipe.id);
    const cook = kitButton({
      label: RECIPE.cook,
      size: 'lg',
      disabled: !check.ok,
      onClick: () => this.cookNow(recipe, sheet),
    });
    sheet.appendChild(cook);
    overlay.appendChild(sheet);
    this.el.appendChild(overlay);
    this.detail = overlay;
  }

  private cookNow(recipe: RecipeDef, sheet: HTMLDivElement): void {
    const result = this.store.cookRecipe(recipe.id);
    if (!result) return;
    sheet.replaceChildren();
    const close = kitButton({
      label: RECIPE.close,
      variant: 'ghost',
      size: 'sm',
      onClick: () => this.closeDetail(),
    });
    close.classList.add('codex-detail-close');
    sheet.appendChild(close);
    if (!result.ok) {
      sheet.appendChild(h('h2', 'codex-detail-title', recipe.name));
      sheet.appendChild(h('p', 'codex-detail-sub', RECIPE.missing));
      sheet.appendChild(
        kitButton({ label: RECIPE.close, size: 'lg', onClick: () => this.closeDetail() })
      );
      return;
    }
    sheet.appendChild(h('h2', 'codex-detail-title', `${recipe.name} · ${RECIPE.result}`));
    sheet.appendChild(h('p', 'codex-detail-sub', result.reaction));
    sheet.appendChild(h('p', 'recipe-mood', `${RECIPE.mood} +${result.mood}`));
    sheet.appendChild(h('p', 'codex-detail-sub', RECIPE.hint));
    sheet.appendChild(
      kitButton({ label: RECIPE.take, size: 'lg', onClick: () => this.closeDetail() })
    );
    this.recipeSignature = '';
    this.render(true);
  }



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
      const empty = h('div', 'kit-empty');
      empty.appendChild(h('span', 'kit-empty__art'));
      empty.appendChild(h('div', 'kit-empty__title', EMPTY.achievementTitle));
      empty.appendChild(h('p', 'kit-empty__hint', EMPTY.achievementHint));
      this.grid.appendChild(empty);
      return;
    }

    for (const item of this.data.achievements) {
      const done = claimed.includes(item.id);
      const value = Math.min(item.target, Math.max(0, metrics[item.metric] ?? 0));

      const body = h('div', 'achievement-body');
      body.appendChild(h('h3', 'achievement-name', item.name));
      body.appendChild(h('p', 'achievement-cond', item.condition));

      const bar = meter({ label: '', value, max: item.target });
      bar.classList.add('achievement-meter');
      bar.querySelector('.kit-meter__head')?.remove();
      body.appendChild(bar);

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

      const card = panel({
        variant: 'list',
        children: [
          h(
            'span',
            'kit-badge achievement-seal',
            done ? CODEX.achievementSealDone : CODEX.achievementSealTodo
          ),
          body,
          h(
            'span',
            `achievement-state${done ? ' is-done' : ''}`,
            done ? CODEX.achievementDone : CODEX.achievementDoing
          ),
        ],
      });
      card.classList.add('achievement-card');
      if (done) card.classList.add('is-done');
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
    const sheet = h('div', 'kit-sheet codex-detail-card');
    const close = kitButton({
      label: CODEX.detailClose,
      variant: 'ghost',
      size: 'sm',
      onClick: () => this.closeDetail(),
    });
    close.classList.add('codex-detail-close');
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) this.closeDetail();
    });
    sheet.appendChild(close);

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
    sheet.appendChild(head);

    if (owned) {
      const plate = createNameplate(entry.family as CrownFamily);
      if (plate) sheet.appendChild(plate);
    }
    sheet.appendChild(h('p', 'codex-detail-source', `${CODEX.source}：${entry.unlockNote}`));
    sheet.appendChild(this.detailStamps(entry));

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
      sheet.appendChild(observation);
    }

    const stages = h('div', 'codex-stages');
    this.detailRefs = [];
    STAGE_KEYS.forEach((stage, index) => {
      const canvas = document.createElement('canvas');
      canvas.className = 'codex-stage-art';
      canvas.width = 184;
      canvas.height = 240;
      const stageCard = panel({
        variant: 'flat',
        children: [
          canvas,
          h('span', 'codex-stage-name', entry.stageNames[index]),
          h('p', 'codex-stage-note', owned ? entry.stageNotes[index] : CODEX.lockedStage),
        ],
      });
      stageCard.classList.add('codex-stage');
      stages.appendChild(stageCard);
      this.detailRefs.push({ canvas, entry, stage, owned });
    });
    sheet.appendChild(stages);

    if (owned) {
      const remaining = Math.max(0, this.data.roster.length - this.owned('creatures').length);
      sheet.appendChild(
        h('p', 'codex-detail-remaining', `${CODEX.remaining} ${remaining} ${CODEX.remainingUnit}`)
      );
    }

    overlay.appendChild(sheet);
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
}
