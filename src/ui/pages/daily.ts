import { DAILY_EXP_CAP, DAILY_GOAL_EXP, FEED_DAILY_LIMIT } from '../../core/constants.ts';
import { isGoalReady } from '../../core/logic.ts';
import { orderCoinsFor, orderDef } from '../../core/orders.ts';
import type { ActionId } from '../../core/save.ts';
import type { Store } from '../../core/store.ts';
import { ADVENTURE, DAILY, HOME, TOPBAR, WEEK } from '../../core/strings.ts';
import { formatTimer } from '../../core/time.ts';
import { h } from '../dom.ts';
import { button as kitButton, chip as kitChip, icon, meter, panel } from '../kit.ts';
import type { PageView } from './page.ts';

export interface DailyCallbacks {
  onAction(id: ActionId): void;
  onGoal(): void;
  onAdventure(): void;
  onOrderPick(id: string): void;
  onOrderClaim(): void;
  /** W4-03 本周：周签 + 周报 */
  onWeek(): void;
}

interface ActivityRef {
  card: HTMLDivElement;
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
  private goalLabel: HTMLSpanElement;
  private travelBtn: HTMLButtonElement;
  private travelLabel: HTMLSpanElement;
  private statusExp: HTMLSpanElement;
  private statusFood: HTMLSpanElement;
  private statusAway: HTMLSpanElement;
  private acts: Partial<Record<ActionId, ActivityRef>> = {};
  declare private btn: HTMLButtonElement;
  declare private lab: HTMLSpanElement;
  declare private chips: HTMLButtonElement[];

