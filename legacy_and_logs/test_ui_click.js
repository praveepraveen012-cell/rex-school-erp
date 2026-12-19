const { spawn } = require('child_process');
const http = require('http');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DEBUG_PORT = 9228;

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

async function testClick(url) {
  console.log(`\n======================================================`);
  console.log(`Testing full UI button click flow on: ${url}`);
  console.log(`======================================================`);

  const chromeProcess = spawn(CHROME_PATH, [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--user-data-dir=C:\\Users\\prave\\.gemini\\antigravity-ide\\scratch\\.chrome_click_profile',
    url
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
    return;
  }

  const targets = await fetchJson(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
  const pageTarget = targets.find(t => t.type === 'page') || targets[0];
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  try {
    await cdp.waitFor('document.readyState === "complete" && typeof window.AuthUI !== "undefined"');
    
    // Clean storage
    await cdp.eval('localStorage.clear(); sessionStorage.clear(); window.location.hash = "";');
    await cdp.send('Page.navigate', { url });
    await cdp.waitFor('document.readyState === "complete" && typeof window.AuthUI !== "undefined"');

    console.log('1. Clicking top-bar Sign In button...');
    await cdp.eval('document.getElementById("home-nav-signin-btn").click()');
    await cdp.waitFor('Boolean(document.getElementById("rex-login-modal") && document.getElementById("rex-login-modal").style.display === "flex")');
    console.log('✓ Modal is open');

    console.log('2. Submitting Admin form via button click...');
    const submitResult = await cdp.eval(`
      (function() {
        const btn = document.getElementById('btn-admin-submit');
        console.log('Clicking btn-admin-submit:', btn.id, btn.innerText);
        btn.click();
        return { clicked: true, btnText: btn.innerText, btnDisabled: btn.disabled };
      })()
    `);
    console.log('Submit button click result:', submitResult);

    console.log('3. Waiting 2.5s for async auth and view switch...');
    await sleep(2500);

    const postClickState = await cdp.eval(`
      (function() {
        const modal = document.getElementById('rex-login-modal');
        const dashView = document.getElementById('dashboard-view');
        const homeView = document.getElementById('home-view');
        const appContainer = document.querySelector('.app-container');
        return {
          modalDisplay: modal ? modal.style.display : 'none',
          currentView: window.App ? window.App.currentView : null,
          currentRole: window.App ? window.App.currentRole : null,
          isAuthed: window.RexApi ? window.RexApi.isAuthenticated() : false,
          user: window.RexApi ? window.RexApi.getUser() : null,
          dashDisplay: dashView ? window.getComputedStyle(dashView).display : 'none',
          dashClasses: dashView ? dashView.className : '',
          homeDisplay: homeView ? window.getComputedStyle(homeView).display : 'none',
          appContainerDisplay: appContainer ? window.getComputedStyle(appContainer).display : 'none',
          urlHash: window.location.hash
        };
      })()
    `);
    console.log('Post-Click State:', postClickState);

  } catch(e) {
    console.error('Test error:', e);
  } finally {
    cdp.close();
    chromeProcess.kill();
  }
}

async function main() {
  await testClick('http://localhost:3000/');
  await sleep(1000);
  await testClick('https://praveepraveen012-cell.github.io/rex-school-erp/');
}

main();
