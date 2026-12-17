import { COLORS, INK } from '../core/constants';
import { dayKey } from '../core/time';
import { drawRoomBg } from './backdrop';
import {
  drawCreature,
  drawShadow,
  type ActionId,
  type CreatureLook,
  type ExpressionId,
} from './creature';

export interface MiniGame {
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  pointerDown(x: number, y: number): void;
  isDone(): boolean;
  hud(): { time: string; stat: string };
  endEarly?(): void;
}

export type SceneMode = 'create' | 'home' | 'game';
export type PetPart = 'head' | 'body' | 'tail';

function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
  return `rgba(${r},${g},${b},${a})`;
}

const HOME_Y = 900;
const CREATE_Y = 676;
const BASE_RADIUS = 130;
const MICRO_MS = 12000;
const LOOK_MS = 30000;

export class Scene {
  look: CreatureLook | null = null;
  mode: SceneMode = 'create';
  game: MiniGame | null = null;
  happy = 0;
  mood = 60;
  fullness = 70;
  entrance = 1;
  decor = 0;
  onPet?: (part: PetPart) => void;
  onScrubDone?: () => void;

  private t = 0;
  private texture: HTMLCanvasElement | null = null;
  private happyUntil = 0;
  private action: ActionId = 'idle';
  private actionUntil = 0;
  private expression: ExpressionId | null = null;
  private expressionUntil = 0;
  private micro: 'none' | 'yawn' | 'tail' | 'look' = 'none';
  private microUntil = 0;
  private idleClock = 0;
  private lookClock = 0;
  private lookUntil = 0;
  private lookX = 0;
  private pointerX = 360;
  private dragging = false;
  private dragPart: PetPart | null = null;
  private lastDragAt = 0;
  private scrubMs = 0;
  private scrubFade = 0;
  private petSymbol: { kind: 'heart' | 'spark' | 'note'; until: number } | null = null;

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

  setDecor(count: number): void {
    this.decor = count;
  }

  startEntrance(): void {
    this.entrance = 0;
  }

  triggerHappy(duration = 2400): void {
    this.happy = 1;
    this.happyUntil = this.t + duration;
    this.setAction('happy', duration);
  }

  setAction(action: ActionId, duration: number): void {
    this.action = action;
    this.actionUntil = this.t + duration;
  }

  setExpression(expression: ExpressionId, duration = 1200): void {
    this.expression = expression;
    this.expressionUntil = this.t + duration;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.happy > 0 && this.t > this.happyUntil) {
      this.happy = Math.max(0, this.happy - dt / 600);
    }
    if (this.action !== 'idle' && this.t > this.actionUntil) {
      this.action = 'idle';
    }
    if (this.expression && this.t > this.expressionUntil) {
      this.expression = null;
    }
    if (this.micro !== 'none' && this.t > this.microUntil) {
      this.micro = 'none';
    }
    if (this.petSymbol && this.t > this.petSymbol.until) this.petSymbol = null;
    if (this.scrubFade > 0) this.scrubFade = Math.max(0, this.scrubFade - dt);

    if (this.mode === 'home') {
      this.idleClock += dt;
      this.lookClock += dt;
      if (this.idleClock >= MICRO_MS) {
        this.idleClock = 0;
        const pool: ('yawn' | 'tail' | 'look')[] = ['yawn', 'tail', 'look'];
        this.micro = pool[Math.floor(Math.random() * pool.length)];
        this.microUntil = this.t + 2200;
      }
      if (this.lookClock >= LOOK_MS) {
        this.lookClock = 0;
        this.lookUntil = this.t + 2400;
        this.lookX = Math.max(-1, Math.min(1, (this.pointerX - 360) / 260));
        this.micro = 'look';
        this.microUntil = this.t + 2400;
      }
    }

