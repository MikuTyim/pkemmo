import { emit } from '../core/events.ts';
import { COLORS, INK, MEMORY_PAIRS, MEMORY_TIME_MS } from '../core/constants.ts';
import { mulberry32, shuffle } from '../core/rng.ts';
import { MEMORY } from '../core/strings.ts';
import { formatTimer } from '../core/time.ts';
import type { MiniGame } from '../render/scene.ts';
import { type Viewport } from '../render/viewport.ts';

interface Card {
  pair: number;
  shape: number;
  x: number;
  y: number;
  w: number;
  h: number;
  open: boolean;
  matched: boolean;
}

const SYMBOL_COLORS = [COLORS[0], COLORS[2], COLORS[3], COLORS[5]];

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSymbol(
  ctx: CanvasRenderingContext2D,
  shape: number,
  cx: number,
  cy: number,
  size: number,
  accent: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = Math.max(1.8, size * 0.027);
  ctx.strokeStyle = INK;
  if (shape === 0) {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = `${accent}55`;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  } else if (shape === 1) {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.58);
    ctx.lineTo(size * 0.48, 0);
    ctx.lineTo(0, size * 0.58);
    ctx.lineTo(-size * 0.48, 0);
    ctx.closePath();
    ctx.fillStyle = `${accent}66`;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.5);
    ctx.lineTo(0, size * 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.stroke();
  } else if (shape === 2) {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.55);
    ctx.bezierCurveTo(size * 0.5, -size * 0.1, size * 0.36, size * 0.45, 0, size * 0.55);
    ctx.bezierCurveTo(-size * 0.36, size * 0.45, -size * 0.5, -size * 0.1, 0, -size * 0.55);
    ctx.fillStyle = `${accent}66`;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-size * 0.1, -size * 0.1, size * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fill();
  } else {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, -size * 0.15 + i * size * 0.24, size * 0.42, Math.PI * 0.15, Math.PI * 0.85);
      ctx.strokeStyle = i === 1 ? accent : INK;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export class MemoryGame implements MiniGame {
  private cards: Card[] = [];
  private opened: number[] = [];
  private lockUntil = 0;
  private elapsed = 0;
  private pairs = 0;
  private done = false;
  private finishAt = -1;
  private hintPulse = 0;
  private viewport: Viewport;
  private board = { x: 0, y: 0, w: 0, h: 0 };

  constructor(onFinish: (pairs: number, remainMs: number) => void, viewport: Viewport) {
    this.onFinish = onFinish;
    this.viewport = viewport;
    const rng = mulberry32(20261217);
    const deck: { pair: number; shape: number }[] = [];
    for (let p = 0; p < MEMORY_PAIRS; p++) {
      deck.push({ pair: p, shape: p });
      deck.push({ pair: p, shape: p });
    }
    const shuffled = shuffle(deck, rng);
    shuffled.forEach((item) => {
      this.cards.push({
        pair: item.pair,
        shape: item.shape,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        open: false,
        matched: false,
      });
    });
    this.layout();
  }

  private onFinish: (pairs: number, remainMs: number) => void;

  resize(viewport: Viewport): void {
    this.viewport = viewport;
    this.layout();
  }

  /** 卡牌布局随视口重算：4 列 × 2 行，始终落在 HUD 与底栏之间 */
  private layout(): void {
    const vp = this.viewport;
    const gap = Math.max(6, vp.px(0.018));
    const hud = Math.min(vp.height * 0.15, 112);
    const top = vp.contentTop + hud;
    const bottom = vp.contentBottom - vp.px(0.1);
    const availH = Math.max(160, bottom - top);
    const boardW = vp.width * 0.88;
    const cardW = (boardW - gap * 3) / 4;
    let cardH = cardW * 1.45;
    if (cardH * 2 + gap > availH) cardH = Math.max(64, (availH - gap) / 2);
    const boardH = cardH * 2 + gap;
    const boardY = top + Math.max(0, (availH - boardH) / 2);
    const boardX = vp.x(0.06);
    this.board = { x: boardX, y: boardY, w: boardW, h: boardH };
    this.cards.forEach((card, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      card.x = boardX + col * (cardW + gap);
      card.y = boardY + row * (cardH + gap);
      card.w = cardW;
      card.h = cardH;
    });
  }

  update(dt: number): void {
    if (this.done) return;
    this.elapsed += dt;
    this.hintPulse += dt;
    if (this.lockUntil > 0 && this.elapsed >= this.lockUntil) {
      for (const idx of this.opened) this.cards[idx].open = false;
      this.opened = [];
      this.lockUntil = 0;
    }
    if (this.finishAt > 0 && this.elapsed >= this.finishAt) {
      this.finish();
      return;
    }
    if (this.elapsed >= MEMORY_TIME_MS) {
      this.finish();
    }
  }

  pointerDown(x: number, y: number): void {
    if (this.done || this.lockUntil > 0) return;
    for (let i = 0; i < this.cards.length; i++) {
      const c = this.cards[i];
      if (c.matched || c.open) continue;
      if (x >= c.x - 6 && x <= c.x + c.w + 6 && y >= c.y - 6 && y <= c.y + c.h + 6) {
        this.flip(i);
        return;
      }
    }
  }

  private flip(index: number): void {
    const card = this.cards[index];
    card.open = true;
    this.opened.push(index);
    emit('game.memory.flip');
    if (this.opened.length < 2) return;
    const [a, b] = this.opened;
    if (this.cards[a].pair === this.cards[b].pair) {
      this.cards[a].matched = true;
      this.cards[b].matched = true;
      this.pairs += 1;
      this.opened = [];
      emit('game.memory.match');
      if (this.pairs >= MEMORY_PAIRS) this.finishAt = this.elapsed + 450;
    } else {
      this.lockUntil = this.elapsed + 760;
      emit('game.memory.miss');
    }
  }

  endEarly(): void {
    this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    const remain = Math.max(0, MEMORY_TIME_MS - this.elapsed);
    this.onFinish(this.pairs, remain);
  }

  isDone(): boolean {
    return this.done;
  }

  hud(): { time: string; stat: string } {
    return {
      time: formatTimer(MEMORY_TIME_MS - this.elapsed),
      stat: `${MEMORY.pairs} ${this.pairs}/${MEMORY_PAIRS}`,
    };
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const vp = this.viewport;
    const b = this.board;
    const pad = vp.px(0.028);
    const radius = vp.px(0.036);

    ctx.save();
    ctx.fillStyle = 'rgba(234,226,211,0.5)';
    roundRect(ctx, b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2, radius);
    ctx.fill();
    ctx.restore();

    const designCardW = 158;
    for (const c of this.cards) {
      const s = c.w / designCardW;
      const lift = c.open || c.matched ? -6 * s : 0;
      ctx.save();
      if (c.matched) ctx.globalAlpha = 0.62;
      roundRect(ctx, c.x, c.y + lift, c.w, c.h, Math.max(6, 16 * s));
      ctx.fillStyle = c.open ? '#FBF7ED' : '#EDE4D3';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.5, 3 * s);
      ctx.stroke();

      if (c.open) {
        drawSymbol(ctx, c.shape, c.x + c.w / 2, c.y + c.h / 2 + lift, c.w * 0.56, SYMBOL_COLORS[c.pair]);
      } else {
        const cx = c.x + c.w / 2;
        const cy = c.y + c.h / 2 + lift;
        ctx.save();
        ctx.strokeStyle = 'rgba(43,42,40,0.18)';
        ctx.lineWidth = Math.max(1, 1.4 * s);
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(c.x + 12 * s, cy + i * 26 * s - 12 * s);
          ctx.lineTo(c.x + c.w - 12 * s, cy + i * 26 * s - 40 * s);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 34 * s, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(43,42,40,0.55)';
        ctx.lineWidth = Math.max(1, 2 * s);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 24 * s, 0, Math.PI * 2);
        ctx.setLineDash([5 * s, 7 * s]);
        ctx.strokeStyle = 'rgba(43,42,40,0.35)';
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 40 * s, cy + Math.sin(a) * 40 * s);
          ctx.lineTo(cx + Math.cos(a) * 46 * s, cy + Math.sin(a) * 46 * s);
          ctx.strokeStyle = 'rgba(43,42,40,0.3)';
          ctx.lineWidth = Math.max(1, 2 * s);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (c.matched) {
        roundRect(ctx, c.x - 4 * s, c.y + lift - 4 * s, c.w + 8 * s, c.h + 8 * s, Math.max(8, 20 * s));
        ctx.strokeStyle = `${SYMBOL_COLORS[c.pair]}99`;
        ctx.lineWidth = Math.max(2, 4 * s);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = 'rgba(43,42,40,0.45)';
    ctx.font = `${Math.max(12, vp.px(0.028))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(MEMORY.flipHint, vp.x(0.5), vp.contentBottom - vp.px(0.03));
    ctx.restore();
    void this.hintPulse;
  }
}
