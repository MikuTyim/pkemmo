#!/usr/bin/env node
/**
 * g7-net · 0 请求静态断言（V3.1-R3 §3.2）
 *
 * 扫描：
 *   --src   src/**\/*.ts + index.html + src/style.css（去注释）
 *   --dist  dist-single/index.html（单文件产物）
 *
 * 命中即 fail：fetch()、XMLHttpRequest、WebSocket、EventSource、sendBeacon、
 * new Worker、@import、fonts.googleapis／gstatic、外链 http(s)、协议相对 //host、
 * <img src=>／<link href=>／srcset=（data:/blob: 除外）、动态 import 外链、CSS url() 外链。
 * 白名单（写死并注明理由）：data:、blob:、http://www.w3.org/2000/svg（inline SVG 命名空间）。
 *
 * 用法：
 *   node scripts/gates/g7-net.mjs --src
 *   node scripts/gates/g7-net.mjs --dist
 *   node scripts/gates/g7-net.mjs --dist --artifact <path>   复算指定单文件
 *   node scripts/gates/g7-net.mjs --self-test   四类漏网词自测
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');

const SVG_NS = 'http://www.w3.org/2000/svg';

const CODE_RULES = [
  { kind: 'fetch', re: /\bfetch\s*\(/g },
  { kind: 'XMLHttpRequest', re: /XMLHttpRequest/g },
  { kind: 'WebSocket', re: /\bnew\s+WebSocket\b|\bWebSocket\s*\(/g },
  { kind: 'EventSource', re: /\bEventSource\b/g },
  { kind: 'sendBeacon', re: /\bsendBeacon\b/g },
  { kind: 'Worker', re: /\bnew\s+Worker\b/g },
  { kind: '@import', re: /@import\b/g },
  { kind: 'fonts.googleapis', re: /fonts\.googleapis/g },
  { kind: 'fonts.gstatic', re: /fonts\.gstatic/g },
  { kind: 'srcset', re: /\bsrcset\s*=/gi },
  { kind: 'dynamic-import-url', re: /\bimport\s*\(\s*['"`]?(?:https?:)?\/\//g },
  { kind: 'css-url', re: /\burl\(\s*['"]?(?:https?:)?\/\//g },
];

const TAG_RULES = [
  { kind: 'img-src', re: /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, attr: 1 },
  { kind: 'link-href', re: /<link\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, attr: 1 },
];

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
}

function snippetOf(text, index) {
  return text.slice(index, index + 80).replace(/\s+/g, ' ').trim();
}

/**
 * 轻量词法：剔除注释，保留字符串字面量。
 * 注释里的 //host 不算命中；字符串里的 "//cdn" 必须能抓到。
 */
function tokenize(text) {
  const literals = [];
  let code = '';
  let i = 0;
  let lineComment = false;
  let blockComment = false;

  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (lineComment) {
      if (ch === '\n') {
        lineComment = false;
        code += '\n';
      }
      i += 1;
      continue;
    }
    if (blockComment) {
      if (ch === '*' && next === '/') {
        blockComment = false;
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      lineComment = true;
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      blockComment = true;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      const start = i;
      let value = '';
      let j = i + 1;
      while (j < text.length) {
        const current = text[j];
        if (current === '\\') {
          value += text[j + 1] ?? '';
          j += 2;
          continue;
        }
        if (current === quote) {
          j += 1;
          break;
        }
        value += current;
        j += 1;
      }
      literals.push({ value, index: start });
      code += text.slice(start, j);
      i = j;
      continue;
    }
    code += ch;
    i += 1;
  }

  return { code, literals };
}

/**
 * 扫描一段文本。
 * @returns {Array<{ kind: string, line: number, snippet: string }>}
 */
