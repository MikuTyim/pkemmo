import { audio } from './audio';
import { FEED_ANIM_MS, SPECIES_INIT } from './core/constants';
import { isGoalReady } from './core/logic';
import {
  clearStoredSave,
  loadSave,
  loadSettings,
  newSave,
  persistSave,
  persistSettings,
} from './core/save';
import type { ActionId, SaveData, Settings } from './core/save';
import { Store, type BlockReason } from './core/store';
import { CREATE, FEED, HOME, MEMORY, RHYTHM, TOAST } from './core/strings';
import { MemoryGame } from './minigames/memory';
import { RhythmGame } from './minigames/rhythm';
import { Scene } from './render/scene';
import { CreateFlow, type CreateDraft } from './ui/create';
import { h } from './ui/dom';
import { HomeView } from './ui/home';
import { lookFromSave } from './ui/look';
import { OverlayHost, paintFood } from './ui/overlays';

const REASON_TEXT: Record<BlockReason, string> = {
  locked: TOAST.clockLocked,
  ap: TOAST.noAp,
  cooldown: TOAST.cooldown,
  feedLimit: TOAST.feedLimit,
  full: TOAST.full,
};

export class App {
  private scene = new Scene();
  private store: Store | null = null;
  private home: HomeView | null = null;
  private createFlow: CreateFlow | null = null;
  private overlays: OverlayHost;
  private screenLayer: HTMLDivElement;
  private settings: Settings;
  private ctx: CanvasRenderingContext2D;
  private dpr: number;
  private lastTs = 0;
  private busy = false;
  private lastLocked = false;
  private gameHud: HTMLDivElement | null = null;
  private gameTools: HTMLDivElement | null = null;
  private ghStat: HTMLElement | null = null;
  private ghTime: HTMLElement | null = null;
  private feedStage: HTMLDivElement | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private uiRoot: HTMLElement,
    private frame: HTMLElement
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d unavailable');
    this.ctx = ctx;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = 720 * this.dpr;
    canvas.height = 1280 * this.dpr;
    canvas.style.width = '720px';
    canvas.style.height = '1280px';

    this.settings = loadSettings();
    audio.setVolume(this.settings.volume);

