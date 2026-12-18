import { NAV, TOPBAR } from '../core/strings.ts';
import { h } from './dom.ts';
import type { PageView } from './pages/page.ts';
import { PAGE_IDS, type PageId } from './router.ts';

export interface ShellCallbacks {
  onTab(page: PageId): void;
  onSettings(): void;
  onBack(): void;
}

export class Shell {
  readonly el: HTMLDivElement;
  private topDate: HTMLSpanElement;
  private coinValue: HTMLSpanElement;
  private backBtn: HTMLButtonElement;
  private pageHost: HTMLDivElement;
  private dockButtons = new Map<PageId, HTMLButtonElement>();
  private pages = new Map<PageId, PageView>();
  private active: PageId = 'yard';
  private cb: ShellCallbacks;

  constructor(cb: ShellCallbacks) {
    this.cb = cb;
    this.el = h('div', 'app-shell');

    const top = h('header', 'top-bar');
    this.backBtn = h('button', 'top-back', '‹');
    this.backBtn.type = 'button';
    this.backBtn.setAttribute('aria-label', TOPBAR.back);
    this.backBtn.classList.add('is-hidden');
    this.backBtn.addEventListener('click', () => this.cb.onBack());
    top.appendChild(this.backBtn);

    this.topDate = h('span', 'top-date');
    top.appendChild(this.topDate);

    const spacer = h('span', 'top-spacer');
    top.appendChild(spacer);

    const coin = h('div', 'coin-chip');
    coin.setAttribute('aria-label', TOPBAR.coins);
    coin.appendChild(h('span', 'coin-dot'));
    this.coinValue = h('span', 'coin-value', '0');
    coin.appendChild(this.coinValue);
    top.appendChild(coin);

    const settings = h('button', 'top-settings', TOPBAR.settings);
    settings.type = 'button';
    settings.addEventListener('click', () => this.cb.onSettings());
    top.appendChild(settings);
    this.el.appendChild(top);

    this.pageHost = h('div', 'page-host');
    this.el.appendChild(this.pageHost);

    const dock = h('nav', 'dock');
    dock.setAttribute('aria-label', '主导航');
    for (const id of PAGE_IDS) {
      const btn = h('button', `dock-btn dock-${id}`);
      btn.type = 'button';
      btn.setAttribute('aria-label', NAV[id]);
      btn.appendChild(h('span', `dock-icon dock-icon-${id}`));
      btn.appendChild(h('span', 'dock-label', NAV[id]));
      btn.addEventListener('click', () => this.cb.onTab(id));
      dock.appendChild(btn);
      this.dockButtons.set(id, btn);
    }
    this.el.appendChild(dock);
  }

  registerPage(id: PageId, view: PageView): void {
    this.pages.set(id, view);
    view.el.classList.add('page');
    view.el.dataset.page = id;
    this.pageHost.appendChild(view.el);
    this.setActive(this.active);
  }

  setActive(id: PageId): void {
    this.active = id;
    for (const [pageId, view] of this.pages) {
      view.el.classList.toggle('is-active', pageId === id);
    }
    for (const [pageId, button] of this.dockButtons) {
      const current = pageId === id;
      button.classList.toggle('is-current', current);
      if (current) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    this.pages.get(id)?.update();
  }

  updateTop(dateLabel: string, coins: number): void {
    this.topDate.textContent = dateLabel;
    this.coinValue.textContent = String(coins);
  }

  setCanBack(canBack: boolean): void {
    this.backBtn.classList.toggle('is-hidden', !canBack);
  }

  updatePages(): void {
    for (const view of this.pages.values()) view.update();
  }

  setVisible(visible: boolean): void {
    this.el.classList.toggle('is-hidden', !visible);
  }
}
