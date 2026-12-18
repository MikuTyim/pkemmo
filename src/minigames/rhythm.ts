import { emit } from '../core/events.ts';
import { COLORS, RHYTHM_PHASES, RHYTHM_TIME_MS, RHYTHM_TOTAL_ORBS } from '../core/constants.ts';
import { mulberry32 } from '../core/rng.ts';
import { RHYTHM } from '../core/strings.ts';
import { formatTimer } from '../core/time.ts';
import type { MiniGame } from '../render/scene.ts';
import type { Viewport } from '../render/viewport.ts';

interface Orb {
  spawn: number;
  fall: number;
  /** 归一化横坐标 0–1 */
  ux: number;
  phase: number;
  hit: boolean;
  missed: boolean;
}

interface Burst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
}

export class RhythmGame implements MiniGame {
  private orbs: Orb[] = [];
  private bursts: Burst[] = [];
  private elapsed = 0;
  private hits = 0;
  private done = false;
  private endAt = RHYTHM_TIME_MS;
  private viewport: Viewport;
  private onFinish: (hits: number) => void;

  constructor(onFinish: (hits: number) => void, viewport: Viewport) {
    this.onFinish = onFinish;
    this.viewport = viewport;
    const rng = mulberry32(0x9e37);
    RHYTHM_PHASES.forEach((phase, pi) => {
      for (let i = 0; i < phase.count; i++) {
        this.orbs.push({
          spawn: phase.from + i * phase.interval,
          fall: phase.fall,
          ux: 0.139 + rng() * 0.722,
          phase: pi,
          hit: false,
          missed: false,
        });
      }
    });
    this.orbs = this.orbs.slice(0, RHYTHM_TOTAL_ORBS);
  }

  resize(viewport: Viewport): void {
    this.viewport = viewport;
    // 粒子是瞬时表现，换尺寸时清掉，避免停在旧坐标
    this.bursts = [];
  }

  private get startY(): number {
    return this.viewport.contentTop - this.viewport.px(0.055);
  }

  private get endY(): number {
    return this.viewport.contentBottom - this.viewport.px(0.06);
  }

  private get catchY(): number {
    return this.endY - this.viewport.px(0.14);
  }

  update(dt: number): void {
    if (this.done) return;
    this.elapsed += dt;
    for (const b of this.bursts) {
      b.life -= dt;
      b.x += b.vx * (dt / 16);
      b.y += b.vy * (dt / 16);
      b.vy += 0.18 * (dt / 16);
    }
    this.bursts = this.bursts.filter((b) => b.life > 0);
    for (const orb of this.orbs) {
      if (orb.hit || orb.missed) continue;
      if (this.elapsed < orb.spawn) continue;
      if (this.orbY(orb) > this.endY) orb.missed = true;
    }
    if (this.elapsed >= this.endAt) this.finish();
  }

  private orbY(orb: Orb): number {
    const p = (this.elapsed - orb.spawn) / orb.fall;
    return this.startY + p * (this.endY - this.startY);
  }

  private orbX(orb: Orb): number {
    return this.viewport.x(orb.ux);
  }

