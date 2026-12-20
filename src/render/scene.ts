import { COLORS, INK } from '../core/constants.ts';
import { dayKey } from '../core/time.ts';
import { pickMorning } from '../data/morning.ts';
import { drawCreature, drawShadow, type CreatureLook } from './creature.ts';
import { artUrl } from './sprite.ts';
import { drawPuppet, puppetVisibleBounds, type PuppetState } from './sprite.ts';
import { ART_FRAME } from '../data/outfits.ts';
import { FURNITURE_CATALOG } from '../data/content.ts';
import { type CozyScene } from '../core/showcase.ts';
import type { Viewport } from './viewport.ts';
import { YardPainter, yardViewportLayout, type YardItem } from './yard.ts';
import {
  SCENE_DIR,
  SCENE_GRID_WIDTH,
  SCENE_LAYERS,
  SCENE_STAGE_BOTTOM,
  type SceneLayerDef,
} from '../data/scene.ts';

export interface MiniGame {
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  pointerDown(x: number, y: number): void;
  isDone(): boolean;
  hud(): { time: string; stat: string };
  resize(vp: Viewport): void;
  endEarly?(): void;
}

export type SceneMode = 'create' | 'home' | 'game';

const BASE_RADIUS = 118;
/** 定场历史只存逻辑日与最近用过的正文 id */
const MORNING_KEY = 'qishou.morn';
/** W3 场景层：11 件 WebP 按 manifest 顺序绘制，加载完成前透明跳过 */
const SCENE_IMAGES = new Map<string, HTMLImageElement>();

