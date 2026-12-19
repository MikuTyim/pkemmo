#!/usr/bin/env node
/**
 * A-1 批次 5：一次性同步 A-12/A-13 美术包到运行时。
 *
 * 输入（默认）：
 *   /trae/shared/agv2_2c0f9d043c5bd9dab3eed7fd1d945351dfdd94e4/v3-art/a1-furniture-24
 * 输出：
 *   public/art/v3/furniture/<category>/<artId>@2x.webp      家具本体（q88）
 *   public/art/v3/furniture/shadow/<artId>-shadow@2x.png   独立影子
 *   public/art/v3/furniture/icon/<artId>-icon.webp         列表缩略图（128²，受单文件 1.8 MB 预算约束）
 *   public/art/v3/identity/crown/<artId>@2x.webp           族冠
 *   public/art/v3/identity/nameplate/<plate>@2x.webp       名牌
 *   docs/v3/art/furniture/manifest.furniture.json          源头清单存档
 *   docs/v3/art/identity/manifest.identity.json
 *   src/data/furnitureArt.ts                               生成表（运行时消费）
 *   src/data/identityArt.ts
 *
 * 用法：
 *   node scripts/sync-art.mjs
 *   node scripts/sync-art.mjs --src <包目录> --no-icons
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SRC =
  '/trae/shared/agv2_2c0f9d043c5bd9dab3eed7fd1d945351dfdd94e4/v3-art/a1-furniture-24';

const flag = (name) => process.argv.indexOf(name);
const srcArg = flag('--src');
const SRC = srcArg >= 0 ? resolve(process.argv[srcArg + 1]) : DEFAULT_SRC;
const NO_ICONS = flag('--no-icons') >= 0;
const PUBLIC = join(ROOT, 'public/art/v3');
const DOCS = join(ROOT, 'docs/v3/art');

if (!existsSync(join(SRC, 'furniture/manifest.furniture.json'))) {
  console.error(`找不到家具 manifest：${SRC}`);
  process.exit(1);
}

const furnitureManifest = JSON.parse(
  readFileSync(join(SRC, 'furniture/manifest.furniture.json'), 'utf8')
);
const identityManifest = JSON.parse(
  readFileSync(join(SRC, 'identity/manifest.identity.json'), 'utf8')
);
if (furnitureManifest.items.length !== 24) {
  console.error(`家具条数应为 24，实际 ${furnitureManifest.items.length}`);
  process.exit(1);
}

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function have(bin) {
  try {
    execFileSync('which', [bin], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const hasFfmpeg = have('ffmpeg');
let iconBytes = 0;
let bodyBytes = 0;
let shadowBytes = 0;

for (const item of furnitureManifest.items) {
  const categoryDir = join(PUBLIC, 'furniture', item.category);
  const shadowDir = join(PUBLIC, 'furniture/shadow');
  const iconDir = join(PUBLIC, 'furniture/icon');
  ensureDir(categoryDir);
  ensureDir(shadowDir);
  ensureDir(iconDir);
  ensureDir(join(PUBLIC, 'identity/crown'));
  ensureDir(join(PUBLIC, 'identity/nameplate'));

  const bodyFrom = join(SRC, item.webp);
  const bodyTo = join(categoryDir, `${item.artId}@2x.webp`);
  copyFileSync(bodyFrom, bodyTo);
  bodyBytes += readFileSync(bodyTo).length;

  const shadowFrom = join(SRC, item.shadowFile);
  const shadowTo = join(shadowDir, `${item.artId}-shadow@2x.png`);
  copyFileSync(shadowFrom, shadowTo);
  shadowBytes += readFileSync(shadowTo).length;

  if (NO_ICONS) continue;
  const iconFrom = join(SRC, item.icon);
  const iconTo = join(iconDir, `${item.artId}-icon.webp`);
  if (hasFfmpeg) {
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        iconFrom,
        '-vf',
        'scale=128:128',
        '-c:v',
        'libwebp',
        '-lossless',
        '0',
        '-q:v',
        '82',
        '-y',
        iconTo,
      ],
      { stdio: 'inherit' }
    );
  } else {
    copyFileSync(iconFrom, join(iconDir, `${item.artId}-icon.png`));
  }
  iconBytes += readFileSync(iconTo).length;
}

for (const crown of identityManifest.crowns) {
  copyFileSync(
    join(SRC, crown.webp),
    join(PUBLIC, 'identity/crown', crown.webp.split('/').pop())
  );
}
for (const plate of identityManifest.nameplates) {
  copyFileSync(
    join(SRC, plate.webp),
    join(PUBLIC, 'identity/nameplate', plate.webp.split('/').pop())
  );
}

mkdirSync(join(DOCS, 'furniture'), { recursive: true });
mkdirSync(join(DOCS, 'identity'), { recursive: true });
writeFileSync(
  join(DOCS, 'furniture/manifest.furniture.json'),
  JSON.stringify(furnitureManifest, null, 2)
);
writeFileSync(
  join(DOCS, 'identity/manifest.identity.json'),
  JSON.stringify(identityManifest, null, 2)
);

const furnitureTs = `// 由 scripts/sync-art.mjs 从 a1-furniture-24 生成，请勿手改。
// 源头：A-12 v2（furniture/manifest.furniture.json）

export interface FurnitureArtSource {
  artId: string;
  fuId: string;
  category: string;
  footprint: 1 | 2;
  /** 0=back（契兽之后），1=front（契兽之前） */
  layer: 0 | 1;
  rot: 2 | 4;
  /** 件层裁切框，相对 footprint 左上角 @2x；可为负 */
  box: [number, number, number, number];
  /** 影子裁切框，同坐标系 @2x */
  shadowBox: [number, number, number, number];
  /** 锚点在图片内的像素位置 @2x */
  pivot: [number, number];
  /** 锚点在 footprint 坐标系的位置 @2x：1×1 [44,88]，2×2 [88,176] */
  pivotLocal: [number, number];
  /** 图片原始尺寸 @2x */
  size: [number, number];
  body: string;
  shadow: string;
  icon: string;
}

