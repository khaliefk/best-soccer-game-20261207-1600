// Screenshot + interactive headless check via Chromium CDP (Node built-ins only).
// Usage: node tools/shots.mjs <chrome-binary>
// Serves game/ with serve.ts on port 18080, captures the 4 staged shots from
// shots.json at 1280x720 JPEG q84, then plays: Enter starts, clock runs,
// P pauses; any console error fails the run.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const chromeBin = process.argv[2];
if (!chromeBin) { console.error('usage: node tools/shots.mjs <chrome-binary>'); process.exit(2); }
const PORT = 18080;
const CDP = 19333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: here, stdio: 'pipe' });
const chrome = spawn(chromeBin, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--remote-debugging-port=${CDP}`, '--window-size=1280,720',
  '--user-data-dir=/tmp/kampung-cdp-profile', 'about:blank',
], { stdio: 'pipe' });

async function waitJson(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch { /* retry */ }
    await sleep(250);
  }
  throw new Error(`no response from ${url}`);
}

let msgId = 0;
const pending = new Map();
const consoleErrors = [];
let ws;
function send(method, params = {}) {
  msgId += 1;
  const id = msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`evaluate failed: ${expression} :: ${JSON.stringify(r.exceptionDetails).slice(0, 300)}`);
  return r.result.value;
}
async function waitFor(expression, label, timeoutMs = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await evaluate(expression)) return true;
    await sleep(120);
  }
  throw new Error(`timeout waiting for ${label}`);
}
async function key(code, keyName, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(60);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}

try {
  await waitJson(`http://127.0.0.1:${PORT}/index.html`).catch(() => null);
  const targets = await waitJson(`http://127.0.0.1:${CDP}/json/list`);
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
    } else if (m.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(m.params.exceptionDetails?.exception?.description || 'exception');
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      consoleErrors.push(m.params.entry.text);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
  for (const shot of shots) {
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${shot.query}` });
    await waitFor('window.__shotReady === true', `shot ${shot.name}`);
    await sleep(150);
    const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 84, captureBeyondViewport: false });
    const buf = Buffer.from(r.data, 'base64');
    const path = join(here, 'screenshots', shot.name);
    writeFileSync(path, buf);
    const size = statSync(path).size;
    console.log(`shot ${shot.name}: ${size} bytes ${size <= 262144 ? 'OK' : 'OVER 256KiB!'}`);
    if (size > 262144) throw new Error(`${shot.name} over 256KiB`);
  }

  // Interactive: title -> Enter -> play, clock runs -> P -> paused.
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?seed=7` });
  await waitFor('!!window.__gameState', 'game state');
  const s0 = await evaluate('JSON.stringify(window.__gameState)');
  console.log('initial:', s0);
  await key('Enter', 'Enter', 13);
  await waitFor("window.__gameState.screen === 'play'", 'play screen');
  await sleep(400);
  const r1 = await evaluate('window.__gameState.remaining');
  await sleep(1600);
  const r2 = await evaluate('window.__gameState.remaining');
  console.log(`clock: remaining ${r1} -> ${r2}`);
  if (!(r2 < r1)) throw new Error('clock did not run');
  // hold D briefly, then charge+release a shot if we have the ball path; just exercise keys
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 });
  await sleep(700);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 });
  await key('KeyP', 'p', 80);
  await waitFor("window.__gameState.screen === 'paused'", 'paused screen');
  const rp = await evaluate('window.__gameState.remaining');
  await sleep(700);
  const rp2 = await evaluate('window.__gameState.remaining');
  console.log(`paused: remaining ${rp} -> ${rp2} (must be equal)`);
  if (rp !== rp2) throw new Error('clock ran while paused');
  await key('KeyP', 'p', 80);
  await waitFor("window.__gameState.screen === 'play'", 'resume');
  const sEnd = await evaluate('JSON.stringify(window.__gameState)');
  console.log('final:', sEnd);
  console.log(`console errors: ${consoleErrors.length}`);
  if (consoleErrors.length) { console.log(consoleErrors.join('\n')); throw new Error('console errors present'); }
  console.log('INTERACTIVE OK');
} finally {
  try { ws?.close(); } catch { /* noop */ }
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
}
