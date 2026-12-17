// 建造清单（manifest）。UI 与校验只读这张表，不写死建筑/景致清单。
//
// 资产接入口径：
// - A-02 先提供 4 类：客栈 / 兽舍 / 田圃 / 灯台；
// - A-04a 到位后把 assetPacks 增加 'A-04a'，同一张表直接出现 10 类，不改 UI 代码；
// - 本轮没有 A-02/A-04a 真图，渲染层按本表尺寸生成同规格占位精灵。

export type AssetPack = 'A-02' | 'A-04a';

export type BuildCategory = 'lodging' | 'production' | 'utility' | 'commerce' | 'culture' | 'infra';

export interface BuildCost {
  wood: number;
  stone: number;
  rare: number;
}

/**
 * manifest 里显式声明的资产引用。
 * 加载器只认这张表：未标 lazy 的 key 必须能在启动资产里找到，否则启动失败。
 * 未声明 assets 的建筑默认引用两面精灵 build-<id>-a/b（都由渲染层预出）。
 */
export interface AssetRef {
  key: string;
  /** 显式声明「不预出、运行时按需加载」；加载器不要求它存在 */
  lazy?: boolean;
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
  /** 占位美术风格键；A-02/A-04a 真图接入后替换同名精灵即可 */
  art: 'inn' | 'barn' | 'farm' | 'lamp' | 'shop' | 'house' | 'tower' | 'stall' | 'bridge';
  /**
   * 显式资产引用；缺省时引用 build-<id>-a / build-<id>-b。
   * 只引用真正预出的变体（例如茶棚仅引用 compact），不要引用未预出的 standard。
   */
  assets?: readonly AssetRef[];
}

export interface DecorDef {
  id: string;
  label: string;
  /** 套系 id，重复递减按套系统计 */
  set: DecorSetId;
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
    fw: 3,
    fh: 3,
    w: 116,
    h: 132,
    overhangPx: 10,
    buildMs: 3000,
    cost: { wood: 30, stone: 10, rare: 0 },
    production: false,
    entrance: 'south',
    art: 'inn',
  },
  {
    id: 'beast',
    label: '兽舍',
    pack: 'A-02',
    category: 'production',
    fw: 2,
    fh: 2,
    w: 82,
    h: 78,
    overhangPx: 5,
    buildMs: 2200,
    cost: { wood: 18, stone: 6, rare: 0 },
    production: true,
    entrance: 'south',
    art: 'barn',
  },
  {
    id: 'farm',
    label: '田圃',
    pack: 'A-02',
    category: 'production',
    fw: 3,
    fh: 2,
    w: 92,
    h: 62,
    overhangPx: 4,
    buildMs: 1800,
    cost: { wood: 14, stone: 2, rare: 0 },
    production: true,
    entrance: 'south',
    art: 'farm',
  },
  {
    id: 'lamp',
    label: '灯台',
    pack: 'A-02',
    category: 'utility',
    fw: 1,
    fh: 1,
    w: 34,
    h: 66,
    overhangPx: 4,
    buildMs: 900,
    cost: { wood: 4, stone: 2, rare: 0 },
    production: false,
    entrance: 'south',
    art: 'lamp',
  },
  {
    id: 'shop',
    label: '杂货铺',
    pack: 'A-04a',
    category: 'commerce',
    fw: 2,
    fh: 2,
    w: 82,
    h: 96,
    overhangPx: 7,
    buildMs: 2400,
    cost: { wood: 20, stone: 8, rare: 0 },
    production: false,
    entrance: 'south',
    art: 'shop',
  },
  {
    id: 'house',
    label: '民居',
    pack: 'A-04a',
    category: 'lodging',
    fw: 2,
    fh: 2,
    w: 76,
    h: 84,
    overhangPx: 6,
    buildMs: 2000,
    cost: { wood: 16, stone: 6, rare: 0 },
    production: false,
    entrance: 'south',
    art: 'house',
  },
  {
    id: 'granary',
    label: '谷仓',
    pack: 'A-04a',
    category: 'production',
    fw: 3,
    fh: 2,
    w: 92,
    h: 90,
    overhangPx: 6,
    buildMs: 2800,
    cost: { wood: 24, stone: 10, rare: 0 },
    production: true,
    entrance: 'south',
    art: 'barn',
  },
  {
    id: 'stall',
    label: '长摊',
    pack: 'A-04a',
    category: 'commerce',
    fw: 3,
    fh: 1,
    w: 74,
    h: 64,
    overhangPx: 5,
    buildMs: 1200,
    cost: { wood: 10, stone: 2, rare: 0 },
    production: false,
    entrance: 'south',
    art: 'stall',
  },
  {
    id: 'workshop',
    label: '工坊',
    pack: 'A-04a',
    category: 'production',
    fw: 2,
    fh: 2,
    w: 82,
    h: 92,
    overhangPx: 7,
    buildMs: 3200,
    cost: { wood: 22, stone: 12, rare: 1 },
    production: true,
    entrance: 'south',
    art: 'shop',
  },
  {
    id: 'shrine',
    label: '小祠',
    pack: 'A-04a',
    category: 'culture',
    fw: 2,
    fh: 2,
    w: 74,
    h: 100,
    overhangPx: 8,
    buildMs: 3600,
    cost: { wood: 26, stone: 18, rare: 1 },
    production: false,
    entrance: 'south',
    art: 'tower',
  },
];

/** 桥不属于 A-02 的 4 类建筑，但 C-03 的“两端接陆地”校验需要它。 */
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
};

export const DECOR_MANIFEST: readonly DecorDef[] = [
  {
    id: 'bamboo',
    label: '夜竹听风',
    set: 'bamboo',
    base: { ya: 0.9, qu: 0.4, feng: 0.3 },
    w: 58,
    h: 86,
    overhangPx: 10,
    cost: { ...COST_0, wood: 3 },
  },
  {
    id: 'moss',
    label: '苔石听泉',
    set: 'moss',
    base: { ya: 0.72, qu: 0.46, feng: 0.36 },
    w: 54,
    h: 44,
    overhangPx: 10,
    cost: { ...COST_0, wood: 2, stone: 3 },
  },
  {
    id: 'autumn',
    label: '晒秋',
    set: 'autumn',
    base: { ya: 0.28, qu: 0.58, feng: 0.92 },
    w: 60,
    h: 58,
    overhangPx: 12,
    cost: { ...COST_0, wood: 3 },
  },
  {
    id: 'chess',
    label: '月下棋局',
    set: 'chess',
    base: { ya: 0.62, qu: 0.92, feng: 0.28 },
    w: 48,
    h: 42,
    overhangPx: 8,
    cost: { ...COST_0, wood: 2, stone: 2 },
  },
  {
    id: 'flowers',
    label: '篱边花事',
    set: 'flowers',
    base: { ya: 0.52, qu: 0.58, feng: 0.72 },
    w: 56,
    h: 50,
    overhangPx: 10,
    cost: { ...COST_0, wood: 2 },
  },
];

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

/* ------------------------------------------------------- 资产引用校验 */

/** 匾额/文字层共用底板资产；由渲染层预出，manifest 只引用这一个 key */
export const PLAQUE_ASSET_KEY = 'plaque';

/** 单个建筑的资产引用：显式声明优先，否则默认两面精灵 */
export function buildAssetRefs(def: BuildDef): readonly AssetRef[] {
  return (
    def.assets ?? [
      { key: `build-${def.id}-a` },
      { key: `build-${def.id}-b` },
    ]
  );
}

/** 全部 manifest 资产引用（匾额层 + 建筑 + 桥） */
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
