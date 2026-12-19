const { spawn } = require('child_process');
const http = require('http');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DEBUG_PORT = 9226;
const APP_URL = 'http://localhost:3000';

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const cb = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) cb.reject(new Error(msg.error.message));
          else cb.resolve(msg.result);
        }
        if (msg.method === 'Runtime.consoleAPICalled') {
          const text = msg.params.args.map(a => a.value !== undefined ? a.value : a.description).join(' ');
          console.log(`  [CONSOLE ${msg.params.type.toUpperCase()}]`, text);
        }
        if (msg.method === 'Runtime.exceptionThrown') {
          console.error('  [UNCAUGHT EXCEPTION]', msg.params.exceptionDetails.text, msg.params.exceptionDetails.exception?.description);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval failed: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }

  async waitFor(expression, timeoutMs = 8000, intervalMs = 200) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const val = await this.eval(expression);
        if (val) return val;
      } catch (e) {}
      await sleep(intervalMs);
    }
    throw new Error(`Timeout waiting for condition: ${expression}`);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function runTest() {
  console.log('🚀 Spawning Google Chrome Headless on remote debugging port ' + DEBUG_PORT);
  const chromeProcess = spawn(CHROME_PATH, [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--user-data-dir=C:\\Users\\prave\\.gemini\\antigravity-ide\\scratch\\.chrome_diag_profile2',
    APP_URL
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 20; i++) {
    await sleep(300);
    try {
      version = await fetchJson(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (version && version.webSocketDebuggerUrl) break;
    } catch (e) {}
  }

  if (!version) {
    console.error('❌ Could not connect to Chrome port ' + DEBUG_PORT);
    chromeProcess.kill();
    process.exit(1);
  }

  const targets = await fetchJson(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
  const pageTarget = targets.find(t => t.type === 'page') || targets[0];
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  try {
    console.log('\n--- Navigating to APP_URL ---');
    await cdp.send('Page.navigate', { url: APP_URL });
    await cdp.waitFor('document.readyState === "complete" && typeof window.AuthUI !== "undefined"');

    console.log('\n=== DIAGNOSING: TEACHER OTP FLOW ===');
    const teacherRes = await cdp.eval(`
      (async function() {
        try {
          const otpRes = await window.RexApi.sendTeacherOtp('9876500004');
          console.log('sendTeacherOtp result:', JSON.stringify(otpRes));
          const verifyRes = await window.RexApi.verifyTeacherOtp('9876500004', '123456');
          console.log('verifyTeacherOtp result:', JSON.stringify(verifyRes));
          
          window.AuthUI.hideLoginModal();
          window.AuthUI.renderUserBadge();
          window.App.applyRole('teacher', false);
          window.App.switchView('teacher-dashboard');
          
          const tView = document.getElementById('teacher-dashboard-view');
          const tContent = document.getElementById('teacher-dashboard-content');
          return {
            currentView: window.App.currentView,
            currentRole: window.App.currentRole,
            tViewDisplay: tView ? window.getComputedStyle(tView).display : 'NO_ELEMENT',
            tViewClasses: tView ? tView.className : '',
            tContentLength: tContent ? tContent.innerHTML.length : 0,
            tContentSnippet: tContent ? tContent.innerText.slice(0, 150) : '',
            appContainerDisplay: window.getComputedStyle(document.querySelector('.app-container')).display,
            homeViewDisplay: window.getComputedStyle(document.getElementById('home-view')).display,
            sidebarNavItems: Array.from(document.querySelectorAll('#sidebar-nav-container .nav-item')).map(el => el.innerText.trim())
          };
        } catch(e) {
          return { error: e.message, stack: e.stack };
        }
      })()
    `);
    console.log('Teacher OTP Flow diagnostics:', teacherRes);

  } catch (err) {
    console.error('Diagnostic error:', err);
  } finally {
    cdp.close();
    chromeProcess.kill();
  }
}

runTest();
