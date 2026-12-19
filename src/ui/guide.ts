/** 首次引导条：贴底栏上方的常驻提示，含一个主按钮与跳过 */
import { GUIDE } from '../core/strings.ts';
import { h } from './dom.ts';

export interface GuideCallbacks {
  onAction(): void;
  onSkip(): void;
}

export class GuideBar {
  readonly el: HTMLDivElement;
  private title: HTMLElement;
  private hint: HTMLElement;
  private action: HTMLButtonElement;
  private signature = '';

  constructor(cb: GuideCallbacks) {
    this.el = h('div', 'guide-bar');
    this.el.classList.add('is-hidden');
    this.el.setAttribute('role', 'status');

    const body = h('div', 'guide-body');
    this.title = h('div', 'guide-title', '');
    this.hint = h('div', 'guide-hint', '');
    body.appendChild(this.title);
    body.appendChild(this.hint);
    this.el.appendChild(body);

    const row = h('div', 'guide-actions');
    this.action = h('button', 'btn btn-small btn-primary', '');
    this.action.type = 'button';
    this.action.addEventListener('click', () => cb.onAction());
    const skip = h('button', 'btn btn-small btn-ghost', GUIDE.skip);
    skip.type = 'button';
    skip.addEventListener('click', () => cb.onSkip());
    row.appendChild(this.action);
    row.appendChild(skip);
    this.el.appendChild(row);
  }

  get visible(): boolean {
    return !this.el.classList.contains('is-hidden');
  }

  /** 同一签名不重复写 DOM，避免每 200ms 刷新时闪动 */
  show(title: string, hint: string, actionLabel: string, signature: string): void {
    if (signature !== this.signature) {
      this.signature = signature;
      this.title.textContent = title;
      this.hint.textContent = hint;
      this.action.textContent = actionLabel;
    }
    this.el.classList.remove('is-hidden');
  }

  hide(): void {
    this.el.classList.add('is-hidden');
    this.signature = '';
  }
}
