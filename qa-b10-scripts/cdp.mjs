// 最小 CDP 客户端（Node 22 内置 WebSocket）
export async function connect(url = 'http://127.0.0.1:9222') {
  const list = await (await fetch(`${url}/json/list`)).json();
  let target = list.find((t) => t.type === 'page');
  if (!target) {
    const b = await (await fetch(`${url}/json/version`)).json();
    const ws = new WebSocket(b.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const mid = ++id;
        const onMsg = (ev) => {
          const m = JSON.parse(ev.data);
          if (m.id === mid) {
            ws.removeEventListener('message', onMsg);
            m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m.result);
          }
        };
        ws.addEventListener('message', onMsg);
        ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
      });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const att = await send('Target.attachToTarget', { targetId, flatten: true });
    target = { webSocketDebuggerUrl: b.webSocketDebuggerUrl };
    return make(ws, send, att.sessionId);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const mid = ++id;
      const onMsg = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id === mid) {
          ws.removeEventListener('message', onMsg);
          m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m.result);
        }
      };
      ws.addEventListener('message', onMsg);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  return make(ws, send);
}

function make(ws, send, sessionId) {
  const s = (m, p) => send(m, p, sessionId);
  const events = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method) events.push(m);
  });
  return {
    ws,
    send: s,
    events,
    close: () => ws.close(),
    async eval(expr, awaitPromise = true) {
      const r = await s('Runtime.evaluate', {
        expression: expr,
        returnByValue: true,
        awaitPromise,
        userGesture: true,
      });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
      return r.result?.value;
    },
    async goto(url, waitMs = 1200) {
      await s('Page.enable');
      await s('Page.navigate', { url });
      await new Promise((r) => setTimeout(r, waitMs));
    },
    async viewport(width, height, dsf = 1) {
      await s('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: dsf,
        mobile: true,
        screenWidth: width,
        screenHeight: height,
      });
    },
    async shot(clip) {
      const r = await s('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
        ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
      });
      return Buffer.from(r.data, 'base64');
    },
    async rect(selector) {
      return this.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      })()`);
    },
    async waitFor(expr, timeout = 15000) {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) {
        try {
          if (await this.eval(expr)) return true;
        } catch {}
        await new Promise((r) => setTimeout(r, 250));
      }
      return false;
    },
  };
}
