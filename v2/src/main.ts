import './styles.css';
import { Camera, DEFAULT_ZOOM, OVERVIEW_THRESHOLD, OVERVIEW_ZOOM } from './core/camera.ts';
import {
  BUILDING_VARIANTS,
  FrameBuilder,
  type ActorData,
  type GhostItem,
  type PropData,
  type SceneData,
} from './core/scene.ts';
import { DECOR_MANIFEST } from './core/buildManifest.ts';
import {
  COLLAR_STATES,
  type CollarMeasurement,
  type CollarState,
  type CostumeVariantId,
} from './core/costume.ts';
import { createBuildScene, moveActorFree } from './core/buildScene.ts';
import {
  InnSession,
  type InnParams,
  type InnState,
  type InnTickResult,
  type InnTransitionRecord,
  type InnWorldProp,
  type InnWorldView,
} from './core/innLoop.ts';
import { ActorAnimator } from './core/rig.ts';
import { ACTOR_SCALE } from './core/actorGeometry.ts';
import { LIMITS } from './core/limits.ts';
import {
  BuildSession,
  decodeBuildSave,
  type BuildSnapshot,
  type Placement,
  type UndoResult,
} from './core/buildState.ts';
import type { AssetPack } from './core/buildManifest.ts';
import { loadBuildManifestAssets, missingAssetKeys } from './core/buildManifest.ts';
import { worldToTile, GRID_SIZE, UNLOCKED_SIZE, mapWorldBounds, tileDepth } from './core/iso.ts';
import { samplePalette, timeStateProgress, type TimeState } from './core/palette.ts';
import { LOGICAL_H, LOGICAL_W, RENDERER_NAME, type TimeOfDay } from './core/types.ts';
import { LayerFade, type LayerFadeDebug } from './core/layers.ts';
import {
  countDiscernibleInView,
  evaluateDiscern,
  footprintScreenWidth,
  type DiscernClass,
  type FirstScreenReport,
} from './core/discernibility.ts';
import type { CameraCoverage } from './core/camera.ts';
import { PointerInput } from './input/pointer.ts';
import { buildSkySet, buildSprites } from './render/sprites.ts';
import { loadBuildArtAtlas } from './render/buildArt.ts';
import { loadCostumeAtlas, measureCollar, type CostumeAtlas } from './render/costumeArt.ts';
import { loadDecorA04bSprites } from './render/decorArt.ts';
import { packAtlas } from './render/atlas.ts';
import { createRenderer, detectWebGL } from './render/factory.ts';
import type { Renderer, RenderView, SkySet, SpriteAtlas } from './render/types.ts';
import {
  runBenchmark,
  type BenchHost,
  type BenchResult,
  type BenchSample,
} from './bench/runner.ts';
import { resultsToCsv } from './bench/format.ts';
import { Hud, type LiveStats } from './ui/hud.ts';
import { SceneUi } from './ui/sceneUi.ts';
import { BuildPanel } from './ui/buildPanel.ts';
import { InnHud } from './ui/innHud.ts';
import type { TextBlock } from './ui/textLayer.ts';

/** 模块求值即视为「导航开始」之后的第一刻，用于统计首屏可交互时间 */
const bootStart = performance.now();

const TOD_TRANSITION_MS = 450;
const BUILD_SAVE_KEY = 'pkemmo-c03-build-v1';

class BenchApp implements BenchHost {
  readonly camera = new Camera();
  private readonly host: HTMLElement;
  private readonly hud: Hud;
  private readonly sceneUi: SceneUi;
  private readonly buildPanel: BuildPanel;
  private readonly layers = new LayerFade(OVERVIEW_THRESHOLD);
  private readonly scene: SceneData;
  private readonly builder: FrameBuilder;
  private readonly build: BuildSession;
  private readonly inn: InnSession;
  private readonly innHud: InnHud;
  private readonly guestActors = new Map<number, ActorData>();
  /** 玩家模式：默认开启；?debug=1 才显示渲染基准/压力入口（QA v1.1 P1） */
  private readonly playerMode =
    new URLSearchParams(location.search).get('debug') !== '1';
  private innManual = false;
  private atlas: SpriteAtlas | null = null;
  private costume: CostumeAtlas | null = null;
  private sky: SkySet | null = null;
  private skyCanvases: Record<TimeOfDay, HTMLCanvasElement> | null = null;
  private renderer: Renderer | null = null;
  private dpr = 2;
  private time: TimeState = {
    from: 'day',
    to: 'day',
    mix: 1,
    startedAt: 0,
    durationMs: 0,
  };
  private pointer: PointerInput | null = null;
  private paused = false;
  private benchRunning = false;
  private fpsEma = 0;
  private lastFrameAt = 0;
  private lastRenderMs = 0;
  private buildMsEma = 0;
  private drawMsEma = 0;
  private lastLiveAt = 0;
  private lastLabelAt = 0;
  private lastFadeAt = 0;
  private lastFadeDt = 0;
  private rafFrames = 0;
  private lastRafTs = 0;
  private lastOverview = false;
  private lastBuildMode = false;
  private pendingBuild = false;
  private buildMode = false;
  /** 当前选中的契兽/居民；非 null 时点/拖地面为自由站位，不吸附格 */
  private actorPick: number | null = null;
  private lastActorSaveAt = 0;
  private lastSample: BenchSample = {
    drawCalls: 0,
    items: 0,
    tilesVisible: 0,
    propsVisible: 0,
  };
  firstInteractiveMs = 0;
  lastResult: BenchResult | null = null;

  constructor(host: HTMLElement, hud: Hud, hudRoot: HTMLElement) {
    this.host = host;
    this.hud = hud;
    const bs = createBuildScene(20261218);
    this.scene = bs.scene;
    this.build = new BuildSession({
      initialProps: bs.scene.props,
      water: bs.water,
      road: bs.road,
      routeGuard: { wouldBlock: (cells, defId) => this.inn?.wouldBlock(cells, defId) ?? false },
    });
    this.inn = new InnSession({
      world: this.innWorld(),
      now: performance.now(),
      seed: 20261218,
      wood: {
        get: () => this.build.resourceState.wood,
        take: (n) => this.build.takeWood(n),
      },
      // §6.5.4：经济与建造同档持久化；经营侧只通过适配器读写
      economy: {
        getCoin: () => this.build.coin,
        addCoin: (n) => this.build.addCoin(n),
        getReputation: () => this.build.reputation,
        setReputation: (v) => this.build.setReputation(v),
      },
    });
    this.innHud = new InnHud(hudRoot);
    this.builder = new FrameBuilder(this.scene);
    this.sceneUi = new SceneUi(hudRoot, {
      onBuildEntry: () => this.requestBuild(),
      onOverview: () => this.enterOverview(),
      // §5.3.3 手动兜底：住一晚 = 切晨结算；开门迎客 = 回到昼继续接客
      onStayNight: () => this.setTimeOfDay('dawn'),
      onOpenDay: () => this.setTimeOfDay('day'),
    });
    this.sceneUi.setVisible(false);
    this.buildPanel = new BuildPanel(hudRoot, {
      onSelectBuilding: (id) => this.selectBuild(id, 'building'),
      onSelectDecor: (id) => this.selectBuild(id, 'decor'),
      onSelectActor: (id) => this.selectActor(id),
      onRotate: () => this.rotateBuild(),
      onMirror: () => this.mirrorBuild(),
      onMicroRotate: () => this.microRotateBuild(),
      onConfirm: (force) => this.confirmBuild(force),
      onUndo: () => this.undoBuild(),
      onCancel: () => this.cancelBuild(),
      onClose: () => this.closeBuild(),
      onTogglePack: () => this.toggleAssetPack(),
      onStress: () => this.stressFill(60),
    });
    this.buildPanel.close();
    this.sceneUi.setPlayerMode(this.playerMode);
    this.buildPanel.setPlayerMode(this.playerMode);
    if (this.playerMode) document.body.classList.add('player');
  }

