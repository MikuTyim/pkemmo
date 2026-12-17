import { audio } from '../audio';
import {
  ITEM_BY_ID,
  OUTFIT_PRESETS,
  RARITY_LABEL,
  SLOT_LABEL,
  SLOT_ORDER,
  applyPreset,
  clothConflict,
  isDyeable,
  itemsBySlot,
  presetMissing,
  priceOf,
  type ClothItem,
  type Outfit,
  type SlotId,
} from '../core/catalog';
import type { Store } from '../core/store';
import { TOAST, WARDROBE } from '../core/strings';
import { drawRoomBg } from '../render/backdrop';
import { drawCreature } from '../render/creature';
import { drawClothIcon } from '../render/items';
import { h } from './dom';
import { buildLook } from './look';

interface OpenOptions {
  className?: string;
  closable?: boolean;
  onClose?: () => void;
}

export interface ModalApi {
  openPanel(build: (close: () => void) => HTMLElement, opts?: OpenOptions): () => void;
  panelHeader(title: string, close: () => void, sub?: string): HTMLElement;
  toast(text: string): void;
}

export function openWardrobe(api: ModalApi, store: Store): void {
  const current = store.data.outfit;
  let draft: Outfit = { ...current };
  let activeSlot: SlotId = 'hair';
  let sway = 0;
  let targetSway = 0;
  let dragging = false;
  let lastX = 0;
  let closeModal: (() => void) | null = null;
  const removeSway: (() => void)[] = [];

  const draw = (): void => {
    if (!preview.isConnected) return;
    const ctx = preview.getContext('2d');
    if (!ctx) return;
    const w = preview.width / 2;
    const hgt = preview.height / 2;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, w, hgt, 16);
    ctx.clip();
    ctx.save();
    ctx.scale(w / 720, hgt / 1280);
    drawRoomBg(ctx, draft.bg || 'bg-moss', performance.now(), store.data.inventory.decor);
    ctx.restore();
    const swayEnabled = !dragging;
    if (swayEnabled) {
      targetSway = Math.sin(performance.now() * 0.0009) * 4;
    }
    sway += (targetSway - sway) * 0.12;
    ctx.translate(w / 2, hgt * 0.52);
    ctx.rotate((sway * Math.PI) / 180);
    ctx.translate(-w / 2, -hgt * 0.52);
    const look = buildLook({
      species: store.data.species,
      colorIndex: store.data.colorIndex,
      appearance: store.data.appearance,
      level: store.data.level,
      outfit: draft,
      dyes: store.data.dyes,
      clean: store.data.clean,
    });
    drawCreature(
      ctx,
      look,
      w / 2,
      hgt - 12,
      {
        t: performance.now(),
        happy: 0,
        entrance: 1,
        mood: store.data.mood,
        hungry: store.data.fullness < 25,
        lookX: 0,
      },
      108
    );
    ctx.restore();
    if (preview.isConnected) requestAnimationFrame(draw);
  };

  const preview = h('canvas', 'wardrobe-preview');
  preview.width = 480;
  preview.height = 800;
  preview.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    preview.setPointerCapture(e.pointerId);
  });
  const onMove = (e: PointerEvent): void => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    targetSway = Math.max(-15, Math.min(15, targetSway + dx * 0.35));
  };
  const onUp = (): void => {
    dragging = false;
  };
  preview.addEventListener('pointermove', onMove);
  preview.addEventListener('pointerup', onUp);
  preview.addEventListener('pointercancel', onUp);
  removeSway.push(() => {
    preview.removeEventListener('pointermove', onMove);
    preview.removeEventListener('pointerup', onUp);
    preview.removeEventListener('pointercancel', onUp);
  });

  api.openPanel(
    (close) => {
      closeModal = close;
      const panel = h('div', 'panel wardrobe-panel');
      panel.appendChild(api.panelHeader(WARDROBE.title, close, WARDROBE.sub));

      const wallet = h('div', 'wardrobe-wallet');
      wallet.appendChild(h('span', 'soft-icon', '✦'));
      wallet.appendChild(h('span', 'soft-value', String(store.data.currency.soft)));
      wallet.appendChild(h('span', 'soft-unit', WARDROBE.balance));
      wallet.appendChild(h('span', 'dye-stock', `${WARDROBE.dyeStock} ×${store.data.inventory.dye}`));
      panel.appendChild(wallet);

      const body = h('div', 'wardrobe-body');

      const tabs = h('div', 'wardrobe-tabs');
      const grid = h('div', 'wardrobe-grid');
      const notes = h('div', 'wardrobe-notes');
      const stage = h('div', 'wardrobe-stage');
      const stageName = h('div', 'wardrobe-stage-name');
      stage.appendChild(preview);
      stage.appendChild(h('div', 'wardrobe-sway-hint', WARDROBE.swayHint));
      stage.appendChild(stageName);
      stage.appendChild(notes);

      const renderNotes = (): void => {
        notes.replaceChildren();
        const hair = ITEM_BY_ID[draft.hair];
        const top = ITEM_BY_ID[draft.top];
        const bottom = ITEM_BY_ID[draft.bottom];
        const list: string[] = [];
        if (hair?.longHair) list.push(WARDROBE.conflictHair);
        if (top?.cape) list.push(WARDROBE.conflictCape);
        if (bottom && bottom.tailOpening === false) list.push(WARDROBE.conflictTail);
        if (top) list.push(WARDROBE.conflictPattern);
        const hasConflict = itemsBySlot(activeSlot).some(
          (entry) =>
            clothConflict(entry, {
              level: store.data.level,
              crown: store.data.appearance.crown,
              back: store.data.appearance.back,
            }) !== null
        );
        if (hasConflict) list.push(WARDROBE.conflictGrayHint);
        list.forEach((text) => notes.appendChild(h('span', 'wardrobe-note', text)));
        const item = ITEM_BY_ID[draft[activeSlot]];
        stageName.textContent = item ? item.name : SLOT_LABEL[activeSlot];
      };

      const equip = (item: ClothItem): void => {
        if (!store.data.owned.includes(item.id)) {
          api.toast(`${WARDROBE.unowned} · ${priceOf(item)} ${WARDROBE.price}`);
          audio.error();
          return;
        }
        const conflict = clothConflict(item, {
          level: store.data.level,
          crown: store.data.appearance.crown,
          back: store.data.appearance.back,
        });
        if (conflict) {
          api.toast(conflict);
          audio.error();
          return;
        }
        if (draft[item.slot] === item.id && (item.slot === 'neck' || item.slot === 'hand')) {
          draft = { ...draft, [item.slot]: '' };
        } else {
          draft = { ...draft, [item.slot]: item.id };
        }
        audio.tap();
        renderGrid();
        renderNotes();
      };

      const dye = (item: ClothItem): void => {
        if (!isDyeable(item)) {
          api.toast(TOAST.srDye);
          audio.error();
          return;
        }
        if (store.data.inventory.dye <= 0) {
          api.toast(TOAST.noDye);
          audio.error();
          return;
        }
        if (store.dyeItem(item.id)) {
          audio.tap();
          api.toast(TOAST.dyeDone);
          renderGrid();
        }
      };

      const renderGrid = (): void => {
        grid.replaceChildren();
        const list = itemsBySlot(activeSlot);
        list.forEach((item) => {
          const owned = store.data.owned.includes(item.id);
          const equipped = draft[item.slot] === item.id;
          const conflict = clothConflict(item, {
            level: store.data.level,
            crown: store.data.appearance.crown,
            back: store.data.appearance.back,
          });
          const card = h('div', 'wardrobe-card');
          card.classList.toggle('is-owned', owned);
          card.classList.toggle('is-locked', !owned);
          card.classList.toggle('is-conflict', !!conflict);
          card.classList.toggle('is-equipped', equipped);
          if (conflict) card.title = conflict;
          const cvs = h('canvas', 'wardrobe-icon');
          cvs.width = 132;
          cvs.height = 132;
          card.appendChild(cvs);
          const rarity = h('span', `rarity rarity-${item.rarity}`, RARITY_LABEL[item.rarity]);
          card.appendChild(rarity);
          card.appendChild(h('span', 'wardrobe-card-name', item.name));
          const foot = h('span', 'wardrobe-card-foot');
          if (owned) {
            foot.textContent = equipped ? WARDROBE.tryOn : conflict ? WARDROBE.conflictTag : WARDROBE.owned;
          } else {
            foot.textContent = `${priceOf(item)} ${WARDROBE.price}`;
          }
          card.appendChild(foot);
          if (owned && isDyeable(item)) {
            const dyeBtn = h('button', 'wardrobe-dye', WARDROBE.dye);
            dyeBtn.type = 'button';
            dyeBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              dye(item);
            });
            card.appendChild(dyeBtn);
          } else if (owned) {
            card.appendChild(h('span', 'wardrobe-dye is-off', WARDROBE.srDyeBlocked));
          }
          card.addEventListener('click', () => equip(item));
          grid.appendChild(card);
          requestAnimationFrame(() =>
            drawClothIcon(cvs, item, store.data.dyes[item.id] ?? 0)
          );
        });
      };

      const renderTabs = (): void => {
        tabs.replaceChildren();
        SLOT_ORDER.forEach((slot) => {
          const btn = h('button', 'wardrobe-tab');
          btn.type = 'button';
          btn.classList.toggle('is-active', slot === activeSlot);
          btn.appendChild(h('span', 'wardrobe-tab-label', SLOT_LABEL[slot]));
          const ownedCount = itemsBySlot(slot).filter((item) =>
            store.data.owned.includes(item.id)
          ).length;
          btn.appendChild(
            h('span', 'wardrobe-tab-count', `${ownedCount}/${itemsBySlot(slot).length}`)
          );
          btn.addEventListener('click', () => {
            activeSlot = slot;
            audio.tap();
            renderTabs();
            renderGrid();
            renderNotes();
          });
          tabs.appendChild(btn);
        });
      };

      body.appendChild(tabs);
      body.appendChild(stage);
      body.appendChild(grid);
      panel.appendChild(body);

      // 一键搭配
      const presetRow = h('div', 'wardrobe-presets');
      presetRow.appendChild(h('span', 'wardrobe-preset-label', WARDROBE.presets));
      OUTFIT_PRESETS.forEach((preset) => {
        const btn = h('button', 'wardrobe-preset');
        btn.type = 'button';
        btn.appendChild(h('span', 'preset-name', preset.name));
        btn.appendChild(h('span', 'preset-note', preset.note));
        btn.addEventListener('click', () => {
          const missing = presetMissing(preset, store.data.owned);
          draft = applyPreset(preset, draft, store.data.owned);
          audio.tap();
          renderGrid();
          renderNotes();
          api.toast(missing > 0 ? TOAST.presetMissing : TOAST.presetDone);
        });
        presetRow.appendChild(btn);
      });
      panel.appendChild(presetRow);

      const foot = h('div', 'wardrobe-foot');
      const cancel = h('button', 'btn btn-ghost', WARDROBE.cancel);
      cancel.type = 'button';
      cancel.addEventListener('click', () => {
        draft = { ...current };
        audio.close();
        api.toast(TOAST.outfitCancel);
        close();
      });
      const confirm = h('button', 'btn btn-primary', WARDROBE.confirm);
      confirm.type = 'button';
      confirm.addEventListener('click', () => {
        store.setOutfit(draft);
        audio.tap();
        api.toast(TOAST.outfitSaved);
        close();
      });
      foot.appendChild(cancel);
      foot.appendChild(confirm);
      panel.appendChild(foot);

      renderTabs();
      renderGrid();
      renderNotes();
      requestAnimationFrame(draw);
      return panel;
    },
    {
      className: 'wardrobe-layer',
      onClose: () => {
        removeSway.forEach((fn) => fn());
      },
    }
  );
  void closeModal;
}
