import {
  ADVENTURE_TIERS,
  INGREDIENT_NAMES,
  MATERIAL_NAMES,
  adventureRisk,
  findEvent,
  findTier,
  formatRange,
  formatTierDuration,
  tierDurationMs,
  tierLock,
  type AdventureTierDef,
} from '../core/adventure.ts';
import { emit } from '../core/events.ts';
import type { OfflineEvent } from '../core/save.ts';
import type { Store } from '../core/store.ts';
import { ADVENTURE, FEED, REWARDS, TOUCH } from '../core/strings.ts';
import { formatTimer } from '../core/time.ts';
import { h } from './dom.ts';

export interface AdventureCallbacks {
  getStore(): Store;
  toast(text: string): void;
  onChanged(): void;
  onTouchHead(): void;
  onGoalCheck(): void;
}

function clockLabel(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatItems(map: Record<string, number>, names: Record<string, string>): string {
  const parts = Object.entries(map)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => `${names[id] ?? id} ×${count}`);
  return parts.length > 0 ? parts.join('、') : '—';
}

export class AdventureOverlay {
  constructor(private root: HTMLElement, private cb: AdventureCallbacks) {}

  private openModal(
    build: (close: () => void) => HTMLElement,
    closable = true
  ): () => void {
    const layer = h('div', 'modal-layer');
    const backdrop = h('div', 'modal-backdrop');
    const card = h('div', 'modal-card');
    const close = () => {
      if (!layer.isConnected) return;
      layer.classList.remove('is-in');
      window.setTimeout(() => layer.remove(), 180);
    };
    card.appendChild(build(close));
    layer.appendChild(backdrop);
    layer.appendChild(card);
    this.root.appendChild(layer);
    if (closable) backdrop.addEventListener('click', close);
    requestAnimationFrame(() => layer.classList.add('is-in'));
    return close;
  }

  private header(title: string, sub: string | null, close: () => void): HTMLElement {
    const head = h('div', 'panel-head');
    const text = h('div', 'panel-head-text');
    text.appendChild(h('h2', 'panel-title', title));
    if (sub) text.appendChild(h('p', 'panel-sub', sub));
    head.appendChild(text);
    const x = h('button', 'panel-close', '×');
    x.type = 'button';
    x.addEventListener('click', () => {
      emit('ui.close');
      close();
    });
    head.appendChild(x);
    return head;
  }

