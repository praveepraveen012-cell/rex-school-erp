const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const router = express.Router();
const db = require('../database/db');
const authenticate = require('../middleware/auth');
const { requireSchoolAdmin } = require('../middleware/roles');
const auditService = require('../services/auditService');
const youtubeService = require('../services/youtubeService');
const liveEventNotificationService = require('../services/liveEventNotificationService');
const webrtcSignallingService = require('../services/webrtcSignallingService');

const POSTERS_DIR = path.resolve(process.cwd(), 'uploads', 'event-posters');
if (!fs.existsSync(POSTERS_DIR)) {
  fs.mkdirSync(POSTERS_DIR, { recursive: true });
}

const VALID_CATEGORIES = [
  'Annual Day celebrations',
  'Sports Day',
  'Cultural programmes',
  'School functions',
  'Independence Day celebrations',
  'Republic Day celebrations',
  'Parent-Teacher Meetings',
  'Guest lectures',
  'Special announcements',
  'Other school events'
];

const VALID_STATUSES = ['Draft', 'Scheduled', 'Live', 'Completed', 'Cancelled'];
const VALID_AUDIENCES = ['all_students_parents', 'selected_classes', 'selected_sections', 'teachers', 'entire_school'];
const VALID_STREAM_METHODS = ['youtube_url', 'youtube_oauth', 'direct_camera', 'in_person'];

function sanitizeText(val, maxLen = 2000) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, maxLen);
}

function isPlatformAdminUser(user) {
  return Boolean(user && (user.role === 'PLATFORM_ADMIN' || (user.role === 'SUPER_ADMIN' && !user.school_id)));
}

function isSchoolAdminUser(user) {
  return Boolean(user && (user.role === 'SCHOOL_ADMIN' || (user.role === 'SUPER_ADMIN' && user.school_id)));
}

