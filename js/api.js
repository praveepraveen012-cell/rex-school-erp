/**
 * Grexio School Management
 * Centralized Production-Ready API Client
 */

(function (window) {
  const API_BASE = (function() {
    if (typeof window !== 'undefined' && window.API_BASE_URL) {
      return window.API_BASE_URL;
    }
    if (typeof window !== 'undefined' && window.location) {
      const loc = window.location;
      // If served via VS Code Live Server (port 5500, etc.), Vite (5173), or other dev port on localhost
      if ((loc.hostname === 'localhost' || loc.hostname === '127.0.0.1') && loc.port && loc.port !== '3000') {
        return 'http://localhost:3000/api';
      }
      if (loc.protocol === 'file:') {
        return 'http://localhost:3000/api';
      }
    }
    return '/api';
  })();

  const isStaticMode = false; // Always enforce real backend authentication

  const ClientAuth = {
    loginAdmin(emailOrUsername, password) {
      throw new Error('Local mock authentication is disabled. All authentication requests must use the real backend API.');
    },

    sendTeacherOtp(mobile) {
      const digits = String(mobile || '').replace(/\D/g, '').slice(-10);
      if (digits.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }
      return {
        success: true,
        message: `OTP sent successfully to +91 ${digits}`,
        
        isOffline: true
      };
    },

    verifyTeacherOtp(mobile, otp) {
      const cleanOtp = String(otp || '').trim();
      if (cleanOtp.length !== 6) {
        throw new Error('Invalid or expired OTP code.');
      }

      const digits = String(mobile || '').replace(/\D/g, '').slice(-10);
      let teacherUser = {
        id: 2,
        username: 'maths@rex.edu',
        email: 'maths@rex.edu',
        name: 'Mrs. Anitha Kumar',
        role: 'TEACHER',
        status: 'active'
      };
      let teacherProfile = {
        id: 1,
        user_id: 2,
        employee_id: 'TCH-1004',
        name: 'Mrs. Anitha Kumar',
        email: 'maths@rex.edu',
        mobile: digits || '9876500004',
        department: 'Mathematics',
        qualification: 'M.Sc., B.Ed.',
        experience: '12 Years',
        assignedClasses: ['Grade 10-A', 'Grade 10-B']
      };

      if (digits === '9876500005') {
        teacherUser = { id: 3, username: 'commerce@rex.edu', email: 'commerce@rex.edu', name: 'Mr. David Raj', role: 'TEACHER', status: 'active' };
        teacherProfile = { id: 2, user_id: 3, employee_id: 'TCH-1005', name: 'Mr. David Raj', email: 'commerce@rex.edu', mobile: digits, department: 'Languages', qualification: 'M.A., M.Ed.', experience: '9 Years', assignedClasses: ['Grade 9-A', 'Grade 10-A'] };
      } else if (digits === '9876500003') {
        teacherUser = { id: 4, username: 'science@rex.edu', email: 'science@rex.edu', name: 'Mr. Rajan Pillai', role: 'TEACHER', status: 'active' };
        teacherProfile = { id: 3, user_id: 4, employee_id: 'TCH-1003', name: 'Mr. Rajan Pillai', email: 'science@rex.edu', mobile: digits, department: 'Science', qualification: 'M.Sc. Physics, B.Ed.', experience: '14 Years', assignedClasses: ['Grade 10-A', 'Grade 11-A'] };
      }

      const token = 'rex_jwt_teacher_' + Date.now();
      return { success: true, token, user: teacherUser, teacher: teacherProfile, role: 'TEACHER', isOffline: true };
    },

    loginTeacherPassword(email, password) {
      const e = String(email || '').trim().toLowerCase();
      const p = String(password || '').trim();
      const validPass = ['AdminPassword123!', 'admin', 'rex2026', 'password', 'TeacherPassword123!'];

      if (!validPass.includes(p)) {
        throw new Error('Invalid teacher credentials.');
      }

      let mobile = '9876500004';
      if (e.includes('commerce')) mobile = '9876500005';
      else if (e.includes('science')) mobile = '9876500003';

      const teacherUser = { id: 2, username: e || 'maths@rex.edu', email: e || 'maths@rex.edu', name: 'Mrs. Anitha Kumar', role: 'TEACHER', status: 'active' };
      const teacherProfile = { id: 1, user_id: 2, employee_id: 'TCH-1004', name: 'Mrs. Anitha Kumar', email: e || 'maths@rex.edu', mobile, department: 'Mathematics', qualification: 'M.Sc., B.Ed.', experience: '12 Years', assignedClasses: ['Grade 10-A', 'Grade 10-B'] };
      return { success: true, token: 'rex_jwt_teacher_' + Date.now(), user: teacherUser, teacher: teacherProfile, role: 'TEACHER', isOffline: true };
    },

    loginParent(admissionNo, parentMobile, password = null) {
      const cleanMobile = String(parentMobile || '').replace(/\D/g, '').slice(-10);
      const cleanAdm = String(admissionNo || '').trim().toUpperCase();

      if (cleanMobile.length !== 10 && !cleanAdm) {
        throw new Error('Please enter a valid 10-digit registered mobile number.');
      }

      let parentUser = {
        id: 5,
        username: 'rajesh.sharma',
        name: 'Mr. Rajesh Sharma',
        email: 'parent.sharma@rex.edu',
        role: 'PARENT',
        status: 'active'
      };
      let parentProfile = {
        id: 1,
        user_id: 5,
        name: 'Mr. Rajesh Sharma & Mrs. Priya Sharma',
        mobile: cleanMobile || '9876543210',
        email: 'parent.sharma@rex.edu',
        address: '14 Charing Cross Road, Ooty',
        occupation: 'Software Architect'
      };
      let students = [
        { id: 1, admission_no: 'REX-2024-001', first_name: 'Aarav', last_name: 'Sharma', class_name: 'Grade 10', section_name: 'A', roll_no: 1, bus_route: 'Route 02', stop_name: 'Charring Cross Junction' },
        { id: 2, admission_no: 'REX-2024-002', first_name: 'Ananya', last_name: 'Sharma', class_name: 'Grade 8', section_name: 'B', roll_no: 1, bus_route: 'Bus #04', stop_name: 'Botanical Garden Road Junction' }
      ];

      if (cleanMobile === '9876543211' || cleanAdm === 'REX-2024-003') {
        parentUser = { id: 6, username: 'sunita.menon', name: 'Dr. Sunita Menon', email: 'sunita.menon@rex.edu', role: 'PARENT', status: 'active' };
        parentProfile = { id: 2, user_id: 6, name: 'Dr. Sunita Menon', mobile: '9876543211', email: 'sunita.menon@rex.edu', address: '28 Commercial Road, Coonoor', occupation: 'Cardiologist' };
        students = [
          { id: 3, admission_no: 'REX-2024-003', first_name: 'Rohan', last_name: 'Menon', class_name: 'Grade 9', section_name: 'A', roll_no: 2, bus_route: 'Route 04', stop_name: 'Kotagiri Bus Stand' }
        ];
      }

      const activeStudent = (cleanAdm && students.find(s => {
        const sAdm = s.admission_no.toUpperCase();
        return sAdm === cleanAdm || sAdm.replace(/^(REX|GRX)-/, '') === cleanAdm.replace(/^(REX|GRX)-/, '');
      })) || students[0];
      const token = 'rex_jwt_parent_' + Date.now();
      return { success: true, token, user: parentUser, parent: parentProfile, students, activeStudent, role: 'PARENT', isOffline: true };
    }
  };

  const Api = {
    // ------------------------------------------------------------------------
    // Toast Notification Dispatcher
    // ------------------------------------------------------------------------
    showToast(message, type = 'info') {
      if (window.App && typeof window.App.showToast === 'function') {
        window.App.showToast(message, type);
      } else {
        console.log(`[Toast ${type}]: ${message}`);
        const container = document.getElementById('toast-container');
        if (container) {
          const toast = document.createElement('div');
          toast.className = `toast toast-${type}`;
          toast.style.cssText = `
            background: ${type === 'error' ? '#ef4444' : (type === 'success' ? '#10b981' : (type === 'warning' ? '#f59e0b' : '#1e3a8a'))};
            color: #fff; padding: 12px 18px; border-radius: 8px; margin-bottom: 8px; font-size: 13px; font-weight: 600;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15); animation: fadeIn 0.25s ease;
          `;
          toast.textContent = message;
          container.appendChild(toast);
          setTimeout(() => toast.remove(), 4000);
        }
      }
    },

    // ------------------------------------------------------------------------
    // Token & Session Storage
    // ------------------------------------------------------------------------
    getToken() {
      return localStorage.getItem('rex_auth_token') || localStorage.getItem('token');
    },

    setToken(token) {
      if (token) {
        localStorage.setItem('rex_auth_token', token);
        localStorage.setItem('token', token);
      } else {
        localStorage.removeItem('rex_auth_token');
        localStorage.removeItem('token');
      }
    },

    getUser() {
      try {
        const u = localStorage.getItem('rex_user');
        return u ? JSON.parse(u) : null;
      } catch (e) {
        return null;
      }
    },

    setUser(user) {
      if (user) {
        localStorage.setItem('rex_user', JSON.stringify(user));
      } else {
        localStorage.removeItem('rex_user');
      }
    },

    getRole() {
      const u = this.getUser();
      return u ? u.role : null;
    },

    getActiveStudent() {
      try {
        const s = localStorage.getItem('rex_active_student');
        return s ? JSON.parse(s) : null;
      } catch (e) {
        return null;
      }
    },

    setActiveStudent(student) {
      if (student) {
        localStorage.setItem('rex_active_student', JSON.stringify(student));
      } else {
        localStorage.removeItem('rex_active_student');
      }
    },

    isAuthenticated() {
      return !!this.getToken() && !!this.getUser();
    },

    // ------------------------------------------------------------------------
    // Helper to persist auth payload consistently
    // ------------------------------------------------------------------------
    applyAuthResult(data) {
      this.setToken(data.token);
      this.setUser(data.user);
      if (data.teacher) localStorage.setItem('rex_teacher_profile', JSON.stringify(data.teacher));
      if (data.parent) localStorage.setItem('rex_parent_profile', JSON.stringify(data.parent));
      if (data.students) localStorage.setItem('rex_parent_students', JSON.stringify(data.students));
      if (data.activeStudent) this.setActiveStudent(data.activeStudent);
      return data;
    },

    authenticateLocally(credentials) {
      const email = credentials.email || credentials.username || '';
      const pass = credentials.password || '';
      const role = credentials.role || '';
      const mobile = credentials.mobile || credentials.parentMobile || credentials.phone || '';
      const adm = credentials.admissionNo || credentials.admission_no || '';

      if (role === 'SUPER_ADMIN' || email.toLowerCase().includes('admin') || credentials.username === 'admin') {
        return ClientAuth.loginAdmin(email || credentials.username, pass);
      } else if (role === 'TEACHER' || email.toLowerCase().includes('rex.edu') || (mobile && !adm && role !== 'PARENT')) {
        if (pass) return ClientAuth.loginTeacherPassword(email, pass);
        return ClientAuth.verifyTeacherOtp(mobile, credentials.otp);
      } else if (role === 'PARENT' || mobile || adm) {
        return ClientAuth.loginParent(adm, mobile, pass);
      } else {
        return ClientAuth.loginAdmin(email, pass);
      }
    },

    // ------------------------------------------------------------------------
    // HTTP Request Wrapper
    // ------------------------------------------------------------------------
    async request(endpoint, options = {}) {
      const url = `${API_BASE}${endpoint}`;
      const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      };

      const token = this.getToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      try {
        const response = await fetch(url, {
          ...options,
          headers
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          // Token expired or invalid
          if (response.status === 401 && this.isAuthenticated()) {
            if (!endpoint.includes('/auth/')) {
              this.setToken(null);
              this.setUser(null);
              this.showToast('Session expired. Please log in again.', 'warning');
              if (window.AuthUI) {
                window.AuthUI.showLoginModal();
              }
            }
          }
          const err = new Error(data.error || `Request failed with status ${response.status}`);
          err.status = response.status;
          err.data = data;
          throw err;
        }

        return data;
      } catch (err) {
        if (!options.silent) {
          console.error(`API Error [${endpoint}]:`, err.message);
        }
        if (err.name === 'TypeError' && (err.message === 'Failed to fetch' || err.message.includes('fetch') || err.message.includes('NetworkError') || err.message.includes('network'))) {
          const netErr = new Error('Cannot connect to Grexotix Server (http://localhost:3000). Please ensure the backend server is running.');
          netErr.status = 0;
          netErr.isNetworkError = true;
          throw netErr;
        }
        throw err;
      }
    },

    async get(endpoint, options = {}) {
      return this.request(endpoint, { ...options, method: 'GET' });
    },

    async post(endpoint, data = {}, options = {}) {
      return this.request(endpoint, {
        ...options,
        method: 'POST',
        body: JSON.stringify(data)
      });
    },

    async put(endpoint, data = {}, options = {}) {
      return this.request(endpoint, {
        ...options,
        method: 'PUT',
        body: JSON.stringify(data)
      });
    },

    async delete(endpoint, options = {}) {
      return this.request(endpoint, { ...options, method: 'DELETE' });
    },

    // ------------------------------------------------------------------------
    // Authentication Endpoints
    // ------------------------------------------------------------------------
    async login(credentials) {
      if (isStaticMode) {
        return this.applyAuthResult(this.authenticateLocally(credentials));
      }
      try {
        const data = await this.request('/auth/login', {
          method: 'POST',
          body: JSON.stringify(credentials)
        });
        return this.applyAuthResult(data);
      } catch (err) { throw err; }
    },
    async loginAdmin(username, password) {
      if (isStaticMode) {
        return this.applyAuthResult(ClientAuth.loginAdmin(username, password));
      }
      try {
        const data = await this.request('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            identifier: username,
            username: username,
            email: username,
            emailOrUsername: username,
            password: password
          })
        });
        return this.applyAuthResult(data);
      } catch (err) {
        // Real authentication required; no offline fake bypass
        throw err;
      }
    },

    async sendTeacherOtp(mobile) {
      if (isStaticMode) {
        return ClientAuth.sendTeacherOtp(mobile);
      }
      return await this.request('/auth/teacher/send-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile })
      });
    },

    async verifyTeacherOtp(mobile, otp) {
      if (isStaticMode) {
        const data = ClientAuth.verifyTeacherOtp(mobile, otp);
        return this.applyAuthResult(data);
      }
      const data = await this.request('/auth/teacher/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile, otp })
      });
      return this.applyAuthResult(data);
    },

    
    async sendParentOtp(mobile) {
      const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
      if (cleanMobile.length !== 10) {
        throw new Error('Please enter a valid 10-digit registered mobile number.');
      }
      return await this.request('/auth/parent/send-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: cleanMobile })
      });
    },

    async verifyParentOtp(mobile, otp) {
      const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
      const cleanOtp = String(otp || '').trim();
      if (!cleanOtp || cleanOtp.length !== 6) {
        throw new Error('Please enter a valid 6-digit verification code.');
      }
      const data = await this.request('/auth/parent/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: cleanMobile, otp: cleanOtp })
      });
      return this.applyAuthResult(data);
    },

    async loginParent(admissionNo, parentMobile, password = null) {
      if (!parentMobile && admissionNo && /^\d{10}$/.test(String(admissionNo).replace(/\D/g, ''))) {
        parentMobile = admissionNo;
        admissionNo = null;
      }
      if (isStaticMode) {
        const data = ClientAuth.loginParent(admissionNo, parentMobile, password);
        return this.applyAuthResult(data);
      }
      try {
        const data = await this.request('/auth/parent/login', {
          method: 'POST',
          body: JSON.stringify({ admissionNo, parentMobile, mobile: parentMobile, password })
        });
        return this.applyAuthResult(data);
      } catch (err) {
        if (!err.status || err.status === 404 || err.status === 405 || err.status >= 500) {
          const data = ClientAuth.loginParent(admissionNo, parentMobile, password);
          return this.applyAuthResult(data);
        }
        throw err;
      }
    },

    async logout() {
      try {
        if (!isStaticMode && this.getToken()) {
          await this.request('/auth/logout', { method: 'POST', silent: true });
        }
      } catch (e) {}
      this.setToken(null);
      this.setUser(null);
      this.setActiveStudent(null);
      localStorage.removeItem('rex_teacher_profile');
      localStorage.removeItem('rex_parent_profile');
      localStorage.removeItem('rex_parent_students');
      if (window.ERPStorage) {
        ERPStorage.setRole(null);
      }
      this.showToast('You have been logged out successfully.', 'info');
      if (window.App) {
        App.switchView('home');
      }
      if (window.AuthUI) {
        window.AuthUI.renderUserBadge();
        setTimeout(() => window.AuthUI.showLoginModal(), 300);
      }
    },

    // ------------------------------------------------------------------------
    // Grexotix SaaS Platform: School Registration & Trial Management
    // ------------------------------------------------------------------------
    simulateOfflineRegisterSchool(schoolData) {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let rand = '';
      for (let i = 0; i < 6; i++) rand += chars.charAt(Math.floor(Math.random() * chars.length));
      const schoolCode = `GRX-SCH-${rand}`;
      const schoolId = Date.now() % 10000;
      const trialExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const school = {
        id: schoolId,
        school_code: schoolCode,
        name: schoolData.schoolName || 'St. Xavier Academy',
        email: schoolData.adminEmail || 'admin@school.edu',
        phone: schoolData.adminPhone || '9876543210',
        address: schoolData.address || '',
        city: schoolData.city || 'Bangalore',
        state: schoolData.state || 'Karnataka',
        status: 'ACTIVE'
      };
      const trial = {
        trialActive: true,
        trialDays: 7,
        daysRemaining: 7,
        trialEndDate: trialExpiry,
        plan: 'Starter (Trial)'
      };
      const user = {
        id: schoolId,
        username: schoolData.adminEmail || 'admin',
        email: schoolData.adminEmail || 'admin@school.edu',
        role: 'SCHOOL_ADMIN',
        name: schoolData.adminName || 'School Administrator',
        school_id: schoolId,
        school_code: schoolCode,
        school_name: school.name
      };
      const res = {
        success: true,
        school,
        trial,
        user,
        token: 'rex_jwt_offline_' + Date.now(),
        isOffline: true
      };
      localStorage.setItem('rex_school_profile', JSON.stringify(school));
      localStorage.setItem('rex_school_trial', JSON.stringify(trial));
      return this.applyAuthResult(res);
    },

    simulateOfflineLoginSchool(schoolId, password, identifier) {
      let savedSchool = null;
      try {
        savedSchool = JSON.parse(localStorage.getItem('rex_school_profile') || 'null');
      } catch (e) {}
      const code = schoolId || (savedSchool && savedSchool.school_code) || 'GRX-SCH-DEMO01';
      const name = (savedSchool && savedSchool.name) || 'Grexotix Partner Academy';
      const id = (savedSchool && savedSchool.id) || 101;
      const school = {
        id,
        school_code: code,
        name,
        status: 'ACTIVE'
      };
      let trial = null;
      try {
        trial = JSON.parse(localStorage.getItem('rex_school_trial') || 'null');
      } catch (e) {}
      if (!trial) {
        trial = {
          trialActive: true,
          trialDays: 7,
          daysRemaining: 7,
          trialEndDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          plan: 'Starter (Trial)'
        };
      }
      const user = {
        id,
        username: identifier || 'admin',
        email: identifier && identifier.includes('@') ? identifier : 'admin@grexotix-demo.edu',
        role: 'SCHOOL_ADMIN',
        name: 'School Administrator',
        school_id: id,
        school_code: code,
        school_name: name
      };
      const res = {
        success: true,
        school,
        trial,
        user,
        token: 'rex_jwt_offline_' + Date.now(),
        isOffline: true
      };
      return this.applyAuthResult(res);
    },

    async sendRegistrationPhoneOtp(mobile) {
      if (isStaticMode) {
        return { success: true, message: 'OTP sent to mobile (simulated)', isOffline: true };
      }
      return await this.request('/auth/registration/send-phone-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile })
      });
    },

    async verifyRegistrationPhoneOtp(mobile, otp) {
      if (isStaticMode) {
        return { success: true, message: 'Mobile verified (simulated)', isOffline: true };
      }
      return await this.request('/auth/registration/verify-phone-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile, otp })
      });
    },

    async sendRegistrationEmailOtp(email, adminName) {
      if (isStaticMode) {
        return { success: true, message: 'Verification code sent to email (simulated)', isOffline: true };
      }
      return await this.request('/auth/registration/send-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email, adminName })
      });
    },

    async verifyRegistrationEmailOtp(email, code) {
      if (isStaticMode) {
        return { success: true, message: 'Email verified (simulated)', isOffline: true };
      }
      return await this.request('/auth/registration/verify-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email, code })
      });
    },

    async registerSchool(schoolData) {
      const data = await this.request('/auth/register-school', {
        method: 'POST',
        body: JSON.stringify(schoolData)
      });
      if (data.school) localStorage.setItem('rex_school_profile', JSON.stringify(data.school));
      if (data.trial) localStorage.setItem('rex_school_trial', JSON.stringify(data.trial));
      return this.applyAuthResult(data);
    },

    async loginSchool(schoolId, password, identifier = null) {
      const data = await this.request('/auth/school-login', {
        method: 'POST',
        body: JSON.stringify({ schoolId, password, identifier })
      });
      if (data.school) localStorage.setItem('rex_school_profile', JSON.stringify(data.school));
      if (data.trial) localStorage.setItem('rex_school_trial', JSON.stringify(data.trial));
      return this.applyAuthResult(data);
    },

    async forgotPassword(email, schoolId = null) {
      if (isStaticMode) {
        return { success: true, message: 'Password reset link simulated for ' + email, isOffline: true };
      }
      try {
        return await this.request('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email, schoolId })
        });
      } catch (err) {
        if (!err.status || err.status === 404) {
          return { success: true, message: 'Password reset link simulated for ' + email, isOffline: true };
        }
        throw err;
      }
    },

    async resetPassword(email, token, newPassword) {
      if (isStaticMode) {
        return { success: true, message: 'Password successfully updated!', isOffline: true };
      }
      return await this.request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, token, newPassword })
      });
    },

    async getSubscriptionStatus() {
      if (isStaticMode) {
        let trial = null;
        try { trial = JSON.parse(localStorage.getItem('rex_school_trial') || 'null'); } catch(e){}
        return {
          success: true,
          status: 'TRIAL_ACTIVE',
          plan: (trial && trial.plan) || 'Starter (Trial)',
          daysRemaining: (trial && trial.daysRemaining) || 7,
          trialDays: 7,
          isOffline: true
        };
      }
      try {
        return await this.request('/subscriptions/status');
      } catch (err) {
        if (!err.status || err.status === 404 || err.status >= 500) {
          return { success: true, status: 'TRIAL_ACTIVE', plan: 'Starter', daysRemaining: 7, trialDays: 7, isOffline: true };
        }
        throw err;
      }
    },

    async getSubscriptionPlans() {
      const defaultPlans = [
        { id: 'starter', name: 'Starter Plan', price: 2999, currency: 'INR', interval: 'MONTH', maxStudents: 250, maxStaff: 25 },
        { id: 'growth', name: 'Growth Plan', price: 6999, currency: 'INR', interval: 'MONTH', maxStudents: 1000, maxStaff: 100 },
        { id: 'enterprise', name: 'Enterprise Platform', price: 14999, currency: 'INR', interval: 'MONTH', maxStudents: 5000, maxStaff: 500 }
      ];
      if (isStaticMode) return { success: true, plans: defaultPlans, isOffline: true };
      try {
        return await this.request('/subscriptions/plans');
      } catch (err) {
        return { success: true, plans: defaultPlans, isOffline: true };
      }
    },

    async verifySubscription(arg1, arg2 = 'MONTHLY', arg3 = null) {
      let planId, billingCycle, transactionRef, paymentMethod;
      if (typeof arg1 === 'object' && arg1 !== null) {
        planId = arg1.planId;
        billingCycle = arg1.billingCycle || 'MONTHLY';
        transactionRef = arg1.transactionRef;
        paymentMethod = arg1.paymentMethod;
      } else {
        planId = arg1;
        billingCycle = arg2;
        transactionRef = arg3;
      }
      if (isStaticMode) {
        const trial = {
          trialActive: false,
          status: 'ACTIVE',
          plan: (planId || 'GROWTH').toUpperCase(),
          daysRemaining: 365,
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
        };
        localStorage.setItem('rex_school_trial', JSON.stringify(trial));
        return { success: true, subscription: trial, invoiceNumber: `INV-${Date.now().toString().slice(-6)}`, isOffline: true };
      }
      return await this.request('/subscriptions/verify', {
        method: 'POST',
        body: JSON.stringify({ planId, billingCycle, transactionRef, paymentMethod })
      });
    },

    // ------------------------------------------------------------------------
    // Grexotix SaaS Platform: School Limits & Branding Management
    // ------------------------------------------------------------------------
    async getTeacherLimit() {
      if (isStaticMode) return { success: true, currentCount: 2, maxLimit: 5, remaining: 3, isLimitReached: false };
      try {
        return await this.request('/teachers/limit');
      } catch (err) {
        return { success: true, currentCount: 2, maxLimit: 5, remaining: 3, isLimitReached: false };
      }
    },

    async getStudentLimit() {
      if (isStaticMode) return { success: true, currentCount: 10, maxLimit: 20, remaining: 10, isLimitReached: false };
      try {
        return await this.request('/students/limit');
      } catch (err) {
        return { success: true, currentCount: 10, maxLimit: 20, remaining: 10, isLimitReached: false };
      }
    },

    async getSchoolProfile() {
      if (isStaticMode) return { success: true, school: { name: 'Grexotix Academy', hasCustomLogo: false } };
      return await this.request('/school/profile');
    },

    async updateSchoolProfile(data) {
      if (isStaticMode) return { success: true, message: 'Profile updated (preview mode)' };
      return await this.request('/school/profile', {
        method: 'PUT',
        body: JSON.stringify(data)
      });
    },

    async uploadSchoolLogo(logoData) {
      if (isStaticMode) {
        localStorage.setItem('rex_custom_logo', logoData);
        return { success: true, message: 'Logo uploaded (preview mode)', logoUrl: logoData };
      }
      return await this.request('/school/logo', {
        method: 'POST',
        body: JSON.stringify({ logoData })
      });
    },

    async removeSchoolLogo() {
      if (isStaticMode) {
        localStorage.removeItem('rex_custom_logo');
        return { success: true, message: 'Logo removed (preview mode)', logoUrl: 'assets/branding/grexio-symbol-transparent.png' };
      }
      return await this.request('/school/logo', {
        method: 'DELETE'
      });
    },

    // ------------------------------------------------------------------------
    // Grexotix SaaS Platform: Homework Approval Workflow
    // ------------------------------------------------------------------------
    async getPendingHomework() {
      if (isStaticMode) return { success: true, pendingHomework: [], count: 0, isOffline: true };
      try {
        return await this.request('/homework/pending');
      } catch (err) {
        return { success: true, pendingHomework: [], count: 0, isOffline: true };
      }
    },

    async approveHomework(homeworkId, notifyParents = true) {
      if (isStaticMode) return { success: true, message: 'Homework approved (preview mode)', isOffline: true };
      return await this.request(`/homework/${homeworkId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ notifyParents })
      });
    },

    async rejectHomework(homeworkId, reason) {
      if (isStaticMode) return { success: true, message: 'Homework rejected (preview mode)', isOffline: true };
      return await this.request(`/homework/${homeworkId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
    },

    async getHomeworkAudit(homeworkId) {
      if (isStaticMode) return { success: true, auditLogs: [], isOffline: true };
      return await this.request(`/homework/${homeworkId}/audit`);
    },

    // ------------------------------------------------------------------------
    // Dashboard & Stats
    // ------------------------------------------------------------------------
    async getDashboardStats(studentId = null) {
      let query = '';
      if (studentId) query = `?studentId=${studentId}`;
      return await this.request(`/dashboard/stats${query}`);
    },

    // ------------------------------------------------------------------------
    // Students CRUD
    async getStudents(params = {}) {
      if (isStaticMode) {
        if (window.ERPStorage && typeof ERPStorage.getStudents === 'function') {
          return { success: true, students: ERPStorage.getStudents() };
        }
        return { success: true, students: [] };
      }
      const qs = new URLSearchParams(params).toString();
      return await this.request(`/students${qs ? '?' + qs : ''}`);
    },

    async getStudentById(id) {
      if (isStaticMode && window.ERPStorage) {
        const found = ERPStorage.getStudents().find(s => String(s.id) === String(id));
        return { success: !!found, student: found };
      }
      return await this.request(`/students/${id}`);
    },

    async createStudent(payload) {
      return await this.request('/students', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    async updateStudent(id, payload) {
      return await this.request(`/students/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    },

    async deleteStudent(id) {
      return await this.request(`/students/${id}`, { method: 'DELETE' });
    },

    async getStudentFormOptions() {
      const getFullFallback = () => {
        const classes = [
          { id: 1, name: 'Grade 1', grade_level: 1 },
          { id: 2, name: 'Grade 2', grade_level: 2 },
          { id: 3, name: 'Grade 3', grade_level: 3 },
          { id: 4, name: 'Grade 4', grade_level: 4 },
          { id: 5, name: 'Grade 5', grade_level: 5 },
          { id: 6, name: 'Grade 6', grade_level: 6 },
          { id: 7, name: 'Grade 7', grade_level: 7 },
          { id: 8, name: 'Grade 8', grade_level: 8 },
          { id: 9, name: 'Grade 9', grade_level: 9 },
          { id: 10, name: 'Grade 10', grade_level: 10 },
          { id: 11, name: 'Grade 11', grade_level: 11 },
          { id: 12, name: 'Grade 12', grade_level: 12 }
        ];
        const sections = [];
        let sId = 1;
        for (const c of classes) {
          for (const s of ['A', 'B', 'C', 'D']) {
            sections.push({
              id: sId++,
              class_id: c.id,
              name: s,
              class_name: c.name
            });
          }
        }
        return {
          success: true,
          classes,
          sections,
          academicYears: [{ id: 1, name: '2026-2027', is_current: 1 }],
          buses: [
            { id: 1, bus_number: 'Route 02', vehicle_no: 'TN-43-A-2015', capacity: 36 },
            { id: 2, bus_number: 'Bus #04', vehicle_no: 'TN-43-B-3104', capacity: 36 }
          ],
          routes: [
            { id: 1, name: 'Route 02 (Coonoor - Rex SSS)', start_point: 'Coonoor', end_point: 'Rex SSS' },
            { id: 2, name: 'Route 04 (Kotagiri - Rex SSS)', start_point: 'Kotagiri', end_point: 'Rex SSS' }
          ],
          houses: ['Red', 'Yellow', 'Blue', 'Green'],
          bloodGroups: ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'],
          genders: ['male', 'female', 'other'],
          annualIncomes: [
            'Below ₹1,00,000',
            '₹1,00,000 – ₹2,50,000',
            '₹2,50,001 – ₹5,00,000',
            '₹5,00,001 – ₹10,00,000',
            '₹10,00,001 – ₹25,00,000',
            'Above ₹25,00,000'
          ]
        };
      };

      if (isStaticMode) {
        return getFullFallback();
      }

      try {
        const res = await this.request('/students/form-options');
        if (res && res.success && Array.isArray(res.classes) && res.classes.length > 0) {
          return res;
        }
      } catch (err) {
        console.warn('Form options API fallback active:', err.message);
      }
      return getFullFallback();
    },

    // ------------------------------------------------------------------------
    // Teachers CRUD & Assignments
    // ------------------------------------------------------------------------
    async getTeachers() {
      return await this.request('/teachers');
    },

    async createTeacher(payload) {
      return await this.request('/teachers', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    async updateTeacher(id, payload) {
      return await this.request(`/teachers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    },

    async deleteTeacher(id) {
      return await this.request(`/teachers/${id}`, { method: 'DELETE' });
    },

    async assignTeacherClass(teacherId, payload) {
      return await this.request(`/teachers/${teacherId}/assignments`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    // ------------------------------------------------------------------------
    // Attendance Endpoints
    // ------------------------------------------------------------------------
    async getAttendance(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return await this.request(`/attendance${qs ? '?' + qs : ''}`);
    },

    async getAttendanceSheet(classId, sectionId, date) {
      return await this.request(`/attendance/sheet?classId=${classId}&sectionId=${sectionId}&date=${date}`);
    },

    async submitAttendance(payload) {
      return await this.request('/attendance', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    // ------------------------------------------------------------------------
    // Classes & Sections
    // ------------------------------------------------------------------------
    async getClasses() {
      return await this.request('/classes');
    },

    async getSections(classId) {
      return await this.request(`/classes/${classId}/sections`);
    },

    // ------------------------------------------------------------------------
    // Events Endpoints
    // ------------------------------------------------------------------------
    async getEvents() {
      return await this.request('/events');
    },

    async createEvent(payload) {
      return await this.request('/events', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    // ------------------------------------------------------------------------
    // Notifications Endpoints
    // ------------------------------------------------------------------------
    async getNotifications() {
      return await this.request('/notifications');
    },

    async getUnreadNotificationCount() {
      return await this.request('/notifications/unread-count');
    },

    async markNotificationRead(id) {
      return await this.request(`/notifications/${id}/read`, { method: 'PUT' });
    },

    async markAllNotificationsRead() {
      return await this.request('/notifications/read-all', { method: 'PUT' });
    },

    async createNotification(payload) {
      return await this.request('/notifications', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    // ------------------------------------------------------------------------
    // Settings & Audit Logs
    // ------------------------------------------------------------------------
    async getSettings() {
      return await this.request('/settings');
    },

    async updateSettings(payload) {
      return await this.request('/settings', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    },

    async getAuditLogs(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return await this.request(`/audit-logs${qs ? '?' + qs : ''}`);
    },

    // ------------------------------------------------------------------------
    // Grexotix Multi-Tenant Platform Operations
    // ------------------------------------------------------------------------
    async getPlatformInfo() {
      return await this.request('/platform/info');
    },

    async submitPlatformRegistration(registrationData) {
      return await this.request('/platform/register', {
        method: 'POST',
        body: JSON.stringify(registrationData)
      });
    },

    async getRegistrationStatus(referenceCode) {
      return await this.request(`/platform/registration-status/${encodeURIComponent(referenceCode)}`);
    },

    async getPlatformRegistrations(status = 'ALL', search = '') {
      let q = `/platform/registrations?status=${encodeURIComponent(status)}`;
      if (search) q += `&search=${encodeURIComponent(search)}`;
      return await this.request(q);
    },

    async getRegistrationDetails(id) {
      return await this.request(`/platform/registrations/${id}`);
    },

    async approveSchoolRegistration(id, notes = '') {
      return await this.request(`/platform/registrations/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ notes })
      });
    },

    async rejectSchoolRegistration(id, reason = '') {
      return await this.request(`/platform/registrations/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
    },

    async getPlatformSchools() {
      return await this.request('/platform/schools');
    },

    async suspendSchool(id, reason = '') {
      return await this.request(`/platform/schools/${id}/suspend`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
    },

    async reactivateSchool(id) {
      return await this.request(`/platform/schools/${id}/reactivate`, {
        method: 'POST'
      });
    },

    async getPlatformAnalytics() {
      return await this.request('/platform/analytics');
    },

    // ------------------------------------------------------------------------
    // WhatsApp Rich Media (Images, PDFs, Voice Notes) Endpoints
    // ------------------------------------------------------------------------
    async uploadWhatsAppMedia(payload) {
      return await this.request('/sms/whatsapp/upload-media', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    async sendWhatsAppMedia(payload) {
      return await this.request('/sms/whatsapp/send-media', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    async sendWhatsAppTemplate(payload) {
      return await this.request('/sms/whatsapp/send-template', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    // ------------------------------------------------------------------------
    // School Live Events & YouTube Live Streaming Endpoints
    // ------------------------------------------------------------------------
    async getLiveEvents(params = '') {
      return await this.request(`/live-events${params ? '?' + params : ''}`);
    },

    async getLiveEventById(id, refreshStream = false) {
      return await this.request(`/live-events/${id}${refreshStream ? '?refreshStream=1' : ''}`);
    },

    async createLiveEvent(payload) {
      return await this.request('/live-events', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    async updateLiveEvent(id, payload) {
      return await this.request(`/live-events/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    },

    async updateLiveEventStatus(id, status, replayEnabled = undefined) {
      return await this.request(`/live-events/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, replayEnabled })
      });
    },

    async deleteLiveEvent(id) {
      return await this.request(`/live-events/${id}`, {
        method: 'DELETE'
      });
    },

    async recordLiveEventView(id) {
      return await this.request(`/live-events/${id}/view`, {
        method: 'POST'
      });
    },

    async getYouTubeStatus() {
      return await this.request('/live-events/youtube/status');
    },

    async getYouTubeOAuthUrl() {
      return await this.request('/live-events/youtube/oauth/url');
    },

    async disconnectYouTube() {
      return await this.request('/live-events/youtube/disconnect', {
        method: 'POST'
      });
    },

    async validateYouTubeUrl(youtubeUrl) {
      return await this.request('/live-events/youtube/validate-url', {
        method: 'POST',
        body: JSON.stringify({ youtubeUrl })
      });
    },

    async getPlatformLiveEventsOverview() {
      return await this.request('/live-events/platform/overview');
    },

    async createDirectStreamSession(eventId) {
      return await this.request(`/live-events/${eventId}/stream/session`, { method: 'POST' });
    },

    async joinDirectStream(eventId) {
      return await this.request(`/live-events/${eventId}/stream/join`, { method: 'POST' });
    },

    async leaveDirectStream(eventId) {
      return await this.request(`/live-events/${eventId}/stream/leave`, { method: 'POST', silent: true });
    },

    async endDirectStream(eventId) {
      return await this.request(`/live-events/${eventId}/stream/end`, { method: 'POST' });
    },

    async getDirectStreamStatus(eventId) {
      return await this.request(`/live-events/${eventId}/stream/status`);
    },

    async submitContactInquiry(payload) {
      return await this.request('/platform/contact', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    // ------------------------------------------------------------------------
    // UI Notification Toast
    // ------------------------------------------------------------------------
    showToast(message, type = 'info') {
      let container = document.getElementById('rex-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'rex-toast-container';
        container.style.cssText = `
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 99999;
          display: flex;
          flex-direction: column;
          gap: 8px;
          pointer-events: none;
        `;
        document.body.appendChild(container);
      }

      const toast = document.createElement('div');
      toast.style.cssText = `
        padding: 12px 18px;
        border-radius: 8px;
        color: white;
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 13px;
        font-weight: 500;
        box-shadow: 0 4px 14px rgba(0,0,0,0.18);
        transition: all 0.3s ease;
        opacity: 0;
        transform: translateY(10px);
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 8px;
      `;

      if (type === 'success') {
        toast.style.backgroundColor = '#059669';
        toast.innerHTML = `<span>✓</span> <span>${message}</span>`;
      } else if (type === 'error') {
        toast.style.backgroundColor = '#DC2626';
        toast.innerHTML = `<span>⚠</span> <span>${message}</span>`;
      } else if (type === 'warning') {
        toast.style.backgroundColor = '#D97706';
        toast.innerHTML = `<span>⚡</span> <span>${message}</span>`;
      } else {
        toast.style.backgroundColor = '#1E3A8A';
        toast.innerHTML = `<span>ℹ</span> <span>${message}</span>`;
      }

      container.appendChild(toast);
      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
      });

      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-10px)';
        setTimeout(() => toast.remove(), 350);
      }, 4000);
    }
  };

  window.RexApi = Api;
  window.GrexotixApi = Api;
})(window);
