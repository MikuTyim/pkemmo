import { COLORS, INK } from '../core/constants';
import { dayKey } from '../core/time';
import { drawCreature, drawShadow, type CreatureLook } from './creature';

export interface MiniGame {
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  pointerDown(x: number, y: number): void;
  isDone(): boolean;
  hud(): { time: string; stat: string };
  endEarly?(): void;
}

export type SceneMode = 'create' | 'home' | 'game';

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
  mode: SceneMode = 'create';
  game: MiniGame | null = null;
  happy = 0;
  mood = 60;
  entrance = 1;
  private t = 0;
  private texture: HTMLCanvasElement | null = null;

  constructor() {
    this.buildTexture();
  }

  private buildTexture(): void {
    const c = document.createElement('canvas');
    c.width = 720;
    c.height = 1280;
    const g = c.getContext('2d');
    if (!g) return;
    g.fillStyle = '#F2EDE4';
    g.fillRect(0, 0, 720, 1280);
    // 纸感细点
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 2400; i++) {
      const x = rnd() * 720;
      const y = rnd() * 1280;
      const a = 0.02 + rnd() * 0.03;
      g.fillStyle = `rgba(43,42,40,${a})`;
      g.fillRect(x, y, 1.2, 1.2);
    }
    // 上部暖光
    const grad = g.createLinearGradient(0, 0, 0, 1280);
    grad.addColorStop(0, 'rgba(255,250,240,0.55)');
    grad.addColorStop(0.5, 'rgba(255,250,240,0)');
    grad.addColorStop(1, 'rgba(120,110,95,0.10)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 720, 1280);
    this.texture = c;
  }

  setLook(look: CreatureLook | null): void {
    this.look = look;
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

  private happyUntil = 0;

  update(dt: number): void {
    this.t += dt;
    if (this.happy > 0 && this.t > this.happyUntil) {
      this.happy = Math.max(0, this.happy - dt / 600);
    }
    if (this.entrance < 1) {
      this.entrance = Math.min(1, this.entrance + dt / 1600);
    }
    this.game?.update(dt);
  }

  pointerDown(x: number, y: number): void {
    this.game?.pointerDown(x, y);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.texture) ctx.drawImage(this.texture, 0, 0);
    else {
      ctx.fillStyle = '#F2EDE4';
      ctx.fillRect(0, 0, 720, 1280);
    }

    if (this.mode === 'game') {
      this.drawGameBackdrop(ctx);
    } else {
      this.drawAmbient(ctx);
      if (this.mode === 'create') this.drawCreateStage(ctx);
      else this.drawHomeStage(ctx);
    }

    if (this.game) {
      this.game.draw(ctx);
    }
  }

  private drawAmbient(ctx: CanvasRenderingContext2D): void {
    const t = this.t;
    // 大环纹章
    const cx = 360;
    const cy = this.mode === 'create' ? 560 : 760;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = rgba(INK, 0.14);
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, 250 + i * 26, 0, Math.PI * 2);
      ctx.setLineDash(i === 0 ? [2, 12] : i === 1 ? [60, 20] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // 刻度
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + t * 0.00005;
      const r0 = 300;
      const r1 = i % 4 === 0 ? 314 : 307;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.strokeStyle = rgba(INK, i % 4 === 0 ? 0.16 : 0.09);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();

    // 浮尘
    for (let i = 0; i < 14; i++) {
      const a = t * 0.00018 + i * 1.7;
      const x = 360 + Math.cos(a) * (150 + (i % 5) * 60);
      const y = cy + Math.sin(a * 1.3) * (170 + (i % 3) * 50);
      const size = 1.5 + (i % 3);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fillStyle = rgba(INK, 0.1);
      ctx.fill();
    }
  }

  private drawCreateStage(ctx: CanvasRenderingContext2D): void {
    if (!this.look) return;
    const y = 560;
    drawShadow(ctx, 360, y + 118, 1, 0.12);
    drawCreature(
      ctx,
      this.look,
      360,
      y,
      {
        t: this.t,
        happy: this.happy,
        entrance: this.entrance,
        mood: this.mood,
      },
      118
    );
    if (this.entrance < 1) this.drawEntranceBurst(ctx, 360, y);
  }

  private drawHomeStage(ctx: CanvasRenderingContext2D): void {
    if (!this.look) return;
    const levelScale = this.look.level >= 10 ? 1.3 : this.look.level >= 5 ? 1.15 : 1;
    drawShadow(ctx, 360, 900, levelScale, 0.16);
    // 地面环
    ctx.save();
    ctx.strokeStyle = rgba(INK, 0.12);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(360, 908, 210, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(360, 908, 160, 24, 0, 0, Math.PI * 2);
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = rgba(INK, 0.09);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawCreature(
      ctx,
      this.look,
      360,
      772,
      {
        t: this.t,
        happy: this.happy,
        entrance: this.entrance,
        mood: this.mood,
      },
      118
    );
    if (this.entrance < 1) this.drawEntranceBurst(ctx, 360, 772);
  }

  private drawEntranceBurst(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    const p = this.entrance;
    const count = 3;
    for (let i = 0; i < count; i++) {
      const prog = Math.min(1, Math.max(0, p * 1.4 - i * 0.2));
      if (prog <= 0) continue;
      const radius = 80 + prog * 240;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(COLORS[i + 1], (1 - prog) * 0.5);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  private drawGameBackdrop(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = 'rgba(242,237,228,0.94)';
    ctx.fillRect(0, 0, 720, 1280);
    ctx.strokeStyle = rgba(INK, 0.1);
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 684, 1244);
    ctx.strokeStyle = rgba(INK, 0.06);
    ctx.strokeRect(26, 26, 668, 1228);
    ctx.restore();
  }

  /** 供调试/展示：当前逻辑日 */
  get today(): string {
    return dayKey(Date.now());
  }
}
