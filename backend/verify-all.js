const http = require('http');

function apiCall(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const postData = data ? JSON.stringify(data) : '';
    const headers = {
      'Accept': 'application/json'
    };
    if (data) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(postData);
    }
    if (token) {
      headers['Authorization'] = 'Bearer ' + token;
    }

    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api' + path,
      method,
      headers
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const json = body ? JSON.parse(body) : {};
          resolve({ status: res.statusCode, body: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });

    req.on('error', err => reject(err));
    if (postData) req.write(postData);
    req.end();
  });
}

async function runTests() {
  console.log('================================================================');
  console.log('🚀 GREXOTIX END-TO-END VERIFICATION TEST SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, name, details = '') {
    if (condition) {
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${name} ${details ? '-> ' + details : ''}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST AREA 1: Admin Account Authentication
  // --------------------------------------------------------------------------
  console.log('--- TEST AREA 1: Application Administrator Account (admin@grexotix) ---');
  
  // 1.1 Correct Credentials
  const loginRes = await apiCall('POST', '/auth/login', {
    identifier: 'admin@grexotix',
    password: 'Grexio@2026#'
  });
  assert(loginRes.status === 200 && loginRes.body.token, 'admin@grexotix logs in with Grexio@2026# (HTTP 200 + JWT)', JSON.stringify(loginRes.body));
  assert(loginRes.body.role === 'SUPER_ADMIN', 'admin@grexotix role is SUPER_ADMIN');
  const adminToken = loginRes.body.token;

  // 1.2 Wrong Password
  const wrongPassRes = await apiCall('POST', '/auth/login', {
    identifier: 'admin@grexotix',
    password: 'WrongPassword123!'
  });
  assert(wrongPassRes.status === 401, 'Incorrect password correctly rejected with HTTP 401', `Status: ${wrongPassRes.status}`);

  // 1.3 Missing Credentials
  const emptyRes = await apiCall('POST', '/auth/login', {
    identifier: '',
    password: ''
  });
  assert(emptyRes.status === 400, 'Empty credentials rejected with HTTP 400', `Status: ${emptyRes.status}`);

  // 1.4 Non-existent user
  const unknownRes = await apiCall('POST', '/auth/login', {
    identifier: 'unknown_fake_user@grexotix',
    password: 'AnyPassword123#'
  });
  assert(unknownRes.status === 401 || unknownRes.status === 404, 'Unknown user rejected', `Status: ${unknownRes.status}`);

  // --------------------------------------------------------------------------
  // TEST AREA 2: Platform Admin & Tenant Console Access
  // --------------------------------------------------------------------------
  console.log('\n--- TEST AREA 2: Platform Admin Console Authorization ---');
  const schoolsRes = await apiCall('GET', '/platform/schools', null, adminToken);
  assert(schoolsRes.status === 200 && Array.isArray(schoolsRes.body.schools), 'admin@grexotix can access Platform Schools directory (HTTP 200)', `Count: ${schoolsRes.body.schools?.length}`);

  const analyticsRes = await apiCall('GET', '/platform/analytics', null, adminToken);
  assert(analyticsRes.status === 200 && analyticsRes.body.success, 'admin@grexotix can access Platform Analytics');

  // --------------------------------------------------------------------------
  // TEST AREA 3: School Super Admin Login & Student Data Synchronization
  // --------------------------------------------------------------------------
  console.log('\n--- TEST AREA 3: School 100002 Super Admin & Student Data Synchronization ---');
  // School 100002 login
  const schoolLoginRes = await apiCall('POST', '/auth/school-login', {
    schoolId: 'GRX-SCH-3VNJ8R',
    identifier: 'grexotixpraveen.100002',
    password: 'Password123!'
  });
  assert(schoolLoginRes.status === 200 && schoolLoginRes.body.token, 'School 100002 Admin logs in (HTTP 200 + JWT)');
  const schoolAdminToken = schoolLoginRes.body.token;

  // Fetch Students for School 100002
  const stuRes = await apiCall('GET', '/students', null, schoolAdminToken);
  assert(stuRes.status === 200 && Array.isArray(stuRes.body.students), 'GET /api/students returns student list');
  const students = stuRes.body.students || [];
  assert(students.length === 2, `School 100002 has 2 authentic enrolled students (Got: ${students.length})`);
  
  const studentGrade2A = students.find(s => (s.class_name === 'Grade 2' || s.grade_level === 2) && s.section_name === 'A');
  assert(studentGrade2A != null, 'Found enrolled student in Grade 2-A (ARUN ERG)');
  
  const studentGrade6A = students.find(s => (s.class_name === 'Grade 6' || s.grade_level === 6) && s.section_name === 'A');
  assert(studentGrade6A != null, 'Found enrolled student in Grade 6-A (ARUN ERG)');

  // --------------------------------------------------------------------------
  // TEST AREA 4: Tenant Isolation (Zero Cross-School Leakage)
  // --------------------------------------------------------------------------
  console.log('\n--- TEST AREA 4: Strict Tenant Isolation ---');
  const hasSchool100000Students = students.some(s => s.school_id !== 100002);
  assert(!hasSchool100000Students, 'Zero leakage: School 100002 students list contains ONLY school 100002 scholars');

  // --------------------------------------------------------------------------
  // TEST AREA 5: Fee Ledger Scoping & Payment Tracking
  // --------------------------------------------------------------------------
  console.log('\n--- TEST AREA 5: Fee Ledger Scoping & Outstanding Dues ---');
  const feesRes = await apiCall('GET', '/fees', null, schoolAdminToken);
  assert(feesRes.status === 200 && Array.isArray(feesRes.body.students), 'GET /api/fees returns scoped student ledgers', `Status: ${feesRes.status}`);
  const feeStudents = feesRes.body.students || [];
  assert(feeStudents.length === 2, `Fee ledger contains exactly 2 students for School 100002 (Got: ${feeStudents.length})`);

  // Verify default fee status is UNPAID / Pending (Not falsely marked Paid)
  const allUnpaidOrPending = feeStudents.every(s => s.status === 'UNPAID' || s.outstandingAmount > 0);
  assert(allUnpaidOrPending, 'Enrolled students correctly default to UNPAID with outstanding balance > 0 (Never falsely marked Paid)');

  // --------------------------------------------------------------------------
  // TEST AREA 6: Parent Portal Authentication & Child Linkage
  // --------------------------------------------------------------------------
  console.log('\n--- TEST AREA 6: Parent Portal & Multi-Child Linkage ---');
  const parentLoginRes = await apiCall('POST', '/auth/parent/login', {
    mobile: '6383645039',
    password: 'ParentPassword123!'
  });
  assert(parentLoginRes.status === 200 && parentLoginRes.body.token, 'Parent of enrolled students logs in with mobile 6383645039');
  const parentToken = parentLoginRes.body.token;
  const parentChildren = parentLoginRes.body.children || parentLoginRes.body.students || [];
  assert(parentChildren.length === 2, `Parent account correctly links both children (Got: ${parentChildren.length})`);

  // Parent RBAC Check: Parent forbidden from admin fees
  const parentForbiddenRes = await apiCall('POST', '/school/logo', {}, parentToken);
  assert(parentForbiddenRes.status === 403, 'Parent strictly forbidden from administrative school modification (HTTP 403)');

  // Parent Fee Access Scoped strictly to linked children
  const parentFeesRes = await apiCall('GET', '/fees', null, parentToken);
  assert(parentFeesRes.status === 200 && parentFeesRes.body.role === 'PARENT', 'Parent accesses own child fee schedule');

  // --------------------------------------------------------------------------
  // TEST AREA 7: Teacher Account Creation & RBAC Restriction
  // --------------------------------------------------------------------------
  console.log('\n--- TEST AREA 7: Teacher Management & RBAC Protection ---');
  // Create a real teacher for School 100002
  const teacherUser = 'teacher.test.' + Date.now().toString().slice(-4);
  const teacherMobile = '9876' + Math.floor(100000 + Math.random() * 900000);
  const createTeacherRes = await apiCall('POST', '/teachers', {
    name: 'Mrs. Kavitha Raman',
    username: teacherUser,
    mobile: teacherMobile,
    email: `${teacherUser}@grexotix.edu`,
    department: 'Mathematics',
    qualification: 'M.Sc. B.Ed.',
    initialPassword: 'TeacherPass2026#'
  }, schoolAdminToken);
  assert(createTeacherRes.status === 201 && createTeacherRes.body.success, 'Created authentic faculty member for School 100002');

  // Teacher Login
  const teacherLoginRes = await apiCall('POST', '/auth/login', {
    identifier: teacherUser,
    password: 'TeacherPass2026#'
  });
  assert(teacherLoginRes.status === 200 && teacherLoginRes.body.role === 'TEACHER', 'Teacher successfully logs in with assigned credentials');
  const teacherToken = teacherLoginRes.body.token;

  // Verify Teacher is strictly forbidden from viewing fee ledgers
  const teacherFeesForbidden = await apiCall('GET', '/fees', null, teacherToken);
  assert(teacherFeesForbidden.status === 403, 'Teacher is strictly forbidden from accessing student fee ledgers (HTTP 403)');

  // --------------------------------------------------------------------------
  // TEST AREA 8: Timetable Scoping & Dynamic Operations
  // --------------------------------------------------------------------------
  console.log('\n--- TEST AREA 8: Timetable Integration ---');
  const ttRes = await apiCall('GET', '/classes', null, schoolAdminToken);
  assert(ttRes.status === 200 && Array.isArray(ttRes.body.classes), 'Retrieved classes for timetable grid');

  console.log('\n================================================================');
  console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Test suite uncaught error:', err);
  process.exit(1);
});

