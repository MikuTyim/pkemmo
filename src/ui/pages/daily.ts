import { DAILY_EXP_CAP, DAILY_GOAL_EXP, FEED_DAILY_LIMIT } from '../../core/constants.ts';
import { isGoalReady } from '../../core/logic.ts';
import type { ActionId } from '../../core/save.ts';
import type { Store } from '../../core/store.ts';
import { ADVENTURE, DAILY, HOME } from '../../core/strings.ts';
import { formatTimer } from '../../core/time.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

export interface DailyCallbacks {
  onAction(id: ActionId): void;
  onGoal(): void;
  onAdventure(): void;
}

interface ActivityRef {
  button: HTMLButtonElement;
  badge: HTMLSpanElement;
}

const ACTION_ORDER: ActionId[] = ['study', 'play', 'feed'];

export class DailyPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private cb: DailyCallbacks;
  private goalFill: HTMLDivElement;
  private goalValue: HTMLSpanElement;
  private goalNote: HTMLParagraphElement;
  private goalButton: HTMLButtonElement;
  private expText: HTMLSpanElement;
  private travelBtn: HTMLButtonElement;
  private acts: Partial<Record<ActionId, ActivityRef>> = {};

  constructor(store: Store, cb: DailyCallbacks) {
    this.store = store;
    this.cb = cb;
    this.el = h('div', 'page-daily');

    const head = h('div', 'page-head daily-head');
    const headText = h('div', 'daily-head-text');
    headText.appendChild(h('h1', 'page-title', DAILY.title));
    headText.appendChild(h('p', 'page-sub', DAILY.sub));
    head.appendChild(headText);
    this.travelBtn = h('button', 'daily-travel', ADVENTURE.entry);
    this.travelBtn.type = 'button';
    this.travelBtn.addEventListener('click', () => this.cb.onAdventure());
    head.appendChild(this.travelBtn);
    this.el.appendChild(head);

    const goal = h('div', 'goal-card');
    const goalHead = h('div', 'goal-head');
    goalHead.appendChild(h('span', 'goal-label', DAILY.goal));
    this.goalValue = h('span', 'goal-value', `0/${DAILY_GOAL_EXP}`);
    goalHead.appendChild(this.goalValue);
    goal.appendChild(goalHead);
    const track = h('div', 'goal-track');
    this.goalFill = h('div', 'goal-track-fill');
    track.appendChild(this.goalFill);
    goal.appendChild(track);
    this.goalNote = h('p', 'goal-note', DAILY.goalHint);
    goal.appendChild(this.goalNote);
    this.goalButton = h('button', 'btn btn-primary goal-claim', DAILY.goalReady);
    this.goalButton.type = 'button';
    this.goalButton.addEventListener('click', () => this.cb.onGoal());
    goal.appendChild(this.goalButton);
    this.el.appendChild(goal);

    this.el.appendChild(h('div', 'section-title activity-title', DAILY.activities));
    const list = h('div', 'activity-list');
    for (const id of ACTION_ORDER) {
      const button = h('button', `activity-card activity-${id}`);
      button.type = 'button';
      button.dataset.action = id;

      const glyph = h('span', 'act-glyph');
      glyph.appendChild(h('i', 'glyph-ring'));
      glyph.appendChild(h('i', 'glyph-core'));
      button.appendChild(glyph);

      const body = h('span', 'activity-body');
      body.appendChild(h('span', 'activity-name', HOME.actions[id].name));
      body.appendChild(h('span', 'activity-desc', HOME.actions[id].desc));
      body.appendChild(h('span', 'activity-meta', DAILY.activityMeta[id]));
      button.appendChild(body);

      const badge = h('span', 'activity-badge');
      button.appendChild(badge);
      button.addEventListener('click', () => this.cb.onAction(id));
      list.appendChild(button);
      this.acts[id] = { button, badge };
    }
    this.el.appendChild(list);

    const foot = h('div', 'daily-foot');
    this.expText = h('span', 'daily-exp', '');
    foot.appendChild(this.expText);
    this.el.appendChild(foot);

    this.update();
  }

  update(): void {
    const data = this.store.data;
    const goalPct = Math.min(1, data.dailyExp / DAILY_GOAL_EXP);
    this.goalFill.style.width = `${(goalPct * 100).toFixed(1)}%`;
    this.goalValue.textContent = `${Math.min(data.dailyExp, DAILY_GOAL_EXP)}/${DAILY_GOAL_EXP}`;
    const ready = isGoalReady(data);
    this.goalButton.classList.toggle('is-hidden', !ready);
    this.goalButton.classList.toggle('is-off', this.store.locked);
    this.goalNote.textContent = data.goalClaimed ? DAILY.goalClaimed : DAILY.goalHint;
    this.goalButton.textContent = DAILY.goalReady;
    this.el.classList.toggle('goal-is-ready', ready || data.goalClaimed);

    this.expText.textContent = `${DAILY.expCap} ${Math.min(data.dailyExp, DAILY_EXP_CAP)}/${DAILY_EXP_CAP}`;

    const adventure = data.adventure;
    if (adventure.pendingResult) {
      this.travelBtn.textContent = ADVENTURE.pending;
      this.travelBtn.classList.add('is-ready');
    } else if (adventure.active && !adventure.active.completed) {
      this.travelBtn.textContent = `${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`;
      this.travelBtn.classList.remove('is-ready');
    } else if (data.level < 3) {
      this.travelBtn.textContent = ADVENTURE.entry;
      this.travelBtn.classList.remove('is-ready');
    } else if (adventure.dailyCount >= 2) {
      this.travelBtn.textContent = ADVENTURE.maxDaily;
      this.travelBtn.classList.remove('is-ready');
    } else {
      this.travelBtn.textContent = `${ADVENTURE.entry} ${adventure.dailyCount}/2`;
      this.travelBtn.classList.remove('is-ready');
    }

    const away = this.store.isAway();
    for (const id of ACTION_ORDER) {
      const ref = this.acts[id];
      if (!ref) continue;
      const check = this.store.canAct(id);
      const locked = this.store.locked;
      ref.button.classList.toggle('is-off', locked || !check.ok);
      ref.button.setAttribute('aria-disabled', String(locked || !check.ok));

      if (away) {
        ref.badge.textContent = `${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`;
        ref.badge.classList.add('is-visible');
        ref.badge.classList.add('is-alert');
      } else if (id === 'feed') {
        const left = Math.max(0, FEED_DAILY_LIMIT - data.feedCount);
        ref.badge.textContent = `${DAILY.feedLeft} ${left}/${FEED_DAILY_LIMIT}`;
        ref.badge.classList.add('is-visible');
        ref.badge.classList.toggle('is-alert', left === 0 || this.store.foodTotal() <= 0);
      } else {
        ref.badge.classList.remove('is-visible');
        ref.badge.classList.remove('is-alert');
      }
    }
  }
}
