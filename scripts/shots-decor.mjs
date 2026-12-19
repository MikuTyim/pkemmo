#!/usr/bin/env node
/**
 * A-1 批次 4 布置页：三档截图 + 拖入/旋转/撤销/保存 + 刷新后存档验证。
 * 用法：pnpm build && npx vite preview --port 5180（另开终端），再 node scripts/shots-decor.mjs
 * 产物：docs/v3/a1b4-decor-<width>.png、a1b4-decor-reload-<width>.png、a1b4-decor-state.json
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSave } from '../src/core/save.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/v3');
const ORIGIN = 'http://localhost:5180';
const PORT = 9334;
const CHROME = '/opt/google/chrome/chrome';
const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

mkdirSync(OUT, { recursive: true });

const save = newSave({
  name: '苔团',
  species: 'bud',
  colorIndex: 0,
  appearance: { crown: 0, back: 0, pattern: 0, eyes: 0, seed: 20261219 },
  stats: { vigor: 10, wit: 10, bond: 20 },
  now: Date.now(),
});
save.homestead.owned = ['FU-01', 'FU-10', 'FU-06', 'FU-02'];

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/a1b4-chrome-shots',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function waitEndpoint() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return;
    } catch {
      // 还没起来
    }
    await sleep(120);
  }
  throw new Error('chromium 调试端口未就绪');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (!msg.id) return;
      const task = this.pending.get(msg.id);
      if (!task) return;
      this.pending.delete(msg.id);
      if (msg.error) task.reject(new Error(msg.error.message));
      else task.resolve(msg.result);
    });
  }

  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((resolvePromise, reject) => {
      this.pending.set(id, { resolve: resolvePromise, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function main() {
  await waitEndpoint();
  const created = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(ORIGIN)}`, {
    method: 'PUT',
  });
  const target = await created.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    ws.addEventListener('open', done);
    ws.addEventListener('error', fail);
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const evaluate = async (expression) => {
    const result = await cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text ?? 'evaluate 失败');
    }
    return result.result?.value;
  };

  const shot = async (name) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(resolve(OUT, name), Buffer.from(data, 'base64'));
  };

  const point = async (selector, index = null) => {
    const expr =
      index === null
        ? `(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`
        : `(()=>{const el=document.querySelectorAll(${JSON.stringify(
            selector
          )})[${index}];if(!el)return null;const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`;
    const pos = await evaluate(expr);
    if (!pos) throw new Error(`找不到 ${selector}[${index ?? ''}]`);
    return pos;
  };

  const dragTo = async (selector, cellIndex) => {
    await evaluate(
      `(()=>{const el=document.querySelector(${JSON.stringify(
        selector
      )});if(el)el.scrollIntoView({block:'nearest',inline:'center'});return true;})()`
    );
    await sleep(120);
    const from = await point(selector);
    const to = await point('.decor-cell', cellIndex);
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: from.x,
      y: from.y,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    });
    for (let step = 1; step <= 6; step += 1) {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: from.x + ((to.x - from.x) * step) / 6,
        y: from.y + ((to.y - from.y) * step) / 6,
        button: 'left',
        buttons: 1,
      });
      await sleep(24);
    }
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: to.x,
      y: to.y,
      button: 'left',
      buttons: 0,
      clickCount: 1,
    });
    await sleep(180);
  };

  const clickCell = async (index) => {
    await evaluate(
      `(()=>{const el=document.querySelectorAll('.decor-cell')[${index}];if(el)el.click();return !!el;})()`
    );
    await sleep(120);
  };

  const click = async (selector) => {
    const pos = await point(selector);
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: pos.x,
      y: pos.y,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: pos.x,
      y: pos.y,
      button: 'left',
      buttons: 0,
      clickCount: 1,
    });
    await sleep(140);
  };

  const count = () =>
    evaluate(`Number((document.querySelector('.decor-count')?.textContent||'0/36').split('/')[0])`);

  const failures = [];
  const check = (name, ok, detail) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
    if (!ok) failures.push(name);
  };

  let seedScript = null;
  for (const viewport of VIEWPORTS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 2,
      mobile: true,
    });
    if (seedScript) {
      await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seedScript });
    }
    const added = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{localStorage.setItem('qishou.save.v3', ${JSON.stringify(
        JSON.stringify(save)
      )});}catch(e){}`,
    });
    seedScript = added.identifier;
    await cdp.send('Page.navigate', { url: `${ORIGIN}/#yard` });
    await cdp.send('Page.reload');
    await sleep(1800);
    // 收起首日引导，截图聚焦布置页本身
    await evaluate(
      `(()=>{const skip=document.querySelector('.guide-actions .btn-ghost');if(skip)skip.click();return true;})()`
    );
    await sleep(260);

    await click('.yard-decor');
    await sleep(420);
    const empty = await count();
    check(`${viewport.width} 进入布置页且草稿为空`, empty === 0, `count=${empty}`);

    const readPanel = () =>
      evaluate(`(()=>{
        const root=document.querySelector('.decor-tags');
        if(!root)return null;
        return {
          text:root.textContent||'',
          tags:[...root.querySelectorAll('.decor-tag')].map(el=>({tag:el.dataset.tag||'',level:el.dataset.level||''})),
          candidates:[...root.querySelectorAll('.decor-candidate')].map(el=>el.textContent||'')
        };
      })()`);
    const emptyPanel = await readPanel();
    check(
      `${viewport.width} 气质面板六标签未亮 + 候选 3 只`,
      !!emptyPanel &&
        emptyPanel.tags.length === 6 &&
        emptyPanel.tags.every((item) => item.level === '0') &&
        emptyPanel.candidates.length === 3 &&
        emptyPanel.candidates.every((text) => text.includes('·')) &&
        !/[0-9]/.test(emptyPanel.text),
      JSON.stringify(emptyPanel)
    );

    // 拖入 1×1、1×1、2×2 三件（分列左右，避开契兽）
    await dragTo('[data-furniture="FU-01"]', 0);
    await dragTo('[data-furniture="FU-10"]', 11);
    await dragTo('[data-furniture="FU-06"]', 18);
    const total = await count();
    check(`${viewport.width} 拖入三件`, total === 3, `count=${total}`);

    const placedPanel = await readPanel();
    const levelOf = (tag) => placedPanel?.tags.find((item) => item.tag === tag)?.level;
    check(
      `${viewport.width} 摆放后面板刷新（1–2 微亮）`,
      levelOf('flower') === '1' && levelOf('warm') === '1' && levelOf('sun') === '0',
      `花香=${levelOf('flower')} 温暖=${levelOf('warm')} 向阳=${levelOf('sun')}`
    );

    // 同格冲突：把 FU-02 拖到已占用的 0,0
    await dragTo('[data-furniture="FU-02"]', 0);
    const afterConflict = await count();
    const toast = await evaluate(`document.querySelector('.toast')?.textContent ?? ''`);
    check(
      `${viewport.width} 同格冲突拦截`,
      afterConflict === 3 && toast.length > 0,
      `count=${afterConflict} toast=${toast}`
    );

    // 2×2 越界：FU-06 拖到右下角 5,5
    await dragTo('[data-furniture="FU-06"]', 35);
    const afterBounds = await count();
    check(`${viewport.width} 2×2 越界拦截`, afterBounds === 3, `count=${afterBounds}`);

    // 选中 2×2（点其左上格 0,3），旋转 90°
    await clickCell(18);
    await evaluate(`document.querySelectorAll('.decor-tools button')[1]?.click()`);
    await sleep(120);

    // 撤销：先放第四件再撤回
    await dragTo('[data-furniture="FU-01"]', 5);
    const beforeUndo = await count();
    await evaluate(`document.querySelectorAll('.decor-tools button')[0]?.click()`);
    await sleep(120);
    const afterUndo = await count();
    check(
      `${viewport.width} 撤销回到三件`,
      beforeUndo === 4 && afterUndo === 3,
      `${beforeUndo}→${afterUndo}`
    );

    await sleep(2600);
    await shot(`a1b4-decor-${viewport.width}.png`);

    // 保存
    await click('.decor-tools .btn-primary');
    await sleep(260);
    const saved = await evaluate(`(()=>{
      try{
        const raw=JSON.parse(localStorage.getItem('qishou.save.v3'));
        return {ver:raw.homestead.ver, placed:raw.homestead.placed.map(p=>[p.cx,p.cy,p.rot])};
      }catch(e){return {error:String(e)};}
    })()`);
    check(
      `${viewport.width} 保存写回 ver=2 与格坐标`,
      saved?.ver === 2 && saved.placed?.length === 3,
      JSON.stringify(saved)
    );
    check(
      `${viewport.width} 2×2 旋转 90°`,
      Array.isArray(saved?.placed) && saved.placed.some((row) => row[0] === 0 && row[1] === 3 && row[2] === 90),
      JSON.stringify(saved?.placed)
    );

    // 刷新验证：移除注入脚本后 reload，看存档还原
    await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seedScript });
    seedScript = null;
    await cdp.send('Page.reload');
    await sleep(1900);
    const occupied = await evaluate(
      `document.querySelectorAll('.decor-cell.is-occupied').length`
    );
    const reloadCount = await evaluate(
      `document.querySelector('.decor-count')?.textContent ?? ''`
    );
    check(
      `${viewport.width} 刷新后布置还原`,
      occupied === 6 && reloadCount === '3/36',
      `occupied=${occupied} count=${reloadCount}`
    );
    await shot(`a1b4-decor-reload-${viewport.width}.png`);

    // 三档亮度补证：已存 1 件 FU-10，再摆 2 件 → 花香 ≥3 明亮
    await dragTo('[data-furniture="FU-10"]', 2);
    await dragTo('[data-furniture="FU-10"]', 3);
    const brightPanel = await readPanel();
    const brightLevel = brightPanel?.tags.find((item) => item.tag === 'flower')?.level;
    check(
      `${viewport.width} 三件花香转明亮`,
      brightLevel === '2' && !/[0-9]/.test(brightPanel?.text ?? ''),
      `花香 level=${brightLevel}`
    );
    await shot(`a1b4-decor-bright-${viewport.width}.png`);
  }

  const state = await evaluate(`localStorage.getItem('qishou.save.v3')`);
  writeFileSync(resolve(OUT, 'a1b4-decor-state.json'), state ?? '{}');

  ws.close();
  chrome.kill('SIGTERM');
  if (failures.length > 0) throw new Error(`失败 ${failures.length} 项：${failures.join('、')}`);
  console.log(`shots: ${VIEWPORTS.length * 2} 张；交互与刷新存档验证通过`);
}

main().catch((error) => {
  chrome.kill('SIGTERM');
  console.error(error);
  process.exit(1);
});
