import { connect } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 1);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2500);
console.log('bg text:', (await c.eval('document.body.innerText')).replace(/\n+/g, ' / ').slice(0, 80));
console.log('stage:', await c.eval("window.debugStageView('CH-21','s2')"));
await new Promise((r) => setTimeout(r, 900));
console.log(
  'card tree:',
  await c.eval(`(() => {
    const root = document.querySelector('.codex-stageview');
    if (!root) return null;
    const walk = (el, d) => [...el.children].map(ch => {
      const r = ch.getBoundingClientRect();
      const cs = getComputedStyle(ch);
      return ' '.repeat(d*2) + ch.tagName + '.' + ch.className + ' [' + Math.round(r.width) + 'x' + Math.round(r.height) + ' @' + Math.round(r.x) + ',' + Math.round(r.y) + '] fs=' + cs.fontSize + (ch.tagName === 'CANVAS' ? ' nat=' + ch.width + 'x' + ch.height : '') + '\\n' + walk(ch, d+1);
    }).join('');
    return walk(root, 0);
  })()`)
);
console.log('overlay rect:', JSON.stringify(await c.rect('.codex-stageview')));
console.log('card rect:', JSON.stringify(await c.rect('.codex-stageview-card')));
console.log('art rect:', JSON.stringify(await c.rect('.codex-stageview-art')));
writeFileSync('/tmp/sv-390.png', await c.shot());
c.close();
