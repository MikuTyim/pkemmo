// A-04b 装饰图集元数据导入：把 2x 交付 JSON 固化成 core 侧只读表。
// 用法：node scripts/import-decor-a04b.mjs
// 输出：src/core/decorA04b.generated.ts
//
// 口径（A-04b-DECOR.md §3.2 / §8.2）：
// - 运行时按 trim 重排，支点必须用 pivotTrimmed，不得用 pivot 再减一次 trim；
// - w/h 为 1x 裁切尺寸；ax/ay 为 1x 裁切图内支点偏移；
// - set 只允许现有 5 个 DecorSetId。

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsonPath = path.resolve(here, '../public/assets/scenery/deco-a04b-atlas@2x.json');
const outPath = path.resolve(here, '../src/core/decorA04b.generated.ts');

const raw = JSON.parse(await readFile(jsonPath, 'utf8'));
const scale = raw.meta.scale;
if (scale !== 2) throw new Error(`A-04b 交付页倍率应为 2，实际 ${scale}`);

const ALLOWED_SETS = new Set(['bamboo', 'moss', 'autumn', 'chess', 'flowers']);
const entries = [];
const keys = [];

for (const [key, f] of Object.entries(raw.frames)) {
  const id = key.replace(/^deco-/, '');
  if (!ALLOWED_SETS.has(f.set)) throw new Error(`${key} 套系非法: ${f.set}`);
  if (!f.trim || !f.pivotTrimmed) throw new Error(`${key} 缺 trim / pivotTrimmed`);
  const t = f.trim;
  const p = f.pivotTrimmed;
  const ax = p.x / scale;
  const ay = p.y / scale;
  if (!Number.isInteger(t.w) || !Number.isInteger(t.h)) throw new Error(`${key} trim 非整数`);
  entries.push({
    id,
    set: f.set,
    label: f.label,
    fw: f.footprint.w,
    fh: f.footprint.h,
    w: t.w,
    h: t.h,
    ax,
    ay,
    trim: { x: t.x, y: t.y, w: t.w, h: t.h },
  });
  keys.push(key);
}

entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
keys.sort();

const body = `// 由 scripts/import-decor-a04b.mjs 生成，勿手改。
// 数据源：A-04b 交付页 deco-a04b-atlas@2x.json；坐标已按 §3.2 / §8.2 换算为 1x。

export interface DecorA04bArt {
  /** 去掉 deco- 前缀的 manifest id：<set>-<nn> */
  id: string;
  set: string;
  label: string;
  /** 占地格数（只用于碰撞 / 阴影 / 深度） */
  fw: number;
  fh: number;
  /** 1x 裁切宽高（世界像素） */
  w: number;
  h: number;
  /** 1x 裁切图内支点偏移 */
  ax: number;
  ay: number;
  /** 1x 裁切框（相对 80×96 设计格） */
  trim: { x: number; y: number; w: number; h: number };
}

export const DECOR_A04B_ART: Record<string, DecorA04bArt> = ${JSON.stringify(
  Object.fromEntries(entries.map((e) => [e.id, e])),
  null,
  2,
)};

export const DECOR_A04B_ASSET_KEYS: readonly string[] = ${JSON.stringify(keys, null, 2)};
`;

await writeFile(outPath, body, 'utf8');
console.log(JSON.stringify({ entries: entries.length, keys: keys.length, out: outPath }, null, 2));