  get rendererInfo(): string {
    return this.renderer ? this.renderer.info : RENDERER_NAME;
  }

  get fpsValue(): number {
    return this.fpsEma;
  }

  get buildMs(): number {
    return this.buildMsEma;
  }

  get drawMs(): number {
    return this.drawMsEma;
  }

  get lastFrameDrawCalls(): number {
    return this.lastSample.drawCalls;
  }

  get lastFrameItems(): number {
    return this.lastSample.items;
  }

  /** @returns 是否成功进入渲染循环；false 表示设备不支持（已展示提示页） */
  async boot(dpr: number): Promise<boolean> {
    this.dpr = dpr;
    this.camera.setViewport(LOGICAL_W, LOGICAL_H, dpr);
    // 玩家模式只用解锁区作为相机边界，避免 60×60 全图把初始客栈顶到屏幕最上沿被 HUD 遮住
    if (this.playerMode) this.camera.bounds = mapWorldBounds(UNLOCKED_SIZE);

    // 启动能力检测：失败直接展示「当前设备不支持」，不做降级
    const support = detectWebGL();
    if (!support.ok) {
      this.hud.showUnsupported(support.reason);
      return false;
    }

    const sprites = buildSprites();
    // ?wear=0 时保留接入前的 19 层素体路径，用于截图对比；默认接入 A-05 R-WEAR
    const wearEnabled = new URLSearchParams(location.search).get('wear') !== '0';
    let buildBase: Awaited<ReturnType<typeof loadBuildArtAtlas>> | null = null;
    try {
      // A-02/A-04a 真图：导入期已合成 1024 单页，启动直接铺底，程序化精灵再叠进同一张图集
      buildBase = await loadBuildArtAtlas();
      // A-04b 三十件装饰：按 trim 降到 1x 并入同一页的 DECOR 分区
      const decor = await loadDecorA04bSprites();
      sprites.push(...decor.sprites);
      // A-05 R-WEAR：5 部件 × 8 变体，挂进 atlas-actor 分区
      if (wearEnabled) {
        this.costume = await loadCostumeAtlas();
        sprites.push(...this.costume.sprites);
      }
      // manifest 加载器的资产校验：匾额/建筑引用的 key 必须在启动资产里，否则启动即失败
      loadBuildManifestAssets([...sprites.map((s) => s.name), ...buildBase.frames.keys()]);
    } catch (err) {
      document.title = 'MANIFEST_ASSET_MISSING';
      this.hud.showFatal(
        '启动资源加载 / 校验失败',
        err instanceof Error ? err.message : String(err),
      );
      return false;
    }
    this.atlas = packAtlas(sprites, 1024, buildBase ?? undefined);
    if (this.costume) {
      this.builder.setCostume({
        enabled: true,
        layerOrder: this.costume.meta.layerOrder,
        variants: this.costume.meta.variants.map((v) => v.id),
        collarState: 'collarClasp',
      });
    }
    this.sky = buildSkySet();
    this.skyCanvases = { dawn: this.sky.dawn, day: this.sky.day, night: this.sky.night };

    try {
      this.renderer = await createRenderer(this.host, this.atlas, this.sky, dpr);
    } catch (err) {
      this.host.replaceChildren();
      this.hud.showUnsupported(
        `WebGL 渲染器初始化失败：${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
    this.hud.setRendererInfo(this.renderer.info);
    this.hud.setPlayerMode(this.playerMode);

    this.sceneUi.setVisible(true);
    this.sceneUi.setOverview(false);
    this.sceneUi.setMix(1, 0);
    this.sceneUi.setCameraInfo(this.camera.zoom, false);
    this.sceneUi.showHint(this.playerHint());

    this.loadBuild();
    this.build.tick(Date.now());
    this.syncBuildScene();
    if (this.playerMode) this.focusPlayer(performance.now(), false);
    this.bindInput();
    this.renderOnce(performance.now());
    this.updateLabels();
    this.firstInteractiveMs = performance.now() - bootStart;
    this.startLoop();
    return true;
  }

  setDpr(dpr: number): void {
    this.dpr = dpr;
    this.camera.setViewport(LOGICAL_W, LOGICAL_H, dpr);
    this.renderer?.resize(dpr);
    this.hud.setDpr(dpr);
    this.renderOnce(performance.now());
  }

  setTimeOfDay(tod: TimeOfDay): void {
    const now = performance.now();
    // G-01：450ms 过渡开始即关闭到店；到期事件在 enterPeriod 统一处理
    this.inn.beginTransition();
    this.time = {
      from: this.time.to,
      to: tod,
      mix: 0,
      startedAt: now,
      durationMs: TOD_TRANSITION_MS,
    };
    this.hud.setTimeOfDay(tod);
    this.sceneUi.setManualPeriod(tod);
  }

  resetCamera(): void {
    this.buildMode = false;
    this.sceneUi.setBuildMode(false);
    this.buildPanel.close();
    this.build.clearSelection();
    this.builder.setGhost([]);
    if (this.playerMode) this.focusPlayer(performance.now(), true);
    else this.camera.reset(performance.now());
    this.sceneUi.showHint(this.playerHint());
  }

  /** 玩家模式默认取景：解锁区居中，客栈落在 HUD 下方的安全区 */
  private focusPlayer(now: number, animate: boolean): void {
    this.camera.bounds = mapWorldBounds(UNLOCKED_SIZE);
    this.camera.moveTo(0, 240, 0.72, now, animate ? 260 : 0);
  }

  private playerHint(): string {
    if (!this.playerMode) return '拖拽平移 · 双指缩放 · 双击回中 · 底部「建造」进入工坊';
    return '客人白天自动到店 · 「住一晚」结算退房 · 攒 60 铜钱可建新客栈';
  }

  /** 基准用：立即切到目标态并强制出一帧，返回耗时（含一帧渲染） */
  switchTimeOfDay(tod: TimeOfDay): number {
    const t0 = performance.now();
    this.inn.beginTransition();
    this.inn.enterPeriod(tod, t0);
    this.time = { from: this.time.to, to: tod, mix: 1, startedAt: t0, durationMs: 0 };
    this.renderOnce(t0);
    this.hud.setTimeOfDay(tod);
    return performance.now() - t0;
  }

  driveStressCamera(nowMs: number): void {
    const t = nowMs * 0.001;
    const b = this.camera.bounds;
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    this.camera.setCenter(cx + Math.sin(t * 0.62) * 230, cy + Math.sin(t * 0.41 + 1.3) * 90);
    // 0.62 ~ 1.38：全程停在可操作区间，避免压力测试反复穿越总览阈值
    this.camera.setZoom(1.0 + Math.sin(t * 0.33) * 0.38);
  }

  meta(): { renderer: string; rendererInfo: string; dpr: number } {
    return { renderer: 'pixi', rendererInfo: this.rendererInfo, dpr: this.dpr };
  }

  renderFrame(nowMs: number): BenchSample {
    return this.renderOnce(nowMs);
  }

  private renderOnce(nowMs: number): BenchSample {
    const b0 = performance.now();
    const palette = samplePalette(this.time);
    const frame = this.builder.build(this.camera, nowMs, palette, this.camera.viewport);
    const buildMs = performance.now() - b0;
    const fromKey = this.time.from;
    const toKey = this.time.to;
    const view: RenderView = {
      palette,
      skyFrom: this.skyCanvases![fromKey],
      skyTo: this.skyCanvases![toKey],
      skyFromKey: fromKey,
      skyToKey: toKey,
      skyMix: this.time.mix >= 1 ? 0 : this.time.mix,
      camera: { x: this.camera.x, y: this.camera.y, zoom: this.camera.zoom },
    };
    const d0 = performance.now();
    this.renderer?.draw(frame, view);
    const drawMs = performance.now() - d0;
    this.buildMsEma = this.buildMsEma === 0 ? buildMs : this.buildMsEma * 0.9 + buildMs * 0.1;
    this.drawMsEma = this.drawMsEma === 0 ? drawMs : this.drawMsEma * 0.9 + drawMs * 0.1;
    this.lastSample = {
      drawCalls: this.renderer?.drawCalls ?? 0,
      items: frame.count,
      tilesVisible: frame.stats.tilesVisible,
      propsVisible: frame.stats.propsVisible,
    };
    return this.lastSample;
  }

  private bindInput(): void {
    this.pointer?.dispose();
    this.host.style.touchAction = 'none';
    this.pointer = new PointerInput(this.host, {
      // 建造模式且已选中建筑/景致/角色时，单指拖动移动对象；双指仍可平移+缩放
      onPan: (dx, dy, multi) => {
        const holding = this.buildMode && (this.actorPick !== null || this.build.ghostState);
        if (!holding || multi) this.camera.panScreen(dx, dy);
      },
      onPinch: (scale, x, y) => this.camera.zoomAtScreen(scale, x, y),
      onWheel: (scale, x, y) => this.camera.zoomAtScreen(scale, x, y),
      onDoubleTap: () => this.resetCamera(),
      onTap: (x, y) => {
        if (!this.buildMode) return;
        if (this.actorPick !== null) this.updateActorFromScreen(x, y);
        else this.updateGhostFromScreen(x, y);
      },
      onDrag: (x, y) => {
        if (!this.buildMode) return;
        if (this.actorPick !== null) this.updateActorFromScreen(x, y);
        else if (this.build.ghostState) this.updateGhostFromScreen(x, y);
      },
    });
  }

  private startLoop(): void {
    this.lastFrameAt = performance.now();
    this.lastFadeAt = performance.now();
    const tick = (now: number): void => {
      requestAnimationFrame(tick);
      this.rafFrames += 1;
      this.lastRafTs = now;
      if (this.paused) return;
      // 相机与交叉淡入统一使用 performance.now 的真实 elapsed，避免 rAF 时间戳回退；
      // 渲染动画仍使用 rAF 的 now，保证帧内采样一致。
      const clock = performance.now();
      const dt = Math.max(0, clock - this.lastFadeAt);
      this.lastFadeAt = clock;
      this.lastFadeDt = dt;
      const moving = this.camera.advance(clock);
      if (!moving && this.pendingBuild) {
        this.pendingBuild = false;
        this.openBuild();
      }
      this.advanceTime(clock);
      // 施工计时按绝对 endsAt，与帧率无关；完工后同步场景与存档
      if (this.build.tick(Date.now())) {
        this.saveBuild();
        this.syncBuildScene();
      }
      // G-01：经营循环按绝对时间推进；先同步世界，再推进客人，最后到店刷新
      this.pumpInn(clock);
      const t0 = performance.now();
      this.renderOnce(now);
      this.lastRenderMs = performance.now() - t0;
      this.updateSceneUi(clock, dt);
      this.updateLiveStats(now);
    };
    requestAnimationFrame(tick);
  }

  private advanceTime(now: number): void {
    if (this.time.mix >= 1) return;
    this.time.mix = timeStateProgress(this.time, now);
    if (this.time.mix >= 1) {
      this.time.from = this.time.to;
      this.time.mix = 1;
      // 过渡结束：应用排队事件，再按新时段规则放行到店
      this.inn.enterPeriod(this.time.to, now);
    }
  }

  /** 每帧注入真实 dt 推进总览交叉淡入；200ms 更新一次相机读数与建筑名占位墨块 */
  private updateSceneUi(now: number, dtMs: number): void {
    this.layers.tick(this.camera.zoom, dtMs);
    this.sceneUi.setMix(this.layers.normalOpacity, this.layers.overviewOpacity);

    const overview = this.layers.overviewTarget;
    if (overview !== this.lastOverview) {
      this.lastOverview = overview;
      this.sceneUi.setOverview(overview);
      if (overview && this.buildMode) {
        this.buildMode = false;
        this.sceneUi.setBuildMode(false);
      }
    }
    if (this.buildMode !== this.lastBuildMode) {
      this.lastBuildMode = this.buildMode;
      this.sceneUi.setBuildMode(this.buildMode);
    }
    if (overview) {
      this.sceneUi.showHint('总览态：只读，建造 / 摆放已禁用');
    } else if (this.pendingBuild) {
      this.sceneUi.showHint('返回操作视角…');
    } else if (this.buildMode) {
      this.sceneUi.showHint(
        this.actorPick !== null
          ? '角色自由站位：点/拖地面，不吸附格'
          : '建造模式：点/拖地面移动幽灵 · 旋转/镜像后放置',
      );
    } else {
      this.sceneUi.showHint(this.playerHint());
    }

    if (now - this.lastLabelAt < 200) return;
    this.lastLabelAt = now;
    this.sceneUi.setCameraInfo(this.camera.zoom, this.camera.isOverview);
    this.updateLabels();
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
  }

  /** 建筑名占位墨块：取离屏幕中心最近的三栋，真实文字层接入后替换 setLabels 实现 */
  private updateLabels(): void {
    const cam = this.camera;
    const candidates: Array<{ d: number; block: TextBlock }> = [];
    for (const p of this.scene.props) {
      const s = cam.worldToScreen(p.gx, p.gy);
      if (s.x < 28 || s.x > LOGICAL_W - 28) continue;
      const labelY = s.y - p.h * cam.zoom - 6;
      if (labelY < 150 || labelY > LOGICAL_H - 250) continue;
      const dx = s.x - LOGICAL_W / 2;
      const dy = s.y - LOGICAL_H / 2;
      candidates.push({
        d: dx * dx + dy * dy,
        block: {
          id: `bld-${p.id}`,
          text: p.label ?? BUILDING_VARIANTS[p.variant].label,
          x: s.x,
          y: labelY,
          alpha: 0.72,
        },
      });
    }
    candidates.sort((a, b) => a.d - b.d);
    this.sceneUi.setLabels(candidates.slice(0, 3).map((c) => c.block));
  }

  enterOverview(): void {
    this.buildMode = false;
    this.sceneUi.setBuildMode(false);
    this.buildPanel.close();
    this.build.clearSelection();
    this.actorPick = null;
    this.buildPanel.setActorPick(null);
    this.builder.setGhost([]);
    this.camera.moveZoomTo(OVERVIEW_ZOOM, performance.now(), 360);
    this.sceneUi.showHint('总览态：只读，建造 / 摆放已禁用');
  }

  /** 建造入口：总览态先平滑 zoom 回 0.80，动画结束后再开启建造模式 */
  requestBuild(): void {
    const now = performance.now();
    if (!this.camera.canPlace) {
      this.pendingBuild = true;
      this.sceneUi.showHint('返回操作视角…');
      this.camera.moveZoomTo(DEFAULT_ZOOM, now, 300);
      return;
    }
    this.openBuild();
  }

  private openBuild(): void {
    this.buildMode = true;
    this.lastBuildMode = true;
    this.sceneUi.setBuildMode(true);
    this.buildPanel.open();
    this.buildPanel.refresh(this.build.snapshot());
    this.sceneUi.showHint('建造模式：点/拖地面移动幽灵 · 旋转/镜像后放置');
  }

  /** 建造数据变化后同步场景 props、幽灵、面板与标签 */
  private syncBuildScene(render = false): void {
    this.scene.props = this.build.allProps();
    this.builder.setGhost(this.build.ghostItems());
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
    this.updateLabels();
    // G-01 §9.2.5：confirm/undo 改动客栈后，同一帧同步房间并处理客人
    const now = performance.now();
    this.inn.syncWorld(this.innWorld(), now);
    const events = this.inn.drainEvents();
    if (events.length > 0) this.innHud.flash(events);
    this.innHud.update(this.inn.state());
    this.syncGuestActors();
    if (render) this.renderOnce(now);
  }

  /** G-01 世界视图：初始演示建筑 + 建造/景致，经营侧只读 */
  private innWorld(): InnWorldView {
    const props: InnWorldProp[] = [];
    this.build.initialProps.forEach((p, i) => {
      props.push({
        id: `init-${p.id}`,
        defId: defIdFromSprite(p.sprite),
        kind: p.kind === 'decor' ? 'decor' : p.kind === 'infra' ? 'infra' : 'building',
        fx: p.fx,
        fy: p.fy,
        fw: p.fw,
        fh: p.fh,
        done: true,
        // §9.2：初始演示客栈按 seq=0 计入；其余初始建筑依次排后
        seq: i,
      });
    });
    for (const p of this.build.placementsState) {
      props.push({
        id: p.id,
        defId: p.defId,
        kind: p.kind,
        fx: p.fx,
        fy: p.fy,
        fw: p.fw,
        fh: p.fh,
        done: p.state === 'done',
        seq: p.seq,
      });
    }
    return {
      grid: GRID_SIZE,
      unlocked: UNLOCKED_SIZE,
      water: this.build.water,
      props,
      environmentE: this.build.environment.e,
    };
  }

  private pumpInn(now: number): void {
    if (this.innManual) return;
    const woodBefore = this.build.resourceState.wood;
    const coinBefore = this.build.coin;
    const repBefore = this.build.reputation;
    const r = this.inn.tick(now, this.innWorld());
    // 经营木耗/铜钱/口碑走建造资源：变了就同帧落盘（§6.5.4）
    if (
      this.build.resourceState.wood !== woodBefore ||
      this.build.coin !== coinBefore ||
      this.build.reputation !== repBefore
    ) {
      this.saveBuild();
    }
    if (r.events.length > 0) this.innHud.flash(r.events);
    this.innHud.update(this.inn.state());
    this.syncGuestActors();
  }

  /** 可见客人 → 渲染用 ActorData；staying 不在列表，居民让位交给 FrameBuilder */
  private syncGuestActors(): void {
    const visible = this.inn.visibleGuests();
    const live = new Set<number>();
    const list: ActorData[] = [];
    for (const g of visible) {
      if (list.length >= LIMITS.maxOnscreenActors) break;
      live.add(g.id);
      let a = this.guestActors.get(g.id);
      if (!a) {
        a = {
          id: 1000 + g.id,
          gx: g.gx,
          gy: g.gy,
          seed: g.seed,
          scale: ACTOR_SCALE,
          animator: new ActorAnimator(g.seed, 0),
          depth: tileDepth(g.gx, g.gy) + 2,
          costumeVariant: g.variant,
        };
        this.guestActors.set(g.id, a);
      }
      a.gx = g.gx;
      a.gy = g.gy;
      a.depth = tileDepth(g.gx, g.gy) + 2;
      list.push(a);
    }
    for (const id of [...this.guestActors.keys()]) {
      if (!live.has(id)) this.guestActors.delete(id);
    }
    this.builder.setGuestActors(list);
  }

  private updateGhostFromScreen(sx: number, sy: number): void {
    const w = this.camera.screenToWorld(sx, sy);
    const t = worldToTile(w.x, w.y);
    this.build.moveGhost(t.gx, t.gy);
    this.builder.setGhost(this.build.ghostItems());
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
  }

  /** 选中契兽/居民：清掉建筑幽灵，进入自由站位 */
  selectActor(id: number): void {
    if (!this.scene.actors.some((a) => a.id === id)) return;
    this.build.clearSelection();
    this.builder.setGhost([]);
    this.actorPick = id;
    this.buildPanel.setActorPick(id);
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
    this.sceneUi.showHint('角色自由站位：点/拖地面，不吸附格');
  }

  /** 世界坐标 → 小数格坐标，不做整格/半格吸附 */
  private updateActorFromScreen(sx: number, sy: number): void {
    if (this.actorPick === null) return;
    const w = this.camera.screenToWorld(sx, sy);
    const t = worldToTile(w.x, w.y);
    if (!moveActorFree(this.scene.actors, this.actorPick, t.gx, t.gy)) return;
    const now = Date.now();
    if (now - this.lastActorSaveAt > 200) {
      this.lastActorSaveAt = now;
      this.saveBuild();
    }
    this.updateLabels();
    this.renderOnce(performance.now());
  }

  selectBuild(id: string, kind: 'building' | 'decor' = 'building'): void {
    this.actorPick = null;
    this.buildPanel.setActorPick(null);
    const g = kind === 'decor' ? this.build.selectDecor(id) : this.build.selectDef(id);
    if (!g) {
      this.buildPanel.setStatus('该资产包尚未到位或清单中没有此项', 'bad');
      return;
    }
    this.builder.setGhost(this.build.ghostItems());
    this.buildPanel.refresh(this.build.snapshot());
    this.sceneUi.showHint(
      g.validation.ok ? '幽灵预览：点/拖地面移动，旋转/镜像后放置' : g.validation.reason,
    );
  }

  rotateBuild(): void {
    this.build.rotate();
    this.builder.setGhost(this.build.ghostItems());
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
  }

  mirrorBuild(): void {
    this.build.mirror();
    this.builder.setGhost(this.build.ghostItems());
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
  }

  microRotateBuild(): void {
    this.build.microRotate();
    this.builder.setGhost(this.build.ghostItems());
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
  }

  confirmBuild(force = false): void {
    const r = this.build.confirm(Date.now(), force);
    if (r.needsConfirm) {
      this.buildPanel.showConfirm(true);
      return;
    }
    if (!r.ok) {
      this.buildPanel.setStatus(r.reason, 'bad');
      return;
    }
    this.buildPanel.showConfirm(false);
    this.saveBuild();
    this.syncBuildScene(true);
  }

  undoBuild(): void {
    const r: UndoResult = this.build.undo(Date.now());
    if (!r.ok) {
      this.buildPanel.setStatus(r.reason, 'bad');
      return;
    }
    this.saveBuild();
    this.syncBuildScene(true);
    this.buildPanel.setStatus(
      `${r.reason} · 返还 木${r.refund.wood}/石${r.refund.stone}/稀有${r.refund.rare}`,
      'ok',
    );
  }

  cancelBuild(): void {
    this.build.clearSelection();
    this.actorPick = null;
    this.buildPanel.setActorPick(null);
    this.builder.setGhost([]);
    this.buildPanel.showConfirm(false);
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
  }

  closeBuild(): void {
    this.buildMode = false;
    this.sceneUi.setBuildMode(false);
    this.buildPanel.close();
    this.build.clearSelection();
    this.actorPick = null;
    this.buildPanel.setActorPick(null);
    this.builder.setGhost([]);
    this.sceneUi.showHint('拖拽平移 · 双指缩放 · 双击回中 · 底部「建造」进入工坊');
    this.renderOnce(performance.now());
  }

  toggleAssetPack(): void {
    const has = this.build.packsState.includes('A-04a');
    this.build.setPacks(has ? ['A-02'] : ['A-02', 'A-04a']);
    this.buildPanel.refresh(this.build.snapshot());
    this.buildPanel.setStatus(
      has ? '已回到 A-02（4 类）' : '已启用 A-04a（10 类，manifest 驱动）',
      'ok',
    );
  }

  buildPackSet(packs: readonly AssetPack[]): void {
    this.build.setPacks(packs);
    this.buildPanel.refresh(this.build.snapshot());
  }

  stressFill(total = 60): number {
    const added = this.build.stressFill(total, Date.now());
    this.syncBuildScene(true);
    this.buildPanel.setStatus(`压力填充 +${added} 栋，当前 ${this.scene.props.length} 栋`, 'ok');
    return added;
  }

  buildSnapshot(): BuildSnapshot {
    return this.build.snapshot();
  }

  buildGhostItems(): GhostItem[] {
    return this.build.ghostItems();
  }

  buildProps(): PropData[] {
    return this.build.placedProps();
  }

  buildMove(gx: number, gy: number): void {
    this.build.moveGhost(gx, gy);
    this.builder.setGhost(this.build.ghostItems());
    if (this.buildPanel.isOpen) this.buildPanel.refresh(this.build.snapshot());
  }

  /** 自动化：选中角色并直接设自由坐标（保留小数，不吸附） */
  actorSelect(id: number): void {
    this.selectActor(id);
  }

  actorPlace(id: number, gx: number, gy: number): void {
    moveActorFree(this.scene.actors, id, gx, gy);
    this.saveBuild();
    this.renderOnce(performance.now());
  }

  actorState(): Array<{ id: number; gx: number; gy: number; depth: number }> {
    return this.scene.actors.map((a) => ({ id: a.id, gx: a.gx, gy: a.gy, depth: a.depth }));
  }

  /** manifest 资产校验结果：atlas 帧即启动预出资产，缺失 key 会在启动时被拦截 */
  manifestAssets(): { total: number; missing: string[]; usedPx: number; pagePx: number } {
    const frames = this.atlas ? [...this.atlas.frames.keys()] : [];
    const usedPx = this.atlas
      ? [...this.atlas.frames.values()].reduce((n, f) => n + f.w * f.h, 0)
      : 0;
    const pagePx = this.atlas ? this.atlas.size * this.atlas.size : 0;
    return { total: frames.length, missing: missingAssetKeys(frames), usedPx, pagePx };
  }

  /** A-05 换装：variant 只接受图集 JSON 里登记过的 v1–v8 */
  setCostumeVariant(variant: string): boolean {
    if (!this.costume || !this.costume.meta.variants.some((v) => v.id === variant)) return false;
    this.builder.setCostumeVariant(variant);
    this.renderOnce(performance.now());
    return true;
  }

  /** 领扣四档：void / body / collarBand / collarClasp 对应 S0–S3 */
  setCollarState(state: CollarState): boolean {
    if (!COLLAR_STATES.includes(state)) return false;
    this.builder.setCollarState(state);
    this.renderOnce(performance.now());
    return true;
  }

  costumeState(): CostumeSnapshot {
    const state = this.builder.costumeState;
    const meta = this.costume?.meta;
    return {
      enabled: state.enabled,
      variant: state.variant,
      collarState: state.collarState,
      layerOrder: [...state.layerOrder],
      variants: meta ? meta.variants.map((v) => ({ ...v })) : [],
      frameCount: this.costume?.frameKeys.length ?? 0,
      frame: meta ? { ...meta.frame } : { w: 0, h: 0 },
      anchor: meta ? { ...meta.anchor } : { x: 0, y: 0 },
      scale: meta?.scale ?? 1,
      bodyLayers: 19,
    };
  }

  /** 38px 四档实测；未接入 R-WEAR（?wear=0）时返回 null */
  collarMeasure(): CollarMeasurement | null {
    if (!this.atlas || !this.costume) return null;
    const state = this.builder.costumeState;
    const variant = (state.variant ?? state.variants[0] ?? 'v1') as CostumeVariantId;
    return measureCollar(this.atlas, variant);
  }

  /** A-04b 展示：5 套 × 6 件按套系分行铺开，供截图与 draw call 复测 */
  decorShowcase(): number {
    const ids = DECOR_MANIFEST.filter((d) => d.pack === 'A-04b').map((d) => d.id);
    const sets = ['bamboo', 'moss', 'autumn', 'chess', 'flowers'];
    const rowForSet = [15, 18, 20, 25, 28];
    const now = Date.now();
    let placed = 0;
    for (let s = 0; s < sets.length; s += 1) {
      for (let i = 0; i < 6; i += 1) {
        const id = `${sets[s]}-${String(i + 1).padStart(2, '0')}`;
        if (!ids.includes(id)) continue;
        const gx = 1 + i * 4;
        const gy = rowForSet[s];
        this.build.selectDecor(id);
        const ghost = this.build.moveGhost(gx, gy);
        if (!ghost || !ghost.validation.ok) continue;
        const r = this.build.confirm(now, true);
        if (r.ok) placed += 1;
      }
    }
    this.build.clearSelection();
    this.syncBuildScene(true);
    this.buildPanel.setStatus(`A-04b 展示：${placed}/30 件`, placed === 30 ? 'ok' : 'bad');
    return placed;
  }

  /** D1：A-04b 整组关闭，只影响渲染，不删除 placements */
  setDecorGroupVisible(visible: boolean): void {
    this.builder.setDecorGroupVisible(visible);
    this.renderOnce(performance.now());
  }

  decorState(): DecorGroupSnapshot {
    const a04b = DECOR_MANIFEST.filter((d) => d.pack === 'A-04b');
    const inScene = this.scene.props.filter((p) => p.decorGroup === 'A-04b').length;
    return {
      visible: this.builder.decorVisible,
      total: a04b.length,
      inScene,
      sets: [...new Set(a04b.map((d) => d.set))],
    };
  }

  buildConfirm(force = false): ReturnType<BuildSession['confirm']> {
    const r = this.build.confirm(Date.now(), force);
    if (r.ok) {
      this.saveBuild();
      this.syncBuildScene(true);
    }
    return r;
  }

  buildUndo(): UndoResult {
    const r = this.build.undo(Date.now());
    if (r.ok) {
      this.saveBuild();
      this.syncBuildScene(true);
    }
    return r;
  }

  /** 离线计时入口：页面重新可见/回到前台时推进施工；headless 验收也用它强制结算 */
  buildTick(now = Date.now()): number {
    const n = this.build.tick(now);
    if (n > 0) {
      this.saveBuild();
      this.syncBuildScene(true);
    }
    return n;
  }

  /* ------------------------------------------------------- G-01 经营 API */

  innState(): InnState {
    return this.inn.state();
  }

  /** 显式时间推进（浏览器验收）：首次传参会暂停 rAF 自动推进，避免时钟打架 */
  innTick(nowMs?: number): InnTickResult {
    const now = nowMs ?? performance.now();
    if (nowMs !== undefined) this.innManual = true;
    const woodBefore = this.build.resourceState.wood;
    const coinBefore = this.build.coin;
    const repBefore = this.build.reputation;
    const r = this.inn.tick(now, this.innWorld());
    if (
      this.build.resourceState.wood !== woodBefore ||
      this.build.coin !== coinBefore ||
      this.build.reputation !== repBefore
    ) {
      this.saveBuild();
    }
    if (r.events.length > 0) this.innHud.flash(r.events);
    this.innHud.update(this.inn.state());
    this.syncGuestActors();
    return r;
  }

  /** §9.1 排查入口：逐间房 blockedReason 与可达性 */
  innDebugRooms(): ReturnType<InnSession['debugRooms']> {
    return this.inn.debugRooms();
  }

  innSpawn(seed?: number): number {
    const now = performance.now();
    const id = this.inn.spawn(now, seed, true);
    this.innHud.update(this.inn.state());
    this.syncGuestActors();
    return id;
  }

  innSetParams(patch: Partial<InnParams>): void {
    this.inn.setParams(patch);
    this.innHud.update(this.inn.state());
  }

  /** §9.1 测试/手动兜底：切时段（含 450ms 过渡） */
  innSetPeriod(tod: TimeOfDay): void {
    this.setTimeOfDay(tod);
  }

  innReset(): void {
    const now = performance.now();
    this.inn.reset(now, this.innWorld());
    this.innManual = false;
    this.guestActors.clear();
    this.builder.setGuestActors([]);
    this.innHud.update(this.inn.state());
  }

  innTrace(): readonly InnTransitionRecord[] {
    return this.inn.trace();
  }

  /** 同屏全身角色预算：客人优先、居民按 id 升序让位 */
  innBudget(): { guests: number; residentsVisible: number; total: number } {
    const guests = Math.min(LIMITS.maxOnscreenActors, this.inn.visibleGuests().length);
    const residentsVisible = Math.max(0, LIMITS.maxOnscreenActors - guests);
    return { guests, residentsVisible, total: guests + residentsVisible };
  }

  innRender(): { guests: number; emitted: number; items: number } {
    return {
      guests: this.guestActors.size,
      emitted: this.builder.lastGuestEmitted,
      items: this.lastFrameItems,
    };
  }

  private saveBuild(): void {
    try {
      const snap = this.build.snapshot();
      // §6.5.4 存档信封：经济与建造同档；客人与房间不写入（D-05=A）
      localStorage.setItem(
        BUILD_SAVE_KEY,
        JSON.stringify({
          saveVersion: 2,
          resources: snap.resources,
          economy: snap.economy,
          placements: snap.placements,
          // 角色是自由站位（小数坐标），单独存档，刷新后保持位置
          actors: this.scene.actors.map((a) => ({ id: a.id, gx: a.gx, gy: a.gy })),
        }),
      );
    } catch {
      // 隐私模式 / 存储满：不影响本次会话
    }
  }

  private loadBuild(): void {
    try {
      const raw = localStorage.getItem(BUILD_SAVE_KEY);
      if (!raw) return;
      const data = decodeBuildSave(JSON.parse(raw) as unknown);
      if (!data) return;
      // 旧档（v1，无 economy）已按 coin=0 / reputation=20 兜底；不覆盖已有建造数据
      this.build.restore(data.placements, data.resources ?? undefined, data.economy);
      for (const saved of data.actors) {
        moveActorFree(this.scene.actors, saved.id, saved.gx, saved.gy);
      }
    } catch {
      // 存档损坏时从空场景开始
    }
  }

  setZoom(zoom: number): void {
    this.camera.setZoom(zoom);
    this.renderOnce(performance.now());
    // dt=0：只登记是否跨阈值，不把调用前的时间算进过渡；后续帧注入真实 dt
    this.updateSceneUi(performance.now(), 0);
  }

  setCamera(x: number, y: number, zoom: number): void {
    this.camera.setCenter(x, y);
    this.camera.setZoom(zoom);
    this.renderOnce(performance.now());
    this.updateSceneUi(performance.now(), 0);
  }

  cameraState(): CameraSnapshot {
    const cam = this.camera;
    return {
      x: cam.x,
      y: cam.y,
      zoom: cam.zoom,
      readOnly: cam.isOverview,
      canPlace: cam.canPlace,
      animating: cam.animating,
      bounds: cam.bounds,
      viewRect: cam.viewRect,
      coverage: cam.coverage(),
      home: cam.home,
    };
  }

  overviewMix(): { value: number; normal: number; overview: number; target: string } {
    return {
      value: this.layers.value,
      normal: this.layers.normalOpacity,
      overview: this.layers.overviewOpacity,
      target: this.layers.overviewTarget ? 'overview' : 'operable',
    };
  }

  timeState(): { from: TimeOfDay; to: TimeOfDay; mix: number } {
    return { from: this.time.from, to: this.time.to, mix: round4(this.time.mix) };
  }

  /** 供 __fadeDebug 读取：淡化内部状态 + rAF 帧计数（用于区分“没帧”与“算了没推进”） */
  fadeDebug(): FadeDebugSnapshot {
    return {
      ...this.layers.debug(),
      rafFrames: this.rafFrames,
      lastRafTs: this.lastRafTs,
      lastFadeDtMs: this.lastFadeDt,
      clockNow: performance.now(),
      normalOpacity: this.layers.normalOpacity,
      overviewOpacity: this.layers.overviewOpacity,
    };
  }

  /**
   * 确定性回放：注入显式 dt 序列，不依赖 rAF。
   * 默认 [0, 75, 150] → mix 0 / 0.5 / 1。
   */
  replayFade(times: readonly number[] = [0, 75, 150], targetZoom = OVERVIEW_ZOOM): FadeReplaySample[] {
    const fade = new LayerFade(OVERVIEW_THRESHOLD);
    fade.tick(DEFAULT_ZOOM, 0);
    let prev = 0;
    const out: FadeReplaySample[] = [];
    for (const raw of times) {
      const at = Math.max(prev, raw);
      fade.tick(targetZoom, at - prev);
      prev = at;
      const d = fade.debug();
      out.push({
        atMs: at,
        mix: round4(d.mix),
        normal: round4(1 - d.mix),
        overview: round4(d.mix),
        elapsedMs: round2(d.elapsedMs),
        target: d.target,
        updates: d.updates,
      });
    }
    return out;
  }

  /** 建筑可辨像素实测：图集 trim 后宽度 × 当前 zoom */
  measure(zoom = this.camera.zoom): BuildingMeasure[] {
    const frames = this.atlas?.frames;
    return BUILDING_VARIANTS.map((v) => {
      const f = frames?.get(`bld-${v.key}`);
      const atlasWorldW = f ? f.w : v.w;
      const screenPx = atlasWorldW * zoom;
      const theoryPx = footprintScreenWidth(v.fw, v.fh, zoom);
      const ev = v.discern ? evaluateDiscern(v.discern, screenPx, zoom) : null;
      return {
        key: v.key,
        label: v.label,
        footprint: `${v.fw}×${v.fh}`,
        cls: v.discern,
        theoryPx: round2(theoryPx),
        atlasWorldW,
        screenPx: round2(screenPx),
        thresholdPx: ev ? round2(ev.thresholdPx) : null,
        minPx: ev ? round2(ev.minPx) : null,
        pass: ev ? ev.pass : null,
        marginPct: ev ? round2(ev.marginPct) : null,
      };
    });
  }

  /** z=0.80 首屏可辨建筑数（严格按视口中心点判定，不含 CULL_PAD） */
  firstScreen(): FirstScreenReport {
    const frames = this.atlas?.frames;
    const placements = this.scene.props.map((p) => ({
      id: p.id,
      gx: p.gx,
      gy: p.gy,
      w: frames?.get(p.sprite)?.w ?? p.w,
      discern: p.discern,
    }));
    return countDiscernibleInView(placements, this.camera.viewRect, this.camera.zoom);
  }

  /** 相机边界自测：四档 zoom × 四个方向推到极限，逐条返回覆盖状态 */
  boundaryProbe(): BoundaryProbe[] {
    const cam = this.camera;
    const saved = { x: cam.x, y: cam.y, zoom: cam.zoom };
    const b = cam.bounds;
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    const pushes: Array<[string, number, number]> = [
      ['left', b.x0 - 1e6, cy],
      ['right', b.x1 + 1e6, cy],
      ['top', cx, b.y0 - 1e6],
      ['bottom', cx, b.y1 + 1e6],
    ];
    const out: BoundaryProbe[] = [];
    for (const zoom of [OVERVIEW_ZOOM, 0.55, DEFAULT_ZOOM, 1.4]) {
      cam.setZoom(zoom);
      for (const [corner, x, y] of pushes) {
        cam.setCenter(x, y);
        out.push({ zoom, corner, coverage: cam.coverage() });
      }
    }
    cam.setCenter(saved.x, saved.y);
    cam.setZoom(saved.zoom);
    this.renderOnce(performance.now());
    return out;
  }

  sceneSummary(): SceneSummary {
    let tilesUnlocked = 0;
    for (const t of this.scene.tiles) if (!t.locked) tilesUnlocked += 1;
    return {
      grid: this.scene.grid,
      unlocked: this.scene.unlocked,
      tilesTotal: this.scene.tiles.length,
      tilesUnlocked,
      tilesLocked: this.scene.tiles.length - tilesUnlocked,
      props: this.scene.props.length,
      actors: this.scene.actors.length,
      buildings3x3: this.scene.props.filter((p) => p.discern === '3x3').length,
      buildings3x1: this.scene.props.filter((p) => p.discern === '3x1').length,
      propsInView: this.lastSample.propsVisible,
    };
  }

  private updateLiveStats(now: number): void {
    if (this.lastFrameAt > 0) {
      const dt = now - this.lastFrameAt;
      if (dt > 0) {
        const inst = 1000 / dt;
        this.fpsEma = this.fpsEma === 0 ? inst : this.fpsEma * 0.9 + inst * 0.1;
      }
    }
    this.lastFrameAt = now;
    if (now - this.lastLiveAt < 250) return;
    this.lastLiveAt = now;
    const stats: LiveStats = {
      fps: this.fpsEma,
      renderMs: this.lastRenderMs,
      drawCalls: this.lastSample.drawCalls,
      items: this.lastSample.items,
      heapMB: readHeapMB(),
    };
    this.hud.updateLive(stats);
  }

  async runBenchNow(seconds = 60, stress = true): Promise<BenchResult | null> {
    if (this.benchRunning || !this.renderer) return null;
    // 验收口径是 60 建筑场景；不足时先压力填充（不影响单次建造流程）
    if (this.scene.props.length < 60) this.stressFill(60);
    this.benchRunning = true;
    this.paused = true;
    this.hud.setBusy(true);
    try {
      const result = await runBenchmark(this, this.firstInteractiveMs, {
        seconds,
        stress,
        onProgress: (elapsed, total) => this.hud.setProgress(elapsed / total),
      });
      this.hud.addResult(result);
      this.lastResult = result;
      return result;
    } finally {
      this.paused = false;
      this.benchRunning = false;
      this.hud.setBusy(false);
      this.lastFrameAt = performance.now();
      this.lastFadeAt = performance.now();
    }
  }
}

function readHeapMB(): number {
  const perf = performance as Performance & { memory?: { usedJSHeapSize: number } };
  if (!perf.memory) return 0;
  return perf.memory.usedJSHeapSize / (1024 * 1024);
}

function download(name: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** 初始演示建筑只有精灵名：build-<id>-nw / build-<id>-ne → defId */
function defIdFromSprite(sprite: string): string {
  const m = /^build-(.+)-(?:nw|ne)$/.exec(sprite);
  return m ? m[1] : '';
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

interface FadeDebugSnapshot extends LayerFadeDebug {
  rafFrames: number;
  lastRafTs: number;
  lastFadeDtMs: number;
  clockNow: number;
  normalOpacity: number;
  overviewOpacity: number;
}

interface FadeReplaySample {
  atMs: number;
  mix: number;
  normal: number;
  overview: number;
  elapsedMs: number;
  target: string;
  updates: number;
}

interface BuildingMeasure {
  key: string;
  label: string;
  footprint: string;
  cls: DiscernClass | null;
  /** 占地投影宽 × zoom（阈值理论值） */
  theoryPx: number;
  /** 图集 trim 后宽度（世界像素） */
  atlasWorldW: number;
  /** 屏幕上实际像素宽 */
  screenPx: number;
  thresholdPx: number | null;
  minPx: number | null;
  pass: boolean | null;
  marginPct: number | null;
}

interface CameraSnapshot {
  x: number;
  y: number;
  zoom: number;
  readOnly: boolean;
  canPlace: boolean;
  animating: boolean;
  bounds: { x0: number; y0: number; x1: number; y1: number };
  viewRect: { x0: number; y0: number; x1: number; y1: number };
  coverage: CameraCoverage;
  home: { x: number; y: number; zoom: number };
}

interface BoundaryProbe {
  zoom: number;
  corner: string;
  coverage: CameraCoverage;
}

interface SceneSummary {
  grid: number;
  unlocked: number;
  tilesTotal: number;
  tilesUnlocked: number;
  tilesLocked: number;
  props: number;
  actors: number;
  buildings3x3: number;
  buildings3x1: number;
  propsInView: number;
}

interface CostumeSnapshot {
  enabled: boolean;
  variant: string | null;
  collarState: CollarState;
  layerOrder: string[];
  variants: Array<{ id: string; paletteIndex: number; name: string; coat: string }>;
  frameCount: number;
  frame: { w: number; h: number };
  anchor: { x: number; y: number };
  scale: number;
  bodyLayers: number;
}

interface DecorGroupSnapshot {
  visible: boolean;
  total: number;
  inScene: number;
  sets: string[];
}

interface V2Api {
  setTimeOfDay(tod: TimeOfDay): void;
  setDpr(dpr: number): void;
  runBench(seconds?: number, stress?: boolean): Promise<BenchResult | null>;
  results(): readonly BenchResult[];
  firstInteractiveMs(): number;
  setZoom(zoom: number): void;
  setCamera(x: number, y: number, zoom: number): void;
  cameraState(): CameraSnapshot;
  overviewMix(): { value: number; normal: number; overview: number; target: string };
  timeState(): { from: TimeOfDay; to: TimeOfDay; mix: number };
  fadeDebug(): FadeDebugSnapshot;
  replayFade(times?: readonly number[], targetZoom?: number): FadeReplaySample[];
  measure(zoom?: number): BuildingMeasure[];
  firstScreen(): FirstScreenReport;
  boundaryProbe(): BoundaryProbe[];
  sceneSummary(): SceneSummary;
  requestBuild(): void;
  enterOverview(): void;
  buildState(): BuildSnapshot;
  buildSelect(id: string, kind?: 'building' | 'decor'): void;
  buildMove(gx: number, gy: number): void;
  buildRotate(): void;
  buildMirror(): void;
  buildConfirm(force?: boolean): { ok: boolean; reason: string; needsConfirm: boolean; placement: Placement | null };
  buildUndo(): UndoResult;
  buildTick(now?: number): number;
  buildProps(): PropData[];
  buildStress(total?: number): number;
  buildGhostItems(): GhostItem[];
  actorSelect(id: number): void;
  actorPlace(id: number, gx: number, gy: number): void;
  actorState(): Array<{ id: number; gx: number; gy: number; depth: number }>;
  manifestAssets(): { total: number; missing: string[]; usedPx: number; pagePx: number };
  setAssetPacks(packs: readonly AssetPack[]): void;
  setCostumeVariant(variant: string): boolean;
  setCollarState(state: CollarState): boolean;
  costumeState(): CostumeSnapshot;
  collarMeasure(): CollarMeasurement | null;
  decorShowcase(): number;
  setDecorGroupVisible(visible: boolean): void;
  decorState(): DecorGroupSnapshot;
  innState(): InnState;
  innTick(nowMs?: number): InnTickResult;
  innSpawn(seed?: number): number;
  innSetParams(patch: Partial<InnParams>): void;
  innSetPeriod(tod: TimeOfDay): void;
  innDebugRooms(): ReturnType<InnSession['debugRooms']>;
  innReset(): void;
  innTrace(): readonly InnTransitionRecord[];
  innBudget(): { guests: number; residentsVisible: number; total: number };
  innRender(): { guests: number; emitted: number; items: number };
  diagnostics(): {
    fps: number;
    buildMs: number;
    drawMs: number;
    drawCalls: number;
    items: number;
    renderer: string;
    info: string;
  };
}

declare global {
  interface Window {
    __v2?: V2Api;
    __v2Result?: BenchResult;
    readonly __fadeDebug?: FadeDebugSnapshot;
  }
}

function parseDpr(raw: string | null): number {
  const n = Number(raw ?? '2');
  if (!Number.isFinite(n)) return 2;
  return Math.min(3, Math.max(1, n));
}

async function main(): Promise<void> {
  const host = document.getElementById('stage-host');
  const hudRoot = document.getElementById('hud');
  if (!host || !hudRoot) throw new Error('缺少挂载节点');

  const params = new URLSearchParams(location.search);
  const initialDpr = parseDpr(params.get('dpr'));
  const initialTod: TimeOfDay =
    params.get('tod') === 'night' ? 'night' : params.get('tod') === 'dawn' ? 'dawn' : 'day';

  let app: BenchApp | null = null;
  const hud = new Hud(hudRoot, {
    onTimeOfDay: (tod) => app?.setTimeOfDay(tod),
    onDpr: (dpr) => app?.setDpr(dpr),
    onRunBench: () => {
      void app?.runBenchNow(60);
    },
    onExport: () => {
      if (!app) return;
      const rows = hud.list();
      if (rows.length === 0) return;
      download('pkemmo-v2-bench.json', JSON.stringify(rows, null, 2), 'application/json');
      download('pkemmo-v2-bench.csv', resultsToCsv(rows), 'text/csv');
    },
    onResetCamera: () => app?.resetCamera(),
  });

  app = new BenchApp(host, hud, hudRoot);
  const ready = await app.boot(initialDpr);
  if (!ready) {
    // 保留 boot 阶段更具体的失败标记（如 MANIFEST_ASSET_MISSING），不要覆盖成设备不支持
    if (document.title !== 'MANIFEST_ASSET_MISSING') document.title = 'BENCH_UNSUPPORTED';
    return;
  }
  hud.setDpr(initialDpr);
  hud.setRendererInfo(app.rendererInfo);
  hud.setTimeOfDay(initialTod);
  if (initialTod !== 'day') app.setTimeOfDay(initialTod);

  window.__v2 = {
    setTimeOfDay: (tod) => app!.setTimeOfDay(tod),
    setDpr: (dpr) => app!.setDpr(dpr),
    runBench: (seconds = 60, stress = true) => app!.runBenchNow(seconds, stress),
    results: () => hud.list(),
    firstInteractiveMs: () => app!.firstInteractiveMs,
    setZoom: (zoom) => app!.setZoom(zoom),
    setCamera: (x, y, zoom) => app!.setCamera(x, y, zoom),
    cameraState: () => app!.cameraState(),
    overviewMix: () => app!.overviewMix(),
    timeState: () => app!.timeState(),
    fadeDebug: () => app!.fadeDebug(),
    replayFade: (times, targetZoom) => app!.replayFade(times, targetZoom),
    measure: (zoom) => app!.measure(zoom),
    firstScreen: () => app!.firstScreen(),
    boundaryProbe: () => app!.boundaryProbe(),
    sceneSummary: () => app!.sceneSummary(),
    requestBuild: () => app!.requestBuild(),
    enterOverview: () => app!.enterOverview(),
    buildState: () => app!.buildSnapshot(),
    buildSelect: (id, kind) => app!.selectBuild(id, kind),
    buildMove: (gx, gy) => app!.buildMove(gx, gy),
    buildRotate: () => app!.rotateBuild(),
    buildMirror: () => app!.mirrorBuild(),
    buildConfirm: (force) => app!.buildConfirm(force),
    buildUndo: () => app!.buildUndo(),
    buildTick: (now) => app!.buildTick(now),
    buildStress: (total) => app!.stressFill(total),
    buildGhostItems: () => app!.buildGhostItems(),
    buildProps: () => app!.buildProps(),
    actorSelect: (id) => app!.actorSelect(id),
    actorPlace: (id, gx, gy) => app!.actorPlace(id, gx, gy),
    actorState: () => app!.actorState(),
    manifestAssets: () => app!.manifestAssets(),
    setAssetPacks: (packs) => {
      app!.buildPackSet(packs);
    },
    setCostumeVariant: (variant) => app!.setCostumeVariant(variant),
    setCollarState: (state) => app!.setCollarState(state),
    costumeState: () => app!.costumeState(),
    collarMeasure: () => app!.collarMeasure(),
    decorShowcase: () => app!.decorShowcase(),
    setDecorGroupVisible: (visible) => app!.setDecorGroupVisible(visible),
    decorState: () => app!.decorState(),
    innState: () => app!.innState(),
    innTick: (nowMs) => app!.innTick(nowMs),
    innSpawn: (seed) => app!.innSpawn(seed),
    innSetParams: (patch) => app!.innSetParams(patch),
    innSetPeriod: (tod) => app!.innSetPeriod(tod),
    innDebugRooms: () => app!.innDebugRooms(),
    innReset: () => app!.innReset(),
    innTrace: () => app!.innTrace(),
    innBudget: () => app!.innBudget(),
    innRender: () => app!.innRender(),
    diagnostics: () => ({
      fps: app!.fpsValue,
      buildMs: app!.buildMs,
      drawMs: app!.drawMs,
      drawCalls: app!.lastFrameDrawCalls,
      items: app!.lastFrameItems,
      renderer: 'pixi',
      info: app!.rendererInfo,
    }),
  };

  // 可读的实时淡化状态：window.__fadeDebug.{target,mix,elapsedMs,updates,rafFrames,...}
  Object.defineProperty(window, '__fadeDebug', {
    configurable: true,
    get: () => app!.fadeDebug(),
  });

  // 自动化：?auto=1&dpr=2&seconds=60&stress=1
  if (params.get('auto') === '1') {
    const seconds = Math.min(180, Math.max(5, Number(params.get('seconds') ?? '60')));
    const stress = params.get('stress') !== '0';
    const result = await app.runBenchNow(seconds, stress);
    if (result) {
      window.__v2Result = result;
      document.title = 'BENCH_DONE';
    } else {
      document.title = 'BENCH_ERROR';
    }
  }
}

void main().catch((err: unknown) => {
  document.title = 'BENCH_ERROR';
  const hudRoot = document.getElementById('hud');
  if (hudRoot) {
    const box = document.createElement('div');
    box.className = 'fatal';
    box.textContent = `启动失败：${err instanceof Error ? err.message : String(err)}`;
    hudRoot.appendChild(box);
  }
  console.error(err);
});
