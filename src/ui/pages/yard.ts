import { FULLNESS_MAX, NEEDS_FLOOR } from '../../core/constants.ts';
import { expNeeded, isGoalReady } from '../../core/logic.ts';
import type { Store } from '../../core/store.ts';
import { HOME, NEAT_LABEL, TOAST, YARD } from '../../core/strings.ts';
import { h } from '../dom.ts';
import { displayName } from '../look.ts';
import type { PageView } from './page.ts';

export interface YardCallbacks {
  onStatus(): void;
  onDaily(): void;
}

export class YardPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private cb: YardCallbacks;
  private level: HTMLSpanElement;
  private name: HTMLSpanElement;
  private expFill: HTMLDivElement;
  private expText: HTMLSpanElement;
  private needs: Record<'mood' | 'fullness' | 'neat', HTMLElement> = {
    mood: h('b', 'need-value', '0'),
    fullness: h('b', 'need-value', '0'),
    neat: h('b', 'need-value', '0'),
  };
  private pills: Record<'mood' | 'fullness' | 'neat', HTMLButtonElement> = {
    mood: h('button', 'need-pill'),
    fullness: h('button', 'need-pill'),
    neat: h('button', 'need-pill'),
  };
  private goalBubble: HTMLButtonElement;
  private clockBanner: HTMLDivElement;

  constructor(store: Store, cb: YardCallbacks) {
    this.store = store;
    this.cb = cb;
    this.el = h('div', 'page-yard');

    const top = h('div', 'yard-top');
    const crest = h('div', 'level-crest yard-crest');
    crest.appendChild(h('span', 'crest-lv', YARD.levelLabel));
    this.level = h('span', 'crest-num', '1');
    crest.appendChild(this.level);
    top.appendChild(crest);

    const id = h('div', 'yard-id');
    this.name = h('span', 'yard-name');
    id.appendChild(this.name);
    const exp = h('div', 'yard-exp');
    this.expFill = h('div', 'yard-exp-fill');
    exp.appendChild(this.expFill);
    this.expText = h('span', 'yard-exp-text');
    exp.appendChild(this.expText);
    id.appendChild(exp);
    id.appendChild(h('span', 'yard-hint', YARD.idleHint));
    top.appendChild(id);
    this.el.appendChild(top);

    const tap = h('div', 'yard-tap');
    tap.setAttribute('role', 'button');
    tap.setAttribute('tabindex', '0');
    tap.setAttribute('aria-label', HOME.tapHint);
    tap.appendChild(h('span', 'yard-tap-hint', HOME.tapHint));
    tap.addEventListener('click', () => this.cb.onStatus());
    tap.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.cb.onStatus();
      }
    });
    this.el.appendChild(tap);

    const needs = h('div', 'need-row');
    const defs: Array<['mood' | 'fullness' | 'neat', string]> = [
      ['mood', HOME.stats.mood],
      ['fullness', HOME.fullness],
      ['neat', NEAT_LABEL],
    ];
    for (const [key, label] of defs) {
      const pill = this.pills[key];
      pill.type = 'button';
      pill.dataset.need = key;
      pill.appendChild(h('span', 'need-label', label));
      pill.appendChild(this.needs[key]);
      pill.addEventListener('click', () => this.cb.onStatus());
      needs.appendChild(pill);
    }
    this.el.appendChild(needs);

    this.goalBubble = h('button', 'yard-goal-bubble', YARD.goalBubble);
    this.goalBubble.type = 'button';
    this.goalBubble.classList.add('is-hidden');
    this.goalBubble.addEventListener('click', () => this.cb.onDaily());
    this.el.appendChild(this.goalBubble);

    this.clockBanner = h('div', 'clock-banner', TOAST.clockLocked);
    this.el.appendChild(this.clockBanner);

    this.update();
  }

  update(): void {
    const data = this.store.data;
    const need = expNeeded(data.level);
    this.level.textContent = String(data.level);
    this.name.textContent = displayName(data.name, data.level);

    if (need === null) {
      this.expFill.style.width = '100%';
      this.expText.textContent = HOME.maxLevel;
    } else {
      const pct = Math.max(0, Math.min(1, data.exp / need));
      this.expFill.style.width = `${(pct * 100).toFixed(1)}%`;
      this.expText.textContent = `${data.exp} / ${need}`;
    }

    const needs = data.creature.needs;
    this.needs.mood.textContent = String(needs.mood);
    this.needs.fullness.textContent = `${needs.fullness}/${FULLNESS_MAX}`;
    this.needs.neat.textContent = String(needs.neat);
    this.pills.mood.classList.toggle('is-low', needs.mood < NEEDS_FLOOR.mood);
    this.pills.fullness.classList.toggle('is-low', needs.fullness < NEEDS_FLOOR.fullness);
    this.pills.neat.classList.toggle('is-low', needs.neat < NEEDS_FLOOR.neat);

    this.goalBubble.classList.toggle('is-hidden', !isGoalReady(data) || this.store.locked);
    this.clockBanner.classList.toggle('is-visible', this.store.locked);
  }
}
