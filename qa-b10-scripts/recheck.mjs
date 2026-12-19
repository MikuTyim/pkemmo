import { connect } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
const OUT = '/workspace/pkemmo-57czaure/qa-a2-b10';
for (const [w, h] of [[360, 800], [430, 932]]) {
  await c.viewport(w, h, 2);
  await c.goto('http://127.0.0.1:8811/index.html?debug=1', 2400);
  await c.eval("window.debugStageView('CH-26','s3')");
  await new Promise((r) => setTimeout(r, 1000));
  const art = await c.rect('.codex-stageview-art');
  writeFileSync(`${OUT}/a2-g4-crown-gloomcap-s3-${w}.png`, await c.shot({ ...art, width: art.w, height: art.h }));
  console.log(w, JSON.stringify(art));
}
c.close();
