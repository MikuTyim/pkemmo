import { audio } from '../audio';
import { APP_VERSION, COLORS, MOOD_MAX, SOFT_DAILY_GOAL } from '../core/constants';
import { ITEM_BY_ID, SLOT_LABEL, SLOT_ORDER } from '../core/catalog';
import { statCap, type ActionReward } from '../core/logic';
import type { Store } from '../core/store';
import {
  APPEARANCE_TEXT,
  COLOR_NAMES,
  CREATE,
  FEED,
  GOAL,
  HOME,
  LEVELUP,
  RESULT,
  REWARDS,
  SETTINGS,
  SHOP,
  SPECIES_TEXT,
  STATUS,
  TOAST,
  UNLOCKS,
  WARDROBE,
} from '../core/strings';
import { drawCreature } from '../render/creature';
import { h } from './dom';
import { buildLook, displayName, formName } from './look';
import { openShop } from './shop';
import { openWardrobe } from './wardrobe';

export interface OverlayCallbacks {
  getStore: () => Store;
  getVolume: () => number;
  setVolume: (v: number) => void;
  clearSave: () => void;
}

interface ModalOptions {
  closable?: boolean;
  className?: string;
  onClose?: () => void;
}

export class OverlayHost {
  readonly el: HTMLDivElement;
  private toastLayer: HTMLDivElement;
  private activeModal: (() => void) | null = null;

  constructor(private root: HTMLElement, private cb: OverlayCallbacks) {
    this.el = h('div', 'overlay-host');
    this.toastLayer = h('div', 'toast-layer');
    this.el.appendChild(this.toastLayer);
    this.root.appendChild(this.el);
  }

  toast(text: string): void {
    const t = h('div', 'toast', text);
    this.toastLayer.appendChild(t);
    requestAnimationFrame(() => t.classList.add('is-in'));
    window.setTimeout(() => {
      t.classList.remove('is-in');
      window.setTimeout(() => t.remove(), 260);
    }, 2200);
  }

  closeAll(): void {
    this.el.querySelectorAll('.modal-layer').forEach((node) => node.remove());
    this.activeModal = null;
  }

  openPanel(build: (close: () => void) => HTMLElement, opts: ModalOptions = {}): () => void {
    return this.openModal(build, opts);
  }

  private openModal(build: (close: () => void) => HTMLElement, opts: ModalOptions = {}): () => void {
    this.activeModal?.();
    const layer = h('div', 'modal-layer');
    if (opts.className) layer.classList.add(opts.className);
    const backdrop = h('div', 'modal-backdrop');
    const card = h('div', 'modal-card');
    const close = () => {
      if (!layer.isConnected) return;
      layer.classList.remove('is-in');
      window.setTimeout(() => layer.remove(), 180);
      if (this.activeModal === close) this.activeModal = null;
      opts.onClose?.();
    };
    this.activeModal = close;
    card.appendChild(build(close));
    layer.appendChild(backdrop);
    layer.appendChild(card);
    this.el.appendChild(layer);
    if (opts.closable !== false) backdrop.addEventListener('click', close);
    requestAnimationFrame(() => layer.classList.add('is-in'));
    return close;
  }

