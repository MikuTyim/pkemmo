import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_VERSION,
  SLOT_IDS,
  COINS_INITIAL,
  BACKUP_KEY,
  SAVE_KEY,
  V1_SAVE_KEY,
} from '../src/core/constants.ts';
import { newSave, parseSave, parseSaveText, type SaveData } from '../src/core/save.ts';
import { SaveRepository, type StorageLike } from '../src/core/saveStore.ts';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  has(key: string): boolean {
    return this.map.has(key);
  }
}

const NOW = new Date(2026, 11, 18, 12, 0, 0).getTime();

function v1Fixture(): Record<string, unknown> {
  return {
    version: 1,
    name: '苔团',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    level: 5,
    exp: 30,
    stats: { vigor: 12, wit: 9, bond: 15 },
    mood: 55,
    ap: 4,
    fullness: 66,
    feedCount: 2,
    dailyExp: 77,
    goalClaimed: false,
    goalPicked: null,
    collection: ['d1'],
    cooldowns: { study: 1, play: 2, feed: 3 },
    dayKey: '2026-12-17',
    lastSeenAt: NOW - 3600_000,
    createdAt: NOW - 86400_000,
  };
}

function freshSave(): SaveData {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 3,
    appearance: { crown: 1, back: 0, pattern: 2, eyes: 1, seed: 4242 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

test('V1 档迁移到 V3：核心字段保留，AP 与冷却丢弃', () => {
  const parsed = parseSave(v1Fixture(), NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const data = parsed.data;
  assert.equal(parsed.migratedFrom, 1);
  assert.equal(data.version, SAVE_VERSION);
  assert.equal(data.name, '苔团');
  assert.equal(data.species, 'bud');
  assert.equal(data.level, 5);
  assert.equal(data.exp, 30);
  assert.deepEqual(data.stats, { vigor: 12, wit: 9, bond: 15 });
  assert.equal(data.appearance.seed, 4242);
  assert.equal(data.colorIndex, 3);
  assert.deepEqual(data.collection, ['ME-01']);
  assert.equal('ap' in data, false);
  assert.equal('cooldowns' in data, false);
  assert.equal(data.dailyExp, 77);
  assert.equal(data.feedCount, 2);
  assert.equal(data.dayKey, '2026-12-17');
});

test('V1 迁移补齐 V3 分片：需求、羁绊、绒币、8 槽位、契谱', () => {
  const parsed = parseSave(v1Fixture(), NOW);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const data = parsed.data;
  assert.deepEqual(data.creature.needs, { fullness: 66, mood: 55, neat: 70 });
  assert.equal(data.creature.bond, 15);
  assert.equal(data.creature.personality.lively >= 30, true);
  assert.equal(data.creature.personality.lively <= 70, true);
  assert.equal(data.creature.prefs.foodId.length > 0, true);
  assert.equal(data.wallet.coins, COINS_INITIAL);
  assert.equal(data.wallet.earnedTotal, COINS_INITIAL);
  assert.deepEqual(data.wallet.purchases, []);
  assert.equal(Object.keys(data.wardrobe.slots).length, SLOT_IDS.length);
  for (const slot of SLOT_IDS) assert.equal(data.wardrobe.slots[slot], null);
  assert.equal(data.wardrobe.palette.primary, 3);
  assert.deepEqual(data.codex.creatures, ['CH-01', 'CH-06', 'CH-11']);
  assert.deepEqual(data.codex.mementos, ['ME-01']);
  assert.equal(data.offline.lastLeftAt, NOW - 3600_000);
  assert.deepEqual(data.journal, []);
  assert.deepEqual(data.visitors.today, []);
});

test('V3 往返：导出文本可回导，数据一致', () => {
  const storage = new MemoryStorage();
  const repo = new SaveRepository(storage);
  const save = freshSave();
  save.wallet.coins = 20;
  save.wallet.spentTotal = 100;
  save.wallet.purchases = [{ itemId: 'part-test', price: 40, at: NOW }];
  save.wardrobe.owned = ['part-test'];
  save.wardrobe.slots.head = 'part-test';
  const text = repo.exportText(save);
  const imported = repo.importText(text, NOW);
  assert.equal(imported.ok, true);
  const loaded = repo.load(NOW);
  assert.equal(loaded.status, 'ok');
  if (loaded.status !== 'ok') return;
  assert.deepEqual(loaded.data, save);
  assert.equal(loaded.data.wallet.coins, 20);
  assert.equal(loaded.data.wallet.purchases[0].itemId, 'part-test');
  assert.equal(loaded.data.wardrobe.owned[0], 'part-test');
  assert.equal(loaded.data.wardrobe.slots.head, 'part-test');
});

test('损坏存档：保留原始文本，不用默认档覆盖', () => {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_KEY, '{broken json');
  const repo = new SaveRepository(storage);
  const loaded = repo.load(NOW);
  assert.equal(loaded.status, 'corrupt');
  if (loaded.status !== 'corrupt') return;
  assert.equal(loaded.reason, 'json');
  assert.equal(loaded.raw, '{broken json');
  assert.equal(storage.getItem(SAVE_KEY), '{broken json');
});

test('未知版本视为不兼容，不静默丢弃', () => {
  const parsed = parseSave({ ...v1Fixture(), version: 99 }, NOW);
  assert.equal(parsed.ok, false);
  if (parsed.ok) return;
  assert.equal(parsed.reason, 'version');
});

test('导入失败不覆盖已有存档', () => {
  const storage = new MemoryStorage();
  const repo = new SaveRepository(storage);
  const save = freshSave();
  repo.write(save, NOW);
  const before = storage.getItem(SAVE_KEY);
  const result = repo.importText('{"version":3,"name":1}', NOW);
  assert.equal(result.ok, false);
  assert.equal(storage.getItem(SAVE_KEY), before);
});

test('每天一份备份，最多保留 3 天', () => {
  const storage = new MemoryStorage();
  const repo = new SaveRepository(storage);
  const save = freshSave();
  repo.write(save, NOW);
  repo.write(save, NOW + 1);
  assert.equal(repo.listBackups().length, 1);
  for (let day = 1; day <= 4; day += 1) {
    const next = { ...save, dayKey: `2026-12-${18 + day}` };
    repo.write(next, NOW + day * 86400_000);
  }
  const backups = repo.listBackups();
  assert.equal(backups.length, 3);
  assert.deepEqual(
    backups.map((b) => b.dayKey),
    ['2026-12-20', '2026-12-21', '2026-12-22']
  );
});

test('清档同时清理 V1 档与备份', () => {
  const storage = new MemoryStorage();
  storage.setItem(V1_SAVE_KEY, JSON.stringify(v1Fixture()));
  const repo = new SaveRepository(storage);
  const loaded = repo.load(NOW);
  assert.equal(loaded.status, 'ok');
  if (loaded.status !== 'ok') return;
  repo.write(loaded.data, NOW);
  assert.equal(storage.has(BACKUP_KEY), true);
  repo.clear();
  assert.equal(storage.has(SAVE_KEY), false);
  assert.equal(storage.has(V1_SAVE_KEY), false);
  assert.equal(storage.has(BACKUP_KEY), false);
});

test('从备份恢复：写回当前档', () => {
  const storage = new MemoryStorage();
  const repo = new SaveRepository(storage);
  const save = freshSave();
  repo.write(save, NOW);
  const restored = repo.restoreBackup(0, NOW + 1000);
  assert.notEqual(restored, null);
  const loaded = repo.load(NOW + 1000);
  assert.equal(loaded.status, 'ok');
});

test('存储不可用时不崩溃', () => {
  const repo = new SaveRepository(null);
  assert.equal(repo.load(NOW).status, 'unavailable');
  assert.equal(repo.write(freshSave(), NOW), false);
  assert.deepEqual(repo.listBackups(), []);
  repo.scheduleWrite(freshSave(), NOW);
  assert.equal(repo.flush(NOW), false);
});

test('超过 512KB 的存档文本拒绝解析', () => {
  const parsed = parseSaveText('x'.repeat(512 * 1024 + 1), NOW);
  assert.equal(parsed.ok, false);
  if (parsed.ok) return;
  assert.match(parsed.detail, /512KB/);
});
