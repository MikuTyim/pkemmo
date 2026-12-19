import { connect } from './cdp.mjs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 1);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2500);

const btns = async () =>
  c.eval("[...document.querySelectorAll('button')].map(b=>b.innerText.trim().replace(/\\n/g,'|')+' <'+b.className+'>')");
const clickRe = (re) =>
  c.eval(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => ${re}.test(x.innerText.trim()) && !x.disabled);
    if (!b) return null; b.click(); return b.innerText.trim();
  })()`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('s1 buttons', JSON.stringify(await btns()));
await c.eval("document.querySelectorAll('.species-card')[0].click()");
await wait(200);
await clickRe('/^下一步$/');
await wait(300);
await c.eval(`(() => {
  const i = document.querySelector('input.name-input');
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  set.call(i, '苔团');
  i.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await wait(300);
console.log('click name next:', await clickRe('/^下一步$/'));
await wait(400);
console.log('s3 buttons', JSON.stringify(await btns()));
console.log('click color next:', await clickRe('/^下一步$/'));
await wait(400);
console.log('s4 buttons', JSON.stringify(await btns()));
console.log('click look next:', await clickRe('/^下一步$/'));
await wait(400);
console.log('s5 buttons', JSON.stringify(await btns()));
console.log('s5 text:', (await c.eval('document.body.innerText')).replace(/\n+/g, ' / '));

for (const re of ['/契约成立/', '/确认/', '/开始/']) {
  const r = await clickRe(re);
  console.log('confirm click', re, '=>', r);
  if (r) break;
}
await wait(2000);
console.log('after text:', (await c.eval('document.body.innerText')).replace(/\n+/g, ' / ').slice(0, 300));
console.log('LS:', JSON.stringify(await c.eval('Object.keys(localStorage).map(k=>[k,localStorage.getItem(k).length])')));
console.log('SS:', JSON.stringify(await c.eval('Object.keys(sessionStorage)')));
console.log('IDB:', JSON.stringify(await c.eval('indexedDB.databases ? indexedDB.databases().then(d=>d.map(x=>x.name)) : null')));
console.log('force:', JSON.stringify(await c.eval("['CH-01','CH-21','CH-26'].map(i=>[i,window.debugForceBeast(i)])")));
console.log('stage:', await c.eval("window.debugStageView('CH-01','s2')"));
c.close();
