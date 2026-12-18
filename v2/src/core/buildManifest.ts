// 建造清单（manifest）。UI 与校验只读这张表，不写死建筑/景致清单。
//
// 资产接入口径（A-04a 真图已接入）：
// - A-02 4 类：客栈 inn / 兽舍 pen / 田圃 field / 灯台 lamp；
// - A-04a 6 类：面坊 noodle / 木作坊 wood / 仓房 granary / 茶棚 tea / 石灯 lantern / 门楼 gate；
// - 精灵 key 与资产同名：build-<id>-nw / build-<id>-ne，匾额层 sign-<词表>；
// - w/h/overhangPx 与四态锚点来自 buildings.json 的实测值（见 core/buildArt.generated.ts），
//   本表只做 UI/校验用的稳定拷贝，单测会核对两边一致。

import { DECOR_A04B_ART } from './decorA04b.generated.ts';
import { DECOR_ART } from './buildArt.generated.ts';

export type AssetPack = 'A-02' | 'A-04a';

export type BuildCategory = 'lodging' | 'production' | 'utility' | 'commerce' | 'culture' | 'infra';

export interface BuildCost {
  wood: number;
  stone: number;
  rare: number;
  /** G-01 v1.1 §6.5：铜钱成本；缺省视为 0（本轮只有客栈消耗铜钱） */
  coin?: number;
}

/**
 * manifest 里显式声明的资产引用。
 * 加载器只认这张表：未标 lazy 的 key 必须能在启动资产里找到，否则启动失败。
 * 未声明 assets 的建筑默认引用两面精灵 build-<id>-nw/b 与匾额层。
 */
export interface AssetRef {
  key: string;
  /** 显式声明「不预出、运行时按需加载」；加载器不要求它存在 */
  lazy?: boolean;
}

/** 匾额/竖幌层：独立资产，永不随建筑翻转 */
export interface SignSpec {
  /** 资产 key（= 交付 signs/ 下的文件名，如 sign-mian） */
  key: string;
  text: string;
  kind: 'plaque' | 'banner';
}

/** 建筑/桥的定义。fw×fh 为占地格数；w×h 为精灵世界像素（含外挑）。 */
export interface BuildDef {
  id: string;
  label: string;
  pack: AssetPack;
  category: BuildCategory;
  /** 占地宽/高（格） */
  fw: number;
  fh: number;
  /** 精灵宽/高（世界像素，已含 overhangPx 外挑） */
  w: number;
  h: number;
  /** 外挑像素：允许装饰/屋檐越出 footprint，碰撞仍按 fw×fh */
  overhangPx: number;
  buildMs: number;
  cost: BuildCost;
  /** 生产类：不得压水 */
  production: boolean;
  /** 是否需要陆地支撑（桥） */
  bridge?: boolean;
  /** 入口朝向（相对 footprint 的边） */
  entrance: 'north' | 'south' | 'east' | 'west';
  /** 旋转 90° 时交换 footprint（桥/田埂等线形构件） */
  rotateFootprint?: boolean;
  /** 尚未出真图的构件占位风格键；真图建筑不需要 */
  art?: 'inn' | 'barn' | 'farm' | 'lamp' | 'shop' | 'house' | 'tower' | 'stall' | 'bridge';
  /** 匾额/竖幌层；其余建筑为 null */
  sign?: SignSpec | null;
  /**
   * 显式资产引用；缺省时引用 build-<id>-nw / build-<id>-ne / 匾额层。
   * 只引用真正预出的变体（例如茶棚竖幌只有 compact 档）。
   */
  assets?: readonly AssetRef[];
}

export interface DecorDef {
  id: string;
  label: string;
  /** 套系 id，重复递减按套系统计 */
  set: DecorSetId;
  /** 所属美术包：A-04a 主景 5 件 / A-04b 增量 30 件 */
  pack: 'A-04a' | 'A-04b';
  /** 占地宽/高（格）：碰撞、阴影与深度只看 footprint */
  fw: number;
  fh: number;
  /** 基础环境属性，0..1 */
  base: { ya: number; qu: number; feng: number };
  w: number;
  h: number;
  overhangPx: number;
  cost: BuildCost;
}

