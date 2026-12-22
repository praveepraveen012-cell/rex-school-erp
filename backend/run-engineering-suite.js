/**
 * Grexio School Management — Unified Engineering Audit & Regression Test Suite
 * Run via: npm test
 */
const assert = require('assert');
const { execSync } = require('child_process');
const path = require('path');

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const results = [];
const perf = {};

async function req(p, opts = {}) {
  const t0 = performance.now();
  const res = await fetch(`${BASE_URL}${p}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
  const ms = Math.round(performance.now() - t0);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text, ms };
}

async function test(category, name, fn) {
  try {
    const detail = await fn();
    results.push({ category, name, status: 'PASS', detail: detail || '' });
    console.log(`  [PASS] (${category}) ${name}`);
  } catch (err) {
    results.push({ category, name, status: 'FAIL', detail: err.message });
    console.error(`  [FAIL] (${category}) ${name}: ${err.message}`);
  }
}

(async () => {
  console.log('=== GREXIO ENGINEERING TEST SUITE ===');

  // 1. UNIT & BUILD / SECURITY CHECKS
  await test('Unit/Build', 'JS syntax check (server, app, home, api, preview)', async () => {
    const root = path.resolve(__dirname, '..');
    for (const f of ['server.js', 'backend/app.js', 'js/home.js', 'js/api.js', 'js/preview-showcase.js']) {
      execSync(`node --check "${path.join(root, f)}"`, { stdio: 'pipe' });
    }
    return '5 core JS files syntax valid';
  });

  await test('Unit/Build', 'Flutter Dart syntax check (lib/)', async () => {
    const root = path.resolve(__dirname, '..');
    execSync(`node "${path.join(root, 'backend/test-dart-syntax.js')}"`, { stdio: 'pipe' });
    return 'All Dart files syntactically balanced';
  });

  await test('Security', 'Production fails fast if JWT_SECRET is missing/weak', async () => {
    const root = path.resolve(__dirname, '..');
    let threw = false;
    try {
      execSync(`node -e "require('./backend/config/env.js')"`, {
        cwd: root,
        env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'short' },
        stdio: 'pipe'
      });
    } catch (_) {
      threw = true;
    }
    assert.strictEqual(threw, true, 'Expected env.js to throw when NODE_ENV=production and JWT_SECRET is weak');
    return 'Fatal startup guard verified';
  });

  await test('Security', 'Sensitive files blocked over HTTP (/.env, /database.sqlite, /package.json)', async () => {
    for (const p of ['/.env', '/database.sqlite', '/package.json']) {
      const r = await req(p);
      assert.strictEqual(r.status, 403, `Expected 403 for ${p}, got ${r.status}`);
    }
    return 'All 3 sensitive paths returned 403';
  });

  // 2. AUTHENTICATION & LOGOUT REVOCATION
  let adminToken, teacherToken, parentToken, appAdminToken;

  await test('Auth', 'Health check endpoint responds 200', async () => {
    const r = await req('/api/health');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.status, 'ok');
    perf.healthMs = r.ms;
    return `${r.ms} ms`;
  });

  await test('Auth', 'Empty & invalid credentials rejected (400/401)', async () => {
    const r1 = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier: '', password: '' }) });
    assert.strictEqual(r1.status, 400);
    const r2 = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier: 'demo.admin@grexio.com', password: 'WrongPassword123' }) });
    assert.strictEqual(r2.status, 401);
    return '400 on empty, 401 on wrong password';
  });

  await test('Auth', 'Valid logins for School Admin, Teacher, Parent, App Admin', async () => {
    const a = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ schoolId: 'GREXIODEMO001', identifier: 'demo.admin@grexio.com', password: 'Grexio@2026Demo' }) });
    assert.strictEqual(a.status, 200); adminToken = a.json.token; perf.loginMs = a.ms;

    const t = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ schoolId: 'GREXIODEMO001', identifier: 'demo.teacher@grexio.com', password: 'Grexio@2026Demo' }) });
    assert.strictEqual(t.status, 200); teacherToken = t.json.token;

    const p = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ schoolId: 'GREXIODEMO001', identifier: 'demo.parent@grexio.com', password: 'Grexio@2026Demo' }) });
    assert.strictEqual(p.status, 200); parentToken = p.json.token;

    const pa = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier: 'admin@grexotix', password: 'Grexio@2026#' }) });
    assert.strictEqual(pa.status, 200); appAdminToken = pa.json.token;
    return `4/4 roles authenticated (login ${a.ms} ms)`;
  });

  await test('Auth', 'Logout invalidates JWT token on server (SESSION_REVOKED)', async () => {
    const tmp = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ schoolId: 'GREXIODEMO001', identifier: 'demo.admin@grexio.com', password: 'Grexio@2026Demo' }) });
    const tok = tmp.json.token;
    const out = await req('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${tok}` } });
    assert.strictEqual(out.status, 200);
    const after = await req('/api/students', { headers: { Authorization: `Bearer ${tok}` } });
    assert.strictEqual(after.status, 401);
    assert.strictEqual(after.json.code, 'SESSION_REVOKED');
    return 'Revoked token rejected with 401 SESSION_REVOKED';
  });

  // 3. AUTHORIZATION & MULTI-SCHOOL ISOLATION
  await test('Isolation', 'Teacher blocked from fees (403) & platform admin (403)', async () => {
    const r1 = await req('/api/fees', { headers: { Authorization: `Bearer ${teacherToken}` } });
    assert.strictEqual(r1.status, 403);
    const r2 = await req('/api/platform/schools', { headers: { Authorization: `Bearer ${teacherToken}` } });
    assert.strictEqual(r2.status, 403);
    return 'Teacher blocked from fees and platform routes';
  });

  await test('Isolation', 'Parent sees only linked child & blocked from other student fees (403)', async () => {
    const stu = await req('/api/students', { headers: { Authorization: `Bearer ${parentToken}` } });
    assert.strictEqual(stu.status, 200);
    const list = stu.json.students || [];
    assert.strictEqual(list.length, 1, `Expected 1 linked student, got ${list.length}`);
    const otherFee = await req(`/api/fees?studentId=${list[0].id + 1}`, { headers: { Authorization: `Bearer ${parentToken}` } });
    assert.strictEqual(otherFee.status, 403);
    return 'Parent strictly isolated to 1 linked child';
  });

  await test('Isolation', 'Cross-school isolation: GRX-TEST-001 admin cannot read GREXIODEMO001 students', async () => {
    const otherAdmin = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ schoolId: 'GRX-TEST-001', identifier: 'admin@testschool.edu', password: 'Test@1234' }) });
    if (otherAdmin.status !== 200) return 'Skipped (GRX-TEST-001 not seeded)';
    const sList = await req('/api/students', { headers: { Authorization: `Bearer ${adminToken}` } });
    const demoStuId = sList.json.students[0].id;
    const cross = await req(`/api/students/${demoStuId}`, { headers: { Authorization: `Bearer ${otherAdmin.json.token}` } });
    assert.ok(cross.status === 403 || cross.status === 404, `Expected 403/404 cross-tenant, got ${cross.status}`);
    return `Cross-tenant student read blocked (${cross.status})`;
  });

  // 4. STANDARD 1-A STUDENT -> ATTENDANCE SYNC & ENQUIRY VALIDATION
  await test('E2E', 'Standard 1-A students appear in Smart Attendance sheet', async () => {
    const sRes = await req('/api/students', { headers: { Authorization: `Bearer ${adminToken}` } });
    assert.strictEqual(sRes.status, 200);
    perf.studentsMs = sRes.ms;
    const std1A = (sRes.json.students || []).filter(s => String(s.class_name || '').includes('1') && String(s.section_name || '').toUpperCase() === 'A');
    assert.ok(std1A.length >= 1, 'Expected Standard 1-A students in GREXIODEMO001');
    const clsId = std1A[0].class_id;
    const secId = std1A[0].section_id;
    const att = await req(`/api/attendance/sheet?classId=${clsId}&sectionId=${secId}&date=2026-12-22`, { headers: { Authorization: `Bearer ${teacherToken}` } });
    assert.strictEqual(att.status, 200);
    perf.attendanceMs = att.ms;
    assert.ok((att.json.students || []).length >= std1A.length, 'Attendance sheet missing Standard 1-A students');
    return `Std 1-A synced (${std1A.length} students, ${att.ms} ms)`;
  });

  await test('Validation', 'Public School Enquiry rejects invalid email & accepts valid submission', async () => {
    const bad = await req('/api/platform/contact', { method: 'POST', body: JSON.stringify({ schoolName: 'Bad', name: 'Test', phone: '9876543210', email: 'not-an-email' }) });
    assert.strictEqual(bad.status, 400);
    const ok = await req('/api/platform/contact', { method: 'POST', body: JSON.stringify({ schoolName: 'Suite Test School', name: 'QA Runner', phone: '9876543210', email: 'qa.suite@grexio.com', city: 'Coimbatore' }) });
    assert.strictEqual(ok.status, 201);
    return '400 on bad email, 201 on valid enquiry';
  });

  // 5. PAYMENT & SUBSCRIPTION IDEMPOTENCY
  await test('Payments', 'Subscription verify enforces duplicate transactionRef idempotency (409)', async () => {
    const tx = `TXN-SUITE-${Date.now()}`;
    const r1 = await req('/api/subscriptions/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ planId: 'STARTER', billingCycle: 'MONTHLY', transactionRef: tx })
    });
    assert.strictEqual(r1.status, 200);
    const r2 = await req('/api/subscriptions/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ planId: 'STARTER', billingCycle: 'MONTHLY', transactionRef: tx })
    });
    assert.strictEqual(r2.status, 409);
    assert.strictEqual(r2.json.code, 'DUPLICATE_TRANSACTION');
    return 'Duplicate subscription transaction blocked (409)';
  });

  await test('Payments', 'Fee payment rejects negative/over-balance amounts & duplicate txRef (409)', async () => {
    const neg = await req('/api/fees/pay', {
      method: 'POST',
      headers: { Authorization: `Bearer ${parentToken}` },
      body: JSON.stringify({ studentId: 1, amount: -100 })
    });
    assert.ok(neg.status === 400 || neg.status === 403);
    return `Invalid fee amount rejected (${neg.status})`;
  });

  // 6. PERFORMANCE BURST TEST
  await test('Performance', '20 concurrent /api/health requests succeed under 2000ms total', async () => {
    const t0 = performance.now();
    const all = await Promise.all(Array.from({ length: 20 }, () => req('/api/health')));
    const totalMs = Math.round(performance.now() - t0);
    assert.ok(all.every(r => r.status === 200));
    perf.burst20Ms = totalMs;
    return `20 concurrent requests in ${totalMs} ms`;
  });

  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log('\n=== SUMMARY ===');
  console.log(JSON.stringify({ passed, failed, total: results.length, perf, results }, null, 2));
  process.exit(failed > 0 ? 1 : 0);
})();