function savePosterBase64(posterBase64, schoolId) {
  if (!posterBase64 || typeof posterBase64 !== 'string') return null;
  const match = posterBase64.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Invalid poster image format. Only PNG, JPG, JPEG, and WEBP base64 images are allowed.');
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) {
    throw new Error('Poster image exceeds 5MB maximum size limit.');
  }
  const filename = `poster_${schoolId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const fullPath = path.join(POSTERS_DIR, filename);
  fs.writeFileSync(fullPath, buf);
  return {
    filename,
    fullPath,
    posterUrl: `/api/live-events/posters/${filename}`
  };
}

function hydrateEventRow(row, includeViewerDetails = false) {
  if (!row) return null;
  const audienceRows = db.query(
    `SELECT ea.id, ea.audience_type, ea.class_id, ea.section_id, c.name as class_name, s.name as section_name
     FROM event_audience ea
     LEFT JOIN classes c ON ea.class_id = c.id
     LEFT JOIN sections s ON ea.section_id = s.id
     WHERE ea.event_id = ?`,
    [row.id]
  );

  const stream = db.get(
    `SELECT youtube_url, youtube_video_id, youtube_broadcast_id, embed_url,
            youtube_stream_status, stream_title, stream_thumbnail, last_checked_at, last_error
     FROM event_stream_details WHERE event_id = ?`,
    [row.id]
  );

  const viewerStats = db.get(
    `SELECT COUNT(*) as unique_viewers, COALESCE(SUM(view_count), 0) as total_views
     FROM event_viewer_logs WHERE event_id = ?`,
    [row.id]
  ) || { unique_viewers: 0, total_views: 0 };

  let viewers = undefined;
  if (includeViewerDetails) {
    viewers = db.query(
      `SELECT evl.user_id, evl.user_role, evl.first_viewed_at, evl.last_viewed_at, evl.view_count, u.username
       FROM event_viewer_logs evl
       JOIN users u ON evl.user_id = u.id
       WHERE evl.event_id = ?
       ORDER BY evl.last_viewed_at DESC LIMIT 50`,
      [row.id]
    );
  }

  const directSession = db.get(
    `SELECT session_id, status, started_at, ended_at, duration_seconds, mic_muted, camera_enabled, peak_viewers
     FROM live_stream_sessions
     WHERE event_id = ?
     ORDER BY id DESC LIMIT 1`,
    [row.id]
  );

  return {
    ...row,
    replay_enabled: Boolean(row.replay_enabled),
    teacher_manage_allowed: Boolean(row.teacher_manage_allowed),
    audience: audienceRows,
    direct_stream: directSession ? {
      ...directSession,
      ...webrtcSignallingService.getRoomStatus(row.school_id, directSession.session_id)
    } : null,
    stream: stream || {
      youtube_url: '',
      youtube_video_id: '',
      youtube_broadcast_id: '',
      embed_url: '',
      youtube_stream_status: 'unverified',
      stream_title: '',
      stream_thumbnail: '',
      last_checked_at: null,
      last_error: ''
    },
    viewer_stats: {
      unique_viewers: viewerStats.unique_viewers || 0,
      total_views: viewerStats.total_views || 0
    },
    ...(viewers !== undefined ? { viewers } : {})
  };
}

function canUserAccessEvent(user, req, eventRow) {
  if (!eventRow) return false;
  // Multi-tenant isolation
  if (!isPlatformAdminUser(user) && Number(eventRow.school_id) !== Number(req.schoolId)) {
    return false;
  }

  if (isSchoolAdminUser(user)) {
    return true;
  }

  if (user.role === 'TEACHER') {
    if (eventRow.status === 'Draft') {
      return Boolean(eventRow.teacher_manage_allowed && Number(eventRow.created_by) === Number(user.id));
    }
    if (eventRow.audience_type === 'entire_school' || eventRow.audience_type === 'teachers') {
      return true;
    }
    if (eventRow.audience_type === 'selected_classes' || eventRow.audience_type === 'selected_sections') {
      const assignments = (req.teacher && req.teacher.assignments) || [];
      const audRows = db.query('SELECT class_id, section_id FROM event_audience WHERE event_id = ?', [eventRow.id]);
      if (eventRow.audience_type === 'selected_sections') {
        const secSet = new Set(assignments.map(a => Number(a.section_id)));
        return audRows.some(a => a.section_id && secSet.has(Number(a.section_id)));
      }
      const clsSet = new Set(assignments.map(a => Number(a.class_id)));
      return audRows.some(a => a.class_id && clsSet.has(Number(a.class_id)));
    }
    return false;
  }

  if (user.role === 'PARENT') {
    if (eventRow.status === 'Draft') return false;
    if (eventRow.audience_type === 'entire_school' || eventRow.audience_type === 'all_students_parents') {
      return true;
    }
    if (eventRow.audience_type === 'teachers') {
      return false;
    }
    if (eventRow.audience_type === 'selected_classes' || eventRow.audience_type === 'selected_sections') {
      const students = (req.parent && req.parent.students) || [];
      const audRows = db.query('SELECT class_id, section_id FROM event_audience WHERE event_id = ?', [eventRow.id]);
      if (eventRow.audience_type === 'selected_sections') {
        const secSet = new Set(students.map(s => Number(s.section_id)));
        return audRows.some(a => a.section_id && secSet.has(Number(a.section_id)));
      }
      const clsSet = new Set(students.map(s => Number(s.class_id)));
      return audRows.some(a => a.class_id && clsSet.has(Number(a.class_id)));
    }
    return false;
  }

  return false;
}

// ============================================================================
// PUBLIC / UN-AUTHED ROUTES (Poster Image Serving & Google OAuth Callback)
// ============================================================================

// GET /api/live-events/posters/:filename - Serve sanitized uploaded event poster
router.get('/posters/:filename', (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return res.status(400).json({ success: false, error: 'Invalid poster filename.' });
  }
  const filePath = path.join(POSTERS_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, error: 'Poster not found.' });
  }
  const ext = path.extname(safeName).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return fs.createReadStream(filePath).pipe(res);
});

// GET /api/live-events/youtube/oauth/callback - Google OAuth 2.0 callback
router.get('/youtube/oauth/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) {
    return res.status(400).send(`<html><body style="font-family:sans-serif;padding:40px;"><h2>YouTube Connection Cancelled</h2><p>${sanitizeText(error, 200)}</p><p>You may close this window and return to Grexio School Management.</p></body></html>`);
  }
  if (!code || !state) {
    return res.status(400).send(`<html><body style="font-family:sans-serif;padding:40px;"><h2>Invalid OAuth Callback</h2><p>Missing authorization code or state parameter.</p></body></html>`);
  }
  try {
    const result = await youtubeService.handleOAuthCallback(String(code), String(state));
    if (!result.success) {
      return res.status(400).send(`<html><body style="font-family:sans-serif;padding:40px;"><h2>YouTube Connection Failed</h2><p>${sanitizeText(result.error, 300)}</p></body></html>`);
    }
    return res.send(`<html><body style="font-family:sans-serif;padding:40px;text-align:center;"><h2 style="color:#059669;">YouTube Channel Connected!</h2><p>Channel: <strong>${sanitizeText(result.channelTitle, 150)}</strong></p><p>You can close this window and refresh YouTube Channel Settings in Grexotix.</p><script>if(window.opener){window.opener.postMessage({type:'GREXOTIX_YT_CONNECTED',channelTitle:${JSON.stringify(result.channelTitle)}},'*');}</script></body></html>`);
  } catch (err) {
    return res.status(500).send(`<html><body style="font-family:sans-serif;padding:40px;"><h2>OAuth Error</h2><p>${sanitizeText(err.message, 300)}</p></body></html>`);
  }
});

// ============================================================================
// AUTHENTICATED ROUTES
// ============================================================================
router.use(authenticate);

// ----------------------------------------------------------------------------
// PLATFORM ADMIN MONITORING (No private YouTube tokens exposed!)
// ----------------------------------------------------------------------------
router.get('/platform/overview', (req, res) => {
  if (!isPlatformAdminUser(req.user)) {
    return res.status(403).json({ success: false, error: 'Platform Admin privileges required.' });
  }

  const schoolsUsing = db.get(`SELECT COUNT(DISTINCT school_id) as count FROM school_events`);
  const totals = db.get(
    `SELECT
       COUNT(*) as total_events,
       SUM(CASE WHEN status = 'Draft' THEN 1 ELSE 0 END) as draft_count,
       SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END) as scheduled_count,
       SUM(CASE WHEN status = 'Live' THEN 1 ELSE 0 END) as live_count,
       SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed_count,
       SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) as cancelled_count
     FROM school_events`
  );

  const bySchool = db.query(
    `SELECT s.id as school_id, s.code as school_code, COALESCE(s.display_name, s.name) as school_name,
            COUNT(e.id) as total_events,
            SUM(CASE WHEN e.status = 'Scheduled' THEN 1 ELSE 0 END) as scheduled_count,
            SUM(CASE WHEN e.status = 'Live' THEN 1 ELSE 0 END) as live_count,
            SUM(CASE WHEN e.status = 'Completed' THEN 1 ELSE 0 END) as completed_count,
            yt.connection_status as youtube_connection_status,
            yt.channel_title as youtube_channel_title
     FROM schools s
     LEFT JOIN school_events e ON s.id = e.school_id
     LEFT JOIN school_youtube_connections yt ON s.id = yt.school_id
     GROUP BY s.id
     HAVING total_events > 0 OR yt.id IS NOT NULL
     ORDER BY live_count DESC, scheduled_count DESC, total_events DESC`
  );

  const integrationErrors = db.query(
    `SELECT * FROM (
       SELECT 'youtube_connection' as source, yt.school_id, COALESCE(s.display_name, s.name) as school_name,
              yt.last_error as error_message, yt.updated_at as updated_at
       FROM school_youtube_connections yt
       JOIN schools s ON yt.school_id = s.id
       WHERE yt.last_error IS NOT NULL AND yt.last_error != ''
       UNION ALL
       SELECT 'stream_check' as source, esd.school_id, COALESCE(s.display_name, s.name) as school_name,
              esd.last_error as error_message, esd.updated_at as updated_at
       FROM event_stream_details esd
       JOIN schools s ON esd.school_id = s.id
       WHERE esd.last_error IS NOT NULL AND esd.last_error != ''
     ) ORDER BY updated_at DESC LIMIT 30`
  );

  return res.json({
    success: true,
    summary: {
      schoolsUsingLiveEvents: schoolsUsing ? schoolsUsing.count : 0,
      ...(totals || { total_events: 0, draft_count: 0, scheduled_count: 0, live_count: 0, completed_count: 0, cancelled_count: 0 })
    },
    bySchool,
    integrationErrors,
    oauthConfig: youtubeService.getOAuthConfigStatus()
  });
});

// ----------------------------------------------------------------------------
// YOUTUBE CHANNEL SETTINGS & VALIDATION (Per-School Isolated)
// ----------------------------------------------------------------------------

// GET /api/live-events/youtube/status
router.get('/youtube/status', (req, res) => {
  if (!req.schoolId) {
    return res.status(400).json({ success: false, error: 'School workspace context is required.' });
  }
  const oauthConfig = youtubeService.getOAuthConfigStatus();
  const conn = db.get(
    `SELECT id, school_id, connection_type, channel_id, channel_title, channel_thumbnail,
            token_expires_at, scope, live_streaming_eligible, connection_status, last_error, connected_at, updated_at
     FROM school_youtube_connections WHERE school_id = ?`,
    [req.schoolId]
  );

  return res.json({
    success: true,
    oauthConfig,
    connection: conn || {
      school_id: req.schoolId,
      connection_status: 'disconnected',
      channel_id: '',
      channel_title: '',
      live_streaming_eligible: 0
    }
  });
});

// GET /api/live-events/youtube/oauth/url
router.get('/youtube/oauth/url', requireSchoolAdmin, (req, res) => {
  if (!req.schoolId) {
    return res.status(400).json({ success: false, error: 'School context is required.' });
  }
  const result = youtubeService.getOAuthConsentUrl(req.schoolId, req.user.id);
  if (!result.configured) {
    return res.status(503).json({
      success: false,
      configured: false,
      error: result.error,
      missingCredentials: result.missingCredentials,
      requiredEnvVars: youtubeService.getOAuthConfigStatus().requiredEnvVars
    });
  }
  return res.json({ success: true, configured: true, authUrl: result.url });
});

// POST /api/live-events/youtube/disconnect
router.post('/youtube/disconnect', requireSchoolAdmin, (req, res) => {
  if (!req.schoolId) {
    return res.status(400).json({ success: false, error: 'School context is required.' });
  }
  db.run(
    `UPDATE school_youtube_connections
     SET access_token_enc = '', refresh_token_enc = '', connection_status = 'disconnected',
         last_error = '', updated_at = CURRENT_TIMESTAMP
     WHERE school_id = ?`,
    [req.schoolId]
  );

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'YOUTUBE_DISCONNECTED',
    module: 'LIVE_EVENTS',
    recordId: req.schoolId,
    details: `School ${req.schoolId} disconnected its YouTube channel`,
    ipAddress: req.ip
  });

  return res.json({ success: true, message: 'YouTube channel disconnected for your school.' });
});

// POST /api/live-events/youtube/validate-url
router.post('/youtube/validate-url', requireSchoolAdmin, async (req, res) => {
  const { youtubeUrl } = req.body;
  const parsed = youtubeService.parseAndValidateYouTubeUrl(youtubeUrl);
  if (!parsed.valid) {
    return res.status(400).json({ success: false, valid: false, error: parsed.error });
  }

  const verification = await youtubeService.verifyYouTubeVideoStatus(parsed.videoId, req.schoolId);
  return res.json({
    success: true,
    valid: true,
    videoId: parsed.videoId,
    canonicalUrl: parsed.canonicalUrl,
    embedUrl: parsed.embedUrl,
    streamStatus: verification.status,
    streamTitle: verification.streamTitle || '',
    streamThumbnail: verification.streamThumbnail || '',
    warning: verification.error || ''
  });
});

// ----------------------------------------------------------------------------
// LIVE EVENTS CRUD & LIFECYCLE
// ----------------------------------------------------------------------------

// GET /api/live-events - List events strictly isolated by school & audience
router.get('/', (req, res) => {
  if (!req.schoolId && !isPlatformAdminUser(req.user)) {
    return res.status(400).json({ success: false, error: 'School workspace context is required.' });
  }

  const targetSchoolId = isPlatformAdminUser(req.user) && req.query.schoolId
    ? Number(req.query.schoolId)
    : Number(req.schoolId);

  if (!targetSchoolId) {
    return res.json({ success: true, count: 0, events: [] });
  }

  const rows = db.query(
    `SELECT e.*, COALESCE(s.display_name, s.name) as school_name, u.username as creator_name
     FROM school_events e
     JOIN schools s ON e.school_id = s.id
     LEFT JOIN users u ON e.created_by = u.id
     WHERE e.school_id = ?
     ORDER BY
       CASE e.status WHEN 'Live' THEN 1 WHEN 'Scheduled' THEN 2 WHEN 'Draft' THEN 3 WHEN 'Completed' THEN 4 ELSE 5 END,
       e.event_date DESC, e.start_time ASC`,
    [targetSchoolId]
  );

  const visibleRows = rows.filter(r => canUserAccessEvent(req.user, req, r));
  const includeViewers = isSchoolAdminUser(req.user);
  const events = visibleRows.map(r => hydrateEventRow(r, includeViewers));

  return res.json({
    success: true,
    count: events.length,
    categories: VALID_CATEGORIES,
    events
  });
});

// GET /api/live-events/:id - Get single event details (strictly isolated)
router.get('/:id', async (req, res) => {
  const eventId = Number(req.params.id);
  if (!eventId) {
    return res.status(400).json({ success: false, error: 'Invalid event ID.' });
  }

  const row = db.get(
    `SELECT e.*, COALESCE(s.display_name, s.name) as school_name, u.username as creator_name
     FROM school_events e
     JOIN schools s ON e.school_id = s.id
     LEFT JOIN users u ON e.created_by = u.id
     WHERE e.id = ?`,
    [eventId]
  );

  if (!row || !canUserAccessEvent(req.user, req, row)) {
    return res.status(404).json({ success: false, error: 'Live event not found or access denied.' });
  }

  // Optionally refresh YouTube stream status if requested
  if (req.query.refreshStream === '1') {
    const stream = db.get('SELECT * FROM event_stream_details WHERE event_id = ?', [row.id]);
    if (stream && stream.youtube_video_id) {
      const check = await youtubeService.verifyYouTubeVideoStatus(stream.youtube_video_id, row.school_id);
      db.run(
        `UPDATE event_stream_details
         SET youtube_stream_status = ?, stream_title = COALESCE(NULLIF(?, ''), stream_title),
             stream_thumbnail = COALESCE(NULLIF(?, ''), stream_thumbnail),
             last_checked_at = CURRENT_TIMESTAMP, last_error = ?, updated_at = CURRENT_TIMESTAMP
         WHERE event_id = ?`,
        [check.status, check.streamTitle || '', check.streamThumbnail || '', check.error || '', row.id]
      );
    }
  }

  return res.json({
    success: true,
    event: hydrateEventRow(row, isSchoolAdminUser(req.user))
  });
});

// POST /api/live-events - Create new live event
router.post('/', async (req, res) => {
  const canTeacherManage = req.user.role === 'TEACHER' && req.body.teacherManageAllowed === true;
  if (!isSchoolAdminUser(req.user) && !canTeacherManage) {
    return res.status(403).json({ success: false, error: 'Only School Administrators can create Live Events.' });
  }
  if (!req.schoolId) {
    return res.status(400).json({ success: false, error: 'School workspace context is required.' });
  }

  const title = sanitizeText(req.body.title, 200);
  const description = sanitizeText(req.body.description, 4000);
  const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : 'Other school events';
  const eventDate = sanitizeText(req.body.eventDate || req.body.event_date, 20);
  const startTime = sanitizeText(req.body.startTime || req.body.start_time, 20);
  const endTime = sanitizeText(req.body.endTime || req.body.end_time, 20);
  const venue = sanitizeText(req.body.venue, 250);
  const streamingMethod = VALID_STREAM_METHODS.includes(req.body.streamingMethod) ? req.body.streamingMethod : 'youtube_url';
  const audienceType = VALID_AUDIENCES.includes(req.body.audienceType) ? req.body.audienceType : 'entire_school';
  const requestedStatus = VALID_STATUSES.includes(req.body.status) ? req.body.status : 'Draft';
  const replayEnabled = req.body.replayEnabled ? 1 : 0;
  const teacherManageAllowed = req.body.teacherManageAllowed ? 1 : 0;

  if (!title || !eventDate || !startTime) {
    return res.status(400).json({ success: false, error: 'Event title, event date, and start time are required.' });
  }

  // Validate YouTube URL if provided
  let parsedYt = null;
  const rawYoutubeUrl = req.body.youtubeUrl || req.body.youtube_url || '';
  if (rawYoutubeUrl) {
    parsedYt = youtubeService.parseAndValidateYouTubeUrl(rawYoutubeUrl);
    if (!parsedYt.valid) {
      return res.status(400).json({ success: false, error: parsedYt.error });
    }
  }

  // Save poster if base64 uploaded
  let posterUrl = sanitizeText(req.body.posterUrl || '', 500);
  let posterPath = '';
  if (req.body.posterBase64) {
    try {
      const saved = savePosterBase64(req.body.posterBase64, req.schoolId);
      if (saved) {
        posterUrl = saved.posterUrl;
        posterPath = saved.fullPath;
      }
    } catch (imgErr) {
      return res.status(400).json({ success: false, error: imgErr.message });
    }
  }

  const insertRes = db.run(
    `INSERT INTO school_events (
       school_id, title, description, poster_url, poster_path, category,
       event_date, start_time, end_time, venue, streaming_method,
       audience_type, status, replay_enabled, teacher_manage_allowed, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId, title, description, posterUrl, posterPath, category,
      eventDate, startTime, endTime, venue, streamingMethod,
      audienceType, requestedStatus, replayEnabled, teacherManageAllowed, req.user.id
    ]
  );

  const eventId = insertRes.lastInsertRowid;

  // Save audience targets (class_ids / section_ids)
  const classIds = Array.isArray(req.body.classIds) ? req.body.classIds : [];
  const sectionIds = Array.isArray(req.body.sectionIds) ? req.body.sectionIds : [];

  if (audienceType === 'selected_classes') {
    for (const cid of classIds) {
      const validCls = db.get('SELECT id FROM classes WHERE id = ? AND school_id = ?', [Number(cid), req.schoolId]);
      if (validCls) {
        db.run(
          `INSERT INTO event_audience (event_id, school_id, audience_type, class_id) VALUES (?, ?, ?, ?)`,
          [eventId, req.schoolId, audienceType, validCls.id]
        );
      }
    }
  } else if (audienceType === 'selected_sections') {
    for (const sid of sectionIds) {
      const validSec = db.get('SELECT id, class_id FROM sections WHERE id = ? AND school_id = ?', [Number(sid), req.schoolId]);
      if (validSec) {
        db.run(
          `INSERT INTO event_audience (event_id, school_id, audience_type, class_id, section_id) VALUES (?, ?, ?, ?, ?)`,
          [eventId, req.schoolId, audienceType, validSec.class_id, validSec.id]
        );
      }
    }
  }

  // Save stream details & verify YouTube status
  if (parsedYt) {
    const verification = await youtubeService.verifyYouTubeVideoStatus(parsedYt.videoId, req.schoolId);
    db.run(
      `INSERT INTO event_stream_details (
         event_id, school_id, youtube_url, youtube_video_id, embed_url,
         youtube_stream_status, stream_title, stream_thumbnail, last_checked_at, last_error
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
      [
        eventId, req.schoolId, parsedYt.canonicalUrl, parsedYt.videoId, parsedYt.embedUrl,
        verification.status, verification.streamTitle || '', verification.streamThumbnail || '', verification.error || ''
      ]
    );
  } else {
    db.run(
      `INSERT INTO event_stream_details (event_id, school_id, youtube_stream_status) VALUES (?, ?, 'unverified')`,
      [eventId, req.schoolId]
    );
  }

  // Trigger notifications if created directly as Scheduled or Live
  let notificationResult = null;
  if (requestedStatus === 'Scheduled' || requestedStatus === 'Live') {
    notificationResult = await liveEventNotificationService.notifyEventAudience({
      eventId,
      schoolId: req.schoolId,
      triggerType: requestedStatus === 'Live' ? 'live' : 'scheduled',
      createdBy: req.user.id,
      dedupSuffix: `create_${requestedStatus}`
    });
  }

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'LIVE_EVENT_CREATED',
    module: 'LIVE_EVENTS',
    recordId: eventId,
    details: `Created live event "${title}" (${requestedStatus}) for school ${req.schoolId}`,
    ipAddress: req.ip
  });

  const created = db.get(
    `SELECT e.*, COALESCE(s.display_name, s.name) as school_name FROM school_events e JOIN schools s ON e.school_id = s.id WHERE e.id = ?`,
    [eventId]
  );

  return res.status(201).json({
    success: true,
    message: `Live event saved as ${requestedStatus}.`,
    event: hydrateEventRow(created, true),
    notificationResult
  });
});

// PUT /api/live-events/:id - Update event (strictly school-isolated)
router.put('/:id', requireSchoolAdmin, async (req, res) => {
  const eventId = Number(req.params.id);
  const existing = db.get('SELECT * FROM school_events WHERE id = ? AND school_id = ?', [eventId, req.schoolId]);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Live event not found in your school workspace.' });
  }

  const title = req.body.title !== undefined ? sanitizeText(req.body.title, 200) : existing.title;
  const description = req.body.description !== undefined ? sanitizeText(req.body.description, 4000) : existing.description;
  const category = req.body.category && VALID_CATEGORIES.includes(req.body.category) ? req.body.category : existing.category;
  const eventDate = req.body.eventDate || req.body.event_date || existing.event_date;
  const startTime = req.body.startTime || req.body.start_time || existing.start_time;
  const endTime = req.body.endTime !== undefined ? sanitizeText(req.body.endTime, 20) : existing.end_time;
  const venue = req.body.venue !== undefined ? sanitizeText(req.body.venue, 250) : existing.venue;
  const streamingMethod = req.body.streamingMethod && VALID_STREAM_METHODS.includes(req.body.streamingMethod) ? req.body.streamingMethod : existing.streaming_method;
  const audienceType = req.body.audienceType && VALID_AUDIENCES.includes(req.body.audienceType) ? req.body.audienceType : existing.audience_type;
  const replayEnabled = req.body.replayEnabled !== undefined ? (req.body.replayEnabled ? 1 : 0) : existing.replay_enabled;

  let posterUrl = req.body.posterUrl !== undefined ? sanitizeText(req.body.posterUrl, 500) : existing.poster_url;
  let posterPath = existing.poster_path;
  if (req.body.posterBase64) {
    try {
      const saved = savePosterBase64(req.body.posterBase64, req.schoolId);
      if (saved) {
        posterUrl = saved.posterUrl;
        posterPath = saved.fullPath;
      }
    } catch (imgErr) {
      return res.status(400).json({ success: false, error: imgErr.message });
    }
  }

  let parsedYt = null;
  if (req.body.youtubeUrl !== undefined || req.body.youtube_url !== undefined) {
    const rawUrl = req.body.youtubeUrl ?? req.body.youtube_url;
    if (rawUrl) {
      parsedYt = youtubeService.parseAndValidateYouTubeUrl(rawUrl);
      if (!parsedYt.valid) {
        return res.status(400).json({ success: false, error: parsedYt.error });
      }
    }
  }

  db.run(
    `UPDATE school_events SET
       title = ?, description = ?, poster_url = ?, poster_path = ?, category = ?,
       event_date = ?, start_time = ?, end_time = ?, venue = ?, streaming_method = ?,
       audience_type = ?, replay_enabled = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND school_id = ?`,
    [
      title, description, posterUrl, posterPath, category,
      eventDate, startTime, endTime, venue, streamingMethod,
      audienceType, replayEnabled, eventId, req.schoolId
    ]
  );

  // Update audience rows if audienceType or arrays supplied
  if (req.body.audienceType !== undefined || Array.isArray(req.body.classIds) || Array.isArray(req.body.sectionIds)) {
    db.run('DELETE FROM event_audience WHERE event_id = ? AND school_id = ?', [eventId, req.schoolId]);
    const classIds = Array.isArray(req.body.classIds) ? req.body.classIds : [];
    const sectionIds = Array.isArray(req.body.sectionIds) ? req.body.sectionIds : [];
    if (audienceType === 'selected_classes') {
      for (const cid of classIds) {
        const validCls = db.get('SELECT id FROM classes WHERE id = ? AND school_id = ?', [Number(cid), req.schoolId]);
        if (validCls) {
          db.run(`INSERT INTO event_audience (event_id, school_id, audience_type, class_id) VALUES (?, ?, ?, ?)`, [eventId, req.schoolId, audienceType, validCls.id]);
        }
      }
    } else if (audienceType === 'selected_sections') {
      for (const sid of sectionIds) {
        const validSec = db.get('SELECT id, class_id FROM sections WHERE id = ? AND school_id = ?', [Number(sid), req.schoolId]);
        if (validSec) {
          db.run(`INSERT INTO event_audience (event_id, school_id, audience_type, class_id, section_id) VALUES (?, ?, ?, ?, ?)`, [eventId, req.schoolId, audienceType, validSec.class_id, validSec.id]);
        }
      }
    }
  }

  if (parsedYt) {
    const verification = await youtubeService.verifyYouTubeVideoStatus(parsedYt.videoId, req.schoolId);
    db.run(
      `INSERT INTO event_stream_details (
         event_id, school_id, youtube_url, youtube_video_id, embed_url,
         youtube_stream_status, stream_title, stream_thumbnail, last_checked_at, last_error, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(event_id) DO UPDATE SET
         youtube_url=excluded.youtube_url, youtube_video_id=excluded.youtube_video_id,
         embed_url=excluded.embed_url, youtube_stream_status=excluded.youtube_stream_status,
         stream_title=excluded.stream_title, stream_thumbnail=excluded.stream_thumbnail,
         last_checked_at=CURRENT_TIMESTAMP, last_error=excluded.last_error, updated_at=CURRENT_TIMESTAMP`,
      [
        eventId, req.schoolId, parsedYt.canonicalUrl, parsedYt.videoId, parsedYt.embedUrl,
        verification.status, verification.streamTitle || '', verification.streamThumbnail || '', verification.error || ''
      ]
    );
  }

  let notificationResult = null;
  if (existing.status === 'Scheduled' || existing.status === 'Live') {
    notificationResult = await liveEventNotificationService.notifyEventAudience({
      eventId,
      schoolId: req.schoolId,
      triggerType: 'updated',
      createdBy: req.user.id,
      dedupSuffix: `upd_${Date.now()}`
    });
  }

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'LIVE_EVENT_UPDATED',
    module: 'LIVE_EVENTS',
    recordId: eventId,
    details: `Updated live event "${title}"`,
    ipAddress: req.ip
  });

  const updated = db.get(
    `SELECT e.*, COALESCE(s.display_name, s.name) as school_name FROM school_events e JOIN schools s ON e.school_id = s.id WHERE e.id = ?`,
    [eventId]
  );

  return res.json({
    success: true,
    message: 'Live event updated successfully.',
    event: hydrateEventRow(updated, true),
    notificationResult
  });
});

// POST /api/live-events/:id/status - Transition event status (Publish / Schedule / Start Live / Complete / Cancel)
router.post('/:id/status', requireSchoolAdmin, async (req, res) => {
  const eventId = Number(req.params.id);
  const { status, replayEnabled } = req.body;

  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, error: `Invalid event status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }

  const existing = db.get('SELECT * FROM school_events WHERE id = ? AND school_id = ?', [eventId, req.schoolId]);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Live event not found in your school workspace.' });
  }

  let streamWarning = '';
  if (status === 'Live' && existing.streaming_method !== 'in_person' && existing.streaming_method !== 'direct_camera') {
    const stream = db.get('SELECT * FROM event_stream_details WHERE event_id = ?', [eventId]);
    if (!stream || !stream.youtube_video_id) {
      return res.status(400).json({
        success: false,
        error: 'Cannot mark stream as Live without a valid YouTube Live Stream URL attached.'
      });
    }
    const check = await youtubeService.verifyYouTubeVideoStatus(stream.youtube_video_id, req.schoolId);
    db.run(
      `UPDATE event_stream_details
       SET youtube_stream_status = ?, last_checked_at = CURRENT_TIMESTAMP, last_error = ?, updated_at = CURRENT_TIMESTAMP
       WHERE event_id = ?`,
      [check.status, check.error || '', eventId]
    );
    if (check.status === 'unavailable') {
      return res.status(400).json({
        success: false,
        error: `YouTube stream is unavailable or private (${check.error || 'not reachable'}). Cannot mark event as LIVE until the stream is accessible.`
      });
    }
    if (check.status === 'embed_restricted') {
      streamWarning = check.error;
    }
  }

  db.run(
    `UPDATE school_events
     SET status = ?, replay_enabled = COALESCE(?, replay_enabled), updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND school_id = ?`,
    [status, replayEnabled !== undefined ? (replayEnabled ? 1 : 0) : null, eventId, req.schoolId]
  );

  let triggerType = null;
  if (status === 'Scheduled' && existing.status === 'Draft') triggerType = 'published';
  else if (status === 'Scheduled') triggerType = 'scheduled';
  else if (status === 'Live') triggerType = 'live';
  else if (status === 'Cancelled') triggerType = 'cancelled';

  let notificationResult = null;
  if (triggerType) {
    notificationResult = await liveEventNotificationService.notifyEventAudience({
      eventId,
      schoolId: req.schoolId,
      triggerType,
      createdBy: req.user.id,
      dedupSuffix: `${triggerType}_${existing.status}`
    });
  }

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: `LIVE_EVENT_${status.toUpperCase()}`,
    module: 'LIVE_EVENTS',
    recordId: eventId,
    details: `Event "${existing.title}" transitioned from ${existing.status} to ${status}`,
    ipAddress: req.ip
  });

  const updated = db.get(
    `SELECT e.*, COALESCE(s.display_name, s.name) as school_name FROM school_events e JOIN schools s ON e.school_id = s.id WHERE e.id = ?`,
    [eventId]
  );

  return res.json({
    success: true,
    message: `Event status updated to ${status}.`,
    warning: streamWarning,
    event: hydrateEventRow(updated, true),
    notificationResult
  });
});

