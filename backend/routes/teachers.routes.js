const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const authenticate = require('../middleware/auth');
const { requireSuperAdmin } = require('../middleware/roles');
const auditService = require('../services/auditService');
const bulkImportService = require('../services/bulkImportService');

router.use(authenticate);

// ----------------------------------------------------------------------------
// GET /api/teachers - List all teachers (Admin) or self (Teacher)
// ----------------------------------------------------------------------------
router.get('/', (req, res) => {
  if (req.user.role === 'PARENT') {
    return res.status(403).json({ success: false, error: 'Access denied: Parents cannot access staff directory.' });
  }

  // If teacher, return only own record
  if (req.user.role === 'TEACHER') {
    if (!req.teacher) {
      return res.status(404).json({ success: false, error: 'Teacher profile not found.' });
    }
    return res.json({ success: true, count: 1, teachers: [req.teacher] });
  }

  // Super Admin view with multi-school tenant isolation
  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  const isPlatformAdmin = req.user.role === 'PLATFORM_ADMIN';

  let sql = `
    SELECT t.*, u.username, u.status as user_status, u.last_login_at
    FROM teachers t
    LEFT JOIN users u ON t.user_id = u.id
  `;
  const params = [];
  if (!isPlatformAdmin) {
    sql += ` WHERE (t.school_id = ? OR u.school_id = ?)`;
    params.push(schoolId, schoolId);
  }
  sql += ` ORDER BY t.name ASC`;
  const teachers = db.query(sql, params);

  // Attach assignments to each teacher
  for (const t of teachers) {
    t.assignments = db.query(
      `SELECT ta.*, c.name as class_name, s.name as section_name, sub.name as subject_name, sub.code as subject_code
       FROM teacher_assignments ta
       JOIN classes c ON ta.class_id = c.id
       JOIN sections s ON ta.section_id = s.id
       JOIN subjects sub ON ta.subject_id = sub.id
       WHERE ta.teacher_id = ?`,
      [t.id]
    );
  }

  return res.json({ success: true, count: teachers.length, teachers });
});

// ----------------------------------------------------------------------------
// GET /api/teachers/:id - Get teacher by ID
// ----------------------------------------------------------------------------
// ----------------------------------------------------------------------------
// BULK TEACHER IMPORT (CSV & Excel) - Module 3
// ----------------------------------------------------------------------------
router.get('/import/template', (req, res) => {
  if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PLATFORM_ADMIN'].includes(req.user.role)) {
    return res.status(403).json({ success: false, error: 'Unauthorized: Admin role required for teacher import.' });
  }
  try {
    const format = (req.query.format || 'csv').toLowerCase();
    const template = bulkImportService.getTeacherTemplate(format);
    res.setHeader('Content-Type', template.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${template.filename}"`);
    return res.send(template.buffer);
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to generate template: ' + err.message });
  }
});

router.post('/import/preview', (req, res) => {
  if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PLATFORM_ADMIN'].includes(req.user.role)) {
    return res.status(403).json({ success: false, error: 'Unauthorized: Admin role required for teacher import.' });
  }
  const { fileData, fileName } = req.body;
  if (!fileData) {
    return res.status(400).json({ success: false, error: 'No file data provided. Please provide fileData (base64 or raw string).' });
  }
  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  try {
    const previewResult = bulkImportService.previewTeacherImport(fileData, fileName || 'teachers_import.csv', schoolId);
    return res.json(previewResult);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

router.post('/import/confirm', (req, res) => {
  if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PLATFORM_ADMIN'].includes(req.user.role)) {
    return res.status(403).json({ success: false, error: 'Unauthorized: Admin role required for teacher import.' });
  }
  const { records } = req.body;
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ success: false, error: 'No records provided for import.' });
  }
  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  try {
    const importResult = bulkImportService.confirmTeacherImport(
      records,
      schoolId,
      req.user.id || req.user.user_id || 1,
      req.user.role
    );
    return res.json(importResult);
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Import failed: ' + err.message });
  }
});

