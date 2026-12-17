// 程序化占位精灵：无任何外部素材，全部用 Canvas 2D 现绘。
// 两条渲染路径共用同一份像素，保证基准对比只差渲染方式、不差资产。

import { BUILDING_VARIANTS, TILE_VARIANTS } from '../core/scene.ts';
import { BRIDGE_DEF, BUILDING_MANIFEST, DECOR_MANIFEST, type BuildDef, type DecorDef } from '../core/buildManifest.ts';
import { ACTOR_LAYERS, ACTOR_FRAME_H, ACTOR_FRAME_W, type ActorLayerSpec } from '../core/actorGeometry.ts';
import { PALETTES, lerpColor } from '../core/palette.ts';
import type { TimeOfDay } from '../core/types.ts';
import type { SkySet } from './types.ts';
import type { SpriteDef } from './atlas.ts';

const INK = '#2B2A28';
const PAPER = '#F2EDE4';
const SKIN = '#F0D5B8';
const SKIN_SHADE = '#DDBE9C';
const HAIR = '#2A2521';
const ROBE = '#EFE7D6';
const ROBE_SHADE = '#D9CDB6';
const SASH = '#A8503F';
const TRIM = '#6E8B6A';
const ROOF = '#4A5058';
const ROOF_DARK = '#3B4048';
const ROOF_LIGHT = '#5E6670';
const WOOD = '#8B5A3C';
const WOOD_DARK = '#5E3B27';
const WALL = '#E7DCC6';
const WALL_SHADE = '#CFC1A6';
const WINDOW_GLOW = '#D9C39A';

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function ctxOf(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 上下文创建失败');
  return ctx;
}

/** 裁掉全透明像素，返回 trim 后的精灵与锚点偏移 */
function trim(
  canvas: HTMLCanvasElement,
  pivotX: number,
  pivotY: number,
): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const ctx = ctxOf(canvas);
  const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error('精灵为空，无法 trim');
  const tw = maxX - minX + 1;
  const th = maxY - minY + 1;
  const out = makeCanvas(tw, th);
  ctxOf(out).drawImage(canvas, minX, minY, tw, th, 0, 0, tw, th);
  return { canvas: out, ax: pivotX - minX, ay: pivotY - minY };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* ------------------------------------------------------------------ 地砖 */

const TILE_COLORS: Array<{ base: string; top: string; edge: string }> = [
  { base: '#9DB183', top: '#AEC192', edge: '#7C8F66' },
  { base: '#8AA271', top: '#9AB37F', edge: '#6C8158' },
  { base: '#B7A37C', top: '#C6B38C', edge: '#96845F' },
  { base: '#ADADA3', top: '#BEBEB4', edge: '#8D8D84' },
  { base: '#7FA6B4', top: '#93BCC8', edge: '#5F8492' },
];

function paintTile(variant: number): SpriteDef {
  const c = makeCanvas(32, 16);
  const ctx = ctxOf(c);
  const col = TILE_COLORS[variant % TILE_COLORS.length];

  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(32, 8);
  ctx.lineTo(16, 16);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fillStyle = col.base;
  ctx.fill();

  // 上半面提亮，营造受光方向
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(32, 8);
  ctx.lineTo(16, 8);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fillStyle = col.top;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;

  // 边框：极淡，避免网格感过强
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(32, 8);
  ctx.lineTo(16, 16);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.strokeStyle = col.edge;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (variant === 0) {
    // 草簇
    ctx.strokeStyle = '#7F9668';
    ctx.lineWidth = 1;
    for (const [x, y] of [
      [11, 8],
      [20, 11],
      [24, 7],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 1.5, y - 2.5);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1.5, y - 2.2);
      ctx.stroke();
    }
  } else if (variant === 2) {
    ctx.strokeStyle = '#9C8A64';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, 8);
    ctx.lineTo(16, 13);
    ctx.moveTo(12, 5);
    ctx.lineTo(24, 11);
    ctx.stroke();
  } else if (variant === 3) {
    ctx.strokeStyle = '#9A9A90';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, 8);
    ctx.lineTo(16, 4);
    ctx.moveTo(18, 12);
    ctx.lineTo(26, 8);
    ctx.stroke();
  } else if (variant === 4) {
    ctx.strokeStyle = '#D8EEF2';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, 9);
    ctx.quadraticCurveTo(12, 7.5, 16, 9);
    ctx.moveTo(17, 11);
    ctx.quadraticCurveTo(22, 9.5, 26, 11);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  return { name: `tile-${variant}`, canvas: c, ax: 16, ay: 8 };
}

/* ---------------------------------------------------------------- 建筑 */

