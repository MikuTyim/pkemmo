import { CLOTH_PRICE, GOODS } from './constants';
import { WARDROBE } from './strings';

/** 服装槽位：发型 / 上装 / 下装 / 颈饰 / 手持 / 背景 */
export type SlotId = 'hair' | 'top' | 'bottom' | 'neck' | 'hand' | 'bg';
export type Rarity = 'N' | 'R' | 'SR';

export interface ClothItem {
  id: string;
  slot: SlotId;
  name: string;
  rarity: Rarity;
  /** 主色、辅色、描边/暗部色 */
  palette: [string, string, string];
  desc: string;
  /** 长发会遮住头冠（互斥，短发类除外） */
  longHair?: boolean;
  /** 披风 / 大袖，会遮住背饰 */
  cape?: boolean;
  /** 下装是否有开尾口；没有则尾巴前置绘制 */
  tailOpening?: boolean;
  /** 预留的付费价格字段：不提供任何充值入口 */
  pricePremium?: number;
}

export interface Outfit {
  hair: string;
  top: string;
  bottom: string;
  neck: string;
  hand: string;
  bg: string;
}

export const EMPTY_OUTFIT: Outfit = {
  hair: '',
  top: '',
  bottom: '',
  neck: '',
  hand: '',
  bg: '',
};

export const CLOTHES: ClothItem[] = [
  // ---------- 发型 6：N3 / R2 / SR1 ----------
  {
    id: 'hair-short',
    slot: 'hair',
    name: '短绒碎发',
    rarity: 'N',
    palette: ['#8C6A4E', '#AD8A63', '#4E3A2A'],
    desc: '贴耳短发，露出头冠。',
  },
  {
    id: 'hair-buns',
    slot: 'hair',
    name: '双丸髻',
    rarity: 'N',
    palette: ['#C08A6A', '#DFB098', '#7A4E3B'],
    desc: '两侧小丸子，走路会轻轻晃。',
  },
  {
    id: 'hair-bob',
    slot: 'hair',
    name: '齐刘海',
    rarity: 'N',
    palette: ['#6B6E73', '#8D9096', '#404246'],
    desc: '整齐额发，安静乖巧。',
  },
  {
    id: 'hair-pony',
    slot: 'hair',
    name: '侧马尾',
    rarity: 'R',
    palette: ['#C2A063', '#E2C692', '#846B3F'],
    desc: '一束侧马尾，尾梢微卷。',
  },
  {
    id: 'hair-long',
    slot: 'hair',
    name: '暮紫长发',
    rarity: 'R',
    palette: ['#7E6E96', '#A393BD', '#4C3F61'],
    desc: '垂到肩下的长发，会遮住头冠。',
    longHair: true,
  },
  {
    id: 'hair-star',
    slot: 'hair',
    name: '星辉长发',
    rarity: 'SR',
    palette: ['#7C93A8', '#C6DBEC', '#445A70'],
    desc: '发间缀着细碎星屑，不参与染色。',
    longHair: true,
  },

  // ---------- 上装 6：N3 / R2 / SR1 ----------
  {
    id: 'top-moss',
    slot: 'top',
    name: '苔纹小衫',
    rarity: 'N',
    palette: ['#6F8F6A', '#91AC88', '#3F563D'],
    desc: '柔软的苔纹小衫，方便活动。',
  },
  {
    id: 'top-stripe',
    slot: 'top',
    name: '条纹针织',
    rarity: 'N',
    palette: ['#C79AA0', '#EFD3D7', '#855B61'],
    desc: '横条纹针织衫，袖口有松紧。',
  },
  {
    id: 'top-strap',
    slot: 'top',
    name: '背带工装',
    rarity: 'N',
    palette: ['#A08A72', '#C4AE93', '#6B5844'],
    desc: '两条背带，口袋鼓鼓的。',
  },
  {
    id: 'top-puff',
    slot: 'top',
    name: '泡泡袖裙衣',
    rarity: 'R',
    palette: ['#E6E3DD', '#FBF8F1', '#A9A49B'],
    desc: '蓬松泡泡袖，会遮住背饰。',
    cape: true,
  },
  {
    id: 'top-cape',
    slot: 'top',
    name: '旅者披风',
    rarity: 'R',
    palette: ['#4A5A78', '#7086A6', '#2C3850'],
    desc: '厚实的短披风，会遮住背饰。',
    cape: true,
  },
  {
    id: 'top-gala',
    slot: 'top',
    name: '星纱礼服',
    rarity: 'SR',
    palette: ['#7E6E96', '#C9B9E2', '#4A3C60'],
    desc: '星纱织成的礼服，不参与染色。',
    pricePremium: 0,
  },

  // ---------- 下装 4：N3 / R1 ----------
  {
    id: 'bottom-shorts',
    slot: 'bottom',
    name: '短裤',
    rarity: 'N',
    palette: ['#6B6E73', '#8D9096', '#404246'],
    desc: '留出开尾口，尾巴可以自在摆动。',
    tailOpening: true,
  },
  {
    id: 'bottom-pleat',
    slot: 'bottom',
    name: '百褶裙',
    rarity: 'N',
    palette: ['#C2A063', '#E2C692', '#846B3F'],
    desc: '细密褶子，旋转时像花。',
    tailOpening: true,
  },
  {
    id: 'bottom-lantern',
    slot: 'bottom',
    name: '灯笼裤',
    rarity: 'N',
    palette: ['#7C93A8', '#A9C0D2', '#4F6478'],
    desc: '宽松灯笼裤，裤脚收紧。',
    tailOpening: true,
  },
  {
    id: 'bottom-gown',
    slot: 'bottom',
    name: '缎带长裙',
    rarity: 'R',
    palette: ['#C79AA0', '#EDD0D5', '#81575E'],
    desc: '没有开尾口，尾巴会从裙前探出。',
    tailOpening: false,
  },

  // ---------- 配饰 · 颈饰 3：N2 / R1 ----------
  {
    id: 'neck-bell',
    slot: 'neck',
    name: '铃铛项圈',
    rarity: 'N',
    palette: ['#B9614A', '#E3A184', '#74362A'],
    desc: '小铃铛，走一步响一下。',
  },
  {
    id: 'neck-shell',
    slot: 'neck',
    name: '潮声贝壳',
    rarity: 'N',
    palette: ['#5E9A9A', '#9DCBCB', '#376060'],
    desc: '贴近耳边能听见潮声。',
  },
  {
    id: 'neck-moon',
    slot: 'neck',
    name: '月辉颈环',
    rarity: 'R',
    palette: ['#7C93A8', '#D8E6F2', '#4A5F76'],
    desc: '细细一圈月光，缀着星砂。',
  },

  // ---------- 配饰 · 手持 3：N2 / R1 ----------
  {
    id: 'hand-moss',
    slot: 'hand',
    name: '苔球挂饰',
    rarity: 'N',
    palette: ['#6F8F6A', '#A6C29E', '#3F563D'],
    desc: '毛茸茸的小苔球，捏着很软。',
  },
  {
    id: 'hand-lantern',
    slot: 'hand',
    name: '小灯笼',
    rarity: 'N',
    palette: ['#C0795A', '#E7B096', '#7C422C'],
    desc: '暖黄的小灯，夜里也不怕。',
  },
  {
    id: 'hand-staff',
    slot: 'hand',
    name: '星杖',
    rarity: 'R',
    palette: ['#7E6E96', '#DCCFF1', '#4C3F61'],
    desc: '顶端嵌着一颗会呼吸的星。',
  },

  // ---------- 背景 4：N2 / R1 / SR1 ----------
  {
    id: 'bg-moss',
    slot: 'bg',
    name: '苔庭',
    rarity: 'N',
    palette: ['#DCE6D4', '#B9CDB0', '#6F8F6A'],
    desc: '长满软苔的小庭院。',
  },
  {
    id: 'bg-night',
    slot: 'bg',
    name: '星夜',
    rarity: 'N',
    palette: ['#2F3B55', '#55688C', '#E8D9A8'],
    desc: '安静得能听见星屑落地。',
  },
  {
    id: 'bg-tide',
    slot: 'bg',
    name: '海潮',
    rarity: 'N',
    palette: ['#CFE5E3', '#8FC0BE', '#3F6F70'],
    desc: '有节奏的潮声与气泡。',
  },
  {
    id: 'bg-flower',
    slot: 'bg',
    name: '花海',
    rarity: 'R',
    palette: ['#F0DCE0', '#D9AEB7', '#9C6B76'],
    desc: '风一吹就翻起花瓣浪。',
  },
];

