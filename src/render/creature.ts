import { INK, type SpeciesId } from '../core/constants.ts';
import type { Appearance } from '../core/rng.ts';

export interface CreatureLook {
  species: SpeciesId;
  color: string;
  accent: string;
  showAccent: boolean;
  appearance: Appearance;
  level: number;
  /** 主色索引，纸偶图层染色用 */
  colorIndex: number;
}

export interface CreaturePose {
  t: number;
  happy: number;
  entrance: number;
  mood: number;
  silhouette?: boolean;
}

/* ---------- 颜色工具 ---------- */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function mix(hex: string, target: [number, number, number], amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const rr = Math.round(r + (target[0] - r) * amount);
  const gg = Math.round(g + (target[1] - g) * amount);
  const bb = Math.round(b + (target[2] - b) * amount);
  return `#${[rr, gg, bb].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function lighten(hex: string, amount: number): string {
  return mix(hex, [255, 255, 255], amount);
}

function darken(hex: string, amount: number): string {
  return mix(hex, [32, 30, 28], amount);
}

/* ---------- 身体轮廓 ---------- */

function budPath(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(-0.7 * r, 0.18 * r);
  ctx.bezierCurveTo(-0.92 * r, -0.18 * r, -0.72 * r, -0.74 * r, -0.26 * r, -0.86 * r);
  ctx.bezierCurveTo(0.04 * r, -1.02 * r, 0.48 * r, -0.98 * r, 0.66 * r, -0.7 * r);
  ctx.bezierCurveTo(0.94 * r, -0.38 * r, 0.96 * r, 0.16 * r, 0.74 * r, 0.56 * r);
  ctx.bezierCurveTo(0.52 * r, 0.92 * r, -0.22 * r, 0.98 * r, -0.58 * r, 0.76 * r);
  ctx.bezierCurveTo(-0.8 * r, 0.62 * r, -0.82 * r, 0.36 * r, -0.7 * r, 0.18 * r);
  ctx.closePath();
}

const CRYSTAL_POINTS: [number, number][] = [
  [0.02, -1.02],
  [0.46, -0.78],
  [0.72, -0.32],
  [0.78, 0.16],
  [0.52, 0.7],
  [0.08, 0.96],
  [-0.42, 0.78],
  [-0.72, 0.32],
  [-0.62, -0.34],
  [-0.32, -0.76],
];

function crystalPath(ctx: CanvasRenderingContext2D, r: number, t: number): void {
  ctx.beginPath();
  CRYSTAL_POINTS.forEach(([px, py], i) => {
    const wob = Math.sin(t * 0.0012 + i * 1.7) * 0.012 * r;
    const x = px * r + wob;
    const y = py * r + Math.cos(t * 0.001 + i) * 0.008 * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function tidePath(ctx: CanvasRenderingContext2D, r: number, t: number): void {
  const n = 64;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const wob = 1 + 0.035 * Math.sin(a * 3 + t * 0.0018) + 0.02 * Math.sin(a * 5 - t * 0.0023);
    const taper = 0.64 + 0.36 * ((Math.sin(a) + 1) / 2);
    const rx = Math.cos(a) * r * wob * taper;
    const ry = Math.sin(a) * r * wob * (Math.sin(a) < 0 ? 0.97 : 1.1);
    pts.push([rx, ry]);
  }
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const next = pts[(i + 1) % n];
    const mx = (p[0] + next[0]) / 2;
    const my = (p[1] + next[1]) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(p[0], p[1], mx, my);
  }
  ctx.closePath();
}

function bodyPath(
  ctx: CanvasRenderingContext2D,
  species: SpeciesId,
  r: number,
  t: number
): void {
  if (species === 'bud') budPath(ctx, r);
  else if (species === 'crystal') crystalPath(ctx, r, t);
  else tidePath(ctx, r, t);
}

/* ---------- 装饰绘制 ---------- */

function drawCrown(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number
): void {
  const variant = look.appearance.crown;
  const accent = look.showAccent ? look.accent : lighten(look.color, 0.2);
  ctx.save();

  if (variant === 0) {
    const count = 7;
    for (let i = 0; i < count; i++) {
      const p = i / (count - 1);
      const angle = -Math.PI / 2 - 0.9 + p * 1.8;
      const rad = 0.86 * r;
      const x = Math.cos(angle) * rad;
      const y = Math.sin(angle) * rad * 0.92 - 0.02 * r;
      const size = (0.13 - Math.abs(p - 0.5) * 0.06) * r;
      const bob = Math.sin(t * 0.002 + i) * 2;
      ctx.save();
      ctx.translate(x, y + bob);
      if (look.species === 'crystal') {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.rect(-size * 0.7, -size * 0.7, size * 1.4, size * 1.4);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, Math.PI * 2);
      }
      ctx.fillStyle = i % 2 === 0 ? accent : lighten(accent, 0.18);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(INK, 0.7);
      ctx.stroke();
      if (look.species === 'bud') {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * size, Math.sin(a) * size);
          ctx.lineTo(Math.cos(a) * size * 1.35, Math.sin(a) * size * 1.35);
          ctx.strokeStyle = rgba(lighten(accent, 0.35), 0.6);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  } else if (variant === 1) {
    if (look.species === 'crystal') {
      const shards: [number, number, number, number][] = [
        [0.0, -0.92, 1.0, 0.05],
        [-0.4, -0.8, 0.62, -0.32],
        [0.36, -0.78, 0.5, 0.38],
      ];
      for (const [x, y, h, tilt] of shards) {
        ctx.save();
        ctx.translate(x * r, y * r);
        ctx.rotate(tilt + Math.sin(t * 0.0015 + x) * 0.03);
        const height = h * 0.72 * r;
        const width = h * 0.24 * r;
        ctx.beginPath();
        ctx.moveTo(0, -height);
        ctx.lineTo(width, -height * 0.45);
        ctx.lineTo(width * 0.6, height * 0.32);
        ctx.lineTo(-width * 0.6, height * 0.32);
        ctx.lineTo(-width, -height * 0.45);
        ctx.closePath();
        ctx.fillStyle = rgba(lighten(accent, 0.12), 0.9);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -height);
        ctx.lineTo(0, height * 0.2);
        ctx.strokeStyle = rgba('#FFFFFF', 0.5);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    } else if (look.species === 'tide') {
      const drops: [number, number, number, number][] = [
        [0.0, -0.94, 1.0, 0.02],
        [-0.4, -0.82, 0.7, -0.26],
        [0.38, -0.8, 0.55, 0.3],
      ];
      for (let i = 0; i < drops.length; i++) {
        const [x, y, h, tilt] = drops[i];
        ctx.save();
        ctx.translate(x * r, y * r);
        ctx.rotate(tilt + Math.sin(t * 0.002 + i) * 0.03);
        const height = h * 0.32 * r;
        const width = h * 0.14 * r;
        ctx.beginPath();
        ctx.moveTo(0, -height);
        ctx.bezierCurveTo(width, -height * 0.55, width * 1.2, height * 0.35, 0, height * 0.62);
        ctx.bezierCurveTo(-width * 1.2, height * 0.35, -width, -height * 0.55, 0, -height);
        ctx.closePath();
        ctx.fillStyle = rgba(lighten(accent, 0.3), 0.55);
        ctx.fill();
        ctx.strokeStyle = rgba(INK, 0.62);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-width * 0.35, -height * 0.28, width * 0.22, height * 0.16, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = rgba('#FFFFFF', 0.55);
        ctx.fill();
        ctx.restore();
      }
    } else {
      const fronds: [number, number, number, number][] = [
        [-0.36, 0.36, 0.095, -0.16],
        [0.02, 0.48, 0.105, 0.0],
        [0.38, 0.32, 0.085, 0.18],
      ];
      for (const [x, hh, ww, tilt] of fronds) {
        ctx.save();
        ctx.translate(x * r, -0.78 * r);
        ctx.rotate(tilt + Math.sin(t * 0.0015 + x) * 0.03);
        const height = hh * r;
        const width = ww * r;
        ctx.beginPath();
        ctx.moveTo(-width, 0);
        ctx.bezierCurveTo(-width * 1.15, -height * 0.55, -width * 0.5, -height * 0.95, 0, -height);
        ctx.bezierCurveTo(width * 0.5, -height * 0.95, width * 1.15, -height * 0.55, width, 0);
        ctx.closePath();
        ctx.fillStyle = rgba(lighten(accent, 0.08), 0.95);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -height, width * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = lighten(accent, 0.3);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  } else if (look.species === 'crystal') {
    const bubbles: [number, number, number][] = [
      [0.02, -0.98, 0.17],
      [-0.34, -0.88, 0.11],
      [0.3, -0.9, 0.12],
      [0.46, -0.78, 0.07],
      [-0.5, -0.74, 0.06],
    ];
    for (let i = 0; i < bubbles.length; i++) {
      const [x, y, size] = bubbles[i];
      ctx.save();
      ctx.translate(x * r, (y + Math.sin(t * 0.002 + i) * 0.02) * r);
      ctx.rotate(i * 0.5);
      ctx.beginPath();
      ctx.moveTo(0, -size * r * 1.4);
      ctx.lineTo(size * r, 0);
      ctx.lineTo(0, size * r * 1.4);
      ctx.lineTo(-size * r, 0);
      ctx.closePath();
      ctx.fillStyle = rgba(lighten(accent, 0.22), 0.85);
      ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.65);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    const bubbles: [number, number, number][] = [
      [0.02, -0.98, 0.2],
      [-0.34, -0.88, 0.13],
      [0.3, -0.9, 0.15],
      [0.46, -0.78, 0.08],
      [-0.5, -0.74, 0.07],
    ];
    for (let i = 0; i < bubbles.length; i++) {
      const [x, y, size] = bubbles[i];
      const t2 = t * 0.0018 + i;
      const bx = (x + Math.sin(t2) * 0.02) * r;
      const by = (y + Math.cos(t2 * 0.8) * 0.03) * r;
      ctx.beginPath();
      ctx.arc(bx, by, size * r, 0, Math.PI * 2);
      ctx.fillStyle =
        look.species === 'bud'
          ? rgba(darken(accent, 0.04), 0.82)
          : rgba(lighten(accent, 0.35), 0.5);
      ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.55);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      if (look.species === 'bud') {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(
            bx + Math.cos(a) * size * r * 0.85,
            by + Math.sin(a) * size * r * 0.85,
            size * r * 0.18,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = rgba(lighten(accent, 0.35), 0.75);
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.arc(bx - size * r * 0.22, by - size * r * 0.26, size * r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = rgba('#FFFFFF', 0.55);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawBack(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number,
  silhouette: boolean
): void {
  const accent = look.showAccent ? look.accent : lighten(look.color, 0.25);
  ctx.save();
  if (look.appearance.back === 0) {
    const count = 9;
    ctx.translate(0, 0.02 * r);
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * Math.PI * 2 + t * 0.00025;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.16, a0, a0 + 0.34);
      ctx.strokeStyle = silhouette ? rgba(INK, 0.5) : rgba(accent, 0.52);
      ctx.lineWidth = silhouette ? 6 : 5.5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  } else {
    const fronds = 5;
    for (let i = 0; i < fronds; i++) {
      const p = i / (fronds - 1);
      const angle = -Math.PI / 2 + (p - 0.5) * 1.75;
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, -0.6 * r, 0.15 * r, 0.56 * r, 0, 0, Math.PI * 2);
      ctx.fillStyle = silhouette
        ? rgba(INK, 0.55)
        : rgba(lighten(accent, 0.02 + (i % 2) * 0.12), 0.38);
      ctx.fill();
      if (!silhouette) {
        ctx.strokeStyle = rgba(INK, 0.28);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -0.08 * r);
        ctx.lineTo(0, -1.06 * r);
        ctx.strokeStyle = rgba(INK, 0.18);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number
): void {
  const color = look.showAccent ? look.accent : lighten(look.color, 0.24);
  ctx.save();
  bodyPath(ctx, look.species, r, t);
  ctx.clip();
  if (look.appearance.pattern === 0) {
    const spots: [number, number, number][] = [
      [-0.56, -0.36, 0.075],
      [0.56, 0.06, 0.06],
      [-0.6, 0.26, 0.055],
      [0.5, 0.5, 0.045],
      [-0.28, 0.68, 0.05],
      [0.12, 0.72, 0.04],
      [0.48, -0.36, 0.04],
    ];
    for (const [x, y, s] of spots) {
      ctx.beginPath();
      ctx.arc(x * r, y * r, s * r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(color, 0.55);
      ctx.fill();
    }
  } else if (look.appearance.pattern === 1) {
    for (let i = 0; i < 3; i++) {
      const rr = (0.42 + i * 0.18) * r;
      ctx.beginPath();
      ctx.ellipse(
        0,
        0.04 * r,
        rr,
        rr * 0.9,
        Math.sin(t * 0.0008 + i) * 0.04,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = rgba(color, 0.3 - i * 0.06);
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
  } else {
    ctx.save();
    ctx.rotate(-0.6);
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.rect(-1.2 * r + i * 0.34 * r, -1.4 * r, 0.14 * r, 2.8 * r);
      ctx.fillStyle = rgba(color, 0.16);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/* ---------- 各族材质 ---------- */

function drawBudTexture(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number
): void {
  const accent = look.showAccent ? look.accent : lighten(look.color, 0.2);
  // 绒毛：沿轮廓向外的短线
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const jitter = Math.sin(i * 12.9898) * 0.02;
    const baseR = r * (0.84 + Math.sin(a * 3) * 0.03);
    const len = 9 + Math.abs(Math.sin(i * 7.3)) * 8;
    const x0 = Math.cos(a) * baseR;
    const y0 = Math.sin(a) * baseR * 0.96 - 0.02 * r;
    const x1 = Math.cos(a + jitter) * (baseR + len);
    const y1 = Math.sin(a + jitter) * (baseR + len) * 0.96 - 0.02 * r;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = rgba(i % 3 === 0 ? accent : lighten(look.color, 0.3), 0.42);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // 苔藓块
  const patches: [number, number, number][] = [
    [-0.4, 0.34, 0.16],
    [0.34, 0.1, 0.12],
    [0.06, 0.58, 0.13],
    [-0.1, -0.52, 0.1],
  ];
  for (let i = 0; i < patches.length; i++) {
    const [x, y, s] = patches[i];
    ctx.beginPath();
    ctx.arc(x * r, y * r, s * r, 0, Math.PI * 2);
    ctx.fillStyle = rgba(darken(accent, 0.08), 0.35);
    ctx.fill();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(
        (x + Math.cos(a) * s * 0.7) * r,
        (y + Math.sin(a) * s * 0.7) * r,
        s * 0.4 * r,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = rgba(lighten(accent, 0.3), 0.25);
      ctx.fill();
    }
  }
  // 漂浮孢子
  for (let i = 0; i < 7; i++) {
    const a = t * 0.0006 + i * 1.9;
    const rad = r * (1.05 + 0.18 * Math.sin(i * 2.1));
    const x = Math.cos(a) * rad;
    const y = Math.sin(a * 0.8) * rad * 0.5 - 0.25 * r + Math.sin(t * 0.002 + i) * 4;
    ctx.beginPath();
    ctx.arc(x, y, 4 + (i % 3) * 2, 0, Math.PI * 2);
    ctx.fillStyle = rgba(lighten(accent, 0.45), 0.65);
    ctx.fill();
  }
}

function drawCrystalTexture(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number
): void {
  const accent = look.showAccent ? look.accent : lighten(look.color, 0.25);
  // 内部棱线
  ctx.save();
  crystalPath(ctx, r, t);
  ctx.clip();
  ctx.strokeStyle = rgba('#FFFFFF', 0.4);
  ctx.lineWidth = 2;
  for (let i = 0; i < CRYSTAL_POINTS.length; i += 2) {
    const [px, py] = CRYSTAL_POINTS[i];
    ctx.beginPath();
    ctx.moveTo(0, -0.1 * r);
    ctx.lineTo(px * r, py * r);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-0.2 * r, -0.55 * r);
  ctx.lineTo(0.16 * r, -0.32 * r);
  ctx.lineTo(-0.05 * r, 0.1 * r);
  ctx.lineTo(-0.42 * r, -0.18 * r);
  ctx.closePath();
  ctx.fillStyle = rgba('#FFFFFF', 0.16);
  ctx.fill();
  ctx.strokeStyle = rgba(INK, 0.18);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const shimmer = (Math.sin(t * 0.0012) + 1) / 2;
  ctx.beginPath();
  ctx.moveTo(0.2 * r, -0.72 * r);
  ctx.lineTo(0.34 * r, -0.48 * r);
  ctx.lineTo(0.16 * r, -0.34 * r);
  ctx.closePath();
  ctx.fillStyle = rgba('#FFFFFF', 0.2 + shimmer * 0.3);
  ctx.fill();
  ctx.restore();

  // 悬浮碎块
  const shards: [number, number, number][] = [
    [0, 1.3, 0],
    [2.1, 1.18, 1],
    [4.2, 1.28, 2],
  ];
  for (const [a0, rad, idx] of shards) {
    const a = a0 + t * 0.00035;
    const x = Math.cos(a) * r * rad;
    const y = Math.sin(a) * r * rad * 0.62;
    const size = 12 + idx * 5;
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 0.002 + idx) * 5);
    ctx.rotate(a + idx);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.7, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.7, 0);
    ctx.closePath();
    ctx.fillStyle = rgba(lighten(accent, 0.25), 0.75);
    ctx.fill();
    ctx.strokeStyle = rgba(INK, 0.5);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawTideTexture(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number
): void {
  const accent = look.showAccent ? look.accent : lighten(look.color, 0.2);
  ctx.save();
  tidePath(ctx, r, t);
  ctx.clip();
  // 内部气泡
  const bubbles: [number, number, number, number][] = [
    [-0.34, 0.3, 0.09, 0.0],
    [0.22, 0.46, 0.06, 0.35],
    [0.4, 0.1, 0.05, 0.6],
    [-0.12, 0.5, 0.07, 0.8],
    [0.05, 0.2, 0.04, 0.5],
    [-0.45, 0.05, 0.05, 0.2],
  ];
  for (let i = 0; i < bubbles.length; i++) {
    const [bx, by, s, ph] = bubbles[i];
    const rise = ((t * 0.00006 + ph) % 1) * 0.9;
    const x = bx * r + Math.sin(t * 0.002 + i) * 4;
    const y = (by - rise) * r;
    ctx.beginPath();
    ctx.arc(x, y, s * r, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.28);
    ctx.fill();
    ctx.strokeStyle = rgba(lighten(accent, 0.4), 0.4);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // 底部膜光
  const grad = ctx.createLinearGradient(0, 0.2 * r, 0, 1 * r);
  grad.addColorStop(0, rgba(lighten(look.color, 0.3), 0));
  grad.addColorStop(1, rgba(lighten(look.color, 0.35), 0.35));
  ctx.fillStyle = grad;
  ctx.fillRect(-r * 1.2, -r, r * 2.4, r * 2.2);
  ctx.restore();
}

/* ---------- 表情 ---------- */

function drawFace(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  pose: CreaturePose
): void {
  const happy = pose.happy > 0.35 || pose.mood >= 78;
  const glow = look.species === 'crystal';
  const eyesVariant = look.appearance.eyes;
  const eyeColor = glow ? lighten(look.accent, 0.55) : INK;

  const drawGlowDot = (x: number, y: number, size: number): void => {
    ctx.save();
    ctx.shadowColor = look.accent;
    ctx.shadowBlur = 16;
    if (glow) {
      ctx.beginPath();
      ctx.moveTo(x, y - size);
      ctx.lineTo(x + size * 0.6, y);
      ctx.lineTo(x, y + size);
      ctx.lineTo(x - size * 0.6, y);
      ctx.closePath();
    } else {
      ctx.beginPath();
      ctx.ellipse(x, y, size * 0.62, size, 0, 0, Math.PI * 2);
    }
    ctx.fillStyle = eyeColor;
    ctx.fill();
    ctx.restore();
    if (glow) {
      ctx.beginPath();
      ctx.moveTo(x, y - size * 0.42);
      ctx.lineTo(x + size * 0.26, y);
      ctx.lineTo(x, y + size * 0.42);
      ctx.lineTo(x - size * 0.26, y);
      ctx.closePath();
      ctx.fillStyle = rgba('#FFFFFF', 0.72);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.ellipse(x - size * 0.18, y - size * 0.28, size * 0.24, size * 0.32, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.9);
    ctx.fill();
  };

  if (look.species === 'tide') {
    // 非对称眼位
    const big = { x: -0.34 * r, y: -0.3 * r, size: 0.16 * r };
    const small = { x: 0.3 * r, y: -0.08 * r, size: 0.095 * r };
    if (happy) {
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(big.x, big.y + 4, big.size * 0.8, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(small.x, small.y + 2, small.size * 0.8, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    } else {
      drawGlowDot(big.x, big.y, big.size);
      drawGlowDot(small.x, small.y, small.size);
    }
    // 小嘴
    ctx.beginPath();
    ctx.ellipse(0.02 * r, 0.26 * r, 0.07 * r, happy ? 0.06 * r : 0.035 * r, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(INK, 0.7);
    ctx.fill();
    if (pose.mood >= 70) {
      ctx.beginPath();
      ctx.arc(-0.52 * r, 0.08 * r, 0.09 * r, 0, Math.PI * 2);
      ctx.arc(0.5 * r, 0.22 * r, 0.07 * r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(look.accent, 0.25);
      ctx.fill();
    }
    return;
  }

  const eyeY = -0.16 * r;
  const eyeGap = 0.34 * r;
  const sizes = eyesVariant === 1 ? 0.13 * r : 0.085 * r;

  if (happy && !glow) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * eyeGap, eyeY + 4, sizes * 0.9, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  } else if (eyesVariant === 0 && !glow) {
    // 柔弧眼：细长月牙
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * eyeGap, eyeY - 2, sizes, Math.PI * 0.2, Math.PI * 0.8);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  } else {
    for (const dir of [-1, 1]) {
      const x = dir * eyeGap;
      const s = glow && eyesVariant === 0 ? sizes * 0.75 : sizes;
      drawGlowDot(x, eyeY, s);
    }
  }

  // 嘴
  ctx.beginPath();
  const mouthY = 0.24 * r;
  if (happy) {
    ctx.arc(0, mouthY - 0.03 * r, 0.1 * r, 0.1 * Math.PI, 0.9 * Math.PI);
  } else {
    ctx.arc(0, mouthY - 0.08 * r, 0.11 * r, 0.25 * Math.PI, 0.75 * Math.PI);
  }
  ctx.strokeStyle = rgba(INK, 0.8);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();

  if (pose.mood >= 70) {
    ctx.beginPath();
    ctx.ellipse(-0.58 * r, 0.14 * r, 0.1 * r, 0.06 * r, 0, 0, Math.PI * 2);
    ctx.ellipse(0.58 * r, 0.14 * r, 0.1 * r, 0.06 * r, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(look.accent, 0.28);
    ctx.fill();
  }
}

/* ---------- 身体 ---------- */

function drawBody(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number
): void {
  bodyPath(ctx, look.species, r, t);
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  if (look.species === 'crystal') {
    grad.addColorStop(0, rgba(lighten(look.color, 0.45), 0.9));
    grad.addColorStop(0.55, rgba(look.color, 0.9));
    grad.addColorStop(1, rgba(darken(look.color, 0.12), 0.94));
  } else if (look.species === 'tide') {
    grad.addColorStop(0, rgba(lighten(look.color, 0.35), 0.82));
    grad.addColorStop(0.6, rgba(look.color, 0.86));
    grad.addColorStop(1, rgba(darken(look.color, 0.1), 0.92));
  } else {
    grad.addColorStop(0, lighten(look.color, 0.16));
    grad.addColorStop(0.62, look.color);
    grad.addColorStop(1, darken(look.color, 0.12));
  }
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = rgba(INK, look.species === 'tide' ? 0.78 : 0.92);
  ctx.lineWidth = 3.4;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 顶部高光
  ctx.save();
  bodyPath(ctx, look.species, r, t);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(-0.3 * r, -0.5 * r, 0.36 * r, 0.2 * r, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#FFFFFF', look.species === 'crystal' ? 0.3 : 0.16);
  ctx.fill();
  ctx.restore();
}

function drawHalo(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  r: number,
  t: number
): void {
  if (look.level < 5) return;
  ctx.save();
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.0015);
  ctx.strokeStyle = rgba(look.accent, 0.28 + pulse * 0.18);
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 18]);
  ctx.lineDashOffset = -t * 0.02;
  ctx.beginPath();
  ctx.arc(0, 0.02 * r, r * 1.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (look.level >= 10) {
    ctx.strokeStyle = rgba(look.accent, 0.22);
    ctx.beginPath();
    ctx.arc(0, 0.02 * r, r * 1.48, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- 对外入口 ---------- */

export function drawCreature(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  x: number,
  y: number,
  pose: CreaturePose,
  baseRadius = 118
): void {
  const formScale = look.level >= 10 ? 1.3 : look.level >= 5 ? 1.15 : 1;
  const enter = Math.max(0, Math.min(1, pose.entrance));
  const alpha = Math.min(1, enter * 1.8);
  const scale = formScale * (0.82 + 0.18 * enter);
  const bob = Math.sin(pose.t * 0.0016) * 5;
  const jump = pose.happy > 0 ? Math.abs(Math.sin(pose.t * 0.011)) * 26 * pose.happy : 0;
  const squash = 1 + Math.sin(pose.t * 0.0016 + 1.1) * 0.012;

  const r = baseRadius;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y - jump);
  ctx.scale(scale, scale * squash);
  ctx.translate(0, bob);

  drawBack(ctx, look, r, pose.t, false);
  drawHalo(ctx, look, r, pose.t);
  drawBody(ctx, look, r, pose.t);
  drawPattern(ctx, look, r, pose.t);
  if (look.species === 'bud') drawBudTexture(ctx, look, r, pose.t);
  if (look.species === 'crystal') drawCrystalTexture(ctx, look, r, pose.t);
  if (look.species === 'tide') drawTideTexture(ctx, look, r, pose.t);
  drawFace(ctx, look, r, pose);
  drawCrown(ctx, look, r, pose.t);

  ctx.restore();
}

/** 用于创建流程的族系剪影 */
export function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  species: SpeciesId,
  x: number,
  y: number,
  r: number,
  t = 0
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;

  if (species === 'bud') {
    // 绒毛边缘
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const baseR = r * 0.9;
      const len = 7 + Math.abs(Math.sin(i * 7.3)) * 9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * baseR, Math.sin(a) * baseR * 0.96);
      ctx.lineTo(Math.cos(a) * (baseR + len), Math.sin(a) * (baseR + len) * 0.96);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    budPath(ctx, r);
    ctx.fill();
    // 顶部苔球簇
    [
      [-0.34, -0.8, 0.14],
      [0.02, -0.92, 0.17],
      [0.36, -0.78, 0.12],
    ].forEach(([px, py, size]) => {
      ctx.beginPath();
      ctx.arc(px * r, py * r, size * r, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (species === 'crystal') {
    // 悬浮碎块
    [
      [-1.18, -0.5, 18],
      [1.22, 0.16, 14],
      [0.9, -0.86, 11],
    ].forEach(([px, py, size], i) => {
      ctx.save();
      ctx.translate(px * r, py * r);
      ctx.rotate(i * 0.6);
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.68, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.68, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
    crystalPath(ctx, r, t);
    ctx.fill();
    // 棱面裂光
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(-0.1 * r, -0.66 * r);
    ctx.lineTo(0.16 * r, -0.26 * r);
    ctx.lineTo(-0.02 * r, 0.08 * r);
    ctx.lineTo(-0.24 * r, -0.28 * r);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0.42 * r, 0.02 * r);
    ctx.lineTo(0.54 * r, 0.32 * r);
    ctx.lineTo(0.28 * r, 0.46 * r);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  } else {
    tidePath(ctx, r, t);
    ctx.fill();
    // 气泡孔洞
    ctx.globalCompositeOperation = 'destination-out';
    [
      [-0.3, 0.36, 0.1],
      [0.24, 0.44, 0.07],
      [0.4, 0.06, 0.055],
      [-0.06, 0.18, 0.045],
    ].forEach(([px, py, size]) => {
      ctx.beginPath();
      ctx.arc(px * r, py * r, size * r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalCompositeOperation = 'source-over';
    // 甩出的水滴
    [
      [-1.22, -0.34, 12],
      [1.18, -0.42, 9],
      [1.3, 0.24, 7],
    ].forEach(([px, py, size]) => {
      ctx.beginPath();
      ctx.arc(px * r, py * r, size, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();
}

/** 地面投影 */
export function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  alpha = 0.16
): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, 118 * scale, 22 * scale, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#2B2A28', alpha);
  ctx.fill();
  ctx.restore();
}
