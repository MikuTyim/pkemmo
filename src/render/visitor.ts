/**
 * 访客程序化剪影（P0 占位，等美术小像到位再替换）。
 * 只画轮廓与两只眼睛，颜色靠 CSS 控制，不引用外部素材。
 */
import { hashString, mulberry32 } from '../core/rng.ts';

export function drawVisitorSilhouette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number
): void {
  const rng = mulberry32(hashString(`visitor-art:${seed >>> 0}`));
  const cx = width / 2;
  const ground = height - 2;
  const bodyW = width * (0.52 + rng() * 0.08);
  const bodyH = height * (0.44 + rng() * 0.08);
  const headR = Math.min(width, height) * (0.19 + rng() * 0.03);

  ctx.save();
  ctx.fillStyle = 'rgba(43, 42, 40, 0.78)';

  // 尾巴
  ctx.beginPath();
  ctx.ellipse(
    cx + bodyW * 0.38,
    ground - bodyH * 0.26,
    bodyW * 0.13,
    bodyH * 0.3,
    0.6 + rng() * 0.2,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // 身体
  ctx.beginPath();
  ctx.ellipse(cx, ground - bodyH * 0.5, bodyW * 0.5, bodyH * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 耳朵
  const earOffset = headR * 0.85;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      cx + side * earOffset,
      ground - bodyH - headR * 0.55,
      headR * 0.34,
      headR * 0.72,
      side * 0.35,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // 头
  ctx.beginPath();
  ctx.arc(cx, ground - bodyH - headR * 0.15, headR, 0, Math.PI * 2);
  ctx.fill();

  // 眼睛：挖空两个小圆，保持剪影的统一感
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(cx - headR * 0.42, ground - bodyH - headR * 0.2, headR * 0.2, 0, Math.PI * 2);
  ctx.arc(cx + headR * 0.42, ground - bodyH - headR * 0.2, headR * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
