// 程序化占位精灵：无任何外部素材，全部用 Canvas 2D 现绘。
// 两条渲染路径共用同一份像素，保证基准对比只差渲染方式、不差资产。

import { BUILDING_VARIANTS, TILE_VARIANTS } from '../core/scene.ts';
import { ACTOR_LAYERS, ACTOR_FRAME_H, ACTOR_FRAME_W, type ActorLayerSpec } from '../core/actorGeometry.ts';
import { PALETTES } from '../core/palette.ts';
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

/** 生成全部精灵（含 tile / building / actor / shadow / white） */
export function buildSprites(): SpriteDef[] {
  const out: SpriteDef[] = [];
  for (let i = 0; i < TILE_VARIANTS; i += 1) out.push(paintTile(i));
  for (let i = 0; i < BUILDING_VARIANTS.length; i += 1) out.push(paintBuilding(i));
  for (let i = 0; i < ACTOR_LAYERS.length; i += 1) out.push(paintActorLayer(ACTOR_LAYERS[i]));
  out.push(paintShadow());
  out.push(paintWhite());
  return out;
}

/** 三态天空渐变 + 纯白贴图（背景与全屏滤镜用） */
export function buildSkySet(): SkySet {
  const make = (top: number, bottom: number): HTMLCanvasElement => {
    const c = makeCanvas(64, 512);
    const ctx = ctxOf(c);
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, hex(top));
    g.addColorStop(0.62, hex(top));
    g.addColorStop(1, hex(bottom));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 512);
    // 地平线附近的一点雾感
    const fog = ctx.createLinearGradient(0, 340, 0, 512);
    fog.addColorStop(0, 'rgba(255,255,255,0)');
    fog.addColorStop(1, 'rgba(255,255,255,0.10)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 340, 64, 172);
    return c;
  };
  return {
    dawn: make(PALETTES.dawn.skyTop, PALETTES.dawn.skyBottom),
    day: make(PALETTES.day.skyTop, PALETTES.day.skyBottom),
    night: make(PALETTES.night.skyTop, PALETTES.night.skyBottom),
    white: paintWhite().canvas,
  };
}

function hex(color: number): string {
  const s = color.toString(16).padStart(6, '0');
  return `#${s}`;
}
