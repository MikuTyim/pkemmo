import { DAILY_GOAL_EXP, FEED_ANIM_MS, SPECIES_INIT } from './core/constants.ts';
import { emit } from './core/events.ts';
import { isGoalReady } from './core/logic.ts';
import { orderDef, orderProgress } from './core/orders.ts';
import { newSave, type ActionId, type SaveData, type TouchKind } from './core/save.ts';
import { SaveRepository, type StorageLike } from './core/saveStore.ts';
import { Store, type BlockReason, type BootSettlement, type TouchResult } from './core/store.ts';
import { logEvent, telemetrySummary, track } from './core/telemetry.ts';
import {
  ADVENTURE,
  ALBUM,
  CREATE,
  ERROR,
  FEED,
  GUIDE,
  MEMORY,
  RHYTHM,
  SAVE_STATE,
  TIPS,
  TOAST,
  TOUCH,
  VISITOR,
  WEEK,
} from './core/strings.ts';
import { dayIndex, dayKey, formatDayLabel, formatTimer, weekdayLabel } from './core/time.ts';
import { MATERIAL_NAMES, type AdventureMaterial } from './core/adventure.ts';
import type { GameData } from './data/index.ts';
import { MemoryGame } from './minigames/memory.ts';
import { RhythmGame } from './minigames/rhythm.ts';
import { Scene } from './render/scene.ts';
import { yardViewportLayout } from './render/yard.ts';
import {
  DPR_MAX,
  Viewport,
  measureElement,
  readSafeInsets,
} from './render/viewport.ts';
import { AdventureOverlay } from './ui/adventure.ts';
import { CreateFlow, type CreateDraft } from './ui/create.ts';
import { mountCover } from './ui/components.ts';
import { h } from './ui/dom.ts';
import { downloadText } from './ui/download.ts';
import { mountErrorScreen, type ErrorAction } from './ui/errorScreen.ts';
import { GuideBar } from './ui/guide.ts';
import { lookFromSave, puppetFromLook, puppetFromSave } from './ui/look.ts';
import { OverlayHost, paintFood } from './ui/overlays.ts';
import { AlbumPage } from './ui/pages/album.ts';
import { CodexPage } from './ui/pages/codex.ts';
import { DailyPage } from './ui/pages/daily.ts';
import { DecorPage } from './ui/pages/decor.ts';
import { DressPage } from './ui/pages/dress.ts';
import { JournalPage } from './ui/pages/journal.ts';
import { ShopPage } from './ui/pages/shop.ts';
import { YardPage } from './ui/pages/yard.ts';
import { ALL_PAGE_IDS, Router, type PageId } from './ui/router.ts';
import { Shell } from './ui/shell.ts';

const REASON_TEXT: Record<BlockReason, string> = {
  locked: TOAST.clockLocked,
  feedLimit: TOAST.feedLimit,
  away: TOAST.away,
  noFood: TOAST.noFood,
};

export class App {
  private frame: HTMLElement;
  private canvas: HTMLCanvasElement;
  private uiRoot: HTMLElement;
  private appRoot: HTMLElement;
  private data: GameData;
  private scene: Scene;
  private viewport = new Viewport();
  private repo: SaveRepository;
  private store: Store | null = null;
  private shell: Shell | null = null;
  private decorPage: DecorPage | null = null;
  private router = new Router();
  private overlays: OverlayHost;
  private guide: GuideBar;
  private guideBuyBaseline = 0;
  private returnTipTimer = 0;
  private adventure: AdventureOverlay;
  private screenLayer: HTMLDivElement;
  private createFlow: CreateFlow | null = null;
  private ctx: CanvasRenderingContext2D;
  private lastTs = 0;
  private busy = false;
  private lastLocked = false;
  private gameHud: HTMLDivElement | null = null;
  private gameTools: HTMLDivElement | null = null;
  private ghStat: HTMLElement | null = null;
  private ghTime: HTMLElement | null = null;
  private feedStage: HTMLDivElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private suppressPersist = false;
  private cover: { finish: () => void } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    frame: HTMLElement,
    data: GameData,
    storage?: StorageLike | null
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d unavailable');
    this.ctx = ctx;
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.frame = frame;
    this.appRoot = frame.parentElement ?? document.body;
    this.data = data;
    this.repo = new SaveRepository(storage ?? this.defaultStorage());
    this.cover = mountCover(uiRoot);

    this.screenLayer = h('div', 'screen-layer');
    uiRoot.appendChild(this.screenLayer);
    this.scene = new Scene(this.viewport);
    this.applyViewport();

    this.overlays = new OverlayHost(uiRoot, {
      getStore: () => {
        if (!this.store) throw new Error('store unavailable');
        return this.store;
      },
      clearSave: () => this.clearAll(),
      exportText: () => (this.store ? this.repo.exportText(this.store.data) : ''),
      importText: (text) => {
        const result = this.repo.importText(text, Date.now());
        if (result.ok) {
          // 导入后马上重载，阻止卸载时把内存里的旧档写回去
          this.suppressPersist = true;
          this.store = null;
        }
        return result;
      },
      openCodex: () => this.router.select('codex'),
      touch: (kind) => this.handleTouch(kind),
      motionEnabled: () => this.store?.data.ui.motion !== false,
      toggleMotion: () => this.toggleMotion(),
      replayGuide: () => this.replayGuide(),
      contentRevision: this.data.revision,
    });

