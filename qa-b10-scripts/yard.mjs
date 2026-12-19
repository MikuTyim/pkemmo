import { connect } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 2);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2600);
await c.eval("window.debugForceBeast('CH-21')");
await c.eval('window.debugArriveBeast()');
await new Promise((r) => setTimeout(r, 1200));
console.log('text:', (await c.eval('document.body.innerText')).replace(/\n+/g, ' / ').slice(0, 220));
console.log(
  'yard nodes:',
  await c.eval(`(() => {
    const out = [];
    for (const el of document.querySelectorAll('canvas, [class*=actor], [class*=beast], [class*=visitor]')) {
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) out.push(el.tagName + '.' + el.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + '@' + Math.round(r.x) + ',' + Math.round(r.y) + (el.tagName==='CANVAS'?' nat='+el.width+'x'+el.height:''));
    }
    return out.slice(0, 20);
  })()`)
);
writeFileSync('/tmp/home-chime-2x.png', await c.shot());
console.log('shot ok');
c.close();
