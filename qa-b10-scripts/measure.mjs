import { connect } from './cdp.mjs';
import { writeFileSync } from 'node:fs';

const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 2);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2600);

await c.eval(`(() => {
  const sizes = new Set(['86x68','93x74','96x50','94x74','100x64','92x56','99x61','106x53','94x52','94x54','105x44','112x49','96x26']);
  const orig = CanvasRenderingContext2D.prototype.drawImage;
  window.__skipCrown = false;
  CanvasRenderingContext2D.prototype.drawImage = function (img, ...rest) {
    try { if (window.__skipCrown && sizes.has(img.naturalWidth + 'x' + img.naturalHeight)) return; } catch (e) {}
    return orig.call(this, img, ...rest);
  };
  window.__snap = () => {
    const cv = document.querySelector('.codex-stageview-art');
    const ctx = cv.getContext('2d');
    window.__bodyData = ctx.getImageData(0, 0, cv.width, cv.height).data;
    return { w: cv.width, h: cv.height };
  };
  window.__cmp = () => {
    const cv = document.querySelector('.codex-stageview-art');
    const ctx = cv.getContext('2d');
    const full = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const body = window.__bodyData;
    const W = cv.width, H = cv.height;
    let x0 = 1e9, x1 = -1, y1 = -1, n = 0, overlap = 0, bodyMinY = 1e9;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x, o = i * 4;
        const fa = full[o + 3] > 8, ba = body[o + 3] > 8;
        if (fa && !ba) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y > y1) y1 = y; }
        if (fa && ba) {
          const d = Math.abs(full[o] - body[o]) + Math.abs(full[o + 1] - body[o + 1]) + Math.abs(full[o + 2] - body[o + 2]);
          if (d > 24) overlap++;
        }
        if (ba && y < bodyMinY) bodyMinY = y;
      }
    }
    const span = Math.max(1, x1 - x0);
    const cx0 = Math.round(x0 + span * 0.2), cx1 = Math.round(x1 - span * 0.2);
    const tops = [];
    for (let x = cx0; x <= cx1; x++) {
      for (let y = 0; y < H; y++) {
        if (body[(y * W + x) * 4 + 3] > 8) { tops.push(y); break; }
      }
    }
    tops.sort((p, q) => p - q);
    const headTop = tops.length ? tops[Math.floor(tops.length / 2)] : null;
    return {
      w: W, h: H, crownPixels: n, overlapPx: overlap,
      crown: n ? { x0, x1, bottom: y1, top: undefined } : null,
      bodyMinY,
      crownCenterX: n ? Math.round((x0 + x1) / 2) : null,
      offsetFromCenter: n ? Math.round((x0 + x1) / 2 - W / 2) : null,
      headTop, gap2x: headTop == null || y1 < 0 ? null : headTop - y1,
    };
  };
  return true;
})()`);

const REPS = [['CH-01','bud'],['CH-06','crystal'],['CH-11','tide'],['CH-18','ember'],['CH-21','chime'],['CH-26','gloomcap']];
const rows = [];
for (const [id, fam] of REPS) {
  for (const st of ['s1', 's2', 's3']) {
    // 素体
    await c.eval('window.__skipCrown=true; window.debugStageClose()');
    await c.eval(`window.debugStageView(${JSON.stringify(id)},${JSON.stringify(st)})`);
    await new Promise((r) => setTimeout(r, 800));
    await c.eval('window.__snap()');
    // 完整
    await c.eval('window.__skipCrown=false; window.debugStageClose()');
    await c.eval(`window.debugStageView(${JSON.stringify(id)},${JSON.stringify(st)})`);
    await new Promise((r) => setTimeout(r, 800));
    const m = await c.eval('window.__cmp()');
    rows.push({ fam, id, stage: st, ...m, gapLogical: m.gap2x == null ? null : +(m.gap2x / 2).toFixed(1) });
    await c.eval('window.debugStageClose()');
  }
}
writeFileSync('/workspace/pkemmo-57czaure/qa-a2-b10/_geometry.json', JSON.stringify(rows, null, 2));
console.log(rows.map((r) => `${r.fam}-${r.stage}: gap=${r.gapLogical}px overlap=${r.overlapPx} dx=${r.offsetFromCenter} crownPx=${r.crownPixels} bodyTop=${r.bodyMinY} headTop=${r.headTop}`).join('\n'));
c.close();
