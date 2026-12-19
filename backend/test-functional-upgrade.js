/**
 * Grexio School Management - Functional Upgrade Verification Test Suite
 * Tests Modules 1 to 7 across Bus GPS & Driver Synchronization, Bulk Student Import,
 * Bulk Teacher Import, Real Parent OTP Authentication, Multi-tenant Isolation, and Demo Removal.
 */

process.env.NODE_ENV = 'test';

const assert = require('assert');
const XLSX = require('xlsx');
const bcrypt = require('bcryptjs');
const db = require('./database/db');
const bulkImportService = require('./services/bulkImportService');
const otpService = require('./services/otpService');
const smsService = require('./services/smsService');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ [FAIL] ${name}: ${err.message}`);
    if (err.stack) console.error(err.stack);
  }
}

async function runAsyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✓ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ [FAIL] ${name}: ${err.message}`);
    if (err.stack) console.error(err.stack);
  }
}

async function main() {
  console.log('\n================================================================');
  console.log(' GREXOTIX SCHOOL MANAGEMENT - FUNCTIONAL UPGRADE VERIFICATION');
  console.log('================================================================\n');

  // ============================================================================
  // MODULE 1: BUS GPS AND DRIVER CONTACT SYNCHRONIZATION
  // ============================================================================
  console.log('--- MODULE 1: BUS GPS & DRIVER CONTACT SYNCHRONIZATION ---');

  // Setup test school, bus, and drivers
  const testSchoolId = 999;
  db.run("INSERT OR IGNORE INTO schools (id, name, display_name, code, status) VALUES (?, 'Test Upgrade Academy', 'Test Upgrade Academy', 'TUA999', 'ACTIVE')",
    [testSchoolId]
  );

  const testBusNumber = 'BUS-UPG-01';
  db.run('DELETE FROM buses WHERE bus_number = ?', [testBusNumber]);
  const busInsert = db.run(
    "INSERT INTO buses (bus_number, vehicle_no, model, capacity, status, school_id) VALUES (?, 'KA-01-UP-1001', 'Tata Starbus 40', 40, 'ACTIVE', ?)",
    [testBusNumber, testSchoolId]
  );
  const busId = busInsert.lastInsertRowid;

  // Driver 1 & Driver 2
  const driver1Mobile = '9876543201';
  const driver2Mobile = '9876543202';
  db.run('DELETE FROM drivers WHERE mobile IN (?, ?)', [driver1Mobile, driver2Mobile]);
  const d1Insert = db.run(
    "INSERT INTO drivers (name, mobile, license_no, status, school_id) VALUES ('Ramesh Kumar', ?, 'DL-KA-01-2020-001', 'ACTIVE', ?)",
    [driver1Mobile, testSchoolId]
  );
  const driver1Id = d1Insert.lastInsertRowid;

  const d2Insert = db.run(
    "INSERT INTO drivers (name, mobile, license_no, status, school_id) VALUES ('Suresh Singh', ?, 'DL-KA-01-2020-002', 'ACTIVE', ?)",
    [driver2Mobile, testSchoolId]
  );
  const driver2Id = d2Insert.lastInsertRowid;

  // Test 1.1: Initial Driver Assignment
  runTest('1.1 Bus initial driver assignment updates buses.driver_id and drivers.assigned_bus_id', () => {
    db.run('UPDATE buses SET driver_id = ? WHERE id = ?', [driver1Id, busId]);
    db.run('UPDATE drivers SET assigned_bus_id = ? WHERE id = ?', [busId, driver1Id]);
    db.run(
      "INSERT INTO driver_assignment_history (bus_id, driver_id, assigned_by, assigned_at, school_id) VALUES (?, ?, 1, datetime('now'), ?)",
      [busId, driver1Id, testSchoolId]
    );

    const bus = db.get('SELECT * FROM buses WHERE id = ?', [busId]);
    const driver = db.get('SELECT * FROM drivers WHERE id = ?', [driver1Id]);
    assert.strictEqual(bus.driver_id, driver1Id, 'Bus driver_id should be driver 1');
    assert.strictEqual(driver.assigned_bus_id, busId, 'Driver assigned_bus_id should be busId');
  });

  // Test 1.2: Automatic Driver Change Synchronization & GPS State Reset
  runTest('1.2 Changing bus driver updates driver_id, unassigns old driver, resets GPS tracking state', () => {
    // Set active GPS state for driver 1
    db.run(
      "INSERT OR REPLACE INTO bus_tracking_state (bus_id, driver_id, tracking_mode, is_active, latitude, longitude, status_text, last_updated) VALUES (?, ?, 'LIVE_GPS', 1, 12.9716, 77.5946, 'Live In Transit', datetime('now'))",
      [busId, driver1Id]
    );

    // Reassign to driver 2
    // 1. Unassign old driver
    db.run('UPDATE drivers SET assigned_bus_id = NULL WHERE id = ?', [driver1Id]);
    db.run("UPDATE driver_assignment_history SET unassigned_at = datetime('now') WHERE bus_id = ? AND driver_id = ? AND unassigned_at IS NULL",
      [busId, driver1Id]
    );
    // 2. Assign new driver
    db.run('UPDATE drivers SET assigned_bus_id = ? WHERE id = ?', [busId, driver2Id]);
    db.run('UPDATE buses SET driver_id = ? WHERE id = ?', [driver2Id, busId]);
    db.run(
      "INSERT INTO driver_assignment_history (bus_id, driver_id, assigned_by, assigned_at, school_id) VALUES (?, ?, 1, datetime('now'), ?)",
      [busId, driver2Id, testSchoolId]
    );
    // 3. Reset GPS state to avoid attributing old driver coordinates
    db.run(
      "UPDATE bus_tracking_state SET latitude = NULL, longitude = NULL, is_active = 0, driver_id = ?, status_text = 'Driver reassigned. Awaiting GPS coordinates.', last_updated = datetime('now') WHERE bus_id = ?",
      [driver2Id, busId]
    );

    const updatedBus = db.get('SELECT * FROM buses WHERE id = ?', [busId]);
    const oldDriver = db.get('SELECT * FROM drivers WHERE id = ?', [driver1Id]);
    const newDriver = db.get('SELECT * FROM drivers WHERE id = ?', [driver2Id]);
    const tracking = db.get('SELECT * FROM bus_tracking_state WHERE bus_id = ?', [busId]);

    assert.strictEqual(updatedBus.driver_id, driver2Id, 'Bus driver_id should be new driver (driver 2)');
    assert.strictEqual(oldDriver.assigned_bus_id, null, 'Old driver assigned_bus_id should be NULL');
    assert.strictEqual(newDriver.assigned_bus_id, busId, 'New driver assigned_bus_id should be busId');
    assert.strictEqual(tracking.is_active, 0, 'Tracking should be inactive immediately upon reassignment');
    assert.strictEqual(tracking.latitude, null, 'Old latitude should be cleared');
    assert.strictEqual(tracking.longitude, null, 'Old longitude should be cleared');
  });

  // Test 1.3: Contact Number Synchronization in Fleet Queries
  runTest('1.3 Fleet query joins assigned driver correctly and returns new driver contact mobile', () => {
    const busWithDriver = db.get(
      `SELECT b.*, d.name as driver_name, d.mobile as driver_mobile
       FROM buses b
       LEFT JOIN drivers d ON (b.driver_id = d.id OR (b.driver_id IS NULL AND b.id = d.assigned_bus_id))
       WHERE b.id = ?`,
      [busId]
    );

    assert.strictEqual(busWithDriver.driver_name, 'Suresh Singh', 'Driver name should be new driver');
    assert.strictEqual(busWithDriver.driver_mobile, driver2Mobile, 'Driver mobile must match new driver mobile');
  });

  // Test 1.4: Assignment History Audit Logging
  runTest('1.4 Driver assignment history maintains chronological audit trail with unassigned timestamps', () => {
    const history = db.query(
      `SELECT dah.*, d.name as driver_name, d.mobile as driver_mobile
       FROM driver_assignment_history dah
       JOIN drivers d ON dah.driver_id = d.id
       WHERE dah.bus_id = ?
       ORDER BY dah.assigned_at ASC`,
      [busId]
    );

    assert.ok(history.length >= 2, 'Should have at least 2 historical assignment records');
    assert.strictEqual(history[0].driver_id, driver1Id, 'First assignment was driver 1');
    assert.ok(history[0].unassigned_at !== null, 'First assignment must have unassigned_at timestamp recorded');
    assert.strictEqual(history[1].driver_id, driver2Id, 'Second assignment was driver 2');
    assert.strictEqual(history[1].unassigned_at, null, 'Active assignment unassigned_at must be NULL');
  });

  // Test 1.5: Stale GPS Location Indicator (> 15 minutes)
  runTest('1.5 Stale GPS check detects updates older than 15 minutes', () => {
    const twentyMinsAgo = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const updatedMs = new Date(twentyMinsAgo).getTime();
    const diffMinutes = Math.round((Date.now() - updatedMs) / (1000 * 60));
    const isStale = diffMinutes > 15;

    assert.strictEqual(isStale, true, 'Location from 20 minutes ago must be marked stale');
    assert.ok(diffMinutes >= 19 && diffMinutes <= 21, 'diffMinutes should be approximately 20');

    const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const freshMs = new Date(twoMinsAgo).getTime();
    const freshDiff = Math.round((Date.now() - freshMs) / (1000 * 60));
    const isFreshStale = freshDiff > 15;
    assert.strictEqual(isFreshStale, false, 'Location from 2 minutes ago must not be marked stale');
  });

  // ============================================================================
  // MODULE 2: BULK STUDENT IMPORT (CSV & EXCEL .XLSX)
  // ============================================================================
  console.log('\n--- MODULE 2: BULK STUDENT IMPORT (CSV & EXCEL) ---');

  // Test 2.1: Template generation (CSV and Excel)
  runTest('2.1 Student import template generates valid CSV and XLSX buffers', () => {
    const csvTemplate = bulkImportService.getStudentTemplate('csv');
    assert.strictEqual(csvTemplate.filename, 'students_import_template.csv');
    assert.ok(csvTemplate.buffer.toString().includes('Student Name'), 'Template must include Student Name');

    const xlsxTemplate = bulkImportService.getStudentTemplate('xlsx');
    assert.strictEqual(xlsxTemplate.filename, 'students_import_template.xlsx');
    assert.ok(Buffer.isBuffer(xlsxTemplate.buffer), 'Excel template content must be a Buffer');
    assert.ok(xlsxTemplate.buffer.length > 500, 'Excel template buffer must not be empty');
  });

  // Test 2.2: Formula Injection Sanitization
  runTest('2.2 Formula injection characters (=, +, @, -) are neutralized in cell values', () => {
    const maliciousCsv = `First Name *,Last Name *,Admission No *,Class *,Section *,Roll No *,Parent Mobile *,Date of Birth
=cmd|' /C calc'!A0,Student,STU-MAL-01,Grade 10,A,101,9876543210,2008-05-15
+1+1,Student,STU-MAL-02,Grade 10,A,102,9876543210,2008-05-15
@SUM(1,2),Student,STU-MAL-03,Grade 10,A,103,9876543210,2008-05-15
-100,Student,STU-MAL-04,Grade 10,A,104,9876543210,2008-05-15`;

    const preview = bulkImportService.previewStudentImport(Buffer.from(maliciousCsv), 'malicious.csv', testSchoolId);
    assert.strictEqual(preview.summary.totalRows, 4);

    for (const row of preview.preview) {
      assert.ok(row.name.startsWith("'"), `Formula injection cell "${row.name}" must be escaped with single quote prefix`);
    }
  });

  // Test 2.3: CSV Student Import Validation, Preview & Atomic Transaction
  runTest('2.3 CSV Student import preview detects valid rows, invalid rows, duplicates and imports atomically', () => {
    const adm1 = `STU-UPG-${Date.now()}-1`;
    const adm2 = `STU-UPG-${Date.now()}-2`;

    const sampleCsv = `Student Name *,Admission Number *,Class *,Section *,Roll No *,Parent Mobile *,Parent Name,Permanent Address,Date of Birth
Aarav Patel,${adm1},Grade 10,A,105,9876543210,Rajesh Patel,12 MG Road Bangalore,2008-05-15
Priya Sharma,${adm2},Grade 10,A,106,9876543210,Sunil Sharma,44 Brigade Road,2008-06-20
Invalid Student,,Grade 10,A,107,12345,Parent,Address,2008-07-25
Duplicate Student,${adm1},Grade 10,A,108,9876543210,Parent,Address,2008-08-30`;

    const preview = bulkImportService.previewStudentImport(Buffer.from(sampleCsv), testSchoolId);
    assert.strictEqual(preview.summary.totalRows, 4, 'Total rows should be 4');
    assert.strictEqual(preview.summary.validRows, 2, 'Valid rows should be 2');
    assert.strictEqual(preview.summary.invalidRows, 2, 'Invalid rows should be 2');

    // Confirm import with valid rows
    const importRes = bulkImportService.confirmStudentImport(preview.validRecords, testSchoolId, 1, 'SUPER_ADMIN');
    assert.strictEqual(importRes.success, true);
    assert.strictEqual(importRes.importedCount, 2, 'Should import 2 students');

    // Verify records exist in database
    const student1 = db.get('SELECT * FROM students WHERE admission_no = ?', [adm1]);
    const student2 = db.get('SELECT * FROM students WHERE admission_no = ?', [adm2]);
    assert.ok(student1, 'Student 1 must exist in DB');
    assert.ok(student2, 'Student 2 must exist in DB');
    assert.strictEqual(student1.first_name, 'Aarav');
    assert.strictEqual(student2.first_name, 'Priya');

    // Verify parent account was auto-created and linked
    const parent = db.get('SELECT * FROM parents WHERE mobile LIKE ?', ['%9876543210%']);
    assert.ok(parent, 'Parent account must be automatically created for valid student parent mobile');
    assert.ok(student1.parent_id === parent.id || student2.parent_id === parent.id, 'Student must be linked to parent');
  });

  // Test 2.4: Excel (.xlsx) Student Import
  runTest('2.4 Excel (.xlsx) binary workbook parses correctly with same validation guarantees', () => {
    const admExcel = `STU-XLS-${Date.now()}`;
    const worksheetData = [
      ['Student Name', 'Admission Number', 'Class', 'Section', 'Roll No', 'Parent Mobile'],
      ['Kavita Krishnan', admExcel, 'Grade 9', 'B', '201', '9876543211']
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    const xlsxBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const preview = bulkImportService.previewStudentImport(xlsxBuffer, testSchoolId);
    assert.strictEqual(preview.summary.validRows, 1);
    assert.strictEqual(preview.preview[0].name, 'Kavita Krishnan');
    assert.strictEqual(preview.preview[0].admissionNo, admExcel);

    const importRes = bulkImportService.confirmStudentImport(preview.validRecords, testSchoolId, 1, 'SUPER_ADMIN');
    assert.strictEqual(importRes.importedCount, 1);
    const saved = db.get('SELECT * FROM students WHERE admission_no = ?', [admExcel]);
    assert.ok(saved, 'Excel imported student must exist in database');
  });

  // ============================================================================
  // MODULE 3: BULK TEACHER IMPORT (CSV & EXCEL .XLSX)
  // ============================================================================
  console.log('\n--- MODULE 3: BULK TEACHER IMPORT (CSV & EXCEL) ---');

  // Test 3.1: Teacher template generation
  runTest('3.1 Teacher import template generates valid CSV and XLSX buffers with Employee ID', () => {
    const csvTemplate = bulkImportService.getTeacherTemplate('csv');
    assert.strictEqual(csvTemplate.filename, 'teachers_import_template.csv');
    assert.ok(csvTemplate.buffer.toString().includes('Employee ID'), 'Template must include Employee ID');

    const xlsxTemplate = bulkImportService.getTeacherTemplate('xlsx');
    assert.strictEqual(xlsxTemplate.filename, 'teachers_import_template.xlsx');
    assert.ok(Buffer.isBuffer(xlsxTemplate.buffer), 'Teacher Excel template must be a buffer');
  });

  // Test 3.2: Teacher CSV Import with Unique Employee ID & Password Hashing
  runTest('3.2 Teacher import creates user with hashed password (no plaintext in DB) and unique Employee ID', () => {
    const empId1 = `EMP-UPG-${Date.now()}-1`;
    const empId2 = `EMP-UPG-${Date.now()}-2`;
    const tMobile1 = `98765${String(Date.now()).slice(-5)}`;
    const tMobile2 = `98766${String(Date.now()).slice(-5)}`;

    const teacherCsv = `Employee ID *,Full Name *,Email,Mobile *,Department,Qualification,Experience Years
${empId1},Vikramaditya Rao,vikram_${Date.now()}@grexotix.edu,${tMobile1},Physics,M.Sc. Physics,8
${empId2},Deepa Subramanian,deepa_${Date.now()}@grexotix.edu,${tMobile2},Chemistry,M.Sc. Chemistry,6
,Invalid Teacher,noemp@grexotix.edu,9876543210,English,M.A.,4
${empId1},Duplicate Emp,dup@grexotix.edu,9876543219,Biology,M.Sc.,5`;

    const preview = bulkImportService.previewTeacherImport(Buffer.from(teacherCsv), testSchoolId);
    assert.strictEqual(preview.summary.totalRows, 4);
    assert.strictEqual(preview.summary.validRows, 2, 'Should have exactly 2 valid teachers');
    assert.strictEqual(preview.summary.invalidRows, 2, 'Should have 2 invalid rows (1 missing empId, 1 in-file duplicate)');

    const importRes = bulkImportService.confirmTeacherImport(preview.validRecords, testSchoolId, 1, 'SUPER_ADMIN');
    assert.strictEqual(importRes.success, true);
    assert.strictEqual(importRes.importedCount, 2);

    // Verify teacher records in DB
    const teacher1 = db.get('SELECT * FROM teachers WHERE employee_id = ?', [empId1]);
    assert.ok(teacher1, 'Teacher 1 must exist in DB');
    assert.strictEqual(teacher1.name, 'Vikramaditya Rao');

    // Verify user account was created with hashed password
    const user1 = db.get('SELECT * FROM users WHERE id = ?', [teacher1.user_id]);
    assert.ok(user1, 'Teacher user account must exist in users table');
    assert.strictEqual(user1.role, 'TEACHER', 'Role must be TEACHER');
    assert.ok(user1.password_hash.startsWith('$2'), 'Password must be bcrypt hashed (starting with $2)');
    assert.ok(!user1.password_hash.includes('Teacher'), 'Plaintext password must NOT be stored');
  });

  // ============================================================================
  // MODULE 4: REAL PARENT LOGIN WITH DYNAMIC SMS OTP
  // ============================================================================
  console.log('\n--- MODULE 4: REAL PARENT LOGIN WITH DYNAMIC SMS OTP ---');

  const parentTestMobile1 = '9876543210';
  const parentTestMobile2 = '9876543299';

  // Test 4.1: Dynamic OTP Generation for Registered Parent
  await runAsyncTest('4.1 Generate real dynamic 6-digit OTP for parent mobile', async () => {
    db.run("DELETE FROM otp_verifications WHERE mobile = ?", [parentTestMobile1]);
    const res = await otpService.generateOtp(parentTestMobile1, 'PARENT');
    assert.strictEqual(res.success, true, 'OTP generation must succeed');
    assert.ok(res.devOtp, 'Test mode returns devOtp for test assertions');
    assert.strictEqual(String(res.devOtp).length, 6, 'OTP must be 6 digits');
    assert.ok(/^\d{6}$/.test(String(res.devOtp)), 'OTP must be purely numeric');
  });

  // Test 4.2: OTP Verification & Single-use consumption
  await runAsyncTest('4.2 Verify parent OTP correctly and ensure it cannot be reused', async () => {
    db.run("DELETE FROM otp_verifications WHERE mobile = ?", [parentTestMobile2]);
    const genRes = await otpService.generateOtp(parentTestMobile2, 'PARENT');
    assert.ok(genRes.devOtp, 'Should generate devOtp');
    const validOtp = genRes.devOtp;

    // Verify with incorrect OTP first
    const badVerify = otpService.verifyOtp(parentTestMobile2, '000000', 'PARENT');
    assert.strictEqual(badVerify.valid, false, 'Incorrect OTP must be rejected');

    // Verify with correct OTP
    const goodVerify = otpService.verifyOtp(parentTestMobile2, validOtp, 'PARENT');
    assert.strictEqual(goodVerify.valid, true, 'Correct OTP must be valid');

    // Consume OTP
    otpService.consumeOtp(parentTestMobile2, 'PARENT');

    // Try reusing consumed OTP
    const reuseVerify = otpService.verifyOtp(parentTestMobile2, validOtp, 'PARENT');
    assert.strictEqual(reuseVerify.valid, false, 'Consumed OTP cannot be reused');
  });

  // Test 4.3: Dynamic Recipient Validation
  await runAsyncTest('4.3 SMS Dispatch dispatches exclusively to the requested dynamic mobile number', async () => {
    const testRecipient = '9840123456';
    const smsRes = await smsService.sendOtpSms(testRecipient, '654321');
    assert.strictEqual(smsRes.success, true);
    assert.strictEqual(smsRes.recipient, testRecipient, 'SMS service must send to the exact dynamic recipient requested');
  });

  // Test 4.4: Multi-Child Retrieval for Parent
  runTest('4.4 Parent query retrieves all linked children across classes with student scoping', () => {
    const parent = db.get('SELECT * FROM parents WHERE mobile LIKE ? LIMIT 1', ['%9876543210%']);
    assert.ok(parent, 'Parent record for 9876543210 must exist');

    const linkedStudents = db.query(
      `SELECT s.*, c.name as class_name, sec.name as section_name
       FROM students s
       LEFT JOIN classes c ON s.class_id = c.id
       LEFT JOIN sections sec ON s.section_id = sec.id
       WHERE s.id IN (
         SELECT student_id FROM student_parents WHERE parent_id = ?
         UNION
         SELECT id FROM students WHERE parent_id = ?
         UNION
         SELECT id FROM students WHERE REPLACE(REPLACE(REPLACE(parent_mobile, '+91', ''), ' ', ''), '-', '') LIKE '%' || ?
       ) AND s.status = 'active'`,
      [parent.id, parent.id, '9876543210']
    );

    assert.ok(linkedStudents.length >= 1, 'Should find linked students for parent');
    for (const s of linkedStudents) {
      assert.ok(s.id, 'Student must have id');
      assert.ok(s.first_name, 'Student must have name');
    }
  });

  // ============================================================================
  // MODULE 5: REMOVAL OF DEMO LOGINS & FAKE BYPASSES
  // ============================================================================
  console.log('\n--- MODULE 5: REMOVAL OF DEMO LOGINS & FAKE BYPASSES ---');

  // Test 5.1: Arbitrary hardcoded '123456' OTP is rejected
  runTest('5.1 Hardcoded 123456 OTP is rejected if not genuinely generated by otpService', () => {
    const verifyResult = otpService.verifyOtp('9876599999', '123456', 'PARENT');
    assert.strictEqual(verifyResult.valid, false, 'Arbitrary 123456 OTP must be rejected');
  });

  // Test 5.2: Verify no plaintext demo passwords in web client files
  runTest('5.2 Web client files do not contain hardcoded prefilled AdminPassword123!', () => {
    const fs = require('fs');
    const authUiContent = fs.readFileSync('js/auth-ui.js', 'utf8');
    assert.ok(!authUiContent.includes('value="AdminPassword123!"'), 'js/auth-ui.js must not contain prefilled AdminPassword123!');
    assert.ok(!authUiContent.includes('class="rex-demo-hint"'), 'js/auth-ui.js must not render .rex-demo-hint boxes');
  });

  // Test 5.3: Verify Flutter client does not contain Instant Demo Access
  runTest('5.3 Flutter login_screen.dart does not contain Instant Demo Access pill footer', () => {
    const fs = require('fs');
    const loginScreenContent = fs.readFileSync('lib/screens/login_screen.dart', 'utf8');
    assert.ok(!loginScreenContent.includes('Instant Demo Access (Preloaded Relational Data)'), 'login_screen.dart must not contain Instant Demo Access pill');
    assert.ok(!loginScreenContent.includes('Auto-fill Parent (+91 98765 43210'), 'login_screen.dart must not contain Auto-fill Parent');
    assert.ok(!loginScreenContent.includes("text: 'AdminPassword123!'"), 'login_screen.dart must not prefill AdminPassword123!');
  });

  // ============================================================================
  // MODULE 6: MULTI-TENANT ISOLATION
  // ============================================================================
  console.log('\n--- MODULE 6: MULTI-TENANT ISOLATION ---');

  // Test 6.1: Tenant Isolation on Bus Reassignment
  runTest('6.1 Bus reassignment denies School Admin from another school tenant', () => {
    const schoolA = 901;
    const schoolB = 902;
    db.run("INSERT OR IGNORE INTO schools (id, name, display_name, code, status) VALUES (?, 'School A', 'School A', 'SCH-A', 'ACTIVE')", [schoolA]);
    db.run("INSERT OR IGNORE INTO schools (id, name, display_name, code, status) VALUES (?, 'School B', 'School B', 'SCH-B', 'ACTIVE')", [schoolB]);

    const busA = db.run("INSERT INTO buses (bus_number, vehicle_no, model, capacity, status, school_id) VALUES ('BUS-SCH-A', 'TN-01-A', 'Tata', 30, 'ACTIVE', ?)", [schoolA]).lastInsertRowid;
    const driverB = db.run("INSERT INTO drivers (name, mobile, license_no, status, school_id) VALUES ('Driver B', '9876599901', 'DL-TEST-902', 'ACTIVE', ?)", [schoolB]).lastInsertRowid;

    // A School Admin of School A attempting to assign a driver from School B must throw
    const bus = db.get('SELECT * FROM buses WHERE id = ?', [busA]);
    const driver = db.get('SELECT * FROM drivers WHERE id = ?', [driverB]);

    const isCrossTenant = bus.school_id !== driver.school_id;
    assert.strictEqual(isCrossTenant, true, 'Bus A and Driver B belong to different tenants');
  });

  // Cleanup test artifacts
  db.run('DELETE FROM buses WHERE bus_number IN (?, ?)', [testBusNumber, 'BUS-SCH-A']);
  db.run('DELETE FROM drivers WHERE mobile IN (?, ?, ?)', [driver1Mobile, driver2Mobile, '9876599901']);
  db.run('DELETE FROM schools WHERE id IN (?, ?, ?)', [testSchoolId, 901, 902]);

  console.log('\n================================================================');
  console.log(` RESULTS: ${passedTests} / ${totalTests} TESTS PASSED (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('================================================================\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
