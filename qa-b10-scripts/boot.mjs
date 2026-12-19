import { connect } from './cdp.mjs';

const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 1);
await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2500);

const click = (text) =>
  c.eval(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === ${JSON.stringify(text)} && !x.disabled && !x.classList.contains('is-disabled'));
    if (!b) return false; b.click(); return true;
  })()`);
const txt = async () => (await c.eval('document.body.innerText')).replace(/\n+/g, ' / ').slice(0, 260);

console.log('boot text:', await txt());
await c.eval("document.querySelectorAll('.species-card')[0].click()");
await click('下一步');
await new Promise((r) => setTimeout(r, 300));

// 取名
await c.eval(`(() => {
  const i = document.querySelector('input.name-input');
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  set.call(i, '苔团');
  i.dispatchEvent(new Event('input', { bubbles: true }));
  i.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
await new Promise((r) => setTimeout(r, 300));
console.log('after name:', await txt());
console.log('next ok:', await click('下一步'));
await new Promise((r) => setTimeout(r, 400));
console.log('step3:', await txt());
console.log('palette nodes:', await c.eval("document.querySelectorAll('[class*=palette]').length"));

// 主色：点第一个可选项
await c.eval(`(() => {
  const el = document.querySelector('.swatch, .palette-item, .color-item, [data-palette]');
  if (el) el.click();
  return el ? el.className : null;
})()`);
await new Promise((r) => setTimeout(r, 200));
console.log('next3:', await click('下一步'));
await new Promise((r) => setTimeout(r, 400));
console.log('step4:', await txt());
await c.eval(`(() => {
  const el = document.querySelector('.swatch, .palette-item, .color-item, [data-palette], .appearance-item');
  if (el) el.click();
  return el ? el.className : null;
})()`);
await new Promise((r) => setTimeout(r, 200));
for (const label of ['契约成立', '确认契约', '下一步', '完成', '开始']) {
  if (await click(label)) {
    console.log('clicked', label);
    break;
  }
}
await new Promise((r) => setTimeout(r, 1500));
console.log('after create:', await txt());
console.log('LS keys:', JSON.stringify(await c.eval('Object.keys(localStorage)')));
console.log('ready pkemmo:', await c.eval('!!window.__pkemmo'));
console.log('force:', JSON.stringify(await c.eval("['CH-01','CH-21','CH-26'].map(i=>[i,window.debugForceBeast(i)])")));
console.log('stage:', await c.eval("window.debugStageView('CH-01','s2')"));
c.close();