function sceneImage(layer: SceneLayerDef): HTMLImageElement | null {
  let img = SCENE_IMAGES.get(layer.file);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onerror = () => {
      SCENE_IMAGES.delete(layer.file);
    };
    img.src = artUrl(`${SCENE_DIR}${layer.file}`);
    SCENE_IMAGES.set(layer.file, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
/** 系统减弱动效：共处只留一帧静态姿态 */
const REDUCED =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
  return `rgba(${r},${g},${b},${a})`;
}

export class Scene {
  look: CreatureLook | null = null;
  /** 纸偶图层状态；资源就绪后优先于程序化绘制 */
  puppet: PuppetState | null = null;
  /** 远行期间整只不画（含程序化回退），避免刷新后本体又出现 */
  private creatureHidden = false;
  mode: SceneMode = 'create';
  game: MiniGame | null = null;
  happy = 0;
  mood = 60;
  entrance = 1;
  private viewport: Viewport;
  private t = 0;
  private texture: HTMLCanvasElement | null = null;
  private textureKey = '';
  private happyUntil = 0;
  /** 小院家具：后景／前景两层离屏烘焙，缓存独立于主宠帧 */
  private yard = new YardPainter();
  /** S3a 定场：每个逻辑日只在首次回到小院时出现一次 */
  private mDay = '';
  private mItems: YardItem[] = [];
  private mNode: HTMLDivElement | null = null;
  /** S4 共处：由 Store 单槽开出的场景，保持 2.5 s */
  cozy: CozyScene | null = null;
  private cozyRef: CozyScene | null = null;
  private cozyAt = 0;

  constructor(viewport: Viewport) {
    this.viewport = viewport;
    this.buildTexture();
  }

  resize(viewport: Viewport): void {
    this.viewport = viewport;
    this.buildTexture();
    this.game?.resize(viewport);
  }

  private buildTexture(): void {
    const vp = this.viewport;
    const key = `${vp.backingWidth}x${vp.backingHeight}`;
    if (this.texture && this.textureKey === key) return;
    const c = document.createElement('canvas');
    c.width = vp.backingWidth;
    c.height = vp.backingHeight;
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
    g.fillStyle = '#F2EDE4';
    g.fillRect(0, 0, vp.width, vp.height);
    // 纸感细点：密度跟随面积，避免大屏过稀或小屏过密
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const dots = Math.round((vp.width * vp.height) / 380);
    for (let i = 0; i < dots; i++) {
      const x = rnd() * vp.width;
      const y = rnd() * vp.height;
      const a = 0.02 + rnd() * 0.03;
      g.fillStyle = `rgba(43,42,40,${a})`;
      g.fillRect(x, y, 1.2, 1.2);
    }
    // 上部暖光
    const grad = g.createLinearGradient(0, 0, 0, vp.height);
    grad.addColorStop(0, 'rgba(255,250,240,0.55)');
    grad.addColorStop(0.5, 'rgba(255,250,240,0)');
    grad.addColorStop(1, 'rgba(120,110,95,0.10)');
    g.fillStyle = grad;
    g.fillRect(0, 0, vp.width, vp.height);
    this.texture = c;
    this.textureKey = key;
  }

  setLook(look: CreatureLook | null): void {
    this.look = look;
  }

  setPuppet(puppet: PuppetState | null): void {
    this.puppet = puppet;
  }

  setCreatureHidden(hidden: boolean): void {
    this.creatureHidden = hidden;
  }

  /** 摆放变化时调用；只标记数据，真正烘焙发生在下一次 draw */
  setYard(items: readonly YardItem[]): void {
    this.yard.setItems(items);
    this.mItems = items.slice();
  }

  setMode(mode: SceneMode): void {
    this.mode = mode;
  }

  startEntrance(): void {
    this.entrance = 0;
  }

  triggerHappy(duration = 2400): void {
    this.happy = 1;
    this.happyUntil = this.t + duration;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.happy > 0 && this.t > this.happyUntil) {
      this.happy = Math.max(0, this.happy - dt / 600);
    }
    if (this.entrance < 1) {
      this.entrance = Math.min(1, this.entrance + dt / 1600);
    }
    this.game?.update(dt);
    this.tickMorning();
  }

  /** 定场调度：跨 06:00 进入新逻辑日才换一场；同日刷新不重放，也不重复记历史 */
  private tickMorning(): void {
    if (this.mode !== 'home' || this.game) return this.hideMorning();
    const key = dayKey(Date.now());
    if (key === this.mDay) return;
    this.mDay = key;
    let used: string[] = [];
    try {
      // 存成 day|id|id… 最近 6 条够 7 日不重复
      const saved = (localStorage.getItem(MORNING_KEY) ?? '').split('|');
      if (saved[0] === key) return;
      used = saved.slice(1);
    } catch {
      used = [];
    }
    const pick = pickMorning(key, 0, { used, placed: this.mItems.map((item) => item.furnitureId) });
    try {
      localStorage.setItem(MORNING_KEY, [key, pick.bodyId, ...used].slice(0, 7).join('|'));
    } catch {
      // 隐私模式不落史，仍播这一场
    }
    this.hideMorning();
    const node = document.createElement('div');
    node.className = 'morning-scene kit-bubble';
    node.textContent = pick.text;
    document.body.appendChild(node);
    this.mNode = node;
  }

  private hideMorning(): void {
    this.mNode?.remove();
    this.mNode = null;
  }

  pointerDown(x: number, y: number): void {
    this.game?.pointerDown(x, y);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const vp = this.viewport;
    if (!this.texture) this.buildTexture();
    if (this.texture) ctx.drawImage(this.texture, 0, 0, vp.width, vp.height);
    else {
      ctx.fillStyle = '#F2EDE4';
      ctx.fillRect(0, 0, vp.width, vp.height);
    }

    if (this.mode === 'game') {
      this.drawGameBackdrop(ctx);
    } else if (this.mode === 'create') {
      this.drawAmbient(ctx);
      this.drawCreateStage(ctx);
    } else {
      // 场景层（纸纹之后、院子合成层之前）→ 后景家具 → 晨光 → 主宠 → 前景家具
      this.drawYardScene(ctx);
      this.yard.draw(ctx, 'back', vp);
      if (this.mNode) {
        ctx.fillStyle = 'rgba(255,232,190,.18)';
        ctx.fillRect(0, 0, vp.width, vp.height);
      }
      this.drawHomeStage(ctx);
      this.yard.draw(ctx, 'front', vp);
    }

    if (this.game) this.game.draw(ctx);
  }

  /**
   * W3 场景层：按 6×6 网格缩放（不按视口拉伸），11 件按 manifest z 序铺在纸纹上。
   * 角色与家具随后绘制，始终压在场景之上。
   */
  private drawYardScene(ctx: CanvasRenderingContext2D): void {
    const layout = yardViewportLayout(this.viewport);
    const scale = layout.width / SCENE_GRID_WIDTH;
    const x = 12 - 12 * scale;
    // 核心底边按缩放后取整，避免 430 档累计 2px 以上的脚底偏差
    const y = layout.top + layout.height - Math.round(SCENE_STAGE_BOTTOM * scale);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    for (const layer of SCENE_LAYERS) {
      const img = sceneImage(layer);
      if (img) ctx.drawImage(img, layer.x, layer.y, layer.w, layer.h);
    }
    ctx.restore();
  }

  private drawAmbient(ctx: CanvasRenderingContext2D): void {
    const vp = this.viewport;
    const t = REDUCED ? 0 : this.t;
    const cx = vp.x(0.5);
    const cy = vp.y(this.mode === 'create' ? 0.42 : 0.58);
    const base = vp.px(0.34);
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = rgba(INK, 0.14);
    ctx.lineWidth = Math.max(1, vp.px(0.004));
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, base + i * vp.px(0.036), 0, Math.PI * 2);
      ctx.setLineDash(i === 0 ? [2, 12] : i === 1 ? [60, 20] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + t * 0.00005;
      const r0 = base * 1.2;
      const r1 = r0 + (i % 4 === 0 ? vp.px(0.02) : vp.px(0.01));
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.strokeStyle = rgba(INK, i % 4 === 0 ? 0.16 : 0.09);
      ctx.lineWidth = Math.max(1, vp.px(0.0035));
      ctx.stroke();
    }
    ctx.restore();

    for (let i = 0; i < 14; i++) {
      const a = t * 0.00018 + i * 1.7;
      const x = cx + Math.cos(a) * vp.px(0.38 + (i % 5) * 0.15);
      const y = cy + Math.sin(a * 1.3) * vp.px(0.44 + (i % 3) * 0.12);
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = rgba(INK, 0.1);
      ctx.fill();
    }
  }

  private creatureRadius(): number {
    return this.viewport.px(0.164);
  }

  /** 小院契兽的真实渲染包围盒（CSS 像素，相对画布左上角），用于点触热区对齐 */
  creatureBounds(): { x: number; y: number; width: number; height: number } {
    const vp = this.viewport;
    if (this.creatureHidden) return { x: 0, y: 0, width: 0, height: 0 };
    const r = this.creatureRadius();
    const ground = Math.min(vp.y(0.71), vp.contentBottom - vp.px(0.06));
    const foot = ground - r * 0.12;
    const height = r * 2.6;
    const frameH = ART_FRAME.height / ART_FRAME.scale;
    const frameW = ART_FRAME.width / ART_FRAME.scale;
    const visible = this.puppet
      ? puppetVisibleBounds(this.puppet, {
          t: this.t,
          happy: 0,
          entrance: 1,
          mood: this.mood,
        })
      : null;
    if (visible) {
      const s = height / frameH;
      const footY = ART_FRAME.footY / ART_FRAME.scale;
      return {
        x: vp.x(0.5) + (visible.x * frameW - frameW / 2) * s,
        y: foot + (visible.y * frameH - footY) * s,
        width: visible.width * frameW * s,
        height: visible.height * frameH * s,
      };
    }
    const width = height * 0.86;
    return {
      x: vp.x(0.5) - width / 2,
      y: foot - height,
      width,
      height,
    };
  }

  private drawCreatureAt(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    radius: number
  ): void {
    if (!this.look) return;
    if (this.puppet) {
      const drawn = drawPuppet(
        ctx,
        this.puppet,
        {
          t: REDUCED ? 0 : this.t,
          happy: this.happy,
          entrance: this.entrance,
          mood: this.mood,
        },
        x,
        groundY,
        { height: radius * 2.6 }
      );
      if (drawn) return;
    }
    // 资源未就绪时回退到程序化绘制，避免角色闪空
    const s = radius / BASE_RADIUS;
    ctx.save();
    ctx.translate(x, groundY - radius);
    ctx.scale(s, s);
    drawCreature(
      ctx,
      this.look,
      0,
      0,
      {
        t: REDUCED ? 0 : this.t,
        happy: this.happy,
        entrance: this.entrance,
        mood: this.mood,
      },
      BASE_RADIUS
    );
    ctx.restore();
  }

  private drawCreateStage(ctx: CanvasRenderingContext2D): void {
    if (!this.look) return;
    const vp = this.viewport;
    const r = this.creatureRadius();
    const y = vp.y(0.44);
    drawShadow(ctx, vp.x(0.5), y + r, r / BASE_RADIUS, 0.12);
    this.drawCreatureAt(ctx, vp.x(0.5), y + r, r);
    if (this.entrance < 1) this.drawEntranceBurst(ctx, vp.x(0.5), y, r);
  }

  private drawHomeStage(ctx: CanvasRenderingContext2D): void {
    if (!this.look || this.creatureHidden) return;
    if (this.cozy && this.drawCozy(ctx, this.cozy)) return;
    const vp = this.viewport;
    const r = this.creatureRadius();
    const ground = Math.min(vp.y(0.71), vp.contentBottom - vp.px(0.06));
    drawShadow(ctx, vp.x(0.5), ground, (r / BASE_RADIUS) * 1.04, 0.16);

    this.drawCreatureAt(ctx, vp.x(0.5), ground - r * 0.12, r);
    if (this.entrance < 1) this.drawEntranceBurst(ctx, vp.x(0.5), ground - r, r);
  }

  /** S4 共处：爬摇椅／照影／让暖位／推落叶；叶片与光斑全程序化 */
  private drawCozy(ctx: CanvasRenderingContext2D, c: CozyScene): boolean {
    const item = this.mItems.find((row) => row.furnitureId === c.furnitureId);
    if (!item) return false;
    const vp = this.viewport;
    const layout = yardViewportLayout(vp);
    const fp = FURNITURE_CATALOG.find((row) => row.id === c.furnitureId)?.footprint ?? 1;
    const step = layout.cell + layout.gap;
    const w = layout.cell * fp + layout.gap * (fp - 1);
    const left = layout.left + item.cx * step;
    const top = layout.top + item.cy * step;
    const r = this.creatureRadius() * 0.8;
    if (c !== this.cozyRef) {
      this.cozyRef = c;
      this.cozyAt = this.t;
    }
    const p = REDUCED ? 0.5 : (this.t - this.cozyAt) / 2500;
    const wave = REDUCED ? 0 : Math.sin(this.t * 0.008);
    let x = left + w / 2;
    let foot = Math.min(top + w, vp.contentBottom - r * 1.1);
    if (c.kind === 'climb' && c.seatY !== null) {
      foot = Math.min(foot, top + w * c.seatY);
      x += wave * w * 0.03;
    } else if (c.kind === 'reflect') {
      this.glow(ctx, x, foot, w * 0.66);
      ctx.save();
      ctx.globalAlpha = c.alpha;
      ctx.translate(x, foot);
      ctx.scale(1, c.scaleY);
      this.drawCreatureAt(ctx, 0, 0, r);
      ctx.restore();
    } else {
      if (c.kind === 'yield') {
        // 暖位让给客人：暖光落在座位上
        this.glow(ctx, left + w / 2, top + w * 0.52, w * 0.6);
      }
      if (c.kind !== 'leaves') {
        // yield / stand：退到家具一侧；座位缺失时也是站立
        x = left + w + r * 0.55;
        if (x > vp.width - r * 0.7) x = Math.max(r * 0.7, left - r * 0.55);
      }
    }
    x = Math.max(r * 0.7, Math.min(vp.width - r * 0.7, x));
    this.drawCreatureAt(ctx, x, foot, r);
    if (c.kind === 'leaves') {
      // 叶片画在契兽之前面，沿地面向一侧推开；数量取自场景
      ctx.fillStyle = 'rgba(150,112,64,0.92)';
      for (let i = 0; i < c.leaves; i++) {
        const a = 0.4 + i * 2.1 + p * 1.6;
        ctx.beginPath();
        ctx.ellipse(
          x + w * (0.45 + p * 0.25 + i * 0.14),
          foot + w * 0.02 + Math.sin(a) * w * 0.04,
          w * 0.18,
          w * 0.075,
          a,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
    return true;
  }

  /** 程序化光斑：三层同心暖光叠出柔和边缘，不依赖美术资源 */
  private glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    ctx.fillStyle = 'rgba(255,228,170,0.12)';
    for (let i = 3; i > 0; i--) {
      ctx.beginPath();
      ctx.arc(x, y, (radius * i) / 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawEntranceBurst(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number
  ): void {
    const p = this.entrance;
    for (let i = 0; i < 3; i++) {
      const prog = Math.min(1, Math.max(0, p * 1.4 - i * 0.2));
      if (prog <= 0) continue;
      const radius = r * (0.68 + prog * 2.04);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(COLORS[i + 1], (1 - prog) * 0.5);
      ctx.lineWidth = Math.max(1, r * 0.025);
      ctx.stroke();
    }
  }

  private drawGameBackdrop(ctx: CanvasRenderingContext2D): void {
    const vp = this.viewport;
    ctx.save();
    ctx.fillStyle = 'rgba(242,237,228,0.94)';
    ctx.fillRect(0, 0, vp.width, vp.height);
    ctx.strokeStyle = rgba(INK, 0.1);
    ctx.lineWidth = 2;
    ctx.strokeRect(vp.px(0.046), vp.px(0.046), vp.width - vp.px(0.092), vp.height - vp.px(0.092));
    ctx.strokeStyle = rgba(INK, 0.06);
    ctx.strokeRect(vp.px(0.066), vp.px(0.066), vp.width - vp.px(0.132), vp.height - vp.px(0.132));
    ctx.restore();
  }

  /** 供调试/展示：当前逻辑日 */
  get today(): string {
    return dayKey(Date.now());
  }
}