export const ITEM_BY_ID: Record<string, ClothItem> = Object.fromEntries(
  CLOTHES.map((item) => [item.id, item])
);

export const SLOT_ORDER: SlotId[] = ['hair', 'top', 'bottom', 'neck', 'hand', 'bg'];

export const SLOT_LABEL: Record<SlotId, string> = {
  hair: '发型',
  top: '上装',
  bottom: '下装',
  neck: '颈饰',
  hand: '手持',
  bg: '背景',
};

export const RARITY_LABEL: Record<Rarity, string> = {
  N: 'N',
  R: 'R',
  SR: 'SR',
};

export const DEFAULT_OUTFIT: Outfit = {
  hair: 'hair-short',
  top: 'top-moss',
  bottom: 'bottom-shorts',
  neck: '',
  hand: '',
  bg: 'bg-moss',
};

/** 初始已拥有：四件基础 N 装 */
export const STARTER_OWNED: string[] = [
  'hair-short',
  'top-moss',
  'bottom-shorts',
  'bg-moss',
];

export function itemsBySlot(slot: SlotId): ClothItem[] {
  return CLOTHES.filter((item) => item.slot === slot);
}

export function priceOf(item: ClothItem): number {
  return CLOTH_PRICE[item.rarity];
}

export function isDyeable(item: ClothItem): boolean {
  return item.rarity !== 'SR';
}

export interface ConflictContext {
  level: number;
  crown: number;
  back: number;
}

