import { NAV, TOPBAR } from '../core/strings.ts';
import { h } from './dom.ts';
import { icon, type IconName } from './kit.ts';
import type { PageView } from './pages/page.ts';
import { PAGE_IDS, type PageId } from './router.ts';

export interface ShellCallbacks {
  onTab(page: PageId): void;
  onSettings(): void;
  onBack(): void;
  onCoins(): void;
}

export interface TopInfo {
  day: number;
  date: string;
  weekday: string;
}

/** 红点优先级：同时最多 3 个 */
const DOT_ORDER: PageId[] = ['yard', 'daily', 'dress', 'codex', 'journal'];

/** 底栏图标：U2 6 枚中的 4 枚；手帐沿用旧几何形，留到 U3 统一 */
const DOCK_ICONS: Partial<Record<PageId, IconName>> = {
  yard: 'yard',
  daily: 'daily',
  codex: 'codex',
  dress: 'dress',
};

export class Shell {
  readonly el: HTMLDivElement;
  private topDate: HTMLSpanElement;
  private coinValue: HTMLSpanElement;
  private backBtn: HTMLButtonElement;
  private pageHost: HTMLDivElement;
  private dockButtons = new Map<PageId, HTMLButtonElement>();
  private dotNodes = new Map<PageId, HTMLSpanElement>();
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

    const coin = h('button', 'coin-chip');
    coin.type = 'button';
    coin.setAttribute('aria-label', TOPBAR.coins);
    coin.appendChild(h('span', 'coin-dot'));
    coin.appendChild(h('span', 'coin-label', TOPBAR.coins));
    this.coinValue = h('span', 'coin-value', '0');
    coin.appendChild(this.coinValue);
    coin.addEventListener('click', () => this.cb.onCoins());
    top.appendChild(coin);

    const settings = h('button', 'top-settings');
    settings.type = 'button';
    settings.setAttribute('aria-label', TOPBAR.settings);
    settings.appendChild(icon('gem', 20));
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
      btn.appendChild(h('span', 'dock-mark'));
      const glyph = DOCK_ICONS[id];
      if (glyph) {
        const slot = h('span', 'dock-glyph');
        slot.appendChild(icon(glyph, 24));
        btn.appendChild(slot);
      } else {
        btn.appendChild(h('span', `dock-icon dock-icon-${id}`));
      }
      btn.appendChild(h('span', 'dock-label', NAV[id]));
      const dot = h('span', 'dock-dot');
      dot.classList.add('is-hidden');
      btn.appendChild(dot);
      btn.addEventListener('click', () => this.cb.onTab(id));
      dock.appendChild(btn);
      this.dockButtons.set(id, btn);
      this.dotNodes.set(id, dot);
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
      const current = pageId === id;
      view.el.classList.toggle('is-active', current);
      if (current) {
        view.el.classList.remove('is-enter');
        // 强制重排以重播 140ms 淡入，不影响点击
        void view.el.offsetWidth;
        view.el.classList.add('is-enter');
      }
    }
    for (const [pageId, button] of this.dockButtons) {
      // 子页不占底栏：商城高亮装扮、布置高亮小院、相册高亮手帐
      const current =
        pageId ===
        (id === 'shop' ? 'dress' : id === 'decor' ? 'yard' : id === 'album' ? 'journal' : id);
      button.classList.toggle('is-current', current);
      if (current) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    this.pages.get(id)?.update();
  }

  updateTop(info: TopInfo, coins: number): void {
    const day = `${TOPBAR.dayPrefix}${info.day}${TOPBAR.dayUnit}`;
    const tail = info.weekday ? `${info.date} ${info.weekday}` : info.date;
    this.topDate.textContent = `${day}${TOPBAR.separator}${tail}`;
    this.coinValue.textContent = String(coins);
  }

  /** 红点：最多 3 个，按小院/日常/装扮/图鉴/手帐优先级截断 */
  setDots(dots: Partial<Record<PageId, boolean>>): void {
    const active = DOT_ORDER.filter((id) => dots[id]).slice(0, 3);
    for (const [id, node] of this.dotNodes) {
      node.classList.toggle('is-hidden', !active.includes(id));
    }
  }

  setCanBack(canBack: boolean): void {
    this.backBtn.classList.toggle('is-hidden', !canBack);
  }

  /** 引导条挂在顶栏下方：页面区从顶部缩短，动作格与底栏位置不变 */
  attachBelowTopbar(node: HTMLElement): void {
    const top = this.el.firstElementChild;
    if (top) top.insertAdjacentElement('afterend', node);
    else this.el.prepend(node);
  }

  updatePages(): void {
    for (const view of this.pages.values()) view.update();
  }

  setVisible(visible: boolean): void {
    this.el.classList.toggle('is-hidden', !visible);
  }
}
