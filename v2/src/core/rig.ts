// LayerRig：19 层分层的关键帧采样（位移 / 旋转 / 缩放 / 透明度），无网格蒙皮。
// 每层一条循环轨道；眼睛层额外叠加眨眼包络；轮廓光层由昼夜调色板驱动透明度。
// 全部为纯计算，可在 Node 下单测。

import { ACTOR_LAYERS } from './actorGeometry.ts';
import { mulberry32, randRange, type Rng } from './rng.ts';
import { smoothstep } from './palette.ts';

export interface Keyframe {
  /** 轨道内时间（ms），必须升序 */
  t: number;
  dx?: number;
  dy?: number;
  /** 弧度 */
  rot?: number;
  sx?: number;
  sy?: number;
  alpha?: number;
}

export interface LayerTrack {
  sprite: string;
  loopMs: number;
  /** 相位偏移（ms），让 19 层错开呼吸节奏 */
  phase: number;
  keys: Keyframe[];
}

export interface LayerSample {
  dx: number;
  dy: number;
  rot: number;
  sx: number;
  sy: number;
  alpha: number;
}

export interface ActorRig {
  tracks: LayerTrack[];
  /** 呼吸周期（ms），供调试与单测 */
  breathMs: number;
  /** 眨眼间隔区间（ms） */
  blinkMinMs: number;
  blinkMaxMs: number;
  blinkDurationMs: number;
}

const DEG = Math.PI / 180;

export function createEmptySample(): LayerSample {
  return { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1 };
}

/** 生成一条 3 关键帧的往复轨道（0 → 峰值 → 0） */
function breatheTrack(
  sprite: string,
  loopMs: number,
  phase: number,
  peak: Partial<Keyframe>,
): LayerTrack {
  const mid = Math.round(loopMs / 2);
  return {
    sprite,
    loopMs,
    phase,
    keys: [
      { t: 0, ...baseKey(peak) },
      { t: mid, ...peak },
      { t: loopMs, ...baseKey(peak) },
    ],
  };
}

function baseKey(peak: Partial<Keyframe>): Omit<Keyframe, 't'> {
  return {
    dx: 0,
    dy: 0,
    rot: 0,
    sx: 1,
    sy: 1,
    alpha: peak.alpha !== undefined ? 1 : undefined,
  };
}

/**
 * 依据 seed 生成 19 层 Rig。振幅 / 周期 / 相位随 seed 微扰，
 * 保证 3 只角色待机动画不同步，同时完全可复现。
 */
export function buildActorRig(seed: number): ActorRig {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const breathMs = Math.round(randRange(rng, 2800, 3800));
  const amp = randRange(rng, 0.8, 1.2);
  const swayAmp = randRange(rng, 0.6, 1.1);

  const mk = (sprite: string, peak: Partial<Keyframe>, phaseJitter = 0.35): LayerTrack => {
    const phase = Math.round(randRange(rng, 0, breathMs * phaseJitter));
    return breatheTrack(sprite, breathMs, phase, peak);
  };

  const tracks: LayerTrack[] = [
    mk('hairBack', {
      dx: 0.6 * swayAmp,
      rot: 1.6 * DEG * swayAmp,
    }),
    mk('legB', { dy: 0.5 * amp }),
    mk('legF', { dy: 0.5 * amp }),
    mk('skirt', { sy: 1 + 0.025 * amp, dy: -0.3 * amp }),
    mk('torso', { sy: 1 + 0.018 * amp, sx: 1 - 0.008 * amp }),
    mk('armB', { rot: 3.4 * DEG * swayAmp, dy: 0.4 }),
    mk('armF', { rot: -3.4 * DEG * swayAmp, dy: 0.4 }),
    mk('neck', { dy: -0.3 * amp }),
    mk('head', { dy: -1.1 * amp, rot: 1.4 * DEG * swayAmp }),
    mk('earL', { rot: 4 * DEG * swayAmp }),
    mk('earR', { rot: -4 * DEG * swayAmp }),
    mk('hairFront', { dy: -0.6 * amp }),
    mk('browL', { dy: -0.4 }),
    mk('browR', { dy: -0.4 }),
    mk('eyeL', {}),
    mk('eyeR', {}),
    mk('mouth', { sy: 0.86, dy: 0.2 }),
    mk('rimOuter', { alpha: 0.62 }),
    mk('rimInner', { alpha: 0.45 }),
  ];

  // 保证层数与几何契约一致，防止装配错误静默通过
  if (tracks.length !== ACTOR_LAYERS.length) {
    throw new Error(`图层轨道数 ${tracks.length} 与几何层数 ${ACTOR_LAYERS.length} 不一致`);
  }

  return {
    tracks,
    breathMs,
    blinkMinMs: 2400,
    blinkMaxMs: 5200,
    blinkDurationMs: 150,
  };
}