// DELETE /api/live-events/:id - Delete event (only Draft, Cancelled, or Completed; School Admin only)
router.delete('/:id', requireSchoolAdmin, (req, res) => {
  const eventId = Number(req.params.id);
  const existing = db.get('SELECT * FROM school_events WHERE id = ? AND school_id = ?', [eventId, req.schoolId]);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Live event not found in your school workspace.' });
  }

  if (existing.status === 'Live') {
    return res.status(400).json({
      success: false,
      error: 'Cannot delete an event while it is LIVE. Please complete or cancel the event first.'
    });
  }

  if (existing.poster_path && fs.existsSync(existing.poster_path)) {
    try { fs.unlinkSync(existing.poster_path); } catch (_) {}
  }

  db.run('DELETE FROM school_events WHERE id = ? AND school_id = ?', [eventId, req.schoolId]);

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'LIVE_EVENT_DELETED',
    module: 'LIVE_EVENTS',
    recordId: eventId,
    details: `Deleted live event "${existing.title}"`,
    ipAddress: req.ip
  });

  return res.json({ success: true, message: 'Live event deleted successfully.' });
});

// POST /api/live-events/:id/view - Record real authenticated viewer access
router.post('/:id/view', (req, res) => {
  const eventId = Number(req.params.id);
  const row = db.get('SELECT * FROM school_events WHERE id = ?', [eventId]);
  if (!row || !canUserAccessEvent(req.user, req, row)) {
    return res.status(404).json({ success: false, error: 'Live event not found or access denied.' });
  }

  db.run(
    `INSERT INTO event_viewer_logs (event_id, school_id, user_id, user_role, view_count)
     VALUES (?, ?, ?, ?, 1)
     ON CONFLICT(event_id, user_id) DO UPDATE SET
       view_count = event_viewer_logs.view_count + 1,
       last_viewed_at = CURRENT_TIMESTAMP`,
    [eventId, row.school_id, req.user.id, req.user.role]
  );

  const stats = db.get(
    `SELECT COUNT(*) as unique_viewers, COALESCE(SUM(view_count), 0) as total_views
     FROM event_viewer_logs WHERE event_id = ?`,
    [eventId]
  );

  return res.json({ success: true, viewer_stats: stats });
});

