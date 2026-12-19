import { connect } from './cdp.mjs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 1);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 3000);

const state = async (tag) => {
  const t = await c.eval('document.body.innerText');
  console.log(`--- ${tag} ---\n` + t.replace(/\n+/g, ' / ').slice(0, 400));
};

console.log('LS:', JSON.stringify(await c.eval('Object.keys(localStorage).map(k=>[k,(localStorage.getItem(k)||"").length])')));
await state('init');

// 选族：绒芽族
await c.eval("document.querySelectorAll('.species-card')[0].click()");
await new Promise((r) => setTimeout(r, 300));
await state('after species');

// 下一步
await c.eval("[...document.querySelectorAll('button')].find(b=>b.innerText.includes('下一步')&&!b.classList.contains('is-disabled'))?.click()");
await new Promise((r) => setTimeout(r, 400));
await state('after next1');
console.log(
  'inputs:',
  JSON.stringify(await c.eval("[...document.querySelectorAll('input')].map(i=>i.type+':'+i.value+':'+i.className)"))
);
c.close();
