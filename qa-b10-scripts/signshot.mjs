import { connect } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.viewport(1200, 900, 1);
await c.goto('file:///workspace/pkemmo-57czaure/qa-a2-b10/a2-b10-signoff.html', 1500);
const dim = await c.eval('({w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight})');
console.log('dim', JSON.stringify(dim));
console.log('imgs', await c.eval("[...document.images].map(i=>i.naturalWidth+'x'+i.naturalHeight)"));
await c.viewport(dim.w, dim.h, 1);
await new Promise((r) => setTimeout(r, 600));
const png = await c.send('Page.captureScreenshot', {
  format: 'png',
  captureBeyondViewport: true,
  clip: { x: 0, y: 0, width: dim.w, height: dim.h, scale: 1 },
});
writeFileSync('/tmp/signoff.png', Buffer.from(png.data, 'base64'));
console.log('ok');
c.close();