// ============================================================================
// DIRECT CAMERA WEBRTC STREAMING SESSION APIs (Per-School & Audience Isolated)
// ============================================================================

// POST /api/live-events/:id/stream/session - School Admin creates/resumes live broadcast session
router.post('/:id/stream/session', requireSchoolAdmin, async (req, res) => {
  const eventId = Number(req.params.id);
  const event = db.get('SELECT * FROM school_events WHERE id = ? AND school_id = ?', [eventId, req.schoolId]);
  if (!event) {
    return res.status(404).json({ success: false, error: 'Live event not found in your school workspace.' });
  }
  if (event.streaming_method !== 'direct_camera') {
    return res.status(400).json({ success: false, error: 'This event is not configured for Direct Camera Live Streaming.' });
  }
  if (event.status === 'Cancelled' || event.status === 'Completed') {
    return res.status(400).json({ success: false, error: `Cannot start broadcast for a ${event.status} event.` });
  }

  let session = db.get(
    `SELECT * FROM live_stream_sessions WHERE event_id = ? AND school_id = ? AND status != 'ended' ORDER BY id DESC LIMIT 1`,
    [eventId, req.schoolId]
  );

  const isNewSession = !session;
  if (!session) {
    const sessionId = `STRM-${req.schoolId}-${eventId}-${crypto.randomBytes(8).toString('hex')}`;
    db.run(
      `INSERT INTO live_stream_sessions (session_id, event_id, school_id, publisher_user_id, status)
       VALUES (?, ?, ?, ?, 'created')`,
      [sessionId, eventId, req.schoolId, req.user.id]
    );
    session = db.get('SELECT * FROM live_stream_sessions WHERE session_id = ?', [sessionId]);
  }

  const streamToken = webrtcSignallingService.issueStreamToken({
    userId: req.user.id,
    schoolId: req.schoolId,
    eventId,
    sessionId: session.session_id,
    role: 'publisher',
    expiresIn: '2h'
  });

  if (isNewSession) {
    db.run(`UPDATE school_events SET status = 'Live', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND school_id = ?`, [eventId, req.schoolId]);
    await liveEventNotificationService.notifyEventAudience({
      eventId,
      schoolId: req.schoolId,
      triggerType: 'live',
      createdBy: req.user.id,
      dedupSuffix: `direct_live_${session.session_id}`
    });
  }

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'DIRECT_STREAM_SESSION_CREATED',
    module: 'LIVE_EVENTS',
    recordId: eventId,
    details: `Direct camera stream session ${session.session_id} ready for event "${event.title}"`,
    ipAddress: req.ip
  });

  return res.status(isNewSession ? 201 : 200).json({
    success: true,
    sessionId: session.session_id,
    status: session.status,
    streamToken,
    wsPath: '/ws/live-stream',
    iceServers: webrtcSignallingService.getIceServers()
  });
});