function paintBuilding(variantIndex: number): SpriteDef {
  const v = BUILDING_VARIANTS[variantIndex];
  const w = v.w;
  const h = v.h;
  // 画布右侧留出侧面宽度，避免侧面被裁掉
  const c = makeCanvas(w * 1.14, h);
  const ctx = ctxOf(c);

  const roofH = h * (v.floors === 2 ? 0.22 : 0.28);
  const wallTop = roofH;
  const wallBottom = h - 1;
  const x0 = w * 0.08;
  const x1 = w * 0.92;

  // 墙体
  const wallGrad = ctx.createLinearGradient(0, wallTop, 0, wallBottom);
  wallGrad.addColorStop(0, WALL);
  wallGrad.addColorStop(1, WALL_SHADE);
  ctx.fillStyle = wallGrad;
  ctx.fillRect(x0, wallTop, x1 - x0, wallBottom - wallTop);

  // 右侧面：给出等距体积
  const sideW = w * 0.10;
  ctx.fillStyle = '#C2B69C';
  ctx.beginPath();
  ctx.moveTo(x1, wallTop + 1);
  ctx.lineTo(x1 + sideW, wallTop - h * 0.03);
  ctx.lineTo(x1 + sideW, wallBottom - h * 0.04);
  ctx.lineTo(x1, wallBottom - 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(43,42,40,0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 石质墙基
  ctx.fillStyle = '#B9B3A4';
  ctx.fillRect(x0, wallBottom - h * 0.06, x1 - x0, h * 0.06);
  ctx.strokeStyle = 'rgba(43,42,40,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, wallBottom - h * 0.06);
  ctx.lineTo(x1, wallBottom - h * 0.06);
  ctx.stroke();

  // 木柱
  ctx.fillStyle = WOOD;
  const colW = Math.max(2, w * 0.035);
  ctx.fillRect(x0, wallTop, colW, wallBottom - wallTop);
  ctx.fillRect(x1 - colW, wallTop, colW, wallBottom - wallTop);
  ctx.fillRect((x0 + x1) / 2 - colW / 2, wallTop, colW, wallBottom - wallTop);

  // 二层腰檐
  if (v.floors === 2) {
    const midY = wallTop + (wallBottom - wallTop) * 0.46;
    ctx.fillStyle = ROOF;
    ctx.beginPath();
    ctx.moveTo(x0 - w * 0.04, midY);
    ctx.lineTo(x1 + w * 0.04, midY);
    ctx.lineTo(x1 + w * 0.01, midY - h * 0.025);
    ctx.lineTo(x0 - w * 0.01, midY - h * 0.025);
    ctx.closePath();
    ctx.fill();
  }

  // 窗
  const drawWindow = (wx: number, wy: number, ww: number, wh: number): void => {
    ctx.fillStyle = WINDOW_GLOW;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = WOOD_DARK;
    ctx.lineWidth = Math.max(1, w * 0.012);
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy);
    ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh / 2);
    ctx.lineTo(wx + ww, wy + wh / 2);
    ctx.stroke();
  };

  const winW = w * 0.17;
  const winH = h * 0.12;
  if (v.floors === 2) {
    drawWindow(x0 + w * 0.1, wallTop + h * 0.06, winW, winH);
    drawWindow(x1 - w * 0.1 - winW, wallTop + h * 0.06, winW, winH);
    drawWindow(x0 + w * 0.1, wallTop + (wallBottom - wallTop) * 0.6, winW, winH);
    drawWindow(x1 - w * 0.1 - winW, wallTop + (wallBottom - wallTop) * 0.6, winW, winH);
  } else {
    const wy = wallTop + (wallBottom - wallTop) * 0.2;
    drawWindow(x0 + w * 0.1, wy, winW, winH);
    drawWindow(x1 - w * 0.1 - winW, wy, winW, winH);
  }

  // 门
  const doorW = w * 0.24;
  const doorH = h * 0.26;
  const doorX = (w - doorW) / 2;
  const doorY = wallBottom - doorH - h * 0.02;
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(doorX, doorY, doorW, doorH);
  ctx.strokeStyle = 'rgba(242,237,228,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(doorX + doorW / 2, doorY);
  ctx.lineTo(doorX + doorW / 2, doorY + doorH);
  ctx.stroke();

  // 匾额
  const signW = w * 0.32;
  const signH = h * 0.06;
  ctx.fillStyle = '#3F2E22';
  ctx.fillRect((w - signW) / 2, doorY - signH - 2, signW, signH);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect((w - signW) / 2 + 3, doorY - signH + 1, signW - 6, Math.max(1, signH * 0.22));
  ctx.fillRect((w - signW) / 2 + 3, doorY - signH + signH * 0.55, signW - 6, Math.max(1, signH * 0.22));

  // 屋顶（歇山简化）：起翘檐 + 瓦垄
  const eaveY = wallTop + 2;
  const ridgeY = eaveY - roofH;
  ctx.fillStyle = ROOF;
  ctx.beginPath();
  ctx.moveTo(x0 - w * 0.08, eaveY);
  ctx.quadraticCurveTo(w * 0.06, eaveY - roofH * 0.28, w * 0.2, ridgeY + roofH * 0.12);
  ctx.lineTo(w * 0.8, ridgeY + roofH * 0.12);
  ctx.quadraticCurveTo(w * 0.95, eaveY - roofH * 0.28, x1 + sideW + w * 0.06, eaveY);
  ctx.quadraticCurveTo(w * 0.5, eaveY + roofH * 0.16, x0 - w * 0.08, eaveY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = ROOF_DARK;
  ctx.lineWidth = Math.max(1, w * 0.014);
  ctx.beginPath();
  ctx.moveTo(w * 0.2, ridgeY + roofH * 0.12);
  ctx.lineTo(w * 0.8, ridgeY + roofH * 0.12);
  ctx.stroke();

  // 瓦垄
  ctx.strokeStyle = ROOF_LIGHT;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  for (let i = 1; i < 7; i += 1) {
    const t = i / 7;
    const topX = w * 0.2 + (w * 0.6) * t;
    const botX = x0 - w * 0.08 + (x1 - x0 + sideW + w * 0.14) * t;
    ctx.beginPath();
    ctx.moveTo(topX, ridgeY + roofH * 0.12);
    ctx.lineTo(botX, eaveY);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 暖色木构差异
  if (v.warmth > 0.6) {
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#B4523F';
    ctx.fillRect(x0, wallTop, x1 - x0, wallBottom - wallTop);
    ctx.globalAlpha = 1;
  }

  const t = trim(c, w / 2, h);
  return { name: `bld-${v.key}`, canvas: t.canvas, ax: t.ax, ay: t.ay };
}

/* ---------------------------------------------------------------- 角色 */

function paintSilhouette(ctx: CanvasRenderingContext2D, grow: number): void {
  ctx.beginPath();
  ctx.ellipse(32, 19, 12 + grow, 12 + grow, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, 18 - grow, 30 - grow, 28 + grow * 2, 28 + grow * 2, 6);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18 - grow, 50);
  ctx.lineTo(46 + grow, 50);
  ctx.lineTo(51 + grow, 78 + grow);
  ctx.lineTo(13 - grow, 78 + grow);
  ctx.closePath();
  ctx.fill();
  roundRect(ctx, 9 - grow, 34 - grow, 10 + grow * 2, 27 + grow * 2, 5);
  ctx.fill();
  roundRect(ctx, 45 - grow, 34 - grow, 10 + grow * 2, 27 + grow * 2, 5);
  ctx.fill();
  roundRect(ctx, 21 - grow, 62, 12 + grow * 2, 28, 5);
  ctx.fill();
  roundRect(ctx, 33 - grow, 62, 12 + grow * 2, 28, 5);
  ctx.fill();
}

function paintActorLayer(spec: ActorLayerSpec): SpriteDef {
  const canvas = makeCanvas(ACTOR_FRAME_W, ACTOR_FRAME_H);
  const ctx = ctxOf(canvas);

  switch (spec.sprite) {
    case 'hairBack': {
      ctx.fillStyle = HAIR;
      ctx.beginPath();
      ctx.ellipse(32, 28, 16, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(16, 32);
      ctx.quadraticCurveTo(12, 56, 21, 66);
      ctx.lineTo(43, 66);
      ctx.quadraticCurveTo(52, 56, 48, 32);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'legB': {
      ctx.fillStyle = '#4A4038';
      roundRect(ctx, 20, 62, 12, 27, 5);
      ctx.fill();
      ctx.fillStyle = '#3A3129';
      ctx.beginPath();
      ctx.ellipse(25, 89, 7.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'legF': {
      ctx.fillStyle = '#544A41';
      roundRect(ctx, 32, 62, 12, 27, 5);
      ctx.fill();
      ctx.fillStyle = '#3A3129';
      ctx.beginPath();
      ctx.ellipse(37, 89, 7.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'skirt': {
      ctx.fillStyle = TRIM;
      ctx.beginPath();
      ctx.moveTo(18, 49);
      ctx.lineTo(46, 49);
      ctx.lineTo(51, 78);
      ctx.lineTo(13, 78);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8FA98A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14.5, 75);
      ctx.lineTo(49.5, 75);
      ctx.stroke();
      break;
    }
    case 'torso': {
      ctx.fillStyle = ROBE;
      roundRect(ctx, 18, 29, 28, 29, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,42,40,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(26, 30);
      ctx.lineTo(32, 41);
      ctx.lineTo(38, 30);
      ctx.stroke();
      ctx.fillStyle = SASH;
      ctx.fillRect(18, 48, 28, 4.5);
      ctx.fillStyle = '#8E4636';
      ctx.fillRect(30, 47, 4, 6.5);
      break;
    }
    case 'armB': {
      ctx.fillStyle = ROBE_SHADE;
      roundRect(ctx, 9, 34, 10, 26, 5);
      ctx.fill();
      ctx.fillStyle = SKIN_SHADE;
      ctx.beginPath();
      ctx.arc(14, 60, 3.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'armF': {
      ctx.fillStyle = ROBE;
      roundRect(ctx, 45, 34, 10, 26, 5);
      ctx.fill();
      ctx.fillStyle = SKIN;
      ctx.beginPath();
      ctx.arc(50, 60, 3.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'neck': {
      ctx.fillStyle = SKIN_SHADE;
      ctx.fillRect(28, 25, 8, 9);
      break;
    }
    case 'head': {
      ctx.fillStyle = SKIN;
      ctx.beginPath();
      ctx.ellipse(32, 19, 12, 12.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(221,190,156,0.55)';
      ctx.beginPath();
      ctx.ellipse(36, 23, 7, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = SKIN;
      ctx.beginPath();
      ctx.ellipse(32, 17, 11.5, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'earL': {
      ctx.fillStyle = HAIR;
      ctx.beginPath();
      ctx.moveTo(13, 18);
      ctx.lineTo(20, 6);
      ctx.lineTo(24, 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#D99A8C';
      ctx.beginPath();
      ctx.moveTo(16, 16.5);
      ctx.lineTo(20, 9.5);
      ctx.lineTo(22, 16.5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'earR': {
      ctx.fillStyle = HAIR;
      ctx.beginPath();
      ctx.moveTo(51, 18);
      ctx.lineTo(44, 6);
      ctx.lineTo(40, 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#D99A8C';
      ctx.beginPath();
      ctx.moveTo(48, 16.5);
      ctx.lineTo(44, 9.5);
      ctx.lineTo(42, 16.5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'hairFront': {
      ctx.fillStyle = HAIR;
      ctx.beginPath();
      ctx.moveTo(20, 16);
      ctx.quadraticCurveTo(22, 4, 32, 5);
      ctx.quadraticCurveTo(42, 4, 44, 16);
      ctx.quadraticCurveTo(38, 9, 32, 11);
      ctx.quadraticCurveTo(26, 9, 20, 16);
      ctx.closePath();
      ctx.fill();
      // 鬓角（贴脸侧，不遮眼）
      ctx.beginPath();
      ctx.moveTo(20.5, 13);
      ctx.quadraticCurveTo(18.5, 20, 20, 25);
      ctx.quadraticCurveTo(21.6, 20, 22.6, 15);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'browL': {
      ctx.fillStyle = HAIR;
      roundRect(ctx, 23, 18.5, 9, 2.2, 1.1);
      ctx.fill();
      break;
    }
    case 'browR': {
      ctx.fillStyle = HAIR;
      roundRect(ctx, 32, 18.5, 9, 2.2, 1.1);
      ctx.fill();
      break;
    }
    case 'eyeL': {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(28.2, 24.2, 3.1, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.arc(27.2, 22.9, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'eyeR': {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(35.8, 24.2, 3.1, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.arc(34.8, 22.9, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'mouth': {
      ctx.strokeStyle = 'rgba(43,42,40,0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(29.5, 31);
      ctx.quadraticCurveTo(32, 33, 34.5, 31);
      ctx.stroke();
      break;
    }
    case 'rimOuter': {
      ctx.fillStyle = '#ffffff';
      paintSilhouette(ctx, 2.2);
      ctx.globalCompositeOperation = 'destination-out';
      paintSilhouette(ctx, 0);
      ctx.globalCompositeOperation = 'source-over';
      break;
    }
    case 'rimInner': {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(32, 19, 11.5, Math.PI * 1.06, Math.PI * 1.62);
      ctx.stroke();
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(21, 36);
      ctx.quadraticCurveTo(25, 31, 30, 29.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }
    default:
      throw new Error(`未实现的图层: ${spec.sprite}`);
  }

  const t = trim(canvas, spec.pivotX, spec.pivotY);
  return { name: spec.sprite, canvas: t.canvas, ax: t.ax, ay: t.ay };
}

/* ---------------------------------------------------------------- 其他 */

function paintShadow(): SpriteDef {
  const c = makeCanvas(64, 20);
  const ctx = ctxOf(c);
  const g = ctx.createRadialGradient(32, 10, 1, 32, 10, 30);
  g.addColorStop(0, 'rgba(20,24,20,0.55)');
  g.addColorStop(0.6, 'rgba(20,24,20,0.22)');
  g.addColorStop(1, 'rgba(20,24,20,0)');
  ctx.save();
  ctx.translate(32, 10);
  ctx.scale(1, 0.3);
  ctx.translate(-32, -10);
  ctx.fillStyle = g;
  ctx.fillRect(0, -30, 64, 80);
  ctx.restore();
  return { name: 'shadow', canvas: c, ax: 32, ay: 10 };
}

function paintWhite(): SpriteDef {
  const c = makeCanvas(4, 4);
  const ctx = ctxOf(c);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 4, 4);
  return { name: 'white', canvas: c, ax: 0, ay: 0 };
}

/** C-03 manifest 驱动的占位建筑：A-02/A-04a 真图到位后按同名替换 */
function paintManifestBuilding(def: BuildDef, face: 0 | 1): SpriteDef {
  const w = Math.max(20, def.w);
  const h = Math.max(24, def.h);
  const c = makeCanvas(w, h);
  const ctx = ctxOf(c);
  const wallTop = h * 0.34;
  const wallBottom = h * 0.86;

  const wall =
    def.art === 'barn'
      ? '#C9A36B'
      : def.art === 'tower'
        ? '#D8CCB6'
        : def.art === 'shop'
          ? '#E3D2B4'
          : def.art === 'stall'
            ? '#D8B98C'
            : '#E7DCC6';
  const roof = def.art === 'tower' ? '#3F4650' : '#4A5058';

  if (def.art === 'farm') {
    ctx.fillStyle = '#8C6B42';
    ctx.fillRect(w * 0.08, h * 0.34, w * 0.84, h * 0.56);
    ctx.strokeStyle = '#B58A55';
    ctx.lineWidth = 1;
    for (let i = 1; i < 7; i += 1) {
      const y = h * 0.38 + (h * 0.48 * i) / 7;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, y);
      ctx.lineTo(w * 0.9, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#6E8B4F';
    for (let i = 0; i < 12; i += 1) {
      const x = w * 0.13 + ((i * 37) % Math.max(1, Math.floor(w * 0.74)));
      const y = h * 0.4 + ((i * 23) % Math.max(1, Math.floor(h * 0.42)));
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#8B5A3C';
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.08, h * 0.32, w * 0.84, h * 0.58);
  } else if (def.art === 'lamp') {
    ctx.fillStyle = '#5E3B27';
    ctx.fillRect(w * 0.44, h * 0.22, w * 0.12, h * 0.72);
    ctx.fillStyle = '#3F2E22';
    ctx.fillRect(w * 0.3, h * 0.1, w * 0.4, h * 0.18);
    const g = ctx.createRadialGradient(w * 0.5, h * 0.19, 1, w * 0.5, h * 0.19, w * 0.36);
    g.addColorStop(0, 'rgba(255,216,140,0.85)');
    g.addColorStop(1, 'rgba(255,216,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.19, w * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F0C46A';
    ctx.fillRect(w * 0.38, h * 0.13, w * 0.24, h * 0.1);
  } else if (def.art === 'bridge') {
    ctx.fillStyle = '#8B5A3C';
    ctx.fillRect(w * 0.18, h * 0.2, w * 0.64, h * 0.78);
    ctx.strokeStyle = '#5E3B27';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i += 1) {
      const y = h * 0.22 + (h * 0.72 * i) / 8;
      ctx.beginPath();
      ctx.moveTo(w * 0.18, y);
      ctx.lineTo(w * 0.82, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3F2E22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.2);
    ctx.lineTo(w * 0.14, h * 0.96);
    ctx.moveTo(w * 0.86, h * 0.2);
    ctx.lineTo(w * 0.86, h * 0.96);
    ctx.stroke();
  } else {
    // 墙体
    ctx.fillStyle = wall;
    ctx.fillRect(w * 0.12, wallTop, w * 0.76, wallBottom - wallTop);
    ctx.fillStyle = 'rgba(94,59,39,0.18)';
    ctx.fillRect(w * 0.12, wallTop, w * 0.1, wallBottom - wallTop);
    // 屋顶
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(w * 0.02, wallTop + 1);
    ctx.quadraticCurveTo(w * 0.18, h * 0.12, w * 0.5, h * 0.08);
    ctx.quadraticCurveTo(w * 0.82, h * 0.12, w * 0.98, wallTop + 1);
    ctx.quadraticCurveTo(w * 0.5, wallTop + h * 0.08, w * 0.02, wallTop + 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3B4048';
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const t = i / 6;
      ctx.beginPath();
      ctx.moveTo(w * 0.1 + w * 0.8 * t, h * 0.14);
      ctx.lineTo(w * 0.06 + w * 0.88 * t, wallTop);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 门窗：face b 把门移到右侧，形成第二个正面方向
    const doorX = face === 0 ? w * 0.32 : w * 0.54;
    ctx.fillStyle = '#5E3B27';
    ctx.fillRect(doorX, wallBottom - h * 0.2, w * 0.15, h * 0.2);
    ctx.fillStyle = '#D9C39A';
    const winX = face === 0 ? w * 0.58 : w * 0.2;
    ctx.fillRect(winX, wallTop + h * 0.1, w * 0.12, h * 0.08);
    ctx.fillRect(winX, wallTop + h * 0.24, w * 0.12, h * 0.08);
    // 匾额底板：只有形，不带字；文字层用 plaque 精灵单独绘制且永不翻转
    ctx.fillStyle = '#3F2E22';
    ctx.fillRect(w * 0.4, wallBottom - h * 0.25, w * 0.2, h * 0.035);
  }

  const t = trim(c, w / 2, h);
  return { name: `build-${def.id}-${face === 0 ? 'a' : 'b'}`, canvas: t.canvas, ax: t.ax, ay: t.ay };
}

/** 5 套景致占位：允许外挑，碰撞只按 1 格 */
function paintDecorSprite(def: DecorDef): SpriteDef {
  const w = def.w;
  const h = def.h;
  const c = makeCanvas(w, h);
  const ctx = ctxOf(c);
  if (def.set === 'bamboo') {
    ctx.strokeStyle = '#5C7A45';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const x = w * (0.28 + i * 0.22);
      ctx.beginPath();
      ctx.moveTo(x, h * 0.96);
      ctx.quadraticCurveTo(x - 3, h * 0.55, x + 2, h * 0.1);
      ctx.stroke();
    }
    ctx.fillStyle = '#6F8F4F';
    for (let i = 0; i < 10; i += 1) {
      const x = w * (0.18 + ((i * 29) % 64) / 100);
      const y = h * (0.1 + ((i * 17) % 52) / 100);
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 2.2, i % 2 === 0 ? -0.5 : 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.set === 'moss') {
    ctx.fillStyle = '#7D8B7A';
    ctx.beginPath();
    ctx.ellipse(w * 0.42, h * 0.72, w * 0.3, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9AA894';
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.6, w * 0.22, h * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5F7A58';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.86, w * 0.4, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#A9D4D8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.82);
    ctx.quadraticCurveTo(w * 0.5, h * 0.9, w * 0.78, h * 0.8);
    ctx.stroke();
  } else if (def.set === 'autumn') {
    ctx.strokeStyle = '#6B4A2F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.2, h * 0.9);
    ctx.lineTo(w * 0.32, h * 0.24);
    ctx.moveTo(w * 0.8, h * 0.9);
    ctx.lineTo(w * 0.68, h * 0.24);
    ctx.moveTo(w * 0.26, h * 0.34);
    ctx.lineTo(w * 0.74, h * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#D9822B';
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath();
      ctx.arc(w * (0.26 + i * 0.065), h * (0.42 + (i % 2) * 0.08), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#E0B04A';
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath();
      ctx.arc(w * (0.3 + i * 0.08), h * 0.58, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.set === 'chess') {
    ctx.fillStyle = '#7A6A52';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.72, w * 0.34, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E6DCC6';
    ctx.fillRect(w * 0.28, h * 0.36, w * 0.44, h * 0.3);
    ctx.strokeStyle = '#4A4038';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(w * 0.28 + (w * 0.44 * i) / 4, h * 0.36);
      ctx.lineTo(w * 0.28 + (w * 0.44 * i) / 4, h * 0.66);
      ctx.moveTo(w * 0.28, h * 0.36 + (h * 0.3 * i) / 4);
      ctx.lineTo(w * 0.72, h * 0.36 + (h * 0.3 * i) / 4);
      ctx.stroke();
    }
    ctx.fillStyle = '#2B2A28';
    ctx.beginPath();
    ctx.arc(w * 0.42, h * 0.5, 2, 0, Math.PI * 2);
    ctx.arc(w * 0.58, h * 0.58, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#8B5A3C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h * 0.7);
    ctx.lineTo(w * 0.9, h * 0.7);
    for (let i = 0; i <= 4; i += 1) {
      const x = w * (0.1 + i * 0.2);
      ctx.moveTo(x, h * 0.52);
      ctx.lineTo(x, h * 0.9);
    }
    ctx.stroke();
    const colors = ['#C96A6A', '#E0B04A', '#D9822B', '#8FA98A'];
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(w * (0.14 + ((i * 31) % 72) / 100), h * (0.48 + ((i * 19) % 30) / 100), 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const t = trim(c, w / 2, h);
  return { name: `deco-${def.id}`, canvas: t.canvas, ax: t.ax, ay: t.ay };
}

function paintGhostTile(): SpriteDef {
  const c = makeCanvas(32, 16);
  const ctx = ctxOf(c);
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(32, 8);
  ctx.lineTo(16, 16);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.28;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  return { name: 'ghost-tile', canvas: c, ax: 16, ay: 8 };
}

function paintArrow(): SpriteDef {
  const c = makeCanvas(24, 24);
  const ctx = ctxOf(c);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(12, 22);
  ctx.lineTo(3, 11);
  ctx.lineTo(8, 11);
  ctx.lineTo(8, 2);
  ctx.lineTo(16, 2);
  ctx.lineTo(16, 11);
  ctx.lineTo(21, 11);
  ctx.closePath();
  ctx.fill();
  return { name: 'arrow', canvas: c, ax: 12, ay: 12 };
}

function paintPlaque(): SpriteDef {
  const c = makeCanvas(36, 12);
  const ctx = ctxOf(c);
  ctx.fillStyle = '#F2EDE4';
  ctx.fillRect(1, 1, 34, 10);
  ctx.strokeStyle = '#2B2A28';
  ctx.lineWidth = 1;
  ctx.strokeRect(1, 1, 34, 10);
  return { name: 'plaque', canvas: c, ax: 18, ay: 6 };
}

/** 生成全部精灵（含 tile / building / actor / shadow / white） */
export function buildSprites(): SpriteDef[] {
  const out: SpriteDef[] = [];
  for (let i = 0; i < TILE_VARIANTS; i += 1) out.push(paintTile(i));
  for (let i = 0; i < BUILDING_VARIANTS.length; i += 1) out.push(paintBuilding(i));
  for (const def of BUILDING_MANIFEST) {
    out.push(paintManifestBuilding(def, 0));
    out.push(paintManifestBuilding(def, 1));
  }
  // 桥单独一条 manifest：两面精灵同样要预出，否则建造后可引用到不存在的 key
  out.push(paintManifestBuilding(BRIDGE_DEF, 0));
  out.push(paintManifestBuilding(BRIDGE_DEF, 1));
  for (const def of DECOR_MANIFEST) out.push(paintDecorSprite(def));
  out.push(paintGhostTile());
  out.push(paintArrow());
  out.push(paintPlaque());
  for (let i = 0; i < ACTOR_LAYERS.length; i += 1) out.push(paintActorLayer(ACTOR_LAYERS[i]));
  out.push(paintShadow());
  out.push(paintWhite());
  return out;
}

/** 三态天空渐变 + 纯白贴图（背景与全屏滤镜用） */
const SKY_W = 288;
const SKY_H = 576;

interface SkyTone {
  far: number;
  near: number;
  tree: number;
  water: number;
  bank: number;
  mist: number;
  sun: number;
}

function skyTone(key: TimeOfDay): SkyTone {
  if (key === 'dawn') {
    return {
      far: 0x6d5a63,
      near: 0x493d46,
      tree: 0x392f36,
      water: 0xc59a80,
      bank: 0x4a4038,
      mist: 0xf3d2b4,
      sun: 0xffc06a,
    };
  }
  if (key === 'night') {
    return {
      far: 0x101b2e,
      near: 0x0a1322,
      tree: 0x060d18,
      water: 0x1b2a44,
      bank: 0x0b1518,
      mist: 0x9fc2e6,
      sun: 0xdfe9ff,
    };
  }
  return {
    far: 0x7f9a88,
    near: 0x5b7a67,
    tree: 0x3f5a4a,
    water: 0x9fbcb2,
    bank: 0x4f6a4b,
    mist: 0xe8f1e4,
    sun: 0xfff3cf,
  };
}

function rgbaCss(color: number, alpha: number): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** 柔边云 / 雾团：用径向渐变代替 blur，headless 下也稳定 */
function softBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgbaCss(color, alpha));
  g.addColorStop(0.62, rgbaCss(color, alpha * 0.45));
  g.addColorStop(1, rgbaCss(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 三态天空/远景背景：不是单一渐变，而是「天空渐变 + 日/月 + 云/星 + 两层山脊 +
 * 树线 + 地平线雾 + 水面波纹 + 前景河岸 + 暗角」的可读田园远景。
 * 每个时态独立绘制，颜色全部来自 PALETTES 与 skyTone，随昼夜三态联动。
 */
function paintSky(key: TimeOfDay): HTMLCanvasElement {
  const W = SKY_W;
  const H = SKY_H;
  const c = makeCanvas(W, H);
  const ctx = ctxOf(c);
  const p = PALETTES[key];
  const tone = skyTone(key);
  // 地平线偏高：z_min 时地图只占中段，远山/树线要能从地图上方露出来
  const horizon = Math.round(H * 0.33);

  // 1) 不透明底：保证任何设备/缩放下没有未绘制像素
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, hex(p.skyTop));
  base.addColorStop(0.42, hex(lerpColor(p.skyTop, p.skyBottom, 0.72)));
  base.addColorStop(0.57, hex(p.skyBottom));
  base.addColorStop(0.6, hex(lerpColor(p.skyBottom, tone.water, 0.55)));
  base.addColorStop(0.78, hex(tone.water));
  base.addColorStop(1, hex(lerpColor(tone.water, tone.bank, 0.6)));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // 2) 日 / 月与光晕
  const celestialX = key === 'dawn' ? 92 : key === 'night' ? 238 : 226;
  const celestialY = key === 'dawn' ? Math.round(H * 0.31) : key === 'night' ? 112 : 96;
  const glowR = key === 'night' ? 72 : 118;
  const glow = ctx.createRadialGradient(celestialX, celestialY, 2, celestialX, celestialY, glowR);
  glow.addColorStop(0, rgbaCss(p.glowColor, key === 'night' ? 0.28 : 0.55));
  glow.addColorStop(0.45, rgbaCss(p.glowColor, key === 'night' ? 0.1 : 0.16));
  glow.addColorStop(1, rgbaCss(p.glowColor, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(celestialX, celestialY, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = key === 'night' ? 'rgba(232,240,255,0.92)' : rgbaCss(p.glowColor, 0.88);
  ctx.beginPath();
  ctx.arc(celestialX, celestialY, key === 'night' ? 15 : 19, 0, Math.PI * 2);
  ctx.fill();
  if (key === 'night') {
    // 月面暗斑，避免读成“白天的太阳”
    ctx.fillStyle = 'rgba(150,170,205,0.28)';
    ctx.beginPath();
    ctx.arc(celestialX - 4, celestialY - 4, 4, 0, Math.PI * 2);
    ctx.arc(celestialX + 6, celestialY + 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // 星点（确定性分布，避开月亮）
    for (let i = 0; i < 110; i += 1) {
      const x = (i * 73 + 17) % W;
      const y = (i * 47 + 11) % (horizon - 56);
      if (Math.hypot(x - celestialX, y - celestialY) < 40) continue;
      const a = 0.22 + ((i * 37) % 62) / 100;
      ctx.fillStyle = `rgba(223,233,255,${a})`;
      ctx.fillRect(x, y, i % 9 === 0 ? 2 : 1.2, i % 9 === 0 ? 2 : 1.2);
    }
  }

  // 3) 云带：三种时态不同颜色与位置
  const cloudColor = key === 'night' ? tone.mist : key === 'dawn' ? 0xffd9bd : 0xffffff;
  softBlob(ctx, W * 0.18, H * 0.16, 84, 18, cloudColor, key === 'night' ? 0.08 : 0.24);
  softBlob(ctx, W * 0.74, H * 0.24, 96, 22, cloudColor, key === 'night' ? 0.07 : 0.2);
  softBlob(ctx, W * 0.46, H * 0.1, 70, 14, cloudColor, key === 'night' ? 0.06 : 0.18);
  if (key === 'dawn') {
    softBlob(ctx, W * 0.22, horizon - 52, 130, 20, 0xffcfa8, 0.2);
  }

  // 4) 两层山脊：远山偏亮、近山偏暗，底边压在地平线上
  const ridge = (baseY: number, amp: number, phase: number, color: number): void => {
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= W; x += 4) {
      const n = 0.35 + 0.65 * Math.abs(Math.sin(x * 0.018 + phase));
      const y = baseY - amp * n - amp * 0.16 * Math.sin(x * 0.07 + phase * 2);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, baseY + 6);
    ctx.lineTo(0, baseY + 6);
    ctx.closePath();
    ctx.fillStyle = hex(color);
    ctx.fill();
    if (key === 'night') {
      // 月光勾边：让夜景山脊从深色天空中分离出来
      ctx.strokeStyle = 'rgba(170,200,240,0.16)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  };
  ridge(horizon - 2, 64, 1.4, tone.far);
  ridge(horizon + 12, 38, 3.1, tone.near);

  // 5) 树线：近山脚下的三角树冠，打破山脊的平滑硬边
  ctx.fillStyle = hex(tone.tree);
  for (let x = -6; x < W + 6; x += 8) {
    const h = 7 + ((x * 29) % 11) + Math.sin(x * 0.7) * 2;
    const baseY = horizon + 22 + ((x * 13) % 4);
    ctx.beginPath();
    ctx.moveTo(x, baseY - h);
    ctx.lineTo(x + 5, baseY);
    ctx.lineTo(x - 5, baseY);
    ctx.closePath();
    ctx.fill();
  }

  // 6) 地平线雾带：山、树、水之间的软过渡
  const mist = ctx.createLinearGradient(0, horizon - 44, 0, horizon + 40);
  mist.addColorStop(0, rgbaCss(tone.mist, 0));
  mist.addColorStop(0.55, rgbaCss(tone.mist, key === 'night' ? 0.16 : 0.2));
  mist.addColorStop(1, rgbaCss(tone.mist, 0));
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizon - 44, W, 84);

  // 7) 水面：波纹 + 日/月倒影，与远景区分
  ctx.strokeStyle = rgbaCss(tone.mist, key === 'night' ? 0.16 : 0.22);
  ctx.lineWidth = 1;
  for (let y = horizon + 44; y < H * 0.82; y += 7) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const yy = y + Math.sin(x * 0.04 + y * 0.2) * 1.3;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  const refl = ctx.createLinearGradient(0, horizon + 18, 0, horizon + 132);
  refl.addColorStop(0, rgbaCss(tone.sun, key === 'night' ? 0.3 : 0.16));
  refl.addColorStop(1, rgbaCss(tone.sun, 0));
  ctx.fillStyle = refl;
  ctx.fillRect(celestialX - 16, horizon + 18, 32, 114);
  // 低处再给一段倒影，保证地图下沿之外仍能看到水面反光
  const reflLow = ctx.createLinearGradient(0, H * 0.68, 0, H * 0.84);
  reflLow.addColorStop(0, rgbaCss(tone.sun, key === 'night' ? 0.22 : 0.08));
  reflLow.addColorStop(1, rgbaCss(tone.sun, 0));
  ctx.fillStyle = reflLow;
  ctx.fillRect(celestialX - 24, H * 0.68, 48, H * 0.16);

  // 8) 前景河岸：底部深色缓坡 + 芦苇，作为地图下沿的视觉落点
  const bankTop = Math.round(H * 0.82);
  ctx.beginPath();
  ctx.moveTo(0, bankTop);
  for (let x = 0; x <= W; x += 6) {
    const yy = bankTop + Math.sin(x * 0.035 + (key === 'night' ? 2.1 : 0.6)) * 7;
    ctx.lineTo(x, yy);
  }
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = hex(tone.bank);
  ctx.fill();
  ctx.strokeStyle = rgbaCss(tone.tree, key === 'night' ? 0.5 : 0.62);
  ctx.lineWidth = 1.4;
  for (let x = 4; x < W; x += 9) {
    const baseY = bankTop + Math.sin(x * 0.035 + 0.6) * 7;
    const h = 6 + ((x * 17) % 9);
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x - 3, baseY - h * 0.6, x - 5, baseY - h);
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + 3, baseY - h * 0.5, x + 4, baseY - h * 0.9);
    ctx.stroke();
  }

  // 9) 暗角：有意压边，避免背景抢主体
  const vig = ctx.createRadialGradient(W / 2, H * 0.44, W * 0.16, W / 2, H * 0.44, W * 0.76);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, key === 'night' ? 'rgba(0,0,0,0.34)' : 'rgba(0,0,0,0.18)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  return c;
}

/** 地图外沿软雾环：白色 alpha，渲染时按昼夜 tint；覆盖半截瓦片与背景的硬边 */
function paintEdgeFog(): HTMLCanvasElement {
  const W = 384;
  const H = 192;
  const c = makeCanvas(W, H);
  const ctx = ctxOf(c);
  const halfW = W / 2;
  const halfH = H / 2;
  const diamond = (inset: number): void => {
    ctx.beginPath();
    ctx.moveTo(halfW, inset);
    ctx.lineTo(W - inset, halfH);
    ctx.lineTo(halfW, H - inset);
    ctx.lineTo(inset, halfH);
    ctx.closePath();
  };
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.shadowColor = 'rgba(255,255,255,0.65)';
  ctx.shadowBlur = 16;
  ctx.lineWidth = 26;
  diamond(10);
  ctx.stroke();
  ctx.lineWidth = 12;
  diamond(2);
  ctx.stroke();
  ctx.restore();
  // 沿菱形边缘补几团不规则雾，避免出现“描边环”
  for (let i = 0; i < 28; i += 1) {
    const t = (i / 28) * 4;
    const side = Math.floor(t);
    const u = t - side;
    let x = 0;
    let y = 0;
    if (side === 0) {
      x = halfW + halfW * u;
      y = halfH * u;
    } else if (side === 1) {
      x = W - halfW * u;
      y = halfH + halfH * u;
    } else if (side === 2) {
      x = halfW - halfW * u;
      y = H - halfH * u;
    } else {
      x = halfW * u;
      y = halfH - halfH * u;
    }
    softBlob(ctx, x, y, 16 + ((i * 7) % 12), 9 + ((i * 5) % 7), 0xffffff, 0.12);
  }
  return c;
}

/** 地图下方的软汀线/水面光晕：让 60×60 地块坐在浅滩上，而不是浮在背景上 */
function paintShore(): HTMLCanvasElement {
  const W = 384;
  const H = 192;
  const c = makeCanvas(W, H);
  const ctx = ctxOf(c);
  const g = ctx.createRadialGradient(W / 2, H / 2, 16, W / 2, H / 2, W * 0.52);
  g.addColorStop(0, 'rgba(255,255,255,0.34)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.78, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.ellipse(W / 2, H / 2, W * 0.2 * i, H * 0.22 * i, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  return c;
}

export function buildSkySet(): SkySet {
  return {
    dawn: paintSky('dawn'),
    day: paintSky('day'),
    night: paintSky('night'),
    edgeFog: paintEdgeFog(),
    shore: paintShore(),
    white: paintWhite().canvas,
  };
}

function hex(color: number): string {
  const s = color.toString(16).padStart(6, '0');
  return `#${s}`;
}
