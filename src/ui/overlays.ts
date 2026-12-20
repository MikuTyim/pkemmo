import { emit } from '../core/events.ts';
import { APP_VERSION, COLORS, MOOD_MAX, TOUCH_DAILY_LIMIT } from '../core/constants.ts';
import { statCap, type ActionReward } from '../core/logic.ts';
import type { Store } from '../core/store.ts';
import type { TouchKind } from '../core/save.ts';
import type { ImportResult } from '../core/saveStore.ts';
import {
  APPEARANCE_TEXT,
  BOND_LABEL,
  COLOR_NAMES,
  CREATE,
  FEED,
  GOAL,
  HOME,
  LEVELUP,
  RESULT,
  RETURN,
  REWARDS,
  SAVE_STATE,
  SETTINGS,
  STATUS,
  SUMMARY,
  TOAST,
  TOUCH,
  UNLOCKS,
  WEEK,
} from '../core/strings.ts';
import { copyText, downloadText } from './download.ts';
import { telemetryExport } from '../core/telemetry.ts';
import { h } from './dom.ts';
import { formName } from './look.ts';

export interface OverlayCallbacks {
  getStore: () => Store;
  clearSave: () => void;
  exportText: () => string;
  importText: (text: string) => ImportResult;
  openCodex: () => void;
  touch: (kind: TouchKind) => void;
  /** 动效开关与引导重播；不传时设置页隐藏这两行 */
  motionEnabled?: () => boolean;
  toggleMotion?: () => void;
  replayGuide?: () => void;
  contentRevision?: string;
}

interface ModalOptions {
  closable?: boolean;
  className?: string;
  onClose?: () => void;
}

/** W2-11 回访卡：离线小事 + 今日三件新事 + 明日预告 */
export interface ReturnCardInfo {
  lines: string[];
  goalLeft: number;
  goalReady: boolean;
  chance: number;
  gifts: number;
  dryFood: number;
  hungry: boolean;
}

/** W2-11 今日小结：4 个数字 + 明日预告 */
export interface DaySummaryInfo {
  exp: number;
  furniture: number;
  visitors: number;
  photos: number;
}

export class OverlayHost {
  readonly el: HTMLDivElement;
  private toastLayer: HTMLDivElement;
  private lastToast = { text: '', at: 0 };

  constructor(private root: HTMLElement, private cb: OverlayCallbacks) {
    this.el = h('div', 'overlay-host');
    this.toastLayer = h('div', 'toast-layer');
    this.toastLayer.setAttribute('aria-live', 'polite');
    this.el.appendChild(this.toastLayer);
    this.root.appendChild(this.el);
  }

  /** 最多堆叠 2 条，2.4 秒退场；同文案 1 秒内去重 */
  toast(text: string): void {
    const now = Date.now();
    if (text === this.lastToast.text && now - this.lastToast.at < 1000) return;
    this.lastToast = { text, at: now };
    while (this.toastLayer.childElementCount >= 2) {
      this.toastLayer.firstElementChild?.remove();
    }
    const t = h('div', 'toast', text);
    t.setAttribute('role', 'status');
    this.toastLayer.appendChild(t);
    requestAnimationFrame(() => t.classList.add('is-in'));
    window.setTimeout(() => {
      t.classList.remove('is-in');
      window.setTimeout(() => t.remove(), 260);
    }, 2400);
  }

  closeAll(): void {
    this.el.querySelectorAll('.modal-layer').forEach((node) => node.remove());
  }

  /** 是否有弹窗在场：引导条据此让位，避免压住弹窗 */
  hasModal(): boolean {
    return this.el.querySelector('.modal-layer') !== null;
  }

  /** 通用二次确认，供清档与重新开始复用 */
  confirm(options: {
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  }): void {
    this.openModal((close) => {
      const panel = h('div', 'panel confirm-panel');
      panel.appendChild(h('div', 'panel-kicker', options.title));
      panel.appendChild(h('p', 'panel-sub', options.message));
      const row = h('div', 'confirm-actions');
      const cancel = h('button', 'btn btn-ghost', options.cancelLabel);
      cancel.type = 'button';
      cancel.addEventListener('click', () => {
        emit('ui.close');
        close();
      });
      const confirm = h('button', `btn ${options.danger ? 'btn-danger' : 'btn-primary'}`, options.confirmLabel);
      confirm.type = 'button';
      confirm.addEventListener('click', () => {
        emit('ui.tap');
        close();
        options.onConfirm();
      });
      row.appendChild(cancel);
      row.appendChild(confirm);
      panel.appendChild(row);
      return panel;
    });
  }

