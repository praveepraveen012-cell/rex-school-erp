const crypto = require('crypto');
const https = require('https');
const querystring = require('querystring');
const db = require('../database/db');
const config = require('../config/env');

const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/youtube'
];

function getEncryptionKey() {
  const secret = process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY || config.jwtSecret || 'grexotix_default_dev_key';
  return crypto.createHash('sha256').update(String(secret)).digest();
}

function encryptToken(plainText) {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptToken(cipherText) {
  if (!cipherText || !cipherText.includes(':')) return '';
  const parts = cipherText.split(':');
  if (parts.length !== 3) return '';
  const [ivHex, tagHex, encHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

function httpsJsonRequest(urlString, options = {}, postBody = null) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlString);
    const reqOpts = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.pathname + parsed.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: 8000
    };

    const req = https.request(reqOpts, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ statusCode: res.statusCode, data, json });
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('YouTube request timed out'));
    });
    req.on('error', (err) => reject(err));

    if (postBody) {
      req.write(postBody);
    }
    req.end();
  });
}

/**
 * Strictly validate YouTube Live / Video URLs and extract the 11-character Video ID.
 * Rejects arbitrary unsafe embed URLs, non-YouTube domains, javascript: URIs, etc.
 * Supported formats:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://youtube.com/watch?v=VIDEO_ID
 * - https://m.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/live/VIDEO_ID
 * - https://youtube.com/live/VIDEO_ID
 */
function parseAndValidateYouTubeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'YouTube URL is required.' };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 500) {
    return { valid: false, error: 'YouTube URL is too long.' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { valid: false, error: 'Invalid URL format. Please paste a valid YouTube Live or Video URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTPS YouTube URLs are allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  const allowedHosts = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be'];
  if (!allowedHosts.includes(host)) {
    return {
      valid: false,
      error: 'Unsupported domain. Only youtube.com/watch, youtu.be, and youtube.com/live URLs are permitted.'
    };
  }

  let videoId = null;

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    if (seg) videoId = seg;
  } else {
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    if (pathParts[0] === 'watch') {
      videoId = parsed.searchParams.get('v');
    } else if (pathParts[0] === 'live' && pathParts[1]) {
      videoId = pathParts[1];
    } else if (pathParts[0] === 'embed') {
      return {
        valid: false,
        error: 'Direct embed URLs are not accepted. Please paste the standard YouTube watch, live, or youtu.be link.'
      };
    }
  }

  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return {
      valid: false,
      error: 'Could not extract a valid 11-character YouTube Video ID. Supported formats: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/live/ID.'
    };
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const embedUrl = `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&enablejsapi=1`;

  return {
    valid: true,
    videoId,
    canonicalUrl,
    embedUrl
  };
}

function getOAuthConfigStatus() {
  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI || `http://localhost:${config.port}/api/live-events/youtube/oauth/callback`;
  const youtubeApiKey = process.env.YOUTUBE_API_KEY || '';

  const missing = [];
  if (!clientId) missing.push('GOOGLE_CLIENT_ID');
  if (!clientSecret) missing.push('GOOGLE_CLIENT_SECRET');

  return {
    oauthConfigured: Boolean(clientId && clientSecret),
    apiKeyConfigured: Boolean(youtubeApiKey),
    redirectUri,
    missingCredentials: missing,
    requiredEnvVars: [
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'GOOGLE_OAUTH_REDIRECT_URI',
      'YOUTUBE_API_KEY (optional for public metadata lookup without OAuth)'
    ]
  };
}

