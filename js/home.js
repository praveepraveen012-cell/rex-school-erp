/**
 * Grexio School Management - Home WebApp & Mobile Experience Controller
 * Inspired by NeverSkip modern EdTech & School Management Platforms
 */

const HomeModule = {
  activeTab: 'admin',
  deviceMode: 'desktop',
  deferredPrompt: null,

  init() {
    this.attachEventListeners();
    this.initFeeCalculator();
    this.initWhatsAppSimulator();
    this.initGradeSimulator();
    this.setupPwaPrompt();
    if (window.PreviewShowcase) {
      window.PreviewShowcase.init();
    }
    this.detectScreenDevice();

    window.addEventListener('resize', () => {
      if (!document.body.classList.contains('erp-active') && !document.body.classList.contains('desktop-view-forced')) {
        this.detectScreenDevice();
      }
    });

    if (sessionStorage.getItem('grexio_device_mode') === 'mobile') {
      setTimeout(() => this.setDeviceMode('mobile'), 80);
    }

    console.log("Grexio School Management - Home WebApp initialized.");
  },

  detectScreenDevice() {
    if (sessionStorage.getItem('grexio_device_mode') === 'mobile') {
      return;
    }
    if (window.innerWidth <= 768) {
      this.deviceMode = 'mobile';
      document.body.classList.add('mobile-viewport-active');
      document.body.classList.remove('desktop-view-forced');
    } else {
      this.deviceMode = 'desktop';
      document.body.classList.remove('mobile-viewport-active');
      document.body.classList.remove('desktop-view-forced');
    }
    const sim = document.getElementById('mobile-device-simulator');
    if (sim) {
      sim.style.display = 'none';
      sim.classList.remove('active');
    }
    if (!document.body.classList.contains('erp-active')) {
      const home = document.getElementById('home-view');
      if (home) home.style.display = 'block';
    }
    const toggleMobile = document.getElementById('btn-mode-mobile');
    const toggleDesk = document.getElementById('btn-mode-desktop');
    if (toggleDesk) toggleDesk.classList.add('active');
    if (toggleMobile) toggleMobile.classList.remove('active');
  },

  scrollToSection(sectionId) {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  },

  toggleMobileMenu(forceState) {
    const drawer = document.getElementById('gx-mobile-drawer');
    if (!drawer) return;
    if (typeof forceState === 'boolean') {
      drawer.classList.toggle('open', forceState);
    } else {
      drawer.classList.toggle('open');
    }
  },

  async submitContactForm(e) {
    if (e) e.preventDefault();
    const name = document.getElementById('contact-name')?.value?.trim();
    const email = document.getElementById('contact-email')?.value?.trim();
    const phone = document.getElementById('contact-phone')?.value?.trim();
    const schoolName = document.getElementById('contact-school')?.value?.trim();
    const message = document.getElementById('contact-message')?.value?.trim();
    const feedback = document.getElementById('gx-contact-feedback');
    const btn = document.getElementById('gx-contact-submit');

    if (!name || !email || !message) {
      if (feedback) {
        feedback.style.display = 'block';
        feedback.style.background = '#fef2f2';
        feedback.style.color = '#991b1b';
        feedback.textContent = 'Please fill in your name, email address, and message.';
      }
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = 'Submitting...'; }
    try {
      const res = await window.RexApi.submitContactInquiry({ name, email, phone, schoolName, message });
      if (feedback) {
        feedback.style.display = 'block';
        feedback.style.background = '#ecfdf5';
        feedback.style.color = '#065f46';
        feedback.textContent = res.message || 'Thank you! Your inquiry has been submitted.';
      }
      const form = document.getElementById('gx-contact-form');
      if (form) form.reset();
    } catch (err) {
      if (feedback) {
        feedback.style.display = 'block';
        feedback.style.background = '#fef2f2';
        feedback.style.color = '#991b1b';
        feedback.textContent = err.message || 'Could not submit inquiry. Please try again.';
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Submit Inquiry'; }
    }
  },

  openLegalModal(type) {
    const title = type === 'privacy' ? 'Privacy Policy — Grexio School Management' : 'Terms & Conditions — Grexio School Management';
    const body = type === 'privacy'
      ? 'Grexio School Management isolates each school workspace by tenant ID. Student, parent, teacher, and event records are accessible only to authenticated and authorized users of that school. We do not sell or share school data with third parties.'
      : 'Schools using Grexio School Management are responsible for managing authorized staff, parent accounts, and live-streamed school content in accordance with institutional policies and applicable laws.';
    let modal = document.getElementById('gx-legal-modal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'gx-legal-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:10000;display:flex;align-items:center;justify-content:center;padding:1rem;';
    modal.innerHTML = `
      <div style="background:#ffffff;color:#0f172a;max-width:560px;width:100%;border-radius:14px;padding:1.5rem;box-shadow:0 20px 50px rgba(0,0,0,0.3);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
          <h3 style="margin:0;font-weight:800;">${title}</h3>
          <button type="button" onclick="document.getElementById('gx-legal-modal').remove()" style="background:none;border:none;font-size:1.4rem;cursor:pointer;">&times;</button>
        </div>
        <p style="margin:0 0 1.25rem 0;line-height:1.6;color:#475569;">${body}</p>
        <button type="button" class="gx-btn gx-btn-primary" onclick="document.getElementById('gx-legal-modal').remove()">Close</button>
      </div>
    `;
    document.body.appendChild(modal);
  },

  attachEventListeners() {
    // Solution tabs
    document.querySelectorAll('.sol-tab-pill[data-sol-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-sol-tab');
        this.switchSolTab(tab);
      });
    });

    // Device Switcher
    const btnDesktop = document.getElementById('btn-mode-desktop');
    const btnMobile = document.getElementById('btn-mode-mobile');
    if (btnDesktop) {
      btnDesktop.addEventListener('click', () => this.setDeviceMode('desktop'));
    }
    if (btnMobile) {
      btnMobile.addEventListener('click', () => this.setDeviceMode('mobile'));
    }

    // Demo/Tour modal triggers
    document.querySelectorAll('[data-action="book-tour"]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        this.openTourModal();
      });
    });

    const tourForm = document.getElementById('home-tour-form');
    if (tourForm) {
      tourForm.addEventListener('submit', (e) => this.submitTourForm(e));
    }

    // Mobile Bottom Navigation Tabs
    document.querySelectorAll('.mobile-nav-tab[data-tab]').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        const tabKey = tabBtn.getAttribute('data-tab');
        this.switchMobileTab(tabKey);
      });
    });
  },

  switchSolTab(tabId) {
    this.activeTab = tabId;

    // Update buttons
    document.querySelectorAll('.sol-tab-pill').forEach(btn => {
      if (btn.getAttribute('data-sol-tab') === tabId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Update panes
    document.querySelectorAll('.solution-tab-pane').forEach(pane => {
      if (pane.id === `sol-pane-${tabId}`) {
        pane.classList.add('active');
      } else {
        pane.classList.remove('active');
      }
    });
  },

  setDeviceMode(mode, requestedRole) {
    this.deviceMode = mode;
    const btnDesktop = document.getElementById('btn-mode-desktop');
    const btnMobile = document.getElementById('btn-mode-mobile');
    const simulatorOverlay = document.getElementById('mobile-device-simulator');
    const homeView = document.getElementById('home-view');

    if (mode === 'mobile') {
      sessionStorage.setItem('grexio_device_mode', 'mobile');
      if (btnDesktop) btnDesktop.classList.remove('active');
      if (btnMobile) btnMobile.classList.add('active');

      document.body.classList.add('mobile-viewport-active');
      document.body.classList.remove('desktop-view-forced');

      if (simulatorOverlay) {
        simulatorOverlay.style.display = 'flex';
        simulatorOverlay.classList.add('active');
        this.renderMobileAppSimulator(requestedRole);
      }

      if (window.App && App.showToast) {
        App.showToast("Grexio Mobile App View Active", "info");
      }
    } else {
      sessionStorage.removeItem('grexio_device_mode');
      if (btnDesktop) btnDesktop.classList.add('active');
      if (btnMobile) btnMobile.classList.remove('active');

      document.body.classList.remove('mobile-viewport-active');
      document.body.classList.add('desktop-view-forced');

      if (!document.body.classList.contains('erp-active') && homeView) {
        homeView.style.display = 'block';
      }
      if (simulatorOverlay) {
        simulatorOverlay.style.display = 'none';
        simulatorOverlay.classList.remove('active');
      }

      if (window.App && App.showToast) {
        App.showToast("Desktop WebApp View Active", "info");
      }
    }
  },

  async renderMobileAppSimulator(requestedRole) {
    const simulatorOverlay = document.getElementById('mobile-device-simulator');
    if (!simulatorOverlay) return;

    const isAuthed = !!(window.RexApi && window.RexApi.isAuthenticated());
    const user = isAuthed ? window.RexApi.getUser() : null;
    const rawRole = (user && user.role ? String(user.role) : '').toUpperCase();

    let authorizedRole = 'admin';
    if (rawRole === 'TEACHER') authorizedRole = 'teacher';
    else if (rawRole === 'PARENT' || rawRole === 'STUDENT') authorizedRole = 'parent';

    const canSwitchRoles = !isAuthed || authorizedRole === 'admin';
    const activeSimRole = requestedRole && canSwitchRoles
      ? requestedRole
      : (isAuthed ? authorizedRole : (window.PreviewShowcase ? window.PreviewShowcase.activeRole : 'admin'));

    const roleLabel = isAuthed
      ? `Authenticated: ${user.name || user.email || rawRole}`
      : 'Public Preview (Sample Data)';

    const roleButtonsHtml = canSwitchRoles ? `
      <div class="gx-sim-role-pills" role="tablist" aria-label="Mobile App Role">
        <button type="button" class="gx-sim-pill ${activeSimRole === 'admin' ? 'active' : ''}" onclick="HomeModule.renderMobileAppSimulator('admin')">School Admin</button>
        <button type="button" class="gx-sim-pill ${activeSimRole === 'teacher' ? 'active' : ''}" onclick="HomeModule.renderMobileAppSimulator('teacher')">Teacher</button>
        <button type="button" class="gx-sim-pill ${activeSimRole === 'parent' ? 'active' : ''}" onclick="HomeModule.renderMobileAppSimulator('parent')">Parent</button>
      </div>
    ` : `
      <div class="gx-sim-role-pills">
        <span class="gx-sim-pill active">${activeSimRole === 'teacher' ? 'Teacher Workspace' : 'Parent Workspace'}</span>
      </div>
    `;

    simulatorOverlay.innerHTML = `
      <div class="gx-sim-shell">
        <div class="gx-sim-topbar">
          <div class="gx-sim-brand">
            <img src="assets/branding/grexio-symbol-transparent.png" alt="Grexio" onerror="this.src='assets/branding/grexio-primary-transparent.png'">
            <div>
              <strong>Grexio Mobile App View</strong>
              <span>${roleLabel}</span>
            </div>
          </div>
          ${roleButtonsHtml}
          <div class="gx-sim-actions">
            ${isAuthed ? `<button type="button" class="gx-sim-btn-ghost" onclick="HomeModule.renderMobileAppSimulator('${activeSimRole}')">Refresh</button>` : `<button type="button" class="gx-sim-btn-ghost" onclick="HomeModule.setDeviceMode('desktop'); if(window.AuthUI) window.AuthUI.showLoginModal('login');">Sign In</button>`}
            <button type="button" class="gx-sim-btn-close" onclick="HomeModule.setDeviceMode('desktop')">Exit Mobile View &times;</button>
          </div>
        </div>
        <div class="gx-sim-phone-stage" id="gx-sim-phone-stage">
          <div class="gx-sim-loading">
            <div class="gx-sim-spinner"></div>
            <p>Loading Grexio Mobile Interface...</p>
          </div>
        </div>
      </div>
    `;

    const stage = document.getElementById('gx-sim-phone-stage');
    if (!stage || !window.PreviewShowcase) return;

    // If unauthenticated or admin previewing another role as sample, render sample mobile UI immediately
    if (!isAuthed || (authorizedRole === 'admin' && activeSimRole !== 'admin')) {
      stage.innerHTML = window.PreviewShowcase.buildPhoneShell(activeSimRole, null, false);
      return;
    }

    // Authenticated live role view: load authorized data from RexApi
    try {
      const liveData = await this.fetchMobileLiveData(authorizedRole, user);
      stage.innerHTML = window.PreviewShowcase.buildPhoneShell(authorizedRole, liveData, true);
    } catch (err) {
      stage.innerHTML = `
        <div class="gx-sim-error-card">
          <h3>Unable to Load Mobile Workspace</h3>
          <p>${(err && err.message) ? err.message : 'Connection to Grexio server failed.'}</p>
          <button type="button" class="gx-btn gx-btn-primary" onclick="HomeModule.renderMobileAppSimulator('${authorizedRole}')">Retry</button>
        </div>
      `;
    }
  },

  async fetchMobileLiveData(role, user) {
    const safeReq = async (fn) => {
      try { return await fn(); } catch (_) { return null; }
    };

    const schoolName = (user && (user.school_name || user.schoolName)) || 'Grexio School Workspace';
    const eventsRes = await safeReq(() => window.RexApi.getLiveEvents());
    const eventsList = Array.isArray(eventsRes) ? eventsRes : (eventsRes && Array.isArray(eventsRes.events) ? eventsRes.events : []);
    const liveEvent = eventsList.find(e => e.status === 'live') || eventsList[0] || null;

    if (role === 'admin') {
      const [studentsRes, teachersRes, attRes, feesRes] = await Promise.all([
        safeReq(() => window.RexApi.request('/students')),
        safeReq(() => window.RexApi.request('/teachers')),
        safeReq(() => window.RexApi.request('/attendance/summary')),
        safeReq(() => window.RexApi.request('/fees'))
      ]);
      const students = Array.isArray(studentsRes) ? studentsRes : (studentsRes && studentsRes.students ? studentsRes.students : []);
      const teachers = Array.isArray(teachersRes) ? teachersRes : (teachersRes && teachersRes.teachers ? teachersRes.teachers : []);
      const fees = Array.isArray(feesRes) ? feesRes : (feesRes && feesRes.fees ? feesRes.fees : []);
      const collected = fees.reduce((s, f) => s + Number(f.paid_amount || f.paid || 0), 0);
      const totalFee = fees.reduce((s, f) => s + Number(f.total_amount || f.amount || 0), 0);
      const attPct = (attRes && (attRes.percentage || attRes.rate)) ? `${attRes.percentage || attRes.rate}%` : 'Live';

      return {
        roleLabel: 'School Admin',
        schoolName,
        userName: (user && user.name) || 'School Admin',
        kpis: [
          { label: 'Total Students', value: String(students.length), sub: 'Enrolled in SIS' },
          { label: 'Total Teachers', value: String(teachers.length), sub: 'Active faculty' },
          { label: 'Attendance', value: attPct, sub: 'Today synced' },
          { label: 'Fee Collected', value: `₹${collected.toLocaleString('en-IN')}`, sub: totalFee > 0 ? `of ₹${totalFee.toLocaleString('en-IN')} billed` : `${fees.length} ledger records` }
        ],
        upcomingEvents: eventsList.length > 0 ? eventsList.slice(0, 3).map(e => ({
          title: e.title || 'School Event',
          date: e.event_date || e.date || 'Upcoming',
          status: String(e.status || 'Scheduled')
        })) : [{ title: 'No live events scheduled yet', date: 'Create in Live Events', status: 'Ready' }]
      };
    }

    if (role === 'teacher') {
      const studentsRes = await safeReq(() => window.RexApi.request('/students'));
      const students = Array.isArray(studentsRes) ? studentsRes : (studentsRes && studentsRes.students ? studentsRes.students : []);
      return {
        roleLabel: `${(user && user.subject) || 'Faculty'} • ${schoolName}`,
        schoolName,
        userName: (user && user.name) || 'Faculty Member',
        assignedClasses: [`${students.length} Assigned Students`],
        timetable: [
          { subject: 'Smart Attendance & Class Roll', cls: `${students.length} Students`, period: 'Today • Active' }
        ],
        homework: liveEvent ? [{ title: `Live Event: ${liveEvent.title}`, cls: String(liveEvent.status || 'Scheduled') }] : [{ title: 'No pending homework items', cls: 'Synced' }]
      };
    }

    // parent
    const [studentsRes, feesRes] = await Promise.all([
      safeReq(() => window.RexApi.request('/students')),
      safeReq(() => window.RexApi.request('/fees'))
    ]);
    const childrenRaw = Array.isArray(studentsRes) ? studentsRes : (studentsRes && studentsRes.students ? studentsRes.students : []);
    const fees = Array.isArray(feesRes) ? feesRes : (feesRes && feesRes.fees ? feesRes.fees : []);
    const totalDue = fees.reduce((s, f) => s + Math.max(0, Number(f.total_amount || f.amount || 0) - Number(f.paid_amount || f.paid || 0)), 0);

    const children = childrenRaw.length > 0 ? childrenRaw.map(c => ({
      name: c.name || c.student_name || 'Student',
      cls: `${c.class_name || c.grade || 'Class'} - ${c.section || 'A'}`,
      attendance: c.attendance_pct ? `${c.attendance_pct}%` : 'Live',
      feeDue: totalDue > 0 ? `₹${totalDue.toLocaleString('en-IN')} due` : 'Paid / Up to date'
    })) : [{
      name: (user && user.name) || 'Parent Account',
      cls: 'No linked student yet',
      attendance: '--',
      feeDue: '₹0'
    }];

    return {
      roleLabel: 'Parent Portal',
      schoolName,
      userName: (user && user.name) || 'Parent',
      children
    };
  },

  closeMobileSimulator() {
    this.setDeviceMode('desktop');
  },

  switchMobileTab(tabKey) {
    document.querySelectorAll('.mobile-nav-tab').forEach(btn => {
      if (btn.getAttribute('data-tab') === tabKey) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    if (tabKey === 'erp') {
      this.launchERP('dashboard');
    } else if (tabKey === 'attendance') {
      this.openMobileSheet('attendance');
    } else if (tabKey === 'fees') {
      this.openMobileSheet('fees');
    } else if (tabKey === 'notices') {
      this.openMobileSheet('notices');
    } else {
      // Home tab
      this.closeMobileSheet();
    }
  },

  openMobileSheet(type) {
    const sheetOverlay = document.getElementById('mobile-bottom-sheet');
    const sheetBody = document.getElementById('mobile-sheet-content');
    const sheetTitle = document.getElementById('mobile-sheet-title');
    if (!sheetOverlay || !sheetBody) return;

    if (type === 'attendance') {
      if (sheetTitle) sheetTitle.textContent = "Today's Smart Attendance";
      sheetBody.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 1rem; background: var(--bg-subtle); border-radius: var(--radius-md); margin-bottom: 1rem;">
          <div>
            <div style="font-weight: 800; font-size: 1.1rem; color: #16a34a;">Present ✅</div>
            <div style="font-size: 0.75rem; color: var(--text-secondary);">Punch-in: 08:24 AM (RFID Gate 1)</div>
          </div>
          <div style="text-align: right;">
            <span class="badge badge-present" style="font-size: 0.8rem;">96.4% Overall</span>
          </div>
        </div>
        <div style="font-size: 0.8rem; color: var(--text-secondary); line-height: 1.6; margin-bottom: 1rem;">
          Monthly streak: 21 consecutive days present. Absent notifications are instantly dispatched to parents via official WhatsApp alert.
        </div>
        <button class="btn btn-primary btn-block" onclick="HomeModule.launchERP('attendance')">Open Full Smart Attendance Manager &rarr;</button>
      `;
    } else if (type === 'fees') {
      if (sheetTitle) sheetTitle.textContent = "Fee Ledger & Online Payment";
      sheetBody.innerHTML = `
        <div style="background: linear-gradient(135deg, #1e3a8a, #2563eb); color: #fff; padding: 1.25rem; border-radius: var(--radius-md); margin-bottom: 1rem;">
          <div style="font-size: 0.75rem; opacity: 0.9; text-transform: uppercase; font-weight: 700;">Term II Fee Outstanding</div>
          <div style="font-size: 1.8rem; font-weight: 800; margin: 0.3rem 0;">₹ 0.00 <span style="font-size: 0.85rem; font-weight: normal; background: rgba(255,255,255,0.2); padding: 2px 8px; border-radius: 12px;">All Cleared</span></div>
          <div style="font-size: 0.72rem; opacity: 0.85;">Last settled via UPI / NetBanking on 15-Sep-2026</div>
        </div>
        <div style="font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 1rem;">
          Official digitally verified receipt #REX-2026-089 is available for download and printing.
        </div>
        <button class="btn btn-primary btn-block" onclick="HomeModule.launchERP('fees')">Open Fee Cashier & Receipts &rarr;</button>
      `;
    } else if (type === 'notices') {
      if (sheetTitle) sheetTitle.textContent = "School Circulars & WhatsApp Broadcast";
      sheetBody.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1.25rem;">
          <div style="padding: 0.85rem; background: var(--bg-subtle); border-radius: var(--radius-sm); border-left: 4px solid var(--primary);">
            <div style="font-weight: 700; font-size: 0.85rem;">Pre-Board Examination Date Sheet</div>
            <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 0.2rem;">Official CBSE Pre-Board routine published for Class 10 & 12.</div>
          </div>
          <div style="padding: 0.85rem; background: var(--bg-subtle); border-radius: var(--radius-sm); border-left: 4px solid #16a34a;">
            <div style="font-weight: 700; font-size: 0.85rem;">Annual Sports Meet 2026</div>
            <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 0.2rem;">Inter-house athletic trials commence this Friday.</div>
          </div>
        </div>
        <button class="btn btn-primary btn-block" onclick="HomeModule.launchERP('communication')">Open WhatsApp & Notices Module &rarr;</button>
      `;
    } else if (type === 'bus') {
      if (sheetTitle) sheetTitle.textContent = "🚌 School Bus GPS & 500m Radar";
      sheetBody.innerHTML = `
        <div style="background: linear-gradient(135deg, #1e3a8a, #0284c7); color: #fff; padding: 1.25rem; border-radius: var(--radius-md); margin-bottom: 1rem; text-align: center;">
          <div style="font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.9;">Bus TN-43-A-2104 • Route 02</div>
          <div style="font-size: 2rem; font-weight: 800; margin: 0.25rem 0;">480 Meters Away</div>
          <div style="font-size: 0.8rem; background: #22c55e; color: #000; display: inline-block; padding: 2px 10px; border-radius: 12px; font-weight: 800;">
            🎯 Within 500m Geofence!
          </div>
        </div>

        <div style="background: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 0.85rem; margin-bottom: 1rem; font-size: 0.8rem; display: flex; flex-direction: column; gap: 0.4rem;">
          <div style="display: flex; justify-content: space-between;">
            <span style="color: var(--text-muted);">Boarding Stop:</span>
            <strong>Snowdon Road Crossing</strong>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="color: var(--text-muted);">Driver:</span>
            <strong>Joseph Selvaraj (+91 94432 10045)</strong>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="color: var(--text-muted);">Current Transit:</span>
            <span style="color: #16a34a; font-weight: 700;">Morning Pickup (32 km/h)</span>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 0.6rem;">
          <button class="btn btn-primary btn-block" style="background: #f59e0b; border-color: #f59e0b; color: #000; font-weight: 800;" onclick="if(window.TransportModule) TransportModule.simulate500mAlert()">
            ⚡ Test 500m Proximity Alarm & Alert
          </button>
          <button class="btn btn-secondary btn-block" onclick="HomeModule.launchERP('parent-portal')">
            Open Interactive Live Bus Map &rarr;
          </button>
        </div>
      `;
    } else if (type === 'homework') {
      if (sheetTitle) sheetTitle.textContent = "📖 Daily Homework Diary (Class 10-A)";
      const hwList = (window.ERPStorage && ERPStorage.getHomework) ? ERPStorage.getHomework() : [];
      sheetBody.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem;">
          ${hwList.slice(0, 4).map(h => `
            <div style="padding: 0.75rem; background: var(--bg-subtle); border-radius: var(--radius-sm); border-left: 3px solid ${h.status === 'Completed' ? '#10b981' : '#2563eb'};">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.2rem;">
                <strong style="font-size: 0.82rem; color: var(--text-primary); text-decoration: ${h.status === 'Completed' ? 'line-through' : 'none'};">${h.subject}</strong>
                <span class="badge ${h.status === 'Completed' ? 'badge-present' : 'badge-neutral'}" style="font-size: 0.65rem;">${h.status}</span>
              </div>
              <div style="font-size: 0.75rem; color: var(--text-secondary); text-decoration: ${h.status === 'Completed' ? 'line-through' : 'none'};">${h.title}</div>
              <div style="font-size: 0.68rem; color: var(--text-muted); margin-top: 0.3rem;">Due: ${h.dueDate} • ${h.teacher}</div>
            </div>
          `).join('')}
        </div>
        <button class="btn btn-primary btn-block" onclick="HomeModule.launchERP('parent-portal')">Open Full Homework Hub & Leaves &rarr;</button>
      `;
    } else {
      if (sheetTitle) sheetTitle.textContent = "Rex SSS Mobile Services";
      sheetBody.innerHTML = `
        <p style="font-size: 0.85rem; color: var(--text-secondary);">Direct instant access to school management services.</p>
        <button class="btn btn-primary btn-block" onclick="HomeModule.launchERP('dashboard')">Launch Full ERP Dashboard</button>
      `;
    }

    sheetOverlay.classList.add('open');
  },

  closeMobileSheet() {
    const sheetOverlay = document.getElementById('mobile-bottom-sheet');
    if (sheetOverlay) sheetOverlay.classList.remove('open');
  },

  // Interactive Fee Calculator Sandbox
  initFeeCalculator() {
    const gradeSelect = document.getElementById('calc-grade');
    const termSelect = document.getElementById('calc-term');
    const transportCheck = document.getElementById('calc-transport');
    const mealsCheck = document.getElementById('calc-meals');

    const updateCalc = () => {
      let base = 28000;
      const g = gradeSelect ? gradeSelect.value : '10';
      if (['11', '12'].includes(g)) base = 34000;
      else if (['9', '10'].includes(g)) base = 28000;
      else base = 24000;

      let termMultiplier = 1;
      const t = termSelect ? termSelect.value : '1';
      if (t === 'annual') termMultiplier = 3 * 0.95; // 5% discount for annual

      let tuition = base * (t === 'annual' ? 3 * 0.95 : 1);
      let transport = (transportCheck && transportCheck.checked) ? (t === 'annual' ? 18000 : 6500) : 0;
      let meals = (mealsCheck && mealsCheck.checked) ? (t === 'annual' ? 15000 : 5000) : 0;
      let labExam = ['11', '12', '10', '9'].includes(g) ? 2500 : 1200;

      let total = Math.round(tuition + transport + meals + labExam);

      const tuitionEl = document.getElementById('calc-res-tuition');
      const transportEl = document.getElementById('calc-res-transport');
      const otherEl = document.getElementById('calc-res-other');
      const totalEl = document.getElementById('calc-res-total');

      if (tuitionEl) tuitionEl.textContent = `₹ ${Math.round(tuition).toLocaleString('en-IN')}`;
      if (transportEl) transportEl.textContent = `₹ ${transport.toLocaleString('en-IN')}`;
      if (otherEl) otherEl.textContent = `₹ ${Math.round(meals + labExam).toLocaleString('en-IN')}`;
      if (totalEl) totalEl.textContent = `₹ ${total.toLocaleString('en-IN')}`;
    };

    if (gradeSelect) gradeSelect.addEventListener('change', updateCalc);
    if (termSelect) termSelect.addEventListener('change', updateCalc);
    if (transportCheck) transportCheck.addEventListener('change', updateCalc);
    if (mealsCheck) mealsCheck.addEventListener('change', updateCalc);

    updateCalc();
  },

  // Interactive WhatsApp Broadcast Sandbox
  initWhatsAppSimulator() {
    const studentInput = document.getElementById('wa-sim-student');
    const typeSelect = document.getElementById('wa-sim-type');
    const busInput = document.getElementById('wa-sim-bus');
    const msgPreview = document.getElementById('wa-sim-preview');

    const updatePreview = () => {
      const student = (studentInput && studentInput.value.trim()) || 'Aarav Sharma';
      const type = (typeSelect && typeSelect.value) || 'attendance';
      const bus = (busInput && busInput.value.trim()) || 'Route #4 (Charring Cross)';

      let text = '';
      if (type === 'attendance') {
        text = `*REX SENIOR SECONDARY SCHOOL*\n_Christus Rex, Ootacamund_\n\nDear Parent,\nThis is to inform that your ward *${student}* (Grade 10-A) has safely arrived at campus today at 08:24 AM via Smart RFID punch.\n\n_School Helpdesk: +91 423 2442220_`;
      } else if (type === 'fee') {
        text = `*REX SENIOR SECONDARY SCHOOL*\n_Christus Rex, Ootacamund_\n\nDear Parent of *${student}*,\nOfficial payment receipt for Term II Fees (₹ 28,000) is generated. All dues are cleared.\n\nView Receipt: rexschool.edu.in/receipt/89\n_Thank you for your timely settlement._`;
      } else if (type === 'transport') {
        text = `*REX SENIOR SECONDARY SCHOOL - BUS TRACKER*\n\nAlert: Bus *${bus}* carrying *${student}* has departed from Ooty campus at 03:45 PM. Expected arrival at your stop in 14 mins.\n\nLive GPS: rexschool.edu.in/gps/bus4`;
      } else {
        text = `*REX SENIOR SECONDARY SCHOOL*\n\nDear Parent,\nCircular: Pre-Board Date Sheet has been uploaded on parent portal for *${student}*.\n\nRex SSS Admin Office.`;
      }

      if (msgPreview) {
        msgPreview.innerHTML = text.replace(/\n/g, '<br>').replace(/\*(.*?)\*/g, '<strong>$1</strong>').replace(/_(.*?)_/g, '<em>$1</em>');
      }
    };

    if (studentInput) studentInput.addEventListener('input', updatePreview);
    if (typeSelect) typeSelect.addEventListener('change', updatePreview);
    if (busInput) busInput.addEventListener('input', updatePreview);

    updatePreview();
  },

  // Interactive Grade & CBSE GPA Simulator Sandbox
  initGradeSimulator() {
    const mathSlider = document.getElementById('grade-sim-math');
    const scienceSlider = document.getElementById('grade-sim-science');
    const englishSlider = document.getElementById('grade-sim-english');

    const updateGrades = () => {
      const m = mathSlider ? parseInt(mathSlider.value) : 92;
      const s = scienceSlider ? parseInt(scienceSlider.value) : 88;
      const e = englishSlider ? parseInt(englishSlider.value) : 95;

      const mValEl = document.getElementById('grade-val-math');
      const sValEl = document.getElementById('grade-val-science');
      const eValEl = document.getElementById('grade-val-english');

      if (mValEl) mValEl.textContent = `${m} / 100`;
      if (sValEl) sValEl.textContent = `${s} / 100`;
      if (eValEl) eValEl.textContent = `${e} / 100`;

      const avg = Math.round((m + s + e) / 3);
      let grade = 'A1';
      let gpa = 10.0;

      if (avg >= 91) { grade = 'A1'; gpa = 10.0; }
      else if (avg >= 81) { grade = 'A2'; gpa = 9.0; }
      else if (avg >= 71) { grade = 'B1'; gpa = 8.0; }
      else if (avg >= 61) { grade = 'B2'; gpa = 7.0; }
      else if (avg >= 51) { grade = 'C1'; gpa = 6.0; }
      else { grade = 'C2'; gpa = 5.0; }

      const avgEl = document.getElementById('grade-sim-avg');
      const badgeEl = document.getElementById('grade-sim-badge');
      const gpaEl = document.getElementById('grade-sim-gpa');

      if (avgEl) avgEl.textContent = `${avg}%`;
      if (badgeEl) badgeEl.textContent = `Grade ${grade}`;
      if (gpaEl) gpaEl.textContent = `CGPA: ${gpa.toFixed(1)}`;
    };

    if (mathSlider) mathSlider.addEventListener('input', updateGrades);
    if (scienceSlider) scienceSlider.addEventListener('input', updateGrades);
    if (englishSlider) englishSlider.addEventListener('input', updateGrades);

    updateGrades();
  },

  openTourModal() {
    const modal = document.getElementById('home-tour-modal');
    if (modal) {
      modal.classList.add('open');
      modal.classList.add('active');
    }
  },

  closeTourModal() {
    const modal = document.getElementById('home-tour-modal');
    if (modal) {
      modal.classList.remove('open');
      modal.classList.remove('active');
    }
  },

  submitTourForm(e) {
    e.preventDefault();
    const name = document.getElementById('tour-parent-name')?.value || 'Guest';
    const phone = document.getElementById('tour-phone')?.value || '';
    const grade = document.getElementById('tour-grade')?.value || 'Class 10';

    this.closeTourModal();

    if (window.App && App.showToast) {
      App.showToast(`Thank you ${name}! Your campus visit for ${grade} is confirmed. Details sent to ${phone || 'WhatsApp'}.`, 'success');
    } else {
      alert(`Thank you ${name}! Your campus visit for ${grade} has been registered.`);
    }
  },

  setupPwaPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      const installCards = document.querySelectorAll('.pwa-install-trigger');
      installCards.forEach(btn => {
        btn.style.display = 'inline-flex';
      });
    });

    document.querySelectorAll('.pwa-install-trigger').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (this.deferredPrompt) {
          this.deferredPrompt.prompt();
          const { outcome } = await this.deferredPrompt.userChoice;
          console.log(`PWA install prompt outcome: ${outcome}`);
          this.deferredPrompt = null;
        } else {
          if (window.App && App.showToast) {
            App.showToast("Rex SSS App is ready to install via your browser menu (Add to Home Screen)!", "info");
          }
        }
      });
    });
  },

  async submitSchoolEnquiry(e) {
    if (e) e.preventDefault();
    const schoolName = (document.getElementById('enq-school-name')?.value || '').trim();
    const contactPerson = (document.getElementById('enq-contact-name')?.value || '').trim();
    const mobile = (document.getElementById('enq-mobile')?.value || '').trim();
    const email = (document.getElementById('enq-email')?.value || '').trim();
    const city = (document.getElementById('enq-city')?.value || '').trim();
    const studentCount = (document.getElementById('enq-students')?.value || '').trim();
    const message = (document.getElementById('enq-message')?.value || '').trim();
    const feedback = document.getElementById('gx-enq-feedback');
    const submitBtn = document.getElementById('gx-enq-submit');

    const showFeedback = (msg, ok) => {
      if (!feedback) return;
      feedback.style.display = 'block';
      feedback.style.background = ok ? '#dcfce7' : '#fee2e2';
      feedback.style.color = ok ? '#166534' : '#991b1b';
      feedback.style.border = ok ? '1px solid #86efac' : '1px solid #fca5a5';
      feedback.textContent = msg;
    };

    if (!schoolName || !contactPerson || !mobile || !email || !city) {
      showFeedback('Please fill in all required fields.', false);
      return;
    }
    if (mobile.replace(/\D/g, '').length < 10) {
      showFeedback('Please enter a valid 10-digit mobile number.', false);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showFeedback('Please enter a valid email address.', false);
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }
    try {
      const apiBase = (window.RexApi && window.RexApi.baseUrl) || '/api';
      const resp = await fetch(`${apiBase}/platform/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolName, name: contactPerson, phone: mobile, email, city, studentCount, message })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.success) {
        throw new Error(data.error || 'Unable to submit enquiry right now.');
      }
      showFeedback(data.message || 'Enquiry submitted successfully!', true);
      document.getElementById('gx-school-enquiry-form')?.reset();
    } catch (err) {
      showFeedback(err.message || 'Network error while submitting enquiry.', false);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Enquiry';
      }
    }
  },

  launchERP(targetView) {
    if (window.RexApi && !window.RexApi.isAuthenticated()) {
      if (window.AuthUI) {
        window.AuthUI.showLoginModal();
      }
      return;
    }

    document.body.classList.add('erp-active');
    const simulatorOverlay = document.getElementById('mobile-device-simulator');
    if (simulatorOverlay) {
      simulatorOverlay.style.display = 'none';
      simulatorOverlay.classList.remove('active');
    }
    const homeView = document.getElementById('home-view');
    if (homeView) homeView.style.display = 'none';
    const appContainer = document.querySelector('.app-container');
    if (appContainer) appContainer.style.display = 'flex';

    if (window.App && App.switchView) {
      let dest = targetView;
      if (!dest || dest === 'dashboard') {
        const role = window.RexApi ? window.RexApi.getRole() : null;
        if (role === 'TEACHER') dest = 'attendance';
        else if (role === 'PARENT') dest = 'parent-portal';
        else dest = 'dashboard';
      }
      App.switchView(dest);
    }
  },

  returnToHome() {
    document.body.classList.remove('erp-active');
    if (window.App && App.switchView) {
      App.switchView('home');
    }
  }
};

window.HomeModule = HomeModule;
