import {
  AP_COST,
  AP_MAX,
  DAILY_GOAL_EXP,
  FEED_DAILY_LIMIT,
  FULLNESS_MAX,
} from '../core/constants';
import { expNeeded, isGoalReady, statCap } from '../core/logic';
import type { ActionId } from '../core/save';
import type { Store } from '../core/store';
import { HOME, STATUS, TOAST, TITLE_TEXT } from '../core/strings';
import { h } from './dom';
import { displayName } from './look';

export interface HomeCallbacks {
  onAction(id: ActionId): void;
  onSettings(): void;
  onStatus(): void;
  onGoal(): void;
  onWardrobe(): void;
  onShop(): void;
}

interface ActionRefs {
  root: HTMLButtonElement;
  meta: HTMLSpanElement;
  badge: HTMLSpanElement;
  cd: HTMLDivElement;
  cdNum: HTMLElement;
}

const ACTION_ORDER: ActionId[] = ['study', 'play', 'feed'];

export class HomeView {
  readonly el: HTMLDivElement;
  private lvEl: HTMLSpanElement;
  private nameEl: HTMLSpanElement;
  private titleEl: HTMLSpanElement;
  private expFill: HTMLDivElement;
  private expText: HTMLSpanElement;
  private upgradeChip: HTMLSpanElement;
  private remainEl: HTMLSpanElement;
  private apValue: HTMLSpanElement;
  private apPips: HTMLSpanElement[] = [];
  private fullFill: HTMLDivElement;
  private fullValue: HTMLSpanElement;
  private goalFill: HTMLDivElement;
  private goalValue: HTMLSpanElement;
  private goalNote: HTMLDivElement;
  private goalMeter: HTMLDivElement;
  private statValues: Record<string, HTMLSpanElement> = {};
  private acts: Partial<Record<ActionId, ActionRefs>> = {};
  private clockBanner: HTMLDivElement;
  private softValue: HTMLSpanElement;