  pointerDown(x: number, y: number): void {
    if (this.done) return;
    const hitRadius = this.viewport.px(0.075);
    let best = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this.orbs.length; i++) {
      const orb = this.orbs[i];
      if (orb.hit || orb.missed) continue;
      if (this.elapsed < orb.spawn) continue;
      const oy = this.orbY(orb);
      if (oy < this.viewport.contentTop - 10 || oy > this.endY + 40) continue;
      const dx = x - this.orbX(orb);
      const dy = y - oy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < hitRadius && (y > this.viewport.contentTop + 60 || Math.abs(dy) < 60)) {
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
    }
    if (best >= 0) {
      const orb = this.orbs[best];
      orb.hit = true;
      this.hits += 1;
      emit('game.rhythm.hit');
      const oy = this.orbY(orb);
      const color = this.orbColor(orb.phase);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = 1.6 + Math.random() * 3.4;
        this.bursts.push({
          x: this.orbX(orb),
          y: oy,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 0.6,
          life: 420 + Math.random() * 240,
          max: 660,
          color,
        });
      }
    } else {
      emit('ui.tap');
    }
  }

  endEarly(): void {
    this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.onFinish(this.hits);
  }

  isDone(): boolean {
    return this.done;
  }

  hud(): { time: string; stat: string } {
    return {
      time: formatTimer(RHYTHM_TIME_MS - Math.min(this.elapsed, RHYTHM_TIME_MS)),
      stat: `${RHYTHM.hits} ${this.hits}`,
    };
  }

  private orbColor(phase: number): string {
    return [COLORS[2], COLORS[5], COLORS[3]][phase] ?? COLORS[2];
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const vp = this.viewport;
    const orbRadius = vp.px(0.0375);
    const catchY = this.catchY;

    ctx.save();
    ctx.strokeStyle = 'rgba(43,42,40,0.08)';
    ctx.lineWidth = Math.max(1, vp.px(0.0035));
    ctx.setLineDash([8, 14]);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(vp.x(i / 4), vp.contentTop + vp.px(0.12));
      ctx.lineTo(vp.x(i / 4), this.endY);
      ctx.stroke();
    }
    ctx.restore();

    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 0.004);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(vp.x(0.083), catchY);
    ctx.bezierCurveTo(vp.x(0.333), catchY - vp.px(0.02), vp.x(0.667), catchY + vp.px(0.02), vp.x(0.917), catchY);
    ctx.strokeStyle = `rgba(43,42,40,${0.22 + pulse * 0.1})`;
    ctx.lineWidth = Math.max(1.5, vp.px(0.0075));
    ctx.stroke();
    ctx.setLineDash([3, 9]);
    ctx.strokeStyle = 'rgba(43,42,40,0.16)';
    ctx.lineWidth = Math.max(1, vp.px(0.005));
    ctx.stroke();
    ctx.restore();

    for (const orb of this.orbs) {
      if (orb.hit || orb.missed) continue;
      if (this.elapsed < orb.spawn) continue;
      const y = this.orbY(orb);
      if (y < this.startY - vp.px(0.02) || y > this.endY + vp.px(0.06)) continue;
      const color = this.orbColor(orb.phase);
      const alpha = y > catchY ? Math.max(0.15, 1 - (y - catchY) / vp.px(0.18)) : 1;
      const x = this.orbX(orb);
      ctx.save();
      ctx.globalAlpha = alpha;

      const trail = vp.px(0.153);
      const grad = ctx.createLinearGradient(0, y - trail, 0, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `${color}66`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, vp.px(0.014));
      ctx.beginPath();
      ctx.moveTo(x, y - trail);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, orbRadius, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, vp.px(0.0055));
      ctx.shadowColor = color;
      ctx.shadowBlur = vp.px(0.025);
      ctx.stroke();
      ctx.shadowBlur = 0;

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + this.elapsed * 0.001;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * orbRadius * 1.19, y + Math.sin(a) * orbRadius * 1.19);
        ctx.lineTo(x + Math.cos(a) * orbRadius * 1.44, y + Math.sin(a) * orbRadius * 1.44);
        ctx.strokeStyle = `${color}cc`;
        ctx.lineWidth = Math.max(1, vp.px(0.004));
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(x, y, orbRadius * 0.33, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF6';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, orbRadius * 0.15, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }

    for (const b of this.bursts) {
      const a = Math.max(0, b.life / b.max);
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.5 * a + 1, 0, Math.PI * 2);
      ctx.fillStyle = `${b.color}${Math.round(a * 200)
        .toString(16)
        .padStart(2, '0')}`;
      ctx.fill();
    }

    ctx.save();
    ctx.fillStyle = 'rgba(43,42,40,0.4)';
    ctx.font = `${Math.max(12, vp.px(0.028))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(RHYTHM.hint, vp.x(0.5), vp.contentBottom - vp.px(0.02));
    ctx.restore();
  }
}