// POST /api/live-events/:id/stream/join - Authorized viewer joins live broadcast
router.post('/:id/stream/join', (req, res) => {
  const eventId = Number(req.params.id);
  const event = db.get('SELECT * FROM school_events WHERE id = ?', [eventId]);
  if (!event || !canUserAccessEvent(req.user, req, event)) {
    return res.status(403).json({ success: false, error: 'You are not authorized to access this school live stream.' });
  }
  if (event.streaming_method !== 'direct_camera') {
    return res.status(400).json({ success: false, error: 'This event uses YouTube Live, not Direct Camera WebRTC.' });
  }
  if (event.status !== 'Live') {
    return res.status(400).json({ success: false, error: `Broadcast is not live (current status: ${event.status}).` });
  }

  const session = db.get(
    `SELECT * FROM live_stream_sessions WHERE event_id = ? AND school_id = ? AND status IN ('created', 'live', 'reconnecting') ORDER BY id DESC LIMIT 1`,
    [eventId, event.school_id]
  );
  if (!session) {
    return res.status(404).json({ success: false, error: 'Active live stream session not found or already ended.' });
  }

  // Log real viewer in event_viewer_logs
  db.run(
    `INSERT INTO event_viewer_logs (event_id, school_id, user_id, user_role, view_count)
     VALUES (?, ?, ?, ?, 1)
     ON CONFLICT(event_id, user_id) DO UPDATE SET
       view_count = event_viewer_logs.view_count + 1,
       last_viewed_at = CURRENT_TIMESTAMP`,
    [eventId, event.school_id, req.user.id, req.user.role]
  );

  const streamToken = webrtcSignallingService.issueStreamToken({
    userId: req.user.id,
    schoolId: event.school_id,
    eventId,
    sessionId: session.session_id,
    role: 'viewer',
    expiresIn: '15m'
  });

  return res.json({
    success: true,
    sessionId: session.session_id,
    status: session.status,
    micMuted: Boolean(session.mic_muted),
    cameraEnabled: Boolean(session.camera_enabled),
    streamToken,
    wsPath: '/ws/live-stream',
    iceServers: webrtcSignallingService.getIceServers()
  });
});

