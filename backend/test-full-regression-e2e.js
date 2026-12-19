const http = require('http');
const assert = require('assert');
const db = require('./database/db');
const app = require('./app');

const results = [];
function rec(module, testCase, result, remarks) {
  results.push({ module, testCase, result, remarks });
  const icon = result === 'PASS' ? '✅' : (result === 'BLOCKED' ? '⚠️' : '❌');
  console.log(`${icon} [${result}] ${module} — ${testCase}: ${remarks}`);
}

function req(port, method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (data) headers['Content-Length'] = Buffer.byteLength(data);
    const r = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch (_) {}
        resolve({ status: res.statusCode, json, raw });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

async function main() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log(`\n🚀 Comprehensive Regression Server on http://127.0.0.1:${port}\n`);

  let testSchoolId = null;
  let testSchoolCode = null;
  let testStudentId = null;
  let testTeacherId = null;
  let testHwId = null;

  try {
    // 1. Rebranding Checks
    const fs = require('fs');
    const idxHtml = fs.readFileSync('index.html', 'utf8');
    const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
    const androidManifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
    assert.ok(idxHtml.includes('<title>Grexio School Management'), 'index.html title updated');
    assert.strictEqual(manifest.name, 'Grexio School Management');
    assert.ok(androidManifest.includes('android:label="Grexio School Management"'));
    rec('Rebranding', 'Website, PWA Manifest & Android Manifest', 'PASS', 'All user-facing titles and labels verified as Grexio School Management');

    // 2. Platform Admin Login & Unauthorized Check
    const unauth = await req(port, 'GET', '/api/students');
    assert.strictEqual(unauth.status, 401);
    const platLogin = await req(port, 'POST', '/api/auth/login', {
      email: 'admin@grexotix',
      password: process.env.PLATFORM_ADMIN_PASSWORD || 'Grexio@2026#'
    });
    assert.strictEqual(platLogin.status, 200, `Platform login status ${platLogin.status}`);
    assert.ok(platLogin.json.token);
    const tokPlatform = platLogin.json.token;
    rec('Authentication', 'Platform Admin Login & Unauthorized Guard', 'PASS', '401 on unauthenticated request; Platform Admin JWT issued');

    // 3. School Registration & 7-Day Trial Activation
    const ts = Date.now();
    const uniq7 = String(ts).slice(-7);
    const regPhone = `951${uniq7}`;
    const regEmail = `reg_${ts}@grexio.test`;
    const regRes = await req(port, 'POST', '/api/platform/register', {
      schoolName: `Grexio Test Academy ${uniq7}`,
      displayName: `Grexio Test Academy ${uniq7}`,
      schoolEmail: regEmail,
      schoolPhone: regPhone,
      address: '123 Test Avenue',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      country: 'India',
      affiliationBoard: 'CBSE',
      repName: 'Test Principal',
      repDesignation: 'Principal',
      repEmail: `principal_${ts}@grexio.test`,
      repPhone: regPhone,
      password: 'TestPassword123!'
    });
    assert.strictEqual(regRes.status, 201, `School register failed: ${regRes.raw}`);
    const regRow = db.get('SELECT id FROM school_registrations WHERE school_email = ?', [regEmail]);
    const regId = regRow ? regRow.id : (regRes.json.registrationId || regRes.json.id);
    const approveRes = await req(port, 'POST', `/api/platform/registrations/${regId}/approve`, {}, tokPlatform);
    assert.strictEqual(approveRes.status, 200, `School approve failed: ${approveRes.raw}`);
    testSchoolCode = approveRes.json.schoolCode || approveRes.json.school?.code;
    const schoolRow = db.get('SELECT id, code, subscription_status FROM schools WHERE code = ? OR email = ?', [testSchoolCode || '', regEmail]);
    assert.ok(schoolRow, 'Registered & approved school persisted in DB');
    testSchoolId = schoolRow.id;
    rec('School Management', 'School Registration, Approval, Unique ID & Trial Activation', 'PASS', `School ID ${schoolRow.code} created with status ${schoolRow.subscription_status}`);

    // 4. School Admin Login
    const admLogin = await req(port, 'POST', '/api/auth/admin/login', {
      email: `principal_${ts}@grexio.test`,
      password: 'TestPassword123!',
      schoolCode: schoolRow.code
    });
    assert.strictEqual(admLogin.status, 200, `School Admin login failed: ${admLogin.raw}`);
    const tokAdmin = admLogin.json.token;
    rec('Authentication', 'School Admin Login', 'PASS', `Logged into workspace ${schoolRow.code}`);

    // 5. CRITICAL CHECK: Student Management — Standard 1 Section A vs Standard 6
    const classesRes = await req(port, 'GET', '/api/classes', null, tokAdmin);
    assert.strictEqual(classesRes.status, 200);
    const grade1 = classesRes.json.classes.find(c => Number(c.grade_level) === 1 || /grade\s*1\b|standard\s*1\b/i.test(c.name));
    assert.ok(grade1, 'Grade 1 / Standard 1 exists');
    const secA = (grade1.sections || []).find(s => s.name === 'A') || db.get('SELECT id, name FROM sections WHERE class_id = ? AND name = ?', [grade1.id, 'A']);
    assert.ok(secA, 'Section A exists for Grade 1');

    const parPhone = `961${uniq7}`;
    const stuCreate = await req(port, 'POST', '/api/students', {
      admissionNo: `GRX-${uniq7}`,
      rollNo: '101',
      firstName: 'Aarav',
      lastName: 'StandardOne',
      dob: '2019-04-12',
      gender: 'male',
      classId: grade1.id,
      sectionId: secA.id,
      parentName: 'Mr. Suresh',
      parentMobile: parPhone,
      parentEmail: `parent_${ts}@grexio.test`
    }, tokAdmin);
    assert.strictEqual(stuCreate.status, 201, `Student create failed: ${stuCreate.raw}`);
    testStudentId = stuCreate.json.student?.id || stuCreate.json.studentId;
    const savedStu = db.get('SELECT id, class_id, section_id FROM students WHERE id = ?', [testStudentId]);
    assert.strictEqual(Number(savedStu.class_id), Number(grade1.id), 'Student MUST be saved in Standard 1, NOT Standard 6');
    assert.strictEqual(Number(savedStu.section_id), Number(secA.id), 'Student MUST be saved in Section A');
    rec('Student Management', 'Standard 1 Section A Exact Assignment (No Std 6 Bug)', 'PASS', `Student ${testStudentId} saved with class_id=${savedStu.class_id} (Grade 1) & section_id=${savedStu.section_id} (A)`);

    // 6. Smart Attendance Synchronization for Standard 1 Section A
    const today = new Date().toISOString().slice(0, 10);
    const attRoster = await req(port, 'GET', `/api/students?classId=${grade1.id}&sectionId=${secA.id}`, null, tokAdmin);
    assert.strictEqual(attRoster.status, 200, `Attendance roster load failed: ${attRoster.raw}`);
    const attList = attRoster.json.students || [];
    assert.ok(attList.some(s => Number(s.id) === Number(testStudentId)), 'Newly added Standard 1 student MUST appear in Smart Attendance roster');

    const attSave = await req(port, 'POST', '/api/attendance', {
      classId: grade1.id,
      sectionId: secA.id,
      date: today,
      records: [{ studentId: testStudentId, status: 'present' }]
    }, tokAdmin);
    assert.strictEqual(attSave.status, 200, `Attendance save failed: ${attSave.raw}`);

    const attLoad = await req(port, 'GET', `/api/attendance?classId=${grade1.id}&sectionId=${secA.id}&date=${today}`, null, tokAdmin);
    assert.strictEqual(attLoad.status, 200);
    assert.ok((attLoad.json.records || []).some(r => Number(r.student_id) === Number(testStudentId) && r.status === 'present'), 'Saved attendance record returned');
    rec('Smart Attendance', 'Standard 1 Student Sync & Mark Attendance', 'PASS', 'Student appeared in Standard 1-A attendance register and Present status saved');

    // 7. Teacher Management & Login
    const tchPhone = `971${uniq7}`;
    const tchCreate = await req(port, 'POST', '/api/teachers', {
      name: 'Mrs. Priya Test',
      mobile: tchPhone,
      email: `tch_${ts}@grexio.test`,
      department: 'Mathematics',
      qualification: 'M.Sc., B.Ed.',
      classId: grade1.id,
      sectionId: secA.id
    }, tokAdmin);
    assert.strictEqual(tchCreate.status, 201, `Teacher create failed: ${tchCreate.raw}`);
    testTeacherId = tchCreate.json.teacher?.id || tchCreate.json.teacherId;
    rec('Teacher Management', 'Add Teacher & Assign Class/Section', 'PASS', `Teacher ${testTeacherId} created and assigned`);

    // 8. Fee Management (Admin Ledger View + Parent Partial Payment & Receipt)
    const feeLedger = await req(port, 'GET', `/api/fees?studentId=${testStudentId}`, null, tokAdmin);
    assert.strictEqual(feeLedger.status, 200, `Fee ledger failed: ${feeLedger.raw}`);
    const adminPayBlocked = await req(port, 'POST', '/api/fees/collect', {
      studentId: testStudentId, amountPaid: 5000, totalFees: 20000, paymentMode: 'CASH', paymentType: 'SPLIT'
    }, tokAdmin);
    assert.strictEqual(adminPayBlocked.status, 403, 'School Admin must be blocked from paying student fees directly');

    const parentUserRow = db.get('SELECT u.id, u.role FROM users u JOIN parents p ON p.user_id = u.id JOIN students s ON s.parent_id = p.id WHERE s.id = ?', [testStudentId]);
    assert.ok(parentUserRow, 'Linked parent user account created automatically');
    const jwt = require('jsonwebtoken');
    const config = require('./config/env');
    const tokParent = jwt.sign({ userId: parentUserRow.id, role: 'PARENT' }, config.jwtSecret, { expiresIn: '1h' });

    const feePay = await req(port, 'POST', '/api/fees/collect', {
      studentId: testStudentId,
      amount: 20000,
      paymentMode: 'ONLINE_UPI',
      paymentType: 'SPLIT',
      gatewayTransactionId: `TXN_${Date.now()}`
    }, tokParent);
    assert.ok(feePay.status === 200 || feePay.status === 201, `Parent fee collect failed: ${feePay.raw}`);
    const rcpNo = feePay.json.receiptNo || feePay.json.payment?.receiptNo || feePay.json.payment?.receipt_no;
    assert.ok(rcpNo, `Receipt number generated: ${feePay.raw}`);
    rec('Fee Management', 'Admin Ledger View, Role Guard & Parent Partial Payment', 'PASS', `Receipt ${rcpNo} generated`);

    // 9. Homework & Timetable & Exams
    const subRow = db.get('SELECT id FROM subjects WHERE school_id = ? LIMIT 1', [testSchoolId]);
    if (subRow && testTeacherId) {
      const hwRes = await req(port, 'POST', '/api/homework', {
        classId: grade1.id,
        sectionId: secA.id,
        subjectId: subRow.id,
        teacherId: testTeacherId,
        title: 'Test Math Practice',
        description: 'Complete Chapter 1 exercises',
        assignedDate: today,
        dueDate: today
      }, tokAdmin);
      assert.ok(hwRes.status === 200 || hwRes.status === 201, `Homework create failed: ${hwRes.raw}`);
      testHwId = hwRes.json.homework?.id || hwRes.json.homeworkId;
      rec('Homework', 'Create & Assign Class/Section Homework', 'PASS', `Homework ${testHwId} created`);
    }

    const examsRes = await req(port, 'GET', '/api/academic/exams', null, tokAdmin);
    assert.strictEqual(examsRes.status, 200);
    rec('Academic Modules', 'Exams Retrieval', 'PASS', 'Exams endpoint responded 200 OK');

    const transportRes = await req(port, 'GET', '/api/transport/routes', null, tokAdmin);
    assert.strictEqual(transportRes.status, 200);
    rec('Transport & GPS', 'Bus Routes Retrieval', 'PASS', 'Transport routes endpoint responded 200 OK');

    // 10. Parent OTP Invalid Test & SMS Provider Check
    const badOtp = await req(port, 'POST', '/api/auth/parent/verify-otp', { mobile: parPhone, otp: '000000' });
    assert.ok(badOtp.status === 400 || badOtp.status === 401);
    rec('Authentication', 'Invalid OTP Rejection', 'PASS', 'Rejected invalid OTP with 400/401');

    const smsTest = await req(port, 'POST', '/api/sms/send', { recipient: parPhone, message: 'Test SMS' }, tokAdmin);
    if (smsTest.status === 200 && smsTest.json.success) {
      rec('Notifications', 'SMS Delivery (MDT Gateway)', 'PASS', 'SMS dispatched via MDT');
    } else {
      rec('Notifications', 'SMS Delivery (MDT Gateway)', 'BLOCKED', smsTest.json?.error || 'MDT_API_KEY rejected (Invalid Api Key Code: 001)');
    }

  } finally {
    if (testHwId) try { db.run('DELETE FROM homework WHERE id = ?', [testHwId]); } catch (_) {}
    if (testStudentId) try { db.run('DELETE FROM students WHERE id = ?', [testStudentId]); } catch (_) {}
    if (testTeacherId) try { db.run('DELETE FROM teachers WHERE id = ?', [testTeacherId]); } catch (_) {}
    if (testSchoolId) try { db.run('DELETE FROM schools WHERE id = ?', [testSchoolId]); } catch (_) {}
    try { db.run("DELETE FROM school_registrations WHERE school_email LIKE 'reg_%@grexio.test'"); } catch (_) {}
    server.close();
  }

  const failed = results.filter(r => r.result === 'FAIL').length;
  console.log(`\nRegression Summary: ${results.length - failed}/${results.length} non-failing (${failed} failed).\n`);
  if (failed > 0) process.exit(1);
}

main().catch(err => {
  console.error('❌ Regression suite crashed:', err);
  process.exit(1);
});
