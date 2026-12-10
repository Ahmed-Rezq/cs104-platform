// Headless Chrome screenshots via CDP. Usage: node tools/shot.js <spec.json>
// spec: [{out, url, width, height, cookies:[{name,value}]}]
const { spawn } = require('node:child_process');
const fs = require('node:fs');

const PORT = 9333;
const CHROME = '/usr/bin/google-chrome';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function jsonGet(path) {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`);
  return r.json();
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method) { this.handlers.forEach(h => h(msg)); }
    };
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  once(method) { return new Promise(res => { const h = (m) => { if (m.method === method) { this.handlers = this.handlers.filter(x => x !== h); res(m.params); } }; this.handlers.push(h); }); }
}

async function main() {
  const specs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, '--disable-gpu', '--no-sandbox',
    '--hide-scrollbars', '--user-data-dir=/tmp/chrome-prof-shot',
    '--disable-dev-shm-usage', 'about:blank',
  ], { stdio: 'ignore' });

  for (let i = 0; i < 50; i++) { try { await jsonGet('/json/version'); break; } catch { await sleep(200); } }

  const version = await jsonGet('/json/version');
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const cdp = new CDP(ws);
  await cdp.send('Target.setDiscoverTargets', { discover: true });

  for (const spec of specs) {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => cdp.send(m, p, sessionId);
    await s('Page.enable');
    await s('Network.enable');
    await s('Emulation.setDeviceMetricsOverride', {
      width: spec.width || 390, height: spec.height || 844, deviceScaleFactor: spec.dpr || 2, mobile: !!spec.mobile,
    });
    for (const c of spec.cookies || []) {
      await s('Network.setCookie', { name: c.name, value: c.value, domain: 'localhost', path: '/', httpOnly: true });
    }
    const loaded = cdp.once('Page.loadEventFired');
    await s('Page.navigate', { url: spec.url });
    await loaded;
    await sleep(spec.wait || 1200);
    if (spec.eval) {
      const r = await s('Runtime.evaluate', { expression: spec.eval, returnByValue: true });
      console.log('eval', spec.out, JSON.stringify(r.result && r.result.value));
    }
    const { data } = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!spec.full });
    fs.writeFileSync(spec.out, Buffer.from(data, 'base64'));
    console.log('shot', spec.out);
    await cdp.send('Target.closeTarget', { targetId });
  }
  ws.close();
  chrome.kill('SIGKILL');
}

main().catch(e => { console.error(e); process.exit(1); });