  showPanel(): void {
    const store = this.cb.getStore();
    const data = store.data;
    this.openModal((close) => {
      const panel = h('div', 'panel adventure-panel');
      panel.appendChild(this.header(ADVENTURE.title, ADVENTURE.sub, close));

      const adventure = data.adventure;
      if (adventure.pendingResult) {
        const card = h('div', 'adv-banner');
        card.appendChild(h('span', 'adv-banner-title', ADVENTURE.pending));
        card.appendChild(h('span', 'adv-banner-sub', ADVENTURE.pendingHint));
        const btn = h('button', 'btn btn-primary btn-small', ADVENTURE.pending);
        btn.type = 'button';
        btn.addEventListener('click', () => {
          close();
          this.showReturn();
        });
        card.appendChild(btn);
        panel.appendChild(card);
        return panel;
      }
      if (adventure.active && !adventure.active.completed) {
        const card = h('div', 'adv-banner');
        card.appendChild(h('span', 'adv-banner-title', ADVENTURE.away));
        card.appendChild(
          h(
            'span',
            'adv-banner-sub',
            `${ADVENTURE.remaining} ${formatTimer(store.adventureRemainingMs())}`
          )
        );
        const row = h('div', 'confirm-actions');
        const remote = h('button', 'btn btn-small', ADVENTURE.remote);
        remote.type = 'button';
        remote.addEventListener('click', () => {
          const line = store.remoteTouch();
          this.cb.toast(line ? TOUCH.lines[line] ?? '' : ADVENTURE.remoteUsed);
          this.cb.onChanged();
        });
        const recall = h('button', 'btn btn-small btn-danger', ADVENTURE.recall);
        recall.type = 'button';
        recall.addEventListener('click', () => {
          close();
          this.showRecall();
        });
        row.appendChild(remote);
        row.appendChild(recall);
        card.appendChild(row);
        panel.appendChild(card);
        return panel;
      }

      const foodId = store.defaultFood();
      const meta = h('div', 'adv-meta');
      meta.appendChild(
        h(
          'span',
          'adv-meta-chip',
          `${ADVENTURE.dailyLeft} ${Math.max(0, 2 - adventure.dailyCount)}/2`
        )
      );
      meta.appendChild(
        h(
          'span',
          'adv-meta-chip',
          `${ADVENTURE.food}：${foodId ? ADVENTURE.foodStock + store.foodTotal() + ADVENTURE.foodUnit : ADVENTURE.noFood}`
        )
      );
      panel.appendChild(meta);

      const list = h('div', 'adv-tier-list');
      for (const tier of ADVENTURE_TIERS) {
        const lock = tierLock(tier, data);
        const card = h('button', 'adv-tier');
        card.type = 'button';
        card.dataset.tier = tier.id;
        const top = h('div', 'adv-tier-top');
        top.appendChild(h('span', 'adv-tier-name', tier.name));
        top.appendChild(h('span', 'adv-tier-time', formatTierDuration(tier)));
        card.appendChild(top);
        const base = h('div', 'adv-tier-base');
        base.appendChild(
          h(
            'span',
            'adv-tier-line',
            tier.fixedMaterials
              ? `${ADVENTURE.materials} ${Object.entries(tier.fixedMaterials)
                  .map(([id, count]) => `${MATERIAL_NAMES[id as keyof typeof MATERIAL_NAMES]} ${count}`)
                  .join(' · ')} · ${ADVENTURE.resonance} ${tier.resonance}`
              : `${ADVENTURE.materials} ${formatRange(tier.materials)} · ${ADVENTURE.ingredients} ${formatRange(tier.ingredients)} · ${ADVENTURE.resonance} ${tier.resonance}`
          )
        );
        base.appendChild(
          h(
            'span',
            'adv-tier-risk',
            `${ADVENTURE.risk} ${Math.round(adventureRisk(tier) * 100)}%`
          )
        );
        card.appendChild(base);

        const dailyBlocked = adventure.dailyCount >= 2;
        if (!lock.ok) {
          card.classList.add('is-locked');
          card.appendChild(h('span', 'adv-tier-note', lock.text));
          card.addEventListener('click', () => this.cb.toast(lock.text));
        } else if (dailyBlocked) {
          card.classList.add('is-locked');
          card.appendChild(h('span', 'adv-tier-note', ADVENTURE.maxDaily));
          card.addEventListener('click', () => this.cb.toast(ADVENTURE.maxDaily));
        } else if (!foodId) {
          card.classList.add('is-locked');
          card.appendChild(h('span', 'adv-tier-note', ADVENTURE.noFood));
          card.addEventListener('click', () => this.cb.toast(ADVENTURE.noFood));
        } else {
          card.addEventListener('click', () => {
            emit('ui.tap');
            close();
            this.showConfirm(tier);
          });
        }
        list.appendChild(card);
      }
      panel.appendChild(list);
      return panel;
    });
  }