export function scanText(text) {
  const hits = [];
  const { code, literals } = tokenize(text);

  for (const rule of CODE_RULES) {
    for (const match of code.matchAll(rule.re)) {
      hits.push({ kind: rule.kind, line: lineOf(code, match.index ?? 0), snippet: snippetOf(code, match.index ?? 0) });
    }
  }

  for (const rule of TAG_RULES) {
    for (const match of code.matchAll(rule.re)) {
      const value = (match[1] ?? match[2] ?? match[3] ?? '').trim().toLowerCase();
      if (value.startsWith('data:') || value.startsWith('blob:')) continue;
      hits.push({ kind: rule.kind, line: lineOf(code, match.index ?? 0), snippet: snippetOf(code, match.index ?? 0) });
    }
  }

  for (const literal of literals) {
    const value = literal.value;
    if (value.startsWith('data:') || value.startsWith('blob:')) continue;
    const rest = value.split(SVG_NS).join('');
    if (/https?:\/\//i.test(rest) || /^\/\/[^\s]/i.test(rest.trim())) {
      hits.push({
        kind: 'external-url',
        line: lineOf(code, literal.index),
        snippet: value.slice(0, 80),
      });
    }
  }

  return hits;
}

function walkTs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walkTs(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

function srcFiles() {
  return [join(ROOT, 'index.html'), join(ROOT, 'src/style.css'), ...walkTs(join(ROOT, 'src'))];
}

function run(mode) {
  const artifactArg = process.argv.indexOf('--artifact');
  const distArtifact =
    artifactArg >= 0 ? resolve(ROOT, process.argv[artifactArg + 1]) : join(ROOT, 'dist-single/index.html');
  const files = mode === 'dist' ? [distArtifact] : srcFiles();
  const allHits = [];
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      console.error(`[FAIL] g7-net --${mode}：读不到 ${relative(ROOT, file)}`);
      process.exit(mode === 'dist' ? 2 : 1);
    }
    const hits = scanText(text);
    for (const hit of hits) allHits.push({ file: relative(ROOT, file), ...hit });
  }

  if (allHits.length === 0) {
    console.log(`[PASS] g7-net --${mode}：${files.length} 个文件，0 请求命中`);
    return 0;
  }
  console.error(`[FAIL] g7-net --${mode}：${allHits.length} 处命中`);
  for (const hit of allHits) console.error(`  ${hit.file}:${hit.line}  [${hit.kind}]  ${hit.snippet}`);
  return 1;
}

function selfTest() {
  const evil = [
    "fetch('/api/data');",
    "const worker = new Worker('worker.js');",
    '@import url("https://fonts.googleapis.com/css2?family=X");',
    "const lazy = import('//cdn.example.com/chunk.js');",
    '<script src="//evil.example.com/a.js"></script>',
    'const url = "https://api.example.com/v1";',
  ].join('\n');
  const benign = [
    '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'%3E%3C/svg%3E" />',
    "const ns = 'http://www.w3.org/2000/svg';",
    "const blob = 'blob:https://example.invalid/abc';",
    'const color = "currentColor";',
  ].join('\n');

  const evilKinds = new Set(scanText(evil).map((hit) => hit.kind));
  const required = ['fetch', 'Worker', '@import', 'dynamic-import-url', 'external-url'];
  const benignHits = scanText(benign);
  const cases = [
    { name: '四类漏网：协议相对 / 动态 import / Worker / @import', okay: required.every((kind) => evilKinds.has(kind)), detail: [...evilKinds].join(',') },
    { name: 'data: / blob: / SVG 命名空间白名单', okay: benignHits.length === 0, detail: benignHits.map((hit) => `${hit.kind}:${hit.snippet}`).join(' | ') || '0 命中' },
  ];
  for (const item of cases) console.log(`  [${item.okay ? 'PASS' : 'FAIL'}] ${item.name} — ${item.detail}`);
  const failed = cases.filter((item) => !item.okay);
  console.log(`\n自测 ${cases.length - failed.length}/${cases.length} 通过`);
  return failed.length === 0 ? 0 : 1;
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) process.exit(selfTest());
process.exit(run(argv.includes('--dist') ? 'dist' : 'src'));
