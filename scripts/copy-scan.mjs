#!/usr/bin/env node
/**
 * P09-COPY-01 文案扫描门禁：玩家可见文本不得出现版本标记、内部阈值与技术词。
 * 词表与扫描源唯一来源：scripts/copy-words.mjs（与 g8-copy 共用）。
 *
 * 用法：
 *   node scripts/copy-scan.mjs          命中即失败（exit 1）
 *   node scripts/copy-scan.mjs --warn   预扫模式，命中只告警（exit 0）
 */
import { COPY_EXEMPT, scanCopy } from './copy-words.mjs';

const warnOnly = process.argv.includes('--warn');
const { hits, exemptUsed, staleExemptions } = scanCopy();

if (hits.length === 0 && staleExemptions.length === 0) {
  console.log(`copy-scan: 0 命中（豁免 ${exemptUsed.length}/${COPY_EXEMPT.length} 处，P-11 已登记）`);
  process.exit(0);
}

if (hits.length === 0) {
  console.error(`copy-scan: 0 命中但豁免失效 ${staleExemptions.length} 处：${staleExemptions.join('、')}`);
  process.exit(1);
}

const lines = [`copy-scan: ${hits.length} 处命中${warnOnly ? '（warn 模式）' : ''}`];
for (const hit of hits) {
  lines.push(`  ${hit.source}  [${hit.token}]  ${hit.literal}`);
}
if (staleExemptions.length > 0) {
  lines.push(`豁免失效 ${staleExemptions.length} 处：${staleExemptions.join('、')}`);
}
if (warnOnly) {
  console.warn(lines.join('\n'));
  process.exit(0);
}
console.error(lines.join('\n'));
process.exit(1);
