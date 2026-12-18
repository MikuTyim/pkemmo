// PixiJS 8（WebGL）渲染路径：图集 → 单 CanvasSource + 子纹理，
// 同纹理精灵由 Pixi 批处理合并，因此 draw call 数接近「纹理切换次数」。

import { Application, CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { LOGICAL_H, LOGICAL_W } from '../../core/types.ts';
import { fullMapWorldBounds } from '../../core/iso.ts';
import { lerpColor } from '../../core/palette.ts';
import type { DrawItem, Frame } from '../../core/types.ts';
import type { Renderer, RenderView, SkySet, SpriteAtlas } from '../types.ts';
import { installGLCounter, readGLCounter, resetGLCounter } from '../../bench/drawcalls.ts';

interface PixiGlInfo {
  gl: WebGL2RenderingContext | WebGLRenderingContext;
}

export class PixiRenderer implements Renderer {
  info = 'PixiJS 8 / WebGL';
  drawCalls = 0;

  private app: Application | null = null;
  private atlas: SpriteAtlas | null = null;
  private dpr = 1;

  private worldRoot: Container | null = null;
  private worldContent: Container | null = null;
  private shoreLayer: Container | null = null;
  private shore: Sprite | null = null;
  private shoreTexture: Texture | null = null;
  private fogLayer: Container | null = null;
  private edgeFog: Sprite | null = null;
  private edgeFogTexture: Texture | null = null;
  private skySprites: [Sprite, Sprite] | null = null;
  private ambient: Sprite | null = null;
  private glow: Sprite | null = null;

  private pool: Sprite[] = [];
  private poolTextures: Array<Texture | null> = [];
  private poolAnchors: Array<[number, number] | null> = [];
  private textures = new Map<string, Texture>();
  private skyTextures: { dawn: Texture; day: Texture; night: Texture } | null = null;
  private whiteTexture: Texture | null = null;

  async init(host: HTMLElement, atlas: SpriteAtlas, sky: SkySet): Promise<void> {
    installGLCounter();
    this.atlas = atlas;

    const app = new Application();
    await app.init({
      width: LOGICAL_W,
      height: LOGICAL_H,
      resolution: this.dpr,
      autoDensity: true,
      antialias: false,
      backgroundAlpha: 1,
      backgroundColor: 0x101418,
      preference: 'webgl',
      powerPreference: 'high-performance',
      autoStart: false,
      hello: false,
    });
    app.ticker.stop();

    // 本任务要求 PixiJS 走 WebGL 路径：若浏览器未启用 WebGL（例如禁用 GPU 的桌面浏览器），
    // 明确失败，由上层回退 Canvas 2D，避免把别的后端当成 WebGL 计入基准。
    const rendererLike = app.renderer as unknown as { gl?: WebGL2RenderingContext };
    if (!rendererLike.gl) {
      app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
      throw new Error('浏览器未启用 WebGL');
    }

    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.touchAction = 'none';
    host.appendChild(app.canvas);
    this.app = app;

    const source = new CanvasSource({ resource: atlas.canvas, scaleMode: 'nearest' });
    for (const [name, f] of atlas.frames) {
      this.textures.set(
        name,
        new Texture({ source, frame: new Rectangle(f.x, f.y, f.w, f.h), label: name }),
      );
    }

    const skySource = (canvas: HTMLCanvasElement, label: string): Texture =>
      new Texture({
        source: new CanvasSource({ resource: canvas, scaleMode: 'linear' }),
        label,
      });
    this.skyTextures = {
      dawn: skySource(sky.dawn, 'sky-dawn'),
      day: skySource(sky.day, 'sky-day'),
      night: skySource(sky.night, 'sky-night'),
    };
    this.whiteTexture = skySource(sky.white, 'white');

    const skyA = new Sprite(this.skyTextures.day);
    const skyB = new Sprite(this.skyTextures.day);
    skyA.width = LOGICAL_W;
    skyA.height = LOGICAL_H;
    skyB.width = LOGICAL_W;
    skyB.height = LOGICAL_H;
    skyB.alpha = 0;
    this.skySprites = [skyA, skyB];

    const worldRoot = new Container();
    worldRoot.position.set(LOGICAL_W / 2, LOGICAL_H / 2);

    // 地图下方软汀线：先于地块绘制，让地图坐在浅滩上而不是浮空
    const bounds = fullMapWorldBounds();
    const shoreLayer = new Container();
    const shoreTexture = skySource(sky.shore, 'shore');
    const shore = new Sprite(shoreTexture);
    shore.anchor.set(0.5);
    shore.position.set((bounds.x0 + bounds.x1) / 2, (bounds.y0 + bounds.y1) / 2);
    shore.width = (bounds.x1 - bounds.x0) * 1.18;
    shore.height = (bounds.y1 - bounds.y0) * 1.18;
    shore.alpha = 0.4;
    shoreLayer.addChild(shore);
    worldRoot.addChild(shoreLayer);

    const worldContent = new Container();
    worldRoot.addChild(worldContent);

    // 地图外沿软雾：世界坐标、跟随相机，盖在地图之上、UI 之下。
    // 拉伸 1.08 倍让雾环越过地砖边界，遮住半截瓦片与背景的硬切。
    const fogLayer = new Container();
    const edgeFogTexture = skySource(sky.edgeFog, 'edge-fog');
    const edgeFog = new Sprite(edgeFogTexture);
    edgeFog.anchor.set(0.5);
    edgeFog.position.set((bounds.x0 + bounds.x1) / 2, (bounds.y0 + bounds.y1) / 2);
    edgeFog.width = (bounds.x1 - bounds.x0) * 1.08;
    edgeFog.height = (bounds.y1 - bounds.y0) * 1.08;
    edgeFog.alpha = 0.3;
    fogLayer.addChild(edgeFog);
    worldRoot.addChild(fogLayer);

    this.worldRoot = worldRoot;
    this.worldContent = worldContent;
    this.shoreLayer = shoreLayer;
    this.shore = shore;
    this.shoreTexture = shoreTexture;
    this.fogLayer = fogLayer;
    this.edgeFog = edgeFog;
    this.edgeFogTexture = edgeFogTexture;

    const ambient = new Sprite(this.whiteTexture);
    ambient.width = LOGICAL_W;
    ambient.height = LOGICAL_H;
    ambient.blendMode = 'multiply';
    ambient.alpha = 0;
    const glow = new Sprite(this.whiteTexture);
    glow.width = LOGICAL_W;
    glow.height = LOGICAL_H;
    glow.blendMode = 'add';
    glow.alpha = 0;
    this.ambient = ambient;
    this.glow = glow;

    app.stage.addChild(skyA, skyB, worldRoot, ambient, glow);

    const gl = (app.renderer as unknown as PixiGlInfo).gl;
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : String(gl.getParameter(gl.RENDERER));
      const isSoftware = /swiftshader|llvmpipe|software/i.test(name);
      const label = isSoftware ? 'SwiftShader 软件光栅' : name;
      const short = label.length > 40 ? `${label.slice(0, 40)}…` : label;
      this.info = `WebGL2 · ${short}`;
    }
  }

  resize(dpr: number): void {
    this.dpr = dpr;
    const app = this.app;
    if (!app) return;
    app.renderer.resolution = dpr;
    app.renderer.resize(LOGICAL_W, LOGICAL_H);
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
  }

  draw(frame: Frame, view: RenderView): void {
    const app = this.app;
    const skyTextures = this.skyTextures;
    const worldRoot = this.worldRoot;
    const worldContent = this.worldContent;
    if (!app || !skyTextures || !worldRoot || !worldContent) return;

    const fromKey = view.skyFromKey;
    const toKey = view.skyToKey;
    const [skyA, skyB] = this.skySprites!;
    skyA.texture = skyTextures[fromKey];
    skyB.texture = skyTextures[toKey];
    skyA.alpha = 1;
    skyB.alpha = view.skyMix;

    worldRoot.scale.set(view.camera.zoom);
    worldContent.position.set(-view.camera.x, -view.camera.y);
    if (this.fogLayer) this.fogLayer.position.set(-view.camera.x, -view.camera.y);
    if (this.shoreLayer) this.shoreLayer.position.set(-view.camera.x, -view.camera.y);
    if (this.shore) {
      this.shore.tint = lerpColor(view.palette.skyBottom, view.palette.glowColor, 0.3);
      this.shore.alpha = 0.36 + view.palette.ambientAlpha * 0.12;
    }
    if (this.edgeFog) {
      const mist = lerpColor(view.palette.skyBottom, view.palette.glowColor, 0.4);
      this.edgeFog.tint = mist;
      this.edgeFog.alpha = 0.24 + view.palette.ambientAlpha * 0.14;
    }

    this.ensurePool(frame.count);
    const pool = this.pool;
    for (let i = 0; i < frame.count; i += 1) {
      const item: DrawItem = frame.items[i];
      const sprite = pool[i];
      const tex = this.textures.get(item.sprite);
      if (!tex) {
        sprite.visible = false;
        continue;
      }
      if (this.poolTextures[i] !== tex) {
        sprite.texture = tex;
        this.poolTextures[i] = tex;
        this.poolAnchors[i] = null;
      }
      // 建筑四态 pivot 不同：优先用绘制项给定的锚点，其次用图集帧默认值
      const f = this.atlas!.frames.get(item.sprite)!;
      const ax = item.ax ?? f.ax;
      const ay = item.ay ?? f.ay;
      const cached = this.poolAnchors[i];
      if (!cached || cached[0] !== ax || cached[1] !== ay) {
        sprite.anchor.set(ax / f.w, ay / f.h);
        this.poolAnchors[i] = [ax, ay];
      }
      sprite.visible = true;
      sprite.position.set(item.x, item.y);
      sprite.scale.set(item.scaleX, item.scaleY);
      sprite.rotation = item.rotation;
      sprite.alpha = item.alpha;
      sprite.tint = item.hasTint ? item.tint : 0xffffff;
      sprite.blendMode = item.blend === 'add' ? 'add' : 'normal';
    }
    for (let i = frame.count; i < this.pool.length; i += 1) {
      if (this.pool[i].visible) this.pool[i].visible = false;
    }

    const ambient = this.ambient!;
    ambient.tint = view.palette.ambientColor;
    ambient.alpha = view.palette.ambientAlpha;
    ambient.visible = view.palette.ambientAlpha > 0.002;
    const glow = this.glow!;
    glow.tint = view.palette.glowColor;
    glow.alpha = view.palette.glowAlpha;
    glow.visible = view.palette.glowAlpha > 0.002;

    resetGLCounter();
    app.renderer.render(app.stage);
    this.drawCalls = readGLCounter();
  }

  private ensurePool(size: number): void {
    const content = this.worldContent;
    if (!content) return;
    while (this.pool.length < size) {
      const s = new Sprite();
      s.eventMode = 'none';
      s.visible = false;
      content.addChild(s);
      this.pool.push(s);
      this.poolTextures.push(null);
      this.poolAnchors.push(null);
    }
  }

  dispose(): void {
    const app = this.app;
    for (const tex of this.textures.values()) tex.destroy(false);
    this.textures.clear();
    if (this.skyTextures) {
      this.skyTextures.dawn.destroy(true);
      this.skyTextures.day.destroy(true);
      this.skyTextures.night.destroy(true);
      this.skyTextures = null;
    }
    if (this.whiteTexture) {
      this.whiteTexture.destroy(true);
      this.whiteTexture = null;
    }
    if (this.edgeFogTexture) {
      this.edgeFogTexture.destroy(true);
      this.edgeFogTexture = null;
    }
    if (this.shoreTexture) {
      this.shoreTexture.destroy(true);
      this.shoreTexture = null;
    }
    this.shoreLayer = null;
    this.shore = null;
    this.fogLayer = null;
    this.edgeFog = null;
    this.pool = [];
    this.poolTextures = [];
    this.poolAnchors = [];
    this.skySprites = null;
    this.ambient = null;
    this.glow = null;
    this.worldRoot = null;
    this.worldContent = null;
    if (app) {
      app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
    }
    this.app = null;
    this.atlas = null;
  }
}