/** 服装与当前外观的冲突；返回原因，无冲突返回 null */
export function clothConflict(
  item: ClothItem,
  ctx: ConflictContext
): string | null {
  if (item.slot === 'top' && item.cape && ctx.level >= 7 && ctx.back !== 2) {
    return WARDROBE.conflictCapeBlock;
  }
  return null;
}

export interface OutfitPreset {
  id: string;
  name: string;
  note: string;
  outfit: Partial<Outfit>;
}

export const OUTFIT_PRESETS: OutfitPreset[] = [
  {
    id: 'fresh',
    name: '清爽',
    note: '短发 · 小衫 · 百褶裙',
    outfit: {
      hair: 'hair-short',
      top: 'top-moss',
      bottom: 'bottom-pleat',
      neck: 'neck-shell',
      hand: '',
      bg: 'bg-tide',
    },
  },
  {
    id: 'luxe',
    name: '华贵',
    note: '长发 · 礼服 · 星杖',
    outfit: {
      hair: 'hair-long',
      top: 'top-gala',
      bottom: 'bottom-gown',
      neck: 'neck-moon',
      hand: 'hand-staff',
      bg: 'bg-night',
    },
  },
  {
    id: 'cozy',
    name: '居家',
    note: '双丸 · 针织 · 灯笼裤',
    outfit: {
      hair: 'hair-buns',
      top: 'top-stripe',
      bottom: 'bottom-lantern',
      neck: '',
      hand: 'hand-moss',
      bg: 'bg-moss',
    },
  },
];

/** 一套搭配中尚未拥有的服装数量 */
export function presetMissing(preset: OutfitPreset, owned: string[]): number {
  return Object.entries(preset.outfit).filter(([, id]) => id && !owned.includes(id)).length;
}

/** 应用一套搭配：未拥有的槽位回退到当前穿着 */
export function applyPreset(
  preset: OutfitPreset,
  current: Outfit,
  owned: string[]
): Outfit {
  const next: Outfit = { ...current };
  (Object.keys(preset.outfit) as (keyof Outfit)[]).forEach((slot) => {
    const id = preset.outfit[slot];
    if (!id) {
      next[slot] = '';
      return;
    }
    if (owned.includes(id)) next[slot] = id;
  });
  return next;
}

export type ShopCategory = 'clothing' | 'food' | 'toy' | 'consumable' | 'decor' | 'dye';

export const SHOP_CATEGORIES: ShopCategory[] = [
  'clothing',
  'food',
  'toy',
  'consumable',
  'decor',
  'dye',
];

export const SHOP_CATEGORY_LABEL: Record<ShopCategory, string> = {
  clothing: '服装',
  food: '食物',
  toy: '玩具',
  consumable: '消耗品',
  decor: '背景装饰',
  dye: '染色',
};

export interface ShopGood {
  id: string;
  category: ShopCategory;
  name: string;
  note: string;
  price: number;
  /** 每日限购；0 表示不按次限购 */
  dailyLimit: number;
  /** 限购计数分组：同类共享或单独 */
  limitKey: string;
  clothId?: string;
}

export function buildShopGoods(): ShopGood[] {
  const clothes: ShopGood[] = CLOTHES.map((item) => ({
    id: item.id,
    category: 'clothing',
    name: item.name,
    note: `${SLOT_LABEL[item.slot]} · ${RARITY_LABEL[item.rarity]}`,
    price: priceOf(item),
    dailyLimit: 0,
    limitKey: item.id,
    clothId: item.id,
  }));
  const food: ShopGood[] = GOODS.food.items.map((item) => ({
    id: item.id,
    category: 'food',
    name: item.name,
    note: item.note,
    price: item.price,
    dailyLimit: GOODS.food.dailyLimit,
    limitKey: 'food',
  }));
  const toy: ShopGood = {
    id: GOODS.toy.id,
    category: 'toy',
    name: GOODS.toy.name,
    note: GOODS.toy.note,
    price: GOODS.toy.price,
    dailyLimit: GOODS.toy.dailyLimit,
    limitKey: 'toy',
  };
  const consumable: ShopGood = {
    id: GOODS.consumable.id,
    category: 'consumable',
    name: GOODS.consumable.name,
    note: GOODS.consumable.note,
    price: GOODS.consumable.price,
    dailyLimit: GOODS.consumable.dailyLimit,
    limitKey: 'consumable',
  };
  const decor: ShopGood = {
    id: GOODS.decor.id,
    category: 'decor',
    name: GOODS.decor.name,
    note: GOODS.decor.note,
    price: GOODS.decor.price,
    dailyLimit: GOODS.decor.dailyLimit,
    limitKey: 'decor',
  };
  const dye: ShopGood = {
    id: GOODS.dye.id,
    category: 'dye',
    name: GOODS.dye.name,
    note: GOODS.dye.note,
    price: GOODS.dye.price,
    dailyLimit: GOODS.dye.dailyLimit,
    limitKey: 'dye',
  };
  return [...clothes, ...food, toy, consumable, decor, dye];
}

export const SHOP_GOODS: ShopGood[] = buildShopGoods();
