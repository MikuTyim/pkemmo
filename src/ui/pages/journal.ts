import type { Store } from '../../core/store.ts';
import { JOURNAL } from '../../core/strings.ts';
import { dayKey, formatDayLabel } from '../../core/time.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

export class JournalPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private todayLabel: HTMLSpanElement;
  private list: HTMLDivElement;
  private count: HTMLSpanElement;
  private signature = 'init';

  constructor(store: Store) {
    this.store = store;
    this.el = h('div', 'page-journal');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', JOURNAL.title));
    head.appendChild(h('p', 'page-sub', JOURNAL.sub));
    this.el.appendChild(head);

    const today = h('div', 'journal-today');
    today.appendChild(h('span', 'journal-today-label', JOURNAL.today));
    this.todayLabel = h('span', 'journal-today-date', '');
    today.appendChild(this.todayLabel);
    const countWrap = h('span', 'journal-count');
    this.count = h('b', 'journal-count-num', '0');
    countWrap.appendChild(this.count);
    countWrap.appendChild(h('span', 'journal-count-unit', JOURNAL.days));
    today.appendChild(countWrap);
    this.el.appendChild(today);

    this.list = h('div', 'journal-list');
    this.el.appendChild(this.list);

    this.update();
  }

  update(): void {
    const data = this.store.data;
    this.todayLabel.textContent = formatDayLabel(dayKey(Date.now()));
    this.count.textContent = String(data.journal.length);
    const signature = data.journal.map((entry) => `${entry.id}:${entry.note}`).join('|');
    if (signature === this.signature) return;
    this.signature = signature;

    this.list.replaceChildren();
    if (data.journal.length === 0) {
      const empty = h('div', 'journal-empty');
      empty.appendChild(h('div', 'empty-title', JOURNAL.emptyToday));
      empty.appendChild(h('p', 'empty-hint', JOURNAL.emptyHint));
      this.list.appendChild(empty);
      return;
    }
    const entries = data.journal.slice().reverse();
    for (const entry of entries) {
      const card = h('article', 'journal-entry');
      card.appendChild(h('div', 'journal-entry-date', formatDayLabel(entry.dayKey)));
      const first = entry.note || entry.lines[0] || JOURNAL.emptyList;
      card.appendChild(h('p', 'journal-entry-text', first));
      this.list.appendChild(card);
    }
  }
}
