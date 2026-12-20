import {
  COLORS,
  SECONDARY_COLORS,
  SLOT_IDS,
  type SlotId,
} from '../../core/constants.ts';
import type { Store } from '../../core/store.ts';
import { COLOR_NAMES, DRESS, EMPTY, SLOT_TEXT } from '../../core/strings.ts';
import { findPart, findPattern, type GameData } from '../../data/index.ts';
import { stageForLevel, type BodyGroup } from '../../data/outfits.ts';
import { DYE_NAMES, PATTERN_CATALOG } from '../../data/wardrobe.ts';
import { drawPuppetPreview, puppetSlots, type PuppetState } from '../../render/sprite.ts';
import { emptyState } from '../components.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

interface SlotRef {
  value: HTMLElement;
  card: HTMLDivElement;
}

const STAGE_TABS: Array<{ key: BodyGroup | null; label: string }> = [
  { key: null, label: DRESS.stageAuto },
  { key: 's1', label: DRESS.stages[0] },
  { key: 's2', label: DRESS.stages[1] },
  { key: 's3', label: DRESS.stages[2] },
];

function isWearSlot(slot: SlotId): slot is 'head' | 'body' | 'hand' | 'foot' | 'back' | 'accessory' {
  return slot !== 'pattern' && slot !== 'palette';
}

