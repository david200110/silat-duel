// Screenshot + play-test driver for Silat Duel.
// Talks to headless Chromium over the DevTools protocol with Node's built-in
// WebSocket (no dependencies). Usage:
//
//   node shoot.mjs shot <url> <outfile>     wait for window.__shotReady, shoot
//   node shoot.mjs eval <url> <js-expr>      print the expression's value
//   node shoot.mjs keys <url> <outfile> <spec.json>  press keys, then shoot
//
// Every run prints a JSON line: { consoleErrors, failedRequests, ... }.
// Chrome path and port come from CHROME and CDP_PORT (defaults below).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';

const CHROME = process.env.CHROME ?? `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const PORT = Number(process.env.CDP_PORT ?? 9333);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHttp(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error(`no response from ${url}`);
}

function launchChrome() {
  const child = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`, '--window-size=1280,720', 'about:blank',
  ], { stdio: 'ignore' });
  return child;
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.failedRequests = [];
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.consoleErrors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description ?? ''));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      } else if (msg.method === 'Network.loadingFailed') {
        this.failedRequests.push(msg.params.errorText);
      } else if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
        this.failedRequests.push(`${msg.params.response.status} ${msg.params.response.url}`);
      }
    };
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const out = await this.send('Runtime.evaluate', { expression, returnByValue: true });
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.text);
    return out.result.value;
  }

  async waitFor(expression, timeoutMs = 20000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (await this.evaluate(expression)) return true;
      await sleep(100);
    }
    throw new Error(`timed out waiting for ${expression}`);
  }

  async key(type, code, key, keyCode) {
    await this.send('Input.dispatchKeyEvent', {
      type, code, key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode,
    });
  }

  async press(code, key, keyCode) {
    await this.key('keyDown', code, key, keyCode);
    await this.key('keyUp', code, key, keyCode);
  }

  async hold(code, key, keyCode, ms) {
    await this.key('keyDown', code, key, keyCode);
    await sleep(ms);
    await this.key('keyUp', code, key, keyCode);
  }

  async screenshot(path) {
    const out = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    writeFileSync(path, Buffer.from(out.data, 'base64'));
  }
}

async function main() {
  const [mode, url, outFile, specFile] = process.argv.slice(2);
  const chrome = launchChrome();
  try {
    await waitForHttp(`http://127.0.0.1:${PORT}/json/version`);
    const targets = await waitForHttp(`http://127.0.0.1:${PORT}/json/list`);
    const page = targets.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });
    const cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url });
    await sleep(1200);

    if (mode === 'shot') {
      await cdp.waitFor('window.__shotReady === true');
      await sleep(150);
      await cdp.screenshot(outFile);
      console.log(JSON.stringify({ shot: outFile, consoleErrors: cdp.consoleErrors, failedRequests: cdp.failedRequests }));
    } else if (mode === 'eval') {
      const value = await cdp.evaluate(outFile);
      console.log(JSON.stringify({ value, consoleErrors: cdp.consoleErrors, failedRequests: cdp.failedRequests }));
    } else if (mode === 'keys') {
      const spec = JSON.parse(readFileSync(specFile, 'utf8'));
      for (const step of spec.steps) {
        if (step.wait) await sleep(step.wait);
        else if (step.eval) await cdp.evaluate(step.eval);
        else if (step.hold) await cdp.hold(step.hold.code, step.hold.key, step.hold.keyCode, step.hold.ms);
        else if (step.press) await cdp.press(step.press.code, step.press.key, step.press.keyCode);
        else if (step.chord) {
          // Hold several keys down, press others while they are held, release.
          for (const k of step.chord.down) await cdp.key('keyDown', k.code, k.key, k.keyCode);
          await sleep(step.chord.ms ?? 100);
          for (const k of step.chord.press ?? []) await cdp.press(k.code, k.key, k.keyCode);
          await sleep(step.chord.after ?? 200);
          for (const k of step.chord.down) await cdp.key('keyUp', k.code, k.key, k.keyCode);
        }
        else if (step.screenshot) await cdp.screenshot(step.screenshot);
        else if (step.state) {
          const value = await cdp.evaluate(step.state);
          console.log(JSON.stringify({ state: value }));
        }
      }
      if (outFile) await cdp.screenshot(outFile);
      console.log(JSON.stringify({ keys: outFile ?? null, consoleErrors: cdp.consoleErrors, failedRequests: cdp.failedRequests }));
    }
    ws.close();
  } finally {
    chrome.kill('SIGKILL');
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
