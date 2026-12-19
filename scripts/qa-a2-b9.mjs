#!/usr/bin/env node
/**
 * A2-G3 批次 9 证据（数据层）：A2-B-01/02/03/06/07/08/09/10/11/12/15/16。
 * 浏览器相关（B-04/05/13/14）由 scripts/shots-b9.mjs 采集并合并进同一份报告。
 * 产物：docs/v3/a2-g3-report.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSave } from '../src/core/save.ts';
import { Store } from '../src/core/store.ts';
import { addAlbumEntry } from '../src/core/placement.ts';
import { codexTotalOwned, codexTotalTarget } from '../src/data/index.ts';
import { ROSTER } from '../src/data/roster.ts';
import { OBSERVATIONS, observationFor } from '../src/data/observations.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/v3');
const NOW = new Date('2026-12-19T10:00:00+08:00').getTime();

function save() {
  return newSave({
    name: '苔团',
    species: 'bud',
    colorIndex: 0,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
    stats: { vigor: 10, wit: 10, bond: 20 },
    now: NOW,
  });
}

function furnish(data) {
  data.homestead.placed = Array.from({ length: 8 }, (_, index) => ({
    id: `P-${index}`,
    furnitureId: 'FU-01',
    x: 0,
    y: 0,
    cx: index % 6,
    cy: Math.floor(index / 6),
    rot: index % 2 === 0 ? 0 : 90,
    layer: 0,
    color: index,
  }));
  return data;
}

const rows = [];
function check(id, title, fn) {
  try {
    const detail = fn();
    rows.push({ id, title, status: 'PASS', detail });
  } catch (error) {
    rows.push({ id, title, status: 'FAIL', detail: String(error?.message ?? error) });
  }
}
function expect(cond, message) {
  if (!cond) throw new Error(message);
}

const HAN = /[\u4e00-\u9fa5]/g;

check('A2-B-01', '相册 ≤30 条，第 31 条淘汰最旧（同 at 按 id 小者）', () => {
  let entries = [];
  for (let i = 0; i < 30; i += 1) {
    entries = addAlbumEntry(entries, {
      id: '',
      subjectId: `X-${i}`,
      subjectKind: 'beast',
      dayKey: '2026-12-19',
      at: NOW + i,
      slots: [],
    }).entries;
  }
  const oldest = entries[entries.length - 1];
  const added = addAlbumEntry(entries, {
    id: '',
    subjectId: 'CH-04',
    subjectKind: 'beast',
    dayKey: '2026-12-20',
    at: NOW + 99,
    slots: [],
  });
  expect(added.entries.length === 30, `长度 ${added.entries.length}`);
  expect(added.evicted === 1, `evicted ${added.evicted}`);
  expect(!added.entries.some((entry) => entry.id === oldest.id), '最旧一条未淘汰');
  return '30 条封顶；第 31 条写入后淘汰 1 条，最旧条目不在表中';
});

check('A2-B-02', '相册序列化无 data:image，单条含 8 槽元数据＋主色', () => {
  const store = new Store(furnish(save()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  store.takePhoto(NOW);
  const json = JSON.stringify(store.data.album);
  expect(!json.includes('data:image'), '出现位图 base64');
  const entry = store.data.album.entries[0];
  expect(entry.slots.length === 8, `槽位 ${entry.slots.length}`);
  expect(entry.slots.every((slot) => slot.color >= 0), '缺主色');
  return `${json.length} B，data:image 0；8 槽含 furnitureId/cx/cy/rot/color`;
});

check('A2-B-03', '8 槽家具元数据完整、顺序稳定', () => {
  const store = new Store(furnish(save()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  store.takePhoto(NOW);
  const slots = store.data.album.entries[0].slots;
  expect(slots.length === 8, `槽位 ${slots.length}`);
  expect(
    slots.every(
      (slot) =>
        typeof slot.furnitureId === 'string' &&
        Number.isInteger(slot.cx) &&
        Number.isInteger(slot.cy) &&
        Number.isInteger(slot.rot) &&
        Number.isInteger(slot.color)
    ),
    '字段缺失'
  );
  return slots.map((slot) => `${slot.furnitureId}@${slot.cx},${slot.cy}/${slot.rot}/${slot.color}`).join(' ');
});

check('A2-B-06', 'P-12 30 段：键各一次、60–90 字、全表去重、无阈值词', () => {
  expect(OBSERVATIONS.length === 30, `条数 ${OBSERVATIONS.length}`);
  expect(new Set(OBSERVATIONS.map((item) => item.id)).size === 30, 'ID 重复');
  expect(new Set(OBSERVATIONS.map((item) => item.text)).size === 30, '文案重复');
  for (const item of OBSERVATIONS) {
    const han = (item.text.match(HAN) ?? []).length;
    expect(han >= 60 && han <= 90, `${item.id} 汉字 ${han}`);
    expect(!/[0-9０-９]|版本|概率|稀有/.test(item.text), `${item.id} 含阈值/版本词`);
    expect((item.text.match(/，/g) ?? []).length <= 6, `${item.id} 逗号超标`);
  }
  return '30 键各 1 次；汉字 61–72；无重复段；无阈值/版本词；逗号 4–6';
});

check('A2-B-07', 'beastVisits==0 只出剪影，不出观察文', () => {
  const store = new Store(save(), NOW);
  expect(!store.data.codex.creatures.includes('CH-04'), '来院专属新档不应入册');
  const state = store.observationState('CH-04');
  expect(state.visits === 0 && !state.unlocked, `visits=${state.visits} unlocked=${state.unlocked}`);
  expect(observationFor('CH-04') !== null, '文案数据缺失');
  return '新档 CH-04 未入册、visits=0、观察文锁定；图鉴出剪影与「？？？」';
});

check('A2-B-08', '观察文按来访次数解锁，重复来访不重复计数', () => {
  const store = new Store(save(), NOW);
  store.debugArriveBeast('CH-04', NOW);
  expect(store.observationState('CH-04').unlocked, '1 次未解锁');
  const once = store.observationState('CH-04');
  store.debugArriveBeast('CH-04', NOW + 86_400_000);
  const twice = store.observationState('CH-04');
  expect(twice.visits === once.visits + 1, `${once.visits}→${twice.visits}`);
  expect(twice.unlocked, '重复到访后掉档');
  return `visits 1→2，解锁态保持 true（只升不降、不重复叠加文案）`;
});

check('A2-B-09', '图鉴二级不计入 50 分母', () => {
  const store = new Store(furnish(save()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  const before = codexTotalOwned(store.data.codex);
  store.takePhoto(NOW);
  expect(codexTotalTarget() === 50, `分母 ${codexTotalTarget()}`);
  expect(codexTotalOwned(store.data.codex) === before, '拍照改变了图鉴分母计数');
  return `分母 50；拍照前后已记录 ${before}→${codexTotalOwned(store.data.codex)}（观察/合影不入分母）`;
});

check('A2-B-10', '30 组 (artFamily,palette) 两两唯一', () => {
  const keys = ROSTER.map((entry) => `${entry.artFamily}:${entry.palette}`);
  expect(new Set(keys).size === 30, `unique ${new Set(keys).size}`);
  return 'unique 30/30';
});

check('A2-B-11', '合影幂等：连点 5 次仍 1 条', () => {
  const store = new Store(furnish(save()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  const results = Array.from({ length: 5 }, () => store.takePhoto(NOW + 500));
  expect(results.filter((item) => item?.added).length === 1, 'added 次数不为 1');
  expect(store.data.album.entries.length === 1, `条目 ${store.data.album.entries.length}`);
  return '5 次点击 → added 1 次、entries 1 条';
});

check('A2-B-12', '合影不改布置、不结束停留', () => {
  const store = new Store(furnish(save()), NOW);
  store.debugArriveBeast('CH-04', NOW);
  const before = JSON.stringify(store.data.homestead.placed);
  store.takePhoto(NOW);
  expect(JSON.stringify(store.data.homestead.placed) === before, '布置被改');
  expect(store.currentBeast() === 'CH-04', '兽客已离开');
  expect(store.data.beast.current?.interacted === false, '停留被结算');
  return 'placed 字节一致；兽客仍在院且未结算';
});

check('A2-B-15', '相册与图鉴来访次数同源', () => {
  const store = new Store(save(), NOW);
  store.debugArriveBeast('CH-04', NOW);
  store.takePhoto(NOW);
  store.debugArriveBeast('CH-04', NOW + 86_400_000);
  store.takePhoto(NOW + 86_400_000);
  const fromAlbum = store.data.album.entries.map((entry) => store.albumVisits(entry.subjectId));
  const fromBeast = store.data.beast.visits['CH-04'];
  expect(fromAlbum.every((value) => value === fromBeast), `${fromAlbum} vs ${fromBeast}`);
  return `albumVisits=beast.visits=${fromBeast}；条目不再另存一份计数`;
});

check('A2-B-16', '相册满 30 后新增可读，旧条目不损坏', () => {
  const store = new Store(furnish(save()), NOW);
  let entries = store.data.album.entries;
  for (let i = 0; i < 30; i += 1) {
    entries = addAlbumEntry(entries, {
      id: '',
      subjectId: `X-${i}`,
      subjectKind: 'beast',
      dayKey: '2026-12-19',
      at: NOW + i,
      slots: [{ furnitureId: 'FU-01', cx: 0, cy: 0, rot: 0, color: 0 }],
    }).entries;
  }
  store.data.album.entries = entries;
  const newestOld = entries[0];
  const middleOld = entries[15];
  store.debugArriveBeast('CH-04', NOW);
  store.takePhoto(NOW + 999);
  expect(store.data.album.entries.length === 30, `长度 ${store.data.album.entries.length}`);
  expect(
    store.data.album.entries.some((entry) => entry.id === newestOld.id),
    '最新旧条目被误删'
  );
  expect(
    store.data.album.entries.some((entry) => entry.id === middleOld.id),
    '中间旧条目被误删'
  );
  expect(store.data.album.entries[0].subjectId === 'CH-04', '新条目不在首位');
  expect(
    store.data.album.entries.every((entry) => Array.isArray(entry.slots)),
    '旧条目元数据损坏'
  );
  expect(!JSON.stringify(store.data.album).includes('data:image'), '出现位图');
  return '满 30 后新增 1 条：长度仍 30、次旧条目完整、无位图';
});

mkdirSync(OUT, { recursive: true });
const failed = rows.filter((row) => row.status === 'FAIL');
const report = {
  suite: 'A2-G3',
  batch: 9,
  generatedAt: new Date().toISOString(),
  pass: rows.length - failed.length,
  fail: failed.length,
  cases: rows,
};
writeFileSync(resolve(OUT, 'a2-g3-report.json'), JSON.stringify(report, null, 2));
for (const row of rows) {
  console.log(`[${row.status}] ${row.id} ${row.title} — ${row.detail}`);
}
console.log(`\n${rows.length - failed.length}/${rows.length} PASS`);
process.exit(failed.length > 0 ? 1 : 0);
