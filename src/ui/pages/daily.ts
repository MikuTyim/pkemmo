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
  meta: HTMLSpanElement;
  reason: HTMLSpanElement;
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
  private statusExp: HTMLSpanElement;
  private statusFood: HTMLSpanElement;
  private statusAway: HTMLSpanElement;
  private travelBtn: HTMLButtonElement;
  private acts: Partial<Record<ActionId, ActivityRef>> = {};

  constructor(store: Store, cb: DailyCallbacks) {
    this.store = store;
    this.cb = cb;
    this.el = h('div', 'page-daily');

    const head = h('div', 'page-head daily-head');
    head.appendChild(h('h1', 'page-title', DAILY.title));
    head.appendChild(h('p', 'page-sub', DAILY.sub));
    this.el.appendChild(head);

    // 目标卡：目标名 / 进度 / 奖励预览 / 状态按钮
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
    const reward = h('div', 'goal-reward');
    reward.appendChild(h('span', 'goal-reward-seal'));
    reward.appendChild(h('span', 'goal-reward-text', DAILY.goalReward));
    goal.appendChild(reward);
    this.goalNote = h('p', 'goal-note', DAILY.goalHint);
    goal.appendChild(this.goalNote);
    this.goalButton = h('button', 'btn btn-primary goal-claim', DAILY.goalReady);
    this.goalButton.type = 'button';
    this.goalButton.addEventListener('click', () => this.cb.onGoal());
    goal.appendChild(this.goalButton);
    this.el.appendChild(goal);

    // 活动区标题行 + 远行入口（44px，与卡片右边缘对齐）
    const titleRow = h('div', 'activity-head');
    titleRow.appendChild(h('div', 'section-title activity-title', DAILY.activities));
    this.travelBtn = h('button', 'daily-travel');
    this.travelBtn.type = 'button';
    this.travelBtn.addEventListener('click', () => this.cb.onAdventure());
    titleRow.appendChild(this.travelBtn);
    this.el.appendChild(titleRow);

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
      const meta = h('span', 'activity-meta', DAILY.activityMeta[id]);
      body.appendChild(meta);
      const reason = h('span', 'activity-off', '');
      body.appendChild(reason);
      button.appendChild(body);

      const badge = h('span', 'activity-badge');
      button.appendChild(badge);
      button.addEventListener('click', () => this.cb.onAction(id));
      list.appendChild(button);
      this.acts[id] = { button, badge, meta, reason };
    }
    this.el.appendChild(list);

    // 日常状态条：共鸣 / 食物 / 远行
    const foot = h('div', 'daily-foot');
    this.statusExp = h('span', 'daily-stat');
    this.statusFood = h('span', 'daily-stat');
    this.statusAway = h('span', 'daily-stat');
    foot.appendChild(this.statusExp);
    foot.appendChild(this.statusFood);
    foot.appendChild(this.statusAway);
    this.el.appendChild(foot);

    this.update();
  }

  update(): void {
    const data = this.store.data;
    const claimed = data.goalClaimed;
    const ready = isGoalReady(data);
    const reached = data.dailyExp >= DAILY_GOAL_EXP;
    const goalPct = Math.min(1, data.dailyExp / DAILY_GOAL_EXP);
    this.goalFill.style.width = `${(goalPct * 100).toFixed(1)}%`;
    this.goalValue.textContent = `${Math.min(data.dailyExp, DAILY_GOAL_EXP)}/${DAILY_GOAL_EXP}`;
    this.goalButton.classList.toggle('is-hidden', !ready || claimed);
    this.goalButton.classList.toggle('is-off', this.store.locked);
    this.goalButton.textContent = DAILY.goalReady;
    this.el.classList.toggle('goal-is-ready', ready && !claimed);
    this.el.classList.toggle('goal-is-claimed', claimed);

    if (claimed) {
      this.goalNote.textContent = DAILY.goalClaimed;
    } else if (ready) {
      this.goalNote.textContent = DAILY.goalReady;
    } else if (reached) {
      this.goalNote.textContent = `${DAILY.goalAhead} 0 ${DAILY.goalAheadUnit}`;
    } else {
      this.goalNote.textContent = `${DAILY.goalAhead} ${Math.max(
        0,
        DAILY_GOAL_EXP - data.dailyExp
      )} ${DAILY.goalAheadUnit}`;
    }

    const away = this.store.isAway();
    const capReached = data.dailyExp >= DAILY_EXP_CAP;
    for (const id of ACTION_ORDER) {
      const ref = this.acts[id];
      if (!ref) continue;
      const check = this.store.canAct(id);
      const locked = this.store.locked;
      const expBlocked = (id === 'study' || id === 'play') && capReached;
      const off = locked || !check.ok || expBlocked;
      ref.button.classList.toggle('is-off', off);
      ref.button.setAttribute('aria-disabled', String(off));

      let reason = '';
      if (locked) reason = DAILY.activityOff;
      else if (away) reason = DAILY.activityAway;
      else if (id === 'feed' && check.reason === 'feedLimit') reason = DAILY.activityDone;
      else if (id === 'feed' && check.reason === 'noFood') reason = DAILY.foodEmpty;
      else if (expBlocked) reason = DAILY.capReached;
      ref.reason.textContent = reason;
      ref.reason.classList.toggle('is-visible', reason !== '');

      if (id === 'feed') {
        const left = Math.max(0, FEED_DAILY_LIMIT - data.feedCount);
        ref.meta.textContent = `${DAILY.activityMeta[id]} · ${DAILY.activityLeft} ${left} ${DAILY.activityTimes}`;
        ref.badge.textContent = `${left}/${FEED_DAILY_LIMIT}`;
        ref.badge.classList.add('is-visible');
        ref.badge.classList.toggle('is-alert', left === 0 || this.store.foodTotal() <= 0);
      } else {
        ref.meta.textContent = `${DAILY.activityMeta[id]} · 不限次数`;
        ref.badge.classList.remove('is-visible');
        ref.badge.classList.remove('is-alert');
      }
    }

    this.statusExp.textContent = `${DAILY.statusExp} ${Math.min(
      data.dailyExp,
      DAILY_EXP_CAP
    )}/${DAILY_EXP_CAP}`;
    this.statusFood.textContent = `${DAILY.statusFood} ${this.store.foodTotal()} ${DAILY.statusFoodUnit}`;
    if (data.adventure.pendingResult) {
      this.statusAway.textContent = ADVENTURE.pending;
    } else if (away) {
      this.statusAway.textContent = `${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`;
    } else if (data.level < 3) {
      this.statusAway.textContent = `${ADVENTURE.entry} · 等级 3 后开放`;
    } else if (data.adventure.dailyCount >= 2) {
      this.statusAway.textContent = ADVENTURE.maxDaily;
    } else {
      this.statusAway.textContent = `${ADVENTURE.entry} ${data.adventure.dailyCount}/2`;
    }

    if (data.adventure.pendingResult) {
      this.travelBtn.textContent = ADVENTURE.pending;
      this.travelBtn.classList.add('is-ready');
    } else if (away) {
      this.travelBtn.textContent = `${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`;
      this.travelBtn.classList.remove('is-ready');
    } else if (data.level < 3) {
      this.travelBtn.textContent = DAILY.travelIdle;
      this.travelBtn.classList.add('is-locked');
      this.travelBtn.classList.remove('is-ready');
    } else {
      this.travelBtn.textContent = DAILY.travelIdle;
      this.travelBtn.classList.remove('is-locked');
      this.travelBtn.classList.remove('is-ready');
    }
  }
}
