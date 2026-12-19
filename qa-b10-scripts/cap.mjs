import { connect } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = '/workspace/pkemmo-57czaure/qa-a2-b10';
const SHEET = '/tmp/sheets-b10';
mkdirSync(OUT, { recursive: true });
mkdirSync(SHEET, { recursive: true });

const GAME = 'http://127.0.0.1:8811/index.html?debug=1';
const VPS = [
  [360, 800],
  [390, 844],
  [430, 932],
];
const REPS = [
  { id: 'CH-01', fam: 'bud', name: '绒芽' },
  { id: 'CH-06', fam: 'crystal', name: '棱晶' },
  { id: 'CH-11', fam: 'tide', name: '潮泡' },
  { id: 'CH-18', fam: 'ember', name: '焰穗' },
  { id: 'CH-21', fam: 'chime', name: '铃羽' },
  { id: 'CH-26', fam: 'gloomcap', name: '夜蕈' },
];
const STAGES = ['s1', 's2', 's3'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 浏览器级连接（建/关标签页） ----------
const bv = await (await fetch('http://127.0.0.1:9222/json/version')).json();
const bws = new WebSocket(bv.webSocketDebuggerUrl);
await new Promise((r) => (bws.onopen = r));
let bid = 0;
const bsend = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const mid = ++bid;
    const on = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id === mid) {
        bws.removeEventListener('message', on);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      }
    };
    bws.addEventListener('message', on);
    bws.send(JSON.stringify({ id: mid, method, params, sessionId }));
  });