    this.screenLayer = h('div', 'screen-layer');
    uiRoot.appendChild(this.screenLayer);
    this.overlays = new OverlayHost(uiRoot, {
      getStore: () => {
        if (!this.store) throw new Error('store unavailable');
        return this.store;
      },
      getVolume: () => this.settings.volume,
      setVolume: (v) => {
        this.settings = { ...this.settings, volume: v };
        audio.setVolume(v);
        persistSettings(this.settings);
      },
      clearSave: () => this.clearAll(),
    });

    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 720;
      const y = ((e.clientY - rect.top) / rect.height) * 1280;
      this.scene.pointerDown(x, y);
    });
    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 720;
      const y = ((e.clientY - rect.top) / rect.height) * 1280;
      this.scene.pointerMove(x, y);
    });
    const endDrag = (): void => this.scene.pointerUp();
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', endDrag);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    this.scene.onPet = (part) => {
      if (part === 'head') this.overlays.toast(HOME.petHead);
      else if (part === 'body') this.overlays.toast(HOME.petBody);
      else this.overlays.toast(HOME.petTail);
    };
    this.scene.onScrubDone = () => {
      if (!this.store) return;
      const gain = this.store.addClean(60);
      if (gain > 0) {
        this.overlays.toast(HOME.cleanDone);
        this.scene.setAction('shake', 1200);
      }
    };

    this.fit();
    window.addEventListener('resize', () => this.fit());
    window.addEventListener('orientationchange', () => this.fit());
    window.visualViewport?.addEventListener('resize', () => this.fit());
    this.setAccent(null);

    const save = loadSave();
    if (save) this.bootSave(save);
    else this.showCreate();

    window.setInterval(() => {
      this.store?.tick();
      if (this.store?.consumeStreakNotice()) {
        this.overlays.toast(TOAST.streak);
      }
      this.home?.update();
      this.updateGameHud();
    }, 200);

    window.addEventListener('beforeunload', () => {
      this.store?.persist();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.store?.persist();
    });

    requestAnimationFrame(this.loop);
  }

  private fit(): void {
    const s = Math.min(window.innerWidth / 720, window.innerHeight / 1280);
    this.frame.style.transform = `translate(-50%, -50%) scale(${s})`;
  }

  private setAccent(hex: string | null): void {
    const color = hex ?? '#6F8F6A';
    const raw = color.replace('#', '');
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    this.frame.style.setProperty('--accent', color);
    this.frame.style.setProperty('--accent-ink', lum > 150 ? '#2B2A28' : '#FBF7EE');
  }

  private loop = (ts: number): void => {
    const dt = this.lastTs > 0 ? Math.min(48, ts - this.lastTs) : 16;
    this.lastTs = ts;
    this.scene.update(dt);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, 720, 1280);
    this.scene.draw(this.ctx);
    requestAnimationFrame(this.loop);
  };

  private bootSave(save: SaveData): void {
    const store = new Store(save);
    this.store = store;
    store.subscribe(() => this.onStoreChange());
    this.lastLocked = store.locked;
    this.enterHome(true);
    if (store.locked) {
      window.setTimeout(() => this.overlays.toast(TOAST.clockLocked), 500);
    }
    if (store.consumeStreakNotice()) {
      window.setTimeout(() => this.overlays.toast(TOAST.streak), 900);
    }
  }

  private onStoreChange(): void {
    this.refreshLook();
    this.home?.update();
    if (!this.store) return;
    if (this.store.locked && !this.lastLocked) {
      this.overlays.toast(TOAST.clockLocked);
    }
    this.lastLocked = this.store.locked;
  }

  private refreshLook(): void {
    if (!this.store) return;
    const look = lookFromSave(this.store.data);
    this.scene.setLook(look);
    this.scene.mood = this.store.data.mood;
    this.scene.fullness = this.store.data.fullness;
    this.scene.setDecor(this.store.data.inventory.decor);
    this.setAccent(look.color);
  }

  private enterHome(withGoal: boolean): void {
    if (!this.store) return;
    this.scene.setMode('home');
    this.scene.entrance = 1;
    this.refreshLook();
    this.screenLayer.classList.remove('is-hidden');
    this.home = new HomeView(this.store, {
      onAction: (id) => this.handleAction(id),
      onSettings: () => this.overlays.showSettings(),
      onStatus: () => this.overlays.showStatus(),
      onWardrobe: () => this.overlays.showWardrobe(),
      onShop: () => this.overlays.showShop(),
      onGoal: () => {
        if (this.store && isGoalReady(this.store.data)) {
          this.overlays.showGoal(() => {
            this.home?.update();
          });
        }
      },
    });
    this.screenLayer.replaceChildren(this.home.el);
    if (withGoal && isGoalReady(this.store.data)) {
      window.setTimeout(() => {
        this.overlays.showGoal(() => {
          this.home?.update();
        });
      }, 420);
    }
  }

  private showCreate(): void {
    this.scene.setMode('create');
    this.scene.setLook(null);
    this.scene.entrance = 1;
    this.screenLayer.classList.remove('is-hidden');
    this.createFlow = new CreateFlow(
      (look) => {
        this.scene.setMode('create');
        this.scene.setLook(look);
        this.scene.entrance = 1;
        this.setAccent(look ? look.color : null);
      },
      (draft) => this.confirmCreate(draft)
    );
    this.screenLayer.replaceChildren(this.createFlow.el);
    this.home = null;
  }

  private confirmCreate(draft: CreateDraft): void {
    const now = Date.now();
    const data = newSave({
      name: draft.name,
      species: draft.species,
      colorIndex: draft.colorIndex,
      appearance: draft.appearance,
      stats: { ...SPECIES_INIT[draft.species] },
      now,
    });
    persistSave(data);
    const store = new Store(data, now);
    this.store = store;
    store.subscribe(() => this.onStoreChange());
    this.lastLocked = false;
    this.busy = true;

    this.scene.setLook(lookFromSave(data));
    this.scene.mood = data.mood;
    this.setAccent(lookFromSave(data).color);
    this.scene.setMode('home');
    this.scene.startEntrance();
    this.screenLayer.replaceChildren();
    this.createFlow = null;

    const entrance = h('div', 'entrance-overlay');
    entrance.appendChild(h('div', 'entrance-mark'));
    entrance.appendChild(h('div', 'entrance-text', CREATE.entrance));
    this.uiRoot.appendChild(entrance);
    audio.match();

    window.setTimeout(() => {
      entrance.classList.add('is-out');
      window.setTimeout(() => entrance.remove(), 420);
      this.enterHome(false);
      this.busy = false;
    }, 1650);
  }

  private handleAction(id: ActionId): void {
    if (!this.store || this.busy) return;
    const check = this.store.canAct(id);
    if (!check.ok) {
      audio.error();
      this.toastReason(check.reason);
      return;
    }
    if (id === 'feed') {
      this.openFeed();
      return;
    }
    this.busy = true;
    const started = this.store.beginAction(id);
    if (!started.ok) {
      this.busy = false;
      audio.error();
      this.toastReason(started.reason);
      return;
    }
    this.startGame(id);
  }

  private startGame(id: ActionId): void {
    this.screenLayer.classList.add('is-hidden');
    this.scene.setMode('game');
    if (id === 'study') {
      this.scene.game = new MemoryGame((pairs, remain) => this.finishStudy(pairs, remain));
      this.buildGameHud('study');
    } else {
      this.scene.game = new RhythmGame((hits) => this.finishPlay(hits));
      this.buildGameHud('play');
    }
  }

  private buildGameHud(kind: 'study' | 'play'): void {
    this.clearGameHud();
    const hud = h('div', 'game-hud');
    const text = h('div', 'gh-text');
    text.appendChild(
      h('div', 'gh-title', kind === 'study' ? MEMORY.title : RHYTHM.title)
    );
    text.appendChild(
      h('div', 'gh-sub', kind === 'study' ? MEMORY.sub : RHYTHM.sub)
    );
    hud.appendChild(text);
    const right = h('div', 'gh-right');
    this.ghStat = h('span', 'gh-stat');
    this.ghTime = h('span', 'gh-time');
    right.appendChild(this.ghStat);
    right.appendChild(this.ghTime);
    hud.appendChild(right);
    this.uiRoot.appendChild(hud);
    this.gameHud = hud;

    if (kind === 'study') {
      const tools = h('div', 'game-tools');
      const early = h('button', 'btn btn-small', MEMORY.earlyEnd);
      early.type = 'button';
      early.addEventListener('click', () => {
        this.scene.game?.endEarly?.();
      });
      tools.appendChild(early);
      this.uiRoot.appendChild(tools);
      this.gameTools = tools;
    }
    this.updateGameHud();
  }

  private updateGameHud(): void {
    const game = this.scene.game;
    if (!game || !this.ghStat || !this.ghTime) return;
    const info = game.hud();
    this.ghStat.textContent = info.stat;
    this.ghTime.textContent = info.time;
  }

  private clearGameHud(): void {
    this.gameHud?.remove();
    this.gameHud = null;
    this.gameTools?.remove();
    this.gameTools = null;
    this.ghStat = null;
    this.ghTime = null;
  }

  private clearGame(): void {
    this.scene.game = null;
    this.scene.setMode('home');
    this.screenLayer.classList.remove('is-hidden');
    this.clearGameHud();
    this.scene.triggerHappy(1600);
    this.refreshLook();
  }

  private finishStudy(pairs: number, remainMs: number): void {
    if (!this.store) return;
    this.clearGame();
    const reward = this.store.finishStudy(pairs, remainMs);
    this.showReward(reward);
  }

  private finishPlay(hits: number): void {
    if (!this.store) return;
    this.clearGame();
    const reward = this.store.finishPlay(hits);
    this.showReward(reward);
  }

  private showReward(reward: ReturnType<Store['finishStudy']>): void {
    this.busy = true;
    if (reward.capped) this.overlays.toast(TOAST.dailyCap);
    this.overlays.showResult(reward, () => this.afterResult(reward));
  }

  private afterResult(reward: ReturnType<Store['finishStudy']>): void {
    const store = this.store;
    if (!store) {
      this.busy = false;
      return;
    }
    const afterLevel = () => {
      if (isGoalReady(store.data)) {
        this.overlays.showGoal(() => this.finishRewardSequence());
      } else {
        this.finishRewardSequence();
      }
    };
    if (reward.levels.length > 0) {
      this.scene.triggerHappy(3200);
      this.overlays.showLevelUp(store.data.level, reward.unlocks, reward, afterLevel);
    } else {
      afterLevel();
    }
  }

  private finishRewardSequence(): void {
    this.busy = false;
    this.home?.update();
    this.refreshLook();
  }

  private openFeed(): void {
    this.overlays.showFeed((foodId) => {
      if (!this.store) return;
      const started = this.store.beginAction('feed');
      if (!started.ok) {
        audio.error();
        this.toastReason(started.reason);
        return;
      }
      this.busy = true;
      this.playFeed(foodId);
    });
  }

  private playFeed(foodId: string): void {
    const index = Math.max(
      0,
      FEED.foods.findIndex((f) => f.id === foodId)
    );
    const food = FEED.foods[index];
    const stage = h('div', 'feed-stage');
    const card = h('div', 'feed-stage-card');
    const cvs = h('canvas', 'feed-stage-icon');
    cvs.width = 300;
    cvs.height = 300;
    paintFood(cvs, index);
    card.appendChild(cvs);
    card.appendChild(h('div', 'feed-stage-name', food.name));
    card.appendChild(h('div', 'feed-stage-note', FEED.eating));
    const track = h('div', 'feed-progress');
    track.appendChild(h('div', 'feed-progress-fill'));
    card.appendChild(track);
    stage.appendChild(card);
    this.uiRoot.appendChild(stage);
    this.feedStage = stage;
    audio.feed();
    this.scene.setExpression('happy', FEED_ANIM_MS);
    this.scene.setAction('eat', FEED_ANIM_MS);

    window.setTimeout(() => {
      stage.remove();
      this.feedStage = null;
      if (!this.store) {
        this.busy = false;
        return;
      }
      const reward = this.store.finishFeed();
      this.showReward(reward);
    }, FEED_ANIM_MS);
  }

  private toastReason(reason?: BlockReason): void {
    if (!reason) return;
    this.overlays.toast(REASON_TEXT[reason]);
  }

  private clearAll(): void {
    clearStoredSave();
    this.store = null;
    this.home = null;
    this.busy = false;
    this.lastLocked = false;
    this.scene.game = null;
    this.scene.setLook(null);
    this.scene.setMode('create');
    this.setAccent(null);
    this.overlays.closeAll();
    this.clearGameHud();
    if (this.feedStage) {
      this.feedStage.remove();
      this.feedStage = null;
    }
    this.showCreate();
  }
}
