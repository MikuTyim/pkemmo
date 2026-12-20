import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave } from '../src/core/save.ts';
import { TELEMETRY_KEY } from '../src/core/constants.ts';
import { Store } from '../src/core/store.ts';
import {
  EVENT_NAMES,
  logEvent,
  readTelemetry,
  telemetryExport,
} from '../src/core/telemetry.ts';
import { weekKey, weekSign, weeklyGuests } from '../src/core/weekly.ts';
import { visitorById } from '../src/core/visitors.ts';
import { VISITOR_CATALOG } from '../src/data/content.ts';
import { PATTERN_CATALOG } from '../src/data/wardrobe.ts';
import { CODEX_CLOSED_CATEGORIES, codexTarget, isCodexOpen, GAME_DATA } from '../src/data/index.ts';
import { JOURNAL_CATALOG } from '../src/data/content.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();
const DAY = 86_400_000;
/** 环形缓冲上限，与 telemetry.ts 的 EVENT_CAP 同值 */
const CAP = 200;

class MemStorage {
  map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function seed(now = NOW) {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now,
  });
}

/* ---------------- W4-03 周循环 ---------------- */

test('W4-03 周键：本地 06:00 换周，周一凌晨仍属上周', () => {
  // 2026-12-21 是周一；以下时间戳均按 Asia/Shanghai（UTC+8）构造
  const bj = (day: number, hour: number, minute: number): number =>
    Date.UTC(2026, 11, day, hour - 8, minute);
  const sundayLate = weekKey(bj(20, 23, 0));
  const mondayBefore = weekKey(bj(21, 5, 59));
  const mondayAt = weekKey(bj(21, 6, 1));
  const mondayMorning = weekKey(bj(21, 8, 1));
  const mondayNoon = weekKey(bj(21, 13, 59));
  const mondayAfternoon = weekKey(bj(21, 14, 1));
  assert.equal(sundayLate, '2026-12-14');
  assert.equal(mondayBefore, '2026-12-14');
  assert.equal(mondayAt, '2026-12-21');
  assert.equal(mondayMorning, '2026-12-21');
  assert.equal(mondayNoon, '2026-12-21');
  assert.equal(mondayAfternoon, '2026-12-21');
  assert.equal(new Date(`${mondayAt}T00:00:00Z`).getUTCDay(), 1);
});

test('W4-03 周一 06:00–13:59 的手帐计入新周周报', () => {
  const bj = (day: number, hour: number, minute: number): number =>
    Date.UTC(2026, 11, day, hour - 8, minute);
  const before = bj(21, 5, 59);
  const early = bj(21, 6, 30);
  const late = bj(21, 13, 59);
  const store = new Store(seed(before), before, () => undefined);
  assert.equal(store.data.week.key, '2026-12-14');
  store.rolloverIfNeeded(early);
  assert.equal(store.data.week.key, '2026-12-21');
  store.finishStudy(2, 5000, early);
  store.finishStudy(2, 5000, late);
  assert.equal(weekKey(late), '2026-12-21');
  assert.equal(store.weekInfo().journal, 2);
});

test('W4-03 每周 2 位指定访客：同周稳定、两位不重复且在访客表内', () => {
  const key = weekKey(NOW);
  const first = weeklyGuests(key);
  const second = weeklyGuests(key);
  assert.equal(first.length, 2);
  assert.notEqual(first[0], first[1]);
  assert.deepEqual(first, second);
  const ids = new Set(VISITOR_CATALOG.map((item) => item.id));
  assert.ok(first.every((id) => ids.has(id)));
});

test('W4-03 每周两位指定访客必到：不受时段与概率影响', () => {
  const friday = Date.UTC(2026, 11, 18, 4, 0);
  const [firstId, secondId] = weeklyGuests(weekKey(friday));
  const firstDef = visitorById(firstId);
  assert.ok(firstDef);
  const slots = ['morning', 'day', 'dusk', 'night'] as const;
  const missing = slots.find((slot) => !firstDef.periods.includes(slot));
  assert.ok(missing, '每位访客至少缺一个时段');
  const hourOf = { morning: 8, day: 12, dusk: 18, night: 22 } as const;
  const start = Date.UTC(2026, 11, 18, hourOf[missing] - 8, 0);
  assert.equal(weekKey(start), weekKey(friday));

  const save = seed(start);
  save.createdAt = start - 3 * DAY;
  const store = new Store(save, start, () => undefined);
  store.visitorTick(start, true);
  assert.equal(store.data.visitors.current?.id, firstId);
  assert.deepEqual(store.data.week.visits, [firstId]);

  store.debugLeaveVisitor(start + 60_000);
  store.visitorTick(start + DAY, true);
  assert.equal(store.data.visitors.current?.id, secondId);
  assert.deepEqual(store.data.week.visits.slice().sort(), [firstId, secondId].sort());
});

test('W4-03 周签：同周稳定，绒币与限定花纹都会出现', () => {
  const key = weekKey(NOW);
  assert.deepEqual(weekSign(key), weekSign(key));
  const patternIds = new Set(PATTERN_CATALOG.map((item) => item.id));
  const kinds = new Set<string>();
  for (let i = 0; i < 26; i += 1) {
    const sign = weekSign(`2026-W${String(i + 1).padStart(2, '0')}`);
    kinds.add(sign.coins ? 'coins' : 'pattern');
    assert.ok(patternIds.has(sign.patternId));
  }
  assert.deepEqual([...kinds].sort(), ['coins', 'pattern']);
});

