import type { ClothItem, ShopGood } from '../core/catalog';
import { drawRoomBg } from './backdrop';
import { darken, dyeHex, lighten, outlineOf, rgba } from './palette';

const SKIN = '#F2D9C4';

function prep(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = canvas.width / 100;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return ctx;
}

/** 衣柜 / 商城里的服装缩略图 */
export function drawClothIcon(
  canvas: HTMLCanvasElement,
  item: ClothItem,
  variant = 0
): void {
  const ctx = prep(canvas);
  if (!ctx) return;
  const base = dyeHex(item.palette[0], variant);
  const trim = dyeHex(item.palette[1], variant);
  const dark = dyeHex(item.palette[2], variant);
  const ink = outlineOf(base);

  if (item.slot === 'bg') {
    ctx.save();
    const scale = 100 / 720;
    ctx.scale(scale, scale);
    drawRoomBg(ctx, item.id, 0, 0);
    ctx.restore();
    ctx.strokeStyle = rgba(ink, 0.5);
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, 94, 94);
    return;
  }

  if (item.slot === 'hair') {
    // 头部与假发
    ctx.beginPath();
    ctx.arc(50, 60, 27, 0, Math.PI * 2);
    ctx.fillStyle = SKIN;
    ctx.fill();
    ctx.strokeStyle = rgba(outlineOf(SKIN), 0.7);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(21, 60);
    ctx.bezierCurveTo(17, 20, 83, 20, 79, 60);
    ctx.lineTo(72, 52);
    ctx.quadraticCurveTo(64, 40, 56, 54);
    ctx.quadraticCurveTo(48, 40, 40, 54);
    ctx.quadraticCurveTo(32, 42, 26, 54);
    ctx.closePath();
    ctx.fillStyle = base;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(30, 34);
    ctx.quadraticCurveTo(50, 26, 68, 34);
    ctx.strokeStyle = rgba(trim, 0.9);
    ctx.lineWidth = 3;
    ctx.stroke();
    if (item.id === 'hair-buns') {
      for (const x of [26, 74]) {
        ctx.beginPath();
        ctx.arc(x, 34, 11, 0, Math.PI * 2);
        ctx.fillStyle = base;
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (item.id === 'hair-pony') {
      ctx.beginPath();
      ctx.ellipse(80, 54, 9, 20, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = base;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (item.longHair) {
      ctx.beginPath();
      ctx.moveTo(25, 52);
      ctx.bezierCurveTo(16, 86, 28, 94, 34, 92);
      ctx.lineTo(40, 70);
      ctx.closePath();
      ctx.fillStyle = base;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(75, 52);
      ctx.bezierCurveTo(84, 86, 72, 94, 66, 92);
      ctx.lineTo(60, 70);
      ctx.closePath();
      ctx.fillStyle = base;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    if (item.id === 'hair-star') {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(34 + i * 16, 34, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#FFF2C4';
        ctx.fill();
      }
    }
    return;
  }

  if (item.slot === 'top') {
    ctx.beginPath();
    ctx.moveTo(32, 30);
    ctx.lineTo(42, 26);
    ctx.quadraticCurveTo(50, 34, 58, 26);
    ctx.lineTo(68, 30);
    ctx.lineTo(80, 48);
    ctx.lineTo(70, 54);
    ctx.lineTo(70, 80);
    ctx.quadraticCurveTo(50, 86, 30, 80);
    ctx.lineTo(30, 54);
    ctx.lineTo(20, 48);
    ctx.closePath();
    ctx.fillStyle = base;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    if (item.id === 'top-stripe') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(30, 36, 40, 44);
      ctx.clip();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = rgba(trim, 0.8);
        ctx.fillRect(26, 42 + i * 12, 48, 5);
      }
      ctx.restore();
    } else if (item.id === 'top-puff') {
      for (const x of [26, 74]) {
        ctx.beginPath();
        ctx.arc(x, 50, 11, 0, Math.PI * 2);
        ctx.fillStyle = trim;
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (item.id === 'top-cape') {
      ctx.beginPath();
      ctx.moveTo(30, 34);
      ctx.quadraticCurveTo(50, 44, 70, 34);
      ctx.strokeStyle = trim;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(50, 40, 4, 0, Math.PI * 2);
      ctx.fillStyle = trim;
      ctx.fill();
    } else if (item.id === 'top-gala') {
      ctx.beginPath();
      ctx.moveTo(36, 30);
      ctx.quadraticCurveTo(50, 44, 64, 30);
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3;
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(40 + i * 10, 60 + (i % 2) * 8, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#FFF2C4';
        ctx.fill();
      }
    } else if (item.id === 'top-strap') {
      ctx.beginPath();
      ctx.moveTo(38, 26);
      ctx.lineTo(36, 70);
      ctx.moveTo(62, 26);
      ctx.lineTo(64, 70);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    return;
  }

  if (item.slot === 'bottom') {
    if (item.id === 'bottom-shorts') {
      ctx.beginPath();
      ctx.moveTo(32, 42);
      ctx.lineTo(68, 42);
      ctx.lineTo(72, 70);
      ctx.lineTo(54, 70);
      ctx.lineTo(50, 58);
      ctx.lineTo(46, 70);
      ctx.lineTo(28, 70);
      ctx.closePath();
    } else if (item.id === 'bottom-pleat') {
      ctx.beginPath();
      ctx.moveTo(34, 42);
      ctx.lineTo(66, 42);
      ctx.lineTo(76, 78);
      ctx.quadraticCurveTo(50, 86, 24, 78);
      ctx.closePath();
    } else if (item.id === 'bottom-lantern') {
      ctx.beginPath();
      ctx.ellipse(38, 64, 14, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(62, 64, 14, 18, 0, 0, Math.PI * 2);
    } else {
      ctx.beginPath();
      ctx.moveTo(34, 42);
      ctx.lineTo(66, 42);
      ctx.bezierCurveTo(74, 62, 80, 82, 82, 88);
      ctx.quadraticCurveTo(50, 96, 18, 88);
      ctx.bezierCurveTo(20, 82, 26, 62, 34, 42);
      ctx.closePath();
    }
    ctx.fillStyle = base;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(34, 46);
    ctx.lineTo(66, 46);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3;
    ctx.stroke();
    return;
  }

  if (item.slot === 'neck') {
    ctx.beginPath();
    ctx.arc(50, 36, 22, Math.PI * 0.12, Math.PI * 0.88);
    ctx.strokeStyle = base;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (item.id === 'neck-bell') {
      ctx.beginPath();
      ctx.arc(50, 62, 9, 0, Math.PI * 2);
      ctx.fillStyle = trim;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (item.id === 'neck-shell') {
      ctx.beginPath();
      ctx.moveTo(50, 54);
      ctx.bezierCurveTo(60, 60, 58, 72, 50, 76);
      ctx.bezierCurveTo(42, 72, 40, 60, 50, 54);
      ctx.closePath();
      ctx.fillStyle = trim;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(50, 62, 10, Math.PI * 0.2, Math.PI * 1.4);
      ctx.strokeStyle = trim;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(56, 68, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF2C4';
      ctx.fill();
    }
    return;
  }

  // hand
  if (item.id === 'hand-moss') {
    ctx.beginPath();
    ctx.arc(50, 56, 22, 0, Math.PI * 2);
    ctx.fillStyle = base;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(50 + Math.cos(a) * 19, 56 + Math.sin(a) * 19);
      ctx.lineTo(50 + Math.cos(a) * 27, 56 + Math.sin(a) * 27);
      ctx.strokeStyle = rgba(lighten(base, 0.4), 0.8);
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  } else if (item.id === 'hand-lantern') {
    ctx.beginPath();
    ctx.ellipse(50, 58, 18, 23, 0, 0, Math.PI * 2);
    ctx.fillStyle = trim;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(50, 58, 9, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF1BE';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(50, 30);
    ctx.lineTo(50, 36);
    ctx.strokeStyle = ink;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(50, 86);
    ctx.lineTo(50, 34);
    ctx.strokeStyle = base;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 8;
    ctx.globalAlpha = 0.25;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? 15 : 6;
      const x = 50 + Math.cos(a) * rr;
      const y = 28 + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = trim;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  void dark;
}

/** 商城杂货缩略图 */
export function drawGoodIcon(canvas: HTMLCanvasElement, good: ShopGood): void {
  const ctx = prep(canvas);
  if (!ctx) return;
  if (good.category === 'food') {
    // 陶碟
    ctx.beginPath();
    ctx.ellipse(50, 74, 32, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#2B2A28', 0.12);
    ctx.fill();
    const index = good.id === 'food-berry' ? 0 : good.id === 'food-moss' ? 1 : 2;
    if (index === 0) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(50 + Math.cos(a) * 11, 56 + Math.sin(a) * 9, 9, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#B9614A' : '#D97C86';
        ctx.fill();
        ctx.strokeStyle = outlineOf('#B9614A');
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(50, 44, 5, 8, 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#6F8F6A';
      ctx.fill();
    } else if (index === 1) {
      ctx.beginPath();
      ctx.ellipse(50, 56, 22, 16, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#7E9A62';
      ctx.fill();
      ctx.strokeStyle = '#41573E';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(50 + Math.cos(a) * 14, 56 + Math.sin(a) * 10, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#A8C29C';
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(50, 34);
      ctx.lineTo(64, 56);
      ctx.lineTo(50, 76);
      ctx.lineTo(36, 56);
      ctx.closePath();
      ctx.fillStyle = '#E9D8A8';
      ctx.fill();
      ctx.strokeStyle = outlineOf('#C2A063');
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(50, 34);
      ctx.lineTo(50, 76);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    return;
  }
  if (good.category === 'toy') {
    ctx.beginPath();
    ctx.arc(50, 54, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#C79AA0';
    ctx.fill();
    ctx.strokeStyle = outlineOf('#C79AA0');
    ctx.lineWidth = 2.4;
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(50, 54, 22, 9, (i / 3) * Math.PI, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(darken('#C79AA0', 0.2), 0.7);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(72, 66);
    ctx.quadraticCurveTo(84, 76, 78, 84);
    ctx.strokeStyle = rgba('#C79AA0', 0.9);
    ctx.lineWidth = 3;
    ctx.stroke();
    return;
  }
  if (good.category === 'consumable') {
    ctx.beginPath();
    ctx.roundRect(26, 40, 48, 36, 12);
    ctx.fillStyle = '#DCEBF2';
    ctx.fill();
    ctx.strokeStyle = outlineOf('#DCEBF2');
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(40, 36, 7, 0, Math.PI * 2);
    ctx.arc(62, 30, 5, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.85);
    ctx.fill();
    ctx.strokeStyle = rgba('#8FB4C4', 0.8);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(56, 58, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#A9C8D6';
    ctx.fill();
    return;
  }
  if (good.category === 'decor') {
    ctx.beginPath();
    ctx.ellipse(50, 78, 24, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#B08A6A';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(50, 48, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#6F8F6A';
    ctx.fill();
    ctx.strokeStyle = outlineOf('#6F8F6A');
    ctx.lineWidth = 2.2;
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(40 + i * 7, 40 + (i % 2) * 8, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#D9C27C';
      ctx.fill();
    }
    return;
  }
  // dye
  ctx.beginPath();
  ctx.roundRect(36, 34, 28, 48, 8);
  ctx.fillStyle = '#C9A6D0';
  ctx.fill();
  ctx.strokeStyle = outlineOf('#7E6E96');
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(42, 24, 16, 12);
  ctx.fillStyle = '#7E6E96';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(50, 64, 10, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E8C98C';
  ctx.fill();
}
