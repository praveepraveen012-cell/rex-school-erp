/**
 * Grexio School Management - Notice Board & WhatsApp Rich Media Communication Hub
 * Powered by My Dreams Technology (MDT) Official SMS & WhatsApp Gateway
 * Supports:
 * - Templates (Text & Automated Variable Merging)
 * - Rich Media: Images (.jpg, .png, .webp)
 * - Documents: PDFs (.pdf circulars, report cards)
 * - Voice Notes: Official Principal & Faculty Voice Memos (.mp3, .ogg, .wav)
 */

const CommunicationModule = {
  currentMediaType: 'text', // 'text' | 'image' | 'document' | 'audio'
  selectedTemplateId: 'tpl-absent',
  sampleStudent: null,
  activeAudioPlaying: false,
  audioPlayInterval: null,
  audioSecondsRemaining: 18,

  // Current active media draft
  mediaDraft: {
    fileName: 'Sports_Day_Banner.png',
    fileType: 'image/png',
    dataUrl: null,
    caption: '🏅 Annual Institutional Sports Meet 2026-27 will commence on Friday, Nov 14th at Campus Ground. All parents are warmly invited!',
    fileSizeStr: '420 KB',
    durationSec: 18
  },

  // Built-in Sample Presets for One-Click Demonstrations
  presets: {
    image: [
      {
        label: '🏅 Sports Meet Poster',
        fileName: 'Annual_Sports_Meet_2026.png',
        fileSizeStr: '380 KB',
        dataUrl: 'assets/branding/grexio-primary-transparent.png',
        caption: '🏅 Annual Institutional Sports Meet 2026-27 will commence on Friday, Nov 14th. All parents are warmly invited!'
      },
      {
        label: '🔬 Science Expo 2026',
        fileName: 'Science_Fair_Advisory.png',
        fileSizeStr: '412 KB',
        dataUrl: 'assets/branding/grexio-symbol-transparent.png',
        caption: '🔬 STEM & Innovation Exhibition 2026: Grades 6 to 12 students present interactive science prototypes on Saturday.'
      }
    ],
    document: [
      {
        label: '📄 Exam Schedule Circular (PDF)',
        fileName: 'Term_1_Examination_Schedule_2026.pdf',
        fileSizeStr: '245 KB',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJcTl8uXrp/Og0MTGCjEgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBS',
        caption: '📄 Official Institutional Circular: Term 1 Examination Timetable & Syllabus Guidelines. Please verify reporting times.'
      },
      {
        label: '📑 Fee Structure & Split Policy (PDF)',
        fileName: 'Institutional_Fee_Split_Policy.pdf',
        fileSizeStr: '198 KB',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJcTl8uXrp/Og0MTGCjEgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBS',
        caption: '📑 Updated 2026-27 School Fee Split & Installment Policy with 30% advance rule instructions.'
      }
    ],
    audio: [
      {
        label: '🎙️ Principal Weather Advisory (0:18)',
        fileName: 'Principal_Weather_Advisory.mp3',
        fileSizeStr: '320 KB',
        durationSec: 18,
        dataUrl: 'data:audio/mp3;base64,//uQxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAACAAAEcABEUkM...',
        caption: '🎙️ Official Voice Note from the Principal\'s Office regarding heavy rains and campus transit adjustments.'
      },
      {
        label: '📢 Bus Transit Dispatch Alert (0:24)',
        fileName: 'Transit_Departure_Broadcast.mp3',
        fileSizeStr: '410 KB',
        durationSec: 24,
        dataUrl: 'data:audio/mp3;base64,//uQxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAACAAAEcABEUkM...',
        caption: '📢 School Transit Alert: Evening fleet buses departing at 3:45 PM. Real-time GPS tracking active on mobile app.'
      }
    ]
  },

  init() {
    const students = window.ERPStorage ? ERPStorage.getStudents() : [];
    this.sampleStudent = students[0] || (window.SEED_STUDENTS ? SEED_STUDENTS[0] : {
      name: 'Aarav Sharma',
      rollNo: '24EMIS0453',
      grade: '10',
      section: 'A',
      parentName: 'Ramesh Sharma',
      feesTotal: 54000,
      feesPaid: 35000,
      busRoute: 'Route 02'
    });

    this.render();
    this.attachEvents();
    this.setMediaType('text');
  },

  attachEvents() {
    const tplSelect = document.getElementById('wa-template-select');
    if (tplSelect) {
      tplSelect.addEventListener('change', (e) => {
        this.selectedTemplateId = e.target.value;
        this.updateSimulator();
      });
    }

    const recipientSelect = document.getElementById('wa-recipient-select');
    const customPhoneInput = document.getElementById('wa-custom-phone');
    if (recipientSelect) {
      recipientSelect.addEventListener('change', (e) => {
        if (customPhoneInput) {
          customPhoneInput.style.display = (e.target.value === 'CUSTOM_PHONE' ? 'block' : 'block');
        }
        this.updateSimulator();
      });
    }

    const fileInput = document.getElementById('wa-media-file-input');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => this.handleCustomFileSelected(e));
    }

    const captionInput = document.getElementById('wa-media-caption-input');
    if (captionInput) {
      captionInput.addEventListener('input', (e) => {
        this.mediaDraft.caption = e.target.value;
        this.updateSimulator();
      });
    }

    // Publish circular form
    const pubForm = document.getElementById('new-circular-form');
    if (pubForm) {
      pubForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handlePublishCircular();
      });
    }
  },

  render() {
    this.renderCirculars();
    this.updateSimulator();
  },

  setMediaType(type) {
    this.currentMediaType = type;

    // 1. Toggle Tab buttons
    const tabs = ['text', 'image', 'document', 'audio'];
    tabs.forEach(t => {
      const btn = document.getElementById(`wa-btn-type-${t}`);
      if (btn) {
        if (t === type) btn.classList.add('active');
        else btn.classList.remove('active');
      }
    });

    const textControls = document.getElementById('wa-control-text-mode');
    const mediaControls = document.getElementById('wa-control-media-mode');

    if (type === 'text') {
      if (textControls) textControls.style.display = 'block';
      if (mediaControls) mediaControls.style.display = 'none';
    } else {
      if (textControls) textControls.style.display = 'none';
      if (mediaControls) mediaControls.style.display = 'block';

      // Update file input attributes and labels
      const fileInput = document.getElementById('wa-media-file-input');
      const fileLabel = document.getElementById('wa-media-file-label');
      const captionLabel = document.getElementById('wa-media-caption-label');
      const captionInput = document.getElementById('wa-media-caption-input');
      const presetsWrap = document.getElementById('wa-preset-buttons-wrap');

      if (type === 'image') {
        if (fileInput) fileInput.accept = 'image/png, image/jpeg, image/jpg, image/webp';
        if (fileLabel) fileLabel.innerHTML = '📷 Select School Poster / Image (.jpg, .png, .webp):';
        if (captionLabel) captionLabel.innerHTML = 'Image Announcement Caption:';
        this.loadPreset(this.presets.image[0]);
      } else if (type === 'document') {
        if (fileInput) fileInput.accept = '.pdf, application/pdf';
        if (fileLabel) fileLabel.innerHTML = '📄 Select Institutional PDF Circular (.pdf):';
        if (captionLabel) captionLabel.innerHTML = 'Document Accompanying Note:';
        this.loadPreset(this.presets.document[0]);
      } else if (type === 'audio') {
        if (fileInput) fileInput.accept = 'audio/mp3, audio/mpeg, audio/ogg, audio/wav, audio/m4a';
        if (fileLabel) fileLabel.innerHTML = '🎙️ Select Voice Note / Audio Recording (.mp3, .ogg, .wav):';
        if (captionLabel) captionLabel.innerHTML = 'Voice Memo Caption / Summary:';
        this.loadPreset(this.presets.audio[0]);
      }

      // Render preset buttons
      if (presetsWrap && this.presets[type]) {
        presetsWrap.innerHTML = this.presets[type].map((p, idx) => `
          <button type="button" class="btn btn-outline btn-sm" onclick="CommunicationModule.loadPresetByIndex('${type}', ${idx})" style="font-size: 0.73rem; padding: 3px 8px; border-radius: 6px; font-weight: 600;">
            ${p.label}
          </button>
        `).join('');
      }

      if (captionInput) {
        captionInput.value = this.mediaDraft.caption || '';
      }
    }

    this.updateSimulator();
  },

  loadPresetByIndex(type, index) {
    const list = this.presets[type];
    if (list && list[index]) {
      this.loadPreset(list[index]);
      const captionInput = document.getElementById('wa-media-caption-input');
      if (captionInput) captionInput.value = this.mediaDraft.caption;
      this.updateSimulator();
    }
  },

  loadPreset(p) {
    this.mediaDraft = {
      fileName: p.fileName,
      fileSizeStr: p.fileSizeStr || '250 KB',
      dataUrl: p.dataUrl,
      caption: p.caption,
      durationSec: p.durationSec || 18
    };
  },

  handleCustomFileSelected(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const sizeKb = Math.round(file.size / 1024);
    const sizeStr = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    const reader = new FileReader();
    reader.onload = (evt) => {
      this.mediaDraft.fileName = file.name;
      this.mediaDraft.fileSizeStr = sizeStr;
      this.mediaDraft.dataUrl = evt.target.result;
      this.mediaDraft.fileType = file.type;

      if (!this.mediaDraft.caption || this.mediaDraft.caption.startsWith('🏅') || this.mediaDraft.caption.startsWith('📄')) {
        this.mediaDraft.caption = `📎 Official Institutional Attachment: ${file.name}`;
        const captionInput = document.getElementById('wa-media-caption-input');
        if (captionInput) captionInput.value = this.mediaDraft.caption;
      }
      this.updateSimulator();
    };
    reader.readAsDataURL(file);
  },

  renderCirculars() {
    const container = document.getElementById('circulars-list-container');
    if (!container) return;

    const circulars = window.ERPStorage ? ERPStorage.getCirculars() : [];
    if (!circulars || circulars.length === 0) {
      container.innerHTML = '<div style="color: #64748b; font-size: 0.85rem; padding: 1rem;">No circulars published yet.</div>';
      return;
    }

    container.innerHTML = circulars.map(c => {
      let badgeClass = 'badge-info';
      if (c.priority === 'High' || c.category === 'Emergency') badgeClass = 'badge-danger';
      else if (c.category === 'Finance') badgeClass = 'badge-warning';

      return `
        <div class="card" style="margin-bottom: 1rem; border-left: 4px solid ${c.priority === 'High' ? 'var(--danger)' : 'var(--primary)'};">
          <div class="card-body" style="padding: 1.25rem;">
            <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; margin-bottom: 0.5rem;">
              <div>
                <span class="badge ${badgeClass}" style="margin-bottom: 0.35rem;">${c.category} • ${c.priority} Priority</span>
                <h4 style="font-size: 1.05rem; font-weight: 800; color: var(--text-primary); margin: 0;">${c.title}</h4>
              </div>
              <span style="font-size: 0.78rem; color: var(--text-muted); font-family: var(--font-mono); white-space: nowrap;">${c.date}</span>
            </div>
            <p style="font-size: 0.85rem; color: var(--text-secondary); line-height: 1.5; margin: 0.5rem 0;">
              ${c.summary}
            </p>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 0.75rem; font-size: 0.78rem; color: var(--text-muted); border-top: 1px solid var(--border-subtle); padding-top: 0.5rem;">
              <span>Issued by: <b>${c.author}</b></span>
              <span>Target: <b>${c.target}</b></span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  },

  toggleAudioPlay() {
    this.activeAudioPlaying = !this.activeAudioPlaying;
    const playBtn = document.getElementById('wa-sim-voice-btn');
    const waveform = document.getElementById('wa-sim-waveform');
    const timer = document.getElementById('wa-sim-voice-timer');

    if (this.activeAudioPlaying) {
      if (playBtn) playBtn.innerHTML = '⏸️';
      if (waveform) waveform.classList.add('playing');
      this.audioPlayInterval = setInterval(() => {
        if (this.audioSecondsRemaining > 0) {
          this.audioSecondsRemaining--;
          const mins = Math.floor(this.audioSecondsRemaining / 60);
          const secs = (this.audioSecondsRemaining % 60).toString().padStart(2, '0');
          if (timer) timer.textContent = `${mins}:${secs}`;
        } else {
          this.toggleAudioPlay();
        }
      }, 1000);
    } else {
      if (playBtn) playBtn.innerHTML = '▶';
      if (waveform) waveform.classList.remove('playing');
      if (this.audioPlayInterval) clearInterval(this.audioPlayInterval);
      this.audioSecondsRemaining = this.mediaDraft.durationSec || 18;
      const mins = Math.floor(this.audioSecondsRemaining / 60);
      const secs = (this.audioSecondsRemaining % 60).toString().padStart(2, '0');
      if (timer) timer.textContent = `${mins}:${secs}`;
    }
  },

  updateSimulator() {
    const waChat = document.getElementById('wa-sim-chat');
    if (!waChat) return;

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const s = this.sampleStudent || { name: 'Aarav Sharma', rollNo: '24EMIS0453', grade: '10', section: 'A' };

    // MODE 1: TEXT / TEMPLATE
    if (this.currentMediaType === 'text') {
      const templates = window.SEED_WHATSAPP_TEMPLATES || [
        {
          id: 'tpl-absent',
          title: 'Daily Absentee Alert',
          category: 'Attendance',
          content: 'Dear Parent, your child {student_name} (Roll: {roll_no}, {class_sec}) was marked *ABSENT* today ({date}). Please send an official medical/leave note or contact school office if unexpected.'
        }
      ];
      const tpl = templates.find(t => t.id === this.selectedTemplateId) || templates[0];
      const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

      let text = tpl.content
        .replace(/{student_name}/g, `*${s.name}*`)
        .replace(/{roll_no}/g, s.rollNo)
        .replace(/{class_sec}/g, `Grade ${s.grade}-${s.section}`)
        .replace(/{date}/g, todayStr)
        .replace(/{parent_name}/g, `*${s.parentName || 'Parent'}*`)
        .replace(/{amount_due}/g, '19,000')
        .replace(/{due_date}/g, '15-Nov-2026')
        .replace(/{portal_link}/g, 'https://grexotix.school/pay')
        .replace(/{score}/g, '94.5%')
        .replace(/{bus_route}/g, 'Fleet Route #04');

      waChat.innerHTML = `
        <div class="wa-message-bubble">
          <div class="wa-message-header">📢 Grexotix Institutional Broadcast</div>
          <div>${text.replace(/\*(.*?)\*/g, '<b>$1</b>')}</div>
          <div class="wa-message-footer">
            <span>${timeStr}</span>
            <span class="wa-ticks">✓✓</span>
          </div>
        </div>
      `;

      const tplDesc = document.getElementById('wa-template-desc');
      if (tplDesc) {
        tplDesc.textContent = `Category: ${tpl.category} • Automated Variable Injection Active`;
      }
      return;
    }

    // MODE 2: IMAGE POSTER
    if (this.currentMediaType === 'image') {
      const imgSrc = this.mediaDraft.dataUrl || 'assets/branding/grexio-primary-transparent.png';
      waChat.innerHTML = `
        <div class="wa-message-bubble" style="max-width: 90%; padding: 6px 8px 8px 8px;">
          <div class="wa-media-img-wrapper" style="margin: -6px -8px 6px -8px; border-radius: 8px 8px 0 0; overflow: hidden; background: #0f172a; text-align: center;">
            <img src="${imgSrc}" alt="Announcement Image" style="width: 100%; max-height: 200px; object-fit: contain; background: #ffffff;">
          </div>
          <div style="font-size: 0.82rem; color: #111b21; line-height: 1.4;">
            ${(this.mediaDraft.caption || '').replace(/\*(.*?)\*/g, '<b>$1</b>')}
          </div>
          <div class="wa-message-footer" style="margin-top: 4px;">
            <span style="font-size: 0.65rem; color: #64748b; margin-right: auto;">📷 ${this.mediaDraft.fileSizeStr || '380 KB'}</span>
            <span>${timeStr}</span>
            <span class="wa-ticks">✓✓</span>
          </div>
        </div>
      `;
      return;
    }

    // MODE 3: PDF DOCUMENT
    if (this.currentMediaType === 'document') {
      const docName = this.mediaDraft.fileName || 'Institutional_Circular.pdf';
      const docSize = this.mediaDraft.fileSizeStr || '245 KB';
      waChat.innerHTML = `
        <div class="wa-message-bubble" style="max-width: 90%;">
          <div class="wa-doc-box" onclick="window.RexApi.showToast('Opening ${docName}', 'info')">
            <div class="wa-doc-icon">
              <span>📄</span>
              <span>PDF</span>
            </div>
            <div class="wa-doc-meta">
              <div class="wa-doc-name">${docName}</div>
              <div class="wa-doc-sub">${docSize} • PDF Document</div>
            </div>
            <div style="font-size: 1.1rem; color: #128c7e; padding: 0 4px;">⬇️</div>
          </div>
          <div style="font-size: 0.82rem; color: #111b21; line-height: 1.4; margin-top: 6px;">
            ${(this.mediaDraft.caption || '').replace(/\*(.*?)\*/g, '<b>$1</b>')}
          </div>
          <div class="wa-message-footer">
            <span>${timeStr}</span>
            <span class="wa-ticks">✓✓</span>
          </div>
        </div>
      `;
      return;
    }

    // MODE 4: VOICE NOTE (PTT AUDIO)
    if (this.currentMediaType === 'audio') {
      const durSec = this.mediaDraft.durationSec || 18;
      const mins = Math.floor(durSec / 60);
      const secs = (durSec % 60).toString().padStart(2, '0');

      // Generate 28 waveform bars
      const barHeights = [40, 65, 30, 80, 95, 45, 60, 85, 100, 70, 50, 75, 90, 60, 40, 80, 95, 70, 55, 40, 65, 85, 60, 45, 30, 70, 85, 50];
      const barsHtml = barHeights.map(h => `<div class="wa-wave-bar" style="height: ${h}%;"></div>`).join('');

      waChat.innerHTML = `
        <div class="wa-message-bubble" style="max-width: 90%;">
          <div class="wa-voice-box">
            <div class="wa-voice-avatar-wrap">
              <div class="wa-voice-avatar">🏫</div>
              <div class="wa-voice-mic-badge">🎙️</div>
            </div>
            <button type="button" class="wa-voice-play-btn" id="wa-sim-voice-btn" onclick="CommunicationModule.toggleAudioPlay()">
              ▶
            </button>
            <div class="wa-waveform" id="wa-sim-waveform">
              ${barsHtml}
            </div>
            <span class="wa-voice-time" id="wa-sim-voice-timer">${mins}:${secs}</span>
          </div>
          <div style="font-size: 0.8rem; color: #475569; margin-top: 4px; padding-left: 2px;">
            ${(this.mediaDraft.caption || '').replace(/\*(.*?)\*/g, '<b>$1</b>')}
          </div>
          <div class="wa-message-footer">
            <span style="font-size: 0.65rem; color: #64748b; margin-right: auto;">🎙️ Voice Note</span>
            <span>${timeStr}</span>
            <span class="wa-ticks">✓✓</span>
          </div>
        </div>
      `;
    }
  },

  async dispatchWhatsAppBroadcast() {
    const btn = document.getElementById('btn-dispatch-wa');
    const feedback = document.getElementById('wa-dispatch-feedback');
    const recipient = document.getElementById('wa-recipient-select')?.value || 'All Parents';
    const customPhone = document.getElementById('wa-custom-phone')?.value.trim() || '9080994702';

    const targetContact = (recipient === 'CUSTOM_PHONE' || customPhone) ? customPhone : '9080994702';

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Dispatching via Gateway...';
    }
    if (feedback) {
      feedback.style.display = 'block';
      feedback.style.background = '#eff6ff';
      feedback.style.color = '#1e40af';
      feedback.textContent = `Connecting to My Dreams Technology WhatsApp Gateway...`;
    }

    try {
      let result;

      if (this.currentMediaType === 'text') {
        const templates = window.SEED_WHATSAPP_TEMPLATES || [];
        const tpl = templates.find(t => t.id === this.selectedTemplateId) || { id: 'student_absent_notification' };
        const templateName = (this.selectedTemplateId === 'tpl-absent') ? 'student_absent_notification' : this.selectedTemplateId;

        result = await window.RexApi.sendWhatsAppTemplate({
          contact: targetContact,
          template: templateName,
          params: [
            this.sampleStudent?.name || 'Aarav Sharma',
            `Grade ${this.sampleStudent?.grade || '10'}-${this.sampleStudent?.section || 'A'}`,
            new Date().toLocaleDateString('en-IN')
          ],
          name: this.sampleStudent?.parentName || 'Parent'
        });
      } else {
        // Rich Media Dispatch (Image, PDF, Voice Note)
        result = await window.RexApi.sendWhatsAppMedia({
          contact: targetContact,
          mediaType: this.currentMediaType,
          mediaUrl: this.mediaDraft.dataUrl || '/uploads/whatsapp-media/sample.jpg',
          caption: this.mediaDraft.caption || '',
          filename: this.mediaDraft.fileName || 'School_Circular',
          voiceNote: (this.currentMediaType === 'audio'),
          name: this.sampleStudent?.parentName || 'Parent'
        });
      }

      if (feedback) {
        feedback.style.background = '#ecfdf5';
        feedback.style.color = '#065f46';
        const typeLabel = this.currentMediaType.toUpperCase();
        feedback.innerHTML = `✅ <strong>WhatsApp ${typeLabel} Dispatched!</strong> Gateway status: ${result.status || 'DELIVERED'} &bull; Recipient: +91 ******${targetContact.slice(-4)}`;
      }

      if (window.ERPStorage) {
        ERPStorage.addActivity(`Dispatched WhatsApp ${this.currentMediaType.toUpperCase()} to ${recipient} (+91 ******${targetContact.slice(-4)})`);
      }
      if (window.RexApi && RexApi.showToast) {
        RexApi.showToast(`WhatsApp ${this.currentMediaType.toUpperCase()} dispatched successfully!`, 'success');
      }

      // Visual pulse on phone mockup
      const bubble = document.querySelector('.wa-message-bubble');
      if (bubble) {
        bubble.style.transform = 'scale(1.03)';
        bubble.style.boxShadow = '0 0 15px rgba(37, 211, 102, 0.7)';
        setTimeout(() => {
          bubble.style.transform = 'scale(1)';
          bubble.style.boxShadow = 'none';
        }, 500);
      }
    } catch (err) {
      if (feedback) {
        feedback.style.background = '#fee2e2';
        feedback.style.color = '#991b1b';
        feedback.textContent = `Dispatch error: ${err.message || 'Gateway unreachable'}`;
      }
      if (window.RexApi && RexApi.showToast) {
        RexApi.showToast(`WhatsApp error: ${err.message}`, 'error');
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<span>🚀</span> Dispatch WhatsApp Broadcast';
      }
    }
  },

  openNewCircularModal() {
    const modal = document.getElementById('new-circular-modal');
    if (modal) modal.classList.add('open');
  },

  closeNewCircularModal() {
    const modal = document.getElementById('new-circular-modal');
    if (modal) modal.classList.remove('open');
  },

  handlePublishCircular() {
    const title = document.getElementById('circ-title')?.value.trim();
    const category = document.getElementById('circ-category')?.value;
    const priority = document.getElementById('circ-priority')?.value;
    const target = document.getElementById('circ-target')?.value;
    const summary = document.getElementById('circ-summary')?.value.trim();

    if (!title || !summary) {
      if (window.RexApi && RexApi.showToast) RexApi.showToast("Please provide title and announcement details", "warning");
      return;
    }

    const circulars = window.ERPStorage ? ERPStorage.getCirculars() : [];
    const newCirc = {
      id: `CIR-2026-${Math.floor(100 + Math.random() * 900)}`,
      title,
      date: new Date().toISOString().split('T')[0],
      category,
      priority,
      author: "Principal's Office",
      summary,
      target
    };

    circulars.unshift(newCirc);
    if (window.ERPStorage) {
      ERPStorage.saveCirculars(circulars);
      ERPStorage.addActivity(`Published Circular ${newCirc.id}: ${title}`);
    }

    this.closeNewCircularModal();
    this.renderCirculars();
    if (window.DashboardModule) DashboardModule.render();
    if (window.RexApi && RexApi.showToast) RexApi.showToast("Circular published & sent to parent mobile apps!", "success");

    document.getElementById('new-circular-form')?.reset();
  }
};

window.CommunicationModule = CommunicationModule;
