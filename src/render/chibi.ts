import { CLEAN_MAX, type SpeciesId } from '../core/constants';
import {
  DEFAULT_OUTFIT,
  ITEM_BY_ID,
  type ClothItem,
  type Outfit,
} from '../core/catalog';
import type { Appearance } from '../core/rng';
import {
  darken,
  dyeHex,
  hexToRgb,
  lighten,
  mix,
  outlineOf,
  rgba,
  shadeOf,
} from './palette';

export type ExpressionId =
  | 'calm'
  | 'happy'
  | 'superHappy'
  | 'sleepy'
  | 'hungry'
  | 'dirty'
  | 'surprised'
  | 'shy';

export type ActionId = 'idle' | 'happy' | 'eat' | 'shake';

export interface CreatureLook {
  species: SpeciesId;
  color: string;
  accent: string;
  showAccent: boolean;
  appearance: Appearance;
  level: number;
  outfit: Outfit;
  dyes: Record<string, number>;
  clean: number;
}

export interface CreaturePose {
  t: number;
  happy: number;
  entrance: number;
  mood: number;
  action?: ActionId;
  hungry?: boolean;
  lookX?: number;
  micro?: 'none' | 'yawn' | 'tail' | 'look';
  expression?: ExpressionId;
  silhouette?: boolean;
  scrub?: number;
  dirt?: number;
}

const HR_RATIO = 58;

function unitOf(hr: number): number {
  return hr / HR_RATIO;
}

function outfitOf(look: CreatureLook): Outfit {
  return look.outfit ?? DEFAULT_OUTFIT;
}

function itemOf(look: CreatureLook, slot: keyof Outfit): ClothItem | null {
  const id = outfitOf(look)[slot];
  if (!id) return null;
  return ITEM_BY_ID[id] ?? null;
}

function itemColor(look: CreatureLook, item: ClothItem, index: 0 | 1 | 2): string {
  return dyeHex(item.palette[index], look.dyes[item.id] ?? 0);
}

function itemOutline(look: CreatureLook, item: ClothItem, index: 0 | 1 | 2 = 0): string {
  return outlineOf(itemColor(look, item, index));
}

