const http = require('http');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const WebSocket = require('ws');
const db = require('./database/db');
const config = require('./config/env');
const app = require('./app');
const webrtcSignallingService = require('./services/webrtcSignallingService');

const results = [];
function rec(name, status, detail = '') {
  results.push({ name, status, detail });
  console.log(`${status === 'PASS' ? '✅' : '❌'} [${status}] ${name}${detail ? ' — ' + detail : ''}`);
}

function req(port, method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (data) headers['Content-Length'] = Buffer.byteLength(data);
    const r = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch (_) {}
        resolve({ status: res.statusCode, json, raw });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

function waitForMsg(ws, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('WebSocket message timeout')), timeoutMs);
    function onMsg(raw) {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
      if (predicate(msg)) {
        clearTimeout(t);
        ws.off('message', onMsg);
        resolve(msg);
      }
    }
    ws.on('message', onMsg);
  });
}

async function run() {
  const server = http.createServer(app);
  webrtcSignallingService.attachWebSocketServer(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log(`\n🚀 WebRTC Signalling E2E Server on http://127.0.0.1:${port}\n`);

  const createdSchools = [];
  const createdUsers = [];
  const createdEvents = [];

  try {
    const uniq = String(Date.now()).slice(-7);
    const trialEnds = new Date(Date.now() + 7 * 86400000).toISOString();
    const sA = db.run(`INSERT INTO schools (code, name, display_name, email, phone, status, subscription_status, trial_ends_at) VALUES (?, ?, ?, ?, ?, 'ACTIVE', 'TRIAL', ?)`,
      [`GRX-WR-A-${uniq}`, `wra_${uniq}@test.local`, `wra_${uniq}@test.local`, `wra_${uniq}@test.local`, `952${uniq}`, trialEnds]).lastInsertRowid;
    const sB = db.run(`INSERT INTO schools (code, name, display_name, email, phone, status, subscription_status, trial_ends_at) VALUES (?, ?, ?, ?, ?, 'ACTIVE', 'TRIAL', ?)`,
      [`GRX-WR-B-${uniq}`, `wrb_${uniq}@test.local`, `wrb_${uniq}@test.local`, `wrb_${uniq}@test.local`, `953${uniq}`, trialEnds]).lastInsertRowid;
    createdSchools.push(sA, sB);
    db.seedClassesAndSections(sA);
    db.seedClassesAndSections(sB);

    const hash = bcrypt.hashSync('Test1234!', 10);
    const uAdmA = db.run(`INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'SCHOOL_ADMIN', 'active', ?)`,
      [`admA_${uniq}`, `admA_${uniq}@test.local`, `954${uniq}`, hash, sA]).lastInsertRowid;
    const uParA = db.run(`INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'PARENT', 'active', ?)`,
      [`parA_${uniq}`, `parA_${uniq}@test.local`, `955${uniq}`, hash, sA]).lastInsertRowid;
    const uParB = db.run(`INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'PARENT', 'active', ?)`,
      [`parB_${uniq}`, `parB_${uniq}@test.local`, `956${uniq}`, hash, sB]).lastInsertRowid;
    createdUsers.push(uAdmA, uParA, uParB);

    const clsA1 = db.get('SELECT id FROM classes WHERE school_id = ? AND grade_level = 1', [sA]);
    const secA1 = db.get('SELECT id FROM sections WHERE class_id = ? LIMIT 1', [clsA1.id]);
    const clsA2 = db.get('SELECT id FROM classes WHERE school_id = ? AND grade_level = 2', [sA]);
    const parAId = db.run(`INSERT INTO parents (user_id, name, mobile, email) VALUES (?, 'Parent A', ?, 'pa@test.local')`, [uParA, `955${uniq}`]).lastInsertRowid;
    db.run(`INSERT INTO students (school_id, admission_no, roll_no, first_name, last_name, dob, gender, class_id, section_id, parent_id, parent_mobile, status) VALUES (?, ?, '1', 'Kid', 'A', '2019-01-01', 'male', ?, ?, ?, ?, 'active')`,
      [sA, `WR-ADM-${uniq}`, clsA1.id, secA1.id, parAId, `955${uniq}`]);

    const tokAdmA = jwt.sign({ userId: uAdmA, role: 'SCHOOL_ADMIN' }, config.jwtSecret, { expiresIn: '1h' });
    const tokParA = jwt.sign({ userId: uParA, role: 'PARENT' }, config.jwtSecret, { expiresIn: '1h' });
    const tokParB = jwt.sign({ userId: uParB, role: 'PARENT' }, config.jwtSecret, { expiresIn: '1h' });

    // 1. Create Direct Camera Event
    const evRes = await req(port, 'POST', '/api/live-events', {
      title: `Direct Camera Assembly ${uniq}`,
      eventDate: '2026-12-20',
      startTime: '09:00',
      audienceType: 'entire_school',
      streamingMethod: 'direct_camera',
      status: 'Scheduled'
    }, tokAdmA);
    assert.strictEqual(evRes.status, 201);
    const eventId = evRes.json.event.id;
    createdEvents.push(eventId);
    rec('Direct Camera Event Creation', 'PASS', `Created direct_camera event ${eventId}`);

    // 2. Start Stream Session & Connect Publisher WebSocket
    const sessRes = await req(port, 'POST', `/api/live-events/${eventId}/stream/session`, {}, tokAdmA);
    assert.strictEqual(sessRes.status, 201);
    assert.ok(sessRes.json.sessionId.startsWith(`STRM-${sA}-${eventId}-`));
    assert.ok(sessRes.json.streamToken);

    const pubWs = new WebSocket(`ws://127.0.0.1:${port}${sessRes.json.wsPath}?token=${encodeURIComponent(sessRes.json.streamToken)}`);
    const pubConnected = await waitForMsg(pubWs, m => m.type === 'publisher-connected');
    assert.strictEqual(pubConnected.sessionId, sessRes.json.sessionId);
    rec('Publisher WebSocket Auth & Session Live', 'PASS', `Session ${sessRes.json.sessionId} live`);

    // 3. Viewer Join & WebRTC Offer/Answer/ICE/Media-State Signalling
    const joinRes = await req(port, 'POST', `/api/live-events/${eventId}/stream/join`, {}, tokParA);
    assert.strictEqual(joinRes.status, 200);
    const viewWs = new WebSocket(`ws://127.0.0.1:${port}${joinRes.json.wsPath}?token=${encodeURIComponent(joinRes.json.streamToken)}`);

    const [pubSawViewer, viewConnected] = await Promise.all([
      waitForMsg(pubWs, m => m.type === 'viewer-joined'),
      waitForMsg(viewWs, m => m.type === 'viewer-connected')
    ]);
    assert.strictEqual(viewConnected.publisherOnline, true);

    // Exchange SDP offer -> answer & media-state
    const offerWait = waitForMsg(viewWs, m => m.type === 'offer');
    pubWs.send(JSON.stringify({ type: 'offer', targetViewerId: pubSawViewer.viewerId, sdp: { type: 'offer', sdp: 'v=0-mock-sdp' } }));
    const gotOffer = await offerWait;
    assert.strictEqual(gotOffer.sdp.sdp, 'v=0-mock-sdp');

    const ansWait = waitForMsg(pubWs, m => m.type === 'answer');
    viewWs.send(JSON.stringify({ type: 'answer', sdp: { type: 'answer', sdp: 'v=0-mock-answer' } }));
    const gotAns = await ansWait;
    assert.strictEqual(gotAns.sdp.sdp, 'v=0-mock-answer');

    const mediaWait = waitForMsg(viewWs, m => m.type === 'media-state');
    pubWs.send(JSON.stringify({ type: 'media-state', micMuted: true, cameraEnabled: false }));
    const gotMedia = await mediaWait;
    assert.strictEqual(gotMedia.micMuted, true);
    assert.strictEqual(gotMedia.cameraEnabled, false);
    rec('WebRTC Signalling (Offer, Answer, Media State)', 'PASS', 'Full SDP & mute/camera state exchange verified');

    // 4. Multi-School & Audience Security Checks
    const crossJoin = await req(port, 'POST', `/api/live-events/${eventId}/stream/join`, {}, tokParB);
    assert.strictEqual(crossJoin.status, 403, 'School B parent must be blocked from School A stream');

    const g2Event = await req(port, 'POST', '/api/live-events', {
      title: `Grade 2 Direct Only ${uniq}`,
      eventDate: '2026-12-20',
      startTime: '11:00',
      audienceType: 'selected_classes',
      classIds: [clsA2.id],
      streamingMethod: 'direct_camera',
      status: 'Live'
    }, tokAdmA);
    createdEvents.push(g2Event.json.event.id);
    const audBlocked = await req(port, 'POST', `/api/live-events/${g2Event.json.event.id}/stream/join`, {}, tokParA);
    assert.strictEqual(audBlocked.status, 403, 'Grade 1 parent must be blocked from Grade 2 stream');

    // Invalid WebSocket token rejected
    const badWsCode = await new Promise((resolve) => {
      const badWs = new WebSocket(`ws://127.0.0.1:${port}/ws/live-stream?token=invalid_token`);
      badWs.on('unexpected-response', (_, res) => resolve(res.statusCode));
      badWs.on('error', () => resolve(401));
    });
    assert.strictEqual(badWsCode, 401);
    rec('Multi-School & Token Security Isolation', 'PASS', 'Cross-school (403), audience restriction (403) & invalid WS token (401) enforced');

    // 5. Network Drop & Reconnection Handling
    const reconWait = waitForMsg(viewWs, m => m.type === 'publisher-reconnecting');
    pubWs.close();
    await reconWait;
    const statusReconn = await req(port, 'GET', `/api/live-events/${eventId}/stream/status`, null, tokParA);
    assert.strictEqual(statusReconn.json.status, 'reconnecting');

    const pubWs2 = new WebSocket(`ws://127.0.0.1:${port}${sessRes.json.wsPath}?token=${encodeURIComponent(sessRes.json.streamToken)}`);
    const readyWait = waitForMsg(viewWs, m => m.type === 'publisher-ready');
    await waitForMsg(pubWs2, m => m.type === 'publisher-connected');
    await readyWait;
    rec('Network Drop & Publisher Reconnection', 'PASS', 'Reconnecting state & publisher-ready recovery verified');

    // 6. End Broadcast & Stream Ended Notification
    const endedWait = waitForMsg(viewWs, m => m.type === 'stream-ended');
    const endRes = await req(port, 'POST', `/api/live-events/${eventId}/stream/end`, {}, tokAdmA);
    assert.strictEqual(endRes.status, 200);
    await endedWait;
    assert.strictEqual(endRes.json.session.status, 'ended');
    pubWs2.close();
    viewWs.close();
    rec('End Broadcast & Viewer Stream-Ended Sync', 'PASS', `Session ended cleanly, duration=${endRes.json.durationSeconds}s`);

  } finally {
    for (const eid of createdEvents) { try { db.run('DELETE FROM school_events WHERE id = ?', [eid]); } catch (_) {} }
    for (const sid of createdSchools) { try { db.run('DELETE FROM schools WHERE id = ?', [sid]); } catch (_) {} }
    for (const uid of createdUsers) { try { db.run('DELETE FROM users WHERE id = ?', [uid]); } catch (_) {} }
    server.close();
  }

  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log(`\nWebRTC E2E Summary: ${results.length - failed}/${results.length} passed, ${failed} failed.\n`);
  if (failed > 0) process.exit(1);
}

run().catch(err => {
  console.error('❌ WebRTC E2E crashed:', err);
  process.exit(1);
});
