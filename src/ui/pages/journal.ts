import type { Store } from '../../core/store.ts';
import { CODEX, EMPTY, JOURNAL, TALE } from '../../core/strings.ts';
import { dayKey, formatDayLabel, periodOf } from '../../core/time.ts';
import { TALES, TALE_TOTAL, type TaleEntry } from '../../data/tales.ts';
import { rosterById } from '../../data/roster.ts';
import { visitorById } from '../../core/visitors.ts';
import { emptyState } from '../components.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

export interface JournalCallbacks {
  onGoDaily(): void;
  onAlbum(): void;
}

export class JournalPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private cb: JournalCallbacks;
  private todayLabel: HTMLSpanElement;
  private todayMeta: HTMLSpanElement;
  private days: HTMLElement;
  private entries: HTMLSpanElement;
  private list: HTMLDivElement;
  private taleGrid: HTMLDivElement;
  private taleCount: HTMLSpanElement;
  private taleSignature = 'init';
  private signature = 'init';

  constructor(store: Store, cb: JournalCallbacks) {
    this.store = store;
    this.cb = cb;
    this.el = h('div', 'page-journal');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', JOURNAL.title));
    head.appendChild(h('p', 'page-sub', JOURNAL.sub));
    const albumBtn = h('button', 'journal-album', CODEX.albumEntry);
    albumBtn.type = 'button';
    albumBtn.addEventListener('click', () => this.cb.onAlbum());
    head.appendChild(albumBtn);
    this.el.appendChild(head);

    const today = h('div', 'journal-today');
    const todayText = h('div', 'journal-today-text');
    todayText.appendChild(h('span', 'journal-today-label', JOURNAL.today));
    this.todayLabel = h('span', 'journal-today-date', '');
    todayText.appendChild(this.todayLabel);
    today.appendChild(todayText);
    this.todayMeta = h('span', 'journal-today-meta', '');
    today.appendChild(this.todayMeta);
    const countWrap = h('span', 'journal-count');
    this.days = h('b', 'journal-count-num', '0');
    countWrap.appendChild(this.days);
    countWrap.appendChild(h('span', 'journal-count-unit', JOURNAL.days));
    this.entries = h('span', 'journal-count-sub', '');
    countWrap.appendChild(this.entries);
    today.appendChild(countWrap);
    this.el.appendChild(today);

    this.list = h('div', 'journal-list');
    this.el.appendChild(this.list);

    const taleHead = h('div', 'tale-head');
    taleHead.appendChild(h('h2', 'tale-title', TALE.title));
    this.taleCount = h('span', 'tale-count', `0/${TALE_TOTAL}`);
    taleHead.appendChild(this.taleCount);
    this.el.appendChild(taleHead);
    this.el.appendChild(h('p', 'tale-sub', TALE.sub));
    this.taleGrid = h('div', 'tale-grid');
    this.el.appendChild(this.taleGrid);

    this.update();
  }

  update(): void {
    const data = this.store.data;
    const now = Date.now();
    const today = dayKey(now);
    this.todayLabel.textContent = formatDayLabel(today);
    const todayEntries = data.journal.filter((entry) => entry.dayKey === today);
    this.todayMeta.textContent = `${JOURNAL.timeLabels[periodOf(now)]} · ${JOURNAL.todayCount} ${
      todayEntries.length
    } ${JOURNAL.todayUnit}`;

    // 计数按唯一 dayKey，不再用条目数冒充“天”
    const uniqueDays = new Set(data.journal.map((entry) => entry.dayKey)).size;
    this.days.textContent = String(uniqueDays);
    this.entries.textContent = `${JOURNAL.entriesPrefix} ${data.journal.length} ${JOURNAL.entriesUnit}`;
    this.renderTales();

    const signature = data.journal.map((entry) => `${entry.id}:${entry.note}`).join('|');
    if (signature === this.signature) return;
    this.signature = signature;

    this.list.replaceChildren();
    if (data.journal.length === 0) {
      this.list.appendChild(
        emptyState({
          title: EMPTY.journalTitle,
          hint: EMPTY.journalHint,
          actionLabel: JOURNAL.emptyAction,
          onAction: () => this.cb.onGoDaily(),
        })
      );
      return;
    }
    const entries = data.journal.slice().reverse();
    for (const entry of entries) {
      const card = h('article', 'journal-entry');
      const head = h('div', 'journal-entry-head');
      head.appendChild(h('div', 'journal-entry-date', formatDayLabel(entry.dayKey)));
      // 印记按来源：首次到访盖「初见」，朋友留言/再次到访盖「同行」，远行盖「同行」
      if (entry.id.startsWith('JN-visitor-friend')) {
        head.appendChild(h('span', 'journal-stamp', CODEX.stampTogether));
      } else if (entry.id.startsWith('JN-visitor')) {
        head.appendChild(h('span', 'journal-stamp', CODEX.stampFirst));
      } else if (entry.id.startsWith('JN-adventure')) {
        head.appendChild(h('span', 'journal-stamp', CODEX.stampTogether));
      }
      card.appendChild(head);
      const first = entry.note || entry.lines[0] || JOURNAL.emptyList;
      card.appendChild(h('p', 'journal-entry-text', first));
      this.list.appendChild(card);
    }
  }

  /** 见闻 38 条：解锁即亮，未解锁只留空位；不重复弹 */
  private renderTales(): void {
    const data = this.store.data;
    const signature = data.tales.join(',');
    if (signature === this.taleSignature) return;
    this.taleSignature = signature;
    this.taleCount.textContent = `${data.tales.length}/${TALE_TOTAL}`;
    this.taleGrid.replaceChildren();
    for (const entry of TALES) {
      const unlocked = data.tales.includes(entry.id);
      const chip = h(
        'button',
        `tale-chip${unlocked ? ' is-open' : ''}`
      );
      chip.type = 'button';
      chip.disabled = !unlocked;
      chip.dataset.tale = entry.id;
      chip.appendChild(h('span', 'tale-chip-group', entry.group === 'beast' ? TALE.beast : TALE.visitor));
      chip.appendChild(h('span', 'tale-chip-name', unlocked ? entry.name : TALE.locked));
      if (unlocked) {
        chip.addEventListener('click', () => this.openTale(entry));
      }
      this.taleGrid.appendChild(chip);
    }
  }

  private openTale(entry: TaleEntry): void {
    const overlay = h('div', 'codex-detail tale-detail');
    const sheet = h('div', 'kit-sheet codex-detail-card tale-sheet');
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) overlay.remove();
    });
    const close = h('button', 'codex-detail-close', TALE.close);
    close.type = 'button';
    close.addEventListener('click', () => overlay.remove());
    sheet.appendChild(close);
    sheet.appendChild(h('h2', 'codex-detail-title', entry.name));
    const family =
      entry.group === 'beast'
        ? rosterById(entry.id)?.familyLabel ?? TALE.beast
        : visitorById(entry.id)?.intro ?? TALE.visitor;
    sheet.appendChild(h('p', 'codex-detail-sub', family));
    sheet.appendChild(h('p', 'tale-text', entry.text));
    overlay.appendChild(sheet);
    this.el.appendChild(overlay);
  }
}
