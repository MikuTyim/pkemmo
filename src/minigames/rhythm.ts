import { audio } from '../audio';
import {
  COLORS,
  RHYTHM_PHASES,
  RHYTHM_TIME_MS,
  RHYTHM_TOTAL_ORBS,
} from '../core/constants';
import { mulberry32 } from '../core/rng';
import { RHYTHM } from '../core/strings';
import { formatTimer } from '../core/time';
import type { MiniGame } from '../render/scene';

interface Orb {
  spawn: number;
  fall: number;
  x: number;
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

const CATCH_Y = 1090;
const START_Y = -70;
const END_Y = 1180;
const HIT_RADIUS = 54;

export class RhythmGame implements MiniGame {
  private orbs: Orb[] = [];
  private bursts: Burst[] = [];
  private elapsed = 0;
  private hits = 0;
  private done = false;
  private endAt = RHYTHM_TIME_MS;

  constructor(private onFinish: (hits: number) => void) {
    const rng = mulberry32(0x9e37);
    RHYTHM_PHASES.forEach((phase, pi) => {
      for (let i = 0; i < phase.count; i++) {
        this.orbs.push({
          spawn: phase.from + i * phase.interval,
          fall: phase.fall,
          x: 100 + rng() * 520,
          phase: pi,
          hit: false,
          missed: false,
        });
      }
    });
    // 三段投放，合计 27 个光点
    this.orbs = this.orbs.slice(0, RHYTHM_TOTAL_ORBS);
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
      const y = this.orbY(orb);
      if (y > 1280) orb.missed = true;
    }
    if (this.elapsed >= this.endAt) this.finish();
  }

  private orbY(orb: Orb): number {
    const p = (this.elapsed - orb.spawn) / orb.fall;
    return START_Y + p * (END_Y - START_Y);
  }

  pointerDown(x: number, y: number): void {
    if (this.done) return;
    let best = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this.orbs.length; i++) {
      const orb = this.orbs[i];
      if (orb.hit || orb.missed) continue;
      if (this.elapsed < orb.spawn) continue;
      const oy = this.orbY(orb);
      if (oy < -10 || oy > 1220) continue;
      const dx = x - orb.x;
      const dy = y - oy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < HIT_RADIUS && (y > 120 || Math.abs(dy) < 60)) {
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
      audio.hit(this.hits);
      const oy = this.orbY(orb);
      const color = this.orbColor(orb.phase);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = 1.6 + Math.random() * 3.4;
        this.bursts.push({
          x: orb.x,
          y: oy,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 0.6,
          life: 420 + Math.random() * 240,
          max: 660,
          color,
        });
      }
    } else {
      audio.tap();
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
    // 节奏轨道
    ctx.save();
    ctx.strokeStyle = 'rgba(43,42,40,0.08)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([8, 14]);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((720 / 4) * i, 190);
      ctx.lineTo((720 / 4) * i, 1210);
      ctx.stroke();
    }
    ctx.restore();

    // 接取线
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 0.004);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(60, CATCH_Y);
    ctx.bezierCurveTo(240, CATCH_Y - 8, 480, CATCH_Y + 8, 660, CATCH_Y);
    ctx.strokeStyle = `rgba(43,42,40,${0.22 + pulse * 0.1})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([3, 9]);
    ctx.strokeStyle = 'rgba(43,42,40,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 光点
    for (const orb of this.orbs) {
      if (orb.hit || orb.missed) continue;
      if (this.elapsed < orb.spawn) continue;
      const y = this.orbY(orb);
      if (y < -60 || y > 1240) continue;
      const color = this.orbColor(orb.phase);
      const alpha = y > CATCH_Y ? Math.max(0.15, 1 - (y - CATCH_Y) / 170) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;

      // 拖尾
      const grad = ctx.createLinearGradient(0, y - 110, 0, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `${color}66`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(orb.x, y - 110);
      ctx.lineTo(orb.x, y);
      ctx.stroke();

      // 外环
      ctx.beginPath();
      ctx.arc(orb.x, y, 27, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 刻度
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + this.elapsed * 0.001;
        ctx.beginPath();
        ctx.moveTo(orb.x + Math.cos(a) * 32, y + Math.sin(a) * 32);
        ctx.lineTo(orb.x + Math.cos(a) * 39, y + Math.sin(a) * 39);
        ctx.strokeStyle = `${color}cc`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // 内芯
      ctx.beginPath();
      ctx.arc(orb.x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF6';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(orb.x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }

    // 命中粒子
    for (const b of this.bursts) {
      const a = Math.max(0, b.life / b.max);
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.5 * a + 1, 0, Math.PI * 2);
      ctx.fillStyle = `${b.color}${Math.round(a * 200)
        .toString(16)
        .padStart(2, '0')}`;
      ctx.fill();
    }

    // 底部提示
    ctx.save();
    ctx.fillStyle = 'rgba(43,42,40,0.4)';
    ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(RHYTHM.hint, 360, 1215);
    ctx.restore();
  }
}