export class DressPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private data: GameData;
  private slots = new Map<SlotId, SlotRef>();
  private primaryDot: HTMLSpanElement;
  private secondaryDot: HTMLSpanElement;
  private primaryText: HTMLSpanElement;
  private secondaryText: HTMLSpanElement;
  private previewCanvas: HTMLCanvasElement;
  private previewLabel: HTMLSpanElement;
  private stageButtons = new Map<BodyGroup | null, HTMLButtonElement>();
  private picker: HTMLDivElement;
  private pickerSlot: SlotId | null = null;
  private pickerKey = '';
  /** 打开选择器前的滚动位与槽位，关闭时还原 */
  private savedScroll = 0;
  private savedSlot: SlotId | null = null;
  private stageOverride: BodyGroup | null = null;
  private presetsBox: HTMLDivElement;

  constructor(
    store: Store,
    data: GameData,
    private readonly onShop: () => void,
    private readonly onToast: (text: string) => void
  ) {
    this.store = store;
    this.data = data;
    this.el = h('div', 'page-dress');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', DRESS.title));
    head.appendChild(h('p', 'page-sub', DRESS.wearHint));
    this.el.appendChild(head);

    const preview = h('div', 'preview-card');
    const previewTop = h('div', 'preview-top');
    previewTop.appendChild(h('span', 'section-title', DRESS.preview));
    this.previewLabel = h('span', 'preview-stage', '');
    previewTop.appendChild(this.previewLabel);
    preview.appendChild(previewTop);
    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.className = 'puppet-preview';
    preview.appendChild(this.previewCanvas);
    const tabs = h('div', 'stage-tabs');
    for (const tab of STAGE_TABS) {
      const button = h('button', 'stage-tab', tab.label);
      button.type = 'button';
      button.addEventListener('click', () => {
        this.stageOverride = tab.key;
        this.update();
      });
      tabs.appendChild(button);
      this.stageButtons.set(tab.key, button);
    }
    preview.appendChild(tabs);
    preview.appendChild(h('p', 'stage-hint', DRESS.stageHint));
    this.el.appendChild(preview);

    const panel = h('div', 'dress-panel');
    panel.appendChild(h('div', 'section-title', DRESS.slotsTitle));
    const grid = h('div', 'slot-grid');
    for (const slot of data.slots) {
      const card = h('div', `slot-card slot-${slot.id}`);
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.appendChild(h('span', 'slot-name', slot.name));
      const value = h('span', 'slot-value', DRESS.emptySlot);
      card.appendChild(value);
      const hint = h('span', 'slot-hint', '去挑一件');
      card.appendChild(hint);
      if (isWearSlot(slot.id) || slot.id === 'pattern' || slot.id === 'palette') {
        card.classList.add('is-pickable');
        const pick = (): void => {
          if (this.pickerSlot === slot.id) {
            this.closePicker();
            return;
          }
          if (this.pickerSlot === null) this.savedScroll = this.el.scrollTop;
          this.savedSlot = slot.id;
          this.pickerSlot = slot.id;
          this.renderPicker(true);
        };
        card.addEventListener('click', pick);
        card.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            pick();
          }
        });
      }
      grid.appendChild(card);
      this.slots.set(slot.id, { value, card });
    }
    panel.appendChild(grid);
    this.el.appendChild(panel);

    this.picker = h('div', 'picker');
    this.el.appendChild(this.picker);

    const palette = h('div', 'palette-card');
    palette.appendChild(h('div', 'section-title', DRESS.palette));
    const primaryRow = h('div', 'palette-row');
    primaryRow.appendChild(h('span', 'palette-label', DRESS.primary));
    this.primaryDot = h('span', 'palette-dot');
    primaryRow.appendChild(this.primaryDot);
    this.primaryText = h('span', 'palette-text', '');
    primaryRow.appendChild(this.primaryText);
    palette.appendChild(primaryRow);

    const secondaryRow = h('div', 'palette-row');
    secondaryRow.appendChild(h('span', 'palette-label', DRESS.secondary));
    this.secondaryDot = h('span', 'palette-dot is-empty');
    secondaryRow.appendChild(this.secondaryDot);
    this.secondaryText = h('span', 'palette-text', DRESS.emptySlot);
    secondaryRow.appendChild(this.secondaryText);
    palette.appendChild(secondaryRow);
    this.el.insertBefore(palette, panel);

    // 搭配预设：2 位，保存/穿上/覆盖/清空，不改存档 key
    this.presetsBox = h('div', 'preset-card');
    this.presetsBox.appendChild(h('div', 'section-title', DRESS.presets));
    this.el.appendChild(this.presetsBox);
    this.el.appendChild(h('p', 'dress-note', DRESS.presetHint));

    const actions = h('div', 'dress-actions');
    const shopButton = h('button', 'btn btn-small btn-primary', DRESS.toShop);
    shopButton.type = 'button';
    shopButton.addEventListener('click', () => this.onShop());
    actions.appendChild(shopButton);
    this.el.appendChild(actions);

    this.el.appendChild(h('p', 'dress-note', DRESS.mallHint));
    this.update();
  }

  private currentStage(): BodyGroup {
    return this.stageOverride ?? stageForLevel(this.store.data.level);
  }

  private buildState(): PuppetState {
    const save = this.store.data;
    return {
      family: save.species,
      stage: this.currentStage(),
      slots: puppetSlots(save.wardrobe),
      palettePrimary: save.wardrobe.palette.primary,
      pattern: save.appearance.pattern,
      patternId: save.wardrobe.slots.pattern,
      back: save.appearance.back,
      eyes: save.appearance.eyes,
      mood: save.creature.needs.mood,
    };
  }

  update(): void {
    const wardrobe = this.store.data.wardrobe;
    for (const slot of this.data.slots) {
      const ref = this.slots.get(slot.id);
      if (!ref) continue;
      const id = wardrobe.slots[slot.id];
      let text = DRESS.emptySlot;
      if (slot.kind === 'part') {
        text = findPart(this.data, id)?.name ?? DRESS.emptySlot;
      } else if (slot.kind === 'pattern') {
        text = findPattern(this.data, id)?.name ?? DRESS.emptySlot;
      }
      ref.value.textContent = text;
      ref.card.classList.toggle('is-filled', text !== DRESS.emptySlot);
      ref.card.classList.toggle('is-open', this.pickerSlot === slot.id);
    }

    const primary = wardrobe.palette.primary;
    this.primaryDot.style.background = COLORS[primary] ?? COLORS[0];
    this.primaryDot.classList.remove('is-empty');
    this.primaryText.textContent = COLOR_NAMES[primary] ?? `${primary + 1} 号主色`;
    const paletteRef = this.slots.get('palette');
    if (paletteRef) {
      paletteRef.value.textContent = COLOR_NAMES[primary] ?? `${primary + 1} 号主色`;
      paletteRef.card.classList.add('is-filled');
    }

    const secondary = wardrobe.palette.secondary;
    if (secondary === null) {
      this.secondaryDot.style.background = 'transparent';
      this.secondaryDot.classList.add('is-empty');
      this.secondaryText.textContent = DRESS.emptySlot;
    } else {
      this.secondaryDot.style.background = SECONDARY_COLORS[secondary] ?? SECONDARY_COLORS[0];
      this.secondaryDot.classList.remove('is-empty');
      this.secondaryText.textContent = `辅色 ${secondary + 1}`;
    }

    const stage = this.currentStage();
    const stageIndex = stage === 's1' ? 0 : stage === 's2' ? 1 : 2;
    this.previewLabel.textContent = `${DRESS.stages[stageIndex]} · ${stage}`;
    for (const [key, button] of this.stageButtons) {
      button.classList.toggle('is-current', key === this.stageOverride);
    }

    const state = this.buildState();
    drawPuppetPreview(
      this.previewCanvas,
      state,
      { t: performance.now(), happy: 0, entrance: 1, mood: state.mood },
      180
    );
    this.renderPresets();
    this.renderPicker(false);
  }

  private renderPresets(): void {
    const presets = this.store.data.wardrobe.outfitPresets;
    const current = this.store.data.wardrobe;
    this.presetsBox.replaceChildren(h('div', 'section-title', DRESS.presets));
    for (let index = 0; index < 2; index += 1) {
      const preset = presets[index];
      const row = h('div', 'preset-row');
      row.appendChild(
        h('span', 'preset-name', DRESS.presetNames[index] ?? `搭配${index + 1}`)
      );
      const same =
        !!preset &&
        SLOT_IDS.every((slot) => preset.slots[slot] === current.slots[slot]) &&
        preset.primary === current.palette.primary &&
        preset.secondary === current.palette.secondary;
      row.appendChild(
        h('span', `preset-state${same ? ' is-current' : ''}`, preset ? (same ? DRESS.presetInUse : '') : DRESS.presetEmpty)
      );

      const save = h('button', 'btn btn-small btn-ghost', preset ? '覆盖' : DRESS.presetSave);
      save.type = 'button';
      save.addEventListener('click', () => {
        this.store.saveOutfitPreset(index);
        this.update();
      });
      row.appendChild(save);

      const apply = h('button', 'btn btn-small btn-primary', DRESS.presetApply);
      apply.type = 'button';
      const applyOff = !preset || same;
      apply.classList.add('is-rejectable');
      apply.classList.toggle('is-disabled', applyOff);
      apply.setAttribute('aria-disabled', String(applyOff));
      apply.addEventListener('click', () => {
        if (!preset) {
          this.onToast(DRESS.presetNeedSave);
          return;
        }
        if (same) {
          this.onToast(DRESS.presetSame);
          return;
        }
        this.store.applyOutfitPreset(index);
        this.update();
      });
      row.appendChild(apply);

      const clear = h('button', 'btn btn-small btn-ghost', DRESS.presetClear);
      clear.type = 'button';
      const clearOff = !preset;
      clear.classList.add('is-rejectable');
      clear.classList.toggle('is-disabled', clearOff);
      clear.setAttribute('aria-disabled', String(clearOff));
      clear.addEventListener('click', () => {
        if (!preset) {
          this.onToast(DRESS.presetNoClear);
          return;
        }
        this.store.clearOutfitPreset(index);
        this.update();
      });
      row.appendChild(clear);
      this.presetsBox.appendChild(row);
    }
  }

  private revealPicker(): void {
    requestAnimationFrame(() => {
      this.picker.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  private closePicker(): void {
    const slot = this.savedSlot;
    const top = this.savedScroll;
    this.pickerSlot = null;
    this.update();
    // 选完收起：先回到打开前的滚动位；若吸附的预览卡仍压住槽位，再上移让开
    requestAnimationFrame(() => {
      this.el.scrollTop = top;
      const card = slot ? this.slots.get(slot)?.card : null;
      if (!card) return;
      const cover = this.el.querySelector('.preview-card');
      const coverBottom = cover
        ? cover.getBoundingClientRect().bottom
        : this.el.getBoundingClientRect().top;
      const gap = card.getBoundingClientRect().top - coverBottom;
      if (gap < 0) this.el.scrollTop += gap - 8;
    });
  }

  private renderPicker(force: boolean): void {
    const slot = this.pickerSlot;
    if (slot === null) {
      this.picker.replaceChildren();
      this.picker.classList.remove('is-open');
      this.pickerKey = '';
      return;
    }
    const wardrobe = this.store.data.wardrobe;
    if (slot === 'palette') {
      this.renderPalettePicker(force);
      return;
    }
    if (slot === 'pattern') {
      this.renderPatternPicker(force);
      return;
    }
    const equipped = wardrobe.slots[slot] ?? '';
    const owned = this.data.parts.filter((part) => part.slot === slot && wardrobe.owned.includes(part.id));
    const key = `${slot}|${equipped}|${owned.map((part) => part.id).join(',')}`;
    if (!force && key === this.pickerKey) return;
    this.pickerKey = key;

    const list = h('div', 'picker-list');
    const head = h('div', 'picker-head');
    head.appendChild(h('span', 'section-title', `${SLOT_TEXT[slot]} · ${DRESS.pickerTitle}`));
    const off = h('button', 'btn btn-small btn-ghost picker-off', DRESS.takeOff);
    off.type = 'button';
    off.disabled = !equipped;
    off.addEventListener('click', () => {
      this.store.equipPart(slot, null);
      this.update();
    });
    head.appendChild(off);
    const close = h('button', 'btn btn-small btn-ghost', DRESS.close);
    close.type = 'button';
    close.addEventListener('click', () => this.closePicker());
    head.appendChild(close);
    list.appendChild(head);

    const grid = h('div', 'picker-grid');
    if (owned.length === 0) {
      grid.appendChild(
        emptyState({
          title: EMPTY.dressTitle,
          hint: EMPTY.dressHint,
          actionLabel: DRESS.toShop,
          onAction: () => this.onShop(),
        })
      );
    } else {
      for (const part of owned) {
        const item = h(
          'button',
          `picker-item${part.id === equipped ? ' is-equipped' : ''}`,
          part.name
        );
        item.type = 'button';
        item.addEventListener('click', () => {
          this.store.equipPart(slot, part.id);
          this.update();
        });
        grid.appendChild(item);
      }
    }
    list.appendChild(grid);
    this.picker.replaceChildren(list);
    this.picker.classList.add('is-open');
    if (force) this.revealPicker();
  }

  private renderPalettePicker(force: boolean): void {
    const palette = this.store.data.wardrobe.palette;
    const key = `palette|${palette.primary}|${palette.secondary}|${this.store.data.level}|${this.store.data.codex.furniture.length}|${this.store.data.codex.mementos.length}`;
    if (!force && key === this.pickerKey) return;
    this.pickerKey = key;

    const list = h('div', 'picker-list');
    const head = h('div', 'picker-head');
    head.appendChild(h('span', 'section-title', `${DRESS.palette} · ${DRESS.pickerTitle}`));
    const close = h('button', 'btn btn-small btn-ghost', DRESS.close);
    close.type = 'button';
    close.addEventListener('click', () => this.closePicker());
    head.appendChild(close);
    list.appendChild(head);

    list.appendChild(h('div', 'picker-sub', DRESS.primary));
    const primaryGrid = h('div', 'color-grid');
    COLORS.forEach((hex, index) => {
      const button = h('button', `color-dot${index === palette.primary ? ' is-current' : ''}`);
      button.type = 'button';
      button.style.background = hex;
      button.setAttribute('aria-label', COLOR_NAMES[index]);
      button.addEventListener('click', () => {
        this.store.setPalette(index, palette.secondary);
        this.update();
      });
      primaryGrid.appendChild(button);
    });
    list.appendChild(primaryGrid);

    list.appendChild(h('div', 'picker-sub', DRESS.secondary));
    const secondaryGrid = h('div', 'color-grid');
    const none = h('button', `color-none${palette.secondary === null ? ' is-current' : ''}`, DRESS.emptySlot);
    none.type = 'button';
    none.addEventListener('click', () => {
      this.store.setPalette(palette.primary, null);
      this.update();
    });
    secondaryGrid.appendChild(none);
    SECONDARY_COLORS.forEach((hex, index) => {
      const allowed = this.store.hasDye(index);
      const button = h(
        'button',
        `color-dot${index === palette.secondary ? ' is-current' : ''}${allowed ? '' : ' is-locked'}`
      );
      button.type = 'button';
      button.style.background = hex;
      button.setAttribute('aria-label', DYE_NAMES[index] ?? `辅色 ${index + 1}`);
      if (!allowed) {
        button.disabled = true;
        button.appendChild(h('span', 'color-lock', 'Lv3'));
      }
      button.addEventListener('click', () => {
        if (!allowed) return;
        this.store.setPalette(palette.primary, index);
        this.update();
      });
      secondaryGrid.appendChild(button);
    });
    list.appendChild(secondaryGrid);
    list.appendChild(
      h('p', 'picker-note', '辅色在等级 3 解锁前 3 个，其余按图鉴条件解锁；商城也可直接购买染色。')
    );

    this.picker.replaceChildren(list);
    this.picker.classList.add('is-open');
    if (force) this.revealPicker();
  }

  private renderPatternPicker(force: boolean): void {
    const equipped = this.store.data.wardrobe.slots.pattern ?? '';
    const signature = PATTERN_CATALOG.map(
      (pattern) => `${pattern.id}:${this.store.hasPattern(pattern.id) ? 1 : 0}`
    ).join(',');
    const key = `pattern|${equipped}|${signature}`;
    if (!force && key === this.pickerKey) return;
    this.pickerKey = key;

    const list = h('div', 'picker-list');
    const head = h('div', 'picker-head');
    head.appendChild(h('span', 'section-title', `${DRESS.patternTitle} · ${DRESS.pickerTitle}`));
    const off = h('button', 'btn btn-small btn-ghost', DRESS.takeOff);
    off.type = 'button';
    off.disabled = !equipped;
    off.addEventListener('click', () => {
      this.store.equipPattern(null);
      this.update();
    });
    head.appendChild(off);
    const close = h('button', 'btn btn-small btn-ghost', DRESS.close);
    close.type = 'button';
    close.addEventListener('click', () => this.closePicker());
    head.appendChild(close);
    list.appendChild(head);

    const grid = h('div', 'picker-grid');
    for (const pattern of PATTERN_CATALOG) {
      const available = this.store.hasPattern(pattern.id);
      const button = h(
        'button',
        `picker-item${pattern.id === equipped ? ' is-equipped' : ''}${available ? '' : ' is-locked'}`,
        `${pattern.name}${available ? '' : ' · 未解锁'}`
      );
      button.type = 'button';
      button.disabled = !available;
      button.addEventListener('click', () => {
        if (!available) return;
        this.store.equipPattern(pattern.id);
        this.update();
      });
      grid.appendChild(button);
    }
    list.appendChild(grid);
    if (equipped) {
      const pattern = PATTERN_CATALOG.find((item) => item.id === equipped);
      if (pattern) list.appendChild(h('p', 'picker-note', pattern.description));
    }
    this.picker.replaceChildren(list);
    this.picker.classList.add('is-open');
    if (force) this.revealPicker();
  }
}

// 供测试与静态检查：8 槽位常量保持顺序
export const DRESS_SLOT_IDS = [...SLOT_IDS];