export type DecorSetId = 'bamboo' | 'moss' | 'autumn' | 'chess' | 'flowers';

export const DECOR_SET_LABEL: Record<DecorSetId, string> = {
  bamboo: '夜竹听风',
  moss: '苔石听泉',
  autumn: '晒秋',
  chess: '月下棋局',
  flowers: '篱边花事',
};

const COST_0: BuildCost = { wood: 0, stone: 0, rare: 0 };

export const BUILDING_MANIFEST: readonly BuildDef[] = [
  {
    id: 'inn',
    label: '客栈',
    pack: 'A-02',
    category: 'lodging',
    fw: 5,
    fh: 5,
    w: 169,
    h: 156,
    overhangPx: 4,
    buildMs: 3000,
    cost: { wood: 30, stone: 10, rare: 0, coin: 60 },
    production: false,
    entrance: 'south',
    sign: { key: 'sign-xieshan', text: '歇山', kind: 'plaque' },
  },
  {
    id: 'pen',
    label: '兽舍',
    pack: 'A-02',
    category: 'production',
    fw: 3,
    fh: 3,
    w: 117,
    h: 96,
    overhangPx: 20,
    buildMs: 2200,
    cost: { wood: 18, stone: 6, rare: 0 },
    production: true,
    entrance: 'south',
    sign: { key: 'sign-shoushe', text: '兽舍', kind: 'plaque' },
  },
  {
    id: 'field',
    label: '田圃',
    pack: 'A-02',
    category: 'production',
    fw: 3,
    fh: 3,
    w: 97,
    h: 53,
    overhangPx: 0,
    buildMs: 1800,
    cost: { wood: 14, stone: 2, rare: 0 },
    production: true,
    entrance: 'south',
    sign: null,
  },
  {
    id: 'lamp',
    label: '灯台',
    pack: 'A-02',
    category: 'utility',
    fw: 1,
    fh: 1,
    w: 33,
    h: 67,
    overhangPx: 0,
    buildMs: 900,
    cost: { wood: 4, stone: 2, rare: 0 },
    production: false,
    entrance: 'south',
    sign: null,
  },
  {
    id: 'noodle',
    label: '面坊',
    pack: 'A-04a',
    category: 'production',
    fw: 3,
    fh: 2,
    w: 93,
    h: 109,
    overhangPx: 6,
    buildMs: 2400,
    cost: { wood: 20, stone: 8, rare: 0 },
    production: true,
    entrance: 'south',
    sign: { key: 'sign-mian', text: '面', kind: 'plaque' },
  },
  {
    id: 'wood',
    label: '木作坊',
    pack: 'A-04a',
    category: 'production',
    fw: 3,
    fh: 2,
    w: 85,
    h: 100,
    overhangPx: 3,
    buildMs: 3200,
    cost: { wood: 22, stone: 12, rare: 1 },
    production: true,
    entrance: 'south',
    sign: null,
  },
  {
    id: 'granary',
    label: '仓房',
    pack: 'A-04a',
    category: 'production',
    fw: 2,
    fh: 3,
    w: 97,
    h: 126,
    overhangPx: 11,
    buildMs: 2800,
    cost: { wood: 24, stone: 10, rare: 0 },
    production: true,
    entrance: 'south',
    sign: { key: 'sign-cang', text: '仓', kind: 'plaque' },
  },
  {
    id: 'tea',
    label: '茶棚',
    pack: 'A-04a',
    category: 'commerce',
    fw: 3,
    fh: 3,
    w: 106,
    h: 127,
    overhangPx: 11,
    buildMs: 1600,
    cost: { wood: 12, stone: 4, rare: 0 },
    production: false,
    entrance: 'south',
    sign: { key: 'sign-cha-compact', text: '茶', kind: 'banner' },
  },
  {
    id: 'lantern',
    label: '石灯',
    pack: 'A-04a',
    category: 'utility',
    fw: 1,
    fh: 1,
    w: 29,
    h: 63,
    overhangPx: 0,
    buildMs: 800,
    cost: { wood: 5, stone: 3, rare: 0 },
    production: false,
    entrance: 'south',
    sign: null,
  },
  {
    id: 'gate',
    label: '门楼',
    pack: 'A-04a',
    category: 'infra',
    fw: 3,
    fh: 1,
    w: 79,
    h: 125,
    overhangPx: 10,
    buildMs: 3600,
    cost: { wood: 26, stone: 16, rare: 1 },
    production: false,
    entrance: 'south',
    sign: { key: 'sign-xianshan-compact', text: '闲山', kind: 'banner' },
  },
];

