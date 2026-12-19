#!/usr/bin/env node
/**
 * A-2 批次 8：同步「识标与门口双客」第一批 8 张到运行时。
 *
 * 输入（默认）：
 *   /trae/shared/agv2_2c0f9d043c5bd9dab3eed7fd1d945351dfdd94e4/v3-art/a2-identity-8
 * 输出：
 *   public/art/v3/a2/atlas-guests-a2@2x.webp   图集（2 牌 + 6 徽，WebP q88）
 *   docs/v3/art/a2/manifest.a2-identity.json   源头清单存档
 *   src/data/identityA2.ts                     生成表（运行时消费）
 *
 * 单件 PNG／WebP 不复制：门口与来院卡首屏只用图集，避免单文件体积重复计入；
 * 批次 9 若图鉴/相册要按 file 懒加载，再单独按需加同步项。
 *
 * 用法：
 *   node scripts/sync-a2-art.mjs
 *   node scripts/sync-a2-art.mjs --src <包目录>
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SRC =
  '/trae/shared/agv2_2c0f9d043c5bd9dab3eed7fd1d945351dfdd94e4/v3-art/a2-identity-8';

const flag = process.argv.indexOf('--src');
const SRC = flag >= 0 ? resolve(process.argv[flag + 1]) : DEFAULT_SRC;
const MANIFEST = join(SRC, 'a2/manifest.a2-identity.json');

if (!existsSync(MANIFEST)) {
  console.error(`找不到 A-2 manifest：${MANIFEST}`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
if (manifest.schema !== 'identity-a2-v1') {
  console.error(`manifest schema 应为 identity-a2-v1，实际 ${manifest.schema}`);
  process.exit(1);
}
if (manifest.doorSigns.length !== 2 || manifest.emblems.length !== 6) {
  console.error(
    `第一批应为 2 牌 + 6 徽，实际 ${manifest.doorSigns.length} + ${manifest.emblems.length}`
  );
  process.exit(1);
}

const PUBLIC = join(ROOT, 'public/art/v3/a2');
const DOCS = join(ROOT, 'docs/v3/art/a2');
mkdirSync(PUBLIC, { recursive: true });
mkdirSync(DOCS, { recursive: true });

/** 只同步图集 WebP：单件图与本包 8 张重复，不重复计入单文件预算 */
const atlasFrom = join(SRC, manifest.atlas.webp);
const atlasTo = join(PUBLIC, 'atlas-guests-a2@2x.webp');
copyFileSync(atlasFrom, atlasTo);
copyFileSync(MANIFEST, join(DOCS, 'manifest.a2-identity.json'));

const sign = (item) => ({
  artId: item.artId,
  guest: item.guest,
  slot: item.slot,
  displayLogical: item.displayLogical[0],
  minLogical: 96,
  smallLogical: 112,
  pivot: item.pivot,
  hangPoint: item.hangPoint,
  socket: {
    center: item.socket.center,
    innerDiameter: item.socket.innerDiameter,
    emblemRect: item.socket.emblemRect,
  },
});

const emblem = (item) => ({
  artId: item.artId,
  family: item.family,
  displayLogical: item.displayLogical[0],
  disc: item.disc,
});

