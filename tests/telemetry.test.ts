import test from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_KEY, TELEMETRY_KEY } from '../src/core/constants.ts';
import { SaveRepository } from '../src/core/saveStore.ts';
import {
  FUNNEL,
  readTelemetry,
  telemetrySummary,
  track,
} from '../src/core/telemetry.ts';
import { newSave } from '../src/core/save.ts';
import { dayKey } from '../src/core/time.ts';

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();
const DAY = 86_400_000;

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

function seedSave() {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

const EMPTY = {
  funnel: {},
  counts: {
    open: 0,
    shop: 0,
    feed: 0,
    minigame: 0,
    adventure: 0,
    level: 0,
    touch: 0,
    action: 0,
    order: 0,
  },
  days: {},
  events: [],
};

test('空档：10 步漏斗全未达成、9 计数为 0、n=0 不出百分比', () => {
  const storage = new MemStorage();
  assert.deepEqual(readTelemetry(storage), EMPTY);
  const summary = telemetrySummary(storage);
  assert.equal(summary.n, 0);
  assert.deepEqual(
    summary.funnel.map((row) => row.step),
    [...FUNNEL]
  );
  assert.ok(summary.funnel.every((row) => row.at === null));
  assert.deepEqual(summary.counts, EMPTY.counts);
  assert.deepEqual(summary.days, []);
  assert.equal(summary.d1, false);
  assert.equal(summary.d7, false);
  assert.equal(summary.pct, null);
});

test('首次时间只记一次；计数逐次累加；n=1 不出百分比', () => {
  const storage = new MemStorage();
  track('open', storage, NOW);
  const first = readTelemetry(storage).funnel.open;
  assert.equal(first, NOW);
  track('open', storage, NOW + DAY);
  assert.equal(readTelemetry(storage).funnel.open, first);

  track('touch', storage, NOW);
  track('touch', storage, NOW + 1);
  track('action', storage, NOW);
  track('order', storage, NOW);
  track('create', storage, NOW);

  const summary = telemetrySummary(storage);
  assert.equal(summary.n, 1);
  assert.equal(summary.counts.open, 2);
  assert.equal(summary.counts.touch, 2);
  assert.equal(summary.counts.action, 1);
  assert.equal(summary.counts.order, 1);
  assert.equal(summary.counts.shop, 0);
  assert.equal(summary.pct, null);
  assert.deepEqual(
    summary.funnel.filter((row) => row.at !== null).map((row) => row.step),
    ['open', 'create', 'touch', 'action', 'order']
  );
});

test('W2-08 六条漏斗齐备，活跃日可算 D1/D7', () => {
  const storage = new MemStorage();
  for (const step of ['create', 'shop', 'feed', 'minigame', 'adventure', 'level'] as const) {
    track(step, storage, NOW);
  }
  let summary = telemetrySummary(storage);
  for (const step of ['create', 'shop', 'feed', 'minigame', 'adventure', 'level'] as const) {
    assert.equal(summary.counts[step as keyof typeof summary.counts] ?? 0, step === 'create' ? 0 : 1);
    assert.equal(summary.funnel.some((row) => row.step === step && row.at === NOW), true);
  }
  assert.deepEqual(summary.days, [dayKey(NOW)]);
  assert.equal(summary.d1, false);
  assert.equal(summary.d7, false);

  track('open', storage, NOW + DAY);
  summary = telemetrySummary(storage);
  assert.equal(summary.d1, true);
  assert.equal(summary.d7, false);

  track('open', storage, NOW + 6 * DAY);
  summary = telemetrySummary(storage);
  assert.equal(summary.d7, true);
});

test('坏数据按空档处理，不抛错', () => {
  const storage = new MemStorage();
  storage.setItem(TELEMETRY_KEY, '{oops');
  assert.deepEqual(readTelemetry(storage), EMPTY);
  storage.setItem(TELEMETRY_KEY, JSON.stringify({ funnel: { open: 'x' }, counts: { open: 'x' } }));
  assert.deepEqual(readTelemetry(storage), EMPTY);
});

test('独立 key：不进存档；清档同删', () => {
  const storage = new MemStorage();
  const save = seedSave();
  storage.setItem(SAVE_KEY, JSON.stringify(save));
  track('open', storage, NOW);

  const raw = JSON.parse(storage.getItem(TELEMETRY_KEY) ?? '{}');
  assert.equal(raw.counts.open, 1);
  assert.equal(JSON.stringify(save).includes('telemetry'), false);

  new SaveRepository(storage).clear();
  assert.equal(storage.getItem(TELEMETRY_KEY), null);
  assert.equal(storage.getItem(SAVE_KEY), null);
});
