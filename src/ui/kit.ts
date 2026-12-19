import { h } from './dom.ts';

/**
 * V3.1 S1b · UI 原语工厂（5 构造：button / panel / chip / modal / meter）
 *
 * 语法（R4 §4.1、美术 §5.3）：
 * - 可点元素：2px 墨线 + `0 2px 0` 硬影，按下下沉 2px；
 * - 容器：1.5px 墨线 + 软影 + 1px 内高光；
 * - 数据元素：1px 线，无影。
 *
 * 全部样式走 `kit-` 前缀与 13 令牌，不写色值；页面接管在 S1c。
 */

export type KitTone = 'neutral' | 'positive' | 'warn' | 'reward';
export type KitSize = 'sm' | 'md' | 'lg';
export type KitVariant = 'primary' | 'ghost' | 'danger';

export interface KitState {
  /** 静态按下态（截图/测试用；真机走 :active） */
  pressed?: boolean;
  disabled?: boolean;
  selected?: boolean;
  error?: boolean;
}

export interface ButtonOptions extends KitState {
  label: string;
  variant?: KitVariant;
  size?: KitSize;
  tone?: KitTone;
  /** 图标位：S1c 接 6 枚 inline SVG；此处只留槽 */
  icon?: string;
  ariaLabel?: string;
  onClick?: () => void;
}

export interface PanelOptions extends KitState {
  title?: string;
  /** 角标位（Card 独有） */
  tag?: string;
  tone?: KitTone;
  variant?: 'flat' | 'list' | 'hero';
  /** 可点卡片：唯一允许硬影的容器形态 */
  tappable?: boolean;
  children?: Array<Node | string>;
  onClick?: () => void;
}

export interface ChipOptions extends KitState {
  label: string;
  count?: number;
  tone?: KitTone;
  onClick?: () => void;
}

export interface ModalOptions extends KitState {
  message: string;
  title?: string;
  kind?: 'toast' | 'sheet' | 'card';
  tone?: KitTone;
  actionLabel?: string;
  onAction?: () => void;
  onClose?: () => void;
}

export interface MeterOptions extends KitState {
  value: number;
  max?: number;
  label?: string;
  /** 章（与条分离） */
  stamp?: string;
  tone?: KitTone;
}

/** 状态修饰类：可用 / 按下 / 禁用 / 选中 / 错误，共 5 个，CSS 逐一落规则 */
function applyState(el: HTMLElement, state: KitState): void {
  if (state.pressed) el.classList.add('is-pressed');
  if (state.disabled) el.classList.add('is-disabled');
  if (state.selected) el.classList.add('is-selected');
  if (state.error) el.classList.add('is-error');
}

function applyTone(el: HTMLElement, tone?: KitTone): void {
  if (tone && tone !== 'neutral') el.classList.add(`is-${tone}`);
}

function press(el: HTMLElement, disabled: boolean | undefined, onClick?: () => void): void {
  if (!onClick || disabled) return;
  el.addEventListener('click', onClick);
}

/** ② PrimaryButton：可点元素，四态 + 错误态 */
export function button(options: ButtonOptions): HTMLButtonElement {
  const el = h('button', 'kit-btn');
  el.type = 'button';
  el.classList.add(`kit-btn--${options.variant ?? 'primary'}`);
  if (options.size && options.size !== 'md') el.classList.add(`kit-btn--${options.size}`);
  applyTone(el, options.tone);
  applyState(el, options);
  if (options.icon) {
    const icon = h('span', 'kit-btn__icon', options.icon);
    icon.setAttribute('aria-hidden', 'true');
    el.appendChild(icon);
  }
  el.appendChild(h('span', 'kit-btn__label', options.label));
  if (options.ariaLabel) el.setAttribute('aria-label', options.ariaLabel);
  if (options.selected !== undefined) el.setAttribute('aria-pressed', String(Boolean(options.selected)));
  el.disabled = Boolean(options.disabled);
  press(el, options.disabled, options.onClick);
  return el;
}