    if (this.entrance < 1) {
      this.entrance = Math.min(1, this.entrance + dt / 1600);
    }
    this.game?.update(dt);
  }

  pointerMove(x: number, y: number): void {
    this.pointerX = x;
    void y;
    if (!this.dragging || this.mode !== 'home') return;
    const now = performance.now();
    const dt = Math.min(120, now - this.lastDragAt);
    this.lastDragAt = now;
    if (dt <= 0) return;
    if (this.dragPart === 'body' || this.dragPart === 'head') {
      this.scrubMs += dt;
      this.scrubFade = 700;
      if (this.scrubMs >= 3000) {
        this.scrubMs = 0;
        this.onScrubDone?.();
        this.setAction('shake', 1200);
        this.setExpression('happy', 1400);
      }
    }
  }

  pointerDown(x: number, y: number): PetPart | null {
    if (this.game) {
      this.game.pointerDown(x, y);
      return null;
    }
    if (this.mode !== 'home') return null;
    const part = this.hitTest(x, y);
    if (!part) return null;
    this.dragging = true;
    this.dragPart = part;
    this.scrubMs = 0;
    this.lastDragAt = performance.now();
    if (part === 'head') {
      this.setExpression('shy', 1400);
      this.petSymbol = { kind: 'heart', until: this.t + 1200 };
    } else if (part === 'body') {
      this.setExpression('surprised', 1200);
      this.petSymbol = { kind: 'spark', until: this.t + 1200 };
      this.happy = Math.max(this.happy, 0.4);
    } else {
      this.setExpression('happy', 1300);
      this.setAction('happy', 900);
      this.petSymbol = { kind: 'note', until: this.t + 1200 };
      this.micro = 'tail';
      this.microUntil = this.t + 1200;
    }
    this.onPet?.(part);
    return part;
  }

  pointerUp(): void {
    this.dragging = false;
    this.dragPart = null;
  }

  private geometry(): { hr: number; scale: number; cy: number; ground: number } {
    const scale = this.look
      ? this.look.level >= 10
        ? 1.3
        : this.look.level >= 5
          ? 1.15
          : 1
      : 1;
    const ground = this.mode === 'home' ? HOME_Y : CREATE_Y;
    const hr = BASE_RADIUS * 0.49;
    return { hr, scale, cy: ground - 5 * hr * scale, ground };
  }

  private hitTest(x: number, y: number): PetPart | null {
    const { hr, scale, cy } = this.geometry();
    const headDist = Math.hypot((x - 360) / (1.24 * hr * scale), (y - cy) / (1.18 * hr * scale));
    if (headDist <= 1) return 'head';
    const tailX = 360 + 1.24 * hr * scale;
    const tailY = cy + 3.1 * hr * scale;
    if (Math.hypot((x - tailX) / (0.62 * hr * scale), (y - tailY) / (0.62 * hr * scale)) <= 1) {
      return 'tail';
    }
    const bodyY = cy + 2.5 * hr * scale;
    const bodyDist = Math.hypot((x - 360) / (1.1 * hr * scale), (y - bodyY) / (1.55 * hr * scale));
    if (bodyDist <= 1) return 'body';
    return null;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.mode === 'home' && this.look) {
      drawRoomBg(ctx, this.look.outfit.bg, this.t, this.decor);
    } else if (this.texture) {
      ctx.drawImage(this.texture, 0, 0);
    } else {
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
    const cx = 360;
    const cy = this.mode === 'create' ? 520 : 760;
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = rgba(INK, 0.14);
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, 250 + i * 26, 0, Math.PI * 2);
      ctx.setLineDash(i === 0 ? [2, 12] : i === 1 ? [60, 20] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);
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
    const y = CREATE_Y;
    drawShadow(ctx, 360, y, 0.95, 0.12);
    drawCreature(
      ctx,
      this.look,
      360,
      y,
      this.pose(),
      BASE_RADIUS
    );
    if (this.entrance < 1) this.drawEntranceBurst(ctx, 360, y - 170);
  }

  private drawHomeStage(ctx: CanvasRenderingContext2D): void {
    if (!this.look) return;
    const levelScale = this.look.level >= 10 ? 1.3 : this.look.level >= 5 ? 1.15 : 1;
    drawShadow(ctx, 360, HOME_Y, levelScale, 0.16);    ctx.save();
    ctx.strokeStyle = rgba(INK, 0.12);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(360, HOME_Y + 4, 170, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(360, HOME_Y + 4, 126, 20, 0, 0, Math.PI * 2);
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = rgba(INK, 0.09);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawCreature(ctx, this.look, 360, HOME_Y, this.pose(), BASE_RADIUS);
    this.drawPetSymbol(ctx);
    if (this.entrance < 1) this.drawEntranceBurst(ctx, 360, HOME_Y - 170);
  }

  private pose() {
    let lookX = 0;
    if (this.micro === 'look') {
      lookX = Math.sin(this.t * 0.003) * 0.8;
    }
    if (this.t < this.lookUntil) {
      lookX = this.lookX;
    }
    return {
      t: this.t,
      happy: this.happy,
      entrance: this.entrance,
      mood: this.mood,
      action: this.action,
      hungry: this.fullness < 25,
      lookX,
      micro: this.micro,
      expression: this.expression ?? undefined,
      scrub: this.scrubFade > 0 ? 0.9 : 0,
    };
  }

  private drawPetSymbol(ctx: CanvasRenderingContext2D): void {
    if (!this.petSymbol) return;
    const { hr, scale, cy } = this.geometry();
    const x = 360 + 1.5 * hr * scale;
    const y = cy - 0.4 * hr * scale + Math.sin(this.t * 0.006) * 6;
    ctx.save();
    ctx.translate(x, y);
    if (this.petSymbol.kind === 'heart') {
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.bezierCurveTo(-18, -2, -12, -18, 0, -10);
      ctx.bezierCurveTo(12, -18, 18, -2, 0, 12);
      ctx.fillStyle = rgba('#D97C86', 0.9);
      ctx.fill();
    } else if (this.petSymbol.kind === 'spark') {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 === 0 ? 16 : 6;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = rgba('#E8C98C', 0.95);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 12, -0.4, 0, Math.PI * 2);
      ctx.fillStyle = rgba(INK, 0.75);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(6, -10);
      ctx.lineTo(16, -26);
      ctx.strokeStyle = rgba(INK, 0.75);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEntranceBurst(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    const p = this.entrance;
    for (let i = 0; i < 3; i++) {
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

  get today(): string {
    return dayKey(Date.now());
  }
}
