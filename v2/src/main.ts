import './styles.css';
import { Camera } from './core/camera.ts';
import { FrameBuilder, createScene, type SceneData } from './core/scene.ts';
import { samplePalette, timeStateProgress, type TimeState } from './core/palette.ts';
import {
  LOGICAL_H,
  LOGICAL_W,
  type RendererKind,
  type TimeOfDay,
} from './core/types.ts';
import { PointerInput } from './input/pointer.ts';
import { buildSkySet, buildSprites } from './render/sprites.ts';
import { packAtlas } from './render/atlas.ts';
import { createRenderer } from './render/factory.ts';
import type { Renderer, RenderView, SkySet, SpriteAtlas } from './render/types.ts';
import {
  runBenchmark,
  type BenchHost,
  type BenchResult,
  type BenchSample,
} from './bench/runner.ts';
import { resultsToCsv } from './bench/format.ts';
import { Hud, type LiveStats } from './ui/hud.ts';

/** 模块求值即视为「导航开始」之后的第一刻，用于统计首屏可交互时间 */
const bootStart = performance.now();

const TOD_TRANSITION_MS = 450;

class BenchApp implements BenchHost {
  readonly camera = new Camera(30);
  private readonly host: HTMLElement;
  private readonly hud: Hud;
  private readonly scene: SceneData;
  private readonly builder: FrameBuilder;
  private atlas: SpriteAtlas | null = null;
  private sky: SkySet | null = null;
  private skyCanvases: Record<TimeOfDay, HTMLCanvasElement> | null = null;
  private renderer: Renderer | null = null;
  private kind: RendererKind = 'canvas2d';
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
  private switching = false;
  private fpsEma = 0;
  private lastFrameAt = 0;
  private lastRenderMs = 0;
  private buildMsEma = 0;
  private drawMsEma = 0;
  private lastLiveAt = 0;
  private lastSample: BenchSample = {
    drawCalls: 0,
    items: 0,
    tilesVisible: 0,
    propsVisible: 0,
  };
  firstInteractiveMs = 0;
  lastResult: BenchResult | null = null;
  switchMs = 0;

  constructor(host: HTMLElement, hud: Hud) {
    this.host = host;
    this.hud = hud;
    this.scene = createScene(20261218);
    this.builder = new FrameBuilder(this.scene);
  }

  get rendererInfo(): string {
    return this.renderer ? this.renderer.info : '未初始化';
  }

  get rendererKind(): RendererKind {
    return this.kind;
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

  async boot(kind: RendererKind, dpr: number): Promise<void> {
    this.dpr = dpr;
    this.camera.setViewport(LOGICAL_W, LOGICAL_H, dpr);
    const sprites = buildSprites();
    this.atlas = packAtlas(sprites, 1024);
    this.sky = buildSkySet();
    this.skyCanvases = { dawn: this.sky.dawn, day: this.sky.day, night: this.sky.night };
    await this.applyRenderer(kind);
    this.bindInput();
    // 首帧：完成首次绘制后才算可交互
    this.renderOnce(performance.now());
    this.firstInteractiveMs = performance.now() - bootStart;
    this.startLoop();
  }

  async setRenderer(kind: RendererKind): Promise<void> {
    if (this.switching || kind === this.kind) return;
    await this.applyRenderer(kind);
    this.renderOnce(performance.now());
  }

  private async applyRenderer(kind: RendererKind): Promise<void> {
    if (!this.atlas || !this.sky) throw new Error('资产尚未生成');
    this.switching = true;
    const t0 = performance.now();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.host.replaceChildren();
    try {
      this.renderer = await createRenderer(kind, this.host, this.atlas, this.sky, this.dpr);
      this.kind = kind;
      this.hud.setNotice('');
    } catch (err) {
      // WebGL 不可用（如禁用 GPU 的桌面浏览器）时退回 Canvas 2D，并在 HUD 明确提示
      if (kind !== 'pixi') throw err;
      const reason = err instanceof Error ? err.message : String(err);
      this.host.replaceChildren();
      this.renderer = await createRenderer('canvas2d', this.host, this.atlas, this.sky, this.dpr);
      this.kind = 'canvas2d';
      this.hud.setNotice(`WebGL 不可用，已回退 Canvas 2D（${reason}）`);
    }
    this.renderer.resize(this.dpr);
    this.switchMs = performance.now() - t0;
    this.switching = false;
    this.hud.setRendererKind(this.kind);
    this.hud.setRendererInfo(`${this.renderer.info} · 切换 ${this.switchMs.toFixed(0)}ms`);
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
    this.camera.reset();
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
    this.camera.setZoom(1.55 + Math.sin(t * 0.33) * 0.55);
  }

  meta(): { renderer: RendererKind; rendererInfo: string; dpr: number } {
    return { renderer: this.kind, rendererInfo: this.rendererInfo, dpr: this.dpr };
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
    });
  }

  private startLoop(): void {
    this.lastFrameAt = performance.now();
    const tick = (now: number): void => {
      requestAnimationFrame(tick);
      if (this.paused || this.switching) return;
      this.advanceTime(now);
      const t0 = performance.now();
      this.renderOnce(now);
      this.lastRenderMs = performance.now() - t0;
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

interface V2Api {
  setRenderer(kind: RendererKind): Promise<void>;
  setTimeOfDay(tod: TimeOfDay): void;
  setDpr(dpr: number): void;
  runBench(seconds?: number, stress?: boolean): Promise<BenchResult | null>;
  results(): readonly BenchResult[];
  firstInteractiveMs(): number;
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
  const initialKind: RendererKind = params.get('renderer') === 'pixi' ? 'pixi' : 'canvas2d';
  const initialDpr = parseDpr(params.get('dpr'));
  const initialTod: TimeOfDay =
    params.get('tod') === 'night' ? 'night' : params.get('tod') === 'dawn' ? 'dawn' : 'day';

  let app: BenchApp | null = null;
  const hud = new Hud(hudRoot, {
    onRenderer: (kind) => {
      void app?.setRenderer(kind);
    },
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

  app = new BenchApp(host, hud);
  await app.boot(initialKind, initialDpr);
  app.setTimeOfDay(initialTod === 'day' ? 'day' : initialTod);
  hud.setDpr(initialDpr);
  hud.setRendererInfo(app.rendererInfo);
  hud.setTimeOfDay(initialTod);

  window.__v2 = {
    setRenderer: (kind) => app!.setRenderer(kind),
    setTimeOfDay: (tod) => app!.setTimeOfDay(tod),
    setDpr: (dpr) => app!.setDpr(dpr),
    runBench: (seconds = 60, stress = true) => app!.runBenchNow(seconds, stress),
    results: () => hud.list(),
    firstInteractiveMs: () => app!.firstInteractiveMs,
    diagnostics: () => ({
      fps: app!.fpsValue,
      buildMs: app!.buildMs,
      drawMs: app!.drawMs,
      drawCalls: app!.lastFrameDrawCalls,
      items: app!.lastFrameItems,
      renderer: app!.rendererKind,
      info: app!.rendererInfo,
    }),
  };

  // 自动化：?auto=1&renderer=pixi&dpr=2&seconds=60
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
