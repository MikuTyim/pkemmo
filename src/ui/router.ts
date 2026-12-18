/** 5 页签 + 最多 1 层详情的返回栈；页面实例常驻，切页不丢状态 */

export type PageId = 'yard' | 'daily' | 'codex' | 'dress' | 'shop' | 'journal';

export const PAGE_IDS: PageId[] = ['yard', 'daily', 'codex', 'dress', 'shop', 'journal'];

export interface RouteState {
  page: PageId;
  detail: string | null;
}

export class Router {
  private page: PageId = 'yard';
  private detail: string | null = null;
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