  constructor(store: Store, cb: DailyCallbacks) {
    this.store = store;
    this.cb = cb;
    this.el = h('div', 'page-daily');

    const head = h('div', 'page-head daily-head');
    head.appendChild(h('h1', 'page-title', DAILY.title));
    head.appendChild(h('p', 'page-sub', DAILY.sub));
    this.el.appendChild(head);

    // 目标卡：目标名 / 进度 / 获得框 / 状态按钮（kit-card + kit-meter + kit-award）
    const goalMeter = meter({ label: '共鸣', value: 0, max: DAILY_GOAL_EXP });
    goalMeter.classList.add('goal-meter');
    this.goalFill = goalMeter.querySelector('.kit-meter__fill') as HTMLDivElement;
    this.goalValue = goalMeter.querySelector('.kit-meter__value') as HTMLSpanElement;

    const award = h('div', 'kit-award goal-award');
    award.appendChild(icon('gem', 24));
    award.appendChild(h('span', 'kit-award__name', DAILY.goalReward));
    this.goalNote = h('p', 'goal-note', DAILY.goalHint);
    this.goalButton = kitButton({
      label: DAILY.goalReady,
      size: 'lg',
      onClick: () => this.cb.onGoal(),
    });
    this.goalButton.classList.add('goal-claim');
    this.goalLabel = this.goalButton.querySelector('.kit-btn__label') as HTMLSpanElement;

    const goal = panel({
      title: DAILY.goal,
      variant: 'hero',
      children: [goalMeter, award, this.goalNote, this.goalButton],
    });
    goal.classList.add('goal-card');
    this.el.appendChild(goal);

    // 委托卡：三选一（kit-chip，角标即进度）+ 领取（kit-btn）；连击句写在按钮上
    const row = h('div', 'need-row');
    this.chips = [0, 1, 2].map(() => {
      const chip = kitChip({
        label: '',
        count: 0,
        onClick: () => this.cb.onOrderPick(chip.id),
      });
      chip.classList.add('touch-chip');
      row.appendChild(chip);
      return chip;
    });
    this.btn = kitButton({ label: '', onClick: () => this.cb.onOrderClaim() });
    this.btn.classList.add('goal-claim');
    this.lab = this.btn.querySelector('.kit-btn__label')!;
    this.el.appendChild(panel({ title: '委托', children: [row, this.btn] }));

    // 活动区标题行 + 远行入口（44px，与卡片右边缘对齐）
    const titleRow = h('div', 'activity-head');
    titleRow.appendChild(h('div', 'section-title activity-title', DAILY.activities));
    this.travelBtn = kitButton({
      label: DAILY.travelIdle,
      variant: 'ghost',
      size: 'sm',
      icon: 'shop',
      onClick: () => this.cb.onAdventure(),
    });
    this.travelBtn.classList.add('daily-travel');
    this.travelLabel = this.travelBtn.querySelector('.kit-btn__label') as HTMLSpanElement;
    titleRow.appendChild(this.travelBtn);
    // W4-03 本周入口：周签与周报同屏，不占第二张卡
    const weekBtn = kitButton({
      label: WEEK.title,
      variant: 'ghost',
      size: 'sm',
      onClick: () => this.cb.onWeek(),
    });
    weekBtn.classList.add('daily-week');
    titleRow.appendChild(weekBtn);
    this.el.appendChild(titleRow);

    const list = h('div', 'activity-list');
    for (const id of ACTION_ORDER) {
      const glyph = h('span', 'act-glyph');
      glyph.appendChild(h('i', 'glyph-ring'));
      glyph.appendChild(h('i', 'glyph-core'));

      const body = h('span', 'activity-body');
      body.appendChild(h('span', 'activity-name', HOME.actions[id].name));
      body.appendChild(h('span', 'activity-desc', HOME.actions[id].desc));
      const meta = h('span', 'activity-meta', DAILY.activityMeta[id]);
      body.appendChild(meta);
      const reason = h('span', 'activity-off', '');
      body.appendChild(reason);

      const badge = h('span', 'kit-badge activity-badge');

      const card = panel({
        variant: 'list',
        tappable: true,
        children: [glyph, body, badge],
        onClick: () => this.cb.onAction(id),
      });
      card.classList.add('activity-card', `activity-${id}`);
      card.dataset.action = id;
      list.appendChild(card);
      this.acts[id] = { card, badge, meta, reason };
    }
    this.el.appendChild(list);

    // 日常状态条：共鸣 / 食物 / 远行
    this.statusExp = h('span', 'daily-stat');
    this.statusFood = h('span', 'daily-stat');
    this.statusAway = h('span', 'daily-stat');
    const foot = panel({
      variant: 'flat',
      children: [this.statusExp, this.statusFood, this.statusAway],
    });
    foot.classList.add('daily-foot');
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
    this.goalLabel.textContent = DAILY.goalReady;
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
      ref.card.classList.toggle('is-off', off);
      ref.card.setAttribute('aria-disabled', String(off));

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
    )}/${DAILY_EXP_CAP} · 来客 ${this.store.visitorChanceToday()}%`;
    this.statusFood.textContent = `${DAILY.statusFood} ${this.store.foodTotal()} ${
      DAILY.statusFoodUnit
    } · ${ADVENTURE.dryFood} ${this.store.dryFoodCount()}`;
    if (data.adventure.pendingResult) {
      this.statusAway.textContent = ADVENTURE.pending;
    } else if (away) {
      this.statusAway.textContent = `${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`;
    } else if (data.adventure.dailyCount >= 2) {
      this.statusAway.textContent = ADVENTURE.maxDaily;
    } else {
      this.statusAway.textContent = `${ADVENTURE.entry} ${data.adventure.dailyCount}/2`;
    }

    if (data.adventure.pendingResult) {
      this.travelLabel.textContent = ADVENTURE.pending;
      this.travelBtn.classList.add('is-ready');
    } else if (away) {
      this.travelLabel.textContent = `${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`;
      this.travelBtn.classList.remove('is-ready');
    } else {
      this.travelLabel.textContent = DAILY.travelIdle;
      this.travelBtn.classList.remove('is-locked');
      this.travelBtn.classList.remove('is-ready');
    }

    // 委托：默认选中第一项，未完成前可改选；进度封顶显示，3/3 即可领取
    const orders = this.store.orderOptions;
    const picked = data.orderPicked ?? orders[0]?.id ?? null;
    const done = data.orderDone;
    const off = this.store.locked;
    let ok = false;

    this.chips.forEach((chip, i) => {
      const row = orders[i]!;
      const def = orderDef(row.id)!;
      const progress = Math.min(row.progress, def.target);
      if (row.id === picked) ok = progress >= def.target && !done && !off;
      chip.id = row.id;
      chip.disabled = off || done;
      chip.classList.toggle('is-selected', row.id === picked);
      chip.firstElementChild!.textContent = def.text;
      chip.lastElementChild!.textContent = `${progress}/${def.target}`;
    });
    this.lab.textContent = off
      ? DAILY.activityOff
      : `连续 ${data.orderStreak} 天 · ${
          done
            ? '已领取'
            : !picked
              ? '选择'
              : ok
                ? `领取 ${orderCoinsFor(data.orderStreak + 1)} ${TOPBAR.coins}`
                : '未完成'
        }`;
    // G-6：禁用态补视觉，并保留点按以给出拒绝提示
    this.btn.disabled = false;
    this.btn.classList.add('is-rejectable');
    this.btn.classList.toggle('is-disabled', !ok);
    this.btn.setAttribute('aria-disabled', String(!ok));
  }
}
