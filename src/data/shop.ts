import type { GameData, ShopCatalog, ShopEntry } from './types.ts';
import { PART_PRICE_RANGE } from './wardrobe.ts';

export const SHOP_PRICE_RANGE = {
  part: { ...PART_PRICE_RANGE },
  consumable: { min: 10, max: 60 },
} as const;

/**
 * 商城目录统一出口：24 件部位装扮 + 12 件道具，全部用绒币。
 * 条目由 wardrobe.ts 与 content.ts 的内容表填充，购买逻辑在 C-17 接入。
 */
export function buildShopCatalog(data: GameData): ShopCatalog {
  const entries: ShopEntry[] = [];
  for (const part of data.parts) {
    entries.push({
      key: `part:${part.id}`,
      refId: part.id,
      source: 'part',
      category: 'part',
      name: part.name,
      description: part.description,
      price: part.price,
      currency: 'coin',
      freeWhenUnlocked: part.freeWhenUnlocked,
      unlock: part.unlock,
    });
  }
  for (const item of data.consumables) {
    entries.push({
      key: `consumable:${item.id}`,
      refId: item.id,
      source: 'consumable',
      category: item.category,
      name: item.name,
      description: item.description,
      price: item.price,
      currency: 'coin',
      freeWhenUnlocked: item.freeWhenUnlocked,
      unlock: item.unlock,
    });
  }
  return {
    currency: 'coin',
    priceRange: {
      part: { ...SHOP_PRICE_RANGE.part },
      consumable: { ...SHOP_PRICE_RANGE.consumable },
    },
    entries,
  };
}
