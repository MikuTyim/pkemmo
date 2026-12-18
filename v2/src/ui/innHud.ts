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

const BLOCKED_TEXT: Record<string, string> = {
  door_occupied: '房门被挡住，拆掉挡路物即可恢复',
  door_outside: '房门位置不可用',
  door_water: '房门位置不可用',
  door_unreachable: '客人走不到这间房',
};

export class InnHud {
  private readonly root: HTMLDivElement;
  private readonly line: HTMLDivElement;
  private readonly sub: HTMLDivElement;
  private readonly toast: HTMLDivElement;
  private lastLine = '';
  private lastSub = '';
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'inn-hud';
    this.root.innerHTML =
      '<div class="inn-line"></div><div class="inn-sub"></div><div class="inn-toast"></div>';
    host.appendChild(this.root);
    this.line = this.root.querySelector('.inn-line') as HTMLDivElement;
    this.sub = this.root.querySelector('.inn-sub') as HTMLDivElement;
    this.toast = this.root.querySelector('.inn-toast') as HTMLDivElement;
    this.setLine('铜钱 0 · 口碑 20 · 未营业');
    this.setSub('先建一栋客栈');
  }

  /** §5.6：内部状态翻译成玩家文案；blocked 不得裸奔，也不得说成客满 */
  update(state: InnState): void {
    const summary = roomSummaryText(state);
    this.setLine(summary.line);
    this.setSub(summary.sub);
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

  private setSub(text: string): void {
    if (text === this.lastSub) return;
    this.lastSub = text;
    this.sub.textContent = text;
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

/**
 * §5.6 客房汇总文案（纯函数，供 HUD 与 I9 单测共用）。
 * 「客满」只在可售 > 0 且空房 = 0 时出现；blocked 单列「不可用」，不并进分母。
 */
export function roomSummaryText(state: InnState): { line: string; sub: string } {
  const free = state.rooms.filter((r) => r.status === 'free').length;
  const reserved = state.rooms.filter((r) => r.status === 'reserved').length;
  const occupied = state.rooms.filter((r) => r.status === 'occupied').length;
  const blocked = state.rooms.filter((r) => r.status === 'blocked');
  const parts = [
    `铜钱 ${state.coin}`,
    `口碑 ${state.reputation}`,
    `客房 ${state.capacity} 间可售`,
    `在住 ${occupied}`,
  ];
  if (reserved > 0) parts.push(`已预订 ${reserved}`);
  parts.push(`空房 ${free}`);
  parts.push(`不可用 ${blocked.length}`);
  if (state.activeGuests > 0) parts.push(`客 ${state.activeGuests}`);

  let sub: string;
  if (state.inns === 0) {
    sub = state.constructingInns > 0 ? '准备中 · 施工完成后开放' : '未营业 · 先建一栋客栈';
  } else if (state.capacity === 0) {
    sub = state.constructingInns > 0 ? '准备中 · 施工完成后开放' : '今日无房';
  } else if (free === 0) {
    sub = '客满 · 客人等候中';
  } else if (blocked.length > 0) {
    const reason = blocked[0].blockedReason ?? '';
    sub = `不可用：${BLOCKED_TEXT[reason] ?? '这间房暂时住不了'}`;
  } else {
    sub = '住一晚：入夜后留宿，晨间退房';
  }
  return { line: parts.join(' · '), sub };
}