  private showConfirm(tier: AdventureTierDef): void {
    const store = this.cb.getStore();
    let foodId = store.defaultFood();
    this.openModal(
      (close) => {
        const panel = h('div', 'panel adv-confirm');
        panel.appendChild(h('div', 'panel-kicker', ADVENTURE.confirmTitle));
        panel.appendChild(h('h2', 'panel-title', tier.name));
        const now = Date.now();
        const rows = h('div', 'adv-confirm-rows');
        rows.appendChild(
          h(
            'div',
            'adv-confirm-row',
            `${ADVENTURE.returnAt} ${clockLabel(now + tierDurationMs(tier))}`
          )
        );
        rows.appendChild(
          h(
            'div',
            'adv-confirm-row',
            `${ADVENTURE.risk} ${Math.round(adventureRisk(tier) * 100)}%`
          )
        );
        panel.appendChild(rows);

        panel.appendChild(h('div', 'section-title', ADVENTURE.food));
        const foods = h('div', 'adv-food-row');
        for (const food of FEED.foods) {
          const stock = store.foodCount(food.id);
          const chip = h(
            'button',
            `adv-food-chip${food.id === foodId ? ' is-selected' : ''}`,
            `${food.name} · ${ADVENTURE.foodStock}${stock}${ADVENTURE.foodUnit}`
          );
          chip.type = 'button';
          if (stock <= 0) {
            chip.classList.add('is-off');
            chip.setAttribute('aria-disabled', 'true');
          } else {
            chip.addEventListener('click', () => {
              foodId = food.id;
              foods.querySelectorAll('.adv-food-chip').forEach((node) => {
                node.classList.toggle('is-selected', node === chip);
              });
              emit('ui.tap');
            });
          }
          foods.appendChild(chip);
        }
        panel.appendChild(foods);
        panel.appendChild(h('p', 'locked-hint', `${ADVENTURE.dryFood} ${store.dryFoodCount()}`));
        panel.appendChild(h('p', 'locked-hint', ADVENTURE.foodHint));
        panel.appendChild(h('p', 'adv-warn', ADVENTURE.awayHint));

        const row = h('div', 'confirm-actions');
        const cancel = h('button', 'btn btn-ghost', ADVENTURE.cancel);
        cancel.type = 'button';
        cancel.addEventListener('click', () => {
          close();
          this.showPanel();
        });
        const go = h('button', 'btn btn-primary', ADVENTURE.dispatch);
        go.type = 'button';
        go.addEventListener('click', () => {
          const chosen = foodId ?? FEED.foods[0].id;
          if (!foodId && store.dryFoodCount() <= 0) {
            this.cb.toast(ADVENTURE.noFood);
            return;
          }
          const active = store.dispatchAdventure(tier.id, chosen);
          if (!active) {
            this.cb.toast(ADVENTURE.awayBlock);
            return;
          }
          emit('ui.tap');
          close();
          this.cb.onChanged();
          this.cb.toast(
            `${ADVENTURE.away} · ${ADVENTURE.returnAt} ${clockLabel(active.returnAt)}`
          );
        });
        row.appendChild(cancel);
        row.appendChild(go);
        panel.appendChild(row);
        return panel;
      },
      false
    );
  }

  private showRecall(): void {
    const store = this.cb.getStore();
    this.openModal(
      (close) => {
        const panel = h('div', 'panel confirm-panel');
        panel.appendChild(h('div', 'panel-kicker', ADVENTURE.recall));
        panel.appendChild(h('p', 'panel-sub', ADVENTURE.recallWarn));
        const row = h('div', 'confirm-actions');
        const cancel = h('button', 'btn btn-ghost', ADVENTURE.cancel);
        cancel.type = 'button';
        cancel.addEventListener('click', () => {
          close();
          this.showPanel();
        });
        const ok = h('button', 'btn btn-danger', ADVENTURE.recallConfirm);
        ok.type = 'button';
        ok.addEventListener('click', () => {
          const pending = store.recallAdventure();
          close();
          if (!pending) {
            this.cb.toast(ADVENTURE.awayBlock);
            return;
          }
          this.cb.onChanged();
          this.showReturn();
        });
        row.appendChild(cancel);
        row.appendChild(ok);
        panel.appendChild(row);
        return panel;
      },
      false
    );
  }