async function sheetShot(html, out, w) {
  const url = 'file://' + html;
  const { targetId } = await bsend('Target.createTarget', { url });
  const { sessionId } = await bsend('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => bsend(m, p, sessionId);
  await s('Page.enable');
  await s('Runtime.enable');
  await sleep(600);
  for (let i = 0; i < 40; i++) {
    const done = await s('Runtime.evaluate', {
      expression: "document.readyState==='complete' && [...document.images].every(i=>i.complete)",
      returnByValue: true,
    });
    if (done.result?.value) break;
    await sleep(150);
  }
  const dim = await s('Runtime.evaluate', {
    expression: '({w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight})',
    returnByValue: true,
  });
  const { w: W, h: H } = dim.result.value;
  await s('Emulation.setDeviceMetricsOverride', {
    width: W,
    height: H,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(300);
  const png = await s('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: W, height: H, scale: 1 },
  });
  writeFileSync(out, Buffer.from(png.data, 'base64'));
  await bsend('Target.closeTarget', { targetId });
  return { W, H };
}

// ---------- 主页面 ----------
const c = await connect();
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.send('Log.enable');
await c.viewport(390, 844, 1);
await c.goto(GAME, 2600);
const bootOk = await c.eval("!!window.__pkemmo && !!document.querySelector('.page-daily, .app')");
if (!bootOk) throw new Error('游戏未进入主页');

const log = { errors: [], phase: 'start', rects: {}, shots: [] };
c.events.length = 0;

const closeStage = () => c.eval('window.debugStageClose()');

// ---------- 1. debugForceBeast 控制台校验 ----------
const forceProbe = {};
for (const id of ['CH-01', 'CH-06', 'CH-11', 'CH-18', 'CH-21', 'CH-26', 'CH-04', 'CH-14']) {
  forceProbe[id] = await c.eval(`String(window.debugForceBeast(${JSON.stringify(id)}))`);
}
await c.eval('window.debugForceBeast(null)');

// 越时段注入取证：CH-21（dawn/day）与 CH-26（dusk/night）
const periodProbe = {};
for (const id of ['CH-21', 'CH-26']) {
  await c.eval(`window.debugForceBeast(${JSON.stringify(id)})`);
  await c.eval('window.debugArriveBeast()');
  await sleep(600);
  periodProbe[id] = await c.eval(`(() => {
    const st = window.__pkemmo.state();
    const v = st?.visitor?.id ?? st?.beast?.id ?? null;
    const txt = document.body.innerText.match(/(\\S+族)\\n?(\\S+)\\n?喜欢/);
    return { visitorId: v, title: document.querySelector('.beast-title, .visitor-name')?.innerText ?? null, hit: txt ? txt[0].replace(/\\n/g,'/') : null };
  })()`);
  await sleep(200);
}
await c.eval('window.debugForceBeast(null)');

// ---------- 2. A2-A-02：每档 6 张单体 ----------
for (const [w, h] of VPS) {
  await c.viewport(w, h, 1);
  await sleep(500);
  const files = [];
  for (const r of REPS) {
    const ok = await c.eval(`window.debugStageView(${JSON.stringify(r.id)},'s2')`);
    if (!ok) throw new Error(`stageView 失败 ${r.id}`);
    await sleep(950);
    const rect = await c.rect('.codex-stageview-card');
    const art = await c.rect('.codex-stageview-art');
    const emblem = await c.rect('.codex-stageview-emblem');
    const plate = await c.rect('.codex-nameplate');
    const file = `a2-g4-family-${w}-${r.fam}-${r.id}.png`;
    const png = await c.shot({ x: rect.x, y: rect.y, width: rect.w, height: rect.h });
    writeFileSync(join(OUT, file), png);
    files.push({ ...r, file, rect, art, emblem, plate, stage: 's2' });
    log.shots.push(file);
    await closeStage();
    await sleep(150);
  }
  log.rects[w] = files;
}

// ---------- 3. A2-A-03：18 冠 + 6 名牌（@2x 1:1） ----------
await c.viewport(390, 844, 2);
await sleep(600);
const crowns = [];
const plates = [];
for (const r of REPS) {
  for (const st of STAGES) {
    await c.eval(`window.debugStageView(${JSON.stringify(r.id)},${JSON.stringify(st)})`);
    await sleep(950);
    const art = await c.rect('.codex-stageview-art');
    const file = `a2-g4-crown-${r.fam}-${st}.png`;
    writeFileSync(join(OUT, file), await c.shot({ x: art.x, y: art.y, width: art.w, height: art.h }));
    crowns.push({ fam: r.fam, id: r.id, stage: st, file, rect: art });
    log.shots.push(file);
    if (st === 's2') {
      const p = await c.rect('.codex-nameplate');
      const pf = `a2-g4-plate-${r.fam}.png`;
      writeFileSync(join(OUT, pf), await c.shot({ x: p.x, y: p.y, width: p.w, height: p.h }));
      plates.push({ fam: r.fam, file: pf, rect: p });
      log.shots.push(pf);
    }
    await closeStage();
    await sleep(150);
  }
}

// ---------- 4. 拼图 ----------
const famOrder = REPS;
for (const [w] of VPS) {
  const items = log.rects[w];
  const cw = Math.round(items[0].rect.w);
  const ch = Math.round(items[0].rect.h);
  const gap = 16;
  const pad = 22;
  const W = cw * 6 + gap * 5 + pad * 2;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;background:#f4f1ea;font-family:"Noto Sans CJK SC","Source Han Sans SC",sans-serif;color:#2b2b2b}
  .wrap{padding:${pad}px;width:${W - pad * 2}px}
  h1{font-size:20px;margin:0 0 4px}
  .sub{font-size:12px;color:#666;margin-bottom:14px}
  .row{display:flex;gap:${gap}px;align-items:flex-start}
  .cell{width:${cw}px}
  .cell img{display:block;width:${cw}px;height:${ch}px;border:1px solid #cfc7b6;border-radius:6px;background:#fff}
  .cap{font-size:13px;margin-top:6px;line-height:1.6}
  .cap b{font-size:14px}
  .note{font-size:11px;color:#777;margin-top:10px}
  </style></head><body><div class="wrap">
  <h1>A2-A-02 · 六族第一眼可指认 · ${w}×${{
    '360': 800,
    '390': 844,
    '430': 932,
  }[w]}</h1>
  <div class="sub">dev a2-b10（ec903001…656d5028）· debugStageView(id,'s2') · 固定顺序 bud→crystal→tide→ember→chime→gloomcap</div>
  <div class="row">${items
    .map(
      (it, i) => `<div class="cell"><img src="file://${join(OUT, it.file)}"><div class="cap"><b>${i + 1}. ${it.fam}</b><br>${it.name} · ${it.id} · s2</div></div>`
    )
    .join('')}</div>
  <div class="note">院内 BeastState.current 为单槽，六族同屏不成立；本图由 6 次 debugStageView 单体图按固定顺序拼接，原图随包归档并登记 SHA-256。</div>
  </div></body></html>`;
  const hp = join(SHEET, `family-${w}.html`);
  writeFileSync(hp, html);
  const dim = await sheetShot(hp, join(OUT, `a2-g4-family-${w}.png`), W);
  log.shots.push(`a2-g4-family-${w}.png`);
  log[`composite${w}`] = dim;
}

{
  const cw = 300;
  const chh = 390;
  const pw = 320;
  const ph = 88;
  const gap = 14;
  const pad = 20;
  const W = cw * 6 + gap * 5 + pad * 2;
  const cell = (f) => {
    const rows = STAGES.map((st) => {
      const it = crowns.find((x) => x.fam === f.fam && x.stage === st);
      return `<div class="cc"><img src="file://${join(OUT, it.file)}"><div class="cl">${f.fam} · ${st}</div></div>`;
    }).join('');
    const pl = plates.find((x) => x.fam === f.fam);
    return `<div class="col">${rows}<div class="cc plate"><img src="file://${join(OUT, pl.file)}"><div class="cl">名牌 · ${f.fam}</div></div></div>`;
  };
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;background:#f4f1ea;font-family:"Noto Sans CJK SC","Source Han Sans SC",sans-serif;color:#2b2b2b}
  .wrap{padding:${pad}px;width:${W - pad * 2}px}
  h1{font-size:20px;margin:0 0 4px}
  .sub{font-size:12px;color:#666;margin-bottom:12px}
  .row{display:flex;gap:${gap}px}
  .col{width:${cw}px}
  .cc{margin-bottom:10px}
  .cc img{display:block;width:${cw}px;height:${chh}px;border:1px solid #cfc7b6;border-radius:6px;background:#fff}
  .cc.plate img{width:${pw}px;height:${ph}px;margin-top:6px;background:#fbf8f1}
  .cl{font-size:12px;color:#444;margin-top:4px}
  .note{font-size:11px;color:#777;margin-top:6px}
  </style></head><body><div class="wrap">
  <h1>A2-A-03 · 族冠 18（6 族×3 体型）＋ 名牌 6 · 叠图对照</h1>
  <div class="sub">dev a2-b10 · 390×844 @2x 1:1 取图 · 族冠按 manifest 挂点不缩放 · 名牌九宫 slice=[28,28,20,20]</div>
  <div class="row">${famOrder.map(cell).join('')}</div>
  <div class="note">判读四项：眼线是否被遮、嘴是否被遮、冠座与颅顶接触 0–8px、是否悬浮；名牌看端饰是否对应族别、是否压脸/越界。</div>
  </div></body></html>`;
  const hp = join(SHEET, 'overlay.html');
  writeFileSync(hp, html);
  log.overlayDim = await sheetShot(hp, join(OUT, 'a2-g4-overlay.png'), W);
  log.shots.push('a2-g4-overlay.png');
}

// ---------- 5. 运行期错误 ----------
log.errors = c.events
  .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error'))
  .map((e) => (e.params?.exceptionDetails?.text || e.params?.entry?.text || '').slice(0, 200));
log.forceProbe = forceProbe;
log.periodProbe = periodProbe;
writeFileSync(join(OUT, '_capture-log.json'), JSON.stringify(log, null, 2));
console.log(JSON.stringify({ forceProbe, periodProbe, errors: log.errors.length, shots: log.shots.length }, null, 2));
c.close();
bws.close();
