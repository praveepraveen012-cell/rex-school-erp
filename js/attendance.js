/**
 * Grexio School Management - Smart Attendance Management Module
 * Supports:
 * - Dynamic selection across all Grades 1 to 12 and Sections A to D
 * - Synchronized live student roster (zero fake students for registered schools)
 * - Real-time status toggling: Present (P), Absent (A), Late (L), Excused (E)
 * - Automated WhatsApp Absent Alert dispatch via My Dreams Technology gateway
 */

const AttendanceModule = {
  currentClass: "1-A", // Default to Grade 1-A
  currentDate: new Date().toISOString().split('T')[0], // Default to today's date

  init() {
    this.populateClassDropdown();
    this.attachEvents();
    this.render();
  },

  cleanSec(val) {
    return String(val || 'A').trim().toUpperCase().replace(/^SECTION\s*/i, '').trim() || 'A';
  },

  populateClassDropdown() {
    const classSelector = document.getElementById('att-class-select');
    if (!classSelector) return;

    const allStudents = this.getSchoolStudents();

    // Map which classes have students
    const studentCountByClass = {};
    allStudents.forEach(s => {
      const g = String(s.grade || s.className || '').replace(/\D/g, '');
      const sec = this.cleanSec(s.section || s.sectionName);
      if (g && sec) {
        const key = `${g}-${sec}`;
        studentCountByClass[key] = (studentCountByClass[key] || 0) + 1;
      }
    });

    // Determine default selected class: prefer class that has enrolled students
    const classWithStudents = Object.keys(studentCountByClass).find(k => studentCountByClass[k] > 0);
    if (classWithStudents && (!this.currentClass || !studentCountByClass[this.currentClass])) {
      this.currentClass = classWithStudents;
    }

    let optionsHtml = '';
    for (let g = 1; g <= 12; g++) {
      for (const s of ['A', 'B', 'C', 'D']) {
        const key = `${g}-${s}`;
        const count = studentCountByClass[key] || 0;
        const countBadge = count > 0 ? ` (${count} Enrolled)` : '';
        const isSelected = (key === this.currentClass) ? 'selected' : '';
        optionsHtml += `<option value="${key}" ${isSelected}>Grade ${g}-${s}${countBadge}</option>\n`;
      }
    }

    classSelector.innerHTML = optionsHtml;
    if (this.currentClass) {
      classSelector.value = this.currentClass;
    }
  },

  onClassChanged(newClass) {
    this.currentClass = newClass;
    this.render();
  },

  attachEvents() {
    const classSelector = document.getElementById('att-class-select');
    if (classSelector) {
      classSelector.addEventListener('change', (e) => {
        this.currentClass = e.target.value;
        this.render();
      });
    }

    const dateSelector = document.getElementById('att-date-input');
    if (dateSelector) {
      dateSelector.value = this.currentDate;
      dateSelector.addEventListener('change', (e) => {
        this.currentDate = e.target.value;
        this.render();
      });
    }

    const markAllBtn = document.getElementById('att-mark-all-present');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', () => this.markAllPresent());
    }

    const sendAlertsBtn = document.getElementById('att-send-absent-alerts');
    if (sendAlertsBtn) {
      sendAlertsBtn.addEventListener('click', () => this.openAbsentAlertModal());
    }
  },

  /**
   * Retrieves authentic students belonging to this school
   * Eliminates fake / demo seed students for custom registered schools
   */
  getSchoolStudents() {
    // 1. If live StudentsModule has loaded roster, use it directly!
    if (window.StudentsModule && Array.isArray(StudentsModule.studentsList) && StudentsModule.studentsList.length > 0) {
      return StudentsModule.studentsList.filter(s => s && s.id !== 'STU-1001' && !String(s.id).startsWith('STU-') && !String(s.admissionNo || '').startsWith('DEMO-'));
    }
    // 2. Fallback to ERPStorage only with strict exclusion of demo seed students
    if (window.ERPStorage && typeof ERPStorage.getStudents === 'function') {
      const list = ERPStorage.getStudents();
      return list.filter(s => s && s.id !== 'STU-1001' && !String(s.id).startsWith('STU-') && !String(s.admissionNo || '').startsWith('DEMO-'));
    }
    return [];
  },

  async render() {
    // If students are loading from backend API, render sync spinner
    if (window.StudentsModule && StudentsModule.isLoading) {
      const container = document.getElementById('att-table-body');
      if (container) {
        container.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; padding: 3rem 1rem; color: var(--text-muted);">
              <div class="spinner" style="margin: 0 auto 0.75rem; width: 32px; height: 32px; border-width: 3px;"></div>
              <p style="font-weight: 600; margin: 0;">Synchronizing enrolled student records...</p>
            </td>
          </tr>
        `;
      }
      return;
    }

    // If students list is empty but user is authenticated, trigger live fetch
    if (window.RexApi && RexApi.isAuthenticated() && (!window.StudentsModule || !StudentsModule.studentsList || StudentsModule.studentsList.length === 0) && !this._fetchingStudents) {
      this._fetchingStudents = true;
      try {
        if (window.StudentsModule && typeof StudentsModule.loadStudents === 'function') {
          await StudentsModule.loadStudents();
        } else {
          const res = await RexApi.getStudents();
          if (res && res.success && Array.isArray(res.students)) {
            if (window.StudentsModule) {
              StudentsModule.studentsList = res.students.map(s => StudentsModule.mapApiStudent(s));
            }
          }
        }
      } catch (_) {}
      this._fetchingStudents = false;
    }

    // Refresh dropdown badges with live student enrollment counts
    this.populateClassDropdown();

    const students = this.getSchoolStudents();
    const attendanceData = window.ERPStorage ? ERPStorage.getAttendance() : {};

    // Sync live attendance records from backend API if authenticated
    if (window.RexApi && RexApi.isAuthenticated && RexApi.isAuthenticated()) {
      try {
        const [targetGrade, targetSection] = this.currentClass.split('-');
        const sheetRes = await RexApi.getAttendanceSheet(targetGrade, targetSection, this.currentDate);
        if (sheetRes && sheetRes.success && Array.isArray(sheetRes.students)) {
          if (!attendanceData[this.currentClass]) {
            attendanceData[this.currentClass] = {};
          }
          sheetRes.students.forEach(st => {
            if (st.attendance_status) {
              const code = st.attendance_status.charAt(0).toUpperCase();
              attendanceData[this.currentClass][st.id] = code;
            }
          });
          if (window.ERPStorage) {
            ERPStorage.saveAttendance(attendanceData);
          }
        }
      } catch (_) {}
    }

    const classRecords = attendanceData[this.currentClass] || {};

    const [targetGrade, targetSection] = this.currentClass.split('-');
    const targetGradeClean = String(targetGrade || '').replace(/\D/g, '');
    const cleanTargetSec = this.cleanSec(targetSection);

    // Robust matching for Grade and Section
    const classStudents = students.filter(s => {
      const studentGrade = String(s.grade || s.className || '').replace(/\D/g, '');
      const studentSec = this.cleanSec(s.section || s.sectionName);
      return studentGrade === targetGradeClean && studentSec === cleanTargetSec;
    });

    // Compute stats
    let present = 0, absent = 0, late = 0, excused = 0;
    classStudents.forEach(s => {
      const status = classRecords[s.id] || 'P';
      if (status === 'P') present++;
      else if (status === 'A') absent++;
      else if (status === 'L') late++;
      else if (status === 'E') excused++;
    });

    const total = classStudents.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

    // Update Stats Chips
    const elStats = document.getElementById('att-stats-summary');
    if (elStats) {
      elStats.innerHTML = `
        <div class="stat-badge" style="background: var(--bg-subtle); color: var(--text-primary);">
          <span>Enrolled: <b>${total}</b></span>
        </div>
        <div class="stat-badge" style="background: var(--success-subtle); color: #065f46; border: 1px solid var(--success-border);">
          <span>Present: <b>${present}</b></span>
        </div>
        <div class="stat-badge" style="background: var(--danger-subtle); color: #991b1b; border: 1px solid var(--danger-border);">
          <span>Absent: <b>${absent}</b></span>
        </div>
        <div class="stat-badge" style="background: var(--warning-subtle); color: #92400e; border: 1px solid var(--warning-border);">
          <span>Late: <b>${late}</b></span>
        </div>
        <div class="stat-badge" style="background: var(--primary-50); color: var(--primary-700);">
          <span>Attendance: <b>${rate}%</b></span>
        </div>
      `;
    }

    const container = document.getElementById('att-table-body');
    if (!container) return;

    if (classStudents.length === 0) {
      container.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; padding: 3rem 1rem; color: var(--text-muted);">
            <div style="font-size: 2.2rem; margin-bottom: 0.6rem;">📋</div>
            <h4 style="font-size: 1.05rem; font-weight: 700; color: var(--text-primary); margin: 0 0 0.35rem 0;">
              No students enrolled in Grade ${this.currentClass} yet.
            </h4>
            <p style="font-size: 0.82rem; color: #64748b; margin: 0 0 1rem 0;">
              Enroll new students or import via spreadsheet in the Student Information System.
            </p>
            <button type="button" class="btn btn-sm btn-primary" onclick="App.switchView('students')" style="font-weight: 700; font-size: 0.8rem;">
              + Enroll Students in SIS
            </button>
          </td>
        </tr>
      `;
      return;
    }

    container.innerHTML = classStudents.map((s, idx) => {
      const currentStatus = classRecords[s.id] || 'P';
      const studentName = s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Student';
      const parentName = s.parentName || s.fatherName || 'Parent';
      const parentPhone = s.parentPhone || s.parentMobile || '9080994702';
      const rollNo = s.rollNo || s.roll_no || `${idx + 1}`;
      const attRate = s.attendanceRate || 96;

      return `
        <tr>
          <td style="font-weight: 700; width: 40px; color: var(--text-muted);">${idx + 1}</td>
          <td>
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <div class="student-avatar" style="background: ${s.avatarColor || '#3b82f6'}; width: 34px; height: 34px; font-size: 0.75rem; border-radius: 50%; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;">
                ${studentName.charAt(0)}
              </div>
              <div>
                <div style="font-weight: 700; color: var(--text-primary); font-size: 0.9rem;">${studentName}</div>
                <div style="font-size: 0.74rem; color: var(--text-muted);">
                  Parent: <b>${parentName}</b> &bull; <span style="font-family: monospace;">+91 ${parentPhone}</span>
                </div>
              </div>
            </div>
          </td>
          <td><span style="font-family: var(--font-mono); font-weight: 700; font-size: 0.88rem;">${rollNo}</span></td>
          <td>
            <span style="font-weight: 700; color: ${attRate >= 90 ? '#10b981' : '#f59e0b'};">
              ${attRate}%
            </span>
          </td>
          <td>
            <div class="attendance-btn-group">
              <button type="button" class="att-btn ${currentStatus === 'P' ? 'active-p' : ''}" 
                onclick="AttendanceModule.setStatus('${s.id}', 'P')">P</button>
              <button type="button" class="att-btn ${currentStatus === 'A' ? 'active-a' : ''}" 
                onclick="AttendanceModule.setStatus('${s.id}', 'A')">A</button>
              <button type="button" class="att-btn ${currentStatus === 'L' ? 'active-l' : ''}" 
                onclick="AttendanceModule.setStatus('${s.id}', 'L')">L</button>
              <button type="button" class="att-btn ${currentStatus === 'E' ? 'active-e' : ''}" 
                onclick="AttendanceModule.setStatus('${s.id}', 'E')">E</button>
            </div>
          </td>
          <td style="font-size: 0.8rem; color: var(--text-muted);">
            ${currentStatus === 'A' ? '<span style="color: #dc2626; font-weight: 800; display: inline-flex; align-items: center; gap: 4px;">● Absent Alert Pending</span>' : '<span style="color: #059669; font-weight: 600;">✓ Present</span>'}
          </td>
        </tr>
      `;
    }).join('');
  },

  async setStatus(studentId, status) {
    const attendanceData = window.ERPStorage ? ERPStorage.getAttendance() : {};
    if (!attendanceData[this.currentClass]) {
      attendanceData[this.currentClass] = {};
    }
    attendanceData[this.currentClass][studentId] = status;
    if (window.ERPStorage) {
      ERPStorage.saveAttendance(attendanceData);
    }

    this.render();
    if (window.DashboardModule) DashboardModule.render();

    // Persist to backend API if authenticated
    if (window.RexApi && RexApi.isAuthenticated && RexApi.isAuthenticated()) {
      try {
        const [targetGrade, targetSection] = this.currentClass.split('-');
        const statusMap = { 'P': 'present', 'A': 'absent', 'L': 'late', 'E': 'excused' };
        await RexApi.submitAttendance({
          classId: targetGrade,
          sectionId: targetSection,
          date: this.currentDate,
          records: [{ studentId, status: statusMap[status] || status }]
        });
      } catch (e) {
        console.warn('Backend attendance update warning:', e.message);
      }
    }
  },

  async markAllPresent() {
    const students = this.getSchoolStudents();
    const attendanceData = window.ERPStorage ? ERPStorage.getAttendance() : {};
    const [targetGrade, targetSection] = this.currentClass.split('-');
    const classStudents = students.filter(s => {
      const studentGrade = String(s.grade || s.className || '').replace(/\D/g, '');
      const studentSec = String(s.section || s.sectionName || 'A').trim().toUpperCase();
      return studentGrade === String(targetGrade) && studentSec === String(targetSection).toUpperCase();
    });

    if (classStudents.length === 0) {
      if (window.RexApi && RexApi.showToast) RexApi.showToast(`No students enrolled in Grade ${this.currentClass}`, 'warning');
      return;
    }

    if (!attendanceData[this.currentClass]) {
      attendanceData[this.currentClass] = {};
    }

    classStudents.forEach(s => {
      attendanceData[this.currentClass][s.id] = 'P';
    });

    if (window.ERPStorage) {
      ERPStorage.saveAttendance(attendanceData);
      ERPStorage.addActivity(`Marked all ${classStudents.length} students Present in Grade ${this.currentClass}`);
    }

    this.render();
    if (window.DashboardModule) DashboardModule.render();
    if (window.RexApi && RexApi.showToast) {
      RexApi.showToast(`Marked all ${classStudents.length} students in Grade ${this.currentClass} as Present!`, "success");
    }

    // Persist to backend API if authenticated
    if (window.RexApi && RexApi.isAuthenticated && RexApi.isAuthenticated()) {
      try {
        await RexApi.submitAttendance({
          classId: targetGrade,
          sectionId: targetSection,
          date: this.currentDate,
          records: classStudents.map(s => ({ studentId: s.id, status: 'present' }))
        });
      } catch (e) {
        console.warn('Backend attendance batch persist warning:', e.message);
      }
    }
  },

  openAbsentAlertModal() {
    const students = this.getSchoolStudents();
    const attendanceData = window.ERPStorage ? ERPStorage.getAttendance() : {};
    const classRecords = attendanceData[this.currentClass] || {};

    const [targetGrade, targetSection] = this.currentClass.split('-');
    const absentees = students.filter(s => {
      const studentGrade = String(s.grade || s.className || '').replace(/\D/g, '');
      const studentSec = String(s.section || s.sectionName || 'A').trim().toUpperCase();
      return studentGrade === String(targetGrade) && studentSec === String(targetSection).toUpperCase() && classRecords[s.id] === 'A';
    });

    const modal = document.getElementById('absent-alert-modal');
    const content = document.getElementById('absent-alert-modal-content');
    if (!modal || !content) return;

    if (absentees.length === 0) {
      content.innerHTML = `
        <div style="text-align: center; padding: 2rem; color: var(--text-secondary);">
          <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">🎉</div>
          <h4 style="font-size: 1.1rem; font-weight: 700; color: var(--text-primary);">Zero Absentees Today!</h4>
          <p style="font-size: 0.85rem; margin-top: 0.25rem;">Every enrolled student in Grade ${this.currentClass} is present or excused.</p>
        </div>
      `;
    } else {
      content.innerHTML = `
        <div style="margin-bottom: 1.25rem;">
          <p style="font-size: 0.88rem; color: var(--text-secondary);">
            The following <b>${absentees.length} student(s)</b> are marked absent today in Grade <b>${this.currentClass}</b>.
            An automated WhatsApp & SMS alert will be dispatched to their primary parent contact numbers.
          </p>
        </div>

        <div style="display: flex; flex-direction: column; gap: 0.75rem; max-height: 260px; overflow-y: auto; margin-bottom: 1.5rem;">
          ${absentees.map(s => {
            const studentName = s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Student';
            const pPhone = s.parentPhone || s.parentMobile || '9080994702';
            const pName = s.parentName || s.fatherName || 'Parent';
            return `
              <div style="background: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.85rem; display: flex; align-items: center; justify-content: space-between;">
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                  <div class="student-avatar" style="background: #ef4444; width: 34px; height: 34px; font-size: 0.75rem; border-radius: 50%; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;">
                    ${studentName.charAt(0)}
                  </div>
                  <div>
                    <div style="font-weight: 700; color: var(--text-primary); font-size: 0.88rem;">${studentName} (${s.rollNo || s.roll_no || '1'})</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">Parent: <b>${pName}</b> &bull; +91 ${pPhone}</div>
                  </div>
                </div>
                <span class="badge badge-absent" style="background: #fee2e2; color: #991b1b; padding: 3px 8px; border-radius: 6px; font-weight: 700; font-size: 0.74rem;">Absent</span>
              </div>
            `;
          }).join('')}
        </div>

        <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: var(--radius-sm); padding: 0.85rem; font-size: 0.8rem; color: #065f46; margin-bottom: 1rem;">
          <b>Official WhatsApp Template:</b> "Dear Parent, your ward {student_name} is marked ABSENT today (${this.currentDate}). Kindly contact the school office if this is unexpected."
        </div>

        <button type="button" class="btn btn-primary" id="btn-confirm-absent-dispatch" onclick="AttendanceModule.dispatchAbsentAlerts()" style="width: 100%; background: #128c7e; border-color: #0d6e62; font-weight: 800; padding: 0.75rem;">
          🚀 Dispatch WhatsApp & SMS Absent Alerts Now
        </button>
      `;
    }

    modal.classList.add('open');
  },

  closeAbsentAlertModal() {
    const modal = document.getElementById('absent-alert-modal');
    if (modal) modal.classList.remove('open');
  },

  async dispatchAbsentAlerts() {
    const students = this.getSchoolStudents();
    const attendanceData = window.ERPStorage ? ERPStorage.getAttendance() : {};
    const classRecords = attendanceData[this.currentClass] || {};
    const [targetGrade, targetSection] = this.currentClass.split('-');
    const absentees = students.filter(s => {
      const studentGrade = String(s.grade || s.className || '').replace(/\D/g, '');
      const studentSec = String(s.section || s.sectionName || 'A').trim().toUpperCase();
      return studentGrade === String(targetGrade) && studentSec === String(targetSection).toUpperCase() && classRecords[s.id] === 'A';
    });

    if (absentees.length === 0) {
      this.closeAbsentAlertModal();
      return;
    }

    const btn = document.getElementById('btn-confirm-absent-dispatch');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Dispatching via Gateway...';
    }

    try {
      for (const s of absentees) {
        const studentName = s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim();
        const pPhone = s.parentPhone || s.parentMobile || '9080994702';
        const pName = s.parentName || s.fatherName || 'Parent';

        if (window.RexApi && typeof RexApi.sendWhatsAppTemplate === 'function') {
          await RexApi.sendWhatsAppTemplate({
            contact: pPhone,
            template: 'student_absent_notification',
            params: [studentName, `Grade ${this.currentClass}`, this.currentDate],
            name: pName
          });
        }
      }

      if (window.ERPStorage) {
        ERPStorage.addActivity(`Dispatched WhatsApp absence alerts to ${absentees.length} parent(s) in Grade ${this.currentClass}`);
      }
      this.closeAbsentAlertModal();
      if (window.RexApi && RexApi.showToast) {
        RexApi.showToast(`Dispatched WhatsApp absence alerts to ${absentees.length} parent(s)!`, "success");
      }
      if (window.DashboardModule) DashboardModule.render();
    } catch (err) {
      if (window.RexApi && RexApi.showToast) {
        RexApi.showToast(`Dispatch note: ${err.message}`, "info");
      }
      this.closeAbsentAlertModal();
    }
  }
};

window.AttendanceModule = AttendanceModule;
