const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { WebSocketServer } = require('ws');
const db = require('../database/db');
const config = require('../config/env');

const rooms = new Map(); // key: `${schoolId}:${sessionId}` -> { schoolId, eventId, sessionId, publisher, viewers: Map<viewerId, ws>, reconnectTimer }

function getStreamSecret() {
  return process.env.STREAM_TOKEN_SECRET || config.jwtSecret;
}

function getIceServers() {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];
  if (process.env.TURN_URL) {
    const turn = { urls: process.env.TURN_URL };
    if (process.env.TURN_USERNAME) turn.username = process.env.TURN_USERNAME;
    if (process.env.TURN_CREDENTIAL) turn.credential = process.env.TURN_CREDENTIAL;
    iceServers.push(turn);
  }
  return iceServers;
}

function issueStreamToken({ userId, schoolId, eventId, sessionId, role, expiresIn = '15m' }) {
  return jwt.sign(
    {
      purpose: 'live_stream',
      userId: Number(userId),
      schoolId: Number(schoolId),
      eventId: Number(eventId),
      sessionId: String(sessionId),
      role // 'publisher' | 'viewer'
    },
    getStreamSecret(),
    { expiresIn }
  );
}

function verifyStreamToken(token) {
  try {
    const decoded = jwt.verify(token, getStreamSecret());
    if (!decoded || decoded.purpose !== 'live_stream' || !decoded.sessionId || !decoded.schoolId) {
      return null;
    }
    return decoded;
  } catch (_) {
    return null;
  }
}

function getOrCreateRoom(schoolId, eventId, sessionId) {
  const key = `${schoolId}:${sessionId}`;
  let room = rooms.get(key);
  if (!room) {
    room = {
      key,
      schoolId: Number(schoolId),
      eventId: Number(eventId),
      sessionId,
      publisher: null,
      viewers: new Map(),
      reconnectTimer: null
    };
    rooms.set(key, room);
  }
  return room;
}

function safeSend(ws, obj) {
  if (ws && ws.readyState === 1) {
    try {
      ws.send(JSON.stringify(obj));
    } catch (_) {}
  }
}

function endStreamRoom(schoolId, eventId, sessionId) {
  const key = `${schoolId}:${sessionId}`;
  const room = rooms.get(key);

  const session = db.get('SELECT * FROM live_stream_sessions WHERE session_id = ? AND school_id = ?', [sessionId, schoolId]);
  let durationSeconds = 0;
  if (session && session.started_at) {
    const rawTs = String(session.started_at);
    const isoUtc = rawTs.includes('T') ? (rawTs.endsWith('Z') ? rawTs : `${rawTs}Z`) : `${rawTs.replace(' ', 'T')}Z`;
    const startMs = new Date(isoUtc).getTime();
    if (!isNaN(startMs)) {
      durationSeconds = Math.max(0, Math.round((Date.now() - startMs) / 1000));
    }
  }

  db.run(
    `UPDATE live_stream_sessions
     SET status = 'ended', ended_at = CURRENT_TIMESTAMP, duration_seconds = ?, updated_at = CURRENT_TIMESTAMP
     WHERE session_id = ? AND school_id = ?`,
    [durationSeconds, sessionId, schoolId]
  );

  db.run(
    `UPDATE stream_participants
     SET is_connected = 0, left_at = COALESCE(left_at, CURRENT_TIMESTAMP)
     WHERE session_id = ? AND school_id = ?`,
    [sessionId, schoolId]
  );

  db.run(
    `UPDATE school_events
     SET status = 'Completed', updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND school_id = ? AND status IN ('Live', 'Scheduled')`,
    [eventId, schoolId]
  );

  if (room) {
    if (room.reconnectTimer) {
      clearTimeout(room.reconnectTimer);
      room.reconnectTimer = null;
    }
    for (const [, vWs] of room.viewers.entries()) {
      safeSend(vWs, { type: 'stream-ended', sessionId, durationSeconds });
      try { vWs.close(1000, 'Stream ended'); } catch (_) {}
    }
    room.viewers.clear();
    if (room.publisher) {
      safeSend(room.publisher, { type: 'stream-ended', sessionId, durationSeconds });
    }
    rooms.delete(key);
  }

  return { durationSeconds };
}

function attachWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws/live-stream') {
        return;
      }

      const token = url.searchParams.get('token') || '';
      const claims = verifyStreamToken(token);
      if (!claims) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const session = db.get(
        'SELECT * FROM live_stream_sessions WHERE session_id = ? AND school_id = ? AND event_id = ?',
        [claims.sessionId, claims.schoolId, claims.eventId]
      );
      if (!session || session.status === 'ended') {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        ws.claims = claims;
        wss.emit('connection', ws, request);
      });
    } catch (_) {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const { userId, schoolId, eventId, sessionId, role } = ws.claims;
    const room = getOrCreateRoom(schoolId, eventId, sessionId);

    if (role === 'publisher') {
      if (room.reconnectTimer) {
        clearTimeout(room.reconnectTimer);
        room.reconnectTimer = null;
      }
      room.publisher = ws;

      db.run(
        `UPDATE live_stream_sessions
         SET status = 'live', started_at = COALESCE(started_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP
         WHERE session_id = ? AND school_id = ?`,
        [sessionId, schoolId]
      );
      db.run(
        `UPDATE school_events SET status = 'Live', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND school_id = ?`,
        [eventId, schoolId]
      );

      safeSend(ws, {
        type: 'publisher-connected',
        sessionId,
        viewerCount: room.viewers.size,
        viewerIds: [...room.viewers.keys()]
      });

      for (const [vId, vWs] of room.viewers.entries()) {
        safeSend(vWs, { type: 'publisher-ready', sessionId });
        safeSend(ws, { type: 'viewer-joined', viewerId: vId, viewerCount: room.viewers.size });
      }
    } else {
      const viewerId = `v_${userId}_${crypto.randomBytes(4).toString('hex')}`;
      ws.viewerId = viewerId;
      room.viewers.set(viewerId, ws);

      db.run(
        `INSERT INTO stream_participants (session_id, school_id, user_id, role, is_connected)
         VALUES (?, ?, ?, 'viewer', 1)`,
        [sessionId, schoolId, userId]
      );
      db.run(
        `UPDATE live_stream_sessions
         SET peak_viewers = MAX(peak_viewers, ?)
         WHERE session_id = ? AND school_id = ?`,
        [room.viewers.size, sessionId, schoolId]
      );

      safeSend(ws, {
        type: 'viewer-connected',
        viewerId,
        sessionId,
        publisherOnline: Boolean(room.publisher && room.publisher.readyState === 1)
      });

      if (room.publisher && room.publisher.readyState === 1) {
        safeSend(room.publisher, {
          type: 'viewer-joined',
          viewerId,
          viewerCount: room.viewers.size
        });
      }
    }

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
      if (!msg || typeof msg.type !== 'string') return;

      if (role === 'publisher') {
        if (msg.type === 'offer' && msg.targetViewerId && msg.sdp) {
          const targetWs = room.viewers.get(msg.targetViewerId);
          safeSend(targetWs, { type: 'offer', sdp: msg.sdp, sessionId });
        } else if (msg.type === 'ice-candidate' && msg.targetViewerId && msg.candidate) {
          const targetWs = room.viewers.get(msg.targetViewerId);
          safeSend(targetWs, { type: 'ice-candidate', candidate: msg.candidate });
        } else if (msg.type === 'media-state') {
          db.run(
            `UPDATE live_stream_sessions SET mic_muted = ?, camera_enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE session_id = ? AND school_id = ?`,
            [msg.micMuted ? 1 : 0, msg.cameraEnabled === false ? 0 : 1, sessionId, schoolId]
          );
          for (const [, vWs] of room.viewers.entries()) {
            safeSend(vWs, { type: 'media-state', micMuted: Boolean(msg.micMuted), cameraEnabled: msg.cameraEnabled !== false });
          }
        } else if (msg.type === 'end-broadcast') {
          endStreamRoom(schoolId, eventId, sessionId);
        }
      } else if (role === 'viewer') {
        if (msg.type === 'answer' && msg.sdp && room.publisher) {
          safeSend(room.publisher, { type: 'answer', viewerId: ws.viewerId, sdp: msg.sdp });
        } else if (msg.type === 'ice-candidate' && msg.candidate && room.publisher) {
          safeSend(room.publisher, { type: 'ice-candidate', viewerId: ws.viewerId, candidate: msg.candidate });
        }
      }
    });

    ws.on('close', () => {
      if (role === 'publisher' && room.publisher === ws) {
        room.publisher = null;
        const sess = db.get('SELECT status FROM live_stream_sessions WHERE session_id = ?', [sessionId]);
        if (sess && sess.status !== 'ended') {
          db.run(
            `UPDATE live_stream_sessions SET status = 'reconnecting', updated_at = CURRENT_TIMESTAMP WHERE session_id = ? AND school_id = ?`,
            [sessionId, schoolId]
          );
          for (const [, vWs] of room.viewers.entries()) {
            safeSend(vWs, { type: 'publisher-reconnecting', sessionId });
          }
          // Grace period: 30s for publisher network drop before ending
          room.reconnectTimer = setTimeout(() => {
            if (!room.publisher) {
              endStreamRoom(schoolId, eventId, sessionId);
            }
          }, 30000);
          if (room.reconnectTimer.unref) room.reconnectTimer.unref();
        }
      } else if (role === 'viewer' && ws.viewerId) {
        room.viewers.delete(ws.viewerId);
        db.run(
          `UPDATE stream_participants SET is_connected = 0, left_at = CURRENT_TIMESTAMP
           WHERE session_id = ? AND school_id = ? AND user_id = ? AND is_connected = 1`,
          [sessionId, schoolId, userId]
        );
        if (room.publisher) {
          safeSend(room.publisher, {
            type: 'viewer-left',
            viewerId: ws.viewerId,
            viewerCount: room.viewers.size
          });
        }
      }
    });
  });

  return wss;
}

function getRoomStatus(schoolId, sessionId) {
  const room = rooms.get(`${schoolId}:${sessionId}`);
  return {
    publisherOnline: Boolean(room && room.publisher && room.publisher.readyState === 1),
    activeViewers: room ? room.viewers.size : 0
  };
}

module.exports = {
  issueStreamToken,
  verifyStreamToken,
  getIceServers,
  attachWebSocketServer,
  endStreamRoom,
  getRoomStatus
};