router.get('/:id', (req, res) => {
  if (req.user.role === 'PARENT') {
    return res.status(403).json({ success: false, error: 'Access denied: Parents cannot access staff directory.' });
  }

  const teacherId = parseInt(req.params.id, 10);
  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  const isPlatformAdmin = req.user.role === 'PLATFORM_ADMIN';

  // Teacher isolation: can only view own profile
  if (req.user.role === 'TEACHER' && req.teacher.id !== teacherId) {
    return res.status(403).json({
      success: false,
      error: 'Access denied. You can only view your own teacher profile.'
    });
  }

  const teacher = db.get(
    `SELECT t.*, u.username, u.status as user_status, u.last_login_at
     FROM teachers t
     LEFT JOIN users u ON t.user_id = u.id
     WHERE t.id = ?`,
    [teacherId]
  );

  if (!teacher) {
    return res.status(404).json({ success: false, error: 'Teacher not found.' });
  }

  if (!isPlatformAdmin && req.user.role !== 'TEACHER' && teacher.school_id && teacher.school_id !== schoolId) {
    return res.status(403).json({ success: false, error: 'Unauthorized: Cannot view teacher of another school.' });
  }

  teacher.assignments = db.query(
    `SELECT ta.*, c.name as class_name, s.name as section_name, sub.name as subject_name, sub.code as subject_code
     FROM teacher_assignments ta
     JOIN classes c ON ta.class_id = c.id
     JOIN sections s ON ta.section_id = s.id
     JOIN subjects sub ON ta.subject_id = sub.id
     WHERE ta.teacher_id = ?`,
    [teacher.id]
  );

  return res.json({ success: true, teacher });
});

// ----------------------------------------------------------------------------
// GET /api/teachers/limit - Check free trial teacher limits
// ----------------------------------------------------------------------------
router.get('/limit', (req, res) => {
  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  const school = db.get(`SELECT id, subscription_status, teacher_limit, trial_ends_at FROM schools WHERE id = ?`, [schoolId]);
  const currentCount = db.get(`SELECT COUNT(*) as count FROM teachers WHERE school_id = ?`, [schoolId])?.count || 0;
  const maxLimit = school?.teacher_limit || 5;
  const isPaid = (school?.subscription_status === 'ACTIVE_SUBSCRIPTION' || school?.subscription_status === 'active');
  const isExpired = (school?.subscription_status === 'TRIAL_EXPIRED' || school?.subscription_status === 'expired' || (school?.trial_ends_at && new Date() > new Date(school.trial_ends_at) && !isPaid));

  return res.json({
    success: true,
    currentCount,
    maxLimit,
    remaining: isPaid ? 9999 : Math.max(0, maxLimit - currentCount),
    isLimitReached: !isPaid && (currentCount >= maxLimit),
    isExpired: !!isExpired,
    isPaid: !!isPaid,
    message: isExpired
      ? 'Your 7-day free trial has ended. Subscribe to Grexio School Management to continue adding teachers.'
      : (currentCount >= maxLimit && !isPaid
        ? `The free trial permits a maximum of ${maxLimit} teachers (${currentCount}/${maxLimit} teachers added).`
        : `${currentCount}/${maxLimit} Teachers Added`)
  });
});