const lines = [];
lines.push('/**');
lines.push(' * A-2 识标与门口双客 · 运行时数据表（由 manifest.a2-identity.json 生成，勿手改）');
lines.push(' *');
lines.push(' * 生成脚本：`node scripts/sync-a2-art.mjs`');
lines.push(` * 源头：\`${manifest.pack}\`（${manifest.status}，${manifest.date}）`);
lines.push(' * 约定：');
lines.push(' *  - 族徽查表键 = `family`（bud／crystal／tide／ember／chime／gloomcap），不用 `artFamily`；');
lines.push(` *  - 图集 ${manifest.atlas.size[0]}×${manifest.atlas.size[1]} @2x，格间无 gutter，可线性采样；`);
lines.push(' *  - 关 mipmap：64 逻辑 px 下会糊掉 2px 描边；');
lines.push(` *  - 牌展示 ${manifest.doorSigns[0].displayLogical[0]} 逻辑 px，最低 96；`);
lines.push(' *  - 族徽按 `socket.emblemRect`（相对牌左上角 @2x）叠入，不另出组合图。');
lines.push(' */');
lines.push('');
lines.push("export type A2Guest = 'human' | 'beast';");
lines.push('');
lines.push("export type A2Slot = 'gate' | 'yardBeast';");
lines.push('');
lines.push(
  "export type A2Family = 'bud' | 'crystal' | 'tide' | 'ember' | 'chime' | 'gloomcap';"
);
lines.push('');
lines.push('export interface A2Cell {');
lines.push('  x: number;');
lines.push('  y: number;');
lines.push('  w: number;');
lines.push('  h: number;');
lines.push('}');
lines.push('');
lines.push('export interface A2DoorSign {');
lines.push('  artId: string;');
lines.push('  guest: A2Guest;');
lines.push('  slot: A2Slot;');
lines.push('  /** 建议展示逻辑 px */');
lines.push('  displayLogical: number;');
lines.push('  /** 最低逻辑 px（低于此底签图形不可读） */');
lines.push('  minLogical: number;');
lines.push('  /** 小屏建议逻辑 px */');
lines.push('  smallLogical: number;');
lines.push('  /** 底边中点（@2x 局部坐标） */');
lines.push('  pivot: [number, number];');
lines.push('  /** 吊环中心 */');
lines.push('  hangPoint: [number, number];');
lines.push('  socket: {');
lines.push('    center: [number, number];');
lines.push('    innerDiameter: number;');
lines.push('    /** 族徽叠入矩形（相对牌左上角 @2x） */');
lines.push('    emblemRect: [number, number, number, number];');
lines.push('  };');
lines.push('}');
lines.push('');
lines.push('export interface A2Emblem {');
lines.push('  artId: string;');
lines.push('  family: A2Family;');
lines.push('  displayLogical: number;');
lines.push('  disc: { center: [number, number]; diameter: number };');
lines.push('}');
lines.push('');
lines.push('export const A2_ATLAS = {');
lines.push(`  path: 'art/v3/a2/atlas-guests-a2@2x.webp',`);
lines.push(`  width: ${manifest.atlas.size[0]},`);
lines.push(`  height: ${manifest.atlas.size[1]},`);
lines.push(`  scale: ${manifest.frame.scale},`);
lines.push('  /** 图集关 mipmap；线性采样由绘制端设置 */');
lines.push('  mipmap: false,');
lines.push('} as const;');
lines.push('');
lines.push('const CELLS: Record<string, A2Cell> = {');
for (const [id, cell] of Object.entries(manifest.atlas.cells)) {
  lines.push(`  '${id}': { x: ${cell[0]}, y: ${cell[1]}, w: ${cell[2]}, h: ${cell[3]} },`);
}
lines.push('};');
lines.push('');
lines.push('export const A2_DOOR_SIGNS: Record<A2Guest, A2DoorSign> = {');
for (const item of manifest.doorSigns) {
  const value = sign(item);
  lines.push(`  ${item.guest}: {`);
  lines.push(`    artId: '${value.artId}',`);
  lines.push(`    guest: '${value.guest}',`);
  lines.push(`    slot: '${value.slot}',`);
  lines.push(`    displayLogical: ${value.displayLogical},`);
  lines.push(`    minLogical: ${value.minLogical},`);
  lines.push(`    smallLogical: ${value.smallLogical},`);
  lines.push(`    pivot: [${value.pivot.join(', ')}],`);
  lines.push(`    hangPoint: [${value.hangPoint.join(', ')}],`);
  lines.push('    socket: {');
  lines.push(`      center: [${value.socket.center.join(', ')}],`);
  lines.push(`      innerDiameter: ${value.socket.innerDiameter},`);
  lines.push(`      emblemRect: [${value.socket.emblemRect.join(', ')}],`);
  lines.push('    },');
  lines.push('  },');
}
lines.push('};');
lines.push('');
lines.push('export const A2_EMBLEMS: A2Emblem[] = [');
for (const item of manifest.emblems) {
  const value = emblem(item);
  lines.push(
    `  { artId: '${value.artId}', family: '${value.family}', displayLogical: ${value.displayLogical}, disc: { center: [${value.disc.center.join(', ')}], diameter: ${value.disc.diameter} } },`
  );
}
lines.push('];');
lines.push('');
lines.push('const EMBLEM_BY_FAMILY = new Map<string, A2Emblem>(');
lines.push('  A2_EMBLEMS.map((item) => [item.family, item])');
lines.push(');');
lines.push('');
lines.push('/** 族徽查表：键必须是 `family`；未知族返回 null，不回落 `artFamily` */');
lines.push('export function emblemFor(family: string | null | undefined): A2Emblem | null {');
lines.push('  if (!family) return null;');
lines.push('  return EMBLEM_BY_FAMILY.get(family) ?? null;');
lines.push('}');
lines.push('');
lines.push('/** 牌内族徽格位；未知 artId 返回 null */');
lines.push('export function cellOf(artId: string): A2Cell | null {');
lines.push('  return CELLS[artId] ?? null;');
lines.push('}');
lines.push('');

const out = join(ROOT, 'src/data/identityA2.ts');
writeFileSync(out, lines.join('\n'));
console.log(
  JSON.stringify({
    atlas: atlasTo,
    atlasBytes: readFileSync(atlasTo).length,
    manifest: MANIFEST,
    generated: out,
    signs: manifest.doorSigns.length,
    emblems: manifest.emblems.length,
  })
);