test('W4-03 领周签：每周一次，已领返回 null；周报数字取自存档', () => {
  const store = new Store(seed(), NOW, () => undefined);
  const label = store.weekInfo().sign;
  assert.ok(label.startsWith('绒币') || label.startsWith('花纹'));
  const info = store.weekInfo();
  assert.equal(info.signed, false);
  assert.equal(info.journal, 0);
  assert.equal(info.coins, store.data.wallet.coins);
  assert.equal(info.guests.length, 2);

  const claimed = store.claimWeekSign(NOW);
  assert.ok(claimed && claimed.name.length > 0);
  assert.equal(store.data.week.signed, true);
  assert.equal(store.claimWeekSign(NOW), null);
  assert.equal(store.weekInfo().signed, true);
});

test('W4-03 跨周刷新：旧周键在 rollover 时换新并重置周签', () => {
  const save = seed();
  save.week = { key: '2026-12-07', signed: true, visits: ['VS-01'] };
  const store = new Store(save, NOW, () => undefined);
  store.rolloverIfNeeded(NOW);
  assert.equal(store.data.week.key, weekKey(NOW));
  assert.equal(store.data.week.signed, false);
});

test('W4-03 旧档兼容：无 week 字段补当前周，坐标字段不被改写', () => {
  const raw = JSON.parse(JSON.stringify(seed(NOW)));
  delete raw.week;
  const parsed = parseSave(raw, NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.week.key, weekKey(NOW));
  assert.equal(parsed.data.week.signed, false);
  assert.deepEqual(parsed.data.week.visits, []);

  const sameWeek = JSON.parse(JSON.stringify(seed(NOW)));
  sameWeek.week = { key: weekKey(NOW), signed: true, visits: ['VS-04'] };
  const kept = parseSave(sameWeek, NOW);
  assert.equal(kept.ok, true);
  if (kept.ok) {
    assert.equal(kept.data.week.signed, true);
    assert.deepEqual(kept.data.week.visits, ['VS-04']);
  }
});

/* ---------------- W4-06 家具图鉴 ---------------- */

test('W4-06 家具图鉴开放：不再出现「后续开放」，目标 24 件', () => {
  assert.equal(isCodexOpen('furniture'), true);
  assert.equal(CODEX_CLOSED_CATEGORIES.includes('furniture'), false);
  assert.equal(codexTarget(GAME_DATA, 'furniture'), 24);
  assert.equal(GAME_DATA.furniture.length, 24);
});

/* ---------------- W4-07 埋点 ---------------- */

test('W4-07 20 事件名：与 §8.8 表一一对应且无重复', () => {
  assert.equal(EVENT_NAMES.length, 20);
  assert.equal(new Set(EVENT_NAMES).size, 20);
  for (const name of ['session_start', 'screen_view', 'export', 'error_boundary']) {
    assert.ok(EVENT_NAMES.includes(name));
  }
});

test('W4-07 环形缓冲：封顶 200 条，保留最新；导出 JSON 字段齐', () => {
  const storage = new MemStorage();
  for (let i = 0; i < CAP + 25; i += 1) {
    logEvent('screen_view', `p${i}`, storage, NOW + i);
  }
  const state = readTelemetry(storage);
  assert.equal(state.events.length, CAP);
  assert.equal(state.events.at(-1)?.d, `p${CAP + 24}`);
  assert.equal(state.events[0]?.d, 'p25');

  const exported = JSON.parse(telemetryExport(storage));
  assert.deepEqual(Object.keys(exported).sort(), ['counts', 'days', 'events', 'funnel']);
  assert.equal(exported.events.length, CAP);
});

test('W4-07 坏事件不写坏档：未知名与坏行被忽略', () => {
  const storage = new MemStorage();
  storage.setItem(
    TELEMETRY_KEY,
    JSON.stringify({ events: [{ t: 1, n: 'not_allowed' }, { t: 'x', n: 'export' }, 'oops'] })
  );
  assert.equal(readTelemetry(storage).events.length, 0);
});

/* ---------------- W4-08 文案池 ---------------- */

test('W4-08 文案池 60 条：id 连号、文本非空、标签可检索', () => {
  assert.equal(JOURNAL_CATALOG.length, 60);
  assert.equal(JOURNAL_CATALOG[0]?.id, 'JN-01');
  assert.equal(JOURNAL_CATALOG.at(-1)?.id, 'JN-60');
  assert.ok(JOURNAL_CATALOG.every((row) => row.text.length > 0 && row.trigger.length > 0));
  const tags = new Set(JOURNAL_CATALOG.flatMap((row) => row.tags));
  for (const tag of ['study', 'play', 'feed', 'goal', 'adventure', 'order', 'visitor']) {
    assert.ok(tags.has(tag), `缺少标签 ${tag}`);
  }
});

test('W4-08 同一行为 5 次内不重复：连续学习取句互不相同', () => {
  const store = new Store(seed(), NOW, () => undefined);
  for (let i = 0; i < 6; i += 1) {
    const before = store.data.journal.length;
    store.finishStudy(2, 5000, NOW + i);
    assert.equal(store.data.journal.length, before + 1);
  }
  const notes = store.data.journal.slice(-6).map((entry) => entry.note);
  const window = notes.slice(-6);
  assert.equal(new Set(window).size, window.length, `重复：${window.join(' / ')}`);
});

test('W4-08 环境文案贴合场景：提到雾/石径/围栏/陶罐/草地', () => {
  const text = JOURNAL_CATALOG.slice(30)
    .map((row) => row.text)
    .join('');
  for (const word of ['雾', '石径', '围栏', '陶罐', '草地']) {
    assert.ok(text.includes(word), `缺少场景词 ${word}`);
  }
});
