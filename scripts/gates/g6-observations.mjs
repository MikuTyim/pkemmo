#!/usr/bin/env node
/**
 * G6 · P-12 观察笔记入库门禁（批次 9）
 *
 * 判定依据：`v3-design/P-12-observations.md` §3 P12-01～08。
 * 只校验数据文件本身，不依赖 UI；逐项输出 PASS/FAIL 与明细。
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { ROOT, report } from './_util.mjs';

const r = report();

const { OBSERVATIONS, observationFor, observationUnlocked, OBSERVATION_UNLOCK_VISITS } =
  await import(pathToFileURL(resolve(ROOT, 'src/data/observations.ts')).href);
const { ROSTER } = await import(pathToFileURL(resolve(ROOT, 'src/data/roster.ts')).href);

const HAN = /[\u4e00-\u9fa5]/g;

/** P-08 修订稿 §2 性格关键词（独立抄录，避免与被测数据同源） */
const P08_PERSONALITY = {
  'CH-01': '慢热·好奇',
  'CH-02': '安静·独立',
  'CH-03': '活泼·好奇',
  'CH-04': '安静·黏人',
  'CH-05': '安静·黏人',
  'CH-06': '谨慎·好奇',
  'CH-07': '活泼·黏人',
  'CH-08': '安静·谨慎',
  'CH-09': '安静·独立',
  'CH-10': '谨慎·黏人',
  'CH-11': '活泼·黏人',
  'CH-12': '安静·黏人',
  'CH-13': '活泼·好奇',
  'CH-14': '黏人·胆怯',
  'CH-15': '活泼·好奇',
  'CH-16': '热情·护短',
  'CH-17': '热情·黏人',
  'CH-18': '安静·护短',
  'CH-19': '热情·黏人',
  'CH-20': '安静·独立',
  'CH-21': '轻灵·敏感',
  'CH-22': '轻灵·安静',
  'CH-23': '敏感·胆怯',
  'CH-24': '轻灵·好奇',
  'CH-25': '轻灵·黏人',
  'CH-26': '安静·夜行',
  'CH-27': '安静·黏人',
  'CH-28': '安静·护短',
  'CH-29': '安静·胆怯',
  'CH-30': '安静·独立',
};

/** P-12 §0 禁用列 + copy-scan 同源存量词 */
const BANNED = [
  '颜色',
  '换色',
  '配色',
  '染色',
  '稀有',
  '概率',
  '捕捉',
  '抽卡',
  '失败',
  '错过',
  '来不及',
  '明信片',
  '信箱',
  '联机',
  '没了',
  '亲密度',
  '排行榜',
  '好友',
  '串门',
];

const ids = OBSERVATIONS.map((item) => item.id);
const rosterIds = ROSTER.map((item) => item.id);
const rosterById = new Map(ROSTER.map((item) => [item.id, item]));

/* P12-01：30 个 ID 各一次，且与名册一致 */
r.check(
  'P12-01',
  '30 个 ID 各一次',
  OBSERVATIONS.length === 30 &&
    new Set(ids).size === 30 &&
    rosterIds.length === 30 &&
    rosterIds.every((id) => ids.includes(id)),
  `${OBSERVATIONS.length} 条 / unique ${new Set(ids).size}`
);

/* P12-02：每段 60–90 汉字 */
const hanRows = OBSERVATIONS.map((item) => ({
  id: item.id,
  count: (item.text.match(HAN) ?? []).length,
}));
const hanBad = hanRows.filter((row) => row.count < 60 || row.count > 90);
r.check(
  'P12-02',
  '每段 60–90 汉字（30/30）',
  hanBad.length === 0 && hanRows.length === 30,
  hanBad.length === 0
    ? `汉字 ${Math.min(...hanRows.map((row) => row.count))}–${Math.max(...hanRows.map((row) => row.count))}`
    : `越界 ${hanBad.map((row) => `${row.id}=${row.count}`).join('、')}`
);