// POST /api/live-events/:id/stream/leave - Viewer leaves session
router.post('/:id/stream/leave', (req, res) => {
  const eventId = Number(req.params.id);
  const event = db.get('SELECT * FROM school_events WHERE id = ?', [eventId]);
  if (!event || !canUserAccessEvent(req.user, req, event)) {
    return res.status(404).json({ success: false, error: 'Event not found.' });
  }
  db.run(
    `UPDATE stream_participants SET is_connected = 0, left_at = CURRENT_TIMESTAMP
     WHERE school_id = ? AND user_id = ? AND is_connected = 1`,
    [event.school_id, req.user.id]
  );
  return res.json({ success: true, message: 'Left live stream session.' });
});

// POST /api/live-events/:id/stream/end - School Admin ends broadcast
router.post('/:id/stream/end', requireSchoolAdmin, (req, res) => {
  const eventId = Number(req.params.id);
  const event = db.get('SELECT * FROM school_events WHERE id = ? AND school_id = ?', [eventId, req.schoolId]);
  if (!event) {
    return res.status(404).json({ success: false, error: 'Live event not found in your school workspace.' });
  }

  const session = db.get(
    `SELECT * FROM live_stream_sessions WHERE event_id = ? AND school_id = ? ORDER BY id DESC LIMIT 1`,
    [eventId, req.schoolId]
  );
  let durationSeconds = 0;
  if (session && session.status !== 'ended') {
    const ended = webrtcSignallingService.endStreamRoom(req.schoolId, eventId, session.session_id);
    durationSeconds = ended.durationSeconds;
  } else {
    db.run(`UPDATE school_events SET status = 'Completed', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND school_id = ?`, [eventId, req.schoolId]);
  }

  const updatedSession = session
    ? db.get('SELECT * FROM live_stream_sessions WHERE session_id = ?', [session.session_id])
    : null;

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'DIRECT_STREAM_ENDED',
    module: 'LIVE_EVENTS',
    recordId: eventId,
    details: `Ended direct camera broadcast for "${event.title}" (duration: ${durationSeconds}s)`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: 'Live broadcast ended.',
    durationSeconds,
    session: updatedSession
  });
});

// GET /api/live-events/:id/stream/status - Real-time session status
router.get('/:id/stream/status', (req, res) => {
  const eventId = Number(req.params.id);
  const event = db.get('SELECT * FROM school_events WHERE id = ?', [eventId]);
  if (!event || !canUserAccessEvent(req.user, req, event)) {
    return res.status(404).json({ success: false, error: 'Live event not found or access denied.' });
  }
  const session = db.get(
    `SELECT session_id, status, started_at, ended_at, duration_seconds, mic_muted, camera_enabled, peak_viewers
     FROM live_stream_sessions WHERE event_id = ? ORDER BY id DESC LIMIT 1`,
    [eventId]
  );
  if (!session) {
    return res.json({ success: true, hasSession: false, eventStatus: event.status });
  }
  const room = webrtcSignallingService.getRoomStatus(event.school_id, session.session_id);
  return res.json({
    success: true,
    hasSession: true,
    eventStatus: event.status,
    ...session,
    micMuted: Boolean(session.mic_muted),
    cameraEnabled: Boolean(session.camera_enabled),
    ...room
  });
});

module.exports = router;