function fillStroke(
  ctx: CanvasRenderingContext2D,
  fill: string,
  outline: string,
  width: number
): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (width > 0) {
    ctx.lineWidth = width;
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

/* ---------- 头 / 身体轮廓 ---------- */

const HEAD_CY = -5.0;

function headPath(ctx: CanvasRenderingContext2D, hr: number): void {
  const cy = HEAD_CY * hr;
  ctx.beginPath();
  ctx.moveTo(0, cy - 1.1 * hr);
  ctx.bezierCurveTo(0.66 * hr, cy - 1.1 * hr, 1.08 * hr, cy - 0.64 * hr, 1.08 * hr, cy);
  ctx.bezierCurveTo(1.08 * hr, cy + 0.52 * hr, 0.86 * hr, cy + 0.94 * hr, 0.44 * hr, cy + 1.04 * hr);
  ctx.bezierCurveTo(0.18 * hr, cy + 1.09 * hr, -0.18 * hr, cy + 1.09 * hr, -0.44 * hr, cy + 1.04 * hr);
  ctx.bezierCurveTo(-0.86 * hr, cy + 0.94 * hr, -1.08 * hr, cy + 0.52 * hr, -1.08 * hr, cy);
  ctx.bezierCurveTo(-1.08 * hr, cy - 0.64 * hr, -0.66 * hr, cy - 1.1 * hr, 0, cy - 1.1 * hr);
  ctx.closePath();
}

function torsoPath(ctx: CanvasRenderingContext2D, hr: number): void {
  ctx.beginPath();
  ctx.moveTo(-0.94 * hr, -3.78 * hr);
  ctx.bezierCurveTo(-1.04 * hr, -2.9 * hr, -0.92 * hr, -1.95 * hr, -0.74 * hr, -1.52 * hr);
  ctx.bezierCurveTo(-0.36 * hr, -1.38 * hr, 0.36 * hr, -1.38 * hr, 0.74 * hr, -1.52 * hr);
  ctx.bezierCurveTo(0.92 * hr, -1.95 * hr, 1.04 * hr, -2.9 * hr, 0.94 * hr, -3.78 * hr);
  ctx.bezierCurveTo(0.58 * hr, -3.94 * hr, -0.58 * hr, -3.94 * hr, -0.94 * hr, -3.78 * hr);
  ctx.closePath();
}

function legPath(ctx: CanvasRenderingContext2D, hr: number, side: number): void {
  const x = side * 0.38 * hr;
  ctx.beginPath();
  ctx.moveTo(x - 0.27 * hr, -1.6 * hr);
  ctx.bezierCurveTo(x - 0.32 * hr, -1.0 * hr, x - 0.3 * hr, -0.4 * hr, x - 0.3 * hr, -0.16 * hr);
  ctx.bezierCurveTo(x - 0.3 * hr, 0.05 * hr, x + 0.3 * hr, 0.05 * hr, x + 0.3 * hr, -0.16 * hr);
  ctx.bezierCurveTo(x + 0.3 * hr, -0.45 * hr, x + 0.32 * hr, -1.0 * hr, x + 0.27 * hr, -1.6 * hr);
  ctx.closePath();
}

function armPath(ctx: CanvasRenderingContext2D, hr: number, side: number, sway: number): void {
  ctx.beginPath();
  ctx.moveTo(side * 0.8 * hr, -3.62 * hr);
  ctx.bezierCurveTo(
    side * (1.08 + sway) * hr,
    -3.3 * hr,
    side * 1.16 * hr,
    -2.82 * hr,
    side * 1.1 * hr,
    -2.42 * hr
  );
  ctx.bezierCurveTo(
    side * 0.98 * hr,
    -2.28 * hr,
    side * 0.86 * hr,
    -2.38 * hr,
    side * 0.86 * hr,
    -2.6 * hr
  );
  ctx.bezierCurveTo(side * 0.85 * hr, -3.0 * hr, side * 0.72 * hr, -3.36 * hr, side * 0.62 * hr, -3.58 * hr);
  ctx.closePath();
}

/* ---------- 身体与头部基础 ---------- */

function drawBodyBase(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  const base = look.color;
  const shadow = shadeOf(base, 0.26);
  const light = lighten(base, 0.24);
  const ink = outlineOf(base);
  const sway = Math.sin(t * 0.0012) * 0.02;

  ctx.lineJoin = 'round';
  // 腿
  for (const side of [-1, 1]) {
    ctx.save();
    legPath(ctx, hr, side);
    fillStroke(ctx, base, ink, 3 * U);
    ctx.save();
    legPath(ctx, hr, side);
    ctx.clip();
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(side * 0.5 * hr, -0.5 * hr, 0.35 * hr, 0.6 * hr, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 脚掌
    ctx.beginPath();
    ctx.ellipse(side * 0.38 * hr, -0.12 * hr, 0.33 * hr, 0.2 * hr, 0, 0, Math.PI * 2);
    fillStroke(ctx, lighten(base, 0.1), ink, 3 * U);
    ctx.restore();
  }
  // 手臂
  for (const side of [-1, 1]) {
    ctx.save();
    armPath(ctx, hr, side, sway * side);
    fillStroke(ctx, base, ink, 3 * U);
    ctx.beginPath();
    ctx.arc(side * 1.08 * hr, -2.38 * hr, 0.27 * hr, 0, Math.PI * 2);
    fillStroke(ctx, lighten(base, 0.08), ink, 3 * U);
    // 掌心浅色
    ctx.beginPath();
    ctx.arc(side * 1.04 * hr, -2.34 * hr, 0.13 * hr, 0, Math.PI * 2);
    ctx.fillStyle = rgba(lighten(base, 0.5), 0.5);
    ctx.fill();
    ctx.restore();
  }
  // 躯干
  ctx.save();
  torsoPath(ctx, hr);
  fillStroke(ctx, base, ink, 3 * U);
  ctx.save();
  torsoPath(ctx, hr);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(0.42 * hr, -2.2 * hr, 0.75 * hr, 1.15 * hr, -0.12, 0, Math.PI * 2);
  ctx.fillStyle = shadow;
  ctx.fill();
  // 软高光
  const grad = ctx.createRadialGradient(-0.4 * hr, -3.3 * hr, 0, -0.4 * hr, -3.3 * hr, 1.2 * hr);
  grad.addColorStop(0, rgba(light, 0.65));
  grad.addColorStop(1, rgba(light, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(-1.2 * hr, -4 * hr, 2.4 * hr, 2.8 * hr);
  // 腹部软毛
  ctx.beginPath();
  ctx.ellipse(0, -2.25 * hr, 0.42 * hr, 0.56 * hr, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(lighten(base, 0.34), 0.35);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 头
  ctx.save();
  headPath(ctx, hr);
  fillStroke(ctx, lighten(base, 0.06), ink, 3 * U);
  ctx.save();
  headPath(ctx, hr);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(0.48 * hr, HEAD_CY * hr + 0.3 * hr, 0.8 * hr, 1.0 * hr, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = shadow;
  ctx.fill();
  // 软高光
  const hg = ctx.createRadialGradient(-0.4 * hr, HEAD_CY * hr - 0.5 * hr, 0, -0.4 * hr, HEAD_CY * hr - 0.5 * hr, 1.3 * hr);
  hg.addColorStop(0, rgba(lighten(base, 0.55), 0.85));
  hg.addColorStop(1, rgba(lighten(base, 0.55), 0));
  ctx.fillStyle = hg;
  ctx.fillRect(-1.3 * hr, HEAD_CY * hr - 1.1 * hr, 2.6 * hr, 2.2 * hr);
  ctx.restore();
  // 浅色面部区域
  ctx.beginPath();
  ctx.ellipse(0, HEAD_CY * hr + 0.18 * hr, 0.92 * hr, 0.74 * hr, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(lighten(base, 0.38), 0.92);
  ctx.fill();
  // 幼儿腮
  ctx.beginPath();
  ctx.ellipse(-0.86 * hr, HEAD_CY * hr + 0.38 * hr, 0.22 * hr, 0.16 * hr, 0, 0, Math.PI * 2);
  ctx.ellipse(0.86 * hr, HEAD_CY * hr + 0.38 * hr, 0.22 * hr, 0.16 * hr, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(lighten(base, 0.2), 0.7);
  ctx.fill();
  ctx.restore();
}

/* ---------- 三族差异：耳 / 须 / 尾 / 头冠 ---------- */

function drawSpeciesEars(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  const base = look.color;
  const ink = outlineOf(base);
  const light = lighten(base, 0.22);
  ctx.save();
  for (const side of [-1, 1]) {
    ctx.save();
    if (look.species === 'bud') {
      // 圆钝无耳尖 + 绒毛
      const x = side * 0.98 * hr;
      const y = HEAD_CY * hr - 0.28 * hr;
      ctx.beginPath();
      ctx.arc(x, y, 0.26 * hr, 0, Math.PI * 2);
      fillStroke(ctx, base, ink, 3 * U);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 0.9 + (i / 6) * Math.PI * 1.1;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 0.2 * hr, y + Math.sin(a) * 0.2 * hr);
        ctx.lineTo(x + Math.cos(a) * 0.38 * hr, y + Math.sin(a) * 0.38 * hr);
        ctx.strokeStyle = rgba(light, 0.75);
        ctx.lineWidth = 2 * U;
        ctx.stroke();
      }
    } else if (look.species === 'crystal') {
      // 棱晶耳
      ctx.translate(side * 0.98 * hr, HEAD_CY * hr - 0.36 * hr);
      ctx.rotate(side * 0.28);
      ctx.beginPath();
      ctx.moveTo(0, -0.5 * hr);
      ctx.lineTo(0.24 * hr, -0.08 * hr);
      ctx.lineTo(0.1 * hr, 0.3 * hr);
      ctx.lineTo(-0.16 * hr, 0.16 * hr);
      ctx.closePath();
      fillStroke(ctx, rgba(lighten(base, 0.4), 0.88), outlineOf(lighten(base, 0.15)), 2.4 * U);
      ctx.beginPath();
      ctx.moveTo(0, -0.5 * hr);
      ctx.lineTo(0.02 * hr, 0.18 * hr);
      ctx.strokeStyle = rgba('#FFFFFF', 0.6);
      ctx.lineWidth = 1.6 * U;
      ctx.stroke();
    } else {
      // 流体鳍耳
      const x = side * 1.02 * hr;
      const y = HEAD_CY * hr - 0.2 * hr;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + side * 0.32 * hr, y - 0.32 * hr, x + side * 0.42 * hr, y + 0.1 * hr, x + side * 0.16 * hr, y + 0.3 * hr);
      ctx.bezierCurveTo(x + side * 0.03 * hr, y + 0.1 * hr, x - side * 0.06 * hr, y + 0.02 * hr, x, y);
      ctx.closePath();
      fillStroke(ctx, rgba(lighten(base, 0.3), 0.8), outlineOf(base), 2.4 * U);
      ctx.beginPath();
      ctx.arc(x + side * 0.14 * hr, y + 0.02 * hr, 0.05 * hr, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#FFFFFF', 0.65);
      ctx.fill();
    }
    ctx.restore();
  }

  // 须 / 孢子 / 碎块
  if (look.species === 'bud') {
    for (let i = 0; i < 4; i++) {
      const a = t * 0.0004 + i * 1.9;
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * 1.35 * hr,
        HEAD_CY * hr + 0.3 * hr + Math.sin(a * 1.4) * 0.25 * hr,
        0.035 * hr,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = rgba(lighten(base, 0.5), 0.65);
      ctx.fill();
    }
  } else if (look.species === 'crystal') {
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const x = side * 1.38 * hr;
      const y = HEAD_CY * hr + 0.15 * hr + Math.sin(t * 0.0015 + i) * 0.06 * hr;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 0.0004 + i);
      ctx.beginPath();
      ctx.moveTo(0, -0.12 * hr);
      ctx.lineTo(0.08 * hr, 0);
      ctx.lineTo(0, 0.12 * hr);
      ctx.lineTo(-0.08 * hr, 0);
      ctx.closePath();
      fillStroke(ctx, rgba(lighten(base, 0.45), 0.8), outlineOf(base), 1.6 * U);
      ctx.restore();
    }
  } else {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(
          side * (1.2 + i * 0.13) * hr,
          HEAD_CY * hr + 0.32 * hr + i * 0.08 * hr + Math.sin(t * 0.002 + i) * 0.02 * hr,
          0.03 * hr + i * 0.01 * hr,
          0,
          Math.PI * 2
        );
        ctx.strokeStyle = rgba(lighten(base, 0.4), 0.55);
        ctx.lineWidth = 1.4 * U;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawTail(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number,
  flick: number
): void {
  const base = look.color;
  const ink = outlineOf(base);
  const light = lighten(base, 0.28);
  const angle = Math.sin(t * 0.0022) * 0.16 + flick * Math.sin(t * 0.02) * 0.34;
  ctx.save();
  ctx.translate(0.72 * hr, -1.72 * hr);
  ctx.rotate(angle);

  if (look.species === 'bud') {
    ctx.beginPath();
    ctx.arc(0.48 * hr, -0.18 * hr, 0.34 * hr, 0, Math.PI * 2);
    fillStroke(ctx, base, ink, 3 * U);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0.48 * hr + Math.cos(a) * 0.28 * hr, -0.18 * hr + Math.sin(a) * 0.28 * hr);
      ctx.lineTo(0.48 * hr + Math.cos(a) * 0.44 * hr, -0.18 * hr + Math.sin(a) * 0.44 * hr);
      ctx.strokeStyle = rgba(light, 0.8);
      ctx.lineWidth = 2 * U;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0.38 * hr, -0.28 * hr, 0.1 * hr, 0.14 * hr, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.35);
    ctx.fill();
  } else if (look.species === 'crystal') {
    for (let i = 0; i < 3; i++) {
      const x = (0.34 + i * 0.3) * hr;
      const y = (-0.3 + (i % 2) * 0.26) * hr;
      ctx.save();
      ctx.translate(x, y + Math.sin(t * 0.002 + i) * 0.06 * hr);
      ctx.rotate(i * 0.5);
      ctx.beginPath();
      ctx.moveTo(0, -0.2 * hr);
      ctx.lineTo(0.12 * hr, 0);
      ctx.lineTo(0, 0.2 * hr);
      ctx.lineTo(-0.12 * hr, 0);
      ctx.closePath();
      fillStroke(ctx, rgba(lighten(base, 0.45), 0.9), ink, 2 * U);
      ctx.beginPath();
      ctx.moveTo(0, -0.16 * hr);
      ctx.lineTo(0, 0.14 * hr);
      ctx.strokeStyle = rgba('#FFFFFF', 0.6);
      ctx.lineWidth = 1.2 * U;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(0.08 * hr, -0.2 * hr);
    ctx.bezierCurveTo(0.72 * hr, -0.42 * hr, 0.92 * hr, 0.2 * hr, 0.5 * hr, 0.4 * hr);
    ctx.bezierCurveTo(0.28 * hr, 0.48 * hr, 0.08 * hr, 0.26 * hr, 0.08 * hr, -0.2 * hr);
    ctx.closePath();
    fillStroke(ctx, rgba(lighten(base, 0.3), 0.88), ink, 2.6 * U);
    ctx.beginPath();
    ctx.arc(0.42 * hr, -0.02 * hr, 0.08 * hr, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.6);
    ctx.fill();
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(0.9 * hr + i * 0.12 * hr, 0.1 * hr - i * 0.18 * hr, 0.035 * hr, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(lighten(base, 0.4), 0.7);
      ctx.lineWidth = 1.2 * U;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBackAccessory(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  if (look.level < 7) return;
  if (look.appearance.back >= 2) return;
  const top = itemOf(look, 'top');
  if (top && top.cape) return;
  const accent = look.showAccent ? look.accent : lighten(look.color, 0.3);
  ctx.save();
  if (look.appearance.back === 0) {
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * Math.PI * 2 + t * 0.0003;
      ctx.beginPath();
      ctx.arc(0, -2.8 * hr, 1.72 * hr, a0, a0 + 0.26);
      ctx.strokeStyle = rgba(accent, 0.5);
      ctx.lineWidth = 5 * U;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const p = i / 4;
      const angle = -Math.PI / 2 + (p - 0.5) * 1.8;
      ctx.save();
      ctx.translate(0, -2.6 * hr);
      ctx.rotate(angle + Math.sin(t * 0.001 + i) * 0.03);
      ctx.beginPath();
      ctx.ellipse(0, 0.72 * hr, 0.18 * hr, 0.66 * hr, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(lighten(accent, 0.1 + (i % 2) * 0.1), 0.36);
      ctx.fill();
      ctx.strokeStyle = rgba(accent, 0.4);
      ctx.lineWidth = 1.6 * U;
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawCrown(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  const hair = itemOf(look, 'hair');
  if (hair?.longHair) return;
  const accent = look.showAccent ? look.accent : lighten(look.color, 0.2);
  const cy = HEAD_CY * hr;
  const ink = outlineOf(accent);
  ctx.save();

  if (look.appearance.crown === 0) {
    const spots: [number, number, number][] = [
      [-0.4, -0.98, 0.19],
      [0.02, -1.1, 0.23],
      [0.44, -0.96, 0.17],
    ];
    spots.forEach(([x, y, s], i) => {
      ctx.save();
      ctx.translate(x * hr, cy + y * hr + Math.sin(t * 0.002 + i) * 2 * U);
      if (look.species === 'crystal') {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.rect(-s * 0.72 * hr, -s * 0.72 * hr, s * 1.44 * hr, s * 1.44 * hr);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, s * hr, 0, Math.PI * 2);
      }
      fillStroke(ctx, i % 2 === 0 ? lighten(accent, 0.1) : lighten(accent, 0.3), ink, 2.4 * U);
      if (look.species === 'bud') {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * s * hr, Math.sin(a) * s * hr);
          ctx.lineTo(Math.cos(a) * s * 1.4 * hr, Math.sin(a) * s * 1.4 * hr);
          ctx.strokeStyle = rgba(lighten(accent, 0.5), 0.8);
          ctx.lineWidth = 1.4 * U;
          ctx.stroke();
        }
      } else if (look.species === 'tide') {
        ctx.beginPath();
        ctx.arc(-s * 0.2 * hr, -s * 0.24 * hr, s * 0.28 * hr, 0, Math.PI * 2);
        ctx.fillStyle = rgba('#FFFFFF', 0.6);
        ctx.fill();
      }
      ctx.restore();
    });
  } else if (look.appearance.crown === 1) {
    const shards: [number, number, number, number][] = [
      [0.0, -1.0, 1.0, 0.02],
      [-0.44, -0.94, 0.66, -0.24],
      [0.42, -0.92, 0.6, 0.24],
    ];
    shards.forEach(([x, y, h, tilt], i) => {
      ctx.save();
      ctx.translate(x * hr, cy + y * hr);
      ctx.rotate(tilt + Math.sin(t * 0.0018 + i) * 0.04);
      const height = h * 0.48 * hr;
      const width = h * 0.16 * hr;
      ctx.beginPath();
      if (look.species === 'bud') {
        ctx.moveTo(-width, 0);
        ctx.bezierCurveTo(-width * 1.2, -height * 0.6, -width * 0.5, -height, 0, -height);
        ctx.bezierCurveTo(width * 0.5, -height, width * 1.2, -height * 0.6, width, 0);
      } else if (look.species === 'tide') {
        ctx.moveTo(0, -height);
        ctx.bezierCurveTo(width * 1.4, -height * 0.5, width * 1.2, height * 0.1, 0, height * 0.24);
        ctx.bezierCurveTo(-width * 1.2, height * 0.1, -width * 1.4, -height * 0.5, 0, -height);
      } else {
        ctx.moveTo(0, -height);
        ctx.lineTo(width, -height * 0.35);
        ctx.lineTo(width * 0.55, height * 0.22);
        ctx.lineTo(-width * 0.55, height * 0.22);
        ctx.lineTo(-width, -height * 0.35);
      }
      ctx.closePath();
      fillStroke(ctx, lighten(accent, 0.16), ink, 2.4 * U);
      ctx.beginPath();
      ctx.moveTo(0, -height * 0.9);
      ctx.lineTo(0, height * 0.1);
      ctx.strokeStyle = rgba('#FFFFFF', 0.55);
      ctx.lineWidth = 1.4 * U;
      ctx.stroke();
      ctx.restore();
    });
  } else {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.36 + Math.sin(t * 0.0012 + i) * 0.05;
      const rad = (1.02 + (i % 2) * 0.1) * hr;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rad, cy + Math.sin(a) * rad, 0.075 * hr + (i % 2) * 0.02 * hr, 0, Math.PI * 2);
      fillStroke(ctx, rgba(lighten(accent, 0.35), 0.9), ink, 2 * U);
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * rad - 0.02 * hr,
        cy + Math.sin(a) * rad - 0.03 * hr,
        0.025 * hr,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = rgba('#FFFFFF', 0.75);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ---------- 斑纹 ---------- */

function drawPattern(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  t: number
): void {
  const color = look.showAccent ? look.accent : lighten(look.color, 0.32);
  ctx.save();
  torsoPath(ctx, hr);
  ctx.clip();
  if (look.appearance.pattern === 0) {
    const spots: [number, number, number][] = [
      [-0.52, -3.36, 0.09],
      [0.56, -3.0, 0.07],
      [-0.62, -2.52, 0.065],
      [0.6, -2.0, 0.06],
      [-0.3, -1.82, 0.055],
      [0.24, -3.55, 0.05],
    ];
    for (const [x, y, s] of spots) {
      ctx.beginPath();
      ctx.ellipse(x * hr, y * hr, s * hr, s * 0.8 * hr, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = rgba(color, 0.62);
      ctx.fill();
    }
  } else if (look.appearance.pattern === 1) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, -2.6 * hr, (0.4 + i * 0.22) * hr, (0.32 + i * 0.18) * hr, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(color, 0.34 - i * 0.07);
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      ctx.moveTo(-1.2 * hr, -2.2 * hr + i * 0.28 * hr);
      ctx.lineTo(1.2 * hr, -2.8 * hr + i * 0.28 * hr);
    }
    ctx.strokeStyle = rgba(color, 0.3);
    ctx.lineWidth = 0.09 * hr;
    ctx.stroke();
  }
  ctx.restore();

  // 面颊小斑
  ctx.save();
  headPath(ctx, hr);
  ctx.clip();
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    ctx.beginPath();
    ctx.ellipse(
      side * 0.84 * hr,
      HEAD_CY * hr + 0.18 * hr,
      0.07 * hr,
      0.05 * hr,
      side * 0.3,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = rgba(color, 0.36);
    ctx.fill();
  }
  ctx.restore();
  void t;
}

/* ---------- 服装 ---------- */

function drawBottom(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number
): void {
  const item = itemOf(look, 'bottom');
  if (!item) return;
  const base = itemColor(look, item, 0);
  const trim = itemColor(look, item, 1);
  const ink = itemOutline(look, item);
  ctx.save();
  if (item.id === 'bottom-shorts') {
    const path = new Path2D();
    path.moveTo(-0.78 * hr, -1.82 * hr);
    path.lineTo(0.78 * hr, -1.82 * hr);
    path.lineTo(0.86 * hr, -1.02 * hr);
    path.lineTo(0.18 * hr, -1.02 * hr);
    path.lineTo(0, -1.34 * hr);
    path.lineTo(-0.18 * hr, -1.02 * hr);
    path.lineTo(-0.86 * hr, -1.02 * hr);
    path.closePath();
    ctx.fillStyle = base;
    ctx.fill(path);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6 * U;
    ctx.stroke(path);
    ctx.fillStyle = rgba(darken(base, 0.2), 0.3);
    ctx.fillRect(0.2 * hr, -1.8 * hr, 0.56 * hr, 0.72 * hr);
    ctx.beginPath();
    ctx.moveTo(-0.78 * hr, -1.66 * hr);
    ctx.lineTo(0.78 * hr, -1.66 * hr);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.4 * U;
    ctx.stroke();
  } else if (item.id === 'bottom-pleat') {
    ctx.beginPath();
    ctx.moveTo(-0.8 * hr, -1.86 * hr);
    ctx.lineTo(0.8 * hr, -1.86 * hr);
    ctx.lineTo(1.06 * hr, -0.96 * hr);
    ctx.quadraticCurveTo(0, -0.8 * hr, -1.06 * hr, -0.96 * hr);
    ctx.closePath();
    fillStroke(ctx, base, ink, 2.6 * U);
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      ctx.moveTo(i * 0.22 * hr, -1.78 * hr);
      ctx.lineTo(i * 0.3 * hr, -0.96 * hr);
    }
    ctx.strokeStyle = rgba(darken(base, 0.24), 0.55);
    ctx.lineWidth = 1.5 * U;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.8 * hr, -1.8 * hr);
    ctx.lineTo(0.8 * hr, -1.8 * hr);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.4 * U;
    ctx.stroke();
  } else if (item.id === 'bottom-lantern') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 0.36 * hr, -1.16 * hr, 0.42 * hr, 0.44 * hr, 0, 0, Math.PI * 2);
      fillStroke(ctx, base, ink, 2.6 * U);
      ctx.beginPath();
      ctx.moveTo(side * 0.36 * hr - 0.2 * hr, -0.9 * hr);
      ctx.lineTo(side * 0.36 * hr + 0.2 * hr, -0.9 * hr);
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2 * U;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.rect(-0.72 * hr, -1.88 * hr, 1.44 * hr, 0.3 * hr);
    ctx.fillStyle = base;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4 * U;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-0.76 * hr, -1.9 * hr);
    ctx.lineTo(0.76 * hr, -1.9 * hr);
    ctx.bezierCurveTo(0.98 * hr, -1.2 * hr, 1.2 * hr, -0.4 * hr, 1.24 * hr, -0.18 * hr);
    ctx.quadraticCurveTo(0, 0.02 * hr, -1.24 * hr, -0.18 * hr);
    ctx.bezierCurveTo(-1.2 * hr, -0.4 * hr, -0.98 * hr, -1.2 * hr, -0.76 * hr, -1.9 * hr);
    ctx.closePath();
    fillStroke(ctx, base, ink, 2.8 * U);
    ctx.beginPath();
    ctx.moveTo(-0.9 * hr, -1.2 * hr);
    ctx.quadraticCurveTo(0, -0.92 * hr, 0.9 * hr, -1.2 * hr);
    ctx.strokeStyle = rgba(trim, 0.7);
    ctx.lineWidth = 2 * U;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.7 * hr, -1.84 * hr);
    ctx.quadraticCurveTo(0, -1.58 * hr, 0.7 * hr, -1.84 * hr);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3 * U;
    ctx.stroke();
  }
  ctx.restore();
}

function drawTop(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  const item = itemOf(look, 'top');
  if (!item) return;
  const base = itemColor(look, item, 0);
  const trim = itemColor(look, item, 1);
  const ink = itemOutline(look, item);
  const sway = Math.sin(t * 0.0014) * 0.02;

  ctx.save();
  // 袖子
  const sleeve = item.id === 'top-puff' || item.id === 'top-gala';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (sleeve) {
      ctx.ellipse(
        side * 0.94 * hr,
        -3.36 * hr,
        0.3 * hr,
        0.28 * hr,
        side * 0.18,
        0,
        Math.PI * 2
      );
    } else {
      ctx.ellipse(
        side * 0.94 * hr,
        -3.36 * hr,
        0.24 * hr,
        0.3 * hr,
        side * 0.22,
        0,
        Math.PI * 2
      );
    }
    fillStroke(ctx, base, ink, 2.4 * U);
    ctx.beginPath();
    ctx.ellipse(side * 0.94 * hr, -3.22 * hr, 0.22 * hr, 0.1 * hr, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(trim, 0.55);
    ctx.fill();
  }

  // 衣身
  ctx.beginPath();
  ctx.moveTo(-0.84 * hr, -3.74 * hr);
  ctx.bezierCurveTo(-0.9 * hr, -3.1 * hr, -0.74 * hr, -2.3 * hr, -0.8 * hr, -1.66 * hr);
  ctx.quadraticCurveTo(0, -1.5 * hr, 0.8 * hr, -1.66 * hr);
  ctx.bezierCurveTo(0.74 * hr, -2.3 * hr, 0.9 * hr, -3.1 * hr, 0.84 * hr, -3.74 * hr);
  ctx.quadraticCurveTo(0, -3.52 * hr, -0.84 * hr, -3.74 * hr);
  ctx.closePath();
  fillStroke(ctx, base, ink, 2.8 * U);

  // 下摆包边
  ctx.beginPath();
  ctx.moveTo(-0.79 * hr, -1.72 * hr);
  ctx.quadraticCurveTo(0, -1.58 * hr, 0.79 * hr, -1.72 * hr);
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.2 * U;
  ctx.stroke();

  // 领口
  ctx.beginPath();
  ctx.moveTo(-0.48 * hr, -3.6 * hr);
  ctx.quadraticCurveTo(0, -3.3 * hr, 0.48 * hr, -3.6 * hr);
  ctx.strokeStyle = trim;
  ctx.lineWidth = 3 * U;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-0.5 * hr, -3.62 * hr, 0.045 * hr, 0, Math.PI * 2);
  ctx.arc(0.5 * hr, -3.62 * hr, 0.045 * hr, 0, Math.PI * 2);
  ctx.fillStyle = trim;
  ctx.fill();

  if (item.id === 'top-stripe') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-0.9 * hr, -3.7 * hr);
    ctx.lineTo(0.9 * hr, -3.7 * hr);
    ctx.lineTo(0.86 * hr, -1.7 * hr);
    ctx.lineTo(-0.86 * hr, -1.7 * hr);
    ctx.closePath();
    ctx.clip();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? rgba(trim, 0.75) : rgba(base, 0);
      ctx.fillRect(-1 * hr, (-3.55 + i * 0.42) * hr, 2 * hr, 0.2 * hr);
    }
    ctx.restore();
  } else if (item.id === 'top-strap') {
    ctx.beginPath();
    ctx.moveTo(-0.5 * hr, -3.7 * hr);
    ctx.lineTo(-0.32 * hr, -1.7 * hr);
    ctx.moveTo(0.5 * hr, -3.7 * hr);
    ctx.lineTo(0.32 * hr, -1.7 * hr);
    ctx.strokeStyle = rgba(darken(base, 0.28), 0.75);
    ctx.lineWidth = 0.16 * hr;
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(-0.34 * hr, -2.5 * hr, 0.68 * hr, 0.28 * hr);
    ctx.fillStyle = rgba(trim, 0.8);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4 * U;
    ctx.stroke();
  } else if (item.id === 'top-puff') {
    ctx.beginPath();
    ctx.moveTo(-0.8 * hr, -1.76 * hr);
    ctx.quadraticCurveTo(0, -1.6 * hr, 0.8 * hr, -1.76 * hr);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3.4 * U;
    ctx.stroke();
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * 0.32 * hr, -2.5 * hr, 0.05 * hr, 0, Math.PI * 2);
      ctx.fillStyle = rgba(darken(trim, 0.1), 0.8);
      ctx.fill();
    }
  } else if (item.id === 'top-cape') {
    ctx.beginPath();
    ctx.moveTo(-0.7 * hr, -3.66 * hr);
    ctx.bezierCurveTo(-1.3 * hr, -3.2 * hr, -1.4 * hr, -2.4 * hr, -1.26 * hr, -1.72 * hr);
    ctx.quadraticCurveTo(0, -1.5 * hr, 1.26 * hr, -1.72 * hr);
    ctx.bezierCurveTo(1.4 * hr, -2.4 * hr, 1.3 * hr, -3.2 * hr, 0.7 * hr, -3.66 * hr);
    ctx.quadraticCurveTo(0, -3.42 * hr, -0.7 * hr, -3.66 * hr);
    ctx.closePath();
    fillStroke(ctx, base, ink, 2.8 * U);
    ctx.beginPath();
    ctx.moveTo(-0.74 * hr, -3.6 * hr);
    ctx.quadraticCurveTo(0, -3.3 * hr, 0.74 * hr, -3.6 * hr);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3 * U;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -3.5 * hr, 0.12 * hr, 0, Math.PI * 2);
    ctx.fillStyle = trim;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6 * U;
    ctx.stroke();
    void sway;
  } else if (item.id === 'top-gala') {
    ctx.beginPath();
    ctx.moveTo(-0.94 * hr, -3.72 * hr);
    ctx.quadraticCurveTo(-0.2 * hr, -3.36 * hr, 0, -3.1 * hr);
    ctx.quadraticCurveTo(0.2 * hr, -3.36 * hr, 0.94 * hr, -3.72 * hr);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3 * U;
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.26 * hr;
      const y = -3.2 * hr + Math.sin(i * 1.7 + t * 0.002) * 0.12 * hr;
      ctx.beginPath();
      ctx.arc(x, y, 0.035 * hr, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#FFF6D8', 0.9);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawNeck(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number
): void {
  const item = itemOf(look, 'neck');
  if (!item) return;
  const base = itemColor(look, item, 0);
  const trim = itemColor(look, item, 1);
  const ink = itemOutline(look, item);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, -3.66 * hr, 0.5 * hr, Math.PI * 0.08, Math.PI * 0.92);
  ctx.strokeStyle = base;
  ctx.lineWidth = 0.14 * hr;
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.4 * U;
  ctx.stroke();

  if (item.id === 'neck-bell') {
    ctx.beginPath();
    ctx.arc(0, -3.36 * hr, 0.14 * hr, 0, Math.PI * 2);
    fillStroke(ctx, trim, ink, 2 * U);
    ctx.beginPath();
    ctx.moveTo(-0.05 * hr, -3.3 * hr);
    ctx.lineTo(0.05 * hr, -3.3 * hr);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6 * U;
    ctx.stroke();
  } else if (item.id === 'neck-shell') {
    ctx.beginPath();
    ctx.moveTo(0, -3.44 * hr);
    ctx.bezierCurveTo(0.2 * hr, -3.34 * hr, 0.18 * hr, -3.1 * hr, 0, -3.04 * hr);
    ctx.bezierCurveTo(-0.18 * hr, -3.1 * hr, -0.2 * hr, -3.34 * hr, 0, -3.44 * hr);
    ctx.closePath();
    fillStroke(ctx, trim, ink, 2 * U);
    ctx.beginPath();
    ctx.moveTo(0, -3.4 * hr);
    ctx.lineTo(0, -3.06 * hr);
    ctx.strokeStyle = rgba(ink, 0.6);
    ctx.lineWidth = 1.2 * U;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, -3.32 * hr, 0.16 * hr, Math.PI * 0.2, Math.PI * 1.5);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.4 * U;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.14 * hr, -3.2 * hr, 0.045 * hr, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF3C9';
    ctx.fill();
  }
  ctx.restore();
}

