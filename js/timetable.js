/**
 * Grexio School Management - Dynamic Timetable & Teacher Substitution Module
 * Supports:
 * - Dynamic weekly schedule creation & editing per Class and Section
 * - Clean zero-demo initial state for custom school institutions
 * - Interactive period addition, editing, and deletion with persistent storage
 * - Real-time teacher substitution
 */

const TimetableModule = {
  currentClass: "1-A",

  PERIOD_TIMES: {
    1: "08:00 - 08:45",
    2: "08:45 - 09:30",
    3: "09:30 - 10:15",
    4: "10:45 - 11:30",
    5: "11:30 - 12:15",
    6: "12:15 - 01:00",
    7: "01:00 - 01:45"
  },

  DAYS: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],

  init() {
    this.detectDefaultClass();
    this.render();
    this.attachEvents();
  },

  detectDefaultClass() {
    // If students are enrolled in a specific class, default to it
    if (window.StudentsModule && Array.isArray(StudentsModule.studentsList) && StudentsModule.studentsList.length > 0) {
      const s = StudentsModule.studentsList[0];
      const g = String(s.grade || s.className || '').replace(/\D/g, '');
      const sec = String(s.section || s.sectionName || 'A').toUpperCase().replace(/^SECTION\s*/i, '').trim() || 'A';
      if (g && sec) {
        this.currentClass = `${g}-${sec}`;
      }
    }
    const classSelect = document.getElementById('timetable-class-select');
    if (classSelect) {
      classSelect.value = this.currentClass;
    }
  },

  attachEvents() {
    const classSelect = document.getElementById('timetable-class-select');
    if (classSelect) {
      classSelect.addEventListener('change', (e) => {
        this.currentClass = e.target.value;
        this.render();
      });
    }
  },

  getStorageKey() {
    const user = window.RexApi?.getUser();
    const schoolId = user?.school_id || user?.school?.id || 'default';
    return `rex_timetable_${schoolId}`;
  },

  getAllTimetables() {
    try {
      const data = localStorage.getItem(this.getStorageKey());
      return data ? JSON.parse(data) : {};
    } catch (_) {
      return {};
    }
  },

  saveAllTimetables(data) {
    try {
      localStorage.setItem(this.getStorageKey(), JSON.stringify(data));
    } catch (e) {
      console.error("Failed to save timetable to localStorage:", e);
    }
  },

  getClassSchedule(classKey) {
    const all = this.getAllTimetables();
    return all[classKey] || {
      Monday: [],
      Tuesday: [],
      Wednesday: [],
      Thursday: [],
      Friday: [],
      Saturday: []
    };
  },

  render() {
    const container = document.getElementById('timetable-grid-content');
    if (!container) return;

    this.detectDefaultClass();
    const classSchedule = this.getClassSchedule(this.currentClass);

    let totalSlots = 0;
    this.DAYS.forEach(day => {
      if (Array.isArray(classSchedule[day])) {
        totalSlots += classSchedule[day].length;
      }
    });

    if (totalSlots === 0) {
      container.innerHTML = `
        <div style="background: #ffffff; border: 1px solid var(--border-subtle); border-radius: 12px; padding: 4rem 2rem; text-align: center;">
          <div style="font-size: 3rem; margin-bottom: 0.75rem;">📅</div>
          <h3 style="font-size: 1.25rem; font-weight: 800; color: var(--text-primary); margin: 0 0 0.5rem 0;">
            No Timetable Scheduled for Grade ${this.currentClass}
          </h3>
          <p style="font-size: 0.9rem; color: var(--text-secondary); max-width: 480px; margin: 0 auto 1.5rem auto;">
            The academic timetable for Grade ${this.currentClass} is clean. Add period subjects, faculty, and room numbers to establish the institutional weekly schedule.
          </p>
          <button type="button" class="btn btn-primary" onclick="TimetableModule.openAddSlotModal()" style="display: inline-flex; align-items: center; gap: 0.5rem; font-weight: 700; padding: 0.65rem 1.4rem; border-radius: 8px;">
            <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
            <span>+ Add Timetable Period</span>
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div style="margin-bottom: 1rem; display: flex; justify-content: space-between; align-items: center;">
        <span style="font-size: 0.9rem; font-weight: 700; color: var(--text-secondary);">
          Weekly Schedule: <strong style="color: var(--primary);">Grade ${this.currentClass}</strong> (${totalSlots} Active Periods)
        </span>
        <button type="button" class="btn btn-sm btn-primary" onclick="TimetableModule.openAddSlotModal()" style="font-weight: 700; display: flex; align-items: center; gap: 0.35rem;">
          <span>+ Add Period</span>
        </button>
      </div>
      <table class="timetable-table" style="background:#fff;">
        <thead>
          <tr>
            <th style="width: 100px;">Day</th>
            <th>P1<br><small style="font-weight: normal;">08:00-08:45</small></th>
            <th>P2<br><small style="font-weight: normal;">08:45-09:30</small></th>
            <th>P3<br><small style="font-weight: normal;">09:30-10:15</small></th>
            <th style="background: var(--bg-subtle); width: 80px;">Break<br><small style="font-weight: normal;">10:15-10:45</small></th>
            <th>P4<br><small style="font-weight: normal;">10:45-11:30</small></th>
            <th>P5<br><small style="font-weight: normal;">11:30-12:15</small></th>
            <th>P6<br><small style="font-weight: normal;">12:15-01:00</small></th>
            <th>P7<br><small style="font-weight: normal;">01:00-01:45</small></th>
          </tr>
        </thead>
        <tbody>
          ${this.DAYS.map(day => {
            const periods = classSchedule[day] || [];
            const getSlot = (pNum) => periods.find(p => p.period === pNum);

            return `
              <tr>
                <td class="timetable-day-header">${day}</td>
                ${[1, 2, 3].map(pNum => this.renderSlotCell(day, pNum, getSlot(pNum))).join('')}
                <td style="background: var(--bg-subtle); text-align: center; vertical-align: middle; color: var(--text-muted); font-size: 0.72rem; font-weight: 700; letter-spacing: 1px;">
                  SHORT BREAK
                </td>
                ${[4, 5, 6, 7].map(pNum => this.renderSlotCell(day, pNum, getSlot(pNum))).join('')}
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  },

  renderSlotCell(day, pNum, slot) {
    if (!slot) {
      return `
        <td style="padding: 4px; vertical-align: middle; text-align: center;">
          <div onclick="TimetableModule.openAddSlotModal('${day}', ${pNum})" style="border: 1px dashed var(--border-medium); border-radius: 6px; padding: 0.5rem 0.25rem; font-size: 0.72rem; color: var(--text-muted); cursor: pointer; transition: all 0.15s ease;" onmouseover="this.style.background='var(--primary-50)'; this.style.borderColor='var(--primary)';" onmouseout="this.style.background='none'; this.style.borderColor='var(--border-medium)';">
            + Add
          </div>
        </td>
      `;
    }

    const typeClass = slot.type || 'subject-math';
    return `
      <td style="padding: 4px;">
        <div class="timetable-slot-card ${typeClass}" style="position: relative; cursor: pointer;" onclick="TimetableModule.openSubstitutionModal('${day}', ${pNum}, '${slot.subject.replace(/'/g, "\\'")}', '${(slot.teacher || '').replace(/'/g, "\\'")}', '${(slot.room || '').replace(/'/g, "\\'")}')">
          <button type="button" onclick="event.stopPropagation(); TimetableModule.deleteSlot('${day}', ${pNum});" title="Delete Period" style="position: absolute; top: 4px; right: 4px; background: rgba(0,0,0,0.15); border: none; border-radius: 50%; width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 11px; cursor: pointer; line-height: 1;">&times;</button>
          <div>
            <div class="slot-subject" style="padding-right: 14px;">${slot.subject}</div>
            <div class="slot-teacher">${slot.teacher || 'Unassigned'}</div>
          </div>
          <div class="slot-room">${slot.room || '-'}</div>
        </div>
      </td>
    `;
  },

  openAddSlotModal(defaultDay = 'Monday', defaultPeriod = 1) {
    let container = document.getElementById('timetable-modal-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'timetable-modal-container';
      document.body.appendChild(container);
    }

    // Populate teacher options from TeachersModule or default
    let teachers = [];
    if (window.TeachersModule && Array.isArray(TeachersModule.teachers) && TeachersModule.teachers.length > 0) {
      teachers = TeachersModule.teachers;
    }

    const teacherOptionsHtml = teachers.map(t => `<option value="${t.name}">${t.name} (${t.department || 'Faculty'})</option>`).join('') +
      `<option value="Class Faculty">Class Faculty</option><option value="Guest Lecturer">Guest Lecturer</option>`;

    container.innerHTML = `
      <div class="modal-overlay open" id="add-timetable-modal" style="display: flex; position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 9999; align-items: center; justify-content: center; padding: 1rem;">
        <div class="modal-content card" style="max-width: 500px; width: 100%; padding: 1.75rem; border-radius: 14px; background: #ffffff; color: #1e293b; border: 1px solid #e2e8f0; box-shadow: 0 20px 40px rgba(0,0,0,0.25);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.75rem;">
            <div>
              <h3 style="font-size: 1.2rem; font-weight: 800; color: #1e293b; margin: 0;">Add Timetable Period</h3>
              <p style="font-size: 0.78rem; color: #64748b; margin: 0.15rem 0 0 0;">Assign subject, teacher, and venue for Grade <strong>${this.currentClass}</strong></p>
            </div>
            <button type="button" onclick="TimetableModule.closeAddSlotModal()" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #64748b;">&times;</button>
          </div>

          <form onsubmit="TimetableModule.handleSaveSlot(event)">
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem; margin-bottom: 1rem;">
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 700; color: #1e293b; margin-bottom: 0.35rem;">Day of Week *</label>
                <select id="tt-day-select" required style="width: 100%; padding: 0.6rem 0.8rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.85rem; background: #fff; color: #1e293b;">
                  ${this.DAYS.map(d => `<option value="${d}" ${d === defaultDay ? 'selected' : ''}>${d}</option>`).join('')}
                </select>
              </div>

              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 700; color: #1e293b; margin-bottom: 0.35rem;">Period Number *</label>
                <select id="tt-period-select" required style="width: 100%; padding: 0.6rem 0.8rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.85rem; background: #fff; color: #1e293b;">
                  ${[1, 2, 3, 4, 5, 6, 7].map(p => `<option value="${p}" ${p === defaultPeriod ? 'selected' : ''}>P${p} (${this.PERIOD_TIMES[p]})</option>`).join('')}
                </select>
              </div>

              <div style="grid-column: span 2;">
                <label style="display: block; font-size: 0.8rem; font-weight: 700; color: #1e293b; margin-bottom: 0.35rem;">Subject Name *</label>
                <input type="text" id="tt-subject-input" required placeholder="e.g. Mathematics, Science, English Literature" style="width: 100%; padding: 0.6rem 0.8rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.9rem; background: #fff; color: #1e293b;">
              </div>

              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 700; color: #1e293b; margin-bottom: 0.35rem;">Assigned Faculty</label>
                <input type="text" id="tt-teacher-input" placeholder="e.g. Mr. Sharma" list="tt-teachers-datalist" style="width: 100%; padding: 0.6rem 0.8rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.85rem; background: #fff; color: #1e293b;">
                <datalist id="tt-teachers-datalist">
                  ${teacherOptionsHtml}
                </datalist>
              </div>

              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 700; color: #1e293b; margin-bottom: 0.35rem;">Classroom / Lab Venue</label>
                <input type="text" id="tt-room-input" placeholder="e.g. Room 204, Physics Lab" style="width: 100%; padding: 0.6rem 0.8rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.85rem; background: #fff; color: #1e293b;">
              </div>

              <div style="grid-column: span 2;">
                <label style="display: block; font-size: 0.8rem; font-weight: 700; color: #1e293b; margin-bottom: 0.35rem;">Slot Category / Badge Style</label>
                <select id="tt-type-select" style="width: 100%; padding: 0.6rem 0.8rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.85rem; background: #fff; color: #1e293b;">
                  <option value="subject-math">Mathematics (Blue)</option>
                  <option value="subject-science">Science & Technology (Green)</option>
                  <option value="subject-english">English & Languages (Purple)</option>
                  <option value="subject-social">Social Studies & Humanities (Yellow)</option>
                  <option value="subject-computer">Computer Applications (Teal)</option>
                  <option value="subject-sports">Physical Education / Sports (Red)</option>
                  <option value="subject-break">Activity / Library / Remedial (Gray)</option>
                </select>
              </div>
            </div>

            <div style="display: flex; justify-content: flex-end; gap: 0.75rem; border-top: 1px solid #e2e8f0; padding-top: 1rem;">
              <button type="button" class="btn btn-secondary" onclick="TimetableModule.closeAddSlotModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" style="background: var(--primary); color: #fff; font-weight: 700;">Save Period Slot</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  closeAddSlotModal() {
    const modal = document.getElementById('add-timetable-modal');
    if (modal) modal.remove();
  },

  handleSaveSlot(e) {
    e.preventDefault();
    const day = document.getElementById('tt-day-select').value;
    const period = parseInt(document.getElementById('tt-period-select').value, 10);
    const subject = document.getElementById('tt-subject-input').value.trim();
    const teacher = document.getElementById('tt-teacher-input').value.trim() || 'Class Teacher';
    const room = document.getElementById('tt-room-input').value.trim() || 'Room 101';
    const type = document.getElementById('tt-type-select').value;

    const all = this.getAllTimetables();
    if (!all[this.currentClass]) {
      all[this.currentClass] = { Monday: [], Tuesday: [], Wednesday: [], Thursday: [], Friday: [], Saturday: [] };
    }
    if (!Array.isArray(all[this.currentClass][day])) {
      all[this.currentClass][day] = [];
    }

    // Replace or append
    all[this.currentClass][day] = all[this.currentClass][day].filter(p => p.period !== period);
    all[this.currentClass][day].push({
      period,
      time: this.PERIOD_TIMES[period] || "08:00 - 08:45",
      subject,
      teacher,
      room,
      type
    });

    // Sort periods ascending
    all[this.currentClass][day].sort((a, b) => a.period - b.period);

    this.saveAllTimetables(all);
    this.closeAddSlotModal();
    App.showToast(`Saved period slot: ${subject} (${day} P${period})`, 'success');
    this.render();
  },

  deleteSlot(day, period) {
    if (!confirm(`Are you sure you want to delete Period ${period} on ${day}?`)) return;

    const all = this.getAllTimetables();
    if (all[this.currentClass] && Array.isArray(all[this.currentClass][day])) {
      all[this.currentClass][day] = all[this.currentClass][day].filter(p => p.period !== period);
      this.saveAllTimetables(all);
      App.showToast(`Deleted Period ${period} on ${day}`, 'info');
      this.render();
    }
  },

  openSubstitutionModal(day, period, subject, teacher, room) {
    if (subject === "Short Break" || subject === "-") return;

    const modal = document.getElementById('substitution-modal');
    const content = document.getElementById('substitution-modal-content');
    if (!modal || !content) return;

    content.innerHTML = `
      <div style="background: var(--bg-subtle); padding: 1.25rem; border-radius: var(--radius-sm); margin-bottom: 1.25rem;">
        <div style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">Selected Slot</div>
        <h4 style="font-size: 1.15rem; font-weight: 800; color: var(--text-primary); margin: 0.2rem 0;">
          ${subject} • ${day} (Period ${period})
        </h4>
        <p style="font-size: 0.85rem; color: var(--text-secondary); margin: 0;">
          Currently Assigned Faculty: <b>${teacher}</b> • Venue: <b>${room}</b>
        </p>
      </div>

      <div class="form-group" style="margin-bottom: 1.25rem;">
        <label class="form-label" style="font-weight: 700;">Select Substitute Teacher (Available Free Staff):</label>
        <select class="form-select" id="substitute-teacher-select">
          <option value="Senior Department Faculty">Senior Department Faculty</option>
          <option value="Activity / Sports Lead">Activity / Sports Lead</option>
          <option value="Library Incharge">Library Incharge</option>
        </select>
      </div>

      <div class="form-group" style="margin-bottom: 1.25rem;">
        <label class="form-label" style="font-weight: 700;">Reason for Substitution:</label>
        <select class="form-select" id="substitute-reason">
          <option value="Medical Leave">Medical Leave</option>
          <option value="Official Institutional Duty / Evaluation">Official Institutional Duty / Evaluation</option>
          <option value="Inter-School Event Delegation">Inter-School Event Delegation</option>
          <option value="Emergency Personal Leave">Emergency Personal Leave</option>
        </select>
      </div>

      <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: var(--radius-sm); padding: 0.85rem; font-size: 0.8rem; color: #1e40af;">
        ℹ️ The substituted faculty and class monitor will receive an instant notification regarding this period arrangement.
      </div>
    `;

    modal.classList.add('open');
  },

  closeSubstitutionModal() {
    const modal = document.getElementById('substitution-modal');
    if (modal) modal.classList.remove('open');
  },

  confirmSubstitution() {
    const teacherSelect = document.getElementById('substitute-teacher-select');
    const substituteName = teacherSelect?.value.split('(')[0].trim() || 'Substitute Teacher';

    if (window.ERPStorage && typeof ERPStorage.addActivity === 'function') {
      ERPStorage.addActivity(`Teacher substitution assigned: ${substituteName} will cover Grade ${this.currentClass}`);
    }
    this.closeSubstitutionModal();
    App.showToast(`Arranged substitute teacher: ${substituteName}`, "success");
    if (window.DashboardModule) DashboardModule.render();
  }
};