/** 桥不属于 A-02/A-04a 的建筑清单，但 C-03 的“两端接陆地”校验需要它。 */
export const BRIDGE_DEF: BuildDef = {
  id: 'bridge',
  label: '木桥',
  pack: 'A-02',
  category: 'infra',
  fw: 1,
  fh: 3,
  w: 42,
  h: 54,
  overhangPx: 8,
  buildMs: 1400,
  cost: { wood: 8, stone: 2, rare: 0 },
  production: false,
  bridge: true,
  entrance: 'south',
  rotateFootprint: true,
  art: 'bridge',
  sign: null,
};

const DECOR_A04A: readonly DecorDef[] = [
  {
    id: 'bamboo',
    label: '夜竹听风',
    set: 'bamboo',
    pack: 'A-04a',
    fw: 2,
    fh: 2,
    base: { ya: 0.9, qu: 0.4, feng: 0.3 },
    w: 58,
    h: 99,
    overhangPx: 0,
    cost: { ...COST_0, wood: 3 },
  },
  {
    id: 'moss',
    label: '苔石听泉',
    set: 'moss',
    pack: 'A-04a',
    fw: 2,
    fh: 2,
    base: { ya: 0.72, qu: 0.46, feng: 0.36 },
    w: 62,
    h: 37,
    overhangPx: 0,
    cost: { ...COST_0, wood: 2, stone: 3 },
  },
  {
    id: 'autumn',
    label: '晒秋',
    set: 'autumn',
    pack: 'A-04a',
    fw: 2,
    fh: 2,
    base: { ya: 0.28, qu: 0.58, feng: 0.92 },
    w: 71,
    h: 70,
    overhangPx: 0,
    cost: { ...COST_0, wood: 3 },
  },
  {
    id: 'chess',
    label: '月下棋局',
    set: 'chess',
    pack: 'A-04a',
    fw: 2,
    fh: 2,
    base: { ya: 0.62, qu: 0.92, feng: 0.28 },
    w: 71,
    h: 73,
    overhangPx: 0,
    cost: { ...COST_0, wood: 2, stone: 2 },
  },
  {
    id: 'flowers',
    label: '篱边花事',
    set: 'flowers',
    pack: 'A-04a',
    fw: 2,
    fh: 2,
    base: { ya: 0.52, qu: 0.58, feng: 0.72 },
    w: 49,
    h: 59,
    overhangPx: 0,
    cost: { ...COST_0, wood: 2 },
  },
];

/**
 * A-04b 三十件装饰的环境分与占位造价（来源：A-04b-DECOR.md §4 件表）。
 * 占地、尺寸、支点、套系与名称全部从交付 JSON 生成的 DECOR_A04B_ART 读取，避免两处漂移。
 */
interface DecorA04bBase {
  id: string;
  ya: number;
  qu: number;
  feng: number;
  wood: number;
  stone: number;
}

