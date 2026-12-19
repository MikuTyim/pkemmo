import { connect } from './cdp.mjs';

const URL = 'http://127.0.0.1:8811/index.html?debug=1';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(390, 844, 1);
await c.goto(URL, 2500);

console.log('ready:', await c.eval('!!window.__pkemmo'));
console.log('title:', await c.eval('document.title'));
console.log('has debugStageView:', await c.eval("typeof window.debugStageView"));
console.log('body text len:', await c.eval('document.body.innerText.length'));

const ids = ['CH-01', 'CH-06', 'CH-11', 'CH-18', 'CH-21', 'CH-26', 'CH-04', 'CH-14'];
const force = await c.eval(`(${JSON.stringify(ids)}).map(i => [i, window.debugForceBeast(i)])`);
console.log('debugForceBeast:', JSON.stringify(force));
console.log('reset force:', await c.eval('window.debugForceBeast(null)'));

const sv = await c.eval("window.debugStageView('CH-01','s2')");
console.log('stageView CH-01 s2:', sv, JSON.stringify(await c.eval('window.__pkemmo.stageState()')));
await new Promise((r) => setTimeout(r, 900));
console.log('card rect:', JSON.stringify(await c.rect('.codex-stageview-card')));
console.log('art rect:', JSON.stringify(await c.rect('.codex-stageview-art')));
console.log('emblem rect:', JSON.stringify(await c.rect('.codex-stageview-emblem')));
console.log('nameplate nodes:', await c.eval("document.querySelectorAll('.codex-stageview-card canvas, .codex-stageview-card .nameplate, .codex-stageview-card [class*=plate]').length"));
console.log(
  'card inner classes:',
  await c.eval("[...document.querySelector('.codex-stageview-card').querySelectorAll('*')].map(e=>e.tagName+'.'+e.className).join(' | ')")
);
const errs = await c.eval(`window.__errs ? window.__errs.slice(-5) : null`);
console.log('errs:', JSON.stringify(errs));

// 控制台错误收集
const logs = c.events.filter((e) => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded');
console.log('runtime exceptions:', logs.length);

const shot = await c.shot();
import { writeFileSync } from 'node:fs';
writeFileSync('/tmp/probe-390.png', shot);
console.log('shot bytes', shot.length);
c.close();