function signOAuthState(payload) {
  const json = JSON.stringify(payload);
  const b64 = Buffer.from(json, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', config.jwtSecret).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyOAuthState(stateStr) {
  if (!stateStr || !stateStr.includes('.')) return null;
  const [b64, sig] = stateStr.split('.');
  const expectedSig = crypto.createHmac('sha256', config.jwtSecret).update(b64).digest('base64url');
  if (sig !== expectedSig) return null;
  try {
    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!payload.schoolId || !payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function getOAuthConsentUrl(schoolId, userId) {
  const oauthStatus = getOAuthConfigStatus();
  if (!oauthStatus.oauthConfigured) {
    return {
      configured: false,
      error: 'Google OAuth 2.0 credentials are not configured on the server.',
      missingCredentials: oauthStatus.missingCredentials
    };
  }

  const state = signOAuthState({
    schoolId,
    userId,
    exp: Date.now() + 10 * 60 * 1000
  });

  const params = querystring.stringify({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: oauthStatus.redirectUri,
    response_type: 'code',
    scope: YOUTUBE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state
  });

  return {
    configured: true,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  };
}

async function handleOAuthCallback(code, stateStr) {
  const state = verifyOAuthState(stateStr);
  if (!state) {
    return { success: false, error: 'Invalid or expired OAuth state parameter.' };
  }

  const oauthStatus = getOAuthConfigStatus();
  if (!oauthStatus.oauthConfigured) {
    return { success: false, error: 'Google OAuth 2.0 credentials are not configured.' };
  }

  const tokenBody = querystring.stringify({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    redirect_uri: oauthStatus.redirectUri,
    grant_type: 'authorization_code'
  });

  const tokenRes = await httpsJsonRequest('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(tokenBody)
    }
  }, tokenBody);

  if (tokenRes.statusCode !== 200 || !tokenRes.json || !tokenRes.json.access_token) {
    const errMsg = tokenRes.json?.error_description || tokenRes.json?.error || 'Failed to exchange Google OAuth code for tokens.';
    db.run(
      `INSERT INTO school_youtube_connections (school_id, connection_type, connection_status, last_error, updated_at)
       VALUES (?, 'oauth', 'error', ?, CURRENT_TIMESTAMP)
       ON CONFLICT(school_id) DO UPDATE SET connection_status='error', last_error=excluded.last_error, updated_at=CURRENT_TIMESTAMP`,
      [state.schoolId, errMsg]
    );
    return { success: false, error: errMsg };
  }

  const accessToken = tokenRes.json.access_token;
  const refreshToken = tokenRes.json.refresh_token || '';
  const expiresIn = parseInt(tokenRes.json.expires_in, 10) || 3600;
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

  // Fetch connected YouTube channel metadata & live streaming eligibility
  const chanRes = await httpsJsonRequest(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,status&mine=true',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (chanRes.statusCode !== 200 || !chanRes.json || !Array.isArray(chanRes.json.items) || chanRes.json.items.length === 0) {
    const errMsg = chanRes.json?.error?.message || 'No YouTube channel found for this Google account.';
    return { success: false, error: errMsg };
  }

  const channel = chanRes.json.items[0];
  const channelId = channel.id || '';
  const channelTitle = channel.snippet?.title || 'Connected YouTube Channel';
  const channelThumbnail = channel.snippet?.thumbnails?.default?.url || '';
  const isLinked = channel.status?.isLinked ? 1 : 0;

  db.run(
    `INSERT INTO school_youtube_connections (
       school_id, connection_type, channel_id, channel_title, channel_thumbnail,
       access_token_enc, refresh_token_enc, token_expires_at, scope,
       live_streaming_eligible, connection_status, last_error, connected_by, connected_at, updated_at
     ) VALUES (?, 'oauth', ?, ?, ?, ?, ?, ?, ?, ?, 'connected', '', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT(school_id) DO UPDATE SET
       connection_type='oauth',
       channel_id=excluded.channel_id,
       channel_title=excluded.channel_title,
       channel_thumbnail=excluded.channel_thumbnail,
       access_token_enc=excluded.access_token_enc,
       refresh_token_enc=CASE WHEN excluded.refresh_token_enc != '' THEN excluded.refresh_token_enc ELSE school_youtube_connections.refresh_token_enc END,
       token_expires_at=excluded.token_expires_at,
       scope=excluded.scope,
       live_streaming_eligible=excluded.live_streaming_eligible,
       connection_status='connected',
       last_error='',
       connected_by=excluded.connected_by,
       connected_at=CURRENT_TIMESTAMP,
       updated_at=CURRENT_TIMESTAMP`,
    [
      state.schoolId,
      channelId,
      channelTitle,
      channelThumbnail,
      encryptToken(accessToken),
      encryptToken(refreshToken),
      expiresAt,
      tokenRes.json.scope || YOUTUBE_SCOPES.join(' '),
      isLinked,
      state.userId || null
    ]
  );

  return {
    success: true,
    schoolId: state.schoolId,
    channelId,
    channelTitle
  };
}

async function getValidAccessToken(schoolId) {
  const conn = db.get('SELECT * FROM school_youtube_connections WHERE school_id = ?', [schoolId]);
  if (!conn || conn.connection_status !== 'connected' || !conn.access_token_enc) {
    return null;
  }

  const accessToken = decryptToken(conn.access_token_enc);
  const expiresAt = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0;

  if (expiresAt > Date.now() + 60000 && accessToken) {
    return accessToken;
  }

  // Attempt refresh
  const refreshToken = decryptToken(conn.refresh_token_enc);
  const oauthStatus = getOAuthConfigStatus();
  if (!refreshToken || !oauthStatus.oauthConfigured) {
    db.run(
      `UPDATE school_youtube_connections SET connection_status = 'expired', last_error = 'OAuth token expired and cannot be refreshed.', updated_at = CURRENT_TIMESTAMP WHERE school_id = ?`,
      [schoolId]
    );
    return null;
  }

  const body = querystring.stringify({
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });

  try {
    const res = await httpsJsonRequest('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body)
      }
    }, body);

    if (res.statusCode === 200 && res.json && res.json.access_token) {
      const newExpiresAt = new Date(Date.now() + (res.json.expires_in || 3600) * 1000).toISOString();
      db.run(
        `UPDATE school_youtube_connections SET access_token_enc = ?, token_expires_at = ?, connection_status = 'connected', last_error = '', updated_at = CURRENT_TIMESTAMP WHERE school_id = ?`,
        [encryptToken(res.json.access_token), newExpiresAt, schoolId]
      );
      return res.json.access_token;
    }
  } catch (err) {
    db.run(
      `UPDATE school_youtube_connections SET connection_status = 'error', last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE school_id = ?`,
      [err.message, schoolId]
    );
  }
  return null;
}