  constructor(private store: Store, private cb: HomeCallbacks) {
    this.el = h('div', 'screen home');

    const top = h('div', 'home-top');
    const crest = h('div', 'level-crest');
    crest.appendChild(h('span', 'crest-lv', 'Lv'));
    this.lvEl = h('span', 'crest-num', '1');
    crest.appendChild(this.lvEl);
    top.appendChild(crest);

    const idBlock = h('div', 'id-block');
    const nameLine = h('div', 'name-line');
    this.nameEl = h('span', 'creature-name');
    this.titleEl = h('span', 'creature-title');
    nameLine.appendChild(this.nameEl);
    nameLine.appendChild(this.titleEl);
    idBlock.appendChild(nameLine);

    const expTrack = h('div', 'exp-track');
    this.expFill = h('div', 'exp-fill');
    expTrack.appendChild(this.expFill);
    this.expText = h('span', 'exp-text');
    expTrack.appendChild(this.expText);
    idBlock.appendChild(expTrack);

    const hintLine = h('div', 'hint-line');
    this.upgradeChip = h('span', 'upgrade-chip', HOME.upgradeReady);
    this.remainEl = h('span', 'exp-remain');
    hintLine.appendChild(this.upgradeChip);
    hintLine.appendChild(this.remainEl);
    idBlock.appendChild(hintLine);
    top.appendChild(idBlock);

    const topActions = h('div', 'top-actions');
    const wallet = h('div', 'wallet-chip');
    wallet.appendChild(h('span', 'wallet-icon', '✦'));
    this.softValue = h('span', 'wallet-value', String(this.store.data.currency.soft));
    wallet.appendChild(this.softValue);
    wallet.appendChild(h('span', 'wallet-unit', HOME.soft));
    topActions.appendChild(wallet);
    const btnGrid = h('div', 'top-btn-grid');
    const wardrobeBtn = h('button', 'round-btn', HOME.wardrobe);
    wardrobeBtn.type = 'button';
    wardrobeBtn.addEventListener('click', () => this.cb.onWardrobe());
    const shopBtn = h('button', 'round-btn', HOME.shop);
    shopBtn.type = 'button';
    shopBtn.addEventListener('click', () => this.cb.onShop());
    const statusBtn = h('button', 'round-btn', HOME.status);
    statusBtn.type = 'button';
    statusBtn.addEventListener('click', () => this.cb.onStatus());
    const settingsBtn = h('button', 'round-btn', HOME.settings);
    settingsBtn.type = 'button';
    settingsBtn.addEventListener('click', () => this.cb.onSettings());
    btnGrid.appendChild(wardrobeBtn);
    btnGrid.appendChild(shopBtn);
    btnGrid.appendChild(statusBtn);
    btnGrid.appendChild(settingsBtn);
    topActions.appendChild(btnGrid);
    top.appendChild(topActions);
    this.el.appendChild(top);

    const meters = h('div', 'meters');

    const apMeter = h('div', 'meter ap-meter');
    const apHead = h('div', 'meter-head');
    apHead.appendChild(h('span', 'meter-label', HOME.ap));
    this.apValue = h('span', 'meter-value');
    apHead.appendChild(this.apValue);
    apMeter.appendChild(apHead);
    const pips = h('div', 'ap-pips');
    for (let i = 0; i < AP_MAX; i++) {
      const pip = h('span', 'ap-pip');
      this.apPips.push(pip);
      pips.appendChild(pip);
    }
    apMeter.appendChild(pips);
    meters.appendChild(apMeter);

    const row = h('div', 'meter-row');

    const fullMeter = h('div', 'meter');
    const fullHead = h('div', 'meter-head');
    fullHead.appendChild(h('span', 'meter-label', HOME.fullness));
    this.fullValue = h('span', 'meter-value');
    fullHead.appendChild(this.fullValue);
    fullMeter.appendChild(fullHead);
    const fullTrack = h('div', 'meter-track');
    this.fullFill = h('div', 'meter-fill fullness-fill');
    fullTrack.appendChild(this.fullFill);
    fullMeter.appendChild(fullTrack);
    row.appendChild(fullMeter);

    this.goalMeter = h('div', 'meter goal-meter');
    this.goalMeter.addEventListener('click', () => {
      if (isGoalReady(this.store.data)) this.cb.onGoal();
    });
    const goalHead = h('div', 'meter-head');
    goalHead.appendChild(h('span', 'meter-label', HOME.goal));
    this.goalValue = h('span', 'meter-value');
    goalHead.appendChild(this.goalValue);
    this.goalMeter.appendChild(goalHead);
    const goalTrack = h('div', 'meter-track');
    this.goalFill = h('div', 'meter-fill goal-fill');
    goalTrack.appendChild(this.goalFill);
    this.goalMeter.appendChild(goalTrack);
    this.goalNote = h('div', 'goal-note');
    this.goalMeter.appendChild(this.goalNote);
    row.appendChild(this.goalMeter);
    meters.appendChild(row);
    this.el.appendChild(meters);

    const chips = h('div', 'stat-chips');
    (
      [
        ['vigor', HOME.stats.vigor],
        ['wit', HOME.stats.wit],
        ['bond', HOME.stats.bond],
        ['mood', HOME.stats.mood],
        ['clean', HOME.stats.clean],
      ] as [string, string][]
    ).forEach(([key, label]) => {
      const chip = h('div', 'stat-chip');
      chip.appendChild(h('span', 'stat-key', label));
      const value = h('span', 'stat-val', '0');
      this.statValues[key] = value;
      chip.appendChild(value);
      chips.appendChild(chip);
    });
    this.el.appendChild(chips);

    const tapZone = h('div', 'tap-zone');
    tapZone.appendChild(h('span', 'tap-hint', HOME.tapHint));
    this.el.appendChild(tapZone);

    this.clockBanner = h('div', 'clock-banner', TOAST.clockLocked);
    this.el.appendChild(this.clockBanner);

    const actions = h('div', 'actions');
    for (const id of ACTION_ORDER) {
      const btn = h('button', `action-btn action-${id}`);
      btn.type = 'button';
      const glyph = h('span', 'act-glyph');
      glyph.appendChild(h('i', 'glyph-core'));
      glyph.appendChild(h('i', 'glyph-ring'));
      btn.appendChild(glyph);
      btn.appendChild(h('span', 'act-name', HOME.actions[id].name));
      btn.appendChild(h('span', 'act-desc', HOME.actions[id].desc));
      const meta = h('span', 'act-meta');
      const badge = h('span', 'act-badge');
      btn.appendChild(meta);
      btn.appendChild(badge);
      const cd = h('div', 'act-cd');
      const cdNum = h('b', '', '0');
      cd.appendChild(h('span', 'act-cd-label', HOME.cooldown));
      cd.appendChild(cdNum);
      cd.appendChild(h('span', 'act-cd-unit', 's'));
      btn.appendChild(cd);
      btn.addEventListener('click', () => this.cb.onAction(id));
      actions.appendChild(btn);
      this.acts[id] = { root: btn, meta, badge, cd, cdNum };
    }
    this.el.appendChild(actions);

    this.update();
  }

