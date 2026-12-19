/**
 * 5 页签 + 商城子页 + 最多 1 层详情的返回栈；页面实例常驻，切页不丢状态。
 * 商城不占底栏，从装扮页进入，返回时回到装扮页。
 */

export type TabPageId = 'yard' | 'daily' | 'codex' | 'dress' | 'journal';
export type PageId = TabPageId | 'shop' | 'decor' | 'album';

/** 底栏只放 5 个页签 */
export const PAGE_IDS: TabPageId[] = ['yard', 'daily', 'codex', 'dress', 'journal'];

/** 常驻注册页面（含不占底栏的商城、布置与相册） */
export const ALL_PAGE_IDS: PageId[] = [...PAGE_IDS, 'shop', 'decor', 'album'];

export interface RouteState {
  page: PageId;
  detail: string | null;
}

export class Router {
  private page: PageId = 'yard';
  private detail: string | null = null;
  private parent: PageId | null = null;
  private listeners = new Set<(state: RouteState) => void>();

  get state(): RouteState {
    return { page: this.page, detail: this.detail };
  }

  get currentPage(): PageId {
    return this.page;
  }

  get currentDetail(): string | null {
    return this.detail;
  }

  get canBack(): boolean {
    return this.detail !== null || this.page !== 'yard';
  }

  subscribe(fn: (state: RouteState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  select(page: PageId): boolean {
    if (this.page === page && this.detail === null) return false;
    this.page = page;
    this.detail = null;
    this.parent = null;
    this.emit();
    return true;
  }

  /** 打开不占底栏的子页（商城），返回时回到来源页 */
  openSub(page: PageId): boolean {
    if (this.page === page && this.detail === null) return false;
    this.parent = this.page === page ? this.parent : this.page;
    this.page = page;
    this.detail = null;
    this.emit();
    return true;
  }

  openDetail(id: string): boolean {
    if (!id || this.detail !== null) return false;
    this.detail = id;
    this.emit();
    return true;
  }

  back(): boolean {
    if (this.detail !== null) {
      this.detail = null;
      this.emit();
      return true;
    }
    if (this.parent !== null) {
      this.page = this.parent;
      this.parent = null;
      this.emit();
      return true;
    }
    if (this.page !== 'yard') {
      this.page = 'yard';
      this.emit();
      return true;
    }
    return false;
  }

  private emit(): void {
    const state = this.state;
    for (const fn of this.listeners) fn(state);
  }
}