function drawHand(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  const item = itemOf(look, 'hand');
  if (!item) return;
  const base = itemColor(look, item, 0);
  const trim = itemColor(look, item, 1);
  const ink = itemOutline(look, item);
  const bob = Math.sin(t * 0.002) * 0.02 * hr;
  ctx.save();
  ctx.translate(1.2 * hr, -2.36 * hr + bob);
  if (item.id === 'hand-moss') {
    ctx.beginPath();
    ctx.arc(0, 0, 0.2 * hr, 0, Math.PI * 2);
    fillStroke(ctx, base, ink, 2.4 * U);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 0.16 * hr, Math.sin(a) * 0.16 * hr);
      ctx.lineTo(Math.cos(a) * 0.28 * hr, Math.sin(a) * 0.28 * hr);
      ctx.strokeStyle = rgba(lighten(base, 0.4), 0.8);
      ctx.lineWidth = 1.6 * U;
      ctx.stroke();
    }
  } else if (item.id === 'hand-lantern') {
    ctx.beginPath();
    ctx.moveTo(0, -0.3 * hr);
    ctx.lineTo(0, -0.18 * hr);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8 * U;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.17 * hr, 0.22 * hr, 0, 0, Math.PI * 2);
    fillStroke(ctx, trim, ink, 2.2 * U);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.08 * hr, 0.13 * hr, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,241,190,0.9)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0.26 * hr, 0.04 * hr, 0, Math.PI * 2);
    ctx.fillStyle = trim;
    ctx.fill();
  } else {
    ctx.rotate(-0.08);
    ctx.beginPath();
    ctx.moveTo(0, 0.5 * hr);
    ctx.lineTo(0, -0.6 * hr);
    ctx.strokeStyle = base;
    ctx.lineWidth = 0.09 * hr;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.13 * hr;
    ctx.stroke();
    const starY = -0.72 * hr + Math.sin(t * 0.002) * 0.02 * hr;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? 0.2 * hr : 0.075 * hr;
      const x = Math.cos(a) * rr;
      const y = starY + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    fillStroke(ctx, trim, ink, 2 * U);
    ctx.beginPath();
    ctx.arc(0, starY, 0.05 * hr, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF6D8';
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 发型 ---------- */

function hairCapPath(ctx: CanvasRenderingContext2D, hr: number): void {
  const cy = HEAD_CY * hr;
  ctx.beginPath();
  ctx.moveTo(-1.04 * hr, cy + 0.08 * hr);
  ctx.bezierCurveTo(-1.1 * hr, cy - 0.74 * hr, -0.62 * hr, cy - 1.14 * hr, 0, cy - 1.14 * hr);
  ctx.bezierCurveTo(0.62 * hr, cy - 1.14 * hr, 1.1 * hr, cy - 0.74 * hr, 1.04 * hr, cy + 0.08 * hr);
  ctx.lineTo(0.9 * hr, cy - 0.08 * hr);
  ctx.quadraticCurveTo(0.74 * hr, cy - 0.34 * hr, 0.56 * hr, cy - 0.1 * hr);
  ctx.quadraticCurveTo(0.38 * hr, cy - 0.4 * hr, 0.16 * hr, cy - 0.12 * hr);
  ctx.quadraticCurveTo(0, cy - 0.42 * hr, -0.16 * hr, cy - 0.12 * hr);
  ctx.quadraticCurveTo(-0.38 * hr, cy - 0.4 * hr, -0.56 * hr, cy - 0.1 * hr);
  ctx.quadraticCurveTo(-0.74 * hr, cy - 0.34 * hr, -0.9 * hr, cy - 0.08 * hr);
  ctx.closePath();
}

function drawHair(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  const item = itemOf(look, 'hair');
  if (!item) return;
  const base = itemColor(look, item, 0);
  const trim = itemColor(look, item, 1);
  const ink = itemOutline(look, item);
  const cy = HEAD_CY * hr;
  const sway = Math.sin(t * 0.0015) * 0.02 * hr;

  ctx.save();
  // 长发后层
  if (item.longHair) {
    ctx.beginPath();
    ctx.moveTo(-1.06 * hr, cy + 0.1 * hr);
    ctx.bezierCurveTo(-1.36 * hr, cy + 0.9 * hr, -1.3 * hr, -1.4 * hr, -0.9 * hr, -1.6 * hr + sway);
    ctx.quadraticCurveTo(-0.3 * hr, -1.7 * hr, -0.2 * hr, -1.2 * hr);
    ctx.lineTo(-0.2 * hr, cy + 0.2 * hr);
    ctx.closePath();
    fillStroke(ctx, darken(base, 0.1), ink, 2.6 * U);
    ctx.beginPath();
    ctx.moveTo(1.06 * hr, cy + 0.1 * hr);
    ctx.bezierCurveTo(1.36 * hr, cy + 0.9 * hr, 1.3 * hr, -1.4 * hr, 0.9 * hr, -1.6 * hr - sway);
    ctx.quadraticCurveTo(0.3 * hr, -1.7 * hr, 0.2 * hr, -1.2 * hr);
    ctx.lineTo(0.2 * hr, cy + 0.2 * hr);
    ctx.closePath();
    fillStroke(ctx, base, ink, 2.6 * U);
  }

  if (item.id === 'hair-bob') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 0.96 * hr, cy - 0.5 * hr);
      ctx.bezierCurveTo(side * 1.28 * hr, cy + 0.1 * hr, side * 1.24 * hr, cy + 0.6 * hr, side * 0.9 * hr, cy + 0.7 * hr);
      ctx.quadraticCurveTo(side * 0.74 * hr, cy + 0.4 * hr, side * 0.86 * hr, cy + 0.02 * hr);
      ctx.closePath();
      fillStroke(ctx, base, ink, 2.4 * U);
    }
  }

  // 主发帽
  hairCapPath(ctx, hr);
  fillStroke(ctx, base, ink, 2.8 * U);
  // 发丝高光
  ctx.beginPath();
  ctx.moveTo(-0.72 * hr, cy - 0.52 * hr);
  ctx.quadraticCurveTo(-0.3 * hr, cy - 0.86 * hr, 0.2 * hr, cy - 0.78 * hr);
  ctx.strokeStyle = rgba(trim, 0.85);
  ctx.lineWidth = 0.08 * hr;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-0.42 * hr, cy - 0.66 * hr, 0.07 * hr, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#FFFFFF', 0.28);
  ctx.fill();

  if (item.id === 'hair-buns') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 1.0 * hr, cy - 0.88 * hr, 0.27 * hr, 0, Math.PI * 2);
      fillStroke(ctx, base, ink, 2.4 * U);
      ctx.beginPath();
      ctx.arc(side * 1.0 * hr, cy - 0.88 * hr, 0.12 * hr, 0.4, Math.PI * 1.5);
      ctx.strokeStyle = rgba(trim, 0.9);
      ctx.lineWidth = 0.05 * hr;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * 0.92 * hr, cy - 0.74 * hr, 0.06 * hr, 0, Math.PI * 2);
      ctx.fillStyle = trim;
      ctx.fill();
    }
  } else if (item.id === 'hair-pony') {
    ctx.beginPath();
    ctx.moveTo(0.92 * hr, cy - 0.5 * hr);
    ctx.bezierCurveTo(1.5 * hr, cy - 0.36 * hr, 1.5 * hr, cy + 0.7 * hr + sway, 1.1 * hr, cy + 0.94 * hr + sway);
    ctx.bezierCurveTo(1.26 * hr, cy + 0.4 * hr, 1.18 * hr, cy - 0.02 * hr, 0.86 * hr, cy - 0.24 * hr);
    ctx.closePath();
    fillStroke(ctx, base, ink, 2.4 * U);
    ctx.beginPath();
    ctx.ellipse(0.94 * hr, cy - 0.42 * hr, 0.11 * hr, 0.08 * hr, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = trim;
    ctx.fill();
  } else if (item.id === 'hair-star') {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.38 * hr;
      const y = cy - 0.9 * hr + Math.abs(i - 1.5) * 0.1 * hr;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(i * 0.3);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
        const rr = k % 2 === 0 ? 0.1 * hr : 0.04 * hr;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      fillStroke(ctx, '#FFF2C4', outlineOf('#D9C27C'), 1.2 * U);
      ctx.restore();
    }
  }
  ctx.restore();
}