/* P12-03：去空白总字符 ≤90 */
const totalRows = OBSERVATIONS.map((item) => ({
  id: item.id,
  count: Array.from(item.text.replace(/\s/g, '')).length,
}));
const totalBad = totalRows.filter((row) => row.count > 90);
r.check(
  'P12-03',
  '每段含标点总字符 ≤90（30/30）',
  totalBad.length === 0 && totalRows.length === 30,
  totalBad.length === 0
    ? `最长 ${Math.max(...totalRows.map((row) => row.count))}`
    : `越界 ${totalBad.map((row) => `${row.id}=${row.count}`).join('、')}`
);

/* P12-04：全表去重 */
r.check(
  'P12-04',
  '30 段两两不同',
  new Set(OBSERVATIONS.map((item) => item.text)).size === 30,
  `unique ${new Set(OBSERVATIONS.map((item) => item.text)).size}`
);

/* P12-05：动作锚点不重复 */
r.check(
  'P12-05',
  '动作锚点不重复',
  new Set(OBSERVATIONS.map((item) => item.anchor)).size === 30,
  `unique ${new Set(OBSERVATIONS.map((item) => item.anchor)).size}`
);

/* P12-06：禁用词 0 */
const bannedHits = [];
for (const item of OBSERVATIONS) {
  for (const token of BANNED) {
    if (item.text.includes(token) || item.anchor.includes(token)) {
      bannedHits.push(`${item.id}:${token}`);
    }
  }
}
r.check('P12-06', '禁用词命中 0', bannedHits.length === 0, bannedHits.join('、') || '0 命中');

/* P12-07：无数字与版本/概率词 */
const thresholdHits = OBSERVATIONS.filter((item) =>
  /[0-9０-９]|版本|概率|稀有|阈值|系数/.test(item.text)
).map((item) => item.id);
r.check('P12-07', '无阈值与版本词', thresholdHits.length === 0, thresholdHits.join('、') || '0 命中');

/* P12-08：族与性格对齐 P-08 修订稿 §1／§2 */
const alignBad = [];
for (const item of OBSERVATIONS) {
  const roster = rosterById.get(item.id);
  if (!roster) {
    alignBad.push(`${item.id}:名册缺失`);
    continue;
  }
  if (item.family !== roster.family) {
    alignBad.push(`${item.id}:族 ${item.family}≠${roster.family}`);
  }
  if (item.personality !== P08_PERSONALITY[item.id]) {
    alignBad.push(`${item.id}:性格 ${item.personality}≠${P08_PERSONALITY[item.id]}`);
  }
  if (item.name !== roster.name) {
    alignBad.push(`${item.id}:名 ${item.name}≠${roster.name}`);
  }
}
r.check('P12-08', '族／名／性格对齐 P-08 修订稿', alignBad.length === 0, alignBad.join('、') || '30/30');

/* P12-11：单段逗号 ≤6（V1.1 润色后 30/30） */
const commaRows = OBSERVATIONS.map((item) => ({
  id: item.id,
  count: (item.text.match(/，/g) ?? []).length,
}));
const commaBad = commaRows.filter((row) => row.count > 6);
r.check(
  'P12-11',
  '单段逗号 ≤6（30/30）',
  commaBad.length === 0 && commaRows.length === 30,
  commaBad.length === 0
    ? `逗号 ${Math.min(...commaRows.map((row) => row.count))}–${Math.max(...commaRows.map((row) => row.count))}`
    : `越界 ${commaBad.map((row) => `${row.id}=${row.count}`).join('、')}`
);

/* P12-12：beastVisits == 0 不显示；≥1 显示；重复到访不叠加（数据侧门槛） */
r.check(
  'P12-12',
  '观察文按到访解锁（0 不显示、≥1 显示、不叠加）',
  OBSERVATION_UNLOCK_VISITS === 1 &&
    !observationUnlocked(0) &&
    observationUnlocked(1) &&
    observationUnlocked(2) &&
    observationUnlocked(9) &&
    observationFor('CH-01')?.id === 'CH-01' &&
    observationFor('CH-99') === null,
  `threshold=${OBSERVATION_UNLOCK_VISITS}`
);

const failed = r.done('G6 属 A-2 批次 9：P12-01～08／11／12 全绿才允许接图鉴二级 UI');
process.exit(failed > 0 ? 1 : 0);