// ----------------------------------------------------------------------------
// POST /api/teachers - Create new teacher (School Admin / Super Admin)
// ----------------------------------------------------------------------------
router.post('/', requireSuperAdmin, async (req, res) => {
  const {
    employeeId, name, mobile, email, gender, dob, qualification,
    experience, department, joiningDate, initialPassword, assignments,
    username
  } = req.body;

  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  const school = db.get(`SELECT id, code, name, subscription_status, teacher_limit, trial_ends_at FROM schools WHERE id = ?`, [schoolId]);

  if (school) {
    const isPaidActive = (school.subscription_status === 'ACTIVE_SUBSCRIPTION' || school.subscription_status === 'active');
    const isExpired = (school.subscription_status === 'TRIAL_EXPIRED' || school.subscription_status === 'expired' || (school.trial_ends_at && new Date() > new Date(school.trial_ends_at) && !isPaidActive));

    if (isExpired) {
      return res.status(402).json({
        success: false,
        trialExpired: true,
        error: 'Your 7-day free trial has ended. Subscribe to Grexio School Management to continue adding teachers.'
      });
    }

    if (!isPaidActive) {
      const currentTeacherCount = db.get(`SELECT COUNT(*) as count FROM teachers WHERE school_id = ?`, [schoolId])?.count || 0;
      const maxTeachers = school.teacher_limit || 5;
      if (currentTeacherCount >= maxTeachers) {
        return res.status(403).json({
          success: false,
          limitExceeded: true,
          limitType: 'teachers',
          currentCount: currentTeacherCount,
          maxLimit: maxTeachers,
          error: `The free trial permits a maximum of ${maxTeachers} teachers (${currentTeacherCount}/${maxTeachers} teachers added). Please upgrade your subscription to add more teachers.`
        });
      }
    }
  }

  const cleanEmpId = String(employeeId || ('EMP-' + Date.now().toString().slice(-6))).trim().toUpperCase();
  const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
  if (!cleanMobile || cleanMobile.length !== 10 || !/^[6-9]\d{9}$/.test(cleanMobile)) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.'
    });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanUsername = String(username || cleanEmail.split('@')[0] || ('teacher.' + Date.now().toString().slice(-4))).trim().toLowerCase();

  if (!name || !mobile || !email) {
    return res.status(400).json({
      success: false,
      error: 'Name, Mobile Number, and Email are required.'
    });
  }

  // Unique checks within tenant / system
  const existingMobile = db.get(`SELECT id FROM teachers WHERE mobile = ?`, [cleanMobile]);
  if (existingMobile) {
    return res.status(400).json({
      success: false,
      error: `A teacher with mobile number ${cleanMobile} already exists.`
    });
  }

  const existingEmp = db.get(`SELECT id FROM teachers WHERE employee_id = ?`, [cleanEmpId]);
  if (existingEmp) {
    return res.status(400).json({
      success: false,
      error: `A teacher with Employee ID ${cleanEmpId} already exists.`
    });
  }

  // Create User account for Teacher (supports username & password login)
  const passwordHash = bcrypt.hashSync(initialPassword || 'Teacher123!', 10);
  const userRes = db.run(
    `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id)
     VALUES (?, ?, ?, ?, 'TEACHER', 'active', ?)`,
    [cleanUsername, cleanEmail, cleanMobile, passwordHash, schoolId]
  );

  const userId = userRes.lastInsertRowid;

  // Insert Teacher profile with tenant attribution
  const teacherRes = db.run(
    `INSERT INTO teachers (
      user_id, employee_id, name, mobile, email, gender, dob,
      qualification, experience, department, status, joining_date, school_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    [
      userId, cleanEmpId, name.trim(), cleanMobile, cleanEmail, gender || 'other', dob || null,
      qualification || '', experience || '', department || 'Academics', joiningDate || new Date().toISOString().split('T')[0],
      schoolId
    ]
  );

  const teacherId = teacherRes.lastInsertRowid;

  // Create assignments if provided
  if (Array.isArray(assignments)) {
    for (const a of assignments) {
      if (a.subjectId && a.classId && a.sectionId) {
        db.run(
          `INSERT OR IGNORE INTO teacher_assignments (teacher_id, subject_id, class_id, section_id)
           VALUES (?, ?, ?, ?)`,
          [teacherId, a.subjectId, a.classId, a.sectionId]
        );
      }
    }
  }

  // Dispatch account verification / onboarding invite to newly created teacher's mobile
  try {
    const otpService = require('../services/otpService');
    await otpService.generateOtp(cleanMobile, 'TEACHER');
  } catch (otpErr) {
    console.warn('[TEACHERS] Could not dispatch initial OTP:', otpErr.message);
  }

  return res.status(201).json({
    success: true,
    message: 'Teacher profile created successfully. Verification invite dispatched to registered mobile.',
    teacherId,
    mobileVerified: false
  });
});

// ----------------------------------------------------------------------------
// PUT /api/teachers/:id - Update teacher details (Super Admin only)
// ----------------------------------------------------------------------------
router.put('/:id', requireSuperAdmin, (req, res) => {
  const teacher = db.get(`SELECT * FROM teachers WHERE id = ?`, [req.params.id]);
  if (!teacher) {
    return res.status(404).json({ success: false, error: 'Teacher not found.' });
  }

  const {
    name, mobile, email, gender, dob, qualification,
    experience, department, status, joiningDate
  } = req.body;

  db.run(
    `UPDATE teachers SET
      name = COALESCE(?, name),
      mobile = COALESCE(?, mobile),
      email = COALESCE(?, email),
      gender = COALESCE(?, gender),
      dob = COALESCE(?, dob),
      qualification = COALESCE(?, qualification),
      experience = COALESCE(?, experience),
      department = COALESCE(?, department),
      status = COALESCE(?, status),
      joining_date = COALESCE(?, joining_date),
      updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      name, mobile, email, gender, dob, qualification,
      experience, department, status, joiningDate, teacher.id
    ]
  );

  // Sync user status and mobile if updated
  if (status || mobile || email) {
    db.run(
      `UPDATE users SET
        status = COALESCE(?, status),
        mobile = COALESCE(?, mobile),
        email = COALESCE(?, email),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, mobile, email, teacher.user_id]
    );
  }

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'TEACHER_UPDATED',
    module: 'TEACHERS',
    recordId: teacher.id,
    details: `Updated teacher ${teacher.name} (status: ${status || teacher.status})`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: 'Teacher details updated successfully.'
  });
});

// ----------------------------------------------------------------------------
// POST /api/teachers/:id/assignments - Assign classes/sections/subjects (Admin)
// ----------------------------------------------------------------------------
router.post('/:id/assignments', requireSuperAdmin, (req, res) => {
  const teacher = db.get(`SELECT * FROM teachers WHERE id = ?`, [req.params.id]);
  if (!teacher) {
    return res.status(404).json({ success: false, error: 'Teacher not found.' });
  }

  const { subjectId, classId, sectionId } = req.body;
  if (!subjectId || !classId || !sectionId) {
    return res.status(400).json({
      success: false,
      error: 'Subject ID, Class ID, and Section ID are all required for assignment.'
    });
  }

  const resAssign = db.run(
    `INSERT OR IGNORE INTO teacher_assignments (teacher_id, subject_id, class_id, section_id)
     VALUES (?, ?, ?, ?)`,
    [teacher.id, subjectId, classId, sectionId]
  );

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'TEACHER_ASSIGNMENT_CREATED',
    module: 'TEACHERS',
    recordId: teacher.id,
    details: `Assigned Subject ${subjectId} in Class ${classId}, Sec ${sectionId} to ${teacher.name}`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: 'Class and subject assigned to teacher successfully.',
    assignmentId: resAssign.lastInsertRowid
  });
});

// ----------------------------------------------------------------------------
// DELETE /api/teachers/:id/assignments/:assignmentId - Remove assignment
// ----------------------------------------------------------------------------
router.delete('/:id/assignments/:assignmentId', requireSuperAdmin, (req, res) => {
  db.run(`DELETE FROM teacher_assignments WHERE id = ? AND teacher_id = ?`, [req.params.assignmentId, req.params.id]);
  return res.json({ success: true, message: 'Assignment removed.' });
});

// ----------------------------------------------------------------------------
// DELETE /api/teachers/:id - Deactivate teacher (Super Admin only)
// ----------------------------------------------------------------------------
router.delete('/:id', requireSuperAdmin, (req, res) => {
  const teacher = db.get(`SELECT * FROM teachers WHERE id = ?`, [req.params.id]);
  if (!teacher) {
    return res.status(404).json({ success: false, error: 'Teacher not found.' });
  }

  db.run(`UPDATE teachers SET status = 'disabled', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [teacher.id]);
  db.run(`UPDATE users SET status = 'disabled', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [teacher.user_id]);

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'TEACHER_DISABLED',
    module: 'TEACHERS',
    recordId: teacher.id,
    details: `Disabled teacher ${teacher.name}`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: `Teacher ${teacher.name} has been disabled.`
  });
});

// ----------------------------------------------------------------------------
// POST /api/teachers/:id/reset-password - Reset teacher password (Admin only)
// ----------------------------------------------------------------------------
router.post('/:id/reset-password', requireSuperAdmin, (req, res) => {
  const teacherId = parseInt(req.params.id, 10);
  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  const isPlatformAdmin = req.user.role === 'PLATFORM_ADMIN';

  const teacher = db.get(
    `SELECT t.*, u.id as user_id, u.username, u.email as user_email
     FROM teachers t
     JOIN users u ON t.user_id = u.id
     WHERE t.id = ?`,
    [teacherId]
  );

  if (!teacher) {
    return res.status(404).json({ success: false, error: 'Teacher not found.' });
  }

  if (!isPlatformAdmin && teacher.school_id && teacher.school_id !== schoolId) {
    return res.status(403).json({ success: false, error: 'Unauthorized: Cannot reset password for teacher of another school.' });
  }

  const { newPassword } = req.body;
  const generatedPass = newPassword || `Teach@${Math.random().toString(36).slice(-6)}!`;
  const hashed = bcrypt.hashSync(generatedPass, 10);

  db.run(`UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [hashed, teacher.user_id]);

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'TEACHER_PASSWORD_RESET',
    module: 'TEACHERS',
    recordId: teacher.id,
    details: `Reset password for teacher ${teacher.name} (${teacher.username})`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: `Password reset successfully for ${teacher.name}.`,
    username: teacher.username,
    temporaryPassword: generatedPass
  });
});

