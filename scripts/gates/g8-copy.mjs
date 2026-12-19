#!/usr/bin/env node
/**
 * G8 · 文案扫描门禁（扩源版）
 * 判定：
 *   ①扩源已生效：台词、手帐、每日目标、家具表、食谱进入 COPY_SOURCES；
 *   ②词表单一来源：copy-scan 与 g8-copy 都只从 scripts/copy-words.mjs 取词，不允许第二份 BANNED；
 *   ③0 命中，且 P-11 登记的 4 处豁免全部仍然有效（失效即说明文案已改，需同步删豁免）。
 * 退出码：0 = 关闭，1 = 未关闭。
 */
import { COPY_EXEMPT, COPY_SOURCES, scanCopy } from '../copy-words.mjs';
import { read, report } from './_util.mjs';

const r = report();

const REQUIRED_SOURCES = [
  'src/data/content.ts#dialogue',
  'src/data/content.ts#journal',
  'src/data/content.ts#dailyGoals',
  'src/data/content.ts#furniture',
  'src/data/content.ts#recipes',
];
const sourceIds = new Set(COPY_SOURCES.map((item) => item.id));
const missing = REQUIRED_SOURCES.filter((id) => !sourceIds.has(id));
r.check(
  'G8-①',
  '扩源覆盖台词／手帐／每日目标／家具表／食谱',
  missing.length === 0,
  missing.length === 0 ? `${COPY_SOURCES.length} 个扫描源` : `缺少 ${missing.join('、')}`
);

const copyScan = read('scripts/copy-scan.mjs');
const g8Self = read('scripts/gates/g8-copy.mjs');
const singleSource =
  !/export\s+const\s+BANNED\s*=/.test(copyScan) &&
  !/export\s+const\s+BANNED\s*=/.test(g8Self) &&
  /from '\.\/copy-words\.mjs'/.test(copyScan) &&
  /from '\.\.\/copy-words\.mjs'/.test(g8Self);
r.check('G8-②', '词表单一来源（copy-words.mjs），无第二份 BANNED', singleSource);

const { hits, exemptUsed, staleExemptions } = scanCopy();
r.check(
  'G8-③',
  '0 命中（含新扫描源）',
  hits.length === 0,
  hits.length === 0 ? '' : hits.map((hit) => `${hit.source}[${hit.token}]${hit.literal}`).join('；')
);
r.check(
  'G8-④',
  `P-11 豁免 ${COPY_EXEMPT.length} 处全部有效`,
  staleExemptions.length === 0 && exemptUsed.length === COPY_EXEMPT.length,
  staleExemptions.length === 0 ? `生效 ${exemptUsed.length}/${COPY_EXEMPT.length}` : `失效：${staleExemptions.join('、')}`
);

const failed = r.done('G8 词表与豁免登记见 scripts/copy-words.mjs');
process.exit(failed > 0 ? 1 : 0);
