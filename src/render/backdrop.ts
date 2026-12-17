import { INK } from '../core/constants';
import { rgba } from './palette';

interface BgTheme {
  top: string;
  mid: string;
  bottom: string;
  ink: string;
  accentA: string;
  accentB: string;
}

const THEMES: Record<string, BgTheme> = {
  'bg-moss': {
    top: '#EEF3E6',
    mid: '#DCE7D0',
    bottom: '#C3D3B8',
    ink: '#41573E',
    accentA: '#6F8F6A',
    accentB: '#A8C29C',
  },
  'bg-night': {
    top: '#1F2A44',
    mid: '#33405F',
    bottom: '#4A5877',
    ink: '#20283C',
    accentA: '#E8D9A8',
    accentB: '#879ABF',
  },
  'bg-tide': {
    top: '#D9EEEB',
    mid: '#AED6D3',
    bottom: '#7FB2B0',
    ink: '#2F5A5B',
    accentA: '#5E9A9A',
    accentB: '#D9F2EF',
  },
  'bg-flower': {
    top: '#F8EBE9',
    mid: '#EFD5D8',
    bottom: '#DDB7BE',
    ink: '#8A5D66',
    accentA: '#C79AA0',
    accentB: '#F3E2C8',
  },
};

function themeOf(bgId: string): BgTheme | null {
  return THEMES[bgId] ?? null;
}

/** 房间底图：背景槽决定整体氛围 */
export function drawRoomBg(
  ctx: CanvasRenderingContext2D,
  bgId: string,
  t: number,
  decor = 0
): void {
  const theme = themeOf(bgId);
  if (!theme) return;
  const g = ctx.createLinearGradient(0, 0, 0, 1280);
  g.addColorStop(0, theme.top);
  g.addColorStop(0.55, theme.mid);
  g.addColorStop(1, theme.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 720, 1280);

  if (bgId === 'bg-moss') {
    // 远景苔丘
    ctx.save();
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(120 + i * 180, 600 + (i % 2) * 40, 210, 110, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(i % 2 === 0 ? '#B9CDAA' : '#C9DABC', 0.6);
      ctx.fill();
    }
    // 垂下的孢子串
    for (let i = 0; i < 7; i++) {
      const x = 70 + i * 100;
      const len = 90 + (i % 3) * 50;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + 14, len * 0.5, x - 4, len);
      ctx.strokeStyle = rgba('#7C9670', 0.35);
      ctx.lineWidth = 2.4;
      ctx.stroke();
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(x + (k % 2 === 0 ? 6 : -4), len * (0.35 + k * 0.22), 4 + k, 0, Math.PI * 2);
        ctx.fillStyle = rgba('#9CB88E', 0.55);
        ctx.fill();
      }
    }
    // 地面
    ctx.beginPath();
    ctx.ellipse(360, 930, 380, 90, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#AFC8A2', 0.5);
    ctx.fill();
    ctx.restore();
  } else if (bgId === 'bg-night') {
    // 星点
    let seed = 17;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 720;
      const y = rnd() * 760;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.0015 + i));
      ctx.beginPath();
      ctx.arc(x, y, 1 + rnd() * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#F6EBCB', tw * 0.85);
      ctx.fill();
    }
    // 月
    ctx.beginPath();
    ctx.arc(566, 210, 74, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#F5E7B8', 0.9);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(596, 190, 66, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#2C3855', 0.92);
    ctx.fill();
    // 地平线
    ctx.beginPath();
    ctx.ellipse(360, 960, 420, 100, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#26314C', 0.6);
    ctx.fill();
  } else if (bgId === 'bg-tide') {
    // 光束
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(140 + i * 150, 0);
      ctx.rotate(-0.2 + i * 0.08);
      const lg = ctx.createLinearGradient(0, 0, 0, 620);
      lg.addColorStop(0, rgba('#FFFFFF', 0.32));
      lg.addColorStop(1, rgba('#FFFFFF', 0));
      ctx.fillStyle = lg;
      ctx.fillRect(-40, 0, 80, 620);
      ctx.restore();
    }
    // 波纹
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 680 + i * 70);
      for (let x = 0; x <= 720; x += 24) {
        ctx.lineTo(x, 680 + i * 70 + Math.sin(x * 0.018 + t * 0.001 + i) * 8);
      }
      ctx.strokeStyle = rgba('#4E8A8A', 0.2);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // 气泡
    for (let i = 0; i < 12; i++) {
      const x = 60 + ((i * 97) % 620);
      const y = 760 - ((t * 0.03 + i * 63) % 540);
      ctx.beginPath();
      ctx.arc(x, y, 4 + (i % 4) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = rgba('#FFFFFF', 0.5);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(360, 950, 400, 95, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#8FC0BE', 0.45);
    ctx.fill();
  } else if (bgId === 'bg-flower') {
    // 花瓣
    for (let i = 0; i < 16; i++) {
      const x = ((i * 73 + t * 0.012) % 780) - 30;
      const y = 90 + ((i * 127 + t * 0.02) % 700);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 0.001 + i);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(i % 3 === 0 ? '#FFFFFF' : '#E7B6BE', 0.55);
      ctx.fill();
      ctx.restore();
    }
    // 花丛
    for (let i = 0; i < 6; i++) {
      const x = 70 + i * 120;
      const y = 860 + (i % 2) * 40;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 18, y + Math.sin(a) * 18, 16, 11, a, 0, Math.PI * 2);
        ctx.fillStyle = rgba('#FFFFFF', 0.65);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#E8C98C', 0.9);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(360, 950, 430, 100, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#E7C9CE', 0.5);
    ctx.fill();
  }

  // 背景装饰（商城购买）
  if (decor > 0) {
    for (let i = 0; i < Math.min(6, decor); i++) {
      const x = i % 2 === 0 ? 78 + i * 18 : 650 - i * 18;
      const y = 900 - i * 12;
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 14, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#B08A6A', 0.7);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -22, 16, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#6F8F6A', 0.75);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-6, -26, 5, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#D9C27C', 0.9);
      ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.25);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 顶部柔光
  const glow = ctx.createLinearGradient(0, 0, 0, 420);
  glow.addColorStop(0, rgba('#FFFFFF', bgId === 'bg-night' ? 0.06 : 0.35));
  glow.addColorStop(1, rgba('#FFFFFF', 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 720, 420);
}
