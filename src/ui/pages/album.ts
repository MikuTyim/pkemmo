import { COLORS } from '../../core/constants.ts';
import type { Store } from '../../core/store.ts';
import type { AlbumEntry } from '../../core/save.ts';
import { ALBUM } from '../../core/strings.ts';
import { formatDayLabel } from '../../core/time.ts';
import { ALBUM_LIMIT } from '../../core/placement.ts';
import { visitorById } from '../../core/visitors.ts';
import { rosterById } from '../../data/roster.ts';
import { ALBUM_THUMB, paintAlbumThumb } from '../../render/identityMarks.ts';
import { emptyState } from '../components.ts';
import { h } from '../dom.ts';
import type { PageView } from './page.ts';

/**
 * 相册页（批次 9）：≤30 条，每条 8 槽家具元数据。
 * 首屏直接画全部缩略图（独立 96×64 逻辑尺寸），不加载任何全尺寸位图。
 */
export class AlbumPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private count: HTMLSpanElement;
  private hint: HTMLSpanElement;
  private list: HTMLDivElement;
  private signature = 'init';

  constructor(store: Store) {
    this.store = store;
    this.el = h('div', 'page-album');

    const head = h('div', 'page-head');
    head.appendChild(h('h1', 'page-title', ALBUM.title));
    head.appendChild(h('p', 'page-sub', ALBUM.sub));
    const countRow = h('div', 'album-count-row');
    this.count = h('span', 'album-count', '');
    countRow.appendChild(this.count);
    this.hint = h('span', 'album-hint', '');
    countRow.appendChild(this.hint);
    head.appendChild(countRow);
    this.el.appendChild(head);

    this.list = h('div', 'album-grid');
    this.el.appendChild(this.list);
    this.update();
  }

  update(): void {
    const entries = this.store.data.album.entries;
    this.count.textContent = `${ALBUM.countPrefix} ${entries.length}/${ALBUM_LIMIT} ${ALBUM.countUnit}`;
    this.hint.textContent = entries.length >= ALBUM_LIMIT ? ALBUM.full : '';
    this.hint.classList.toggle('is-hidden', entries.length < ALBUM_LIMIT);

    const signature = entries.map((entry) => entry.id).join('|');
    if (signature === this.signature) return;
    this.signature = signature;
    const started = typeof performance !== 'undefined' ? performance.now() : 0;
    this.list.replaceChildren();
    if (entries.length === 0) {
      this.list.appendChild(emptyState({ title: ALBUM.emptyTitle, hint: ALBUM.emptyHint }));
    } else {
      for (const entry of entries) this.list.appendChild(this.card(entry));
    }
    if (typeof performance !== 'undefined') {
      this.el.dataset.renderMs = (performance.now() - started).toFixed(2);
      this.el.dataset.renderCount = String(entries.length);
    }
  }

  private subjectName(entry: AlbumEntry): string {
    if (entry.subjectKind === 'visitor') {
      return visitorById(entry.subjectId)?.name ?? entry.subjectId;
    }
    return rosterById(entry.subjectId)?.name ?? entry.subjectId;
  }

  private card(entry: AlbumEntry): HTMLElement {
    const card = h('article', 'album-card');
    const canvas = document.createElement('canvas');
    canvas.className = 'album-thumb';
    canvas.style.width = `${ALBUM_THUMB.width}px`;
    canvas.style.height = `${ALBUM_THUMB.height}px`;
    card.appendChild(canvas);
    const roster = rosterById(entry.subjectId);
    paintAlbumThumb(canvas, entry, COLORS[roster?.palette ?? 0] ?? COLORS[0]);

    const body = h('div', 'album-body');
    body.appendChild(h('h3', 'album-name', this.subjectName(entry)));
    body.appendChild(h('span', 'album-day', formatDayLabel(entry.dayKey)));
    const meta = h('div', 'album-meta');
    meta.appendChild(
      h(
        'span',
        'album-visits',
        `${ALBUM.visitsPrefix} ${Math.max(
          1,
          this.store.albumVisits(entry.subjectId, entry.subjectKind)
        )} ${ALBUM.visitsUnit}`
      )
    );
    meta.appendChild(
      h(
        'span',
        'album-slots',
        entry.slots.length > 0
          ? `${ALBUM.slotsPrefix} ${entry.slots.length} ${ALBUM.slotsUnit}`
          : ALBUM.lockedNote
      )
    );
    body.appendChild(meta);
    card.appendChild(body);
    return card;
  }
}
