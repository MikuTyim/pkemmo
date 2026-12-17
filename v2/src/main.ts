import './styles.css';
import { Camera, DEFAULT_ZOOM, OVERVIEW_THRESHOLD, OVERVIEW_ZOOM } from './core/camera.ts';
import {
  BUILDING_VARIANTS,
  FrameBuilder,
  createScene,
  type SceneData,
} from './core/scene.ts';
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
import type { TextBlock } from './ui/textLayer.ts';

/** 模块求值即视为「导航开始」之后的第一刻，用于统计首屏可交互时间 */
const bootStart = performance.now();

const TOD_TRANSITION_MS = 450;

class BenchApp implements BenchHost {
  readonly camera = new Camera();
  private readonly host: HTMLElement;
  private readonly hud: Hud;
  private readonly sceneUi: SceneUi;
  private readonly layers = new LayerFade(OVERVIEW_THRESHOLD);
  private readonly scene: SceneData;
  private readonly builder: FrameBuilder;
  private atlas: SpriteAtlas | null = null;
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
    this.scene = createScene(20261218);
    this.builder = new FrameBuilder(this.scene);
    this.sceneUi = new SceneUi(hudRoot, {
      onBuildEntry: () => this.requestBuild(),
      onOverview: () => this.enterOverview(),
    });
    this.sceneUi.setVisible(false);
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

    // 启动能力检测：失败直接展示「当前设备不支持」，不做降级
    const support = detectWebGL();
    if (!support.ok) {
      this.hud.showUnsupported(support.reason);
      return false;
    }

    const sprites = buildSprites();
    this.atlas = packAtlas(sprites, 1024);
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

    this.sceneUi.setVisible(true);
    this.sceneUi.setOverview(false);
    this.sceneUi.setMix(1, 0);
    this.sceneUi.setCameraInfo(this.camera.zoom, false);
    this.sceneUi.showHint('拖拽平移 · 双指缩放 · 双击回中');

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
    this.time = {
      from: this.time.to,
      to: tod,
      mix: 0,
      startedAt: now,
      durationMs: TOD_TRANSITION_MS,
    };
    this.hud.setTimeOfDay(tod);
  }

  resetCamera(): void {
    this.buildMode = false;
    this.sceneUi.setBuildMode(false);
    this.camera.reset(performance.now());
    this.sceneUi.showHint('拖拽平移 · 双指缩放 · 双击回中');
  }

  /** 基准用：立即切到目标态并强制出一帧，返回耗时（含一帧渲染） */
  switchTimeOfDay(tod: TimeOfDay): number {
    const t0 = performance.now();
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
      onPan: (dx, dy) => this.camera.panScreen(dx, dy),
      onPinch: (scale, x, y) => this.camera.zoomAtScreen(scale, x, y),
      onWheel: (scale, x, y) => this.camera.zoomAtScreen(scale, x, y),
      onDoubleTap: () => this.resetCamera(),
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
      this.sceneUi.showHint('建造模式（占位）：建造入口已开启 · 本轮不实现完整玩法');
    } else {
      this.sceneUi.showHint('拖拽平移 · 双指缩放 · 双击回中');
    }

    if (now - this.lastLabelAt < 200) return;
    this.lastLabelAt = now;
    this.sceneUi.setCameraInfo(this.camera.zoom, this.camera.isOverview);
    this.updateLabels();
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
          text: BUILDING_VARIANTS[p.variant].label,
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
    this.sceneUi.showHint('建造模式（占位）：建造入口已开启 · 本轮不实现完整玩法');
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
    document.title = 'BENCH_UNSUPPORTED';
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
