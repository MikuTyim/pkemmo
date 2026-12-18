import { emit } from '../core/events.ts';
import {
  BRAND_NAME,
  COLORS,
  SPECIES_IDS,
  SPECIES_INIT,
  type SpeciesId,
} from '../core/constants.ts';
import {
  appearanceFromSeed,
  comboIndex,
  createSeed,
  parseSeed,
  seedToHex,
  type Appearance,
} from '../core/rng.ts';
import {
  APPEARANCE_TEXT,
  COLOR_NAMES,
  CREATE,
  HOME,
  RANDOM_NAMES,
  SPECIES_TEXT,
} from '../core/strings.ts';
import type { CreatureLook } from '../render/creature.ts';
import { drawPuppet } from '../render/sprite.ts';
import { h } from './dom.ts';
import { buildLook } from './look.ts';

export interface CreateDraft {
  name: string;
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
}

type NameErrorKey = keyof typeof CREATE.nameErrors;

export function validateName(raw: string): NameErrorKey | null {
  const chars = Array.from(raw);
  if (chars.length === 0) return 'empty';
  if (chars.length < 2) return 'short';
  if (chars.length > 8) return 'long';
  if (!/^[\u4e00-\u9fa5A-Za-z0-9]+$/.test(raw)) return 'invalid';
  if (/^[0-9]+$/.test(raw)) return 'numeric';
  return null;
}

export class CreateFlow {
  readonly el: HTMLDivElement;
  private step = 1;
  private species: SpeciesId | null = null;
  private name = '';
  private colorIndex = 0;
  private appearance: Appearance = appearanceFromSeed(createSeed());

  private stepTrack: HTMLDivElement;
  private titleEl: HTMLHeadingElement;
  private subEl: HTMLParagraphElement;
  private stage: HTMLDivElement;
  private panel: HTMLDivElement;
  private prevBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private nameError: HTMLParagraphElement | null = null;
  private nameCount: HTMLSpanElement | null = null;

  constructor(
    private onPreview: (look: CreatureLook | null) => void,
    private onDone: (draft: CreateDraft) => void
  ) {
    this.el = h('div', 'screen create');

    const head = h('div', 'create-head');
    const brandLine = h('div', 'brand-line');
    brandLine.appendChild(h('span', 'brand-seal'));
    brandLine.appendChild(h('span', 'brand-name', BRAND_NAME));
    brandLine.appendChild(h('span', 'brand-tag', CREATE.brandTag));
    head.appendChild(brandLine);

    this.stepTrack = h('div', 'step-track');
    head.appendChild(this.stepTrack);

    this.titleEl = h('h1', 'create-title');
    this.subEl = h('p', 'create-sub');
    head.appendChild(this.titleEl);
    head.appendChild(this.subEl);
    this.el.appendChild(head);

    this.stage = h('div', 'create-stage');
    this.el.appendChild(this.stage);

    this.panel = h('div', 'create-panel');
    this.el.appendChild(this.panel);

    const foot = h('div', 'create-foot');
    this.prevBtn = h('button', 'btn btn-ghost', CREATE.prev);
    this.prevBtn.type = 'button';
    this.prevBtn.addEventListener('click', () => {
      if (this.step > 1) {
        this.step -= 1;
        emit('ui.tap');
        this.render();
      }
    });
    this.nextBtn = h('button', 'btn btn-primary', CREATE.next);
    this.nextBtn.type = 'button';
    this.nextBtn.addEventListener('click', () => this.next());
    foot.appendChild(this.prevBtn);
    foot.appendChild(this.nextBtn);
    this.el.appendChild(foot);

    this.render();
  }

  private next(): void {
    if (this.step === 1) {
      if (!this.species) return;
    }
    if (this.step === 2) {
      if (validateName(this.name) !== null) return;
    }
    if (this.step === 5) {
      if (!this.species) return;
      emit('create.confirm');
      this.onDone({
        name: this.name,
        species: this.species,
        colorIndex: this.colorIndex,
        appearance: this.appearance,
      });
      return;
    }
    this.step += 1;
    emit('ui.tap');
    this.render();
  }

