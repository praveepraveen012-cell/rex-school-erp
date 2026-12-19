/**
 * Grexio School Management
 * Database Cleanup Script: Remove registered schools and dummy teachers for a fresh start.
 * Preserves Platform Administrator (admin@grexotix / Grexio@2026#).
 */

const db = require('./database/db');

console.log('--- Starting Database Cleanup for Fresh School Onboarding ---');

// Disable FKs temporarily during cascading purge
db.run('PRAGMA foreign_keys = OFF;');

try {
  // 1. Clear student related data
  db.run('DELETE FROM student_transport_assignments');
  db.run('DELETE FROM student_parents');
  db.run('DELETE FROM parents');
  db.run('DELETE FROM attendance');
  db.run('DELETE FROM admissions');
  db.run('DELETE FROM students');
  console.log('✓ Cleared all students, parents, and admissions');

  // 2. Clear teacher related data
  db.run('DELETE FROM teacher_assignments');
  db.run('DELETE FROM staff_attendance');
  db.run('DELETE FROM staff_leaves');
  db.run('DELETE FROM staff_evaluations');
  db.run('DELETE FROM salary_structures');
  db.run('DELETE FROM payroll_records');
  db.run('DELETE FROM teachers');
  console.log('✓ Cleared all teachers and staff records');

  // 3. Clear academic schedules, classes, sections
  db.run('DELETE FROM homework_submissions');
  db.run('DELETE FROM homework_deliveries');
  db.run('DELETE FROM homework_audit_logs');
  db.run('DELETE FROM homework');
  db.run('DELETE FROM exam_results');
  db.run('DELETE FROM exam_questions');
  db.run('DELETE FROM exams');
  db.run('DELETE FROM question_bank');
  db.run('DELETE FROM sections');
  db.run('DELETE FROM classes');
  console.log('✓ Cleared all classes, sections, homework, and exams');

  // 4. Clear fees and subscriptions
  try { db.run('DELETE FROM fee_payments'); } catch (_) {}
  try { db.run('DELETE FROM fee_structures'); } catch (_) {}
  try { db.run('DELETE FROM subscription_invoices'); } catch (_) {}
  try { db.run('DELETE FROM school_subscriptions'); } catch (_) {}
  console.log('✓ Cleared fee structures and school subscriptions');

  // 5. Clear fleet and transport
  try { db.run('DELETE FROM bus_tracking_state'); } catch (_) {}
  try { db.run('DELETE FROM bus_stops'); } catch (_) {}
  try { db.run('DELETE FROM buses'); } catch (_) {}
  try { db.run('DELETE FROM drivers'); } catch (_) {}
  try { db.run('DELETE FROM driver_assignment_history'); } catch (_) {}
  try { db.run('DELETE FROM bus_routes'); } catch (_) {}
  console.log('✓ Cleared transport fleet and routes');

  // 6. Clear registrations and schools
  db.run('DELETE FROM school_registrations');
  db.run('DELETE FROM school_settings');
  db.run('DELETE FROM schools');
  console.log('✓ Cleared all registered schools and school registrations');

  // 7. Clear OTPs and sessions
  db.run('DELETE FROM otp_verifications');
  db.run('DELETE FROM email_verifications');
  db.run('DELETE FROM password_reset_tokens');
  db.run('DELETE FROM sessions');
  console.log('✓ Cleared OTPs, verifications, and sessions');

  // 8. Delete all non-platform users (leave User 1 admin@grexotix and User 195 grexotix_admin)
  db.run("DELETE FROM users WHERE role NOT IN ('PLATFORM_ADMIN') AND id != 1");
  // Also ensure User 1 has school_id = null
  db.run("UPDATE users SET school_id = NULL WHERE id = 1");
  console.log('✓ Purged all school-specific user accounts (teachers, parents, school admins)');

} catch (err) {
  console.error('Purge error:', err);
} finally {
  db.run('PRAGMA foreign_keys = ON;');
}

// 9. Verify Final DB State
const schoolsCount = db.query('SELECT count(*) as c FROM schools')[0].c;
const teachersCount = db.query('SELECT count(*) as c FROM teachers')[0].c;
const studentsCount = db.query('SELECT count(*) as c FROM students')[0].c;
const registrationsCount = db.query('SELECT count(*) as c FROM school_registrations')[0].c;
const remainingUsers = db.query('SELECT id, username, email, role, school_id FROM users');

console.log('\n--- VERIFICATION OF CLEAN DATABASE STATE ---');
console.log(`Schools count:         ${schoolsCount} (Expected: 0)`);
console.log(`Teachers count:        ${teachersCount} (Expected: 0)`);
console.log(`Students count:        ${studentsCount} (Expected: 0)`);
console.log(`Registrations count:   ${registrationsCount} (Expected: 0)`);
console.log('Remaining Platform Admins:', remainingUsers);

if (schoolsCount === 0 && teachersCount === 0 && studentsCount === 0 && registrationsCount === 0) {
  console.log('\nSUCCESS: Database is completely clean and ready for fresh school registration!');
} else {
  console.warn('\nWARNING: Some counts were not 0.');
}

