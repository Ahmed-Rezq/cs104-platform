// Local screenshot driver: runs the built worker on the node harness, drives headless Chrome via CDP.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const B = 'http://localhost:8787';
const jar = {};
const setCookies = (res) => {
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  list.forEach((c) => { const kv = c.split(';')[0]; const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); });
};
async function req(path, body) {
  const res = await fetch(B + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Origin: B, 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  setCookies(res);
  let data = {}; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 1. server + data ----------
const server = spawn('node', ['test/server.mjs'], { stdio: 'ignore' });
await sleep(1800);
await req('/api/admin/setup', { passcode: '918273645', key: 'localkey1234567890abcdef' });
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync('/tmp/cs104-test.db');
db.exec("UPDATE students SET suggestions_done = 1");
db.close();
const studentLogin = await req('/api/login', { code: process.argv[2] });
const studentCookie = jar.cs104_session;
const adminCookie = jar.cs104_admin;
const levels = (await req('/api/admin/levels')).data;
const mine = levels.messages.filter((m) => m.studentId === levels.students.find((x) => x.name === studentLogin.data?.name)?.id);
if (!process.env.NO_APPROVE) { for (const m of mine) await req('/api/admin/level/approve', { id: m.id }); }
console.log('approved', mine.length, 'of', levels.messages.length, 'for', studentLogin.data?.name);

// ---------- 2. chrome ----------
const chrome = spawn('google-chrome', ['--headless=new', '--remote-debugging-port=9222', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--window-size=1280,1000', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i += 1) { try { await fetch('http://127.0.0.1:9222/json/version'); break; } catch { await sleep(300); } }
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0; const pending = new Map();
ws.onmessage = (event) => { const msg = JSON.parse(event.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });

await send('Network.enable');
await send('Page.enable');
async function shot(url, { cookie, width = 1280, height = 1000, dark = false, after, out, full = true }) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: width < 600 });
  await send('Network.clearBrowserCookies');
  if (cookie) await send('Network.setCookie', { name: Object.keys(cookie)[0], value: Object.values(cookie)[0], domain: 'localhost', path: '/' });
  await send('Page.navigate', { url });
  await sleep(2200);
  if (dark) { await send('Runtime.evaluate', { expression: "document.documentElement.dataset.theme='dark';localStorage.setItem('cs104-theme','dark');" }); await sleep(500); }
  if (after) { await send('Runtime.evaluate', { expression: after }); await sleep(1200); }
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
  writeFileSync(out, Buffer.from(res.result.data, 'base64'));
  console.log('saved', out);
}
const who = process.argv[3] || 'student';
if (!process.env.ADMIN_ONLY) {
  await shot(`${B}/#/level`, { cookie: { cs104_session: studentCookie }, width: 430, height: 900, out: `/downloads/lvl-${who}-day.png` });
  await shot(`${B}/#/level`, { cookie: { cs104_session: studentCookie }, width: 430, height: 900, dark: true, out: `/downloads/lvl-${who}-night.png` });
}
await shot(`${B}/admin.html`, { cookie: { cs104_admin: adminCookie }, width: 1280, height: 1200, after: "document.documentElement.dataset.theme='light';localStorage.setItem('cs104-theme','light');document.querySelector('[data-tab=levels]').click()", out: `/downloads/lvl-admin-levels.png`, full: false, height: 1250 });

ws.close(); chrome.kill(); server.kill();
process.exit(0);
