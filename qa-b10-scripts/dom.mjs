import { connect } from './cdp.mjs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 1);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 3000);
console.log('TEXT:', JSON.stringify(await c.eval('document.body.innerText')));
console.log(
  'BUTTONS:',
  JSON.stringify(
    await c.eval("[...document.querySelectorAll('button')].map(b=>b.className+':'+b.innerText.trim())")
  )
);
console.log('ROOT:', JSON.stringify(await c.eval("[...document.body.children].map(e=>e.tagName+'.'+e.className+'.'+e.id)")));
c.close();