/** ① Card：容器，双层卡 + 角标位；`tappable` 时可点并转硬影 */
export function panel(options: PanelOptions = {}): HTMLDivElement {
  const el = h('div', 'kit-card');
  if (options.variant) el.classList.add(`kit-card--${options.variant}`);
  if (options.tappable) {
    el.classList.add('is-tappable');
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    if (options.onClick && !options.disabled) {
      el.addEventListener('click', options.onClick);
      el.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          options.onClick?.();
        }
      });
    }
  }
  applyTone(el, options.tone);
  applyState(el, options);
  if (options.tag) el.appendChild(h('span', 'kit-card__tag', options.tag));
  if (options.title) {
    const head = h('div', 'kit-card__head');
    head.appendChild(h('h3', 'kit-card__title', options.title));
    el.appendChild(head);
  }
  const body = h('div', 'kit-card__body');
  for (const child of options.children ?? []) {
    body.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  el.appendChild(body);
  return el;
}

/** ③ Chip/Tag：可点元素，贴纸角；`count` 走缩略角标 */
export function chip(options: ChipOptions): HTMLButtonElement {
  const el = h('button', 'kit-chip');
  el.type = 'button';
  applyTone(el, options.tone);
  applyState(el, options);
  el.appendChild(h('span', 'kit-chip__label', options.label));
  if (options.count !== undefined) el.appendChild(h('span', 'kit-chip__count', String(options.count)));
  el.setAttribute('aria-pressed', String(Boolean(options.selected)));
  el.disabled = Boolean(options.disabled);
  press(el, options.disabled, options.onClick);
  return el;
}

/** ④ Progress/Meter：数据元素，条 + 章分离，无影 */
export function meter(options: MeterOptions): HTMLDivElement {
  const max = options.max && options.max > 0 ? options.max : 100;
  const value = Math.max(0, Math.min(options.value, max));
  const el = h('div', 'kit-meter');
  applyTone(el, options.tone);
  applyState(el, options);
  el.setAttribute('role', 'progressbar');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', String(max));
  el.setAttribute('aria-valuenow', String(value));

  const head = h('div', 'kit-meter__head');
  head.appendChild(h('span', 'kit-meter__label', options.label ?? '进度'));
  head.appendChild(h('span', 'kit-meter__value', `${value}/${max}`));
  el.appendChild(head);

  const row = h('div', 'kit-meter__row');
  const track = h('div', 'kit-meter__track');
  const fill = h('div', 'kit-meter__fill');
  fill.style.width = `${(value / max) * 100}%`;
  track.appendChild(fill);
  row.appendChild(track);
  if (options.stamp) row.appendChild(h('span', 'kit-meter__stamp', options.stamp));
  el.appendChild(row);
  return el;
}

/** ⑦ Toast / Sheet / Modal：浮层最上层，容器语法，与纸底反差最大 */
export function modal(options: ModalOptions): HTMLDivElement {
  const kind = options.kind ?? 'toast';
  const layer = h('div', 'kit-layer');
  const el = kind === 'toast' ? h('div', 'kit-toast') : h('div', 'kit-sheet');
  applyTone(el, options.tone);
  applyState(el, options);
  if (options.title) el.appendChild(h('div', 'kit-sheet__title', options.title));
  el.appendChild(h('div', kind === 'toast' ? 'kit-toast__message' : 'kit-sheet__message', options.message));
  if (options.actionLabel) {
    const action = button({ label: options.actionLabel, size: 'sm', onClick: options.onAction });
    action.classList.add('kit-sheet__action');
    el.appendChild(action);
  }
  if (options.onClose) {
    const close = button({ label: '×', variant: 'ghost', size: 'sm', ariaLabel: '关闭' });
    close.classList.add('kit-sheet__close');
    close.addEventListener('click', options.onClose);
    el.appendChild(close);
  }
  layer.appendChild(el);
  return layer;
}
