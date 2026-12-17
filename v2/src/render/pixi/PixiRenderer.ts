// PixiJS 8（WebGL）渲染路径：图集 → 单 CanvasSource + 子纹理，
// 同纹理精灵由 Pixi 批处理合并，因此 draw call 数接近「纹理切换次数」。

import { Application, CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { LOGICAL_H, LOGICAL_W } from '../../core/types.ts';
import type { DrawItem, Frame } from '../../core/types.ts';
import type { Renderer, RenderView, SkySet, SpriteAtlas } from '../types.ts';
import { installGLCounter, readGLCounter, resetGLCounter } from '../../bench/drawcalls.ts';

interface PixiGlInfo {
  gl: WebGL2RenderingContext | WebGLRenderingContext;
}

export class PixiRenderer implements Renderer {
  readonly kind = 'pixi' as const;
  info = 'PixiJS 8 / WebGL';
  drawCalls = 0;

  private app: Application | null = null;
  private atlas: SpriteAtlas | null = null;
  private dpr = 1;

  private worldRoot: Container | null = null;
  private worldContent: Container | null = null;
  private skySprites: [Sprite, Sprite] | null = null;
  private ambient: Sprite | null = null;
  private glow: Sprite | null = null;

  private pool: Sprite[] = [];
  private poolTextures: Array<Texture | null> = [];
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
    const worldContent = new Container();
    worldRoot.addChild(worldContent);
    this.worldRoot = worldRoot;
    this.worldContent = worldContent;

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
        const f = this.atlas!.frames.get(item.sprite)!;
        sprite.anchor.set(f.ax / f.w, f.ay / f.h);
        this.poolTextures[i] = tex;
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
    this.pool = [];
    this.poolTextures = [];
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