const A04B_BASE: readonly DecorA04bBase[] = [
  { id: 'bamboo-01', ya: 0.92, qu: 0.38, feng: 0.3, wood: 3, stone: 0 },
  { id: 'bamboo-02', ya: 0.8, qu: 0.36, feng: 0.34, wood: 3, stone: 0 },
  { id: 'bamboo-03', ya: 0.86, qu: 0.42, feng: 0.26, wood: 0, stone: 3 },
  { id: 'bamboo-04', ya: 0.82, qu: 0.52, feng: 0.28, wood: 2, stone: 0 },
  { id: 'bamboo-05', ya: 0.74, qu: 0.46, feng: 0.3, wood: 2, stone: 0 },
  { id: 'bamboo-06', ya: 0.78, qu: 0.56, feng: 0.32, wood: 4, stone: 0 },
  { id: 'moss-01', ya: 0.74, qu: 0.44, feng: 0.38, wood: 0, stone: 3 },
  { id: 'moss-02', ya: 0.8, qu: 0.58, feng: 0.34, wood: 0, stone: 5 },
  { id: 'moss-03', ya: 0.62, qu: 0.4, feng: 0.42, wood: 0, stone: 2 },
  { id: 'moss-04', ya: 0.66, qu: 0.38, feng: 0.4, wood: 0, stone: 3 },
  { id: 'moss-05', ya: 0.78, qu: 0.5, feng: 0.3, wood: 0, stone: 4 },
  { id: 'moss-06', ya: 0.6, qu: 0.44, feng: 0.46, wood: 1, stone: 2 },
  { id: 'autumn-01', ya: 0.3, qu: 0.62, feng: 0.94, wood: 4, stone: 0 },
  { id: 'autumn-02', ya: 0.24, qu: 0.58, feng: 0.88, wood: 1, stone: 0 },
  { id: 'autumn-03', ya: 0.26, qu: 0.52, feng: 0.96, wood: 2, stone: 0 },
  { id: 'autumn-04', ya: 0.28, qu: 0.54, feng: 0.9, wood: 1, stone: 0 },
  { id: 'autumn-05', ya: 0.24, qu: 0.5, feng: 0.92, wood: 2, stone: 0 },
  { id: 'autumn-06', ya: 0.22, qu: 0.56, feng: 0.86, wood: 2, stone: 0 },
  { id: 'chess-01', ya: 0.64, qu: 0.94, feng: 0.3, wood: 4, stone: 0 },
  { id: 'chess-02', ya: 0.58, qu: 0.82, feng: 0.3, wood: 1, stone: 0 },
  { id: 'chess-03', ya: 0.66, qu: 0.86, feng: 0.34, wood: 1, stone: 2 },
  { id: 'chess-04', ya: 0.7, qu: 0.88, feng: 0.26, wood: 2, stone: 0 },
  { id: 'chess-05', ya: 0.68, qu: 0.9, feng: 0.24, wood: 2, stone: 0 },
  { id: 'chess-06', ya: 0.6, qu: 0.8, feng: 0.38, wood: 1, stone: 1 },
  { id: 'flowers-01', ya: 0.58, qu: 0.64, feng: 0.78, wood: 4, stone: 0 },
  { id: 'flowers-02', ya: 0.54, qu: 0.6, feng: 0.7, wood: 1, stone: 0 },
  { id: 'flowers-03', ya: 0.56, qu: 0.54, feng: 0.76, wood: 2, stone: 0 },
  { id: 'flowers-04', ya: 0.44, qu: 0.48, feng: 0.86, wood: 2, stone: 0 },
  { id: 'flowers-05', ya: 0.5, qu: 0.56, feng: 0.74, wood: 1, stone: 0 },
  { id: 'flowers-06', ya: 0.46, qu: 0.62, feng: 0.8, wood: 2, stone: 0 },
];

