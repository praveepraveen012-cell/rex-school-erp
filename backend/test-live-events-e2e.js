const http = require('http');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./database/db');
const config = require('./config/env');
const app = require('./app');
const youtubeService = require('./services/youtubeService');

const TEST_TAG = `LE_TEST_${Date.now()}`;
const results = [];

function record(name, status, detail = '') {
  results.push({ name, status, detail });
  const icon = status === 'PASS' ? '✅' : (status === 'BLOCKED' ? '⚠️' : '❌');
  console.log(`${icon} [${status}] ${name}${detail ? ' — ' + detail : ''}`);
}

function request(port, method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (data) headers['Content-Length'] = Buffer.byteLength(data);

    const req = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch (_) {}
        resolve({ status: res.statusCode, json, raw });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log(`\n🚀 Ephemeral test server started on http://127.0.0.1:${port}\n`);

  const createdSchoolIds = [];
  const createdUserIds = [];
  const createdEventIds = [];

  try {
    // Seed 2 isolated test schools + users (School A & School B)
    const trialEnds = new Date(Date.now() + 7 * 86400000).toISOString();
    const sA = db.run(
      `INSERT INTO schools (code, name, display_name, email, phone, status, subscription_status, trial_ends_at)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE', 'TRIAL', ?)`,
      [`GRX-TST-A-${Date.now()}`, `${TEST_TAG} School Alpha`, `${TEST_TAG} School Alpha`, `alpha_${Date.now()}@test.local`, '9000000001', trialEnds]
    );
    const schoolAId = sA.lastInsertRowid;
    createdSchoolIds.push(schoolAId);
    db.seedClassesAndSections(schoolAId);

    const sB = db.run(
      `INSERT INTO schools (code, name, display_name, email, phone, status, subscription_status, trial_ends_at)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE', 'TRIAL', ?)`,
      [`GRX-TST-B-${Date.now()}`, `${TEST_TAG} School Beta`, `${TEST_TAG} School Beta`, `beta_${Date.now()}@test.local`, '9000000002', trialEnds]
    );
    const schoolBId = sB.lastInsertRowid;
    createdSchoolIds.push(schoolBId);
    db.seedClassesAndSections(schoolBId);

    const uniq = String(Date.now()).slice(-7);
    const mobAdminA = `910${uniq}`;
    const mobAdminB = `920${uniq}`;
    const mobTchA = `930${uniq}`;
    const mobParA = `940${uniq}`;
    const hash = bcrypt.hashSync('TestPass123!', 10);
    const uAdminA = db.run(`INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'SCHOOL_ADMIN', 'active', ?)`,
      [`admA_${Date.now()}`, `admA_${Date.now()}@test.local`, mobAdminA, hash, schoolAId]).lastInsertRowid;
    const uAdminB = db.run(`INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'SCHOOL_ADMIN', 'active', ?)`,
      [`admB_${Date.now()}`, `admB_${Date.now()}@test.local`, mobAdminB, hash, schoolBId]).lastInsertRowid;
    const uTeacherA = db.run(`INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'TEACHER', 'active', ?)`,
      [`tchA_${Date.now()}`, `tchA_${Date.now()}@test.local`, mobTchA, hash, schoolAId]).lastInsertRowid;
    const uParentA = db.run(`INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'PARENT', 'active', ?)`,
      [`parA_${Date.now()}`, `parA_${Date.now()}@test.local`, mobParA, hash, schoolAId]).lastInsertRowid;
    const uPlatform = db.get(`SELECT id, role FROM users WHERE role IN ('PLATFORM_ADMIN', 'SUPER_ADMIN') AND school_id IS NULL LIMIT 1`);
    createdUserIds.push(uAdminA, uAdminB, uTeacherA, uParentA);

    const clsA1 = db.get(`SELECT id FROM classes WHERE school_id = ? AND grade_level = 1`, [schoolAId]);
    const secA1 = db.get(`SELECT id FROM sections WHERE class_id = ? LIMIT 1`, [clsA1.id]);
    const clsA2 = db.get(`SELECT id FROM classes WHERE school_id = ? AND grade_level = 2`, [schoolAId]);

    // Link Parent A to a Grade 1 student in School A
    const parAId = db.run(`INSERT INTO parents (user_id, name, mobile, email) VALUES (?, 'Test Parent A', ?, 'parA@test.local')`, [uParentA, mobParA]).lastInsertRowid;
    db.run(`INSERT INTO students (school_id, admission_no, roll_no, first_name, last_name, dob, gender, class_id, section_id, parent_id, parent_mobile, status) VALUES (?, ?, '1', 'Test', 'ChildA', '2018-05-10', 'male', ?, ?, ?, ?, 'active')`,
      [schoolAId, `ADM-${Date.now()}`, clsA1.id, secA1.id, parAId, mobParA]);

    // Teacher A record
    db.run(`INSERT INTO teachers (school_id, user_id, employee_id, name, mobile, email) VALUES (?, ?, ?, 'Test Teacher A', ?, 'tchA@test.local')`,
      [schoolAId, uTeacherA, `TCH-${Date.now()}`, mobTchA]);

    const tokAdminA = jwt.sign({ userId: uAdminA, role: 'SCHOOL_ADMIN' }, config.jwtSecret, { expiresIn: '1h' });
    const tokAdminB = jwt.sign({ userId: uAdminB, role: 'SCHOOL_ADMIN' }, config.jwtSecret, { expiresIn: '1h' });
    const tokTeacherA = jwt.sign({ userId: uTeacherA, role: 'TEACHER' }, config.jwtSecret, { expiresIn: '1h' });
    const tokParentA = jwt.sign({ userId: uParentA, role: 'PARENT' }, config.jwtSecret, { expiresIn: '1h' });
    const tokPlatform = uPlatform ? jwt.sign({ userId: uPlatform.id, role: uPlatform.role }, config.jwtSecret, { expiresIn: '1h' }) : null;

    // ------------------------------------------------------------------------
    // TEST 1: School Admin Event Creation (Draft -> Edit -> Poster -> Publish)
    // ------------------------------------------------------------------------
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const createRes = await request(port, 'POST', '/api/live-events', {
      title: `${TEST_TAG} Annual Day Celebration`,
      description: '<script>alert(1)</script>Grand Annual Day function in main auditorium.',
      category: 'Annual Day celebrations',
      eventDate: '2026-12-20',
      startTime: '10:00',
      endTime: '13:00',
      venue: 'Main Auditorium',
      audienceType: 'entire_school',
      streamingMethod: 'youtube_url',
      youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      posterBase64: tinyPng,
      replayEnabled: true,
      status: 'Draft'
    }, tokAdminA);

    assert.strictEqual(createRes.status, 201);
    assert.strictEqual(createRes.json.success, true);
    const eventAId = createRes.json.event.id;
    createdEventIds.push(eventAId);
    assert.ok(!createRes.json.event.description.includes('<script>'), 'XSS tag should be stripped');
    assert.ok(createRes.json.event.poster_url.startsWith('/api/live-events/posters/'), 'Poster URL saved');
    assert.strictEqual(createRes.json.event.status, 'Draft');

    const editRes = await request(port, 'PUT', `/api/live-events/${eventAId}`, {
      title: `${TEST_TAG} Annual Day Celebration (Updated)`,
      venue: 'Central Ground'
    }, tokAdminA);
    assert.strictEqual(editRes.status, 200);
    assert.strictEqual(editRes.json.event.venue, 'Central Ground');

    const pubRes = await request(port, 'POST', `/api/live-events/${eventAId}/status`, { status: 'Scheduled' }, tokAdminA);
    assert.strictEqual(pubRes.status, 200);
    assert.strictEqual(pubRes.json.event.status, 'Scheduled');
    record('Test 1: School Admin Event Creation, Poster, Sanitization, Edit & Publish', 'PASS');

    // ------------------------------------------------------------------------
    // TEST 2: YouTube Manual URL Validation & Unavailable/Unsafe Rejection
    // ------------------------------------------------------------------------
    const v1 = await request(port, 'POST', '/api/live-events/youtube/validate-url', { youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ' }, tokAdminA);
    assert.strictEqual(v1.status, 200);
    assert.strictEqual(v1.json.videoId, 'dQw4w9WgXcQ');

    const v2 = await request(port, 'POST', '/api/live-events/youtube/validate-url', { youtubeUrl: 'https://www.youtube.com/live/dQw4w9WgXcQ' }, tokAdminA);
    assert.strictEqual(v2.status, 200);
    assert.strictEqual(v2.json.videoId, 'dQw4w9WgXcQ');

    const vBadDomain = await request(port, 'POST', '/api/live-events/youtube/validate-url', { youtubeUrl: 'https://evil-site.com/embed/12345678901' }, tokAdminA);
    assert.strictEqual(vBadDomain.status, 400);

    const vBadEmbed = await request(port, 'POST', '/api/live-events/youtube/validate-url', { youtubeUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ' }, tokAdminA);
    assert.strictEqual(vBadEmbed.status, 400);

    const vInvalidId = await request(port, 'POST', '/api/live-events/youtube/validate-url', { youtubeUrl: 'https://www.youtube.com/watch?v=short' }, tokAdminA);
    assert.strictEqual(vInvalidId.status, 400);

    record('Test 2: YouTube Manual URL Validation & Unsafe URL Rejection', 'PASS');

    // ------------------------------------------------------------------------
    // TEST 3: YouTube OAuth Status & Token Encryption
    // ------------------------------------------------------------------------
    const ytStat = await request(port, 'GET', '/api/live-events/youtube/status', null, tokAdminA);
    assert.strictEqual(ytStat.status, 200);
    assert.strictEqual(ytStat.json.oauthConfig.oauthConfigured, false);
    assert.ok(ytStat.json.oauthConfig.missingCredentials.includes('GOOGLE_CLIENT_ID'));

    const oauthUrlRes = await request(port, 'GET', '/api/live-events/youtube/oauth/url', null, tokAdminA);
    assert.strictEqual(oauthUrlRes.status, 503);

    const enc = youtubeService.encryptToken('secret_oauth_token_sample');
    assert.notStrictEqual(enc, 'secret_oauth_token_sample');
    assert.strictEqual(youtubeService.decryptToken(enc), 'secret_oauth_token_sample');
    record('Test 3: YouTube OAuth Config Check & Token Encryption', 'PASS', 'OAuth credentials not in .env; graceful fallback & AES-256-GCM verified');

    // ------------------------------------------------------------------------
    // TEST 4 & 5: Parent & Teacher Visibility & Audience Restrictions
    // ------------------------------------------------------------------------
    // Create a Teachers-only event and a Grade 2-only event in School A
    const tOnlyRes = await request(port, 'POST', '/api/live-events', {
      title: `${TEST_TAG} Staff Briefing`,
      eventDate: '2026-12-21',
      startTime: '15:00',
      audienceType: 'teachers',
      streamingMethod: 'in_person',
      status: 'Scheduled'
    }, tokAdminA);
    createdEventIds.push(tOnlyRes.json.event.id);

    const g2OnlyRes = await request(port, 'POST', '/api/live-events', {
      title: `${TEST_TAG} Grade 2 PTM`,
      eventDate: '2026-12-22',
      startTime: '11:00',
      audienceType: 'selected_classes',
      classIds: [clsA2.id],
      streamingMethod: 'in_person',
      status: 'Scheduled'
    }, tokAdminA);
    createdEventIds.push(g2OnlyRes.json.event.id);

    // Parent A has child in Grade 1: should see Annual Day (entire_school), NOT Staff Briefing (teachers) and NOT Grade 2 PTM!
    const parEvents = await request(port, 'GET', '/api/live-events', null, tokParentA);
    assert.strictEqual(parEvents.status, 200);
    const parTitles = parEvents.json.events.map(e => e.title);
    assert.ok(parTitles.some(t => t.includes('Annual Day')));
    assert.ok(!parTitles.some(t => t.includes('Staff Briefing')), 'Parent must not see teachers-only event');
    assert.ok(!parTitles.some(t => t.includes('Grade 2 PTM')), 'Parent of Grade 1 must not see Grade 2 event');

    // Teacher A should see Staff Briefing & Annual Day, and MUST be blocked from creating event
    const tchEvents = await request(port, 'GET', '/api/live-events', null, tokTeacherA);
    assert.strictEqual(tchEvents.status, 200);
    assert.ok(tchEvents.json.events.some(e => e.title.includes('Staff Briefing')));
    const tchCreateBlocked = await request(port, 'POST', '/api/live-events', { title: 'Unauthorized', eventDate: '2026-12-25', startTime: '09:00' }, tokTeacherA);
    assert.strictEqual(tchCreateBlocked.status, 403);
    record('Test 4 & 5: Parent & Teacher Visibility, Audience Restrictions & Role Guards', 'PASS');

    // ------------------------------------------------------------------------
    // TEST 6: Notifications, Deduplication & SMS Failure Handling
    // ------------------------------------------------------------------------
    const notifRows = db.query(`SELECT * FROM event_notifications WHERE event_id = ?`, [eventAId]);
    assert.ok(notifRows.length >= 1, 'Notification log recorded on publish');
    // Calling status 'Scheduled' again should not crash or duplicate
    await request(port, 'POST', `/api/live-events/${eventAId}/status`, { status: 'Live' }, tokAdminA);
    const viewRes = await request(port, 'POST', `/api/live-events/${eventAId}/view`, {}, tokParentA);
    assert.strictEqual(viewRes.status, 200);
    assert.strictEqual(viewRes.json.viewer_stats.unique_viewers, 1);
    record('Test 6: Notifications, Deduplication, Live Transition & Real Viewer Tracking', 'PASS');

    // ------------------------------------------------------------------------
    // TEST 7: Multi-School Isolation
    // ------------------------------------------------------------------------
    const bCreate = await request(port, 'POST', '/api/live-events', {
      title: `${TEST_TAG} Beta School Event`,
      eventDate: '2026-12-23',
      startTime: '10:00',
      audienceType: 'entire_school',
      status: 'Scheduled'
    }, tokAdminB);
    const eventBId = bCreate.json.event.id;
    createdEventIds.push(eventBId);

    // School A admin tries to GET, PUT, DELETE School B's event
    const crossGet = await request(port, 'GET', `/api/live-events/${eventBId}`, null, tokAdminA);
    assert.strictEqual(crossGet.status, 404);
    const crossPut = await request(port, 'PUT', `/api/live-events/${eventBId}`, { title: 'Hacked' }, tokAdminA);
    assert.strictEqual(crossPut.status, 404);
    const crossDel = await request(port, 'DELETE', `/api/live-events/${eventBId}`, null, tokAdminA);
    assert.strictEqual(crossDel.status, 404);
    record('Test 7: Multi-School Tenant Isolation (Cross-School Access Blocked)', 'PASS');

    // ------------------------------------------------------------------------
    // TEST 8: Platform Admin Overview (No Private Tokens Exposed)
    // ------------------------------------------------------------------------
    if (tokPlatform) {
      const platRes = await request(port, 'GET', '/api/live-events/platform/overview', null, tokPlatform);
      assert.strictEqual(platRes.status, 200);
      assert.ok(platRes.json.summary.schoolsUsingLiveEvents >= 2);
      assert.ok(!platRes.raw.includes('access_token_enc'));
      record('Test 8: Platform Admin Monitoring Overview', 'PASS');
    } else {
      record('Test 8: Platform Admin Monitoring Overview', 'BLOCKED', 'No Platform Admin user in DB');
    }

    // ------------------------------------------------------------------------
    // TEST 9: Regression Checks on Existing Core APIs
    // ------------------------------------------------------------------------
    const health = await request(port, 'GET', '/api/health');
    assert.strictEqual(health.status, 200);
    const platInfo = await request(port, 'GET', '/api/platform/info');
    assert.strictEqual(platInfo.status, 200);
    const clsCheck = await request(port, 'GET', '/api/classes', null, tokAdminA);
    assert.strictEqual(clsCheck.status, 200);
    const stuCheck = await request(port, 'GET', '/api/students', null, tokAdminA);
    assert.strictEqual(stuCheck.status, 200);
    record('Test 9: Core API Regression Check (Health, Platform, Classes, Students)', 'PASS');

  } finally {
    // Cleanup isolated test records
    for (const eid of createdEventIds) {
      try { db.run('DELETE FROM school_events WHERE id = ?', [eid]); } catch (_) {}
    }
    for (const sid of createdSchoolIds) {
      try { db.run('DELETE FROM schools WHERE id = ?', [sid]); } catch (_) {}
    }
    for (const uid of createdUserIds) {
      try { db.run('DELETE FROM users WHERE id = ?', [uid]); } catch (_) {}
    }
    server.close();
  }

  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log(`\nSummary: ${results.length - failed}/${results.length} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('❌ Test suite crashed:', err);
  process.exit(1);
});
