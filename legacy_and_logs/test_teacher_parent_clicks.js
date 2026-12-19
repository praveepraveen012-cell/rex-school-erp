const { spawn } = require('child_process');
const http = require('http');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DEBUG_PORT = 9229;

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

async function testTeacherAndParent(url) {
  console.log(`\n======================================================`);
  console.log(`Testing Teacher & Parent UI clicks on: ${url}`);
  console.log(`======================================================`);

  const chromeProcess = spawn(CHROME_PATH, [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--user-data-dir=C:\\Users\\prave\\.gemini\\antigravity-ide\\scratch\\.chrome_teacher_parent_profile',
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

    console.log('\n--- 1. Testing Teacher OTP Login via Form Submits ---');
    await cdp.eval('document.getElementById("home-nav-signin-btn").click()');
    await cdp.waitFor('Boolean(document.getElementById("rex-login-modal") && document.getElementById("rex-login-modal").style.display === "flex")');
    await cdp.eval('window.AuthUI.switchTab("teacher")');
    
    console.log('Sending OTP via click...');
    await cdp.eval('document.getElementById("btn-teacher-send").click()');
    await cdp.waitFor('document.getElementById("teacher-step-2").style.display !== "none"');
    console.log('✓ Step 2 visible');

    console.log('Entering OTP and clicking verify...');
    await cdp.eval('document.getElementById("teacher-otp").value = "123456"; document.getElementById("btn-teacher-verify").click();');
    await sleep(2000);

    const teacherPostState = await cdp.eval(`
      (function() {
        const modal = document.getElementById('rex-login-modal');
        const tView = document.getElementById('teacher-dashboard-view');
        return {
          modalDisplay: modal ? modal.style.display : 'none',
          currentView: window.App ? window.App.currentView : null,
          currentRole: window.App ? window.App.currentRole : null,
          isAuthed: window.RexApi ? window.RexApi.isAuthenticated() : false,
          tViewDisplay: tView ? window.getComputedStyle(tView).display : 'none',
          urlHash: window.location.hash
        };
      })()
    `);
    console.log('Teacher Post-Click State:', teacherPostState);

    console.log('\n--- 2. Logout Teacher ---');
    await cdp.eval('window.RexApi.logout(); window.App.switchView("home");');
    await sleep(500);

    console.log('\n--- 3. Testing Parent Login via Form Click ---');
    await cdp.eval('document.getElementById("home-nav-signin-btn").click()');
    await cdp.waitFor('Boolean(document.getElementById("rex-login-modal") && document.getElementById("rex-login-modal").style.display === "flex")');
    await cdp.eval('window.AuthUI.switchTab("parent")');

    console.log('Submitting Parent form via button click...');
    await cdp.eval('document.getElementById("btn-parent-submit").click()');
    await sleep(2000);

    const parentPostState = await cdp.eval(`
      (function() {
        const modal = document.getElementById('rex-login-modal');
        const pView = document.getElementById('parent-portal-view');
        return {
          modalDisplay: modal ? modal.style.display : 'none',
          currentView: window.App ? window.App.currentView : null,
          currentRole: window.App ? window.App.currentRole : null,
          isAuthed: window.RexApi ? window.RexApi.isAuthenticated() : false,
          pViewDisplay: pView ? window.getComputedStyle(pView).display : 'none',
          urlHash: window.location.hash
        };
      })()
    `);
    console.log('Parent Post-Click State:', parentPostState);

  } catch(e) {
    console.error('Test error:', e);
  } finally {
    cdp.close();
    chromeProcess.kill();
  }
}

async function main() {
  await testTeacherAndParent('http://localhost:3000/');
  await sleep(1000);
  await testTeacherAndParent('https://praveepraveen012-cell.github.io/rex-school-erp/');
}

main();