/**
 * Verify stream/video status using YouTube Data API (if key or school OAuth exists)
 * or YouTube oEmbed endpoint (no API key required).
 * Never fakes 'live' status if unavailable or restricted.
 */
async function verifyYouTubeVideoStatus(videoId, schoolId = null) {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return { status: 'unavailable', error: 'Invalid YouTube video ID.' };
  }

  // 1. Try YouTube Data API v3 via school OAuth or server API key
  try {
    const oauthToken = schoolId ? await getValidAccessToken(schoolId) : null;
    const apiKey = process.env.YOUTUBE_API_KEY || '';

    if (oauthToken || apiKey) {
      const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,status,liveStreamingDetails&id=${videoId}${!oauthToken ? `&key=${encodeURIComponent(apiKey)}` : ''}`;
      const headers = oauthToken ? { Authorization: `Bearer ${oauthToken}` } : {};
      const apiRes = await httpsJsonRequest(url, { headers });

      if (apiRes.statusCode === 200 && apiRes.json && Array.isArray(apiRes.json.items)) {
        if (apiRes.json.items.length === 0) {
          return { status: 'unavailable', error: 'Video not found or is private on YouTube.' };
        }
        const item = apiRes.json.items[0];
        if (item.status?.privacyStatus === 'private') {
          return { status: 'unavailable', error: 'This YouTube stream is set to Private.' };
        }
        if (item.status?.embeddable === false) {
          return {
            status: 'embed_restricted',
            streamTitle: item.snippet?.title || '',
            streamThumbnail: item.snippet?.thumbnails?.high?.url || '',
            error: 'Embedding is disabled by the YouTube channel owner. Users can still watch on YouTube.'
          };
        }
        const liveState = item.snippet?.liveBroadcastContent || 'none';
        let mappedStatus = 'verified';
        if (liveState === 'live') mappedStatus = 'live';
        else if (liveState === 'upcoming') mappedStatus = 'upcoming';
        else if (item.liveStreamingDetails?.actualEndTime) mappedStatus = 'completed';

        return {
          status: mappedStatus,
          streamTitle: item.snippet?.title || '',
          streamThumbnail: item.snippet?.thumbnails?.high?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          error: ''
        };
      }
    }
  } catch (apiErr) {
    // Fall through to oEmbed check
  }

  // 2. Fallback: Public YouTube oEmbed check (verifies availability & embeddability without API key)
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const oembedRes = await httpsJsonRequest(oembedUrl);

    if (oembedRes.statusCode === 200 && oembedRes.json) {
      return {
        status: 'verified',
        streamTitle: oembedRes.json.title || '',
        streamThumbnail: oembedRes.json.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        error: ''
      };
    }
    if (oembedRes.statusCode === 401 || oembedRes.statusCode === 403) {
      return {
        status: 'embed_restricted',
        streamThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        error: 'Embedded playback is restricted for this YouTube video. Users can open it on YouTube.'
      };
    }
    if (oembedRes.statusCode === 404 || oembedRes.statusCode === 400) {
      return {
        status: 'unavailable',
        error: 'YouTube video or live stream is unavailable or private.'
      };
    }
  } catch (netErr) {
    return {
      status: 'unverified',
      streamThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      error: `Could not reach YouTube to verify stream: ${netErr.message}`
    };
  }

  return {
    status: 'unverified',
    streamThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    error: ''
  };
}

module.exports = {
  parseAndValidateYouTubeUrl,
  getOAuthConfigStatus,
  getOAuthConsentUrl,
  handleOAuthCallback,
  getValidAccessToken,
  verifyYouTubeVideoStatus,
  encryptToken,
  decryptToken
};