  private render(): void {
    this.renderTrack();
    const labels = [
      [CREATE.s1Title, CREATE.s1Sub],
      [CREATE.s2Title, CREATE.s2Sub],
      [CREATE.s3Title, CREATE.s3Sub],
      [CREATE.s4Title, CREATE.s4Sub],
      [CREATE.s5Title, CREATE.s5Sub],
    ][this.step - 1];
    this.titleEl.textContent = labels[0];
    this.subEl.textContent = labels[1];
    this.prevBtn.style.visibility = this.step === 1 ? 'hidden' : 'visible';
    this.nextBtn.textContent = this.step === 5 ? CREATE.s5Start : CREATE.next;
    this.nextBtn.classList.toggle('is-disabled', !this.canNext());
    this.stage.replaceChildren();
    this.panel.replaceChildren();
    this.nameError = null;
    this.nameCount = null;

    if (this.step === 1) this.renderSpecies();
    else if (this.step === 2) this.renderName();
    else if (this.step === 3) this.renderColor();
    else if (this.step === 4) this.renderAppearance();
    else this.renderConfirm();

    this.onPreview(this.step === 1 ? null : this.currentLook());
  }

  private renderTrack(): void {
    this.stepTrack.replaceChildren();
    CREATE.steps.forEach((label, i) => {
      const n = i + 1;
      const item = h('div', 'step-item');
      if (n === this.step) item.classList.add('is-active');
      if (n < this.step) item.classList.add('is-done');
      item.appendChild(h('span', 'step-dot', String(n)));
      item.appendChild(h('span', 'step-label', label));
      this.stepTrack.appendChild(item);
    });
  }

  private canNext(): boolean {
    if (this.step === 1) return this.species !== null;
    if (this.step === 2) return validateName(this.name) === null;
    return true;
  }

  private currentLook() {
    if (!this.species) return null;
    return buildLook({
      species: this.species,
      colorIndex: this.colorIndex,
      appearance: this.appearance,
      level: 1,
    });
  }

  private renderSpecies(): void {
    const grid = h('div', 'species-grid');
    SPECIES_IDS.forEach((id) => {
      const card = h('button', 'species-card');
      card.type = 'button';
      if (this.species === id) card.classList.add('is-selected');
      const cvs = h('canvas', 'sp-canvas');
      cvs.width = 400;
      cvs.height = 420;
      card.appendChild(cvs);
      card.appendChild(h('div', 'sp-name', SPECIES_TEXT[id].name));
      card.appendChild(h('div', 'sp-motif', SPECIES_TEXT[id].motif));
      card.appendChild(h('div', 'sp-tendency', SPECIES_TEXT[id].tendency));
      const mini = h('div', 'sp-mini');
      const init = SPECIES_INIT[id];
      [
        [HOME.stats.vigor, init.vigor],
        [HOME.stats.wit, init.wit],
        [HOME.stats.bond, init.bond],
      ].forEach(([label, value]) => {
        const chip = h('span', 'sp-mini-chip');
        chip.appendChild(h('i', '', label as string));
        chip.appendChild(h('b', '', String(value)));
        mini.appendChild(chip);
      });
      card.appendChild(mini);
      card.addEventListener('click', () => {
        this.species = id;
        emit('ui.tap');
        this.stage.querySelectorAll('.species-card').forEach((node) => {
          node.classList.toggle('is-selected', node === card);
        });
        this.nextBtn.classList.toggle('is-disabled', !this.canNext());
      });
      grid.appendChild(card);
      // 每张卡画自己的彩色立绘，不依赖画布中心那张固定的预览
      const paint = (): boolean => {
        const ctx = cvs.getContext('2d');
        if (!ctx) return false;
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        ctx.clearRect(0, 0, 200, 210);
        return drawPuppet(
          ctx,
          {
            family: id,
            stage: 's1',
            slots: {},
            palettePrimary: this.colorIndex,
            pattern: 0,
            back: 0,
            eyes: 0,
            mood: 60,
          },
          { t: 0, happy: 0, entrance: 1, mood: 60 },
          100,
          198,
          { height: 180 }
        );
      };
      const retry = (attempt: number): void => {
        if (paint() || attempt >= 20) return;
        window.setTimeout(() => retry(attempt + 1), 100);
      };
      requestAnimationFrame(() => retry(0));
    });
    this.stage.appendChild(grid);
  }