  panelHeader(title: string, close: () => void, sub?: string): HTMLDivElement {
    const head = h('div', 'panel-head');
    const textWrap = h('div', 'panel-head-text');
    textWrap.appendChild(h('h2', 'panel-title', title));
    if (sub) textWrap.appendChild(h('p', 'panel-sub', sub));
    head.appendChild(textWrap);
    const x = h('button', 'panel-close', '×');
    x.type = 'button';
    x.setAttribute('aria-label', SETTINGS.close);
    x.addEventListener('click', () => {
      audio.close();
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
        const deltas = this.statDeltas(reward);
        if (deltas.childElementCount > 0) panel.appendChild(deltas);
        if (reward.softGained > 0) {
          panel.appendChild(h('div', 'result-soft', `✦ ${HOME.soft} +${reward.softGained}`));
        }
        const ok = h('button', 'btn btn-primary', RESULT.more);
        ok.type = 'button';
        ok.addEventListener('click', () => {
          close();
          onContinue();
        });
        panel.appendChild(ok);
        if (reward.gained > 0) audio.tap();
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
    audio.levelUp();
    window.setTimeout(() => {
      this.openModal(
        (close) => {
          const panel = h('div', 'panel levelup-panel');
          panel.appendChild(h('div', 'panel-kicker', LEVELUP.title));
          const badge = h('div', 'levelup-badge');
          badge.appendChild(h('span', 'levelup-lv', 'Lv'));
          badge.appendChild(h('span', 'levelup-num', String(level)));
          panel.appendChild(badge);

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
            audio.goal();
            close();
            this.toast(`${TOAST.rewardClaimed} · ${HOME.soft} +${SOFT_DAILY_GOAL}`);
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

  showFeed(onPick: (id: string) => void): void {    this.openModal((close) => {
      const panel = h('div', 'panel feed-panel');
      panel.appendChild(this.panelHeader(FEED.title, close, FEED.sub));
      const grid = h('div', 'feed-grid');
      FEED.foods.forEach((food, i) => {
        const card = h('button', 'feed-card');
        card.type = 'button';
        const cvs = h('canvas', 'feed-icon');
        cvs.width = 300;
        cvs.height = 300;
        card.appendChild(cvs);
        card.appendChild(h('span', 'feed-name', food.name));
        card.appendChild(h('span', 'feed-note', food.note));
        card.addEventListener('click', () => {
          audio.feed();
          close();
          onPick(food.id);
        });
        grid.appendChild(card);
        requestAnimationFrame(() => paintFood(cvs, i));
      });
      panel.appendChild(grid);
      return panel;
    });
  }

  showWardrobe(): void {
    openWardrobe(this, this.cb.getStore());
  }

  showShop(): void {
    openShop(this, this.cb.getStore());
  }

  showSettings(): void {
    this.openModal((close) => {
      const panel = h('div', 'panel settings-panel');
      panel.appendChild(this.panelHeader(SETTINGS.title, close));

      const volumeRow = h('div', 'setting-row');
      const volumeHead = h('div', 'setting-head');
      volumeHead.appendChild(h('span', 'setting-label', SETTINGS.volume));
      const volumeValue = h('span', 'setting-value', '60');
      volumeHead.appendChild(volumeValue);
      volumeRow.appendChild(volumeHead);
      const slider = h('input', 'volume-slider');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '100';
      slider.value = String(this.cb.getVolume());
      volumeValue.textContent = slider.value;
      slider.addEventListener('input', () => {
        volumeValue.textContent = slider.value;
        this.cb.setVolume(Number(slider.value));
      });
      volumeRow.appendChild(slider);
      panel.appendChild(volumeRow);

      const saveRow = h('div', 'setting-row');
      const saveHead = h('div', 'setting-head');
      saveHead.appendChild(h('span', 'setting-label', SETTINGS.save));
      saveHead.appendChild(h('span', 'setting-value', SETTINGS.saveHint));
      saveRow.appendChild(saveHead);
      const clearBtn = h('button', 'btn btn-danger', SETTINGS.clear);
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', () => {
        audio.tap();
        this.renderClearSteps(panel, close, 1);
      });
      saveRow.appendChild(clearBtn);
      panel.appendChild(saveRow);

      const versionRow = h('div', 'setting-row version-row');
      versionRow.appendChild(h('span', 'setting-label', SETTINGS.version));
      versionRow.appendChild(h('span', 'setting-version', APP_VERSION));
      panel.appendChild(versionRow);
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
        audio.tap();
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
        audio.error();
        return;
      }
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
      const moodFill = h('div', 'status-stat-fill mood-fill');
      moodFill.style.width = `${(s.mood / MOOD_MAX) * 100}%`;
      moodTrack.appendChild(moodFill);
      moodRow.appendChild(moodTrack);
      moodRow.appendChild(h('span', 'status-stat-val', `${s.mood}/${MOOD_MAX}`));
      statList.appendChild(moodRow);

      const cleanRow = h('div', 'status-stat-row');
      cleanRow.appendChild(h('span', 'status-stat-key', HOME.stats.clean));
      const cleanTrack = h('div', 'status-stat-track');
      const cleanFill = h('div', 'status-stat-fill clean-fill');
      cleanFill.style.width = `${(s.clean / 100) * 100}%`;
      cleanTrack.appendChild(cleanFill);
      cleanRow.appendChild(cleanTrack);
      cleanRow.appendChild(h('span', 'status-stat-val', `${s.clean}/100`));
      statList.appendChild(cleanRow);
      panel.appendChild(statList);

      if (s.inventory.soap > 0 && s.clean < 100) {
        const soapBtn = h(
          'button',
          'btn btn-ghost btn-small soap-btn',
          `${HOME.stats.clean} · ${SHOP.soapStock} ×${s.inventory.soap}`
        );
        soapBtn.type = 'button';
        soapBtn.addEventListener('click', () => {
          if (!store.useSoap()) {
            audio.error();
            this.toast(TOAST.noSoap);
            return;
          }
          audio.tap();
          this.toast(TOAST.soapUsed);
          s.inventory.soap = store.data.inventory.soap;
          s.clean = store.data.clean;
          cleanFill.style.width = `${(store.data.clean / 100) * 100}%`;
          cleanRow.lastElementChild!.textContent = `${store.data.clean}/100`;
          if (store.data.inventory.soap <= 0) soapBtn.remove();
        });
        panel.appendChild(soapBtn);
      }

      panel.appendChild(h('div', 'section-title', STATUS.appearance));
      const lookInfo = h('div', 'status-look');
      const dot = h('span', 'look-color-dot');
      dot.style.background = COLORS[s.colorIndex] ?? COLORS[0];
      lookInfo.appendChild(dot);
      lookInfo.appendChild(h('span', 'status-look-text', COLOR_NAMES[s.colorIndex] ?? COLOR_NAMES[0]));
      lookInfo.appendChild(h('span', 'status-look-sub', `${STATUS.formTitle} · ${formName(s.level)}`));
      panel.appendChild(lookInfo);

      const outfitList = h('div', 'outfit-summary');
      SLOT_ORDER.forEach((slot) => {
        const id = s.outfit[slot];
        const item = id ? ITEM_BY_ID[id] : null;
        const row = h('div', 'outfit-row');
        row.appendChild(h('span', 'outfit-slot', SLOT_LABEL[slot]));
        row.appendChild(
          h('span', 'outfit-name', item ? item.name : WARDROBE.emptySlot)
        );
        outfitList.appendChild(row);
      });
      panel.appendChild(outfitList);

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
            audio.tap();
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
      STATUS.backOptions.forEach((name, i) => {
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
            audio.tap();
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
        audio.tap();
        this.showCodex();
      });
      panel.appendChild(codexBtn);
      return panel;
    });
  }

  showCodex(): void {
    const store = this.cb.getStore();
    this.openModal((close) => {
      const panel = h('div', 'panel codex-panel');
      panel.appendChild(this.panelHeader(STATUS.codex, close, STATUS.codexSub));
      const s = store.data;
      const entry = h('div', 'codex-entry');
      const cvs = h('canvas', 'codex-canvas');
      cvs.width = 320;
      cvs.height = 320;
      entry.appendChild(cvs);
      const meta = h('div', 'codex-meta');
      meta.appendChild(h('div', 'codex-name', displayName(s.name, s.level)));
      meta.appendChild(h('div', 'codex-sub', SPECIES_TEXT[s.species].name));
      meta.appendChild(h('div', 'codex-sub', `${STATUS.formTitle} · ${formName(s.level)}`));
      meta.appendChild(h('div', 'codex-tag', STATUS.codexSelf));
      entry.appendChild(meta);
      panel.appendChild(entry);
      requestAnimationFrame(() => {
        const ctx = cvs.getContext('2d');
        if (!ctx) return;
        ctx.scale(2, 2);
        const look = buildLook({
          species: s.species,
          colorIndex: s.colorIndex,
          appearance: s.appearance,
          level: s.level,
          outfit: s.outfit,
          dyes: s.dyes,
          clean: s.clean,
        });
        drawCreature(
          ctx,
          look,
          80,
          148,
          { t: 1200, happy: 0, entrance: 1, mood: s.mood },
          40
        );
      });
      const locked = h('div', 'codex-locked-grid');
      for (let i = 0; i < 3; i++) {
        const cell = h('div', 'codex-locked');
        cell.appendChild(h('span', 'codex-q', '?'));
        cell.appendChild(h('span', 'codex-lock-text', STATUS.codexLocked));
        locked.appendChild(cell);
      }
      panel.appendChild(locked);
      return panel;
    });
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
