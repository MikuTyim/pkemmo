import { audio } from '../audio';
import { COLORS, INK, MEMORY_PAIRS, MEMORY_TIME_MS } from '../core/constants';
import { mulberry32, shuffle } from '../core/rng';
import { MEMORY } from '../core/strings';
import { formatTimer } from '../core/time';
import type { MiniGame } from '../render/scene';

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
  ctx.lineWidth = 3;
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

  constructor(private onFinish: (pairs: number, remainMs: number) => void) {
    const rng = mulberry32(20261217);
    const deck: { pair: number; shape: number }[] = [];
    for (let p = 0; p < MEMORY_PAIRS; p++) {
      deck.push({ pair: p, shape: p });
      deck.push({ pair: p, shape: p });
    }
    const shuffled = shuffle(deck, rng);
    const w = 158;
    const hgt = 232;
    const gap = 12;
    const startX = (720 - (4 * w + 3 * gap)) / 2;
    const startY = 400;
    shuffled.forEach((item, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      this.cards.push({
        pair: item.pair,
        shape: item.shape,
        x: startX + col * (w + gap),
        y: startY + row * (hgt + 28),
        w,
        h: hgt,
        open: false,
        matched: false,
      });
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
    audio.flip();
    if (this.opened.length < 2) return;
    const [a, b] = this.opened;
    if (this.cards[a].pair === this.cards[b].pair) {
      this.cards[a].matched = true;
      this.cards[b].matched = true;
      this.pairs += 1;
      this.opened = [];
      audio.match();
      if (this.pairs >= MEMORY_PAIRS) this.finishAt = this.elapsed + 450;
    } else {
      this.lockUntil = this.elapsed + 760;
      audio.miss();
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
    // 卡牌区背景
    ctx.save();
    ctx.fillStyle = 'rgba(234,226,211,0.5)';
    roundRect(ctx, 16, 350, 688, 566, 26);
    ctx.fill();
    ctx.restore();

    for (const c of this.cards) {
      const lift = c.open || c.matched ? -6 : 0;
      ctx.save();
      if (c.matched) ctx.globalAlpha = 0.62;
      roundRect(ctx, c.x, c.y + lift, c.w, c.h, 16);
      ctx.fillStyle = c.open ? '#FBF7ED' : '#EDE4D3';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();

      if (c.open) {
        drawSymbol(
          ctx,
          c.shape,
          c.x + c.w / 2,
          c.y + c.h / 2 + lift,
          c.w * 0.56,
          SYMBOL_COLORS[c.pair]
        );
      } else {
        // 背面：环形纹章 + 斜线
        const cx = c.x + c.w / 2;
        const cy = c.y + c.h / 2 + lift;
        ctx.save();
        ctx.strokeStyle = 'rgba(43,42,40,0.18)';
        ctx.lineWidth = 1.4;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(c.x + 12, cy + i * 26 - 12);
          ctx.lineTo(c.x + c.w - 12, cy + i * 26 - 40);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(43,42,40,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = 'rgba(43,42,40,0.35)';
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
          ctx.lineTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
          ctx.strokeStyle = 'rgba(43,42,40,0.3)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (c.matched) {
        roundRect(ctx, c.x - 4, c.y + lift - 4, c.w + 8, c.h + 8, 20);
        ctx.strokeStyle = `${SYMBOL_COLORS[c.pair]}99`;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 底部提示
    ctx.save();
    ctx.fillStyle = 'rgba(43,42,40,0.45)';
    ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(MEMORY.flipHint, 360, 968);
    ctx.restore();
    void this.hintPulse;
  }
}