export const FURNITURE_ART: FurnitureArtSource[] = ${JSON.stringify(
  furnitureManifest.items.map((item) => ({
    artId: item.artId,
    fuId: item.fuId,
    category: item.category,
    footprint: item.footprint[0] === 2 ? 2 : 1,
    layer: item.layer === 'front' ? 1 : 0,
    rot: item.rot,
    box: item.box,
    shadowBox: item.shadowBox,
    pivot: item.pivot,
    pivotLocal: item.pivotLocal,
    size: item.size,
    body: `art/v3/furniture/${item.category}/${item.artId}@2x.webp`,
    shadow: `art/v3/furniture/shadow/${item.artId}-shadow@2x.png`,
    icon: NO_ICONS
      ? ''
      : `art/v3/furniture/icon/${item.artId}-icon.webp`,
  })),
  null,
  2
)};
`;

writeFileSync(join(ROOT, 'src/data/furnitureArt.ts'), furnitureTs);

const identityTs = `// 由 scripts/sync-art.mjs 从 a1-furniture-24 生成，请勿手改。
// 源头：A-13 v1（identity/manifest.identity.json）

export type CrownFamily = 'bud' | 'crystal' | 'tide' | 'ember' | 'chime' | 'gloomcap';
export type CrownStage = 's1' | 's2' | 's3';

export interface CrownArt {
  artId: string;
  family: CrownFamily;
  stage: CrownStage;
  /** 整帧 512×640 @2x 内的贴图 */
  file: string;
  size: [number, number];
  pivot: [number, number];
  anchor: [number, number];
  box: [number, number, number, number];
}

export interface NameplateArt {
  artId: string;
  family: CrownFamily;
  file: string;
  size: [number, number];
  slice: [number, number, number, number];
}

export const CROWN_ART: CrownArt[] = ${JSON.stringify(
  identityManifest.crowns.map((crown) => ({
    artId: crown.artId,
    family: crown.family,
    stage: crown.stage,
    file: `art/v3/${crown.webp}`,
    size: crown.size,
    pivot: crown.pivot,
    anchor: crown.anchor,
    box: crown.box,
  })),
  null,
  2
)};

export const NAMEPLATE_ART = ${JSON.stringify(
  (identityManifest.nameplates ?? []).map((plate) => ({
    artId: plate.artId,
    family: plate.fam ?? plate.family,
    file: `art/v3/${plate.webp}`,
    size: plate.size,
    slice: plate.slice,
  })),
  null,
  2
)} as NameplateArt[];

export function crownFor(family: CrownFamily, stage: CrownStage): CrownArt | null {
  return CROWN_ART.find((item) => item.family === family && item.stage === stage) ?? null;
}

export function nameplateFor(family: CrownFamily): NameplateArt | null {
  return NAMEPLATE_ART.find((item) => item.family === family) ?? null;
}
`;

writeFileSync(join(ROOT, 'src/data/identityArt.ts'), identityTs);

const kb = (bytes) => (bytes / 1024).toFixed(1);
console.log(
  JSON.stringify(
    {
      source: SRC,
      furniture: furnitureManifest.items.length,
      crowns: identityManifest.crowns.length,
      nameplates: (identityManifest.nameplates ?? []).length,
      bodyKB: kb(bodyBytes),
      shadowKB: kb(shadowBytes),
      iconKB: NO_ICONS ? 'skipped' : kb(iconBytes),
      icons: NO_ICONS ? 'skipped' : hasFfmpeg ? '128² webp q82' : 'png fallback',
    },
    null,
    2
  )
);
