#!/usr/bin/env node
/**
 * P09-COPY-01 文案扫描门禁：玩家可见文本不得出现版本标记、内部阈值与技术词。
 * 扫描范围只含本版对玩家开放的文案：strings.ts、名册、装扮，以及内容表中的访客/成就/纪念。
 * 用法：node scripts/copy-scan.mjs（有命中时退出码 1）
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const BANNED = [
  'P1',
  'P2',
  'TBD',
  '测试',
  '24 件',
  '五卡',
  '料理',
  '冒险带回',
  '亲密度',
  '8/8',
  '0/12',
  '0/20',
  '校验',
  'JSON',
  '尚未相遇',
  // S3 / B-A-003：A-1 准出前必须清零的存量词（与 A1-CNT-04 词表同源）
  '失败',
  '稀有',
  '明信片',
  '错过',
  '来不及',
  '没了',
  '捕捉',
  '概率',
  '联机',
  '好友',
  '串门',
  '排行榜',
];

const BANNED_PATTERNS = [/收集\s*\d+\s*只/];

function read(rel) {
  return readFileSync(resolve(ROOT, rel), 'utf8');
}

function sliceBetween(text, startToken, endToken) {
  const start = text.indexOf(startToken);
  if (start < 0) return '';
  const end = endToken ? text.indexOf(endToken, start + startToken.length) : -1;
  return end < 0 ? text.slice(start) : text.slice(start, end);
}

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function stringLiterals(text) {
  const out = [];
  const re = /(['"])((?:\\.|(?!\1)[^\\\n])*)\1/g;
  let match;
  while ((match = re.exec(text)) !== null) out.push(match[2]);
  return out;
}

const content = read('src/data/content.ts');
const sources = [
  ['src/core/strings.ts', stripComments(read('src/core/strings.ts'))],
  ['src/core/beastArrival.ts', stripComments(read('src/core/beastArrival.ts'))],
  ['src/data/roster.ts', stripComments(read('src/data/roster.ts'))],
  ['src/data/observations.ts', stripComments(read('src/data/observations.ts'))],
  ['src/data/wardrobe.ts', stripComments(read('src/data/wardrobe.ts'))],
  [
    'src/data/content.ts#visitors',
    stripComments(sliceBetween(content, 'export const VISITOR_CATALOG', 'export const FURNITURE_CATALOG')),
  ],
  [
    'src/data/content.ts#achievements',
    stripComments(sliceBetween(content, 'export const ACHIEVEMENT_CATALOG', 'export const DIALOGUE_CATALOG')),
  ],
  [
    'src/data/content.ts#mementos',
    stripComments(sliceBetween(content, 'export const MEMENTO_CATALOG', 'export const FURNITURE_CATALOG')),
  ],
];

const hits = [];
for (const [file, text] of sources) {
  for (const literal of stringLiterals(text)) {
    for (const token of BANNED) {
      if (literal.includes(token)) hits.push({ file, token, literal });
    }
    for (const pattern of BANNED_PATTERNS) {
      if (pattern.test(literal)) hits.push({ file, token: String(pattern), literal });
    }
  }
}

if (hits.length === 0) {
  console.log('copy-scan: 0 命中');
  process.exit(0);
}
console.error(`copy-scan: ${hits.length} 处命中`);
for (const hit of hits) {
  console.error(`  ${hit.file}  [${hit.token}]  ${hit.literal}`);
}
process.exit(1);
