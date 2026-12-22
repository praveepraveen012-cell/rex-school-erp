/**
 * Grexio School Management
 * 1. Public Landing Page Interactive Role Showcase (Web App & Mobile App)
 * 2. Authenticated Mobile App View Smartphone Frame (Fixes Blank Page)
 */

(function (window) {
  const SAMPLE_DATA = {
    admin: {
      schoolName: 'Sample Horizon Public School',
      userName: 'Dr. Meera Nair (Sample)',
      roleLabel: 'School Admin',
      kpis: [
        { label: 'Total Students', value: '1,240', sub: 'Grades 1 – 12 Active', color: '#1d4ed8' },
        { label: 'Total Teachers', value: '68', sub: 'Full-Time Faculty', color: '#059669' },
        { label: 'Today Attendance', value: '94.6%', sub: '1,173 Present Today', color: '#7c3aed' },
        { label: 'Fee Collection', value: '82.4%', sub: 'Term 2 Ledger Active', color: '#d97706' }
      ],
      sidebar: ['Dashboard', 'Students (SIS)', 'Staff & Teachers', 'Smart Attendance', 'Fee Ledger', 'Exams & Reports', 'Class Timetable', 'Live Events', 'Transport GPS'],
      upcomingEvents: [
        { title: 'Annual Day Celebrations', date: 'Dec 22, 2026', method: 'YouTube Live', status: 'Scheduled' },
        { title: 'Parent-Teacher Meeting', date: 'Dec 28, 2026', method: 'Direct Camera Live', status: 'Live' }
      ],
      activities: [
        'Attendance register submitted for Grade 5 – Section A',
        'Term 2 fee receipt generated (#RCP-SAMPLE-104)',
        'Annual Day Live Event scheduled for Entire School'
      ],
      quickActions: ['+ Enroll Student', 'Mark Attendance', 'Fee Cashier', 'Start Live Event'],
      mobileNav: ['Home', 'Students', 'Attendance', 'Fees', 'Events']
    },
    teacher: {
      schoolName: 'Sample Horizon Public School',
      userName: 'Mrs. Priya Menon (Sample)',
      roleLabel: 'Class Teacher • Grade 5-A',
      assignedClasses: ['Grade 5 - A (Mathematics)', 'Grade 6 - B (Mathematics)'],
      timetable: [
        { period: 'Period 1 • 09:00 AM', subject: 'Mathematics', cls: 'Grade 5 - A' },
        { period: 'Period 3 • 11:00 AM', subject: 'Mathematics', cls: 'Grade 6 - B' },
        { period: 'Period 5 • 01:45 PM', subject: 'Mental Math Lab', cls: 'Grade 5 - A' }
      ],
      homework: [
        { title: 'Fractions & Decimals Worksheet 4', cls: 'Grade 5 - A', due: 'Tomorrow, 5:00 PM Auto-Dispatch' },
        { title: 'Algebraic Expressions Practice', cls: 'Grade 6 - B', due: 'Dec 20, 2026' }
      ],
      notices: [
        'Mid-Term Examination marks entry closes Friday',
        'Staff briefing scheduled in Main Hall at 3:30 PM'
      ],
      sidebar: ['Teacher Dashboard', 'Smart Attendance', 'Homework & Diary', 'Class Timetable', 'Academic Marks', 'Notices & Circulars', 'Live Events'],
      mobileNav: ['Home', 'Attendance', 'Homework', 'Timetable', 'Events']
    },
    parent: {
      schoolName: 'Sample Horizon Public School',
      userName: 'Mr. Karthik Rao (Sample)',
      roleLabel: 'Parent Portal',
      children: [
        { name: 'Aarav Rao (Sample)', cls: 'Grade 5 - A', attendance: '96%', feeDue: '₹0 (Term 1 Paid)', nextFee: '₹12,500 (Term 2 Due Jan 10)' },
        { name: 'Diya Rao (Sample)', cls: 'Grade 2 - B', attendance: '98%', feeDue: '₹0 (Paid)', nextFee: 'No Pending Dues' }
      ],
      homework: [
        { subject: 'Mathematics', title: 'Fractions Worksheet 4', due: 'Tomorrow' },
        { subject: 'Science', title: 'Solar System Diagram Notes', due: 'Dec 21' }
      ],
      events: [
        { title: 'Annual Day Celebrations', date: 'Live Now', isLive: true },
        { title: 'Winter Sports Meet', date: 'Dec 29, 2026', isLive: false }
      ],
      announcements: [
        'Winter uniform mandatory from Monday',
        'Bus Route 04 running on regular morning schedule'
      ],
      sidebar: ['Parent Dashboard', 'Attendance History', 'Assigned Homework', 'Fee Dues & Receipts', 'Class Timetable', 'Report Card', 'Bus Live Tracking', 'Live Events'],
      mobileNav: ['Home', 'Attendance', 'Homework', 'Fees', 'Live']
    }
  };

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const PreviewShowcase = {
    activeRole: 'admin', // 'admin' | 'teacher' | 'parent'
    activeDevice: 'web', // 'web' | 'mobile'
    activeChildIdx: 0,

    init() {
      this.render();
    },

    setRole(role) {
      if (!SAMPLE_DATA[role]) return;
      this.activeRole = role;
      this.render();
    },

    setDevice(device) {
      this.activeDevice = device === 'mobile' ? 'mobile' : 'web';
      this.render();
    },

    switchSampleChild(idx) {
      this.activeChildIdx = idx;
      this.render();
    },

    render() {
      const root = document.getElementById('gx-preview-stage');
      if (!root) return;

      document.querySelectorAll('.gx-role-tab, .gx-role-tab-btn').forEach(btn => {
        const val = btn.getAttribute('data-preview-role') || btn.getAttribute('data-role');
        const isActive = val === this.activeRole;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      document.querySelectorAll('.gx-device-tab, .gx-device-tab-btn').forEach(btn => {
        const val = btn.getAttribute('data-preview-device') || btn.getAttribute('data-device');
        btn.classList.toggle('active', val === this.activeDevice);
      });

      const SCREENSHOT_MAP = {
        admin: {
          label: 'School Admin',
          web: 'assets/previews/school-admin-desktop.jpg',
          mobile: 'assets/previews/school-admin-mobile.jpg'
        },
        teacher: {
          label: 'Teacher',
          web: 'assets/previews/teacher-desktop.jpg',
          mobile: 'assets/previews/teacher-mobile.jpg'
        },
        parent: {
          label: 'Parent',
          web: 'assets/previews/parent-desktop.jpg',
          mobile: 'assets/previews/parent-mobile.jpg'
        }
      };
      const meta = SCREENSHOT_MAP[this.activeRole] || SCREENSHOT_MAP.admin;

      if (this.activeDevice === 'web') {
        root.innerHTML = `
          <div class="gx-browser-frame gx-browser-shot-frame">
            <div class="gx-browser-bar">
              <div class="gx-browser-dots"><span></span><span></span><span></span></div>
              <div class="gx-browser-url">Grexio School Management — ${escapeHtml(meta.label)} Web Dashboard</div>
              <span class="gx-sim-sample-tag">WEB APP</span>
            </div>
            <div class="gx-preview-shot-body">
              <img class="gx-preview-desktop-img" src="${meta.web}" alt="Grexio School Management ${escapeHtml(meta.label)} Desktop Dashboard">
            </div>
          </div>
        `;
      } else {
        root.innerHTML = `
          <div class="gx-mobile-stage-wrap">
            <div class="mobile-phone-hardware-shell gx-phone-shot-shell">
              <div class="phone-notch-island"><div class="notch-camera-lens"></div></div>
              <div class="mobile-app-shell gx-phone-shot-screen">
                <img class="gx-preview-mobile-img" src="${meta.mobile}" alt="Grexio School Management ${escapeHtml(meta.label)} Mobile App Dashboard">
              </div>
            </div>
          </div>
        `;
      }
    },

    buildWebFrame(role) {
      const d = SAMPLE_DATA[role];
      const sidebarHtml = d.sidebar.map((item, i) => `
        <div class="gx-sim-nav-item ${i === 0 ? 'active' : ''}">${escapeHtml(item)}</div>
      `).join('');

      let mainHtml = '';
      if (role === 'admin') {
        mainHtml = `
          <div class="gx-sim-topbar">
            <div>
              <div class="gx-sim-title">School Command Dashboard</div>
              <div class="gx-sim-sub">${escapeHtml(d.schoolName)} &bull; Sample Preview Data</div>
            </div>
            <div class="gx-sim-actions">
              ${d.quickActions.map(a => `<span class="gx-sim-chip">${escapeHtml(a)}</span>`).join('')}
            </div>
          </div>
          <div class="gx-sim-kpi-grid">
            ${d.kpis.map(k => `
              <div class="gx-sim-kpi" style="border-top:3px solid ${k.color};">
                <div class="gx-sim-kpi-lbl">${escapeHtml(k.label)}</div>
                <div class="gx-sim-kpi-val" style="color:${k.color};">${escapeHtml(k.value)}</div>
                <div class="gx-sim-kpi-sub">${escapeHtml(k.sub)}</div>
              </div>
            `).join('')}
          </div>
          <div class="gx-sim-two-col">
            <div class="gx-sim-panel">
              <h4>Weekly Attendance &amp; Fee Collection</h4>
              <div class="gx-sim-bars">
                <div><span>Mon</span><div class="gx-bar"><div style="width:94%;background:#1d4ed8;"></div></div><strong>94%</strong></div>
                <div><span>Tue</span><div class="gx-bar"><div style="width:96%;background:#1d4ed8;"></div></div><strong>96%</strong></div>
                <div><span>Wed</span><div class="gx-bar"><div style="width:93%;background:#1d4ed8;"></div></div><strong>93%</strong></div>
                <div><span>Thu</span><div class="gx-bar"><div style="width:95%;background:#059669;"></div></div><strong>95%</strong></div>
                <div><span>Fees</span><div class="gx-bar"><div style="width:82%;background:#d97706;"></div></div><strong>82%</strong></div>
              </div>
            </div>
            <div class="gx-sim-panel">
              <h4>Upcoming Live Events &amp; Activity</h4>
              ${d.upcomingEvents.map(ev => `
                <div class="gx-sim-row">
                  <div><strong>${escapeHtml(ev.title)}</strong><div class="gx-sim-muted">${escapeHtml(ev.date)} &bull; ${escapeHtml(ev.method)}</div></div>
                  <span class="gx-sim-badge ${ev.status === 'Live' ? 'live' : ''}">${escapeHtml(ev.status)}</span>
                </div>
              `).join('')}
              <div class="gx-sim-divider"></div>
              ${d.activities.map(act => `<div class="gx-sim-act">&bull; ${escapeHtml(act)}</div>`).join('')}
            </div>
          </div>
        `;
      } else if (role === 'teacher') {
        mainHtml = `
          <div class="gx-sim-topbar">
            <div>
              <div class="gx-sim-title">Welcome, ${escapeHtml(d.userName)}</div>
              <div class="gx-sim-sub">${escapeHtml(d.roleLabel)} &bull; Sample Preview Data</div>
            </div>
            <span class="gx-sim-chip primary">Mark Today Attendance</span>
          </div>
          <div class="gx-sim-two-col">
            <div class="gx-sim-panel">
              <h4>Assigned Classes &amp; Today's Timetable</h4>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
                ${d.assignedClasses.map(c => `<span class="gx-sim-badge">${escapeHtml(c)}</span>`).join('')}
              </div>
              ${d.timetable.map(t => `
                <div class="gx-sim-row">
                  <div><strong>${escapeHtml(t.subject)}</strong><div class="gx-sim-muted">${escapeHtml(t.cls)}</div></div>
                  <span class="gx-sim-muted">${escapeHtml(t.period)}</span>
                </div>
              `).join('')}
            </div>
            <div class="gx-sim-panel">
              <h4>Homework &amp; School Notices</h4>
              ${d.homework.map(h => `
                <div class="gx-sim-row">
                  <div><strong>${escapeHtml(h.title)}</strong><div class="gx-sim-muted">${escapeHtml(h.cls)} &bull; ${escapeHtml(h.due)}</div></div>
                  <span class="gx-sim-badge">Active</span>
                </div>
              `).join('')}
              <div class="gx-sim-divider"></div>
              ${d.notices.map(n => `<div class="gx-sim-act">&bull; ${escapeHtml(n)}</div>`).join('')}
            </div>
          </div>
        `;
      } else {
        const child = d.children[this.activeChildIdx] || d.children[0];
        mainHtml = `
          <div class="gx-sim-topbar">
            <div>
              <div class="gx-sim-title">Parent Portal — ${escapeHtml(d.userName)}</div>
              <div class="gx-sim-sub">${escapeHtml(d.schoolName)} &bull; Sample Preview Data</div>
            </div>
            <div style="display:flex;gap:6px;">
              ${d.children.map((ch, idx) => `
                <button type="button" class="gx-sim-chip ${idx === this.activeChildIdx ? 'primary' : ''}" onclick="PreviewShowcase.switchSampleChild(${idx})">${escapeHtml(ch.name.split(' ')[0])} (${escapeHtml(ch.cls)})</button>
              `).join('')}
            </div>
          </div>
          <div class="gx-sim-kpi-grid" style="grid-template-columns:repeat(3,1fr);">
            <div class="gx-sim-kpi" style="border-top:3px solid #059669;">
              <div class="gx-sim-kpi-lbl">Attendance Rate</div>
              <div class="gx-sim-kpi-val" style="color:#059669;">${escapeHtml(child.attendance)}</div>
              <div class="gx-sim-kpi-sub">${escapeHtml(child.cls)}</div>
            </div>
            <div class="gx-sim-kpi" style="border-top:3px solid #1d4ed8;">
              <div class="gx-sim-kpi-lbl">Fee Status</div>
              <div class="gx-sim-kpi-val" style="font-size:15px;color:#1d4ed8;">${escapeHtml(child.feeDue)}</div>
              <div class="gx-sim-kpi-sub">${escapeHtml(child.nextFee)}</div>
            </div>
            <div class="gx-sim-kpi" style="border-top:3px solid #dc2626;">
              <div class="gx-sim-kpi-lbl">Live School Event</div>
              <div class="gx-sim-kpi-val" style="font-size:15px;color:#dc2626;">Annual Day Live</div>
              <div class="gx-sim-kpi-sub">Ready to Watch in App</div>
            </div>
          </div>
          <div class="gx-sim-two-col">
            <div class="gx-sim-panel">
              <h4>Homework &amp; Assignments</h4>
              ${d.homework.map(h => `
                <div class="gx-sim-row">
                  <div><strong>${escapeHtml(h.subject)}: ${escapeHtml(h.title)}</strong></div>
                  <span class="gx-sim-muted">Due ${escapeHtml(h.due)}</span>
                </div>
              `).join('')}
            </div>
            <div class="gx-sim-panel">
              <h4>Events &amp; Announcements</h4>
              ${d.events.map(ev => `
                <div class="gx-sim-row">
                  <div><strong>${escapeHtml(ev.title)}</strong></div>
                  <span class="gx-sim-badge ${ev.isLive ? 'live' : ''}">${escapeHtml(ev.date)}</span>
                </div>
              `).join('')}
              <div class="gx-sim-divider"></div>
              ${d.announcements.map(a => `<div class="gx-sim-act">&bull; ${escapeHtml(a)}</div>`).join('')}
            </div>
          </div>
        `;
      }

      return `
        <div class="gx-browser-frame">
          <div class="gx-browser-bar">
            <div class="gx-browser-dots"><span></span><span></span><span></span></div>
            <div class="gx-browser-url">Grexio School Management — ${escapeHtml(d.roleLabel)} Preview (Read-Only Sample)</div>
            <span class="gx-sim-sample-tag">SAMPLE PREVIEW</span>
          </div>
          <div class="gx-browser-body">
            <aside class="gx-sim-sidebar">
              <div class="gx-sim-brand">Grexio School Management</div>
              ${sidebarHtml}
            </aside>
            <div class="gx-sim-main">${mainHtml}</div>
          </div>
        </div>
      `;
    },

    buildPhoneShell(role, data, isLiveAppMode = false) {
      const d = data || SAMPLE_DATA[role] || SAMPLE_DATA.parent;
      let bodyHtml = '';
      let rolePill = 'Admin';
      let navTabs = ['Home', 'Students', 'Teachers', 'Reports', 'More'];

      if (role === 'admin') {
        rolePill = 'Admin';
        navTabs = ['Home', 'Students', 'Teachers', 'Reports', 'More'];
        const stuVal = d.kpis?.[0]?.value || '0';
        const tchVal = d.kpis?.[1]?.value || '0';
        const attVal = d.kpis?.[2]?.value || '0%';
        const feeVal = d.kpis?.[3]?.value || '₹0';
        const feeSub = d.kpis?.[3]?.sub || 'Ledger synced';
        bodyHtml = `
          <div class="gx-ref-hero-admin">
            <div class="gx-ref-hero-top">
              <span class="gx-ref-pill-gold">SUPER ADMIN HQ</span>
              <span class="gx-ref-pill-glass">Full RBAC Clearance</span>
            </div>
            <div class="gx-ref-hero-mid">
              <div class="gx-ref-avatar-circle">${escapeHtml((d.schoolName || 'G').charAt(0))}</div>
              <div>
                <div class="gx-ref-hero-title">Administrative Command Center</div>
                <div class="gx-ref-hero-sub">${escapeHtml(d.schoolName)}</div>
              </div>
            </div>
            <div class="gx-ref-stat-strip">
              <div><strong>${escapeHtml(stuVal)}</strong><span>Enrolled</span></div>
              <div><strong>${escapeHtml(tchVal)}</strong><span>Faculty</span></div>
              <div><strong>${escapeHtml(attVal)}</strong><span>Attendance</span></div>
              <div><strong>${escapeHtml((d.upcomingEvents || []).length)}</strong><span>Events</span></div>
            </div>
          </div>

          <div class="gx-ref-sec-hdr">Today's Pulse &amp; Core Metrics</div>
          <div class="gx-ref-2col-grid">
            <div class="gx-ref-metric-card">
              <div class="gx-ref-metric-top"><span class="gx-ref-ico green">&#10003;</span><span class="gx-ref-tag green">Optimal</span></div>
              <strong>${escapeHtml(attVal)}</strong>
              <span>Attendance Rate</span>
              <small>${escapeHtml(isLiveAppMode ? 'Live database' : 'Sample preview')}</small>
            </div>
            <div class="gx-ref-metric-card">
              <div class="gx-ref-metric-top"><span class="gx-ref-ico blue">&#128101;</span><span class="gx-ref-tag blue">SIS</span></div>
              <strong>${escapeHtml(stuVal)}</strong>
              <span>Total Students</span>
              <small>${escapeHtml(tchVal)} Active Faculty</small>
            </div>
            <div class="gx-ref-metric-card">
              <div class="gx-ref-metric-top"><span class="gx-ref-ico indigo">&#8377;</span><span class="gx-ref-tag green">Collected</span></div>
              <strong>${escapeHtml(feeVal)}</strong>
              <span>Fee Collections</span>
              <small>${escapeHtml(feeSub)}</small>
            </div>
            <div class="gx-ref-metric-card">
              <div class="gx-ref-metric-top"><span class="gx-ref-ico amber">&#128197;</span><span class="gx-ref-tag amber">Live</span></div>
              <strong>${escapeHtml((d.upcomingEvents || []).length)}</strong>
              <span>School Events</span>
              <small>${escapeHtml(d.upcomingEvents?.[0]?.title || 'Ready')}</small>
            </div>
          </div>

          <div class="gx-ref-ai-banner blue">
            <div class="gx-ref-ai-ico">&#9889;</div>
            <div>
              <strong>Operations Summary Desk</strong>
              <span>Monitor attendance, fee dues &amp; campus operations.</span>
            </div>
          </div>
        `;
      } else if (role === 'teacher') {
        rolePill = 'Faculty';
        navTabs = ['Home', 'Attendance', 'Homework', 'Events', 'Profile'];
        const clsList = d.assignedClasses || ['Standard 1 - A', 'Standard 2 - A'];
        bodyHtml = `
          <div class="gx-ref-hero-teacher">
            <div class="gx-ref-hero-top">
              <span class="gx-ref-pill-gold">FACULTY DESK</span>
              <span class="gx-ref-emp-id">${escapeHtml(isLiveAppMode ? 'ACTIVE FACULTY' : 'DEMO-TCH-01')}</span>
            </div>
            <div class="gx-ref-hero-mid">
              <div class="gx-ref-avatar-circle green">${escapeHtml((d.userName || 'T').charAt(0))}</div>
              <div>
                <div class="gx-ref-hero-title">${escapeHtml(d.userName)}</div>
                <div class="gx-ref-hero-sub">${escapeHtml(d.roleLabel)}</div>
              </div>
            </div>
            <div class="gx-ref-assigned-label">Assigned Classes &amp; Subjects:</div>
            <div class="gx-ref-chip-wrap">
              ${clsList.map(c => `<span class="gx-ref-pill-glass">${escapeHtml(c)}</span>`).join('')}
            </div>
          </div>

          <div class="gx-ref-ai-banner green">
            <div class="gx-ref-ai-ico">&#128218;</div>
            <div>
              <strong>Classroom Summary Desk</strong>
              <span>Track student attendance, homework &amp; daily lessons.</span>
            </div>
          </div>

          <div class="gx-ref-sec-hdr">Teaching Actions &amp; Academic Desks</div>
          <div class="gx-ref-2col-grid">
            <div class="gx-ref-action-card"><span class="gx-ref-ico green">&#9989;</span><strong>Mark Attendance</strong><small>${escapeHtml(clsList[0] || 'Assigned Class')}</small></div>
            <div class="gx-ref-action-card"><span class="gx-ref-ico blue">&#128221;</span><strong>Add Homework</strong><small>${escapeHtml((d.homework || []).length)} Active items</small></div>
            <div class="gx-ref-action-card"><span class="gx-ref-ico indigo">&#128218;</span><strong>Timetable</strong><small>${escapeHtml((d.timetable || []).length)} Periods today</small></div>
            <div class="gx-ref-action-card"><span class="gx-ref-ico amber">&#128226;</span><strong>Notices &amp; Events</strong><small>Campus circulars</small></div>
          </div>
        `;
      } else {
        rolePill = 'Parent';
        navTabs = ['Home', 'Homework', 'Bus', 'Fees', 'More'];
        const child = (d.children && d.children[this.activeChildIdx]) || (d.children && d.children[0]) || { name: 'Student', cls: 'Standard 1 - A', attendance: '96%', feeDue: 'Up to date' };
        bodyHtml = `
          <div class="gx-ref-ward-bar">
            <div class="gx-ref-ward-left">
              <div class="gx-ref-ward-avatar">${escapeHtml((child.name || 'S').charAt(0))}</div>
              <div>
                <small>Viewing Ward:</small>
                <strong>${escapeHtml(child.name)} (${escapeHtml(child.cls)})</strong>
              </div>
            </div>
            ${(d.children && d.children.length > 1) ? `<button type="button" class="gx-ref-switch-btn" onclick="PreviewShowcase.switchSampleChild(${(this.activeChildIdx + 1) % d.children.length})">Switch</button>` : ''}
          </div>

          <div class="gx-ref-hero-admin">
            <div class="gx-ref-hero-mid">
              <div class="gx-ref-avatar-circle">${escapeHtml((child.name || 'S').charAt(0))}</div>
              <div style="flex:1;min-width:0;">
                <div class="gx-ref-hero-title">${escapeHtml(child.name)}</div>
                <div class="gx-ref-hero-sub">${escapeHtml(child.cls)} &bull; ${escapeHtml(d.schoolName)}</div>
                <span class="gx-ref-pill-gold" style="margin-top:4px;display:inline-block;">View ID Card</span>
              </div>
            </div>
            <div class="gx-ref-stat-strip three">
              <div><strong>${escapeHtml(child.attendance)}</strong><span>Attendance</span></div>
              <div><strong>Grade A1</strong><span>Academic Rank</span></div>
              <div><strong>Active</strong><span>Campus Bus</span></div>
            </div>
          </div>

          <div class="gx-ref-ai-banner blue">
            <div class="gx-ref-ai-ico">&#128203;</div>
            <div>
              <strong>Parent Quick Summary</strong>
              <span>Track attendance, homework, fees &amp; exam updates.</span>
            </div>
          </div>

          <div class="gx-mob-card">
            <div class="gx-mob-card-title">Tuition &amp; Academic Fees</div>
            <div class="gx-mob-muted">${escapeHtml(child.feeDue)} &bull; ${escapeHtml(child.nextFee || 'AY 2026-2027')}</div>
          </div>
        `;
      }

      const navItems = navTabs.map((label, i) => `
        <div class="gx-mob-nav-item ${i === 0 ? 'active' : ''}">
          <span>${escapeHtml(label)}</span>
        </div>
      `).join('');

      return `
        <div class="mobile-phone-hardware-shell">
          <div class="phone-notch-island"><div class="notch-camera-lens"></div></div>
          <div class="mobile-app-shell">
            <div class="gx-ref-mob-appbar">
              <div class="gx-ref-mob-brand">
                <span class="gx-ref-hamburger">&#9776;</span>
                <div class="gx-ref-logo-pill">
                  <img src="assets/branding/grexio-primary-transparent.png" alt="Grexio School OS" onerror="this.src='assets/branding/grexio-symbol-transparent.png'">
                </div>
                <span class="gx-ref-appbar-title">Grexio School</span>
              </div>
              <span class="gx-ref-role-chip">${escapeHtml(rolePill)}</span>
            </div>
            <div class="gx-mob-scroll">${bodyHtml}</div>
            <div class="gx-mob-bottom-nav">${navItems}</div>
          </div>
        </div>
      `;
    }
  };

  window.PreviewShowcase = PreviewShowcase;
})(window);
