import { COLORS, INK } from '../core/constants.ts';
import { dayKey } from '../core/time.ts';
import { pickMorning } from '../data/morning.ts';
import { drawCreature, drawShadow, type CreatureLook } from './creature.ts';
import { drawPuppet, puppetVisibleBounds, type PuppetState } from './sprite.ts';
import { ART_FRAME } from '../data/outfits.ts';
import type { Viewport } from './viewport.ts';
import { YardPainter, type YardItem } from './yard.ts';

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
  private mItems: string[] = [];
  private mNode: HTMLDivElement | null = null;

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

  /** 摆放变化时调用；只标记数据，真正烘焙发生在下一次 draw */
  setYard(items: readonly YardItem[]): void {
    this.yard.setItems(items);
    this.mItems = items.map((item) => item.furnitureId);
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
    const pick = pickMorning(key, 0, { used, placed: this.mItems });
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
    } else {
      this.drawAmbient(ctx);
      if (this.mode === 'create') {
        this.drawCreateStage(ctx);
      } else {
        // 后景（地面层）→ 定场晨光 → 主宠 → 前景（桌面/挂件层）
        this.yard.draw(ctx, 'back', vp);
        if (this.mNode) {
          ctx.fillStyle = 'rgba(255,232,190,.18)';
          ctx.fillRect(0, 0, vp.width, vp.height);
        }
        this.drawHomeStage(ctx);
        this.yard.draw(ctx, 'front', vp);
      }
    }

    if (this.game) this.game.draw(ctx);
  }

  private drawAmbient(ctx: CanvasRenderingContext2D): void {
    const vp = this.viewport;
    const t = this.t;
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
          t: this.t,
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
        t: this.t,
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
    if (!this.look) return;
    const vp = this.viewport;
    const r = this.creatureRadius();
    const ground = Math.min(vp.y(0.71), vp.contentBottom - vp.px(0.06));
    drawShadow(ctx, vp.x(0.5), ground, (r / BASE_RADIUS) * 1.04, 0.16);
    ctx.save();
    ctx.strokeStyle = rgba(INK, 0.12);
    ctx.lineWidth = Math.max(1, vp.px(0.005));
    ctx.beginPath();
    ctx.ellipse(vp.x(0.5), ground, vp.px(0.29), vp.px(0.047), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(vp.x(0.5), ground, vp.px(0.22), vp.px(0.033), 0, 0, Math.PI * 2);
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = rgba(INK, 0.09);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    this.drawCreatureAt(ctx, vp.x(0.5), ground - r * 0.12, r);
    if (this.entrance < 1) this.drawEntranceBurst(ctx, vp.x(0.5), ground - r, r);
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
