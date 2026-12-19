import { BRAND_NAME } from '../core/constants.ts';
import { COVER } from '../core/strings.ts';
import { h } from './dom.ts';

export interface EmptyStateOptions {
  title: string;
  hint: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** 统一空态：印章 + 标题（≤8 字）+ 说明（≤18 字）+ 可选主按钮 */
export function emptyState(options: EmptyStateOptions): HTMLDivElement {
  const box = h('div', 'empty-state');
  box.appendChild(h('span', 'empty-seal'));
  box.appendChild(h('div', 'empty-title', options.title));
  box.appendChild(h('p', 'empty-hint', options.hint));
  if (options.actionLabel && options.onAction) {
    const action = h('button', 'btn btn-small btn-primary empty-action', options.actionLabel);
    action.type = 'button';
    action.addEventListener('click', options.onAction);
    box.appendChild(action);
  }
  return box;
}

/**
 * 首帧封面：品牌印章 + 一句“正在把院子铺开”，首帧画完淡出。
 * 最短 350ms、最长 900ms，不转圈；失败场景由错误屏接管。
 */
export function mountCover(root: HTMLElement): { finish: () => void } {
  const cover = h('div', 'start-cover');
  const card = h('div', 'cover-card');
  card.appendChild(h('div', 'cover-seal', BRAND_NAME));
  card.appendChild(h('p', 'cover-text', COVER.text));
  cover.appendChild(card);
  root.appendChild(cover);

  const startedAt = performance.now();
  let finished = false;
  let timer = 0;
  const minMs = 350;
  const maxMs = 900;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    const wait = Math.max(0, minMs - (performance.now() - startedAt));
    window.setTimeout(() => {
      cover.classList.add('is-out');
      window.setTimeout(() => cover.remove(), 320);
    }, wait);
  };

  timer = window.setTimeout(finish, maxMs);
  return { finish };
}
