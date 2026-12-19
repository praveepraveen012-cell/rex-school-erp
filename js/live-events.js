/**
 * Grexio School Management
 * Live Events & YouTube Live Streaming Module (Admin, Teacher, Parent & Student)
 */

(function (window) {
  const EVENT_CATEGORIES = [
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

  const AUDIENCE_LABELS = {
    entire_school: 'Entire School',
    all_students_parents: 'All Students & Parents',
    selected_classes: 'Selected Standards / Classes',
    selected_sections: 'Selected Sections',
    teachers: 'Teachers Only'
  };

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function statusBadgeHtml(status) {
    const map = {
      Live: 'background:#dc2626; color:#fff; animation: pulse 1.5s infinite;',
      Scheduled: 'background:#2563eb; color:#fff;',
      Draft: 'background:#64748b; color:#fff;',
      Completed: 'background:#059669; color:#fff;',
      Cancelled: 'background:#991b1b; color:#fff;'
    };
    const style = map[status] || 'background:#475569; color:#fff;';
    const prefix = status === 'Live' ? '🔴 ' : '';
    return `<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:0.72rem;font-weight:700;${style}">${prefix}${escapeHtml(status)}</span>`;
  }

  function streamStatusBadgeHtml(stream) {
    if (!stream || !stream.youtube_video_id) {
      return '<span style="font-size:0.72rem;color:#64748b;">No Stream URL</span>';
    }
    const st = stream.youtube_stream_status || 'unverified';
    const colors = {
      live: 'background:#fef2f2;color:#dc2626;border:1px solid #fecaca;',
      verified: 'background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;',
      upcoming: 'background:#eff6ff;color:#2563eb;border:1px solid #bfdbfe;',
      completed: 'background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;',
      embed_restricted: 'background:#fffbeb;color:#b45309;border:1px solid #fde68a;',
      unavailable: 'background:#fef2f2;color:#b91c1c;border:1px solid #fca5a5;',
      unverified: 'background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;'
    };
    return `<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:0.72rem;font-weight:700;${colors[st] || colors.unverified}" title="${escapeHtml(stream.last_error || '')}">${escapeHtml(st.toUpperCase())}</span>`;
  }

  const LiveEventsModule = {
    events: [],
    classes: [],
    sections: [],
    youtubeStatus: null,
    activeTab: 'events', // 'events' | 'youtube-settings'
    editingEventId: null,
    pendingPosterBase64: null,

    isAdmin() {
      const user = window.RexApi ? window.RexApi.getUser() : null;
      return Boolean(user && (user.role === 'SUPER_ADMIN' || user.role === 'SCHOOL_ADMIN') && user.school_id);
    },

    async render() {
      const container = document.getElementById('live-events-view-content');
      if (!container) return;

      container.innerHTML = `
        <div style="padding:2rem;text-align:center;color:var(--text-secondary);">
          <div style="font-size:1.5rem;margin-bottom:0.5rem;">📺</div>
          <div>Loading Live Events &amp; YouTube Stream Settings...</div>
        </div>
      `;

      try {
        const [evRes, ytRes] = await Promise.all([
          window.RexApi.getLiveEvents(),
          this.isAdmin() ? window.RexApi.getYouTubeStatus().catch(() => null) : Promise.resolve(null)
        ]);
        this.events = (evRes && evRes.events) ? evRes.events : [];
        this.youtubeStatus = ytRes;

        if (this.isAdmin() && this.classes.length === 0) {
          try {
            const clsRes = await window.RexApi.request('/classes');
            this.classes = (clsRes && clsRes.classes) ? clsRes.classes : [];
          } catch (_) {}
        }
      } catch (err) {
        container.innerHTML = `
          <div class="card" style="padding:2rem;text-align:center;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;">
            <strong>Unable to load Live Events:</strong> ${escapeHtml(err.message)}
          </div>
        `;
        return;
      }

      if (this.isAdmin()) {
        this.renderAdminWorkspace(container);
      } else {
        this.renderViewerWorkspace(container);
      }
    },

    renderAdminWorkspace(container) {
      const liveCount = this.events.filter(e => e.status === 'Live').length;
      const scheduledCount = this.events.filter(e => e.status === 'Scheduled').length;
      const draftCount = this.events.filter(e => e.status === 'Draft').length;
      const completedCount = this.events.filter(e => e.status === 'Completed').length;

      container.innerHTML = `
        <div class="page-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;margin-bottom:1.25rem;">
          <div>
            <div style="font-size:0.78rem;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.6px;">Broadcast &amp; Community Hub</div>
            <h1 class="page-title" style="margin:0.2rem 0 0 0;font-size:1.65rem;font-weight:800;">Live Events &amp; YouTube Streaming</h1>
            <p style="margin:0.25rem 0 0 0;color:var(--text-secondary);font-size:0.9rem;">Conduct school functions, Annual Day, Sports Day &amp; PTMs via your school's YouTube channel.</p>
          </div>
          <div style="display:flex;gap:0.6rem;flex-wrap:wrap;">
            <button type="button" class="btn ${this.activeTab === 'events' ? 'btn-primary' : 'btn-secondary'}" onclick="LiveEventsModule.switchAdminTab('events')">📺 Events Manager</button>
            <button type="button" class="btn ${this.activeTab === 'youtube-settings' ? 'btn-primary' : 'btn-secondary'}" onclick="LiveEventsModule.switchAdminTab('youtube-settings')">⚙️ YouTube Channel Settings</button>
            <button type="button" class="btn btn-primary" style="background:linear-gradient(135deg,#dc2626,#b91c1c);border-color:#b91c1c;" onclick="LiveEventsModule.openEventModal()">+ Create Live Event</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:1rem;margin-bottom:1.25rem;">
          <div class="card" style="padding:1rem;border-left:4px solid #dc2626;">
            <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:700;">CURRENTLY LIVE</div>
            <div style="font-size:1.6rem;font-weight:800;color:#dc2626;">${liveCount}</div>
          </div>
          <div class="card" style="padding:1rem;border-left:4px solid #2563eb;">
            <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:700;">SCHEDULED</div>
            <div style="font-size:1.6rem;font-weight:800;color:#2563eb;">${scheduledCount}</div>
          </div>
          <div class="card" style="padding:1rem;border-left:4px solid #64748b;">
            <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:700;">DRAFTS</div>
            <div style="font-size:1.6rem;font-weight:800;color:#475569;">${draftCount}</div>
          </div>
          <div class="card" style="padding:1rem;border-left:4px solid #059669;">
            <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:700;">COMPLETED</div>
            <div style="font-size:1.6rem;font-weight:800;color:#059669;">${completedCount}</div>
          </div>
        </div>

        <div id="live-events-admin-tab-body"></div>
      `;

      const body = document.getElementById('live-events-admin-tab-body');
      if (this.activeTab === 'youtube-settings') {
        this.renderYouTubeSettings(body);
      } else {
        this.renderAdminEventsTable(body);
      }
    },

    switchAdminTab(tab) {
      this.activeTab = tab;
      const container = document.getElementById('live-events-view-content');
      if (container) this.renderAdminWorkspace(container);
    },

    renderAdminEventsTable(body) {
      if (!this.events || this.events.length === 0) {
        body.innerHTML = `
          <div class="card" style="padding:3rem 1.5rem;text-align:center;">
            <div style="font-size:2.5rem;margin-bottom:0.75rem;">🎬</div>
            <h3 style="margin:0 0 0.4rem 0;">No Live Events Created Yet</h3>
            <p style="color:var(--text-secondary);max-width:460px;margin:0 auto 1.2rem auto;">Create your school's first Annual Day, Sports Day, or PTM live event and connect a YouTube Live stream.</p>
            <button type="button" class="btn btn-primary" onclick="LiveEventsModule.openEventModal()">+ Create First Live Event</button>
          </div>
        `;
        return;
      }

      const rowsHtml = this.events.map(ev => {
        const audLabel = AUDIENCE_LABELS[ev.audience_type] || ev.audience_type;
        const audDetail = (ev.audience && ev.audience.length > 0)
          ? ` (${ev.audience.map(a => a.section_name ? `${a.class_name}-${a.section_name}` : a.class_name).filter(Boolean).join(', ')})`
          : '';
        const methodLabel = ev.streaming_method === 'youtube_oauth'
          ? 'YouTube OAuth'
          : (ev.streaming_method === 'direct_camera'
            ? 'Direct Camera (WebRTC)'
            : (ev.streaming_method === 'in_person' ? 'In-Person Only' : 'YouTube URL'));
        const createdDate = ev.created_at ? String(ev.created_at).slice(0, 10) : '-';
        const viewersCount = ev.viewer_stats ? ev.viewer_stats.unique_viewers : 0;

        return `
          <tr>
            <td>
              <div style="display:flex;align-items:center;gap:0.65rem;">
                ${ev.poster_url ? `<img src="${escapeHtml(ev.poster_url)}" alt="" style="width:44px;height:44px;border-radius:8px;object-fit:cover;border:1px solid var(--border-subtle);">` : `<div style="width:44px;height:44px;border-radius:8px;background:#eef2ff;display:flex;align-items:center;justify-content:center;font-size:1.1rem;">📺</div>`}
                <div>
                  <div style="font-weight:700;color:var(--text-primary);">${escapeHtml(ev.title)}</div>
                  <div style="font-size:0.75rem;color:var(--text-secondary);">👁 ${viewersCount} unique viewer(s)</div>
                </div>
              </div>
            </td>
            <td>${escapeHtml(ev.category)}</td>
            <td>${escapeHtml(ev.event_date)}</td>
            <td>${escapeHtml(ev.start_time)}${ev.end_time ? ' - ' + escapeHtml(ev.end_time) : ''}</td>
            <td style="font-size:0.82rem;">${escapeHtml(audLabel + audDetail)}</td>
            <td>${escapeHtml(methodLabel)}</td>
            <td>${streamStatusBadgeHtml(ev.stream)}</td>
            <td>${statusBadgeHtml(ev.status)}</td>
            <td style="font-size:0.8rem;color:var(--text-secondary);">${escapeHtml(createdDate)}</td>
            <td>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm btn-secondary" onclick="LiveEventsModule.openWatchModal(${ev.id})" title="View / Watch">👁 View</button>
                <button type="button" class="btn btn-sm btn-secondary" onclick="LiveEventsModule.openEventModal(${ev.id})" title="Edit">✏️</button>
                ${ev.status === 'Draft' ? `<button type="button" class="btn btn-sm btn-primary" onclick="LiveEventsModule.changeStatus(${ev.id}, 'Scheduled')">📢 Publish / Schedule</button>` : ''}
                ${ev.streaming_method === 'direct_camera' && (ev.status === 'Scheduled' || ev.status === 'Draft' || ev.status === 'Live') ? `<button type="button" class="btn btn-sm" style="background:#dc2626;color:#fff;font-weight:700;" onclick="LiveEventsModule.openBroadcastStudio(${ev.id})">🎥 ${ev.status === 'Live' ? 'Live Studio' : 'Start Camera Live'}</button>` : ''}
                ${ev.streaming_method !== 'direct_camera' && (ev.status === 'Scheduled' || ev.status === 'Draft') ? `<button type="button" class="btn btn-sm" style="background:#dc2626;color:#fff;" onclick="LiveEventsModule.changeStatus(${ev.id}, 'Live')">🔴 Start Live</button>` : ''}
                ${ev.status === 'Live' ? `<button type="button" class="btn btn-sm" style="background:#059669;color:#fff;" onclick="${ev.streaming_method === 'direct_camera' ? `LiveEventsModule.endDirectBroadcast(${ev.id})` : `LiveEventsModule.changeStatus(${ev.id}, 'Completed', true)`}">✅ ${ev.streaming_method === 'direct_camera' ? 'End Live' : 'Complete'}</button>` : ''}
                ${(ev.status === 'Scheduled' || ev.status === 'Live') ? `<button type="button" class="btn btn-sm btn-secondary" onclick="LiveEventsModule.changeStatus(${ev.id}, 'Cancelled')">✖ Cancel</button>` : ''}
                ${ev.status !== 'Live' ? `<button type="button" class="btn btn-sm" style="background:#fee2e2;color:#991b1b;" onclick="LiveEventsModule.deleteEvent(${ev.id})">🗑</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');

      body.innerHTML = `
        <div class="card" style="overflow-x:auto;">
          <table class="data-table" style="width:100%;min-width:1050px;">
            <thead>
              <tr>
                <th>Event Title</th>
                <th>Category</th>
                <th>Date</th>
                <th>Time</th>
                <th>Audience</th>
                <th>Streaming</th>
                <th>YouTube Stream</th>
                <th>Event Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
    },

    renderYouTubeSettings(body) {
      const oauthCfg = (this.youtubeStatus && this.youtubeStatus.oauthConfig) || { oauthConfigured: false, missingCredentials: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] };
      const conn = (this.youtubeStatus && this.youtubeStatus.connection) || { connection_status: 'disconnected' };
      const isConnected = conn.connection_status === 'connected';

      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:1.25rem;">
          <div class="card" style="padding:1.5rem;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.75rem;">
              <h3 style="margin:0;">Option A: YouTube Live Stream URL</h3>
              <span style="background:#ecfdf5;color:#059669;padding:3px 10px;border-radius:999px;font-size:0.75rem;font-weight:700;">Active &amp; Ready</span>
            </div>
            <p style="color:var(--text-secondary);font-size:0.9rem;line-height:1.5;">
              Create your live stream in <strong>YouTube Studio</strong>, copy the watch or live link, and paste it directly into any Live Event. The app validates the URL on the backend and embeds the secure YouTube player.
            </p>
            <div style="background:var(--bg-subtle,#f8fafc);padding:0.85rem;border-radius:8px;font-size:0.82rem;margin-bottom:1rem;">
              <strong>Supported Formats:</strong>
              <ul style="margin:0.4rem 0 0 1.2rem;padding:0;">
                <li><code>https://www.youtube.com/watch?v=VIDEO_ID</code></li>
                <li><code>https://youtu.be/VIDEO_ID</code></li>
                <li><code>https://www.youtube.com/live/VIDEO_ID</code></li>
              </ul>
            </div>
            <div style="display:flex;gap:0.5rem;">
              <input type="url" id="yt-quick-test-url" class="form-control" placeholder="Paste a YouTube URL to test validation...">
              <button type="button" class="btn btn-primary" onclick="LiveEventsModule.testQuickYouTubeUrl()">Validate</button>
            </div>
            <div id="yt-quick-test-result" style="margin-top:0.75rem;font-size:0.85rem;"></div>
          </div>

          <div class="card" style="padding:1.5rem;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.75rem;">
              <h3 style="margin:0;">Option B: Connect YouTube Channel (OAuth 2.0)</h3>
              <span style="padding:3px 10px;border-radius:999px;font-size:0.75rem;font-weight:700;${isConnected ? 'background:#ecfdf5;color:#059669;' : 'background:#f1f5f9;color:#475569;'}">
                ${isConnected ? 'Connected' : 'Not Connected'}
              </span>
            </div>

            ${isConnected ? `
              <div style="display:flex;align-items:center;gap:0.85rem;padding:0.85rem;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;margin-bottom:1rem;">
                ${conn.channel_thumbnail ? `<img src="${escapeHtml(conn.channel_thumbnail)}" style="width:48px;height:48px;border-radius:50%;">` : ''}
                <div>
                  <div style="font-weight:700;color:#14532d;">${escapeHtml(conn.channel_title)}</div>
                  <div style="font-size:0.78rem;color:#166534;">Channel ID: ${escapeHtml(conn.channel_id)} &bull; Live Eligible: ${conn.live_streaming_eligible ? 'Yes' : 'Check YouTube Studio'}</div>
                </div>
              </div>
              <button type="button" class="btn btn-secondary" style="color:#b91c1c;border-color:#fca5a5;" onclick="LiveEventsModule.disconnectYouTube()">Disconnect YouTube Channel</button>
            ` : `
              <p style="color:var(--text-secondary);font-size:0.9rem;">
                Connect your school's official Google/YouTube account via Google OAuth 2.0. Tokens are encrypted on the backend and isolated strictly to your school.
              </p>
              ${oauthCfg.oauthConfigured ? `
                <button type="button" class="btn btn-primary" style="background:#dc2626;border-color:#dc2626;" onclick="LiveEventsModule.connectYouTubeOAuth()">🔗 Connect YouTube Channel</button>
              ` : `
                <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:0.9rem;font-size:0.84rem;color:#92400e;">
                  <strong>Google OAuth 2.0 Credentials Required on Server:</strong>
                  <p style="margin:0.35rem 0;">To enable automatic OAuth channel connection, configure these environment variables in <code>.env</code>:</p>
                  <ul style="margin:0.25rem 0 0 1.2rem;padding:0;">
                    ${(oauthCfg.missingCredentials || []).map(c => `<li><code>${escapeHtml(c)}</code></li>`).join('')}
                    <li><code>GOOGLE_OAUTH_REDIRECT_URI</code> (<code>${escapeHtml(oauthCfg.redirectUri || '')}</code>)</li>
                  </ul>
                  <p style="margin:0.45rem 0 0 0;">Until configured, use <strong>Option A (YouTube Live Stream URL)</strong> above.</p>
                </div>
              `}
            `}
          </div>
        </div>
      `;
    },

    async testQuickYouTubeUrl() {
      const input = document.getElementById('yt-quick-test-url');
      const out = document.getElementById('yt-quick-test-result');
      if (!input || !out) return;
      out.innerHTML = 'Validating with YouTube...';
      try {
        const res = await window.RexApi.validateYouTubeUrl(input.value);
        out.innerHTML = `<div style="padding:0.65rem;border-radius:6px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;">
          ✓ Valid YouTube Video ID: <code>${escapeHtml(res.videoId)}</code> &bull; Stream Status: <strong>${escapeHtml(res.streamStatus.toUpperCase())}</strong>
          ${res.streamTitle ? `<div>Title: ${escapeHtml(res.streamTitle)}</div>` : ''}
          ${res.warning ? `<div style="color:#b45309;margin-top:4px;">⚠ ${escapeHtml(res.warning)}</div>` : ''}
        </div>`;
      } catch (err) {
        out.innerHTML = `<div style="padding:0.65rem;border-radius:6px;background:#fef2f2;color:#991b1b;border:1px solid #fecaca;">⚠ ${escapeHtml(err.message)}</div>`;
      }
    },

    async connectYouTubeOAuth() {
      try {
        const res = await window.RexApi.getYouTubeOAuthUrl();
        if (res && res.authUrl) {
          window.open(res.authUrl, 'grexotix_yt_oauth', 'width=600,height=700');
          window.addEventListener('message', (ev) => {
            if (ev.data && ev.data.type === 'GREXOTIX_YT_CONNECTED') {
              window.RexApi.showToast(`YouTube channel "${ev.data.channelTitle}" connected!`, 'success');
              this.render();
            }
          }, { once: true });
        }
      } catch (err) {
        window.RexApi.showToast(err.message || 'Unable to start Google OAuth.', 'error');
      }
    },

    async disconnectYouTube() {
      if (!confirm('Disconnect your school YouTube channel?')) return;
      try {
        await window.RexApi.disconnectYouTube();
        window.RexApi.showToast('YouTube channel disconnected.', 'success');
        this.render();
      } catch (err) {
        window.RexApi.showToast(err.message, 'error');
      }
    },

    renderViewerWorkspace(container) {
      const liveEvents = this.events.filter(e => e.status === 'Live');
      const upcomingEvents = this.events.filter(e => e.status === 'Scheduled');
      const completedEvents = this.events.filter(e => e.status === 'Completed');

      const renderCard = (ev) => {
        const isLive = ev.status === 'Live';
        const isCompleted = ev.status === 'Completed';
        const isDirect = ev.streaming_method === 'direct_camera';
        const hasVideo = isDirect || Boolean(ev.stream && ev.stream.youtube_video_id);
        const canWatch = (isLive && hasVideo) || (isCompleted && ev.replay_enabled && !isDirect && hasVideo);

        return `
          <div class="card" style="overflow:hidden;display:flex;flex-direction:column;border:${isLive ? '2px solid #dc2626' : '1px solid var(--border-subtle)'};">
            <div style="position:relative;height:170px;background:linear-gradient(135deg,#1e3a8a,#4f46e5);overflow:hidden;">
              ${ev.poster_url ? `<img src="${escapeHtml(ev.poster_url)}" alt="${escapeHtml(ev.title)}" style="width:100%;height:100%;object-fit:cover;">` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:3rem;">📺</div>`}
              <div style="position:absolute;top:10px;left:10px;">${statusBadgeHtml(ev.status)}</div>
              <div style="position:absolute;bottom:10px;right:10px;background:rgba(0,0,0,0.65);color:#fff;padding:2px 8px;border-radius:6px;font-size:0.72rem;">${escapeHtml(ev.category)}</div>
            </div>
            <div style="padding:1rem;flex:1;display:flex;flex-direction:column;gap:0.45rem;">
              <div style="font-size:0.75rem;font-weight:700;color:#4f46e5;">🏫 ${escapeHtml(ev.school_name || 'School Event')}</div>
              <h3 style="margin:0;font-size:1.05rem;font-weight:800;">${escapeHtml(ev.title)}</h3>
              <div style="font-size:0.82rem;color:var(--text-secondary);">📅 ${escapeHtml(ev.event_date)} &bull; ⏰ ${escapeHtml(ev.start_time)}${ev.end_time ? ' - ' + escapeHtml(ev.end_time) : ''}</div>
              ${ev.venue ? `<div style="font-size:0.82rem;color:var(--text-secondary);">📍 ${escapeHtml(ev.venue)}</div>` : ''}
              <p style="margin:0.35rem 0 0 0;font-size:0.85rem;color:var(--text-secondary);line-height:1.45;flex:1;">${escapeHtml((ev.description || '').slice(0, 140))}${(ev.description || '').length > 140 ? '...' : ''}</p>
              <div style="margin-top:0.75rem;display:flex;gap:0.5rem;">
                ${isLive ? `
                  <button type="button" class="btn btn-primary" style="flex:1;background:#dc2626;border-color:#dc2626;font-weight:700;" onclick="LiveEventsModule.openWatchModal(${ev.id})">🔴 Watch Live</button>
                ` : isCompleted && ev.replay_enabled && hasVideo ? `
                  <button type="button" class="btn btn-primary" style="flex:1;" onclick="LiveEventsModule.openWatchModal(${ev.id})">▶ Watch Recording</button>
                ` : `
                  <button type="button" class="btn btn-secondary" style="flex:1;" onclick="LiveEventsModule.openWatchModal(${ev.id})">ℹ View Details</button>
                `}
              </div>
            </div>
          </div>
        `;
      };

      container.innerHTML = `
        <div class="page-header" style="margin-bottom:1.5rem;">
          <div style="font-size:0.78rem;font-weight:700;color:#dc2626;text-transform:uppercase;">School Broadcasts</div>
          <h1 class="page-title" style="margin:0.2rem 0 0 0;font-size:1.65rem;font-weight:800;">School Live Events</h1>
          <p style="margin:0.25rem 0 0 0;color:var(--text-secondary);">Watch live school celebrations, guest lectures, and PTMs directly inside the app.</p>
        </div>

        ${liveEvents.length > 0 ? `
          <h2 style="font-size:1.15rem;margin:0 0 0.75rem 0;color:#dc2626;">🔴 Currently Live</h2>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:1rem;margin-bottom:2rem;">
            ${liveEvents.map(renderCard).join('')}
          </div>
        ` : ''}

        <h2 style="font-size:1.15rem;margin:0 0 0.75rem 0;">📅 Upcoming &amp; Scheduled Events</h2>
        ${upcomingEvents.length > 0 ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:1rem;margin-bottom:2rem;">
            ${upcomingEvents.map(renderCard).join('')}
          </div>
        ` : `<div class="card" style="padding:1.5rem;margin-bottom:2rem;color:var(--text-secondary);">No upcoming scheduled events for your class/audience at this time.</div>`}

        <h2 style="font-size:1.15rem;margin:0 0 0.75rem 0;">✅ Completed Events</h2>
        ${completedEvents.length > 0 ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:1rem;">
            ${completedEvents.map(renderCard).join('')}
          </div>
        ` : `<div class="card" style="padding:1.5rem;color:var(--text-secondary);">No completed events recorded yet.</div>`}
      `;
    },

    openEventModal(eventId = null) {
      this.editingEventId = eventId;
      this.pendingPosterBase64 = null;
      const ev = eventId ? this.events.find(e => e.id === eventId) : null;

      let modal = document.getElementById('live-event-editor-modal');
      if (modal) modal.remove();

      const selectedClassIds = new Set((ev?.audience || []).map(a => Number(a.class_id)).filter(Boolean));
      const selectedSectionIds = new Set((ev?.audience || []).map(a => Number(a.section_id)).filter(Boolean));

      const classCheckboxes = this.classes.map(c => `
        <label style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border:1px solid var(--border-subtle);border-radius:6px;font-size:0.82rem;cursor:pointer;">
          <input type="checkbox" class="le-class-cb" value="${c.id}" ${selectedClassIds.has(Number(c.id)) ? 'checked' : ''}> ${escapeHtml(c.name)}
        </label>
      `).join('');

      modal = document.createElement('div');
      modal.id = 'live-event-editor-modal';
      modal.className = 'modal-overlay active';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:1rem;';
      modal.innerHTML = `
        <div class="modal-dialog" style="background:var(--bg-surface,#ffffff);color:var(--text-primary,#0f172a);width:100%;max-width:720px;max-height:92vh;overflow-y:auto;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,0.3);">
          <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;padding:1.1rem 1.4rem;border-bottom:1px solid var(--border-subtle,#e2e8f0);">
            <h3 style="margin:0;font-weight:800;">${ev ? 'Edit Live Event' : 'Create New Live Event'}</h3>
            <button type="button" onclick="document.getElementById('live-event-editor-modal').remove()" style="background:none;border:none;font-size:1.4rem;cursor:pointer;">&times;</button>
          </div>
          <div style="padding:1.25rem 1.4rem;display:flex;flex-direction:column;gap:0.9rem;">
            <div class="form-group">
              <label class="form-label">Event Title *</label>
              <input type="text" id="le-title" class="form-control" value="${escapeHtml(ev?.title || '')}" placeholder="e.g. Annual Day Celebrations 2026" required>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
              <div class="form-group">
                <label class="form-label">Category *</label>
                <select id="le-category" class="form-select">
                  ${EVENT_CATEGORIES.map(c => `<option value="${escapeHtml(c)}" ${ev?.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Venue</label>
                <input type="text" id="le-venue" class="form-control" value="${escapeHtml(ev?.venue || '')}" placeholder="e.g. Main School Auditorium">
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0.75rem;">
              <div class="form-group">
                <label class="form-label">Event Date *</label>
                <input type="date" id="le-date" class="form-control" value="${escapeHtml(ev?.event_date || new Date().toISOString().slice(0, 10))}" required>
              </div>
              <div class="form-group">
                <label class="form-label">Start Time *</label>
                <input type="time" id="le-start" class="form-control" value="${escapeHtml(ev?.start_time || '10:00')}" required>
              </div>
              <div class="form-group">
                <label class="form-label">End Time</label>
                <input type="time" id="le-end" class="form-control" value="${escapeHtml(ev?.end_time || '12:00')}">
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Description</label>
              <textarea id="le-desc" class="form-control" rows="3" placeholder="Event agenda, chief guest details, and instructions...">${escapeHtml(ev?.description || '')}</textarea>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
              <div class="form-group">
                <label class="form-label">Target Audience *</label>
                <select id="le-audience" class="form-select" onchange="LiveEventsModule.onAudienceChange()">
                  <option value="entire_school" ${ev?.audience_type === 'entire_school' ? 'selected' : ''}>Entire School</option>
                  <option value="all_students_parents" ${ev?.audience_type === 'all_students_parents' ? 'selected' : ''}>All Students &amp; Parents</option>
                  <option value="selected_classes" ${ev?.audience_type === 'selected_classes' ? 'selected' : ''}>Selected Standards / Classes</option>
                  <option value="teachers" ${ev?.audience_type === 'teachers' ? 'selected' : ''}>Teachers Only</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Streaming Method</label>
                <select id="le-stream-method" class="form-select" onchange="LiveEventsModule.onStreamMethodChange()">
                  <option value="youtube_url" ${ev?.streaming_method === 'youtube_url' ? 'selected' : ''}>Option 1: YouTube Live Stream URL</option>
                  <option value="youtube_oauth" ${ev?.streaming_method === 'youtube_oauth' ? 'selected' : ''}>Option 1B: YouTube Channel OAuth</option>
                  <option value="direct_camera" ${ev?.streaming_method === 'direct_camera' ? 'selected' : ''}>Option 2: Direct Camera Live Streaming (WebRTC)</option>
                  <option value="in_person" ${ev?.streaming_method === 'in_person' ? 'selected' : ''}>In-Person (No Stream)</option>
                </select>
              </div>
            </div>
            <div id="le-class-picker" style="display:${ev?.audience_type === 'selected_classes' ? 'flex' : 'none'};flex-wrap:wrap;gap:6px;padding:0.65rem;background:#f8fafc;border-radius:8px;">
              ${classCheckboxes || '<span style="font-size:0.82rem;color:#64748b;">No classes found.</span>'}
            </div>
            <div class="form-group" id="le-yt-url-group" style="display:${(ev?.streaming_method === 'direct_camera' || ev?.streaming_method === 'in_person') ? 'none' : 'block'};">
              <label class="form-label">YouTube Live Stream URL</label>
              <div style="display:flex;gap:0.5rem;">
                <input type="url" id="le-yt-url" class="form-control" value="${escapeHtml(ev?.stream?.youtube_url || '')}" placeholder="https://www.youtube.com/watch?v=... or https://youtube.com/live/...">
                <button type="button" class="btn btn-secondary" onclick="LiveEventsModule.validateModalYouTubeUrl()">Validate URL</button>
              </div>
              <div id="le-yt-validation-msg" style="margin-top:4px;font-size:0.8rem;"></div>
            </div>
            <div class="form-group">
              <label class="form-label">Event Poster / Thumbnail (PNG/JPG/WEBP, max 5MB)</label>
              <input type="file" id="le-poster-file" accept="image/png,image/jpeg,image/webp" class="form-control" onchange="LiveEventsModule.handlePosterUpload(this)">
            </div>
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.88rem;cursor:pointer;">
              <input type="checkbox" id="le-replay" ${ev?.replay_enabled ? 'checked' : ''}> Enable recorded video / replay after event completes
            </label>
          </div>
          <div style="padding:1rem 1.4rem;border-top:1px solid var(--border-subtle,#e2e8f0);display:flex;justify-content:flex-end;gap:0.6rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary" onclick="document.getElementById('live-event-editor-modal').remove()">Cancel</button>
            <button type="button" class="btn btn-secondary" onclick="LiveEventsModule.saveEvent('Draft')">💾 Save as Draft</button>
            <button type="button" class="btn btn-primary" onclick="LiveEventsModule.saveEvent('Scheduled')">📢 Schedule &amp; Publish</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    },

    onAudienceChange() {
      const sel = document.getElementById('le-audience');
      const picker = document.getElementById('le-class-picker');
      if (sel && picker) {
        picker.style.display = sel.value === 'selected_classes' ? 'flex' : 'none';
      }
    },

    onStreamMethodChange() {
      const sel = document.getElementById('le-stream-method');
      const ytGroup = document.getElementById('le-yt-url-group');
      if (sel && ytGroup) {
        ytGroup.style.display = (sel.value === 'direct_camera' || sel.value === 'in_person') ? 'none' : 'block';
      }
    },

    handlePosterUpload(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        window.RexApi.showToast('Poster image must be under 5MB.', 'error');
        input.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => { this.pendingPosterBase64 = reader.result; };
      reader.readAsDataURL(file);
    },

    async validateModalYouTubeUrl() {
      const urlInput = document.getElementById('le-yt-url');
      const msgEl = document.getElementById('le-yt-validation-msg');
      if (!urlInput || !msgEl) return;
      msgEl.textContent = 'Checking YouTube URL...';
      try {
        const res = await window.RexApi.validateYouTubeUrl(urlInput.value);
        msgEl.innerHTML = `<span style="color:#059669;">✓ Valid Video ID: <code>${escapeHtml(res.videoId)}</code> (${escapeHtml(res.streamStatus)}) ${res.warning ? ' - ' + escapeHtml(res.warning) : ''}</span>`;
      } catch (err) {
        msgEl.innerHTML = `<span style="color:#dc2626;">⚠ ${escapeHtml(err.message)}</span>`;
      }
    },

    async saveEvent(targetStatus) {
      const title = document.getElementById('le-title')?.value?.trim();
      const eventDate = document.getElementById('le-date')?.value;
      const startTime = document.getElementById('le-start')?.value;
      if (!title || !eventDate || !startTime) {
        window.RexApi.showToast('Title, date, and start time are required.', 'error');
        return;
      }

      const classIds = Array.from(document.querySelectorAll('.le-class-cb:checked')).map(cb => Number(cb.value));
      const payload = {
        title,
        category: document.getElementById('le-category')?.value,
        venue: document.getElementById('le-venue')?.value,
        eventDate,
        startTime,
        endTime: document.getElementById('le-end')?.value,
        description: document.getElementById('le-desc')?.value,
        audienceType: document.getElementById('le-audience')?.value,
        classIds,
        streamingMethod: document.getElementById('le-stream-method')?.value,
        youtubeUrl: document.getElementById('le-yt-url')?.value?.trim(),
        replayEnabled: Boolean(document.getElementById('le-replay')?.checked),
        status: targetStatus
      };
      if (this.pendingPosterBase64) {
        payload.posterBase64 = this.pendingPosterBase64;
      }

      try {
        if (this.editingEventId) {
          await window.RexApi.updateLiveEvent(this.editingEventId, payload);
          if (targetStatus === 'Scheduled') {
            await window.RexApi.updateLiveEventStatus(this.editingEventId, 'Scheduled');
          }
          window.RexApi.showToast('Live event updated.', 'success');
        } else {
          await window.RexApi.createLiveEvent(payload);
          window.RexApi.showToast(`Live event saved as ${targetStatus}.`, 'success');
        }
        const modal = document.getElementById('live-event-editor-modal');
        if (modal) modal.remove();
        await this.render();
      } catch (err) {
        window.RexApi.showToast(err.message || 'Failed to save event.', 'error');
      }
    },

    async changeStatus(eventId, status, replayEnabled = undefined) {
      try {
        const res = await window.RexApi.updateLiveEventStatus(eventId, status, replayEnabled);
        if (res.warning) {
          window.RexApi.showToast(res.warning, 'warning');
        } else {
          window.RexApi.showToast(`Event marked as ${status}.`, 'success');
        }
        await this.render();
      } catch (err) {
        window.RexApi.showToast(err.message || 'Could not update event status.', 'error');
      }
    },

    async deleteEvent(eventId) {
      if (!confirm('Delete this live event permanently?')) return;
      try {
        await window.RexApi.deleteLiveEvent(eventId);
        window.RexApi.showToast('Live event deleted.', 'success');
        await this.render();
      } catch (err) {
        window.RexApi.showToast(err.message, 'error');
      }
    },

    async openWatchModal(eventId) {
      let ev = this.events.find(e => e.id === eventId);
      try {
        const res = await window.RexApi.getLiveEventById(eventId, true);
        if (res && res.event) ev = res.event;
      } catch (_) {}
      if (!ev) return;

      // Record real view
      window.RexApi.recordLiveEventView(ev.id).catch(() => {});

      // Route to Direct Camera WebRTC Viewer if streaming_method === 'direct_camera'
      if (ev.streaming_method === 'direct_camera') {
        return this.openDirectViewerModal(ev);
      }

      const stream = ev.stream || {};
      const isLive = ev.status === 'Live';
      const isCompletedReplay = ev.status === 'Completed' && ev.replay_enabled;
      const canShowPlayer = (isLive || isCompletedReplay) && stream.youtube_video_id && stream.youtube_stream_status !== 'unavailable' && stream.youtube_stream_status !== 'embed_restricted';

      let playerAreaHtml = '';
      if (ev.status === 'Scheduled' || ev.status === 'Draft') {
        playerAreaHtml = `
          <div style="padding:2.5rem 1.5rem;text-align:center;background:#0f172a;color:#f8fafc;border-radius:10px;">
            <div style="font-size:2.2rem;margin-bottom:0.5rem;">⏰</div>
            <h4 style="margin:0 0 0.4rem 0;">Event Has Not Started Yet</h4>
            <p style="margin:0;color:#cbd5e1;font-size:0.9rem;">Scheduled for ${escapeHtml(ev.event_date)} at ${escapeHtml(ev.start_time)}. The live video player will appear here once the school starts the stream.</p>
          </div>
        `;
      } else if (ev.status === 'Cancelled') {
        playerAreaHtml = `
          <div style="padding:2.5rem 1.5rem;text-align:center;background:#450a0a;color:#fee2e2;border-radius:10px;">
            <h4 style="margin:0 0 0.4rem 0;">Event Cancelled</h4>
            <p style="margin:0;font-size:0.9rem;">This event was cancelled by the school administration.</p>
          </div>
        `;
      } else if (canShowPlayer) {
        playerAreaHtml = `
          <div id="le-player-wrapper" style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:10px;background:#000;">
            <iframe
              id="le-yt-iframe"
              src="${escapeHtml(stream.embed_url)}"
              title="${escapeHtml(ev.title)}"
              style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowfullscreen>
            </iframe>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.65rem;flex-wrap:wrap;gap:0.5rem;">
            <button type="button" class="btn btn-sm btn-secondary" onclick="const el=document.getElementById('le-yt-iframe'); if(el&&el.requestFullscreen)el.requestFullscreen();">⛶ Fullscreen</button>
            <a href="${escapeHtml(stream.youtube_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-secondary">↗ Open on YouTube (if playback restricted)</a>
          </div>
        `;
      } else {
        playerAreaHtml = `
          <div style="padding:2rem 1.5rem;text-align:center;background:#1e293b;color:#f8fafc;border-radius:10px;">
            <div style="font-size:2rem;margin-bottom:0.5rem;">⚠️</div>
            <h4 style="margin:0 0 0.4rem 0;">Stream Unavailable or Embedded Playback Restricted</h4>
            <p style="margin:0 0 1rem 0;color:#cbd5e1;font-size:0.88rem;">${escapeHtml(stream.last_error || 'The YouTube video stream is currently unavailable for in-app playback.')}</p>
            ${stream.youtube_url ? `<a href="${escapeHtml(stream.youtube_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="background:#dc2626;border-color:#dc2626;">↗ Watch Directly on YouTube</a>` : ''}
          </div>
        `;
      }

      let modal = document.getElementById('live-event-watch-modal');
      if (modal) modal.remove();

      modal = document.createElement('div');
      modal.id = 'live-event-watch-modal';
      modal.className = 'modal-overlay active';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.75);z-index:9999;display:flex;align-items:center;justify-content:center;padding:1rem;';
      modal.innerHTML = `
        <div style="background:var(--bg-surface,#ffffff);color:var(--text-primary,#0f172a);width:100%;max-width:860px;max-height:94vh;overflow-y:auto;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,0.4);">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:1rem 1.4rem;border-bottom:1px solid var(--border-subtle,#e2e8f0);">
            <div style="display:flex;align-items:center;gap:0.65rem;">
              ${statusBadgeHtml(ev.status)}
              <h3 style="margin:0;font-weight:800;">${escapeHtml(ev.title)}</h3>
            </div>
            <button type="button" onclick="document.getElementById('live-event-watch-modal').remove()" style="background:none;border:none;font-size:1.5rem;cursor:pointer;">&times;</button>
          </div>
          <div style="padding:1.25rem 1.4rem;">
            ${playerAreaHtml}
            <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border-subtle,#e2e8f0);">
              <div style="font-size:0.85rem;color:var(--text-secondary);margin-bottom:0.4rem;">
                🏫 <strong>${escapeHtml(ev.school_name)}</strong> &bull; 📅 ${escapeHtml(ev.event_date)} (${escapeHtml(ev.start_time)}${ev.end_time ? ' - ' + escapeHtml(ev.end_time) : ''}) ${ev.venue ? `&bull; 📍 ${escapeHtml(ev.venue)}` : ''}
              </div>
              <p style="margin:0.4rem 0 0 0;font-size:0.92rem;line-height:1.55;">${escapeHtml(ev.description || 'No description provided.')}</p>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    },

    // ========================================================================
    // DIRECT CAMERA LIVE STUDIO (ADMIN WEBRTC PUBLISHER)
    // ========================================================================
    studioState: {
      eventId: null,
      stream: null,
      ws: null,
      peers: {},
      iceServers: [],
      sessionId: null,
      facingMode: 'user',
      micMuted: false,
      cameraEnabled: true,
      isLive: false,
      startedAtMs: null,
      timerHandle: null,
      audioCtx: null,
      analyserHandle: null
    },

    getWsUrl(wsPath, token) {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}${wsPath}?token=${encodeURIComponent(token)}`;
    },

    async openBroadcastStudio(eventId) {
      const ev = this.events.find(e => e.id === eventId);
      if (!ev) return;

      this.cleanupBroadcastStudio();
      this.studioState.eventId = eventId;
      this.studioState.micMuted = false;
      this.studioState.cameraEnabled = true;
      this.studioState.isLive = false;

      let modal = document.getElementById('live-studio-modal');
      if (modal) modal.remove();

      modal = document.createElement('div');
      modal.id = 'live-studio-modal';
      modal.className = 'modal-overlay active';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.85);z-index:10000;display:flex;align-items:center;justify-content:center;padding:1rem;';
      modal.innerHTML = `
        <div style="background:#0f172a;color:#f8fafc;width:100%;max-width:920px;max-height:94vh;overflow-y:auto;border-radius:16px;border:1px solid #334155;box-shadow:0 24px 60px rgba(0,0,0,0.6);">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:1rem 1.4rem;border-bottom:1px solid #1e293b;">
            <div style="display:flex;align-items:center;gap:0.75rem;">
              <span id="studio-live-badge" style="background:#475569;color:#fff;padding:4px 10px;border-radius:999px;font-size:0.75rem;font-weight:800;">PREVIEW</span>
              <div>
                <h3 style="margin:0;font-size:1.05rem;font-weight:800;">🎥 Direct Camera Live Studio — ${escapeHtml(ev.title)}</h3>
                <div id="studio-status-line" style="font-size:0.78rem;color:#94a3b8;">Initializing camera &amp; microphone...</div>
              </div>
            </div>
            <button type="button" onclick="LiveEventsModule.closeBroadcastStudio()" style="background:none;border:none;color:#cbd5e1;font-size:1.5rem;cursor:pointer;">&times;</button>
          </div>

          <div style="padding:1.25rem 1.4rem;">
            <div style="position:relative;background:#000;border-radius:12px;overflow:hidden;aspect-ratio:16/9;border:1px solid #334155;">
              <video id="studio-preview-video" autoplay muted playsinline style="width:100%;height:100%;object-fit:cover;"></video>
              <div style="position:absolute;top:12px;right:12px;display:flex;gap:8px;">
                <span id="studio-timer" style="background:rgba(0,0,0,0.7);padding:4px 10px;border-radius:6px;font-family:monospace;font-size:0.85rem;">00:00</span>
                <span id="studio-viewer-pill" style="background:rgba(0,0,0,0.7);padding:4px 10px;border-radius:6px;font-size:0.82rem;">👁 0 viewers</span>
              </div>
              <div id="studio-error-overlay" style="display:none;position:absolute;inset:0;background:rgba(15,23,42,0.92);align-items:center;justify-content:center;text-align:center;padding:1.5rem;flex-direction:column;"></div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:0.75rem;margin-top:0.9rem;background:#1e293b;padding:0.85rem;border-radius:10px;font-size:0.8rem;">
              <div><strong>Permission Status:</strong> <span id="studio-perm-status">Requesting...</span></div>
              <div><strong>Selected Camera:</strong> <span id="studio-cam-label">Detecting...</span></div>
              <div><strong>Mic Input Level:</strong> <div style="height:8px;background:#334155;border-radius:4px;overflow:hidden;margin-top:4px;"><div id="studio-mic-meter" style="height:100%;width:0%;background:#22c55e;transition:width 0.1s;"></div></div></div>
              <div><strong>Connection:</strong> <span id="studio-conn-quality">Standby</span></div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;margin-top:1rem;">
              <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
                <button type="button" id="btn-studio-mic" class="btn btn-secondary" onclick="LiveEventsModule.toggleStudioMic()">🎙️ Mute Mic</button>
                <button type="button" id="btn-studio-cam" class="btn btn-secondary" onclick="LiveEventsModule.toggleStudioCamera()">📷 Camera Off</button>
                <button type="button" class="btn btn-secondary" onclick="LiveEventsModule.switchStudioCamera()">🔄 Switch Camera</button>
              </div>
              <div style="display:flex;gap:0.5rem;">
                <button type="button" id="btn-studio-start" class="btn btn-primary" style="background:#dc2626;border-color:#dc2626;font-weight:800;padding:0.65rem 1.25rem;" onclick="LiveEventsModule.startDirectBroadcast()">🔴 Start Live</button>
                <button type="button" id="btn-studio-end" class="btn btn-secondary" style="display:none;background:#991b1b;color:#fff;border-color:#991b1b;font-weight:800;padding:0.65rem 1.25rem;" onclick="LiveEventsModule.endDirectBroadcast(${ev.id})">⏹ End Live</button>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      await this.initStudioMedia();
    },

    async initStudioMedia() {
      const statusEl = document.getElementById('studio-status-line');
      const permEl = document.getElementById('studio-perm-status');
      const camLabelEl = document.getElementById('studio-cam-label');
      const errOverlay = document.getElementById('studio-error-overlay');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (errOverlay) {
          errOverlay.style.display = 'flex';
          errOverlay.innerHTML = '<h4>Camera API Unavailable</h4><p>Camera streaming requires HTTPS or localhost.</p>';
        }
        if (permEl) permEl.textContent = 'Unsupported Context';
        return;
      }

      try {
        if (this.studioState.stream) {
          this.studioState.stream.getTracks().forEach(t => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: this.studioState.facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: { echoCancellation: true, noiseSuppression: true }
        });
        this.studioState.stream = stream;

        const videoEl = document.getElementById('studio-preview-video');
        if (videoEl) videoEl.srcObject = stream;

        const vTrack = stream.getVideoTracks()[0];
        if (permEl) permEl.innerHTML = '<span style="color:#4ade80;">Camera &amp; Mic Granted</span>';
        if (camLabelEl) camLabelEl.textContent = vTrack ? (vTrack.label || 'Default Camera') : 'None';
        if (statusEl) statusEl.textContent = 'Camera & microphone ready. Click Start Live when ready to broadcast.';
        if (errOverlay) errOverlay.style.display = 'none';

        this.startMicLevelMeter(stream);
      } catch (err) {
        let msg = err.message || 'Could not access camera or microphone.';
        if (err.name === 'NotAllowedError') msg = 'Camera or microphone permission was denied. Please allow access in browser settings.';
        else if (err.name === 'NotReadableError') msg = 'Camera or microphone is already in use by another application.';
        else if (err.name === 'NotFoundError') msg = 'No camera or microphone device found.';
        if (permEl) permEl.innerHTML = `<span style="color:#f87171;">${escapeHtml(err.name || 'Error')}</span>`;
        if (statusEl) statusEl.textContent = msg;
        if (errOverlay) {
          errOverlay.style.display = 'flex';
          errOverlay.innerHTML = `<h4 style="color:#f87171;margin-bottom:0.5rem;">Media Access Error</h4><p style="max-width:420px;">${escapeHtml(msg)}</p><button type="button" class="btn btn-primary" onclick="LiveEventsModule.initStudioMedia()">Retry Camera</button>`;
        }
      }
    },

    startMicLevelMeter(stream) {
      try {
        if (this.studioState.audioCtx) this.studioState.audioCtx.close().catch(() => {});
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        this.studioState.audioCtx = ctx;

        const tick = () => {
          if (!this.studioState.stream) return;
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / data.length;
          const pct = this.studioState.micMuted ? 0 : Math.min(100, Math.round((avg / 128) * 100));
          const meter = document.getElementById('studio-mic-meter');
          if (meter) meter.style.width = `${pct}%`;
          this.studioState.analyserHandle = requestAnimationFrame(tick);
        };
        tick();
      } catch (_) {}
    },

    async startDirectBroadcast() {
      if (!this.studioState.stream) {
        window.RexApi.showToast('Camera & microphone must be active before going live.', 'error');
        return;
      }
      const startBtn = document.getElementById('btn-studio-start');
      const endBtn = document.getElementById('btn-studio-end');
      const statusEl = document.getElementById('studio-status-line');
      const connEl = document.getElementById('studio-conn-quality');

      if (startBtn) startBtn.disabled = true;
      if (connEl) connEl.textContent = 'Creating session...';

      try {
        const res = await window.RexApi.createDirectStreamSession(this.studioState.eventId);
        this.studioState.sessionId = res.sessionId;
        this.studioState.iceServers = res.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];
        this.studioState.isLive = true;
        this.studioState.startedAtMs = Date.now();

        this.connectPublisherWebSocket(res.wsPath, res.streamToken);

        const badge = document.getElementById('studio-live-badge');
        if (badge) { badge.style.background = '#dc2626'; badge.textContent = '🔴 LIVE'; }
        if (startBtn) startBtn.style.display = 'none';
        if (endBtn) endBtn.style.display = 'inline-flex';
        if (statusEl) statusEl.textContent = `Broadcasting live • Session: ${res.sessionId}`;

        this.studioState.timerHandle = setInterval(() => {
          const sec = Math.floor((Date.now() - this.studioState.startedAtMs) / 1000);
          const m = String(Math.floor(sec / 60)).padStart(2, '0');
          const s = String(sec % 60).padStart(2, '0');
          const tEl = document.getElementById('studio-timer');
          if (tEl) tEl.textContent = `${m}:${s}`;
        }, 1000);
      } catch (err) {
        if (startBtn) startBtn.disabled = false;
        window.RexApi.showToast(err.message || 'Failed to start broadcast.', 'error');
      }
    },

    connectPublisherWebSocket(wsPath, token) {
      const ws = new WebSocket(this.getWsUrl(wsPath, token));
      this.studioState.ws = ws;
      const connEl = document.getElementById('studio-conn-quality');

      ws.onopen = () => {
        if (connEl) connEl.innerHTML = '<span style="color:#4ade80;">Connected (Live)</span>';
      };

      ws.onmessage = async (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }

        if (msg.type === 'viewer-joined') {
          const vPill = document.getElementById('studio-viewer-pill');
          if (vPill) vPill.textContent = `👁 ${msg.viewerCount} viewer(s)`;
          await this.createPublisherPeerForViewer(msg.viewerId);
        } else if (msg.type === 'viewer-left') {
          const vPill = document.getElementById('studio-viewer-pill');
          if (vPill) vPill.textContent = `👁 ${msg.viewerCount} viewer(s)`;
          if (this.studioState.peers[msg.viewerId]) {
            this.studioState.peers[msg.viewerId].close();
            delete this.studioState.peers[msg.viewerId];
          }
        } else if (msg.type === 'answer' && msg.viewerId && msg.sdp) {
          const pc = this.studioState.peers[msg.viewerId];
          if (pc) await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        } else if (msg.type === 'ice-candidate' && msg.viewerId && msg.candidate) {
          const pc = this.studioState.peers[msg.viewerId];
          if (pc) await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        }
      };

      ws.onclose = () => {
        if (this.studioState.isLive) {
          if (connEl) connEl.innerHTML = '<span style="color:#fbbf24;">Reconnecting...</span>';
          setTimeout(() => {
            if (this.studioState.isLive) this.connectPublisherWebSocket(wsPath, token);
          }, 2500);
        }
      };
    },

    async createPublisherPeerForViewer(viewerId) {
      if (this.studioState.peers[viewerId]) {
        this.studioState.peers[viewerId].close();
      }
      const pc = new RTCPeerConnection({ iceServers: this.studioState.iceServers });
      this.studioState.peers[viewerId] = pc;

      this.studioState.stream.getTracks().forEach(track => {
        pc.addTrack(track, this.studioState.stream);
      });

      pc.onicecandidate = (e) => {
        if (e.candidate && this.studioState.ws && this.studioState.ws.readyState === 1) {
          this.studioState.ws.send(JSON.stringify({
            type: 'ice-candidate',
            targetViewerId: viewerId,
            candidate: e.candidate
          }));
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (this.studioState.ws && this.studioState.ws.readyState === 1) {
        this.studioState.ws.send(JSON.stringify({
          type: 'offer',
          targetViewerId: viewerId,
          sdp: pc.localDescription
        }));
      }
    },

    toggleStudioMic() {
      if (!this.studioState.stream) return;
      this.studioState.micMuted = !this.studioState.micMuted;
      this.studioState.stream.getAudioTracks().forEach(t => { t.enabled = !this.studioState.micMuted; });
      const btn = document.getElementById('btn-studio-mic');
      if (btn) btn.textContent = this.studioState.micMuted ? '🔇 Unmute Mic' : '🎙️ Mute Mic';
      if (this.studioState.ws && this.studioState.ws.readyState === 1) {
        this.studioState.ws.send(JSON.stringify({
          type: 'media-state',
          micMuted: this.studioState.micMuted,
          cameraEnabled: this.studioState.cameraEnabled
        }));
      }
    },

    toggleStudioCamera() {
      if (!this.studioState.stream) return;
      this.studioState.cameraEnabled = !this.studioState.cameraEnabled;
      this.studioState.stream.getVideoTracks().forEach(t => { t.enabled = this.studioState.cameraEnabled; });
      const btn = document.getElementById('btn-studio-cam');
      if (btn) btn.textContent = this.studioState.cameraEnabled ? '📷 Camera Off' : '📷 Camera On';
      if (this.studioState.ws && this.studioState.ws.readyState === 1) {
        this.studioState.ws.send(JSON.stringify({
          type: 'media-state',
          micMuted: this.studioState.micMuted,
          cameraEnabled: this.studioState.cameraEnabled
        }));
      }
    },

    async switchStudioCamera() {
      this.studioState.facingMode = this.studioState.facingMode === 'user' ? 'environment' : 'user';
      await this.initStudioMedia();
      if (this.studioState.isLive && this.studioState.stream) {
        const newVideoTrack = this.studioState.stream.getVideoTracks()[0];
        if (newVideoTrack) {
          Object.values(this.studioState.peers).forEach(pc => {
            const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
            if (sender) sender.replaceTrack(newVideoTrack);
          });
        }
      }
    },

    async endDirectBroadcast(eventId) {
      if (!confirm('Are you sure you want to END this live broadcast? All connected viewers will be disconnected.')) return;
      try {
        const res = await window.RexApi.endDirectStream(eventId || this.studioState.eventId);
        this.cleanupBroadcastStudio();
        const modal = document.getElementById('live-studio-modal');
        if (modal) modal.remove();
        window.RexApi.showToast(`Broadcast ended. Duration: ${res.durationSeconds || 0}s.`, 'success');
        await this.render();
      } catch (err) {
        window.RexApi.showToast(err.message || 'Failed to end broadcast.', 'error');
      }
    },

    closeBroadcastStudio() {
      if (this.studioState.isLive) {
        if (!confirm('You are currently LIVE! Closing the studio will end your broadcast. Continue?')) return;
        this.endDirectBroadcast(this.studioState.eventId);
        return;
      }
      this.cleanupBroadcastStudio();
      const modal = document.getElementById('live-studio-modal');
      if (modal) modal.remove();
    },

    cleanupBroadcastStudio() {
      this.studioState.isLive = false;
      if (this.studioState.timerHandle) { clearInterval(this.studioState.timerHandle); this.studioState.timerHandle = null; }
      if (this.studioState.analyserHandle) { cancelAnimationFrame(this.studioState.analyserHandle); this.studioState.analyserHandle = null; }
      if (this.studioState.audioCtx) { this.studioState.audioCtx.close().catch(() => {}); this.studioState.audioCtx = null; }
      if (this.studioState.stream) { this.studioState.stream.getTracks().forEach(t => t.stop()); this.studioState.stream = null; }
      Object.values(this.studioState.peers).forEach(pc => pc.close());
      this.studioState.peers = {};
      if (this.studioState.ws) { try { this.studioState.ws.close(); } catch (_) {} this.studioState.ws = null; }
    },

    // ========================================================================
    // DIRECT CAMERA LIVE VIEWER (PARENT / STUDENT / TEACHER WEBRTC VIEWER)
    // ========================================================================
    viewerState: { ws: null, pc: null, eventId: null },

    async openDirectViewerModal(ev) {
      this.cleanupDirectViewer();
      this.viewerState.eventId = ev.id;

      let modal = document.getElementById('live-event-watch-modal');
      if (modal) modal.remove();

      modal = document.createElement('div');
      modal.id = 'live-event-watch-modal';
      modal.className = 'modal-overlay active';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;padding:1rem;';
      modal.innerHTML = `
        <div style="background:var(--bg-surface,#ffffff);color:var(--text-primary,#0f172a);width:100%;max-width:860px;max-height:94vh;overflow-y:auto;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,0.45);">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:1rem 1.4rem;border-bottom:1px solid var(--border-subtle,#e2e8f0);">
            <div style="display:flex;align-items:center;gap:0.65rem;">
              ${statusBadgeHtml(ev.status)}
              <h3 style="margin:0;font-weight:800;">${escapeHtml(ev.title)}</h3>
            </div>
            <button type="button" onclick="LiveEventsModule.closeDirectViewerModal()" style="background:none;border:none;font-size:1.5rem;cursor:pointer;">&times;</button>
          </div>
          <div style="padding:1.25rem 1.4rem;">
            <div style="position:relative;background:#000;border-radius:10px;overflow:hidden;aspect-ratio:16/9;">
              <video id="viewer-live-video" autoplay playsinline controls style="width:100%;height:100%;object-fit:contain;"></video>
              <div id="viewer-status-overlay" style="position:absolute;inset:0;background:rgba(15,23,42,0.82);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:1.5rem;">
                <div style="font-size:1.8rem;margin-bottom:0.4rem;">📡</div>
                <div id="viewer-status-text">Connecting to live school broadcast...</div>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.65rem;flex-wrap:wrap;gap:0.5rem;">
              <div id="viewer-media-badge" style="font-size:0.82rem;color:var(--text-secondary);">Direct Camera WebRTC Stream</div>
              <div style="display:flex;gap:0.5rem;">
                <button type="button" class="btn btn-sm btn-secondary" onclick="LiveEventsModule.connectDirectViewer(${ev.id})">🔄 Retry</button>
                <button type="button" class="btn btn-sm btn-secondary" onclick="const v=document.getElementById('viewer-live-video'); if(v&&v.requestFullscreen)v.requestFullscreen();">⛶ Fullscreen</button>
              </div>
            </div>
            <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border-subtle,#e2e8f0);">
              <div style="font-size:0.85rem;color:var(--text-secondary);">🏫 <strong>${escapeHtml(ev.school_name)}</strong> &bull; 📅 ${escapeHtml(ev.event_date)} (${escapeHtml(ev.start_time)})</div>
              <p style="margin:0.4rem 0 0 0;font-size:0.92rem;">${escapeHtml(ev.description || '')}</p>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      if (ev.status !== 'Live') {
        const ov = document.getElementById('viewer-status-overlay');
        const txt = document.getElementById('viewer-status-text');
        if (ov && txt) {
          txt.innerHTML = ev.status === 'Completed'
            ? '<strong>This live broadcast has ended.</strong>'
            : `<strong>Broadcast has not started yet.</strong><br/>Scheduled for ${escapeHtml(ev.event_date)} at ${escapeHtml(ev.start_time)}.`;
        }
        return;
      }

      await this.connectDirectViewer(ev.id);
    },

    async connectDirectViewer(eventId) {
      this.cleanupDirectViewer();
      const overlay = document.getElementById('viewer-status-overlay');
      const statusTxt = document.getElementById('viewer-status-text');
      const mediaBadge = document.getElementById('viewer-media-badge');
      if (overlay) overlay.style.display = 'flex';
      if (statusTxt) statusTxt.textContent = 'Authenticating & connecting to live stream...';

      try {
        const joinRes = await window.RexApi.joinDirectStream(eventId);
        const pc = new RTCPeerConnection({ iceServers: joinRes.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }] });
        this.viewerState.pc = pc;

        pc.ontrack = (e) => {
          const videoEl = document.getElementById('viewer-live-video');
          if (videoEl && e.streams && e.streams[0]) {
            videoEl.srcObject = e.streams[0];
            if (overlay) overlay.style.display = 'none';
          }
        };

        const ws = new WebSocket(this.getWsUrl(joinRes.wsPath, joinRes.streamToken));
        this.viewerState.ws = ws;

        pc.onicecandidate = (e) => {
          if (e.candidate && ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'ice-candidate', candidate: e.candidate }));
          }
        };

        ws.onmessage = async (ev) => {
          let msg;
          try { msg = JSON.parse(ev.data); } catch (_) { return; }

          if (msg.type === 'viewer-connected' && !msg.publisherOnline) {
            if (statusTxt) statusTxt.textContent = 'Waiting for school broadcaster camera feed...';
          } else if (msg.type === 'offer' && msg.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            ws.send(JSON.stringify({ type: 'answer', sdp: pc.localDescription }));
          } else if (msg.type === 'ice-candidate' && msg.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          } else if (msg.type === 'media-state' && mediaBadge) {
            mediaBadge.textContent = `${msg.micMuted ? '🔇 Broadcaster Muted' : '🔊 Audio Live'} • ${msg.cameraEnabled ? '📹 Video Live' : '📷 Camera Off'}`;
          } else if (msg.type === 'publisher-reconnecting') {
            if (overlay) overlay.style.display = 'flex';
            if (statusTxt) statusTxt.textContent = 'Broadcaster experiencing temporary network interruption. Reconnecting...';
          } else if (msg.type === 'stream-ended') {
            if (overlay) overlay.style.display = 'flex';
            if (statusTxt) statusTxt.innerHTML = '<strong>The school live broadcast has ended.</strong>';
            this.cleanupDirectViewer();
          }
        };
      } catch (err) {
        if (overlay) overlay.style.display = 'flex';
        if (statusTxt) statusTxt.textContent = err.message || 'Could not join live stream.';
      }
    },

    closeDirectViewerModal() {
      if (this.viewerState.eventId) {
        window.RexApi.leaveDirectStream(this.viewerState.eventId).catch(() => {});
      }
      this.cleanupDirectViewer();
      const modal = document.getElementById('live-event-watch-modal');
      if (modal) modal.remove();
    },

    cleanupDirectViewer() {
      if (this.viewerState.pc) { this.viewerState.pc.close(); this.viewerState.pc = null; }
      if (this.viewerState.ws) { try { this.viewerState.ws.close(); } catch (_) {} this.viewerState.ws = null; }
    }
  };

  window.LiveEventsModule = LiveEventsModule;
})(window);
