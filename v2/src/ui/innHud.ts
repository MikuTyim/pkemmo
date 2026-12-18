// G-01 经营 HUD：铜钱 / 口碑 / 客房 / 客人 + 一条反馈提示。
// 首版只做调试文本，不新增正式经营面板（规格 §9）。

import type { InnState } from '../core/innTypes.ts';

const EVENT_TEXT: Record<string, string> = {
  guest_spawn: '客人到店',
  guest_arrive: '客人登记',
  guest_checkin: '分房入住',
  guest_blocked: '客人等待',
  stay_done: '退房结算',
  settle_coin: '铜钱',
  guest_complain: '客人不满 · 口碑 −1',
  guest_leave: '客人离店',
  inn_room_open: '客栈完工',
  room_removed: '客房减少',
  period_closed: '时段关闭 · 清场',
};

/** 同帧多事件时只展示优先级最高的一条，避免 HUD 闪烁 */
const PRIORITY: readonly string[] = [
  'settle_coin',
  'guest_complain',
  'room_removed',
  'inn_room_open',
  'guest_blocked',
  'stay_done',
  'guest_checkin',
  'period_closed',
  'guest_leave',
  'guest_arrive',
  'guest_spawn',
];

export class InnHud {
  private readonly root: HTMLDivElement;
  private readonly line: HTMLDivElement;
  private readonly toast: HTMLDivElement;
  private lastLine = '';
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'inn-hud';
    this.root.innerHTML = '<div class="inn-line"></div><div class="inn-toast"></div>';
    host.appendChild(this.root);
    this.line = this.root.querySelector('.inn-line') as HTMLDivElement;
    this.toast = this.root.querySelector('.inn-toast') as HTMLDivElement;
    this.setLine('铜钱 0 · 口碑 20 · 客房 0/0 · 客 0');
  }

  update(state: InnState): void {
    const free = state.rooms.filter((r) => r.status === 'free').length;
    const sleep = state.rooms.filter((r) => r.status === 'occupied').length;
    this.setLine(
      `铜钱 ${state.coin} · 口碑 ${state.reputation} · 客房 ${free}/${state.capacity}${sleep > 0 ? `（住 ${sleep}）` : ''} · 客 ${state.activeGuests}`,
    );
  }

  /** 事件串可带 `:detail`，例如 settle_coin:+10 */
  flash(events: readonly string[]): void {
    if (events.length === 0) return;
    const ids = events.map((e) => e.split(':')[0]);
    let pick = '';
    for (const p of PRIORITY) {
      if (ids.includes(p)) {
        pick = p;
        break;
      }
    }
    if (!pick) pick = ids[0];
    const raw = events.find((e) => e.split(':')[0] === pick) ?? pick;
    let text = EVENT_TEXT[pick] ?? raw;
    if (pick === 'settle_coin') {
      const amount = raw.split(':')[1] ?? '';
      text = `铜钱 ${amount.startsWith('+') ? amount : `+${amount}`} 入账`;
    } else if (pick === 'guest_blocked') {
      const reason = raw.split(':')[1] ?? '';
      text = reason === 'no_room' ? '客满 · 等候中' : reason === 'path_blocked' ? '绕路中…' : text;
    }
    this.showToast(text);
  }

  private setLine(text: string): void {
    if (text === this.lastLine) return;
    this.lastLine = text;
    this.line.textContent = text;
  }

  private showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.add('on');
    if (this.hideTimer !== null) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => {
      this.toast.classList.remove('on');
      this.hideTimer = null;
    }, 1800);
  }
}
