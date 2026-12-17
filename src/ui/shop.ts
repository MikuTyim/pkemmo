import { audio } from '../audio';
import {
  CLOTHES,
  RARITY_LABEL,
  SHOP_CATEGORIES,
  SHOP_CATEGORY_LABEL,
  SHOP_GOODS,
  type ClothItem,
  type ShopCategory,
  type ShopGood,
} from '../core/catalog';
import type { Store } from '../core/store';
import { SHOP, TOAST } from '../core/strings';
import { drawClothIcon, drawGoodIcon } from '../render/items';
import { h } from './dom';
import type { ModalApi } from './wardrobe';

function clothById(id: string): ClothItem | null {
  return CLOTHES.find((item) => item.id === id) ?? null;
}

export function openShop(api: ModalApi, store: Store): void {
  let category: ShopCategory = 'clothing';
  let selected: ShopGood | null = null;

  api.openPanel(
    (close) => {
      const panel = h('div', 'panel shop-panel');
      panel.appendChild(api.panelHeader(SHOP.title, close, SHOP.sub));

      const wallet = h('div', 'shop-wallet');
      const soft = h('div', 'shop-soft');
      soft.appendChild(h('span', 'soft-icon', '✦'));
      soft.appendChild(h('span', 'soft-value', String(store.data.currency.soft)));
      soft.appendChild(h('span', 'soft-unit', SHOP.balance));
      wallet.appendChild(soft);
      const premium = h('div', 'shop-premium');
      premium.appendChild(h('span', 'premium-icon', '◈'));
      premium.appendChild(h('span', 'premium-value', String(store.data.currency.premium)));
      premium.appendChild(h('span', 'premium-unit', SHOP.premium));
      premium.appendChild(h('span', 'premium-hint', SHOP.premiumHint));
      wallet.appendChild(premium);
      panel.appendChild(wallet);

      const tabs = h('div', 'shop-tabs');
      const hint = h('div', 'shop-reset-hint', SHOP.limitReset);
      const grid = h('div', 'shop-grid');
      const stock = h('div', 'shop-stock-line');
      const confirmBar = h('div', 'shop-confirm is-hidden');

      const refreshWallet = (): void => {
        const softValue = wallet.querySelector('.soft-value');
        if (softValue) softValue.textContent = String(store.data.currency.soft);
        const premiumValue = wallet.querySelector('.premium-value');
        if (premiumValue) premiumValue.textContent = String(store.data.currency.premium);
      };

      const refreshStock = (): void => {
        const inv = store.data.inventory;
        stock.textContent = `${SHOP.foodStock} ${inv.food} · ${SHOP.soapStock} ${inv.soap} · ${SHOP.toyStock} ${inv.toys} · ${SHOP.decorStock} ${inv.decor} · ${SHOP.dyeStock} ${inv.dye}`;
      };

      const closeConfirm = (): void => {
        selected = null;
        confirmBar.classList.add('is-hidden');
        confirmBar.replaceChildren();
      };

      const showConfirm = (good: ShopGood): void => {
        selected = good;
        confirmBar.replaceChildren();
        confirmBar.classList.remove('is-hidden');
        const info = h('div', 'shop-confirm-info');
        info.appendChild(h('span', 'shop-confirm-name', good.name));
        info.appendChild(h('span', 'shop-confirm-price', `${good.price} ${SHOP.balance}`));
        confirmBar.appendChild(info);
        const actions = h('div', 'shop-confirm-actions');
        const cancel = h('button', 'btn btn-ghost btn-small', SHOP.cancel);
        cancel.type = 'button';
        cancel.addEventListener('click', () => {
          audio.close();
          closeConfirm();
        });
        const ok = h('button', 'btn btn-primary btn-small', SHOP.confirmBuy);
        ok.type = 'button';
        ok.addEventListener('click', () => {
          if (!selected) return;
          const result = store.purchase(selected.id);
          if (!result.ok) {
            const text =
              result.reason === 'soft'
                ? SHOP.insufficient
                : result.reason === 'limit'
                  ? SHOP.dailyLimit
                  : result.reason === 'owned'
                    ? SHOP.clothingOwned
                    : result.reason === 'locked'
                      ? TOAST.locked
                      : SHOP.insufficient;
            api.toast(text);
            audio.error();
            closeConfirm();
            return;
          }
          audio.tap();
          api.toast(SHOP.purchased);
          closeConfirm();
          refreshWallet();
          refreshStock();
          renderGrid();
        });
        actions.appendChild(cancel);
        actions.appendChild(ok);
        confirmBar.appendChild(actions);
      };

      const renderGrid = (): void => {
        grid.replaceChildren();
        const list = SHOP_GOODS.filter((good) => good.category === category);
        list.forEach((good) => {
          const real = good.clothId ? clothById(good.clothId) : null;
          const owned = !!real && store.data.owned.includes(real.id);
          const used = store.shopCount(good);
          const limitReached = good.dailyLimit > 0 && used >= good.dailyLimit;
          const card = h('div', 'shop-card');
          card.classList.toggle('is-owned', owned);
          card.classList.toggle('is-limit', limitReached && !owned);
          const cvs = h('canvas', 'shop-icon');
          cvs.width = 132;
          cvs.height = 132;
          card.appendChild(cvs);
          const titleRow = h('div', 'shop-card-title');
          titleRow.appendChild(h('span', 'shop-card-name', good.name));
          if (real) {
            titleRow.appendChild(
              h('span', `rarity rarity-${real.rarity}`, RARITY_LABEL[real.rarity])
            );
          }
          card.appendChild(titleRow);
          card.appendChild(h('span', 'shop-card-note', good.note));
          const foot = h('div', 'shop-card-foot');
          foot.appendChild(h('span', 'shop-price', `✦ ${good.price}`));
          if (owned) {
            foot.appendChild(h('span', 'shop-flag', SHOP.owned));
          } else if (good.dailyLimit > 0) {
            foot.appendChild(
              h('span', 'shop-flag', `${SHOP.limitLabel} ${used}/${good.dailyLimit}`)
            );
          }
          if (good.category === 'toy') {
            foot.appendChild(h('span', 'shop-flag', `${SHOP.durability} 15`));
          }
          card.appendChild(foot);
          card.addEventListener('click', () => {
            if (owned) {
              api.toast(SHOP.clothingOwned);
              audio.error();
              return;
            }
            if (limitReached) {
              api.toast(SHOP.dailyLimit);
              audio.error();
              return;
            }
            audio.tap();
            showConfirm(good);
          });
          grid.appendChild(card);
          requestAnimationFrame(() => {
            if (real) drawClothIcon(cvs, real, store.data.dyes[real.id] ?? 0);
            else drawGoodIcon(cvs, good);
          });
        });
        refreshStock();
        refreshWallet();
      };

      const renderTabs = (): void => {
        tabs.replaceChildren();
        SHOP_CATEGORIES.forEach((cat) => {
          const btn = h('button', 'shop-tab');
          btn.type = 'button';
          btn.classList.toggle('is-active', cat === category);
          btn.textContent = SHOP_CATEGORY_LABEL[cat];
          btn.addEventListener('click', () => {
            category = cat;
            closeConfirm();
            audio.tap();
            renderTabs();
            renderGrid();
          });
          tabs.appendChild(btn);
        });
      };

      panel.appendChild(tabs);
      panel.appendChild(hint);
      panel.appendChild(grid);
      panel.appendChild(stock);
      panel.appendChild(confirmBar);
      renderTabs();
      renderGrid();
      return panel;
    },
    { className: 'shop-layer' }
  );
}
