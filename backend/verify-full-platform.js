const http = require('http');

function post(path, body, token = null) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(data)
    };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api' + path,
      method: 'POST',
      headers
    }, res => {
      let buf = '';
      res.on('data', chunk => buf += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(buf) });
        } catch (e) {
          resolve({ status: res.statusCode, body: buf });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function get(path, token = null) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api' + path,
      method: 'GET',
      headers
    }, res => {
      let buf = '';
      res.on('data', chunk => buf += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(buf) });
        } catch (e) {
          resolve({ status: res.statusCode, body: buf });
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function verifyAll() {
  console.log('================================================================');
  console.log('   GREXOTIX SCHOOL MANAGEMENT PLATFORM - FULL VERIFICATION');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(title, condition, details = '') {
    total++;
    if (condition) {
      passed++;
      console.log(`  ✅ [PASS] ${title}`);
    } else {
      console.error(`  ❌ [FAIL] ${title} - ${details}`);
    }
  }

  // TEST SUITE 1: PLATFORM APP ADMIN AUTHENTICATION
  console.log('--- 1. PLATFORM APP ADMIN CREDENTIALS & LOGIN ---');
  const t1 = await post('/auth/login', {
    identifier: 'admin@grexotix',
    password: 'Grexio@2026#'
  });
  assert('Platform Admin login with admin@grexotix + Grexio@2026# (200 OK)', t1.status === 200 && t1.body.success === true);
  assert('Platform Admin has isPlatformAdmin = true', t1.body.isPlatformAdmin === true);
  assert('Platform Admin has role = SUPER_ADMIN', t1.body.role === 'SUPER_ADMIN');
  assert('Platform Admin school_id is null', t1.body.schoolId === null || t1.body.user?.school_id === null);
  assert('Platform Admin receives valid JWT token', typeof t1.body.token === 'string' && t1.body.token.length > 20);

  const t1Alias = await post('/auth/login', {
    identifier: 'admin@grexotix.com',
    password: 'Grexio@2026#'
  });
  assert('Platform Admin login with admin@grexotix.com alias (200 OK)', t1Alias.status === 200 && t1Alias.body.success === true);

  const t1Bad = await post('/auth/login', {
    identifier: 'admin@grexotix',
    password: 'WrongPassword#999'
  });
  assert('Platform Admin wrong password returns 401 Unauthorized', t1Bad.status === 401);

  const t1Empty = await post('/auth/login', {});
  assert('Empty credentials returns 400 Bad Request', t1Empty.status === 400);

  // TEST SUITE 2: PLATFORM OPERATIONS ENDPOINTS
  console.log('\n--- 2. PLATFORM CONSOLE APIS ---');
  const adminToken = t1.body.token;
  const tAnalytics = await get('/platform/analytics', adminToken);
  assert('Platform Admin GET /platform/analytics (200 OK)', tAnalytics.status === 200 && tAnalytics.body.analytics?.brand === 'Product of Grexio');

  const tSchools = await get('/platform/schools', adminToken);
  assert('Platform Admin GET /platform/schools (200 OK)', tSchools.status === 200 && Array.isArray(tSchools.body.schools));

  const tRegs = await get('/platform/registrations', adminToken);
  assert('Platform Admin GET /platform/registrations (200 OK)', tRegs.status === 200 && Array.isArray(tRegs.body.registrations));

  // TEST SUITE 3: SCHOOL SUPER ADMIN
  console.log('\n--- 3. SCHOOL SUPER ADMIN LOGIN & ISOLATION ---');
  const tSchool = await post('/auth/school-login', {
    schoolId: 'GRX-SCH-3VNJ8R',
    identifier: 'grexotixpraveen.100002',
    password: 'Password123!'
  });
  assert('School Admin login (200 OK)', tSchool.status === 200 && tSchool.body.success === true);
  assert('School Admin school is "xxxyyyy"', tSchool.body.school?.name === 'xxxyyyy');
  assert('School Admin isPlatformAdmin is false (only school features visible)', tSchool.body.isPlatformAdmin === false || !tSchool.body.isPlatformAdmin);
  assert('School Admin has school_id = 100002', tSchool.body.school?.id === 100002 || tSchool.body.user?.school_id === 100002);

  const schoolToken = tSchool.body.token;
  const tStudents = await get('/students', schoolToken);
  assert('School Admin GET /students returns 2 enrolled students', tStudents.status === 200 && tStudents.body.count === 2);
  const stuAdmissions = tStudents.body.students?.map(s => s.admission_no) || [];
  assert('Students include REX-2026-1010 and REX-2026-1008', stuAdmissions.includes('REX-2026-1010') && stuAdmissions.includes('REX-2026-1008'));

  // Tenant isolation check
  const tSchoolTamper = await get('/platform/registrations', schoolToken);
  assert('School Admin CANNOT access Platform Registrations (403 Forbidden)', tSchoolTamper.status === 403);

  // TEST SUITE 4: TEACHER & PARENT AUTHENTICATION
  console.log('\n--- 4. TEACHER & PARENT LOGINS ---');
  const tTeacher = await post('/auth/login', {
    identifier: 'teacher.test.1118',
    password: 'TeacherPassword123!'
  });
  assert('Teacher login with password (200 OK)', tTeacher.status === 200 && tTeacher.body.role === 'TEACHER');

  const tParent = await post('/auth/login', {
    identifier: '6383645039',
    password: 'ParentPassword123!'
  });
  assert('Parent login with mobile + password (200 OK)', tParent.status === 200 && tParent.body.role === 'PARENT');
  assert('Parent linked to 2 children scholars', tParent.body.students?.length === 2);

  // SUMMARY
  console.log('\n================================================================');
  console.log(`  VERIFICATION RESULTS: ${passed}/${total} TESTS PASSED`);
  console.log('================================================================');
  if (passed === total) {
    console.log('  🎉 ALL PLATFORM AUTHENTICATION & DATA TESTS PASSED PERFECTLY!\n');
  } else {
    process.exitCode = 1;
  }
}

verifyAll().catch(e => {
  console.error('Test runner failure:', e);
  process.exitCode = 1;
});