  private renderName(): void {
    const wrap = h('div', 'name-wrap');
    const field = h('div', 'name-field');
    const input = h('input', 'name-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = CREATE.s2Placeholder;
    input.value = this.name;
    field.appendChild(input);
    this.nameCount = h('span', 'name-count', `${Array.from(this.name).length} / 8`);
    field.appendChild(this.nameCount);
    wrap.appendChild(field);

    this.nameError = h('p', 'name-error');
    wrap.appendChild(this.nameError);

    const tools = h('div', 'name-tools');
    const randomBtn = h('button', 'btn btn-small', CREATE.s2Random);
    randomBtn.type = 'button';
    randomBtn.addEventListener('click', () => {
      const pool = RANDOM_NAMES[this.species ?? 'bud'];
      const current = this.name;
      const candidates = pool.filter((n) => n !== current);
      this.name = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
      input.value = this.name;
      emit('ui.tap');
      this.refreshNameState(input);
    });
    tools.appendChild(randomBtn);
    wrap.appendChild(tools);
    this.panel.appendChild(wrap);

    const refresh = () => this.refreshNameState(input);
    input.addEventListener('input', refresh);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && validateName(this.name) === null) this.next();
    });
    this.refreshNameState(input);
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
  }

  private refreshNameState(input: HTMLInputElement): void {
    this.name = input.value;
    const err = validateName(this.name);
    if (this.nameError) {
      this.nameError.textContent = err ? CREATE.nameErrors[err] : '';
      this.nameError.classList.toggle('is-visible', err !== null);
      this.nameError.classList.toggle('is-hint', err === 'empty');
    }
    if (this.nameCount) {
      this.nameCount.textContent = `${Array.from(this.name).length} / 8`;
    }
    this.nextBtn.classList.toggle('is-disabled', err !== null);
    this.nextBtn.disabled = false;
  }

  private renderColor(): void {
    const grid = h('div', 'swatch-grid');
    COLORS.forEach((hex, i) => {
      const item = h('button', 'swatch');
      item.type = 'button';
      if (i === this.colorIndex) item.classList.add('is-selected');
      const dot = h('span', 'swatch-dot');
      dot.style.background = hex;
      item.appendChild(dot);
      item.appendChild(h('span', 'swatch-name', COLOR_NAMES[i]));
      item.addEventListener('click', () => {
        this.colorIndex = i;
        emit('ui.tap');
        grid.querySelectorAll('.swatch').forEach((node, idx) => {
          node.classList.toggle('is-selected', idx === i);
        });
        this.onPreview(this.currentLook());
      });
      grid.appendChild(item);
    });
    this.panel.appendChild(grid);
  }

  private renderAppearance(): void {
    const info = h('div', 'look-info');
    const left = h('div', 'look-left');
    left.appendChild(h('div', 'look-combo', `${CREATE.s4Combo} #${comboIndex(this.appearance)} / 36`));
    const parts = [
      APPEARANCE_TEXT.crowns[this.appearance.crown],
      APPEARANCE_TEXT.backs[this.appearance.back],
      APPEARANCE_TEXT.patterns[this.appearance.pattern],
      APPEARANCE_TEXT.eyes[this.appearance.eyes],
    ];
    left.appendChild(h('div', 'look-parts', parts.join(' · ')));
    left.appendChild(
      h(
        'div',
        'look-seed',
        `${CREATE.s4SeedLabel} ${seedToHex(this.appearance.seed)}`
      )
    );
    info.appendChild(left);

    const dice = h('button', 'dice-btn');
    dice.type = 'button';
    dice.setAttribute('aria-label', CREATE.s4Reroll);
    const diceFace = h('span', 'dice-face');
    for (let i = 0; i < 5; i++) diceFace.appendChild(h('i', 'dice-pip'));
    dice.appendChild(diceFace);
    dice.addEventListener('click', () => {
      this.appearance = appearanceFromSeed(createSeed());
      emit('ui.tap');
      this.render();
    });
    info.appendChild(dice);
    this.panel.appendChild(info);

    const seedRow = h('div', 'seed-row');
    const seedInput = h('input', 'seed-input');
    seedInput.type = 'text';
    seedInput.value = seedToHex(this.appearance.seed);
    seedInput.spellcheck = false;
    seedInput.autocomplete = 'off';
    seedInput.setAttribute('aria-label', CREATE.s4SeedLabel);
    seedRow.appendChild(seedInput);
    const apply = h('button', 'btn btn-small', CREATE.s4SeedApply);
    apply.type = 'button';
    const error = h('p', 'seed-error');
    const applySeed = () => {
      const parsed = parseSeed(seedInput.value);
      if (parsed === null) {
        error.textContent = CREATE.seedInvalid;
        error.classList.add('is-visible');
        emit('ui.error');
        return;
      }
      this.appearance = appearanceFromSeed(parsed);
      emit('ui.tap');
      this.render();
    };
    apply.addEventListener('click', applySeed);
    seedInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applySeed();
    });
    seedRow.appendChild(apply);
    this.panel.appendChild(seedRow);
    this.panel.appendChild(error);

    const labels = h('div', 'look-label-row');
    [
      [CREATE.appearanceLabels.crown, APPEARANCE_TEXT.crowns[this.appearance.crown]],
      [CREATE.appearanceLabels.back, APPEARANCE_TEXT.backs[this.appearance.back]],
      [CREATE.appearanceLabels.pattern, APPEARANCE_TEXT.patterns[this.appearance.pattern]],
      [CREATE.appearanceLabels.eyes, APPEARANCE_TEXT.eyes[this.appearance.eyes]],
    ].forEach(([k, v]) => {
      const cell = h('div', 'look-cell');
      cell.appendChild(h('span', 'look-cell-key', k));
      cell.appendChild(h('span', 'look-cell-value', v));
      labels.appendChild(cell);
    });
    this.panel.appendChild(labels);
  }

  private renderConfirm(): void {
    if (!this.species) return;
    const spec = SPECIES_TEXT[this.species];
    const summary = h('div', 'confirm-summary');
    [
      [CREATE.fields.name, this.name],
      [CREATE.fields.species, spec.name],
      [CREATE.fields.color, COLOR_NAMES[this.colorIndex]],
      [
        CREATE.fields.appearance,
        `#${comboIndex(this.appearance)} · ${APPEARANCE_TEXT.crowns[this.appearance.crown]}`,
      ],
    ].forEach(([k, v]) => {
      const row = h('div', 'confirm-row');
      row.appendChild(h('span', 'confirm-key', k));
      row.appendChild(h('span', 'confirm-value', v));
      summary.appendChild(row);
    });
    this.panel.appendChild(summary);

    const stats = h('div', 'confirm-stats');
    const init = SPECIES_INIT[this.species];
    [
      [HOME.stats.vigor, init.vigor],
      [HOME.stats.wit, init.wit],
      [HOME.stats.bond, init.bond],
    ].forEach(([label, value]) => {
      const row = h('div', 'cstat-row');
      row.appendChild(h('span', 'cstat-label', label as string));
      const track = h('div', 'cstat-track');
      const fill = h('div', 'cstat-fill');
      fill.style.width = `${value}%`;
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(h('span', 'cstat-value', String(value)));
      stats.appendChild(row);
    });
    this.panel.appendChild(stats);

    const intro = h('p', 'confirm-intro', spec.intro);
    this.panel.appendChild(intro);
  }
}