  showReturn(): void {
    const store = this.cb.getStore();
    const pending = store.data.adventure.pendingResult;
    if (!pending) return;
    const tier = findTier(pending.tierId);
    const title = pending.bigSuccess
      ? ADVENTURE.bigSuccess
      : pending.recalled
        ? ADVENTURE.recalledTitle
        : pending.earlyReturn
          ? ADVENTURE.earlyReturn
          : ADVENTURE.pending;
    this.openModal(
      (close) => {
        const panel = h('div', 'panel adv-return');
        panel.appendChild(h('div', 'panel-kicker', tier?.name ?? ADVENTURE.title));
        panel.appendChild(h('h2', 'panel-title', title));

        const main = h('div', 'adv-main');
        main.appendChild(
          h(
            'div',
            'adv-main-row',
            `${ADVENTURE.materials} ${formatItems(pending.materialItems, MATERIAL_NAMES)}`
          )
        );
        main.appendChild(
          h(
            'div',
            'adv-main-row',
            `${ADVENTURE.ingredients} ${formatItems(pending.ingredientItems, INGREDIENT_NAMES)}`
          )
        );
        main.appendChild(
          h(
            'div',
            'adv-main-row',
            `${ADVENTURE.resonance} +${pending.base.resonance + pending.bonus.resonance}`
          )
        );
        panel.appendChild(main);

        if (pending.rareId) {
          const rare = h('div', 'adv-rare');
          rare.appendChild(h('span', 'adv-rare-label', ADVENTURE.rare));
          rare.appendChild(h('span', 'adv-rare-name', REWARDS[pending.rareId]?.name ?? pending.rareId));
          panel.appendChild(rare);
        }

        if (pending.eventIds.length > 0) {
          panel.appendChild(h('div', 'section-title', ADVENTURE.eventLog));
          const log = h('div', 'adv-log');
          const items = pending.eventIds
            .map((id) => findEvent(id))
            .filter((event): event is NonNullable<typeof event> => event !== null);
          const render = (limit: number) => {
            log.replaceChildren();
            items.slice(0, limit).forEach((event) => {
              const row = h('div', `adv-log-row kind-${event.kind}`);
              row.appendChild(h('span', 'adv-log-text', event.text));
              log.appendChild(row);
            });
          };
          render(1);
          panel.appendChild(log);
          if (items.length > 1) {
            const expand = h('button', 'adv-expand', ADVENTURE.expand);
            expand.type = 'button';
            let open = false;
            expand.addEventListener('click', () => {
              open = !open;
              render(open ? items.length : 1);
              expand.textContent = open ? ADVENTURE.collapse : ADVENTURE.expand;
            });
            panel.appendChild(expand);
          }
        } else {
          panel.appendChild(h('p', 'adv-log-empty', ADVENTURE.noEvent));
        }

        const pet = h('button', 'btn btn-ghost btn-small adv-pet', ADVENTURE.pet);
        pet.type = 'button';
        pet.addEventListener('click', () => {
          this.cb.onTouchHead();
        });
        panel.appendChild(pet);

        const row = h('div', 'confirm-actions');
        const claim = h('button', 'btn btn-primary', ADVENTURE.claim);
        claim.type = 'button';
        claim.addEventListener('click', () => {
          const result = store.claimAdventure();
          if (!result) return;
          emit('ui.tap');
          close();
          this.cb.onChanged();
          const gained = result.resonanceGained;
          this.cb.toast(
            result.capped
              ? ADVENTURE.capped
              : `${ADVENTURE.claim} · ${ADVENTURE.resonance} +${gained}`
          );
          this.cb.onGoalCheck();
        });
        const again = h('button', 'btn btn-small', ADVENTURE.again);
        again.type = 'button';
        again.addEventListener('click', () => {
          const result = store.claimAdventure();
          if (!result) return;
          close();
          this.cb.onChanged();
          this.showPanel();
        });
        row.appendChild(again);
        row.appendChild(claim);
        panel.appendChild(row);
        return panel;
      },
      false
    );
  }

  showOffline(events: OfflineEvent[], onDone: () => void): void {
    const store = this.cb.getStore();
    this.openModal(
      (close) => {
        const panel = h('div', 'panel offline-panel');
        panel.appendChild(h('div', 'panel-kicker', ADVENTURE.offlineTitle));
        panel.appendChild(h('p', 'panel-sub', ADVENTURE.offlineSub));
        const list = h('div', 'offline-list');
        events.forEach((event) => {
          const row = h('div', `offline-row kind-${event.kind}`);
          row.appendChild(h('span', 'offline-dot'));
          row.appendChild(h('span', 'offline-text', event.text));
          list.appendChild(row);
        });
        panel.appendChild(list);
        const row = h('div', 'confirm-actions');
        const skip = h('button', 'btn btn-ghost', ADVENTURE.offlineSkip);
        skip.type = 'button';
        skip.addEventListener('click', () => {
          store.data.offline.events = [];
          store.persistImmediate();
          close();
          onDone();
        });
        const claim = h('button', 'btn btn-primary', ADVENTURE.offlineClaim);
        claim.type = 'button';
        claim.addEventListener('click', () => {
          store.data.offline.events = [];
          store.persistImmediate();
          emit('ui.tap');
          close();
          onDone();
        });
        row.appendChild(skip);
        row.appendChild(claim);
        panel.appendChild(row);
        return panel;
      },
      false
    );
  }
}