  private openModal(build: (close: () => void) => HTMLElement, opts: ModalOptions = {}): () => void {
    const layer = h('div', 'modal-layer');
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    if (opts.className) layer.classList.add(opts.className);
    const backdrop = h('div', 'modal-backdrop');
    const card = h('div', 'modal-card');
    const previous = document.activeElement as HTMLElement | null;
    const close = () => {
      if (!layer.isConnected) return;
      layer.classList.remove('is-in');
      window.setTimeout(() => layer.remove(), 180);
      previous?.focus?.({ preventScroll: true });
      opts.onClose?.();
    };
    card.appendChild(build(close));
    layer.appendChild(backdrop);
    layer.appendChild(card);
    this.el.appendChild(layer);
    if (opts.closable !== false) backdrop.addEventListener('click', close);

    layer.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (opts.closable === false) return;
        event.preventDefault();
        emit('ui.close');
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      // 焦点圈定在弹窗内
      const items = Array.from(
        card.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
        )
      ).filter((node) => node.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    });

    requestAnimationFrame(() => {
      layer.classList.add('is-in');
      const target = card.querySelector<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled])'
      );
      target?.focus({ preventScroll: true });
    });
    return close;
  }

  private panelHeader(title: string, close: () => void, sub?: string): HTMLDivElement {
    const head = h('div', 'panel-head');
    const textWrap = h('div', 'panel-head-text');
    textWrap.appendChild(h('h2', 'panel-title', title));
    if (sub) textWrap.appendChild(h('p', 'panel-sub', sub));
    head.appendChild(textWrap);
    const x = h('button', 'panel-close', '×');
    x.type = 'button';
    x.setAttribute('aria-label', SETTINGS.close);
    x.addEventListener('click', () => {
      emit('ui.close');
      close();
    });
    head.appendChild(x);
    return head;
  }

  private statDeltas(reward: ActionReward): HTMLDivElement {
    const deltas = h('div', 'result-deltas');
    (Object.keys(reward.statDeltas) as (keyof typeof reward.statDeltas)[]).forEach((k) => {
      const label = HOME.stats[k];
      if (!label) return;
      deltas.appendChild(h('span', 'delta-chip', `${label} +${reward.statDeltas[k]}`));
    });
    if (reward.moodDelta > 0) {
      deltas.appendChild(h('span', 'delta-chip', `${HOME.stats.mood} +${reward.moodDelta}`));
    }
    if (reward.fullnessDelta > 0) {
      deltas.appendChild(h('span', 'delta-chip', `${HOME.fullness} +${reward.fullnessDelta}`));
    }
    if ((reward.bondDelta ?? 0) > 0) {
      deltas.appendChild(h('span', 'delta-chip', `${BOND_LABEL} +${reward.bondDelta}`));
    }
    return deltas;
  }

  showResult(reward: ActionReward, onContinue: () => void): void {
    this.openModal(
      (close) => {
        const panel = h('div', 'panel result-panel');
        panel.appendChild(h('div', 'panel-kicker', RESULT.title));
        panel.appendChild(h('div', 'result-amount', `+${reward.gained}`));
        panel.appendChild(h('div', 'result-caption', RESULT.exp));
        if (reward.capped) panel.appendChild(h('div', 'result-cap', RESULT.capped));
        if (reward.factor !== undefined && reward.factor < 1) {
          panel.appendChild(h('div', 'result-cap', `${RESULT.appetite} ×${reward.factor}`));
        }
        const deltas = this.statDeltas(reward);
        if (deltas.childElementCount > 0) panel.appendChild(deltas);
        const ok = h('button', 'btn btn-primary', RESULT.more);
        ok.type = 'button';
        ok.addEventListener('click', () => {
          close();
          onContinue();
        });
        panel.appendChild(ok);
        if (reward.gained > 0) emit('ui.tap');
        return panel;
      },
      { closable: false }
    );
  }

  showLevelUp(
    level: number,
    unlocks: number[],
    reward: ActionReward,
    onDone: () => void
  ): void {
    const flash = h('div', 'level-flash');
    this.el.appendChild(flash);
    window.setTimeout(() => flash.remove(), 900);
    emit('level.up');
    window.setTimeout(() => {
      this.openModal(
        (close) => {
          const panel = h('div', 'panel levelup-panel');
          panel.appendChild(h('div', 'panel-kicker', LEVELUP.title));
          const badge = h('div', 'levelup-badge');
          badge.appendChild(h('span', 'levelup-lv', 'Lv'));
          badge.appendChild(h('span', 'levelup-num', String(level)));
          panel.appendChild(badge);
          panel.appendChild(h('div', 'levelup-gain', `成长 +${reward.gained}`));

          const floats = this.statDeltas(reward);
          floats.classList.add('levelup-floats');
          panel.appendChild(floats);

          if (unlocks.length > 0) {
            panel.appendChild(h('div', 'unlock-title', LEVELUP.unlockTitle));
            const list = h('div', 'unlock-list');
            unlocks.slice(0, 2).forEach((lv) => {
              const item = h('div', 'unlock-item');
              item.appendChild(h('span', 'unlock-dot'));
              item.appendChild(h('span', 'unlock-text', UNLOCKS[lv] ?? ''));
              list.appendChild(item);
            });
            panel.appendChild(list);
          } else {
            panel.appendChild(h('p', 'unlock-empty', LEVELUP.noUnlock));
          }
          panel.appendChild(h('p', 'levelup-happy', LEVELUP.happy));

          const ok = h('button', 'btn btn-primary', RESULT.more);
          ok.type = 'button';
          ok.addEventListener('click', () => {
            close();
            onDone();
          });
          panel.appendChild(ok);
          return panel;
        },
        { closable: false }
      );
    }, 620);
  }

  showGoal(onDone: () => void): void {
    const store = this.cb.getStore();
    const candidates = store.goalCandidates;
    this.openModal(
      (close) => {
        const panel = h('div', 'panel goal-panel');
        panel.appendChild(h('div', 'panel-kicker', GOAL.title));
        panel.appendChild(h('p', 'panel-sub', GOAL.sub));
        const grid = h('div', 'reward-grid');
        candidates.forEach((id, i) => {
          const reward = REWARDS[id];
          if (!reward) return;
          const card = h('button', 'reward-card');
          card.type = 'button';
          const cvs = h('canvas', 'reward-icon');
          cvs.width = 216;
          cvs.height = 216;
          card.appendChild(cvs);
          card.appendChild(h('span', 'reward-name', reward.name));
          card.appendChild(h('span', 'reward-kind', reward.kind));
          card.addEventListener('click', () => {
            const ok = store.claimGoal(id);
            if (!ok) return;
            emit('goal.claim');
            close();
            this.toast(TOAST.rewardClaimed);
            onDone();
          });
          grid.appendChild(card);
          requestAnimationFrame(() => paintReward(cvs, i));
        });
        panel.appendChild(grid);
        return panel;
      },
      { closable: false }
    );
  }

  showFeed(onPick: (id: string) => void): void {
    const store = this.cb.getStore();
    this.openModal((close) => {
      const panel = h('div', 'panel feed-panel');
      panel.appendChild(this.panelHeader(FEED.title, close, FEED.sub));
      const grid = h('div', 'feed-grid');
      FEED.foods.forEach((food, i) => {
        const stock = store.foodCount(food.id);
        const card = h('button', 'feed-card');
        card.type = 'button';
        const cvs = h('canvas', 'feed-icon');
        cvs.width = 300;
        cvs.height = 300;
        card.appendChild(cvs);
        card.appendChild(h('span', 'feed-name', food.name));
        card.appendChild(h('span', 'feed-note', food.note));
        card.appendChild(
          h(
            'span',
            'feed-stock',
            stock > 0 ? `${FEED.stock} ${stock} ${FEED.unit}` : FEED.empty
          )
        );
        if (stock <= 0) {
          card.classList.add('is-off');
          card.setAttribute('aria-disabled', 'true');
        } else {
          card.addEventListener('click', () => {
            emit('action.feed.start');
            close();
            onPick(food.id);
          });
        }
        grid.appendChild(card);
        requestAnimationFrame(() => paintFood(cvs, i));
      });
      panel.appendChild(grid);
      return panel;
    });
  }

  showSettings(): void {
    this.openModal((close) => {
      const panel = h('div', 'panel settings-panel');
      panel.appendChild(this.panelHeader(SETTINGS.title, close));

      // 游玩
      panel.appendChild(h('div', 'setting-group', SETTINGS.groupPlay));
      if (this.cb.toggleMotion) {
        const motionRow = h('div', 'setting-row');
        const motionHead = h('div', 'setting-head');
        motionHead.appendChild(h('span', 'setting-label', SETTINGS.motion));
        motionHead.appendChild(h('span', 'setting-value', SETTINGS.motionHint));
        motionRow.appendChild(motionHead);
        const motionBtn = h(
          'button',
          'btn btn-small',
          this.cb.motionEnabled?.() === false ? SETTINGS.motionOff : SETTINGS.motionOn
        );
        motionBtn.type = 'button';
        motionBtn.setAttribute('aria-pressed', String(this.cb.motionEnabled?.() !== false));
        motionBtn.addEventListener('click', () => {
          emit('ui.tap');
          this.cb.toggleMotion?.();
          const on = this.cb.motionEnabled?.() !== false;
          motionBtn.textContent = on ? SETTINGS.motionOn : SETTINGS.motionOff;
          motionBtn.setAttribute('aria-pressed', String(on));
        });
        motionRow.appendChild(motionBtn);
        panel.appendChild(motionRow);
      }
      if (this.cb.replayGuide) {
        const guideRow = h('div', 'setting-row');
        const guideHead = h('div', 'setting-head');
        guideHead.appendChild(h('span', 'setting-label', SETTINGS.guideReplay));
        guideHead.appendChild(h('span', 'setting-value', SETTINGS.guideReplayHint));
        guideRow.appendChild(guideHead);
        const replay = h('button', 'btn btn-small', SETTINGS.guideReplay);
        replay.type = 'button';
        replay.addEventListener('click', () => {
          emit('ui.tap');
          close();
          this.cb.replayGuide?.();
        });
        guideRow.appendChild(replay);
        panel.appendChild(guideRow);
      }

      // 存档
      panel.appendChild(h('div', 'setting-group', SETTINGS.groupSave));
      const saveRow = h('div', 'setting-row');
      const saveHead = h('div', 'setting-head');
      saveHead.appendChild(h('span', 'setting-label', SETTINGS.save));
      saveHead.appendChild(h('span', 'setting-value', SETTINGS.saveHint));
      saveRow.appendChild(saveHead);
      const saveActions = h('div', 'setting-actions');
      const exportBtn = h('button', 'btn btn-small', SETTINGS.export);
      exportBtn.type = 'button';
      exportBtn.addEventListener('click', () => {
        emit('ui.tap');
        this.showExport();
      });
      const importBtn = h('button', 'btn btn-small', SETTINGS.import);
      importBtn.type = 'button';
      importBtn.addEventListener('click', () => {
        emit('ui.tap');
        this.showImport();
      });
      saveActions.appendChild(exportBtn);
      saveActions.appendChild(importBtn);
      saveRow.appendChild(saveActions);
      panel.appendChild(saveRow);

      // W4-07 本地埋点导出：环形缓冲 200 条，纯本地 JSON
      const telemetryRow = h('div', 'setting-row');
      const telemetryHead = h('div', 'setting-head');
      telemetryHead.appendChild(h('span', 'setting-label', SETTINGS.telemetry));
      telemetryHead.appendChild(h('span', 'setting-value', SETTINGS.telemetryHint));
      telemetryRow.appendChild(telemetryHead);
      const telemetryBtn = h('button', 'btn btn-small', SETTINGS.telemetryExport);
      telemetryBtn.type = 'button';
      telemetryBtn.addEventListener('click', () => {
        emit('ui.tap');
        downloadText('qishou-telemetry.json', telemetryExport());
      });
      telemetryRow.appendChild(telemetryBtn);
      panel.appendChild(telemetryRow);

      // 关于
      panel.appendChild(h('div', 'setting-group', SETTINGS.groupAbout));
      const versionRow = h('div', 'setting-row version-row');
      versionRow.appendChild(h('span', 'setting-label', SETTINGS.version));
      versionRow.appendChild(h('span', 'setting-version', APP_VERSION));
      panel.appendChild(versionRow);
      const contentRow = h('div', 'setting-row version-row');
      contentRow.appendChild(h('span', 'setting-label', SETTINGS.aboutContent));
      contentRow.appendChild(h('span', 'setting-version', this.cb.contentRevision ?? ''));
      panel.appendChild(contentRow);
      const audioRow = h('div', 'setting-row version-row');
      audioRow.appendChild(h('span', 'setting-label', SETTINGS.aboutAudio));
      audioRow.appendChild(h('span', 'setting-version', SETTINGS.aboutAudioValue));
      panel.appendChild(audioRow);
      panel.appendChild(h('p', 'setting-note', SETTINGS.aboutHint));

      // 危险区
      panel.appendChild(h('div', 'setting-group setting-group-danger', SETTINGS.groupDanger));
      const clearRow = h('div', 'setting-row');
      const clearHead = h('div', 'setting-head');
      clearHead.appendChild(h('span', 'setting-label', SETTINGS.clear));
      clearHead.appendChild(h('span', 'setting-value', SETTINGS.clearHint));
      clearRow.appendChild(clearHead);
      const clearBtn = h('button', 'btn btn-danger', SETTINGS.clear);
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', () => {
        emit('ui.tap');
        this.renderClearSteps(panel, close, 1);
      });
      clearRow.appendChild(clearBtn);
      panel.appendChild(clearRow);
      return panel;
    });
  }

  showExport(): void {
    const text = this.cb.exportText();
    emit('save.export');
    this.openModal((close) => {
      const panel = h('div', 'panel save-panel');
      panel.appendChild(this.panelHeader(SAVE_STATE.exportTitle, close, SETTINGS.exportHint));
      const area = h('textarea', 'save-textarea');
      area.readOnly = true;
      area.value = text;
      area.setAttribute('aria-label', SAVE_STATE.exportTitle);
      panel.appendChild(area);
      const row = h('div', 'confirm-actions');
      const copy = h('button', 'btn btn-small', SETTINGS.copy);
      copy.type = 'button';
      copy.addEventListener('click', () => {
        emit('ui.tap');
        void copyText(text).then((ok) => {
          copy.textContent = ok ? SETTINGS.copied : SETTINGS.copy;
        });
      });
      const download = h('button', 'btn btn-small btn-primary', SETTINGS.download);
      download.type = 'button';
      download.addEventListener('click', () => {
        emit('ui.tap');
        downloadText(SAVE_STATE.downloadName, text);
      });
      row.appendChild(copy);
      row.appendChild(download);
      panel.appendChild(row);
      return panel;
    });
  }

  showImport(): void {
    this.openModal((close) => {
      const panel = h('div', 'panel save-panel');
      panel.appendChild(this.panelHeader(SAVE_STATE.importTitle, close, SETTINGS.importHint));
      const area = h('textarea', 'save-textarea');
      area.placeholder = SETTINGS.importPlaceholder;
      area.setAttribute('aria-label', SAVE_STATE.importTitle);
      panel.appendChild(area);
      const error = h('p', 'name-error');
      panel.appendChild(error);
      const row = h('div', 'confirm-actions');
      const cancel = h('button', 'btn btn-ghost', SETTINGS.cancel);
      cancel.type = 'button';
      cancel.addEventListener('click', () => {
        emit('ui.close');
        close();
      });
      const confirm = h('button', 'btn btn-primary', SETTINGS.import);
      confirm.type = 'button';
      confirm.addEventListener('click', () => {
        const result = this.cb.importText(area.value);
        if (!result.ok) {
          error.textContent = `${SETTINGS.importFail}${result.detail}`;
          error.classList.add('is-visible');
          emit('ui.error');
          return;
        }
        emit('save.import');
        error.classList.remove('is-visible');
        close();
        this.toast(SAVE_STATE.importDone);
        window.setTimeout(() => window.location.reload(), 600);
      });
      row.appendChild(cancel);
      row.appendChild(confirm);
      panel.appendChild(row);
      return panel;
    });
  }

  private renderClearSteps(panel: HTMLElement, close: () => void, step: 1 | 2): void {
    panel.replaceChildren();
    if (step === 1) {
      panel.appendChild(h('div', 'panel-kicker', SETTINGS.clearConfirmTitle));
      panel.appendChild(h('p', 'panel-sub', SETTINGS.clearWarn));
      const row = h('div', 'confirm-actions');
      const cancel = h('button', 'btn btn-ghost', SETTINGS.cancel);
      cancel.type = 'button';
      cancel.addEventListener('click', () => {
        close();
        window.setTimeout(() => this.showSettings(), 0);
      });
      const next = h('button', 'btn btn-danger', SETTINGS.clearContinue);
      next.type = 'button';
      next.addEventListener('click', () => {
        emit('ui.tap');
        this.renderClearSteps(panel, close, 2);
      });
      row.appendChild(cancel);
      row.appendChild(next);
      panel.appendChild(row);
      return;
    }
    panel.appendChild(h('div', 'panel-kicker', SETTINGS.clearConfirmTitle));
    panel.appendChild(h('p', 'panel-sub', SETTINGS.clearTypeHint));
    const input = h('input', 'clear-input');
    input.type = 'text';
    input.placeholder = SETTINGS.clearPlaceholder;
    input.autocomplete = 'off';
    panel.appendChild(input);
    const error = h('p', 'name-error');
    panel.appendChild(error);
    const row = h('div', 'confirm-actions');
    const cancel = h('button', 'btn btn-ghost', SETTINGS.cancel);
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      close();
      window.setTimeout(() => this.showSettings(), 0);
    });
    const confirm = h('button', 'btn btn-danger', SETTINGS.clearConfirm);
    confirm.type = 'button';
    confirm.addEventListener('click', () => {
      if (input.value !== SETTINGS.clearPlaceholder) {
        error.textContent = SETTINGS.clearMismatch;
        error.classList.add('is-visible');
        emit('ui.error');
        return;
      }
      emit('save.clear');
      close();
      window.setTimeout(() => this.cb.clearSave(), 120);
    });
    row.appendChild(cancel);
    row.appendChild(confirm);
    panel.appendChild(row);
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
  }

  showStatus(): void {
    const store = this.cb.getStore();
    this.openModal((close) => {
      const panel = h('div', 'panel status-panel');
      panel.appendChild(this.panelHeader(STATUS.title, close));

      const s = store.data;
      panel.appendChild(h('div', 'section-title', TOUCH.today));
      const touchRow = h('div', 'status-touch-row');
      const touchDefs: Array<[TouchKind, string, number, number]> = [
        ['head', TOUCH.head, s.touch.counts.head, TOUCH_DAILY_LIMIT.head],
        ['tease', TOUCH.tease, s.touch.counts.tease, TOUCH_DAILY_LIMIT.tease],
        ['feed', TOUCH.feed, s.feedCount, 3],
        ['brush', TOUCH.brush, s.touch.counts.brush, TOUCH_DAILY_LIMIT.brush],
      ];
      for (const [kind, label, count, limit] of touchDefs) {
        const btn = h('button', 'btn btn-small status-touch', `${label} ${count}/${limit}`);
        btn.type = 'button';
        btn.addEventListener('click', () => {
          emit('ui.tap');
          close();
          this.cb.touch(kind);
        });
        touchRow.appendChild(btn);
      }
      panel.appendChild(touchRow);
      panel.appendChild(h('p', 'locked-hint', TOUCH.dragHint));

      const cap = statCap(s.level);
      panel.appendChild(h('div', 'section-title', STATUS.attributes));
      const statList = h('div', 'status-stats');
      (['vigor', 'wit', 'bond'] as const).forEach((key) => {
        const row = h('div', 'status-stat-row');
        row.appendChild(h('span', 'status-stat-key', HOME.stats[key]));
        const track = h('div', 'status-stat-track');
        const fill = h('div', 'status-stat-fill');
        fill.style.width = `${Math.min(100, (s.stats[key] / cap) * 100)}%`;
        track.appendChild(fill);
        row.appendChild(track);
        row.appendChild(h('span', 'status-stat-val', `${s.stats[key]}/${cap}`));
        statList.appendChild(row);
      });
      const moodRow = h('div', 'status-stat-row');
      moodRow.appendChild(h('span', 'status-stat-key', HOME.stats.mood));
      const moodTrack = h('div', 'status-stat-track');
      const mood = s.creature.needs.mood;
      const moodFill = h('div', 'status-stat-fill mood-fill');
      moodFill.style.width = `${(mood / MOOD_MAX) * 100}%`;
      moodTrack.appendChild(moodFill);
      moodRow.appendChild(moodTrack);
      moodRow.appendChild(h('span', 'status-stat-val', `${Math.round(mood)}/${MOOD_MAX}`));
      statList.appendChild(moodRow);
      panel.appendChild(statList);

      panel.appendChild(h('div', 'section-title', STATUS.appearance));
      const lookInfo = h('div', 'status-look');
      const dot = h('span', 'look-color-dot');
      dot.style.background = COLORS[s.colorIndex] ?? COLORS[0];
      lookInfo.appendChild(dot);
      lookInfo.appendChild(h('span', 'status-look-text', COLOR_NAMES[s.colorIndex] ?? COLOR_NAMES[0]));
      lookInfo.appendChild(h('span', 'status-look-sub', `${STATUS.formTitle} · ${formName(s.level)}`));
      panel.appendChild(lookInfo);

      const crownRow = h('div', 'choice-row');
      crownRow.appendChild(h('span', 'choice-label', CREATE.appearanceLabels.crown));
      const crownWrap = h('div', 'choice-chips');
      APPEARANCE_TEXT.crowns.forEach((name, i) => {
        const chip = h('button', 'choice-chip', name);
        chip.type = 'button';
        if (i === s.appearance.crown) chip.classList.add('is-selected');
        if (s.level < 4) {
          chip.classList.add('is-locked');
          chip.addEventListener('click', () => this.toast(STATUS.crownLocked));
        } else {
          chip.addEventListener('click', () => {
            store.setCrown(i);
            crownWrap.querySelectorAll('.choice-chip').forEach((n, idx) => {
              n.classList.toggle('is-selected', idx === i);
            });
            emit('ui.tap');
          });
        }
        crownWrap.appendChild(chip);
      });
      crownRow.appendChild(crownWrap);
      panel.appendChild(crownRow);
      if (s.level < 4) panel.appendChild(h('p', 'locked-hint', STATUS.crownLocked));

      const backRow = h('div', 'choice-row');
      backRow.appendChild(h('span', 'choice-label', CREATE.appearanceLabels.back));
      const backWrap = h('div', 'choice-chips');
      APPEARANCE_TEXT.backs.forEach((name, i) => {
        const chip = h('button', 'choice-chip', name);
        chip.type = 'button';
        if (i === s.appearance.back) chip.classList.add('is-selected');
        if (s.level < 7) {
          chip.classList.add('is-locked');
          chip.addEventListener('click', () => this.toast(STATUS.backLocked));
        } else {
          chip.addEventListener('click', () => {
            store.setBack(i);
            backWrap.querySelectorAll('.choice-chip').forEach((n, idx) => {
              n.classList.toggle('is-selected', idx === i);
            });
            emit('ui.tap');
          });
        }
        backWrap.appendChild(chip);
      });
      backRow.appendChild(backWrap);
      panel.appendChild(backRow);
      if (s.level < 7) panel.appendChild(h('p', 'locked-hint', STATUS.backLocked));
      if (s.level < 3) panel.appendChild(h('p', 'locked-hint', STATUS.accentLocked));

      panel.appendChild(h('div', 'section-title', STATUS.collection));
      const collection = h('div', 'collection-list');
      if (s.collection.length === 0) {
        collection.appendChild(h('span', 'collection-empty', STATUS.emptyCollection));
      } else {
        s.collection.forEach((id) => {
          const item = REWARDS[id];
          if (!item) return;
          collection.appendChild(h('span', 'collection-chip', item.name));
        });
      }
      panel.appendChild(collection);

      const codexBtn = h('button', 'btn btn-ghost codex-btn', STATUS.codex);
      codexBtn.type = 'button';
      codexBtn.addEventListener('click', () => {
        emit('ui.tap');
        close();
        this.cb.openCodex();
      });
      panel.appendChild(codexBtn);
      return panel;
    });
  }

  /** W2-11 回访卡：离线小事 1–2 条 + 今日三件新事（目标／来客／包裹）+ 明日预告 */
  showReturnCard(info: ReturnCardInfo, onDone: () => void): void {
    this.openModal(
      (close) => {
        const panel = h('div', 'panel offline-panel');
        panel.appendChild(h('div', 'panel-kicker', RETURN.title));
        panel.appendChild(h('p', 'panel-sub', RETURN.sub));
        const list = h('div', 'offline-list');
        const addRow = (text: string) => {
          const item = h('div', 'offline-row');
          item.appendChild(h('span', 'offline-dot'));
          item.appendChild(h('span', 'offline-text', text));
          list.appendChild(item);
        };
        const lines = (info.lines.length > 0 ? info.lines : [RETURN.quiet]).slice(0, 2);
        if (info.hungry) lines.push(RETURN.hungry);
        for (const text of lines) addRow(text);
        addRow(
          `${RETURN.goal} ${
            info.goalReady ? RETURN.goalReady : `${RETURN.goalLeft} ${info.goalLeft} ${HOME.expLabel}`
          }`
        );
        addRow(`${RETURN.chance} ${info.chance}%`);
        addRow(`${RETURN.gift} ${info.gifts} · ${RETURN.dryFood} ${info.dryFood}`);
        panel.appendChild(list);
        panel.appendChild(h('p', 'panel-sub', `${RETURN.tomorrow}：${RETURN.tomorrowLine}`));
        const ok = h('button', 'btn btn-primary', RETURN.start);
        ok.type = 'button';
        ok.addEventListener('click', () => {
          emit('ui.tap');
          close();
          onDone();
        });
        panel.appendChild(ok);
        return panel;
      },
      { closable: false }
    );
  }

  /** W2-11 今日小结：共鸣／家具／访客／照片 + 明日预告 */
  /** W4-03 本周：周签与周报同屏，数字全部取自存档 */
  showWeek(
    info: {
      guests: string[];
      journal: number;
      coins: number;
      signed: boolean;
      sign: string;
    },
    onSign: () => void
  ): void {
    this.openModal((close) => {
      const panel = h('div', 'panel offline-panel');
      panel.appendChild(h('div', 'panel-kicker', WEEK.title));
      panel.appendChild(
        h(
          'p',
          'panel-sub',
          `${WEEK.guests} ${info.guests.join('、')} · ${WEEK.journal} ${info.journal} · ${WEEK.coins} ${info.coins}`
        )
      );
      const sign = h('button', 'btn btn-primary', info.signed ? WEEK.signed : `${WEEK.sign} · ${info.sign}`);
      sign.type = 'button';
      sign.disabled = info.signed;
      sign.addEventListener('click', () => {
        if (sign.disabled) return;
        onSign();
        sign.disabled = true;
        sign.textContent = WEEK.signed;
        close();
      });
      panel.appendChild(sign);
      return panel;
    });
  }

  showDaySummary(info: DaySummaryInfo, onDone: () => void): void {
    this.openModal(
      (close) => {
        const panel = h('div', 'panel offline-panel');
        panel.appendChild(h('div', 'panel-kicker', SUMMARY.title));
        panel.appendChild(h('p', 'panel-sub', SUMMARY.sub));
        const list = h('div', 'offline-list');
        const rows: Array<[string, number]> = [
          [SUMMARY.exp, info.exp],
          [SUMMARY.furniture, info.furniture],
          [SUMMARY.visitor, info.visitors],
          [SUMMARY.photo, info.photos],
        ];
        for (const [label, value] of rows) {
          const item = h('div', 'offline-row');
          item.appendChild(h('span', 'offline-text', `${label} ${value}`));
          list.appendChild(item);
        }
        panel.appendChild(list);
        panel.appendChild(h('p', 'panel-sub', SUMMARY.tomorrow));
        const ok = h('button', 'btn btn-primary', SUMMARY.done);
        ok.type = 'button';
        ok.addEventListener('click', () => {
          close();
          onDone();
        });
        panel.appendChild(ok);
        return panel;
      },
      { closable: false }
    );
  }
}