/* ---------- 表情分层 ---------- */

interface EyeParams {
  rx: number;
  ry: number;
  open: number;
  lid: number;
  sparkle: number;
  shiftX: number;
  shiftY: number;
  closed: 'none' | 'happy' | 'squint';
}

function drawOneEye(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  x: number,
  y: number,
  side: number,
  p: EyeParams,
  U: number
): void {
  const accent = look.accent;
  const base = darken(look.color, 0.18);
  const top = darken(base, 0.42);
  const bottom = lighten(mix(base, hexToRgb(accent), 0.4), 0.5);
  const ink = outlineOf(base);
  const rx = p.rx * hr;
  const ry = p.ry * hr;
  const rotation = side * 0.087;

  if (p.closed === 'squint') {
    ctx.beginPath();
    ctx.moveTo(x - rx * 0.9, y - ry * 0.1);
    ctx.lineTo(x - rx * 0.15, y + ry * 0.35);
    ctx.lineTo(x + rx * 0.55, y - ry * 0.25);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3 * U;
    ctx.lineCap = 'round';
    ctx.stroke();
    return;
  }
  if (p.closed === 'happy') {
    ctx.beginPath();
    ctx.arc(x, y + ry * 0.35, rx * 0.78, Math.PI * 1.08, Math.PI * 1.92);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.4 * U;
    ctx.lineCap = 'round';
    ctx.stroke();
    return;
  }

  const cy = y + (1 - p.open) * ry * 0.5;
  const ryOpen = ry * Math.max(0.12, p.open);

  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(rotation);
  ctx.translate(-x, -cy);

  // 眼白
  ctx.beginPath();
  ctx.ellipse(x, cy, rx * 1.08, ryOpen * 1.06, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF8EE';
  ctx.fill();

  // 虹膜三层
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, cy, rx, ryOpen, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(x - rx, cy - ryOpen, rx * 2, ryOpen * 2);
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.ellipse(x + p.shiftX * hr, cy - ryOpen * 0.44, rx * 1.02, ryOpen * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(0, cy, 0, cy + ryOpen);
  grad.addColorStop(0, rgba(bottom, 0));
  grad.addColorStop(1, rgba(bottom, 0.95));
  ctx.fillStyle = grad;
  ctx.fillRect(x - rx, cy - ryOpen, rx * 2, ryOpen * 2);
  // 瞳孔
  ctx.beginPath();
  ctx.ellipse(
    x + p.shiftX * hr,
    cy + p.shiftY * hr - ryOpen * 0.04,
    rx * 0.3,
    ryOpen * 0.44,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = rgba(darken(base, 0.6), 0.85);
  ctx.fill();
  ctx.restore();

  // 眼轮廓
  ctx.beginPath();
  ctx.ellipse(x, cy, rx, ryOpen, 0, 0, Math.PI * 2);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2 * U;
  ctx.stroke();

  // 上睫毛
  ctx.beginPath();
  ctx.ellipse(x, cy, rx * 1.04, ryOpen * 1.06, 0, Math.PI * 1.02, Math.PI * 1.98);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3 * U;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 外眼角下垂 5°
  ctx.beginPath();
  ctx.moveTo(x + side * rx * 1.0, cy - ryOpen * 0.28);
  ctx.lineTo(x + side * rx * 1.3, cy - ryOpen * 0.02);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6 * U;
  ctx.stroke();

  // 四角星高光
  if (p.sparkle > 0) {
    const hx = x - rx * 0.36 + p.shiftX * hr;
    const hy = cy - ryOpen * 0.34;
    const s = rx * (0.15 + p.sparkle * 0.055);
    ctx.beginPath();
    ctx.moveTo(hx, hy - s);
    ctx.quadraticCurveTo(hx + s * 0.18, hy - s * 0.18, hx + s, hy);
    ctx.quadraticCurveTo(hx + s * 0.18, hy + s * 0.18, hx, hy + s);
    ctx.quadraticCurveTo(hx - s * 0.18, hy + s * 0.18, hx - s, hy);
    ctx.quadraticCurveTo(hx - s * 0.18, hy - s * 0.18, hx, hy - s);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + rx * 0.36 + p.shiftX * hr, cy + ryOpen * 0.3, rx * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.85);
    ctx.fill();
  }
  // 上眼睑遮罩
  if (p.lid > 0) {
    ctx.beginPath();
    ctx.ellipse(x, cy - ryOpen * (1.05 - p.lid * 0.8), rx * 1.2, ryOpen * 0.95, 0, 0, Math.PI * 2);
    ctx.fillStyle = look.color;
    ctx.fill();
  }
  ctx.restore();
}

function expressionEyes(expr: ExpressionId): EyeParams {
  const base: EyeParams = {
    rx: 0.4,
    ry: 0.48,
    open: 1,
    lid: 0,
    sparkle: 1,
    shiftX: 0,
    shiftY: 0,
    closed: 'none',
  };
  switch (expr) {
    case 'happy':
      return { ...base, sparkle: 1.25, open: 0.92 };
    case 'superHappy':
      return { ...base, sparkle: 1.6, rx: 0.45, ry: 0.56 };
    case 'sleepy':
      return { ...base, open: 0.45, lid: 0.55, sparkle: 0.5 };
    case 'hungry':
      return { ...base, open: 0.9, shiftY: 0.05, sparkle: 0.7 };
    case 'dirty':
      return { ...base, closed: 'squint' };
    case 'surprised':
      return { ...base, rx: 0.46, ry: 0.58, sparkle: 0.5 };
    case 'shy':
      return { ...base, open: 0.7, lid: 0.32, shiftY: 0.06, sparkle: 0.8 };
    default:
      return base;
  }
}

function drawBrows(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  expr: ExpressionId,
  U: number
): void {
  const cy = HEAD_CY * hr + 0.12 * hr;
  const ink = outlineOf(look.color);
  const browW = 0.3 * hr;
  const brows: Record<ExpressionId, [number, number, number, number]> = {
    calm: [0, 0, 0, 0],
    happy: [-0.1, -0.05, 0.1, -0.05],
    superHappy: [-0.14, -0.08, 0.14, -0.08],
    sleepy: [0.02, 0.04, -0.02, 0.04],
    hungry: [0.06, -0.02, -0.06, 0.06],
    dirty: [-0.06, 0.06, 0.06, -0.02],
    surprised: [-0.12, -0.14, 0.12, -0.14],
    shy: [0.02, -0.03, -0.02, 0.03],
  };
  const [innerY, leftLift, rightY, rightLift] = brows[expr];
  ctx.save();
  ctx.strokeStyle = rgba(ink, 0.9);
  ctx.lineWidth = 2.2 * U;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = side * 0.56 * hr;
    const inner = side * (0.56 * hr - side * browW * 0.5);
    const outer = side * (0.56 * hr + side * browW * 0.5);
    const lift = side === -1 ? leftLift : rightLift;
    const baseY = cy - 0.52 * hr;
    ctx.beginPath();
    ctx.moveTo(inner, baseY + innerY * hr);
    ctx.quadraticCurveTo(
      x,
      baseY - 0.05 * hr + lift * hr,
      outer,
      baseY + (side === -1 ? rightY * 0.5 : innerY * 0.5) * hr
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  expr: ExpressionId,
  U: number,
  t: number
): void {
  const cy = HEAD_CY * hr + 0.6 * hr;
  const ink = rgba(outlineOf(look.color), 0.95);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (expr === 'happy' || expr === 'superHappy') {
    const w = expr === 'superHappy' ? 0.26 : 0.2;
    const h = expr === 'superHappy' ? 0.2 : 0.15;
    ctx.beginPath();
    ctx.moveTo(-w * hr, cy - 0.02 * hr);
    ctx.quadraticCurveTo(0, cy + h * 1.5 * hr, w * hr, cy - 0.02 * hr);
    ctx.quadraticCurveTo(0, cy + h * 0.5 * hr, -w * hr, cy - 0.02 * hr);
    ctx.closePath();
    ctx.fillStyle = '#8C4A4A';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2 * U;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, cy + h * 0.5 * hr, w * 0.55 * hr, h * 0.24 * hr, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#E88C8C';
    ctx.fill();
  } else if (expr === 'sleepy') {
    const yawn = 0.5 + 0.5 * Math.sin(t * 0.004);
    ctx.beginPath();
    ctx.ellipse(0, cy, 0.1 * hr, (0.08 + yawn * 0.08) * hr, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#8C4A4A';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2 * U;
    ctx.stroke();
  } else if (expr === 'surprised') {
    ctx.beginPath();
    ctx.ellipse(0, cy, 0.09 * hr, 0.13 * hr, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#8C4A4A';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2 * U;
    ctx.stroke();
  } else if (expr === 'hungry') {
    ctx.beginPath();
    ctx.moveTo(-0.18 * hr, cy);
    ctx.quadraticCurveTo(-0.09 * hr, cy - 0.07 * hr, 0, cy);
    ctx.quadraticCurveTo(0.09 * hr, cy + 0.07 * hr, 0.18 * hr, cy);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4 * U;
    ctx.stroke();
  } else if (expr === 'dirty') {
    ctx.beginPath();
    ctx.arc(0, cy + 0.1 * hr, 0.16 * hr, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4 * U;
    ctx.stroke();
  } else if (expr === 'shy') {
    ctx.beginPath();
    ctx.moveTo(-0.12 * hr, cy);
    ctx.quadraticCurveTo(-0.04 * hr, cy + 0.06 * hr, 0, cy);
    ctx.quadraticCurveTo(0.04 * hr, cy - 0.06 * hr, 0.12 * hr, cy);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2 * U;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, cy - 0.06 * hr, 0.11 * hr, Math.PI * 0.22, Math.PI * 0.78);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4 * U;
    ctx.stroke();
  }
  ctx.restore();
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  pose: CreaturePose,
  expr: ExpressionId
): void {
  const U = unitOf(hr);
  const cy = HEAD_CY * hr + 0.12 * hr;
  const eyeX = 0.56 * hr;
  const lookX = Math.max(-1, Math.min(1, pose.lookX ?? 0));
  const blink = (pose.t % 4600) > 4430 && expr !== 'sleepy' && expr !== 'dirty';
  const params = expressionEyes(expr);
  const eyeParams: EyeParams = {
    ...params,
    shiftX: lookX * 0.09,
    closed: blink ? 'happy' : params.closed,
  };

  drawBrows(ctx, look, hr, expr, U);
  for (const side of [-1, 1]) {
    drawOneEye(ctx, look, hr, side * eyeX, cy, side, eyeParams, U);
  }
  // 鼻子
  ctx.beginPath();
  ctx.arc(0, cy + 0.24 * hr, 0.022 * hr, 0, Math.PI * 2);
  ctx.fillStyle = rgba(outlineOf(look.color), 0.55);
  ctx.fill();

  drawMouth(ctx, look, hr, expr, U, pose.t);

  const blushAlpha =
    expr === 'superHappy' ? 0.72 : expr === 'shy' ? 0.66 : expr === 'happy' ? 0.45 : 0;
  if (blushAlpha > 0) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        side * 0.8 * hr,
        HEAD_CY * hr + 0.34 * hr,
        0.17 * hr,
        0.1 * hr,
        0,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = rgba('#D97C86', blushAlpha);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(side * 0.88 * hr, HEAD_CY * hr + 0.28 * hr);
      ctx.lineTo(side * 0.74 * hr, HEAD_CY * hr + 0.38 * hr);
      ctx.lineTo(side * 0.88 * hr, HEAD_CY * hr + 0.32 * hr);
      ctx.strokeStyle = rgba('#B85B65', blushAlpha * 0.7);
      ctx.lineWidth = 1.2 * U;
      ctx.stroke();
    }
  }
}

/* ---------- 污渍 / 泡沫 ---------- */

function drawDirt(
  ctx: CanvasRenderingContext2D,
  hr: number,
  amount: number
): void {
  if (amount <= 0.02) return;
  const a = Math.min(1, amount) * 0.5;
  const smudges: [number, number, number, number][] = [
    [-0.62, 0.52, 0.12, 0.075],
    [0.7, 0.46, 0.1, 0.06],
    [-0.5, -2.9, 0.14, 0.09],
    [0.54, -2.6, 0.1, 0.07],
    [0.16, -1.9, 0.12, 0.08],
    [-0.18, -3.35, 0.08, 0.05],
  ];
  ctx.save();
  headPath(ctx, hr);
  torsoPath(ctx, hr);
  ctx.clip('nonzero');
  smudges.forEach(([x, y, rx, ry], i) => {
    ctx.beginPath();
    ctx.ellipse(x * hr, y * hr, rx * hr, ry * hr, i * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(i % 2 === 0 ? '#6B5A44' : '#7A6A52', a);
    ctx.fill();
  });
  ctx.restore();
}

function drawFoam(
  ctx: CanvasRenderingContext2D,
  hr: number,
  amount: number,
  t: number
): void {
  if (amount <= 0) return;
  const count = 8;
  for (let i = 0; i < count; i++) {
    const a = t * 0.001 + i * 1.7;
    const x = Math.cos(a) * (0.6 + (i % 3) * 0.25) * hr;
    const y = (-2.6 + (i % 4) * 0.5) * hr + Math.sin(a * 1.4) * 0.1 * hr;
    ctx.beginPath();
    ctx.arc(x, y, (0.06 + (i % 3) * 0.025) * hr, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.55 * amount);
    ctx.fill();
    ctx.strokeStyle = rgba('#DCEBF2', 0.8 * amount);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

/* ---------- 表情决策 ---------- */

export function resolveExpression(look: CreatureLook, pose: CreaturePose): ExpressionId {
  if (pose.expression) return pose.expression;
  if (pose.action === 'happy' || pose.happy > 0.35) return 'happy';
  if (pose.micro === 'yawn') return 'sleepy';
  if (look.clean < 35) return 'dirty';
  if (pose.mood <= 24) return 'sleepy';
  if (pose.hungry) return 'hungry';
  if (pose.mood >= 88) return 'superHappy';
  return 'calm';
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
  const hr = baseRadius * 0.49;
  const U = unitOf(hr);
  const formScale = look.level >= 10 ? 1.3 : look.level >= 5 ? 1.15 : 1;
  const enter = Math.max(0, Math.min(1, pose.entrance));
  const alpha = Math.min(1, enter * 1.8);
  const scale = formScale * (0.82 + 0.18 * enter);
  const t = pose.t;
  const bob = Math.sin(t * 0.0016) * 0.018 * hr;
  const jump =
    pose.action === 'happy' || pose.happy > 0
      ? Math.abs(Math.sin(t * 0.011)) * 0.5 * hr * Math.max(pose.happy, pose.action === 'happy' ? 0.7 : 0)
      : 0;
  const eatBob = pose.action === 'eat' ? Math.abs(Math.sin(t * 0.006)) * 0.05 * hr : 0;
  const shake = pose.action === 'shake' ? Math.sin(t * 0.03) * 0.06 : 0;
  const breath = 1 + Math.sin(t * 0.0016 + 0.8) * 0.008;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y - jump - eatBob);
  ctx.rotate(shake);
  ctx.scale(scale, scale * breath);
  ctx.translate(0, bob);

  if (pose.silhouette) {
    drawChibiSilhouette(ctx, look, hr, t);
    ctx.restore();
    return;
  }

  const expr = resolveExpression(look, pose);
  const longHair = itemOf(look, 'hair')?.longHair ?? false;
  const tailItem = itemOf(look, 'bottom');
  const tailBehind = !tailItem || tailItem.tailOpening !== false;

  // 背景环 / 背饰 / 尾巴（后置）
  if (look.level >= 5) drawHalo(ctx, look, hr, U, t);
  drawBackAccessory(ctx, look, hr, U, t);
  if (tailBehind) {
    drawTail(ctx, look, hr, U, t, pose.micro === 'tail' ? 1 : 0);
  }

  drawBodyBase(ctx, look, hr, U, t);
  drawSpeciesEars(ctx, look, hr, U, t);
  drawPattern(ctx, look, hr, t);
  drawDirt(ctx, hr, pose.dirt ?? (1 - look.clean / CLEAN_MAX));
  drawBottom(ctx, look, hr, U);
  if (!tailBehind) {
    drawTail(ctx, look, hr, U, t, pose.micro === 'tail' ? 1 : 0);
  }
  drawTop(ctx, look, hr, U, t);
  drawNeck(ctx, look, hr, U);
  drawHair(ctx, look, hr, U, t);
  drawCrown(ctx, look, hr, U, t);
  drawHand(ctx, look, hr, U, t);
  drawFace(ctx, look, hr, pose, expr);
  drawFoam(ctx, hr, pose.scrub ?? 0, t);
  if (pose.action === 'shake') drawShakeDrops(ctx, look, hr, U, t);

  // 待机小动作：打哈欠 / 张望
  if (pose.micro === 'yawn') {
    ctx.save();
    ctx.globalAlpha *= 0.9;
    ctx.font = `${Math.round(0.22 * hr)}px "PingFang SC", system-ui, sans-serif`;
    ctx.fillStyle = rgba(outlineOf(look.color), 0.55);
    ctx.textAlign = 'center';
    ctx.fillText('z', 1.5 * hr, -4.4 * hr + Math.sin(t * 0.004) * 4);
    ctx.restore();
  }

  // 长发的头冠互斥已由 drawCrown 处理
  void longHair;
  ctx.restore();
}

function drawHalo(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.0015);
  ctx.save();
  ctx.strokeStyle = rgba(look.accent, 0.26 + pulse * 0.16);
  ctx.lineWidth = 3 * U;
  ctx.setLineDash([0.55 * hr, 0.4 * hr]);
  ctx.lineDashOffset = -t * 0.02;
  ctx.beginPath();
  ctx.ellipse(0, -2.8 * hr, 1.85 * hr, 1.7 * hr, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (look.level >= 10) {
    ctx.strokeStyle = rgba(look.accent, 0.2);
    ctx.beginPath();
    ctx.ellipse(0, -2.8 * hr, 2.05 * hr, 1.9 * hr, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShakeDrops(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  U: number,
  t: number
): void {
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const a = t * 0.01 + i * 1.2;
    const rad = (1.2 + (i % 3) * 0.2) * hr;
    const x = Math.cos(a) * rad;
    const y = (-2.4 + Math.sin(a) * 0.9) * hr;
    ctx.beginPath();
    ctx.ellipse(x, y, 0.055 * hr, 0.08 * hr, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(lighten(look.color, 0.5), 0.7);
    ctx.fill();
    ctx.strokeStyle = rgba(outlineOf(look.color), 0.35);
    ctx.lineWidth = 1.2 * U;
    ctx.stroke();
  }
  ctx.restore();
}

function drawChibiSilhouette(
  ctx: CanvasRenderingContext2D,
  look: CreatureLook,
  hr: number,
  t: number
): void {
  ctx.save();
  ctx.fillStyle = '#2B2A28';
  ctx.strokeStyle = '#2B2A28';
  ctx.lineJoin = 'round';
  // 尾巴
  ctx.save();
  ctx.translate(0.72 * hr, -1.72 * hr);
  if (look.species === 'bud') {
    ctx.beginPath();
    ctx.arc(0.48 * hr, -0.18 * hr, 0.36 * hr, 0, Math.PI * 2);
    ctx.fill();
  } else if (look.species === 'crystal') {
    ctx.beginPath();
    ctx.moveTo(0.3 * hr, -0.5 * hr);
    ctx.lineTo(0.62 * hr, -0.1 * hr);
    ctx.lineTo(0.4 * hr, 0.34 * hr);
    ctx.lineTo(0.18 * hr, 0.04 * hr);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0.5 * hr, 0.02 * hr, 0.42 * hr, 0.25 * hr, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // 腿 / 身体 / 头
  for (const side of [-1, 1]) {
    legPath(ctx, hr, side);
    ctx.fill();
  }
  torsoPath(ctx, hr);
  ctx.fill();
  headPath(ctx, hr);
  ctx.fill();
  // 耳朵
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (look.species === 'bud') {
      ctx.arc(side * 0.98 * hr, HEAD_CY * hr - 0.28 * hr, 0.26 * hr, 0, Math.PI * 2);
    } else if (look.species === 'crystal') {
      ctx.moveTo(side * 0.86 * hr, HEAD_CY * hr - 0.2 * hr);
      ctx.lineTo(side * 1.22 * hr, HEAD_CY * hr - 0.92 * hr);
      ctx.lineTo(side * 1.16 * hr, HEAD_CY * hr - 0.08 * hr);
      ctx.closePath();
    } else {
      ctx.ellipse(side * 1.12 * hr, HEAD_CY * hr - 0.24 * hr, 0.34 * hr, 0.2 * hr, side * 0.5, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  void t;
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
  const hr = r * 0.36;
  const look: CreatureLook = {
    species,
    color: '#2B2A28',
    accent: '#2B2A28',
    showAccent: false,
    appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 1 },
    level: 1,
    outfit: DEFAULT_OUTFIT,
    dyes: {},
    clean: CLEAN_MAX,
  };
  ctx.save();
  ctx.translate(x, y + 2.4 * hr);
  drawChibiSilhouette(ctx, look, hr, t);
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
  ctx.ellipse(x, y, 86 * scale, 18 * scale, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#2B2A28', alpha);
  ctx.fill();
  ctx.restore();
}

export { itemOf, itemColor, itemOutline };
