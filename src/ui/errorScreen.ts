import { BRAND_NAME } from '../core/constants.ts';
import { ERROR } from '../core/strings.ts';
import { h } from './dom.ts';

export interface ErrorAction {
  label: string;
  onClick: () => void;
  kind?: 'primary' | 'danger' | 'ghost';
}

export interface ErrorScreenOptions {
  title?: string;
  message: string;
  detail?: string;
  actions: ErrorAction[];
}

export function mountErrorScreen(root: HTMLElement, options: ErrorScreenOptions): HTMLElement {
  const existing = root.querySelector('.error-screen');
  if (existing) existing.remove();

  const screen = h('div', 'error-screen');
  screen.setAttribute('role', 'alertdialog');
  screen.setAttribute('aria-modal', 'true');

  const card = h('div', 'error-card');
  card.appendChild(h('div', 'error-brand', BRAND_NAME));
  card.appendChild(h('h1', 'error-title', options.title ?? ERROR.title));
  card.appendChild(h('p', 'error-message', options.message));

  if (options.detail) {
    const details = h('details', 'error-details');
    details.appendChild(h('summary', 'error-summary', ERROR.detail));
    details.appendChild(h('pre', 'error-detail', options.detail));
    card.appendChild(details);
  }

  const actions = h('div', 'error-actions');
  options.actions.forEach((action, index) => {
    const btn = h('button', `btn ${action.kind === 'danger' ? 'btn-danger' : action.kind === 'ghost' ? 'btn-ghost' : 'btn-primary'}`, action.label);
    btn.type = 'button';
    btn.addEventListener('click', action.onClick);
    actions.appendChild(btn);
    if (index === 0) {
      window.setTimeout(() => btn.focus({ preventScroll: true }), 30);
    }
  });
  card.appendChild(actions);
  screen.appendChild(card);
  root.appendChild(screen);
  return screen;
}