export function paintFood(canvas: HTMLCanvasElement, index: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = 150;
  ctx.scale(2, 2);
  const c = size / 2;

  // 陶碟
  ctx.beginPath();
  ctx.ellipse(c, c + 30, 52, 16, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(43,42,40,0.1)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(c, c + 26, 46, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#EBE2D2';
  ctx.fill();
  ctx.strokeStyle = 'rgba(43,42,40,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (index === 0) {
    // 苔露团
    ctx.beginPath();
    ctx.arc(c, c + 2, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#7E9A62';
    ctx.fill();
    ctx.strokeStyle = '#2B2A28';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rr = 26 + (i % 3) * 3;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * rr, c + 2 + Math.sin(a) * rr);
      ctx.lineTo(c + Math.cos(a) * (rr + 8), c + 2 + Math.sin(a) * (rr + 8));
      ctx.strokeStyle = 'rgba(74,92,52,0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(c - 10, c - 12, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
  } else if (index === 1) {
    // 棱糖
    const grad = ctx.createLinearGradient(c - 30, c - 30, c + 30, c + 30);
    grad.addColorStop(0, '#E9D8A8');
    grad.addColorStop(1, '#C79A5E');
    ctx.beginPath();
    ctx.moveTo(c, c - 36);
    ctx.lineTo(c + 28, c - 4);
    ctx.lineTo(c, c + 32);
    ctx.lineTo(c - 28, c - 4);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#2B2A28';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c, c - 36);
    ctx.lineTo(c, c + 32);
    ctx.lineTo(c + 28, c - 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c, c - 36);
    ctx.lineTo(c - 28, c - 4);
    ctx.strokeStyle = 'rgba(43,42,40,0.35)';
    ctx.stroke();
  } else {
    // 潮泡冻
    ctx.beginPath();
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = 32 + Math.sin(a * 3) * 4;
      const x = c + Math.cos(a) * rr;
      const y = c + 2 + Math.sin(a) * rr * 0.82;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(126,190,186,0.75)';
    ctx.fill();
    ctx.strokeStyle = '#2B2A28';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    const bubbles: [number, number, number][] = [
      [-10, -6, 7],
      [9, 2, 5],
      [2, 13, 4],
      [14, -12, 3.5],
    ];
    for (const [bx, by, br] of bubbles) {
      ctx.beginPath();
      ctx.arc(c + bx, c + 2 + by, br, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,42,40,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
}

function paintReward(canvas: HTMLCanvasElement, index: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = 108;
  ctx.scale(2, 2);
  const c = size / 2;
  const accentPool = [COLORS[0], COLORS[5], COLORS[2], COLORS[3], COLORS[6], COLORS[11]];
  const accent = accentPool[index % accentPool.length];

  ctx.beginPath();
  ctx.arc(c, c, 44, 0, Math.PI * 2);
  ctx.fillStyle = '#F8F3E9';
  ctx.fill();
  ctx.strokeStyle = 'rgba(43,42,40,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(c, c, 36, 0, Math.PI * 2);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = '#2B2A28';
  ctx.fillStyle = accent;
  ctx.lineWidth = 2.2;
  const kind = index % 6;
  if (kind === 0) {
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.bezierCurveTo(-22, 4, -16, -18, 0, -22);
    ctx.bezierCurveTo(16, -18, 22, 4, 0, 18);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(0, 16);
    ctx.stroke();
  } else if (kind === 1) {
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(17, 0);
    ctx.lineTo(0, 22);
    ctx.lineTo(-17, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(0, 22);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.stroke();
  } else if (kind === 2) {
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 4;
      const rr = 1 + i * 0.35;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (kind === 3) {
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.bezierCurveTo(16, -8, 14, 10, 0, 20);
    ctx.bezierCurveTo(-14, 10, -16, -8, 0, -22);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 4) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? 22 : 9;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 2, 20, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 7, 16);
      ctx.lineTo(i * 9, 6);
      ctx.stroke();
    }
  }
  ctx.restore();
}
