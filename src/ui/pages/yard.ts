import { FULLNESS_MAX, NEEDS_FLOOR, TOUCH_DAILY_LIMIT } from '../../core/constants.ts';
import { expNeeded, isGoalReady } from '../../core/logic.ts';
import type { Store } from '../../core/store.ts';
import type { TouchKind } from '../../core/save.ts';
import { ADVENTURE, HOME, NEAT_LABEL, TOAST, TOUCH, YARD } from '../../core/strings.ts';
import { formatTimer } from '../../core/time.ts';
import { h } from '../dom.ts';
import { displayName } from '../look.ts';
import type { PageView } from './page.ts';

export interface YardCallbacks {
  onStatus(): void;
  onDaily(): void;
  onTouch(kind: TouchKind): void;
  onAdventure(): void;
  /** 契兽真实渲染包围盒（CSS 像素，相对画布），用于热区对齐 */
  getCreatureBounds(): { x: number; y: number; width: number; height: number };
}

type ZoneKind = 'head' | 'body' | 'tail' | 'mouth' | 'back';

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
  private chips: Record<'head' | 'tease' | 'brush', HTMLButtonElement> = {
    head: h('button', 'touch-chip'),
    tease: h('button', 'touch-chip'),
    brush: h('button', 'touch-chip'),
  };
  private feedChip: HTMLButtonElement;
  private travelBtn: HTMLButtonElement;
  private goalBubble: HTMLButtonElement;
  private clockBanner: HTMLDivElement;
  private hitLayer: HTMLDivElement;
  private pointerId: number | null = null;
  private startAt = 0;
  private startX = 0;
  private startY = 0;
  private dragDistance = 0;
  private startZone: ZoneKind | null = null;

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

    this.travelBtn = h('button', 'yard-travel');
    this.travelBtn.type = 'button';
    this.travelBtn.addEventListener('click', () => this.cb.onAdventure());
    top.appendChild(this.travelBtn);
    this.el.appendChild(top);

    const chipRow = h('div', 'touch-chips');
    const defs: Array<['head' | 'tease' | 'brush', TouchKind]> = [
      ['head', 'head'],
      ['tease', 'tease'],
      ['brush', 'brush'],
    ];
    for (const [key, kind] of defs) {
      const chip = this.chips[key];
      chip.type = 'button';
      chip.dataset.touch = kind;
      chip.addEventListener('click', () => this.cb.onTouch(kind));
      chipRow.appendChild(chip);
    }
    this.feedChip = h('button', 'touch-chip', TOUCH.feed);
    this.feedChip.type = 'button';
    this.feedChip.dataset.touch = 'feed';
    this.feedChip.addEventListener('click', () => this.cb.onTouch('feed'));
    chipRow.appendChild(this.feedChip);
    this.el.appendChild(chipRow);

    const spacer = h('div', 'yard-tap');
    spacer.appendChild(h('span', 'yard-tap-hint', TOUCH.dragHint));
    this.el.appendChild(spacer);

    // 直接点触层：头部/身体/尾巴/嘴部/背部，多指只认第一根
    const layer = h('div', 'yard-touch');
    this.hitLayer = layer;
    layer.setAttribute('aria-label', TOUCH.title);
    for (const zone of ['head', 'body', 'tail', 'mouth', 'back'] as ZoneKind[]) {
      const node = h('span', `touch-zone zone-${zone}`);
      node.dataset.zone = zone;
      layer.appendChild(node);
    }
    layer.addEventListener('pointerdown', (event) => {
      if (this.pointerId !== null) return;
      const target = (event.target as HTMLElement).closest<HTMLElement>('.touch-zone');
      if (!target) return;
      this.pointerId = event.pointerId;
      this.startZone = (target.dataset.zone as ZoneKind) ?? null;
      this.startAt = Date.now();
      this.startX = event.clientX;
      this.startY = event.clientY;
      this.dragDistance = 0;
      layer.setPointerCapture(event.pointerId);
    });
    layer.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.pointerId) return;
      const dx = event.clientX - this.startX;
      const dy = event.clientY - this.startY;
      this.dragDistance = Math.max(this.dragDistance, Math.hypot(dx, dy));
    });
    const finish = (event: PointerEvent) => {
      if (event.pointerId !== this.pointerId) return;
      const zone = this.startZone;
      const duration = Date.now() - this.startAt;
      this.pointerId = null;
      this.startZone = null;
      if (!zone) return;
      if (zone === 'back') {
        this.cb.onTouch(duration >= 600 && this.dragDistance >= 120 ? 'brush' : 'head');
        return;
      }
      if (zone === 'tail') this.cb.onTouch('tease');
      else if (zone === 'mouth') this.cb.onTouch('feed');
      else this.cb.onTouch('head');
    };
    layer.addEventListener('pointerup', finish);
    layer.addEventListener('pointercancel', () => {
      this.pointerId = null;
      this.startZone = null;
    });
    this.el.appendChild(layer);

    const needs = h('div', 'need-row');
    const needDefs: Array<['mood' | 'fullness' | 'neat', string]> = [
      ['mood', HOME.stats.mood],
      ['fullness', HOME.fullness],
      ['neat', NEAT_LABEL],
    ];
    for (const [key, label] of needDefs) {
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

  /** 把点触层贴到契兽真实渲染位置，避免写死百分比导致热区上移 */
  private syncHitArea(): void {
    const bounds = this.cb.getCreatureBounds();
    const rect = this.el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pad = 10;
    this.hitLayer.style.left = `${bounds.x - rect.left - pad}px`;
    this.hitLayer.style.top = `${bounds.y - rect.top - pad}px`;
    this.hitLayer.style.width = `${bounds.width + pad * 2}px`;
    this.hitLayer.style.height = `${bounds.height + pad * 2}px`;
  }

  update(): void {
    const data = this.store.data;
    this.syncHitArea();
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

    const counts = data.touch.counts;
    this.chips.head.textContent = `${TOUCH.head} ${counts.head}/${TOUCH_DAILY_LIMIT.head}`;
    this.chips.tease.textContent = `${TOUCH.tease} ${counts.tease}/${TOUCH_DAILY_LIMIT.tease}`;
    this.chips.brush.textContent = `${TOUCH.brush} ${counts.brush}/${TOUCH_DAILY_LIMIT.brush}`;
    this.feedChip.textContent = `${TOUCH.feed} ${data.feedCount}/3`;

    this.travelBtn.classList.toggle('is-locked', data.level < 3);
    if (data.adventure.pendingResult) {
      this.travelBtn.textContent = ADVENTURE.pending;
      this.travelBtn.classList.add('is-ready');
    } else if (data.adventure.active && !data.adventure.active.completed) {
      this.travelBtn.textContent = `${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`;
      this.travelBtn.classList.remove('is-ready');
    } else if (data.level < 3) {
      this.travelBtn.textContent = `${ADVENTURE.entry} · 未解锁`;
      this.travelBtn.classList.remove('is-ready');
    } else if (data.adventure.dailyCount >= 2) {
      this.travelBtn.textContent = ADVENTURE.maxDaily;
      this.travelBtn.classList.remove('is-ready');
    } else {
      this.travelBtn.textContent = `${ADVENTURE.entry} ${data.adventure.dailyCount}/2`;
      this.travelBtn.classList.remove('is-ready');
    }

    this.goalBubble.classList.toggle('is-hidden', !isGoalReady(data) || this.store.locked);
    this.clockBanner.classList.toggle('is-visible', this.store.locked);
  }
}
