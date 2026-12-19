import { connect } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 3);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2600);
await c.eval(`(() => { const el=[...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='图鉴'); el && el.click(); })()`);
await new Promise((r) => setTimeout(r, 700));
await c.eval(`(() => { const el=document.querySelector('.codex-card.creature-card.is-owned'); el && el.click(); })()`);
await new Promise((r) => setTimeout(r, 1200));
for (const [i, sel] of [0, 1, 2].entries()) {
  const r = await c.rect(`.codex-stage-art:nth-of-type(1)`);
}
const rects = await c.eval(
  "[...document.querySelectorAll('.codex-stage-art')].map(x=>{const r=x.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})"
);
for (let i = 0; i < rects.length; i++) {
  writeFileSync(`/tmp/codex-stage-${i}.png`, await c.shot({ ...rects[i], width: rects[i].w, height: rects[i].h }));
}
const em = await c.rect('.codex-detail-emblem');
writeFileSync('/tmp/codex-emblem.png', await c.shot({ ...em, width: em.w, height: em.h }));
console.log('rects', JSON.stringify(rects), 'emblem', JSON.stringify(em));
c.close();