// ----------------------------------------------------------------------------
// POST /api/teachers/:id/toggle-status - Toggle Active / Disabled
// ----------------------------------------------------------------------------
router.post('/:id/toggle-status', requireSuperAdmin, (req, res) => {
  const teacherId = parseInt(req.params.id, 10);
  const schoolId = req.schoolId || (req.user && req.user.school_id) || 1;
  const isPlatformAdmin = req.user.role === 'PLATFORM_ADMIN';

  const teacher = db.get(`SELECT * FROM teachers WHERE id = ?`, [teacherId]);
  if (!teacher) {
    return res.status(404).json({ success: false, error: 'Teacher not found.' });
  }

  if (!isPlatformAdmin && teacher.school_id && teacher.school_id !== schoolId) {
    return res.status(403).json({ success: false, error: 'Unauthorized: Cannot modify teacher of another school.' });
  }

  const newStatus = teacher.status === 'active' ? 'disabled' : 'active';
  db.run(`UPDATE teachers SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [newStatus, teacher.id]);
  db.run(`UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [newStatus, teacher.user_id]);

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'TEACHER_STATUS_CHANGED',
    module: 'TEACHERS',
    recordId: teacher.id,
    details: `Toggled teacher ${teacher.name} status to ${newStatus}`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: `Teacher status updated to ${newStatus}.`,
    status: newStatus
  });
});

module.exports = router;
