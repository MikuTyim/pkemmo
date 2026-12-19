import { connect } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 3);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2600);
// 进入图鉴
console.log(
  'tabs:',
  JSON.stringify(await c.eval("[...document.querySelectorAll('button, .tab, .nav-item')].map(e=>(e.className+'|'+e.innerText.trim()).slice(0,40)).slice(-12)"))
);
const clicked = await c.eval(`(() => {
  const el = [...document.querySelectorAll('button, [class*=tab], [class*=nav]')].find(e => e.innerText.trim() === '图鉴');
  if (!el) return false; el.click(); return true;
})()`);
console.log('clicked codex tab:', clicked);
await new Promise((r) => setTimeout(r, 700));
console.log('page:', (await c.eval('document.body.innerText')).replace(/\n+/g, ' / ').slice(0, 240));
console.log(
  'entries:',
  JSON.stringify(await c.eval("[...document.querySelectorAll('[class*=codex] [class*=card], .codex-item, .codex-card')].map(e=>e.className).slice(0,8)"))
);
const e2 = await c.eval(`(() => {
  const el = document.querySelector('.codex-grid > *, .codex-list > *, [data-beast-id]');
  if (!el) return null; el.click(); return el.className;
})()`);
console.log('entry click:', e2);
await new Promise((r) => setTimeout(r, 900));
console.log('detail:', (await c.eval('document.body.innerText')).replace(/\n+/g, ' / ').slice(0, 160));
console.log('canvases:', JSON.stringify(await c.eval("[...document.querySelectorAll('canvas')].map(x=>{const r=x.getBoundingClientRect();return x.className+' '+Math.round(r.width)+'x'+Math.round(r.height)+'@'+Math.round(r.x)+','+Math.round(r.y)+' nat='+x.width+'x'+x.height})")));
writeFileSync('/tmp/codex-390.png', await c.shot());
c.close();