const DECOR_A04B: readonly DecorDef[] = A04B_BASE.map((spec) => {
  const art = DECOR_A04B_ART[spec.id];
  if (!art) throw new Error(`A-04b 装饰缺少图集元数据: ${spec.id}`);
  return {
    id: spec.id,
    label: art.label,
    set: art.set as DecorSetId,
    pack: 'A-04b',
    fw: art.fw,
    fh: art.fh,
    base: { ya: spec.ya, qu: spec.qu, feng: spec.feng },
    w: art.w,
    h: art.h,
    overhangPx: 0,
    cost: { ...COST_0, wood: spec.wood, stone: spec.stone },
  };
});

/** 景致清单：A-04a 5 件主景 + A-04b 30 件增量，套系 id 仍只有现有 5 个 */
export const DECOR_MANIFEST: readonly DecorDef[] = [...DECOR_A04A, ...DECOR_A04B];

/** 景致重复递减：同一套系第 1/2/3/4+ 个的系数 */
export const REPEAT_DECAY: readonly number[] = [1, 0.6, 0.36, 0.2];

export function availableBuildings(packs: readonly AssetPack[]): readonly BuildDef[] {
  return BUILDING_MANIFEST.filter((d) => packs.includes(d.pack));
}

export function availableDecors(): readonly DecorDef[] {
  return DECOR_MANIFEST;
}

export function findBuildDef(id: string): BuildDef | null {
  if (id === BRIDGE_DEF.id) return BRIDGE_DEF;
  return BUILDING_MANIFEST.find((d) => d.id === id) ?? null;
}

export function findDecorDef(id: string): DecorDef | null {
  return DECOR_MANIFEST.find((d) => d.id === id) ?? null;
}

/** 景致真图锚点：A-04a 与 A-04b 共用一套查询，渲染与校验不得各写一份 */
export function decorArtOf(
  id: string,
): { w: number; h: number; ax: number; ay: number } | null {
  const a04a = DECOR_ART[id];
  if (a04a) return a04a;
  const a04b = DECOR_A04B_ART[id];
  return a04b ?? null;
}

/* ------------------------------------------------------- 资产引用校验 */

/** 缺省匾额底板；真图匾额层到位后仅作为未接入资产的兜底占位 */
export const PLAQUE_ASSET_KEY = 'plaque';

/** 单个建筑的资产引用：显式声明优先，否则两面精灵 + 匾额层 */
export function buildAssetRefs(def: BuildDef): readonly AssetRef[] {
  if (def.assets) return def.assets;
  const refs: AssetRef[] = [
    { key: `build-${def.id}-nw` },
    { key: `build-${def.id}-ne` },
  ];
  if (def.sign) refs.push({ key: def.sign.key });
  return refs;
}

/** 全部 manifest 资产引用（匾额底板 + 建筑 + 桥） */
export function collectManifestAssetRefs(
  defs: readonly BuildDef[] = [...BUILDING_MANIFEST, BRIDGE_DEF],
): AssetRef[] {
  const out: AssetRef[] = [{ key: PLAQUE_ASSET_KEY }];
  for (const def of defs) out.push(...buildAssetRefs(def));
  return out;
}

/**
 * 缺失且未显式标 lazy 的 key（去重、保持声明顺序）。
 * 只校验 manifest 真正引用到的 key，不会因为「同名的 standard 变体没预出」而误报。
 */
export function missingAssetKeys(
  available: Iterable<string>,
  refs: readonly AssetRef[] = collectManifestAssetRefs(),
): string[] {
  const pool = new Set(available);
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    if (ref.lazy || pool.has(ref.key) || seen.has(ref.key)) continue;
    seen.add(ref.key);
    missing.push(ref.key);
  }
  return missing;
}

/** manifest 加载器：启动时调用；缺失资产直接抛错，错误信息带缺失 key */
export function loadBuildManifestAssets(
  available: Iterable<string>,
  refs: readonly AssetRef[] = collectManifestAssetRefs(),
): void {
  const missing = missingAssetKeys(available, refs);
  if (missing.length > 0) {
    throw new Error(`manifest 资产缺失（未标 lazy）：${missing.join(', ')}`);
  }
}