    this.guide = new GuideBar({
      onAction: () => this.guideAction(),
      onSkip: () => this.skipGuide(),
    });
    this.uiRoot.appendChild(this.guide.el);

    this.adventure = new AdventureOverlay(uiRoot, {
      getStore: () => {
        if (!this.store) throw new Error('store unavailable');
        return this.store;
      },
      toast: (text) => this.overlays.toast(text),
      onChanged: () => {
        this.updateChrome();
        this.refreshLook();
      },
      onTouchHead: () => this.handleTouch('head'),
      onGoalCheck: () => this.afterAdventure(),
    });

    this.bindViewport();
    this.canvas.addEventListener('pointerdown', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * this.viewport.width;
      const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * this.viewport.height;
      this.scene.pointerDown(x, y);
    });

    this.boot();

    window.setInterval(() => {
      const store = this.store;
      if (!store) return;
      store.tick();
      // S4 共处：单槽开出的场景交给舞台绘制，2.5 s 后 Store 清空
      this.scene.cozy = store.showcase.slot === 'cozy' ? store.showcase.scene : null;
      // 访客心跳：离开/包裹随时处理，判定只在玩家停在小院时触发
      const beforeVisitor = store.data.visitors.current?.id ?? '';
      store.visitorTick(Date.now(), this.router.currentPage === 'yard');
      const arrived = store.currentVisitor();
      if (arrived && arrived.id !== beforeVisitor) {
        this.overlays.toast(`${arrived.name}：${store.arrivalLine('visitor')}`);
      }
      // 兽客心跳：独立判定与停留，门口只给人客
      const beforeBeast = store.currentBeast();
      store.beastTick(Date.now(), this.router.currentPage === 'yard');
      const beast = store.currentBeastCard();
      if (beast && beast.id !== beforeBeast) {
        this.overlays.toast(`${beast.name}：${store.arrivalLine('beast')}`);
      }
      const returned = store.checkAdventureReturn();
      if (returned) {
        this.refreshLook();
        this.overlays.toast(ADVENTURE.pending);
        if (!this.busy && this.router.currentPage === 'yard') {
          this.adventure.showReturn();
        }
      }
      this.updateChrome();
      this.updateGameHud();
    }, 200);

    window.addEventListener('beforeunload', () => this.persistNow());
    window.addEventListener('pagehide', () => this.persistNow());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.persistNow();
    });

    requestAnimationFrame(this.loop);
    this.installDebugBridge();
  }

  /** QA 调试开关：只有 ?debug=1 时暴露，正式游玩不出现任何入口 */
  private installDebugBridge(): void {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') !== '1') return;
    // P-11 §13：仅 dev 构建挂载；正式单文件即使带 ?debug=1 也不暴露
    const env = (import.meta as unknown as { env?: { DEV?: boolean; MODE?: string } }).env;
    if (!env?.DEV && env?.MODE !== 'development') return;
    const bridge = {
      state: () => this.store?.data ?? null,
      store: () => this.store,
      telemetry: () => telemetrySummary(),
      forceVisitor: (id?: string) => this.store?.debugForceVisitor(id ?? null) ?? null,
      leaveVisitor: () => this.store?.debugLeaveVisitor() ?? false,
      resetVisitor: () => this.store?.debugResetVisitorMiss(),
      place: (id: string, cx: number, cy: number, rot?: number) =>
        this.store?.debugPlace(id, cx, cy, rot ?? 0) ?? false,
      forceBeast: (id: string | null) => this.store?.debugForceBeast(id) ?? null,
      setDay: (key: string | null) => this.store?.debugSetDay(key) ?? null,
      pickBeast: (options?: Parameters<Store['debugPickBeast']>[1]) =>
        this.store?.debugPickBeast(Date.now(), options) ?? null,
      pool: (options?: Parameters<Store['debugPool']>[1]) =>
        this.store?.debugPool(Date.now(), options) ?? null,
      claimGift: () => this.store?.claimDoorGift() ?? null,
      // 批次 8：兽客观测（只读状态 + 内存注入，均不落盘）
      arriveBeast: (id?: string | null) =>
        this.store?.debugArriveBeast(id ?? null) ?? null,
      beastTick: (allowJudge?: boolean) =>
        this.store?.beastTick(Date.now(), allowJudge ?? true) ?? false,
      interactBeast: () => this.store?.interactBeast() ?? null,
      beastCard: () => this.store?.currentBeastCard() ?? null,
      beastState: () => this.store?.data.beast ?? null,
      // 批次 9：相册 / 观察文 / 二级页观测（只读或内存写入，均不落盘）
      photo: () => this.store?.takePhoto() ?? null,
      album: () => this.store?.data.album ?? null,
      visits: (id: string) => this.store?.albumVisits(id) ?? 0,
      observations: () =>
        this.store
          ? this.data.roster.map((entry) => ({
              id: entry.id,
              name: entry.name,
              family: entry.family,
              ...this.store!.observationState(entry.id),
            }))
          : [],
      openAlbum: () => this.router.openSub('album'),
      openCodex: () => this.router.select('codex'),
      toast: (text: string) => this.overlays.toast(text),
    };
    (window as unknown as Record<string, unknown>).__pkemmo = bridge;
    // P-11 §13：QA 可直接调用 window.debugPlace(...)，同样只在 ?debug=1 下挂载
    const globals = window as unknown as Record<string, unknown>;
    globals.debugPlace = (id: string, cx: number, cy: number, rot?: number) =>
      this.store?.debugPlace(id, cx, cy, rot ?? 0) ?? false;
    globals.debugForceBeast = (id: string | null) =>
      this.store?.debugForceBeast(id) ?? null;
    globals.debugSetDay = (key: string | null) => this.store?.debugSetDay(key) ?? null;
    globals.debugPickBeast = (options?: Parameters<Store['debugPickBeast']>[1]) =>
      this.store?.debugPickBeast(Date.now(), options) ?? null;
    globals.debugPool = (options?: Parameters<Store['debugPool']>[1]) =>
      this.store?.debugPool(Date.now(), options) ?? null;
    globals.debugArriveBeast = (id: string | null = null) =>
      this.store?.debugArriveBeast(id) ?? null;
    globals.debugBeastTick = (allowJudge = true) =>
      this.store?.beastTick(Date.now(), allowJudge) ?? false;
    globals.debugInteractBeast = () => this.store?.interactBeast() ?? null;
    globals.debugPhoto = () => this.store?.takePhoto() ?? null;
    globals.debugAlbum = () => this.store?.data.album ?? null;
    globals.debugVisits = (id: string) => this.store?.albumVisits(id) ?? 0;
    globals.debugOpenAlbum = () => this.router.openSub('album');
  }

  private defaultStorage(): StorageLike | null {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  private boot(): void {
    track('open');
    logEvent('session_start');
    const now = Date.now();
    const loaded = this.repo.load(now);
    if (loaded.status === 'ok') {
      if (loaded.migratedFrom !== null) {
        this.repo.write(loaded.data, now);
      }
      this.repo.backupIfNewDay(loaded.data, now);
      this.bootSave(loaded.data);
      return;
    }
    if (loaded.status === 'empty') {
      this.showCreate();
      return;
    }
    if (loaded.status === 'corrupt') {
      this.showSaveError(loaded.raw, loaded.detail);
      return;
    }
    this.showCreate();
    window.setTimeout(() => this.overlays.toast(SAVE_STATE.unavailable), 300);
  }

  private bindViewport(): void {
    const onResize = () => this.applyViewport();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(onResize);
      this.resizeObserver.observe(this.frame);
    }
  }

  private applyViewport(): void {
    const size = measureElement(this.frame);
    const dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
    this.viewport.update(size.width, size.height, dpr, readSafeInsets(this.frame));
    this.canvas.width = this.viewport.backingWidth;
    this.canvas.height = this.viewport.backingHeight;
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.scene.resize(this.viewport);
  }

  private persistNow(): void {
    if (this.suppressPersist) return;
    this.store?.persist();
    this.repo.flush(Date.now());
  }

  private bootSave(save: SaveData): void {
    track('create');
    const now = Date.now();
    const lastSeen = save.lastSeenAt;
    const store = new Store(
      save,
      now,
      (data, at) => this.repo.scheduleWrite(data, at),
      (data, at) => this.repo.write(data, at)
    );
    this.store = store;
    store.subscribe(() => this.onStoreChange());
    store.syncCodex(now);
    store.awardAchievements(now);
    this.lastLocked = store.locked;
    this.buildShell();
    // 新档赠件：只在 owned/placed 都为空时发一次，旧档与刷新都不会双赠
    store.grantStarter(now);
    const settled: BootSettlement = store.settleBoot(lastSeen, now);
    const offlineEvents = store.data.offline.events.filter((event) => !event.claimed);
    // W2-11：离开 ≥5 分钟或跨天即算“回来”，30 秒内给回访卡
    const returning = offlineEvents.length > 0 || settled.slices.totalMs >= 5 * 60 * 1000;
    this.enterHome(!settled.adventure && !returning);
    if (settled.adventure) {
      window.setTimeout(() => this.adventure.showReturn(), 460);
    } else if (returning) {
      window.setTimeout(() => this.showReturnCard(offlineEvents), 460);
    }
    if (store.locked) {
      window.setTimeout(() => this.overlays.toast(TOAST.clockLocked), 500);
    }
  }

  /** W2-11 回访卡：离线小事 + 今日三件新事（目标／来客／包裹）+ 明日预告 */
  private showReturnCard(events: ReturnType<Store['settleBoot']>['offline']): void {
    const store = this.store;
    if (!store) return;
    const data = store.data;
    data.offline.events = [];
    store.persistImmediate();
    this.overlays.showReturnCard(
      {
        lines: events.map((event) => event.text),
        goalLeft: Math.max(0, DAILY_GOAL_EXP - data.dailyExp),
        goalReady: isGoalReady(data),
        chance: store.visitorChanceToday(),
        gifts: store.doorGiftCount(),
        dryFood: store.dryFoodCount(),
        hungry: data.creature.needs.fullness < 30,
      },
      () => this.openGoal()
    );
  }

  private afterAdventure(): void {
    const events = this.store?.data.offline.events.filter((event) => !event.claimed) ?? [];
    if (events.length > 0) {
      this.showReturnCard(events);
      return;
    }
    this.openGoal();
  }

  private onStoreChange(): void {
    this.store?.syncCodex();
    this.store?.awardAchievements();
    this.refreshLook();
    this.updateChrome();
    if (!this.store) return;
    if (this.store.locked && !this.lastLocked) {
      this.overlays.toast(TOAST.clockLocked);
    }
    this.lastLocked = this.store.locked;
  }

  private updateChrome(): void {
    if (!this.store || !this.shell) return;
    const now = Date.now();
    this.shell.updateTop(
      {
        day: dayIndex(this.store.data.createdAt, now),
        date: formatDayLabel(dayKey(now)),
        weekday: weekdayLabel(dayKey(now)),
      },
      this.store.data.wallet.coins
    );
    this.shell.setCanBack(this.router.canBack);
    this.shell.setDots(this.computeDots());
    this.shell.updatePages();
    this.advanceGuide();
    this.syncGuide();
  }

  /** 红点：小院=远行归来，日常=目标可领，装扮=可免费领取，图鉴/手帐=有新内容 */
  private computeDots(): Partial<Record<PageId, boolean>> {
    const store = this.store;
    if (!store) return {};
    const data = store.data;
    const wearSlots = ['head', 'body', 'hand', 'foot', 'back', 'accessory'] as const;
    const freePart = this.data.parts.some(
      (part) => wearSlots.includes(part.slot as (typeof wearSlots)[number]) &&
        !store.ownsPart(part.id) && store.isPartFree(part.id)
    );
    const freePattern = this.data.patterns.some(
      (pattern) => !store.hasPattern(pattern.id) && store.isPatternUnlocked(pattern.id)
    );
    const unplaced = data.homestead.owned.some(
      (id) => !data.homestead.placed.some((item) => item.furnitureId === id)
    );
    return {
      yard: !!data.adventure.pendingResult || unplaced,
      daily: isGoalReady(data),
      dress: freePart || freePattern,
      codex: store.hasNewCodex(),
      journal: store.hasNewJournal(),
    };
  }

  /* ---------------- 首次引导 G1-G3 ---------------- */

  /** G3 预算可行：余额 ≥60 且商城还有 ≤60 的可买件；否则降级为看一件商品 */
  private canBuyForGuide(): boolean {
    const store = this.store;
    if (!store) return false;
    if (store.data.wallet.coins < 60) return false;
    return this.data.parts.some((part) => part.price <= 60 && !store.ownsPart(part.id));
  }

  private applyMotion(): void {
    const on = this.store?.data.ui.motion !== false;
    this.frame.classList.toggle('no-motion', !on);
  }

  private toggleMotion(): void {
    const store = this.store;
    if (!store) return;
    store.data.ui.motion = store.data.ui.motion === false;
    store.persist();
    this.applyMotion();
  }

  /** 设置页「重看引导」：从摸头重新走一遍 */
  private replayGuide(): void {
    const store = this.store;
    if (!store) return;
    store.data.ui.guide = { step: 1, done: false, bought: false, viewed: false };
    this.guideBuyBaseline = store.data.wallet.purchases.length;
    store.persist();
    this.router.select('yard');
    this.syncGuide(true);
  }

  private skipGuide(): void {
    const store = this.store;
    if (!store) return;
    store.data.ui.guide.done = true;
    store.persist();
    this.guide.hide();
  }

  private guideAction(): void {
    const store = this.store;
    if (!store) return;
    const step = store.data.ui.guide.step;
    if (step === 1) {
      if (this.router.currentPage === 'yard') this.handleTouch('head');
      else this.router.select('yard');
    } else if (step === 2) this.router.select('daily');
    else if (step === 3) this.openShop();
    else this.router.select('dress');
  }

  /** 引导推进：G1 摸头 → G2 看日常 → G3 买一件 → G4 穿上；降级直接完成 */
  private advanceGuide(): void {
    const store = this.store;
    if (!store) return;
    const guide = store.data.ui.guide;
    if (guide.done) return;
    if (guide.step === 2 && this.router.currentPage === 'daily') {
      guide.step = 3;
      guide.bought = false;
      guide.viewed = false;
      this.guideBuyBaseline = store.data.wallet.purchases.length;
      store.persist();
      return;
    }
    if (guide.step === 3) {
      // 先看是否已经买过：买完余额可能低于 60，不能因此落进降级分支
      if (store.data.wallet.purchases.length > this.guideBuyBaseline) {
        guide.bought = true;
        guide.step = 4;
        store.persist();
        return;
      }
      if (!this.canBuyForGuide() && guide.viewed) {
        guide.done = true;
        store.persist();
      }
      return;
    }
    if (guide.step === 4) {
      const slots = store.data.wardrobe.slots;
      const wearing =
        slots.head !== null ||
        slots.body !== null ||
        slots.hand !== null ||
        slots.foot !== null ||
        slots.back !== null ||
        slots.accessory !== null;
      if (wearing) {
        guide.done = true;
        store.persist();
      }
    }
  }

  private syncGuide(force = false): void {
    const store = this.store;
    if (!store) return;
    const guide = store.data.ui.guide;
    if (guide.done || this.overlays.hasModal()) {
      this.guide.hide();
      return;
    }
    let title = '';
    let hint = '';
    let action = '';
    let stepKey = '';
    if (guide.step === 1) {
      // 不在小院时不提示「摸头」，改成先回小院
      const onYard = this.router.currentPage === 'yard';
      title = onYard ? GUIDE.step1 : GUIDE.step1Elsewhere;
      hint = onYard ? GUIDE.step1Hint : GUIDE.step1ElsewhereHint;
      action = onYard ? GUIDE.step1Action : GUIDE.step1Back;
      stepKey = onYard ? 'g1' : 'g1-elsewhere';
    } else if (guide.step === 2) {
      title = GUIDE.step2;
      hint = GUIDE.step2Hint;
      action = GUIDE.step2Action;
      stepKey = 'g2';
    } else if (guide.step === 3) {
      if (this.canBuyForGuide()) {
        title = GUIDE.step3;
        hint = GUIDE.step3Hint;
        action = GUIDE.step3Action;
        stepKey = 'g3';
      } else {
        title = GUIDE.browse;
        hint = GUIDE.browseHint;
        action = GUIDE.browseAction;
        stepKey = 'g3-browse';
      }
    } else {
      title = GUIDE.step4;
      hint = GUIDE.step4Hint;
      action = GUIDE.step4Action;
      stepKey = 'g4';
    }
    this.guide.show(title, hint, action, `${stepKey}:${force ? 'forced' : 'auto'}`);
  }

  /** G1 完成：任意一次有效的摸头 */
  private completeGuideTouch(): void {
    const store = this.store;
    if (!store) return;
    const guide = store.data.ui.guide;
    if (guide.done || guide.step !== 1) return;
    guide.step = 2;
    store.persist();
    this.syncGuide(true);
  }

  /** G3 降级：玩家在商城操作了任意一个商品即算「查看一件商品」 */
  private inspectSku(_id: string): void {
    const store = this.store;
    if (!store) return;
    const guide = store.data.ui.guide;
    if (guide.done || guide.step !== 3) return;
    guide.viewed = true;
    store.persist();
  }

  /** 回归提示：第 2 天起，每次载入最多 1 条，总共最多 3 条，不打断小游戏 */
  private maybeShowReturnTip(): void {
    const store = this.store;
    if (!store || this.busy || this.scene.game) return;
    if (this.overlays.hasModal()) return;
    // 引导未走完时先不弹回归提示，避免两条提示叠在一起
    if (!store.data.ui.guide.done) return;
    if (dayIndex(store.data.createdAt, Date.now()) < 2) return;
    const tips = store.data.ui.tips;
    if (tips.length >= 3) return;
    const index = TIPS.findIndex((_text, i) => !tips.includes(`TIP-${i + 1}`));
    if (index < 0) return;
    tips.push(`TIP-${index + 1}`);
    store.persist();
    this.overlays.toast(TIPS[index]);
  }

  private openShop(): void {
    this.router.openSub('shop');
  }

  private buildShell(): void {
    const store = this.store;
    if (!store) return;
    this.router = new Router();
    this.shell = new Shell({
      onTab: (page) => {
        this.router.select(page);
      },
      onSettings: () => this.overlays.showSettings(),
      onBack: () => {
        this.router.back();
      },
      onCoins: () => this.openShop(),
    });
    this.router.subscribe((state) => {
      // W4-07 §8.8 screen_view：页面路径埋点，只存本机
      logEvent('screen_view', state.page);
      this.shell?.setActive(state.page);
      this.shell?.setCanBack(this.router.canBack);
      // 刷新后停在当前页：商城仍回装扮
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `#${state.page}`);
      }
      if (state.page !== 'decor') {
        // 离开布置页：丢弃未保存草稿，画面回到存档值
        this.decorPage?.leave();
        this.refreshLook();
      }
      if (state.page === 'codex') {
        window.setTimeout(() => {
          this.store?.markCodexSeen();
          this.updateChrome();
        }, 300);
      } else if (state.page === 'journal') {
        window.setTimeout(() => {
          this.store?.markJournalSeen();
          this.updateChrome();
        }, 300);
      }
      emit('nav.change');
    });

    this.shell.registerPage(
      'yard',
      new YardPage(store, {
        onStatus: () => this.overlays.showStatus(),
        onDaily: () => this.router.select('daily'),
        onTouch: (kind) => this.handleTouch(kind),
        onAdventure: () => this.openAdventure(),
        onDecorate: () => this.router.openSub('decor'),
        onVisitor: () => this.handleVisitor(),
        onBeast: () => this.handleBeast(),
        onPhoto: () => this.handlePhoto(),
        onGift: () => this.handleGift(),
        onToast: (text) => this.overlays.toast(text),
        getCreatureBounds: () => this.scene.creatureBounds(),
      })
    );
    this.shell.registerPage(
      'daily',
      new DailyPage(store, {
        onAction: (id) => this.handleAction(id),
        onGoal: () => this.openGoal(),
        onAdventure: () => this.openAdventure(),
        onOrderPick: (id) => store.pickOrder(id),
        onOrderClaim: () => {
          if (store.data.orderDone) {
            this.overlays.toast('今天已领');
            return;
          }          const picked = store.data.orderPicked ?? store.orderOptions[0]?.id ?? null;
          if (!picked) {
            this.overlays.toast('先选一项');
            return;
          }
          const def = orderDef(picked);
          if (!def || orderProgress(store.data, def.metric) < def.target) {
            this.overlays.toast('还没完成');
            return;
          }
          if (!store.data.orderPicked) store.pickOrder(picked);
          if (store.claimOrder()) track('order');
        },
        onWeek: () =>
          this.overlays.showWeek(store.weekInfo(), () => {
            const sign = store.claimWeekSign();
            this.overlays.toast(sign ? `${WEEK.signDone}：${sign.name}` : WEEK.signTaken);
          }),
      })
    );
    this.shell.registerPage('codex', new CodexPage(store, this.data));
    this.shell.registerPage(
      'dress',
      new DressPage(store, this.data, () => this.openShop(), (text) => this.overlays.toast(text))
    );
    this.shell.registerPage(
      'shop',
      new ShopPage(
        store,
        this.data,
        (text) => this.overlays.toast(text),
        () => this.router.select('dress'),
        (id) => this.inspectSku(id)
      )
    );
    this.shell.registerPage(
      'journal',
      new JournalPage(store, {
        onGoDaily: () => this.router.select('daily'),
        onAlbum: () => this.router.openSub('album'),
      })
    );
    this.shell.registerPage('album', new AlbumPage(store));
    this.decorPage = new DecorPage(store, {
      onToast: (text) => this.overlays.toast(text),
      getYardLayout: () => {
        const rect = this.frame.getBoundingClientRect();
        const layout = yardViewportLayout(this.viewport);
        return {
          ...layout,
          left: layout.left + rect.left,
          top: layout.top + rect.top,
        };
      },
      onPreview: (items) => this.scene.setYard(items),
    });
    this.shell.registerPage('decor', this.decorPage);

    this.screenLayer.replaceChildren(this.shell.el);
    this.shell.attachBelowTopbar(this.guide.el);
    const raw = window.location.hash.replace('#', '');
    const restored = (ALL_PAGE_IDS as string[]).includes(raw) ? (raw as PageId) : 'yard';
    if (restored === 'shop') {
      this.router.select('dress');
      this.router.openSub('shop');
    } else if (restored === 'decor') {
      this.router.select('yard');
      this.router.openSub('decor');
    } else if (restored === 'album') {
      this.router.select('journal');
      this.router.openSub('album');
    } else if (restored !== 'yard') {
      this.router.select(restored);
    } else {
      this.router.select('yard');
    }
    this.updateChrome();
  }

  private refreshLook(): void {
    if (!this.store) return;
    const look = lookFromSave(this.store.data);
    const away = !!this.store.data.adventure.active && !this.store.data.adventure.active.completed;
    this.scene.setLook(look);
    this.scene.setCreatureHidden(away);
    this.scene.setPuppet(away ? null : puppetFromSave(this.store.data));
    this.scene.setYard(
      this.decorPage?.previewItems() ?? this.store.data.homestead.placed
    );
    this.scene.mood = this.store.data.creature.needs.mood;
    this.setAccent(look.color);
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

  private enterHome(withGoal: boolean): void {
    if (!this.store || !this.shell) return;
    this.scene.setMode('home');
    this.scene.entrance = 1;
    this.refreshLook();
    this.screenLayer.classList.remove('is-hidden');
    this.shell.setVisible(true);
    this.shell.setActive(this.router.currentPage);
    this.store.visitorTick(Date.now(), true);
    this.store.beastTick(Date.now(), true);
    this.applyMotion();
    window.clearTimeout(this.returnTipTimer);
    this.returnTipTimer = window.setTimeout(() => this.maybeShowReturnTip(), 1600);
    if (withGoal && isGoalReady(this.store.data)) {
      window.setTimeout(() => this.openGoal(), 420);
    }
  }

  private openGoal(): void {
    if (!this.store) return;
    if (!isGoalReady(this.store.data)) return;
    this.overlays.showGoal(() => {
      this.updateChrome();
      this.maybeDaySummary();
    });
  }

  /** W2-11 今日小结：每个逻辑日第一次领完纪念后弹一次，含 4 个数字与明日预告 */
  private maybeDaySummary(): void {
    const store = this.store;
    if (!store) return;
    const data = store.data;
    if (!data.goalClaimed || data.ui.summaryDay === data.dayKey) return;
    data.ui.summaryDay = data.dayKey;
    store.persist();
    const key = data.dayKey;
    this.overlays.showDaySummary(
      {
        exp: Math.min(data.dailyExp, 180),
        furniture: data.homestead.placed.length,
        visitors: data.visitors.today.length,
        photos: data.album.entries.filter((entry) => entry.dayKey === key).length,
      },
      () => this.updateChrome()
    );
  }

  private showCreate(): void {
    this.scene.setMode('create');
    this.scene.setLook(null);
    this.scene.setPuppet(null);
    this.scene.setYard([]);
    this.scene.entrance = 1;
    this.scene.game = null;
    this.setAccent(null);
    this.screenLayer.classList.remove('is-hidden');
    this.createFlow = new CreateFlow(
      (look) => {
        this.scene.setMode('create');
        this.scene.setLook(look);
        this.scene.setPuppet(look ? puppetFromLook(look, look.colorIndex) : null);
        this.scene.entrance = 1;
        this.setAccent(look ? look.color : null);
      },
      (draft) => this.confirmCreate(draft)
    );
    this.screenLayer.replaceChildren(this.createFlow.el);
    this.shell = null;
    emit('create.enter');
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
    this.repo.write(data, now);
    const store = new Store(
      data,
      now,
      (next, at) => this.repo.scheduleWrite(next, at),
      (next, at) => this.repo.write(next, at)
    );
    this.store = store;
    store.subscribe(() => this.onStoreChange());
    store.awardAchievements(now);
    // W1-07 新档赠件必须走创建完成路径：与读档路径同一判据，只赠一次
    store.grantStarter(now);
    track('create');
    this.lastLocked = false;
    this.busy = true;

    this.scene.setLook(lookFromSave(data));
    this.scene.setCreatureHidden(false);
    this.scene.setPuppet(puppetFromSave(data));
    this.scene.mood = data.creature.needs.mood;
    this.setAccent(lookFromSave(data).color);
    this.scene.setMode('home');
    this.scene.startEntrance();
    this.screenLayer.replaceChildren();
    this.createFlow = null;
    this.buildShell();

    const entrance = h('div', 'entrance-overlay');
    entrance.appendChild(h('div', 'entrance-mark'));
    entrance.appendChild(h('div', 'entrance-text', CREATE.entrance));
    this.uiRoot.appendChild(entrance);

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
      this.toastReason(started.reason);
      return;
    }
    this.startGame(id);
  }

  private openAdventure(): void {
    if (!this.store) return;
    if (this.store.data.adventure.pendingResult) {
      this.adventure.showReturn();
      return;
    }
    this.adventure.showPanel();
  }

  private handleTouch(kind: TouchKind): void {
    const store = this.store;
    if (!store || this.busy) return;
    if (kind === 'feed') {
      const check = store.canAct('feed');
      if (!check.ok) {
        this.toastReason(check.reason);
        return;
      }
      const hit = store.noteHit();
      if (hit === 'antispam') {
        this.overlays.toast(TOUCH.lines['D-31']);
        return;
      }
      if (hit === 'away') {
        this.overlays.toast(`${ADVENTURE.away} ${formatTimer(store.adventureRemainingMs())}`);
        return;
      }
      if (hit === 'locked') {
        this.overlays.toast(TOAST.clockLocked);
        return;
      }
      this.openFeed();
      return;
    }
    const result = store.touch(kind);
    if (result.applied) {
      this.completeGuideTouch();
      track('touch');
    }
    this.showTouchResult(result);
  }

  /** 摸一下在场访客：当日首次 +3 羁绊，第三次只出感谢台词 */
  private handleVisitor(): void {
    const store = this.store;
    if (!store || this.busy) return;
    const def = store.currentVisitor();
    if (!def) return;
    const result = store.interactVisitor();
    if (!result) return;
    if (result.exhausted) {
      this.overlays.toast(VISITOR.thanks);
      return;
    }
    const index = result.bond > 0 ? 0 : 1;
    const line = def.arrivalLines[index] ?? def.arrivalLines[0] ?? def.intro;
    const suffix = result.bond > 0 ? `（${VISITOR.bondLabel} +${result.bond}）` : '';
    this.overlays.toast(`${line}${suffix}`);
  }

  /** 和院内兽客打招呼：首次互动结算材料与羁绊，结算后它自己离开 */
  private handleBeast(): void {
    const store = this.store;
    if (!store || this.busy) return;
    if (!store.currentBeast()) return;
    const result = store.interactBeast();
    if (!result) return;
    if (result.exhausted || !result.ok) {
      this.overlays.toast(result.line);
      return;
    }
    const parts: string[] = [];
    if (result.material) {
      const name = MATERIAL_NAMES[result.material.itemId as AdventureMaterial] ?? result.material.itemId;
      parts.push(`${name} ×${result.material.count}`);
    }
    if (result.bond > 0) parts.push(`羁绊 +${result.bond}`);
    this.overlays.toast(parts.length > 0 ? `${result.line}（${parts.join(' · ')}）` : result.line);
    this.updateChrome();
  }

  /** 和在场客人合影：写入相册，不改布置、不结束停留 */
  private handlePhoto(): void {
    const store = this.store;
    if (!store) return;
    const result = store.takePhoto();
    if (!result) {
      this.overlays.toast(ALBUM.noGuest);
      return;
    }
    this.overlays.toast(result.added ? ALBUM.taken : ALBUM.again);
    logEvent('guest_photo', result.subjectId);
    emit('album.photo');
  }

  /** 收下门口包裹：按当日材料配额入账，配额用尽时不加料也不假装收下 */
  private handleGift(): void {
    const claim = this.store?.claimDoorGift();
    if (!claim) return;
    if (claim.count <= 0) {
      this.overlays.toast(TOAST.materialQuota);
      return;
    }
    const name = MATERIAL_NAMES[claim.itemId as AdventureMaterial] ?? claim.itemId;
    this.overlays.toast(`${VISITOR.giftClaimed}：${name} ×${claim.count}`);
  }

  private showTouchResult(result: TouchResult): void {    if (result.reason === 'locked') {
      this.overlays.toast(TOAST.clockLocked);
      return;
    }
    if (result.reason === 'away') {
      this.overlays.toast(
        `${ADVENTURE.away} ${formatTimer(this.store?.adventureRemainingMs() ?? 0)}`
      );
      return;
    }
    const line = TOUCH.lines[result.lineId] ?? '';
    const parts: string[] = [];
    if (result.mood > 0) parts.push(`心情 +${result.mood}`);
    if (result.fullness > 0) parts.push(`饱食 +${result.fullness}`);
    if (result.neat > 0) parts.push(`整洁 +${result.neat}`);
    if (result.bond > 0) parts.push(`羁绊 +${result.bond}`);
    if (result.resonance > 0) parts.push(`共鸣 +${result.resonance}`);
    if (result.reason === 'exhausted' && parts.length === 0) parts.push('数值不再增加');
    if (result.factor !== undefined && result.factor < 1) parts.push(`整洁 ×${result.factor}`);
    if (result.reason === 'cooldown') parts.push('还在冷却');
    if (result.reason === 'antispam') parts.push('让它歇一会儿');
    this.overlays.toast(parts.length > 0 ? `${line}（${parts.join(' · ')}）` : line);
  }

  private startGame(id: ActionId): void {
    this.screenLayer.classList.add('is-hidden');
    this.scene.setMode('game');
    if (id === 'study') {
      emit('action.study.start');
      this.scene.game = new MemoryGame((pairs, remain) => this.finishStudy(pairs, remain), this.viewport);
      this.buildGameHud('study');
    } else {
      emit('action.play.start');
      this.scene.game = new RhythmGame((hits) => this.finishPlay(hits), this.viewport);
      this.buildGameHud('play');
    }
  }

  private buildGameHud(kind: 'study' | 'play'): void {
    this.clearGameHud();
    const hud = h('div', 'game-hud');
    const text = h('div', 'gh-text');
    text.appendChild(h('div', 'gh-title', kind === 'study' ? MEMORY.title : RHYTHM.title));
    text.appendChild(h('div', 'gh-sub', kind === 'study' ? MEMORY.sub : RHYTHM.sub));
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
    this.shell?.setVisible(true);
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
    track('action');
    this.busy = true;
    emit('result.show');
    if (reward.capped) this.overlays.toast(TOAST.dailyCap);
    if (reward.levels.length > 0 && this.store) {
      this.scene.triggerHappy(3200);
      this.overlays.showLevelUp(this.store.data.level, reward.unlocks, reward, () =>
        this.afterLevelReward()
      );
      return;
    }
    this.overlays.showResult(reward, () => this.afterResult());
  }

  private afterResult(): void {
    this.afterLevelReward();
  }

  private afterLevelReward(): void {
    const store = this.store;
    if (!store) {
      this.busy = false;
      return;
    }
    if (isGoalReady(store.data)) {
      this.overlays.showGoal(() => this.finishRewardSequence());
    } else {
      this.finishRewardSequence();
    }
  }

  private finishRewardSequence(): void {
    this.busy = false;
    this.updateChrome();
    this.refreshLook();
  }

  private openFeed(): void {
    if (!this.store) return;
    this.overlays.showFeed((foodId) => {
      const store = this.store;
      if (!store) return;
      // 扣食物与加数值一次原子写入，动画期间刷新不返还、不重复
      const reward = store.finishFeed(foodId);
      if (!reward) {
        this.toastReason(store.canAct('feed').reason);
        return;
      }
      this.busy = true;
      this.playFeed(foodId, reward);
    });
  }

  private playFeed(foodId: string, reward: ReturnType<Store['finishStudy']>): void {
    const index = Math.max(
      0,
      FEED.foods.findIndex((food) => food.id === foodId)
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
    emit('action.feed.start');
    this.scene.triggerHappy(2400);

    window.setTimeout(() => {
      stage.remove();
      this.feedStage = null;
      this.showReward(reward);
    }, FEED_ANIM_MS);
  }

  private toastReason(reason?: BlockReason): void {
    if (!reason) return;
    this.overlays.toast(REASON_TEXT[reason]);
  }

  private showSaveError(raw: string, detail: string): void {
    this.cover?.finish();
    const backups = this.repo.listBackups();
    const actions: ErrorAction[] = [];
    if (backups.length > 0) {
      const index = backups.length - 1;
      actions.push({
        label: `${ERROR.exportBackup}（${formatDayLabel(backups[index].dayKey)}）`,
        kind: 'primary',
        onClick: () => {
          const restored = this.repo.restoreBackup(index, Date.now());
          if (!restored) {
            mountErrorScreen(this.appRoot, {
              message: ERROR.noBackup,
              actions: [{ label: ERROR.retry, onClick: () => window.location.reload() }],
            });
            return;
          }
          window.location.reload();
        },
      });
    }
    actions.push({
      label: ERROR.exportRaw,
      kind: 'ghost',
      onClick: () => downloadText('qishou-save-recovery.json', raw),
    });
    actions.push({
      label: ERROR.restart,
      kind: 'danger',
      onClick: () => this.confirmRestartFromError(raw, detail),
    });
    mountErrorScreen(this.appRoot, {
      message: ERROR.saveBroken,
      detail,
      actions,
    });
  }

  private confirmRestartFromError(raw: string, detail: string): void {
    mountErrorScreen(this.appRoot, {
      message: ERROR.restartWarn,
      actions: [
        {
          label: ERROR.cancel,
          kind: 'ghost',
          onClick: () => this.showSaveError(raw, detail),
        },
        {
          label: ERROR.restartConfirm,
          kind: 'danger',
          onClick: () => {
            this.repo.clear();
            window.location.reload();
          },
        },
      ],
    });
  }

  private clearAll(): void {
    this.repo.clear();
    this.store = null;
    this.shell = null;
    this.busy = false;
    this.lastLocked = false;
    this.scene.game = null;
    this.scene.setLook(null);
    this.scene.setPuppet(null);
    this.scene.setMode('create');
    this.setAccent(null);
    this.overlays.closeAll();
    this.uiRoot.querySelectorAll('.modal-layer').forEach((node) => node.remove());
    this.clearGameHud();
    if (this.feedStage) {
      this.feedStage.remove();
      this.feedStage = null;
    }
    this.router = new Router();
    this.showCreate();
  }

  private loop = (ts: number): void => {
    const dt = this.lastTs > 0 ? Math.min(48, ts - this.lastTs) : 16;
    this.lastTs = ts;
    this.scene.update(dt);
    const vp = this.viewport;
    this.ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
    this.ctx.clearRect(0, 0, vp.width, vp.height);
    this.scene.draw(this.ctx);
    if (this.cover) {
      // 首帧已经画完，封面按最短 350ms / 最长 900ms 淡出
      this.cover.finish();
      this.cover = null;
    }
    requestAnimationFrame(this.loop);
  };
}