/** 单条轨道采样（循环，首尾相接） */
export function sampleTrack(track: LayerTrack, timeMs: number, out: LayerSample): LayerSample {
  const loop = track.loopMs;
  const raw = timeMs + track.phase;
  let t = raw % loop;
  if (t < 0) t += loop;

  const keys = track.keys;
  let i = keys.length - 1;
  for (let k = 0; k < keys.length - 1; k += 1) {
    if (t >= keys[k].t && t < keys[k + 1].t) {
      i = k;
      break;
    }
  }
  const a = keys[i];
  const b = keys[(i + 1) % keys.length];
  const span = i === keys.length - 1 ? loop - a.t + b.t : b.t - a.t;
  const localRaw = i === keys.length - 1 ? t - a.t : t - a.t;
  const local = span > 0 ? smoothstep(localRaw / span) : 0;

  out.dx = lerp(a.dx ?? 0, b.dx ?? 0, local);
  out.dy = lerp(a.dy ?? 0, b.dy ?? 0, local);
  out.rot = lerp(a.rot ?? 0, b.rot ?? 0, local);
  out.sx = lerp(a.sx ?? 1, b.sx ?? 1, local);
  out.sy = lerp(a.sy ?? 1, b.sy ?? 1, local);
  out.alpha = lerp(a.alpha ?? 1, b.alpha ?? 1, local);
  return out;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 一次眨眼的闭合包络：0（睁）→1（闭）→0 */
export function blinkEnvelope(elapsedMs: number, durationMs: number): number {
  if (elapsedMs < 0 || elapsedMs > durationMs || durationMs <= 0) return 0;
  const p = elapsedMs / durationMs;
  return 1 - Math.abs(p * 2 - 1);
}

/**
 * 角色动画状态机：负责随机眨眼与 19 层采样。
 * 每只角色独立 RNG，天然错峰；sample() 复用缓冲区，避免每帧 GC。
 */
export class ActorAnimator {
  readonly rig: ActorRig;
  private rng: Rng;
  private blinkStartedAt = -1;
  private nextBlinkAt: number;
  private readonly samples: LayerSample[];

  constructor(seed: number, startAt = 0) {
    this.rig = buildActorRig(seed);
    this.rng = mulberry32(seed ^ 0x51ed270b);
    this.samples = ACTOR_LAYERS.map(() => createEmptySample());
    this.nextBlinkAt = startAt + randRange(this.rng, 400, this.rig.blinkMaxMs);
  }

  /** 当前眨眼闭合度 0~1 */
  blinkClosed(nowMs: number): number {
    if (nowMs >= this.nextBlinkAt) {
      this.blinkStartedAt = nowMs;
      this.nextBlinkAt =
        nowMs + randRange(this.rng, this.rig.blinkMinMs, this.rig.blinkMaxMs);
    }
    if (this.blinkStartedAt < 0) return 0;
    return blinkEnvelope(nowMs - this.blinkStartedAt, this.rig.blinkDurationMs);
  }

  /** 采样 19 层（返回内部复用数组，调用方不得长期持有） */
  sample(nowMs: number): readonly LayerSample[] {
    const closed = this.blinkClosed(nowMs);
    for (let i = 0; i < this.rig.tracks.length; i += 1) {
      const track = this.rig.tracks[i];
      const s = sampleTrack(track, nowMs, this.samples[i]);
      const spec = ACTOR_LAYERS[i];
      if (spec.role === 'eye') {
        // 眨眼：Y 轴压缩，X 轴轻微变宽，避免「眼珠消失」的突兀感
        s.sy *= 1 - 0.92 * closed;
        s.sx *= 1 + 0.12 * closed;
        s.alpha *= 1 - 0.15 * closed;
      }
    }
    return this.samples;
  }
}
