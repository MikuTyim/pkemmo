#!/usr/bin/env node
/**
 * QA-A2 美术包静态校验（A2-A-01 / A2-A-04 / A2-A-05）
 * 用法：
 *   node v3-handoff/qa-a2/qa-a2-art.mjs \
 *     --dir /tmp/a2art/a2-identity-8 \
 *     --a1 /trae/shared/.../v3-art/a1-furniture-24 \
 *     --out qa-shots/v3a/a2-g4
 *
 * 说明：
 * - A2-A-02（6 族可指认）与 A2-A-03（叠图不打架）依赖批次 9 接入渲染，
 *   本脚本固定输出 BLOCKED，不做伪判定。
 * - 只做静态账与像素规格核对，不替代运行期截图。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const arg = (name, def = '') => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};

const DIR = resolve(arg('dir', ''));
const A1 = resolve(arg('a1', ''));
const OUT = resolve(arg('out', 'qa-shots/v3a/a2-g4'));
if (!DIR || !existsSync(DIR)) {
  console.error('缺少 --dir <解包后的 a2-identity-8 目录>');
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const results = [];
const record = (id, title, status, reason, detail = {}) => {
  results.push({ id, title, status, reason, detail });
  console.log(`[${status}] ${id} ${title} · ${reason}`);
};

const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

function pngSize(buf) {
  if (buf.length < 33 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
    alpha: buf[25] === 6 || buf[25] === 4 || buf.includes(Buffer.from('tRNS')),
  };
}

function webpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') {
    const w = 1 + (buf.readUIntLE(24, 3) & 0xffffff);
    const h = 1 + (buf.readUIntLE(27, 3) & 0xffffff);
    return { width: w, height: h };
  }
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) };
  }
  if (kind === 'VP8 ') {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

const man = JSON.parse(readFileSync(join(DIR, 'a2/manifest.a2-identity.json'), 'utf8'));
const counts = man.counts ?? {};
const newRows = [...(man.doorSigns ?? []), ...(man.emblems ?? [])];
const refRows = man.deliveredInA1 ?? [];

// A2-A-01 32 张账
{
  const miss = [];
  for (const r of newRows) {
    for (const key of ['file', 'webp']) {
      if (!r[key]) { miss.push(`${r.artId}:${key} 未登记`); continue; }
      if (!existsSync(join(DIR, r[key]))) miss.push(`${r[key]} 缺失`);
    }
  }
  const refMiss = [];
  if (!A1) refMiss.push('未提供 --a1，无法核对 24 条引用');
  else {
    for (const r of refRows) {
      if (!existsSync(join(A1, r.file))) refMiss.push(`${r.file} 缺失`);
      if (r.redraw !== false) refMiss.push(`${r.artId} redraw!=false`);
    }
  }
  const ids = new Set([...newRows.map((r) => r.artId), ...refRows.map((r) => r.artId)]);
  const ok =
    counts.new === 8 && counts.reusedA1 === 24 && counts.totalA2 === 32 &&
    counts.crown === 18 && counts.nameplate === 6 && counts.door === 2 && counts.emblem === 6 &&
    newRows.length === 8 && refRows.length === 24 && ids.size === 32 &&
    miss.length === 0 && refMiss.length === 0;
  record('A2-A-01', '32 张齐（8 新＋24 引用 A-1，redraw:false）', ok ? 'PASS' : 'FAIL',
    ok ? `8/8 新图在位，24/24 引用在位，artId 唯一 ${ids.size}` :
      `账=${JSON.stringify(counts)}；新图问题 ${miss.length}：${miss.slice(0, 4).join('；')}；引用问题 ${refMiss.length}：${refMiss.slice(0, 4).join('；')}`,
    { counts, newCount: newRows.length, refCount: refRows.length, uniqueIds: ids.size, miss, refMiss });
}

// A2-A-04 图集不重复
{
  const hashes = new Map();
  const dup = [];
  for (const r of newRows) {
    const p = join(DIR, r.file);
    if (!existsSync(p)) continue;
    const h = sha(p);
    if (hashes.has(h)) dup.push(`${r.artId} == ${hashes.get(h)}`);
    else hashes.set(h, r.artId);
  }
  const atlas = man.atlas?.file ? join(DIR, man.atlas.file) : '';
  let atlasInfo = null;
  if (atlas && existsSync(atlas)) {
    const buf = readFileSync(atlas);
    atlasInfo = { ...pngSize(buf), bytes: buf.length, hash: sha(atlas) };
    if (hashes.has(atlasInfo.hash)) dup.push(`atlas == ${hashes.get(atlasInfo.hash)}`);
    const cells = man.atlas.cells ?? {};
    const cellBad = Object.entries(cells).filter(([, c]) => c[0] + c[2] > atlasInfo.width || c[1] + c[3] > atlasInfo.height);
    if (cellBad.length) dup.push(`atlas 越界：${cellBad.map(([k]) => k).join('、')}`);
    if (Object.keys(cells).length !== 8) dup.push(`atlas cells=${Object.keys(cells).length}，期望 8`);
  }
  record('A2-A-04', '族徽/双客/图集无重复、图集槽位不越界', dup.length === 0 ? 'PASS' : 'FAIL',
    dup.length === 0 ? `8 张哈希互异；atlas ${atlasInfo?.width}×${atlasInfo?.height}，8 槽在框内` : dup.join('；'),
    { hashes: [...hashes.entries()].map(([h, id]) => ({ id, sha: h.slice(0, 12) })), atlasInfo });
}

// A2-A-05 尺寸/体积/透明通道
{
  const bad = [];
  const rows = [];
  for (const r of newRows) {
    const pngPath = join(DIR, r.file);
    const webpPath = join(DIR, r.webp);
    if (!existsSync(pngPath)) { bad.push(`${r.artId} PNG 缺失`); continue; }
    const buf = readFileSync(pngPath);
    const info = pngSize(buf);
    const wb = existsSync(webpPath) ? readFileSync(webpPath) : null;
    const winfo = wb ? webpSize(wb) : null;
    const row = { artId: r.artId, size: info ? [info.width, info.height] : null, bytes: buf.length, webpBytes: wb?.length ?? -1 };
    rows.push(row);
    if (!info) { bad.push(`${r.artId} 非 PNG`); continue; }
    if (info.width !== r.size[0] || info.height !== r.size[1]) bad.push(`${r.artId} 尺寸 ${info.width}×${info.height}≠${r.size.join('×')}`);
    if (buf.length !== r.bytes) bad.push(`${r.artId} PNG ${buf.length}B≠登记 ${r.bytes}B`);
    if (!info.alpha) bad.push(`${r.artId} 无透明通道（colorType=${info.colorType}）`);
    if (!wb) bad.push(`${r.artId} WebP 缺失`);
    else {
      if (wb.length !== r.webpBytes) bad.push(`${r.artId} WebP ${wb.length}B≠登记 ${r.webpBytes}B`);
      if (wb.length >= buf.length) bad.push(`${r.artId} WebP 未变小`);
      if (wb.length > 12 * 1024) bad.push(`${r.artId} WebP ${wb.length}B>12KB`);
      if (winfo && (winfo.width !== info.width || winfo.height !== info.height)) bad.push(`${r.artId} WebP 尺寸不符`);
    }
    const cap = r.artId.startsWith('emblem-') ? 18 * 1024 : 28 * 1024;
    if (buf.length > cap) bad.push(`${r.artId} PNG ${buf.length}B>${cap / 1024}KB`);
  }
  const atlas = man.atlas?.file ? join(DIR, man.atlas.file) : '';
  if (atlas && existsSync(atlas) && statSync(atlas).size > 160 * 1024) bad.push(`atlas 超 160KB`);
  record('A2-A-05', '尺寸/体积/透明通道符合 manifest 与预算', bad.length === 0 ? 'PASS' : 'FAIL',
    bad.length === 0 ? `8/8 尺寸与字节一致，alpha 齐，WebP 均 ≤12KB，atlas ≤160KB` : bad.slice(0, 6).join('；'),
    { rows });
}

// A2-A-02 / A2-A-03 依赖接入
record('A2-A-02', '6 族第一眼可指认（三档）', 'BLOCKED', '需批次 9 接入后按 360/390/430 截图人工判读');
record('A2-A-03', '族冠/名牌不与五官、默认件打架', 'BLOCKED', '需批次 9 叠图渲染后人工判读');

const summary = {
  at: new Date().toISOString(),
  pack: DIR,
  a1: A1 || null,
  status: results.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {}),
  results,
};
writeFileSync(join(OUT, 'a2-art-check.json'), JSON.stringify(summary, null, 2));
console.log(`结果：${Object.entries(summary.status).map(([k, v]) => `${k} ${v}`).join(' / ')}`);
console.log(`报告：${join(OUT, 'a2-art-check.json')}`);
