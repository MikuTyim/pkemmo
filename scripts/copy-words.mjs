/**
 * 玩家可见文案词表与扫描源：copy-scan（pnpm check）与 g8-copy（pnpm gates）共用。
 * 本文件是词表的唯一来源；其它脚本禁止再声明第二份 BANNED / BANNED_PATTERNS / COPY_SOURCES。
 *
 * 口径：
 * - 只扫玩家可能看到的字符串字面量；注释先剔除。
 * - COPY_EXEMPT 是逐条登记的例外（来源 + 禁词 + 原文），必须写明理由；
 *   若登记的原文已不存在，扫描会判「豁免失效」，防止豁免无限期残留。
 * - 默认命中即失败；`--warn` 仅用于上线前预扫，退出码 0。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const BANNED = [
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

export const BANNED_PATTERNS = [/收集\s*\d+\s*只/];

/** 扫描源：按玩家可见范围切片，避免把类型名、id、内部字段当成文案 */
export const COPY_SOURCES = [
  { id: 'src/core/strings.ts', file: 'src/core/strings.ts' },
  { id: 'src/core/beastArrival.ts', file: 'src/core/beastArrival.ts' },
  { id: 'src/data/roster.ts', file: 'src/data/roster.ts' },
  { id: 'src/data/observations.ts', file: 'src/data/observations.ts' },
  { id: 'src/data/wardrobe.ts', file: 'src/data/wardrobe.ts' },
  {
    id: 'src/data/content.ts#visitors',
    file: 'src/data/content.ts',
    start: 'export const VISITOR_CATALOG',
    end: 'export const FURNITURE_CATALOG',
  },
  {
    id: 'src/data/content.ts#furniture',
    file: 'src/data/content.ts',
    start: 'export const FURNITURE_CATALOG',
    end: 'export const RECIPE_CATALOG',
  },
  {
    id: 'src/data/content.ts#recipes',
    file: 'src/data/content.ts',
    start: 'export const RECIPE_CATALOG',
    end: 'export const JOURNAL_CATALOG',
  },
  {
    id: 'src/data/content.ts#journal',
    file: 'src/data/content.ts',
    start: 'export const JOURNAL_CATALOG',
    end: 'export const ACHIEVEMENT_CATALOG',
  },
  {
    id: 'src/data/content.ts#achievements',
    file: 'src/data/content.ts',
    start: 'export const ACHIEVEMENT_CATALOG',
    end: 'export const DIALOGUE_CATALOG',
  },
  {
    id: 'src/data/content.ts#dialogue',
    file: 'src/data/content.ts',
    start: 'export const DIALOGUE_CATALOG',
    end: 'export const DAILY_GOAL_CATALOG',
  },
  {
    id: 'src/data/content.ts#dailyGoals',
    file: 'src/data/content.ts',
    start: 'export const DAILY_GOAL_CATALOG',
    end: 'export const CONSUMABLE_CATALOG',
  },
  {
    id: 'src/data/content.ts#mementos',
    file: 'src/data/content.ts',
    start: 'export const MEMENTO_CATALOG',
  },
];

/**
 * P-11 存量处置（R4 §2.3 P-11）：
 * - 「料理」在食谱链路 4 处均为内部动作标记或解锁备注，玩家可见正文（描述/反应/正文）不含该词；
 *   P-11 决定豁免并写明理由，不做全表改名。
 * - `P1`×2 已改为内部标记「（内部）」，不进入本表。
 */
export const COPY_EXEMPT = [
  {
    source: 'src/data/content.ts#recipes',
    token: '料理',
    literal: '初始即可料理',
    reason: 'P-11：食谱解锁备注（unlock.note）是内部说明，不是玩家可见正文',
  },
  {
    source: 'src/data/content.ts#journal',
    token: '料理',
    literal: '料理成功',
    reason: 'P-11：手帐触发标记（trigger）是内部动作名，界面显示 text 不含禁词',
  },
  {
    source: 'src/data/content.ts#dialogue',
    token: '料理',
    literal: '料理前',
    reason: 'P-11：台词触发标记（trigger）是内部动作名，界面显示 text 不含禁词',
  },
  {
    source: 'src/data/content.ts#dialogue',
    token: '料理',
    literal: '料理后',
    reason: 'P-11：台词触发标记（trigger）是内部动作名，界面显示 text 不含禁词',
  },
];

function read(rel) {
  return readFileSync(resolve(ROOT, rel), 'utf8');
}

function sliceBetween(text, startToken, endToken) {
  if (!startToken) return text;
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

/**
 * 执行一次全量扫描。
 * @returns {{ hits: Array<{source:string, token:string, literal:string}>, exemptUsed: string[], staleExemptions: string[] }}
 */
export function scanCopy() {
  const cache = new Map();
  const hits = [];
  const used = new Set();

  for (const source of COPY_SOURCES) {
    let raw = cache.get(source.file);
    if (raw === undefined) {
      raw = read(source.file);
      cache.set(source.file, raw);
    }
    const text = stripComments(sliceBetween(raw, source.start, source.end));
    for (const literal of stringLiterals(text)) {
      for (const token of BANNED) {
        if (!literal.includes(token)) continue;
        const exempt = COPY_EXEMPT.find(
          (item) => item.source === source.id && item.token === token && item.literal === literal
        );
        if (exempt) {
          used.add(`${exempt.source}|${exempt.token}|${exempt.literal}`);
          continue;
        }
        hits.push({ source: source.id, token, literal });
      }
      for (const pattern of BANNED_PATTERNS) {
        if (!pattern.test(literal)) continue;
        const exempt = COPY_EXEMPT.find(
          (item) => item.source === source.id && item.token === String(pattern) && item.literal === literal
        );
        if (exempt) {
          used.add(`${exempt.source}|${exempt.token}|${exempt.literal}`);
          continue;
        }
        hits.push({ source: source.id, token: String(pattern), literal });
      }
    }
  }

  const staleExemptions = COPY_EXEMPT.filter(
    (item) => !used.has(`${item.source}|${item.token}|${item.literal}`)
  ).map((item) => `${item.source} [${item.token}] ${item.literal}`);

  return { hits, exemptUsed: [...used], staleExemptions };
}
