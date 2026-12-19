import { connect } from './cdp.mjs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 1);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2000);
console.log(
  'buttons:',
  JSON.stringify(
    await c.eval("[...document.querySelectorAll('button')].map(b=>({t:b.innerText.trim(), c:b.className, d:b.disabled}))")
  )
);
c.close();