  update(): void {
    const s = this.store.data;
    const now = Date.now();
    const need = expNeeded(s.level);
    const isMax = need === null;

    this.lvEl.textContent = String(s.level);
    this.nameEl.textContent = displayName(s.name, s.level);
    this.titleEl.textContent =
      s.level >= 10 ? `${STATUS.titleSuffix} · ${TITLE_TEXT.matureTitle}` : '';
    this.titleEl.classList.toggle('is-title', s.level >= 10);
    this.titleEl.classList.toggle('is-hidden', s.level < 10);

    if (isMax) {
      this.expFill.style.width = '100%';
      this.expText.textContent = HOME.maxLevel;
    } else {
      const pct = Math.max(0, Math.min(1, s.exp / need));
      this.expFill.style.width = `${(pct * 100).toFixed(1)}%`;
      this.expText.textContent = `${s.exp} / ${need}`;
    }

    const remain = isMax ? 0 : Math.max(0, need - s.exp);
    const upgradeReady = !isMax && remain <= 20 && !this.store.locked && s.ap > 0;
    this.upgradeChip.classList.toggle('is-visible', upgradeReady);
    this.remainEl.textContent = isMax
      ? ''
      : `${HOME.nextLevelHint} ${remain}`;
    this.remainEl.classList.toggle('is-hidden', upgradeReady);

    this.apValue.textContent = `${s.ap}/${AP_MAX}`;
    this.apPips.forEach((pip, i) => pip.classList.toggle('is-full', i < s.ap));

    this.fullValue.textContent = `${s.fullness}/${FULLNESS_MAX}`;
    this.fullFill.style.width = `${(s.fullness / FULLNESS_MAX) * 100}%`;
    this.fullFill.classList.toggle('is-high', s.fullness >= 70);

    const goalPct = Math.min(1, s.dailyExp / DAILY_GOAL_EXP);
    this.goalFill.style.width = `${(goalPct * 100).toFixed(1)}%`;
    this.goalValue.textContent = `${Math.min(s.dailyExp, DAILY_GOAL_EXP)}/${DAILY_GOAL_EXP}`;
    this.goalMeter.classList.toggle('is-ready', isGoalReady(s));
    this.goalMeter.classList.toggle('is-claimed', s.goalClaimed);
    if (s.goalClaimed) this.goalNote.textContent = HOME.rewardDone;
    else this.goalNote.textContent = HOME.rewardHint;

    const cap = statCap(s.level);
    this.statValues.vigor.textContent = `${s.stats.vigor}/${cap}`;
    this.statValues.wit.textContent = `${s.stats.wit}/${cap}`;
    this.statValues.bond.textContent = `${s.stats.bond}/${cap}`;
    this.statValues.mood.textContent = `${s.mood}/100`;
    this.statValues.clean.textContent = `${s.clean}/100`;
    this.softValue.textContent = String(s.currency.soft);

    this.clockBanner.classList.toggle('is-visible', this.store.locked);

    for (const id of ACTION_ORDER) {
      const refs = this.acts[id];
      if (!refs) continue;
      const cdRemain = Math.max(0, s.cooldowns[id] - now);
      const apEnough = s.ap >= AP_COST[id];
      let reasonOff = false;
      if (this.store.locked) reasonOff = true;
      if (!apEnough) reasonOff = true;
      if (id === 'feed' && (s.feedCount >= FEED_DAILY_LIMIT || s.fullness >= FULLNESS_MAX)) {
        reasonOff = true;
      }
      refs.root.classList.toggle('is-off', reasonOff);
      refs.cd.classList.toggle('is-visible', cdRemain > 0);
      refs.cdNum.textContent = String(Math.ceil(cdRemain / 1000));
      refs.meta.textContent = `${AP_COST[id]} ${HOME.costUnit}`;
      if (id === 'feed') {
        const left = FEED_DAILY_LIMIT - s.feedCount;
        refs.badge.textContent = `${HOME.feedLeft} ${left}/${FEED_DAILY_LIMIT}`;
        refs.badge.classList.add('is-visible');
        if (s.fullness >= FULLNESS_MAX) refs.badge.classList.add('is-alert');
        else refs.badge.classList.remove('is-alert');
      } else {
        refs.badge.classList.remove('is-visible');
      }
      if (!apEnough && cdRemain <= 0) {
        refs.root.classList.add('is-off');
      }
    }
  }
}
