/**
 * Grexio Demo International School (GREXIODEMO001) Seeder & Reset Utility
 * Usage:
 *   node backend/seed-demo-school.js          -> Create/update demo school & demo data
 *   node backend/seed-demo-school.js --reset  -> Remove GREXIODEMO001 and all its demo records
 */
const bcrypt = require('bcryptjs');
const db = require('./database/db');

const DEMO_CODE = 'GREXIODEMO001';
const DEMO_PASS = 'Grexio@2026Demo';

function removeDemoSchool() {
  const school = db.get('SELECT id FROM schools WHERE code = ?', [DEMO_CODE]);
  if (!school) {
    console.log(`[DEMO] School ${DEMO_CODE} not found. Nothing to remove.`);
    return;
  }
  const sid = school.id;
  const studentIds = db.query('SELECT id FROM students WHERE school_id = ?', [sid]).map(r => r.id);
  const teacherIds = db.query('SELECT id FROM teachers WHERE school_id = ?', [sid]).map(r => r.id);
  const userIds = db.query('SELECT id FROM users WHERE school_id = ?', [sid]).map(r => r.id);

  if (studentIds.length) {
    const ph = studentIds.map(() => '?').join(',');
    db.run(`DELETE FROM attendance WHERE student_id IN (${ph})`, studentIds);
    db.run(`DELETE FROM fee_payments WHERE student_id IN (${ph})`, studentIds);
    db.run(`DELETE FROM exam_results WHERE student_id IN (${ph})`, studentIds);
    db.run(`DELETE FROM homework_submissions WHERE student_id IN (${ph})`, studentIds);
    db.run(`DELETE FROM student_parents WHERE student_id IN (${ph})`, studentIds);
  }
  if (teacherIds.length) {
    const ph = teacherIds.map(() => '?').join(',');
    db.run(`DELETE FROM homework WHERE teacher_id IN (${ph})`, teacherIds);
    db.run(`DELETE FROM teacher_assignments WHERE teacher_id IN (${ph})`, teacherIds);
  }
  db.run('DELETE FROM school_events WHERE school_id = ?', [sid]);
  db.run('DELETE FROM notifications WHERE school_id = ?', [sid]);
  db.run('DELETE FROM students WHERE school_id = ?', [sid]);
  db.run('DELETE FROM teachers WHERE school_id = ?', [sid]);
  db.run("DELETE FROM parents WHERE mobile LIKE '9800000%'");
  db.run('DELETE FROM subjects WHERE school_id = ?', [sid]);
  db.run('DELETE FROM classes WHERE school_id = ?', [sid]);
  if (userIds.length) {
    const ph = userIds.map(() => '?').join(',');
    db.run(`DELETE FROM sessions WHERE user_id IN (${ph})`, userIds);
    db.run(`DELETE FROM users WHERE id IN (${ph})`, userIds);
  }
  db.run('DELETE FROM schools WHERE id = ?', [sid]);
  console.log(`[DEMO] Removed ${DEMO_CODE} (id=${sid}) and all associated demo records.`);
}

if (process.argv.includes('--reset')) {
  removeDemoSchool();
  process.exit(0);
}

// Clean & re-seed idempotently
removeDemoSchool();

const hash = bcrypt.hashSync(DEMO_PASS, 10);
const trialEnds = new Date(Date.now() + 365 * 86400000).toISOString();

// 1. Ensure Academic Year 2026-2027
let ay = db.get('SELECT id FROM academic_years WHERE name = ?', ['2026-2027']);
if (!ay) {
  const ayRes = db.run(
    `INSERT INTO academic_years (name, start_date, end_date, is_current) VALUES ('2026-2027', '2026-04-01', '2027-03-31', 1)`
  );
  ay = { id: ayRes.lastInsertRowid };
}

// 2. Create Demo School
const sRes = db.run(
  `INSERT INTO schools (
    code, name, display_name, email, phone, address, city, state, postal_code, country,
    affiliation_board, school_type, status, subscription_plan, subscription_status, selected_plan,
    trial_starts_at, trial_ends_at, subscription_starts_at, subscription_ends_at,
    teacher_limit, student_limit, verified_payment_ref, billing_cycle
  ) VALUES (
    ?, 'Grexio Demo International School', 'Grexio Demo International School',
    'demo.school@grexio.com', '9800000000', 'Avinashi Road, Peelamedu',
    'Coimbatore', 'Tamil Nadu', '641004', 'India',
    'CBSE', 'CBSE', 'ACTIVE', 'DEMO_TESTING', 'DEMO_TESTING', 'DEMO_TESTING',
    CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, ?,
    50, 500, 'DEMO-TESTING-NO-PAYMENT', 'ANNUAL'
  )`,
  [DEMO_CODE, trialEnds, trialEnds]
);
const schoolId = sRes.lastInsertRowid;
db.seedClassesAndSections(schoolId);

// Helper to resolve class/section
function getClsSec(grade, secName) {
  const cls = db.get('SELECT id, name FROM classes WHERE school_id = ? AND grade_level = ?', [schoolId, grade]);
  const sec = cls ? db.get('SELECT id, name FROM sections WHERE class_id = ? AND name = ?', [cls.id, secName]) : null;
  return { cls, sec };
}

// 3. School Admin Account
const adminRes = db.run(
  `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id)
   VALUES ('demo.admin@grexio.com', 'demo.admin@grexio.com', '9800000001', ?, 'SCHOOL_ADMIN', 'active', ?)`,
  [hash, schoolId]
);
const adminUserId = adminRes.lastInsertRowid;

// 4. Subjects
const subjectDefs = [
  { name: 'Mathematics', code: 'DEMO-MATH' },
  { name: 'English', code: 'DEMO-ENG' },
  { name: 'Science', code: 'DEMO-SCI' }
];
const subjects = {};
for (const sub of subjectDefs) {
  const r = db.run('INSERT INTO subjects (school_id, name, code) VALUES (?, ?, ?)', [schoolId, sub.name, sub.code]);
  subjects[sub.code] = r.lastInsertRowid;
}

// 5. Three Demo Teachers (including Demo Teacher assigned to Standard 1-A and Standard 2-A)
const teacherDefs = [
  {
    username: 'demo.teacher@grexio.com',
    emp: 'DEMO-TCH-01',
    name: 'Demo Teacher',
    mobile: '9800000101',
    dept: 'Mathematics',
    assignments: [
      { grade: 1, sec: 'A', sub: 'DEMO-MATH' },
      { grade: 2, sec: 'A', sub: 'DEMO-MATH' }
    ]
  },
  {
    username: 'demo.teacher2@grexio.com',
    emp: 'DEMO-TCH-02',
    name: 'Demo English Faculty',
    mobile: '9800000102',
    dept: 'English',
    assignments: [{ grade: 1, sec: 'B', sub: 'DEMO-ENG' }]
  },
  {
    username: 'demo.teacher3@grexio.com',
    emp: 'DEMO-TCH-03',
    name: 'Demo Science Faculty',
    mobile: '9800000103',
    dept: 'Science',
    assignments: [{ grade: 2, sec: 'B', sub: 'DEMO-SCI' }]
  }
];

const teacherIds = {};
for (const t of teacherDefs) {
  const uRes = db.run(
    `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id)
     VALUES (?, ?, ?, ?, 'TEACHER', 'active', ?)`,
    [t.username, t.username, t.mobile, hash, schoolId]
  );
  const trRes = db.run(
    `INSERT INTO teachers (school_id, user_id, employee_id, name, mobile, email, department, qualification, status, mobile_verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'M.Sc., B.Ed. (DEMO)', 'active', 1)`,
    [schoolId, uRes.lastInsertRowid, t.emp, t.name, t.mobile, t.username, t.dept]
  );
  teacherIds[t.emp] = trRes.lastInsertRowid;
  for (const a of t.assignments) {
    const { cls, sec } = getClsSec(a.grade, a.sec);
    if (cls && sec) {
      db.run(
        `INSERT INTO teacher_assignments (teacher_id, class_id, section_id, subject_id) VALUES (?, ?, ?, ?)`,
        [trRes.lastInsertRowid, cls.id, sec.id, subjects[a.sub]]
      );
    }
  }
}

// 6. Demo Parent Account
const parentUserRes = db.run(
  `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id)
   VALUES ('demo.parent@grexio.com', 'demo.parent@grexio.com', '9800000201', ?, 'PARENT', 'active', ?)`,
  [hash, schoolId]
);
const parentRes = db.run(
  `INSERT INTO parents (user_id, name, mobile, email, address)
   VALUES (?, 'Demo Parent', '9800000201', 'demo.parent@grexio.com', 'Coimbatore, Tamil Nadu')`,
  [parentUserRes.lastInsertRowid]
);
const demoParentId = parentRes.lastInsertRowid;

// 7. 12 Demo Students across Standard 1-A, Standard 1-B, Standard 2-A
const studentDefs = [
  { adm: 'DEMO-001', roll: '101', first: 'Demo Aarav', last: 'Karthik', grade: 1, sec: 'A', gender: 'male', linkedToDemoParent: true },
  { adm: 'DEMO-002', roll: '102', first: 'Demo Diya', last: 'Sundar', grade: 1, sec: 'A', gender: 'female' },
  { adm: 'DEMO-003', roll: '103', first: 'Demo Rohan', last: 'Mehta', grade: 1, sec: 'A', gender: 'male' },
  { adm: 'DEMO-004', roll: '104', first: 'Demo Ananya', last: 'Rao', grade: 1, sec: 'A', gender: 'female' },
  { adm: 'DEMO-005', roll: '105', first: 'Demo Kabir', last: 'Nambiar', grade: 1, sec: 'A', gender: 'male' },
  { adm: 'DEMO-006', roll: '106', first: 'Demo Meera', last: 'Krishnan', grade: 1, sec: 'A', gender: 'female' },
  { adm: 'DEMO-007', roll: '107', first: 'Demo Vivaan', last: 'Sekhar', grade: 1, sec: 'B', gender: 'male' },
  { adm: 'DEMO-008', roll: '108', first: 'Demo Ishaan', last: 'Babu', grade: 1, sec: 'B', gender: 'male' },
  { adm: 'DEMO-009', roll: '201', first: 'Demo Saanvi', last: 'Menon', grade: 2, sec: 'A', gender: 'female' },
  { adm: 'DEMO-010', roll: '202', first: 'Demo Aditya', last: 'Varma', grade: 2, sec: 'A', gender: 'male' },
  { adm: 'DEMO-011', roll: '203', first: 'Demo Nisha', last: 'Prasad', grade: 2, sec: 'A', gender: 'female' },
  { adm: 'DEMO-012', roll: '204', first: 'Demo Siddharth', last: 'Iyer', grade: 2, sec: 'A', gender: 'male' }
];

const insertedStudents = [];
for (let i = 0; i < studentDefs.length; i++) {
  const s = studentDefs[i];
  const { cls, sec } = getClsSec(s.grade, s.sec);
  let pId = demoParentId;
  let pName = 'Demo Parent';
  let pMob = '9800000201';
  if (!s.linkedToDemoParent) {
    pMob = `98000003${String(i).padStart(2, '0')}`;
    pName = `Demo Guardian ${s.adm}`;
    const pr = db.run(
      `INSERT INTO parents (name, mobile, email, address) VALUES (?, ?, ?, 'Coimbatore, Tamil Nadu')`,
      [pName, pMob, `guardian.${s.adm.toLowerCase()}@grexio.com`]
    );
    pId = pr.lastInsertRowid;
  }
  const stRes = db.run(
    `INSERT INTO students (
      school_id, admission_no, roll_no, first_name, last_name, dob, gender,
      class_id, section_id, academic_year_id, parent_id, father_name, guardian_name, parent_mobile,
      communication_address, permanent_address, status, admission_date
    ) VALUES (?, ?, ?, ?, ?, '2019-06-15', ?, ?, ?, ?, ?, ?, ?, ?, 'Coimbatore, Tamil Nadu', 'Coimbatore, Tamil Nadu', 'active', '2026-04-01')`,
    [schoolId, s.adm, s.roll, s.first, s.last, s.gender, cls.id, sec.id, ay.id, pId, pName, pName, pMob]
  );
  db.run(
    `INSERT INTO student_parents (student_id, parent_id, is_primary) VALUES (?, ?, 1)`,
    [stRes.lastInsertRowid, pId]
  );
  insertedStudents.push({ id: stRes.lastInsertRowid, classId: cls.id, sectionId: sec.id, parentId: pId, ...s });
}

// 8. Attendance records for multiple dates (today, yesterday, 2 days ago)
const dates = [0, 1, 2].map(d => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10));
for (const dt of dates) {
  insertedStudents.forEach((st, idx) => {
    const status = (idx % 7 === 5 && dt === dates[1]) ? 'absent' : (idx % 9 === 4 ? 'late' : 'present');
    db.run(
      `INSERT INTO attendance (student_id, class_id, section_id, date, status, marked_by_teacher_id, remarks)
       VALUES (?, ?, ?, ?, ?, ?, 'DEMO Attendance Record')`,
      [st.id, st.classId, st.sectionId, dt, status, teacherIds['DEMO-TCH-01']]
    );
  });
}

// 9. Homework records for Standard 1-A and Standard 2-A
const { cls: cls1, sec: sec1A } = getClsSec(1, 'A');
const { cls: cls2, sec: sec2A } = getClsSec(2, 'A');
const today = dates[0];
const nextWeek = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);

db.run(
  `INSERT INTO homework (class_id, section_id, subject_id, teacher_id, title, description, assigned_date, due_date, status, send_mode)
   VALUES (?, ?, ?, ?, 'DEMO: Number Bonds & Addition (1 to 20)', 'Complete workbook pages 12-14 neatly.', ?, ?, 'SENT', 'MANUAL')`,
  [cls1.id, sec1A.id, subjects['DEMO-MATH'], teacherIds['DEMO-TCH-01'], today, nextWeek]
);
db.run(
  `INSERT INTO homework (class_id, section_id, subject_id, teacher_id, title, description, assigned_date, due_date, status, send_mode)
   VALUES (?, ?, ?, ?, 'DEMO: Multiplication Tables 2 to 5', 'Write and revise tables 2 to 5 in homework notebook.', ?, ?, 'SENT', 'MANUAL')`,
  [cls2.id, sec2A.id, subjects['DEMO-MATH'], teacherIds['DEMO-TCH-01'], today, nextWeek]
);

// 10. Fee structures & fee payments
const fs1 = db.run(
  `INSERT INTO fee_structures (academic_year_id, class_id, term_name, total_amount, due_date)
   VALUES (?, ?, 'Term 1 Tuition Fee (DEMO)', 25000, '2026-07-15')`,
  [ay.id, cls1.id]
).lastInsertRowid;
const fs2 = db.run(
  `INSERT INTO fee_structures (academic_year_id, class_id, term_name, total_amount, due_date)
   VALUES (?, ?, 'Term 1 Tuition Fee (DEMO)', 28000, '2026-07-15')`,
  [ay.id, cls2.id]
).lastInsertRowid;

insertedStudents.forEach((st, idx) => {
  const total = st.grade === 1 ? 25000 : 28000;
  const fsId = st.grade === 1 ? fs1 : fs2;
  const paid = idx % 3 === 0 ? total : (idx % 3 === 1 ? 15000 : 0);
  const status = paid === total ? 'PAID' : (paid > 0 ? 'PARTIAL' : 'PENDING');
  if (paid > 0) {
    db.run(
      `INSERT INTO fee_payments (student_id, fee_structure_id, amount_paid, total_fees, pending_amount, payment_type, payment_mode, transaction_ref, status, parent_id, created_by, receipt_no)
       VALUES (?, ?, ?, ?, ?, ?, 'ONLINE_UPI', ?, ?, ?, ?, ?)`,
      [st.id, fsId, paid, total, total - paid, paid === total ? 'FULL' : 'SPLIT', `DEMO-TXN-${st.adm}`, status, st.parentId, adminUserId, `DEMO-RCP-${st.adm}`]
    );
  }
});

// 11. Exams & Results
const exam1 = db.run(
  `INSERT INTO exams (title, exam_type, class_id, subject_id, academic_year_id, exam_date, start_time, end_time, total_marks, passing_marks, status, created_by)
   VALUES ('DEMO Unit Test 1 - Mathematics', 'UNIT_TEST', ?, ?, ?, ?, '09:30 AM', '10:30 AM', 100, 40, 'PUBLISHED', ?)`,
  [cls1.id, subjects['DEMO-MATH'], ay.id, dates[2], adminUserId]
).lastInsertRowid;

insertedStudents.filter(s => s.grade === 1).forEach((st, idx) => {
  const marks = 94 - idx * 4;
  const grade = marks >= 90 ? 'A1' : (marks >= 80 ? 'A2' : 'B1');
  db.run(
    `INSERT INTO exam_results (exam_id, student_id, marks_obtained, max_marks, percentage, grade, pass_status, rank, remarks, evaluated_by)
     VALUES (?, ?, ?, 100, ?, ?, 'PASS', ?, 'DEMO Evaluated Result', ?)`,
    [exam1, st.id, marks, marks, grade, idx + 1, adminUserId]
  );
});

// 12. School Announcements / Notifications & Events
db.run(
  `INSERT INTO notifications (school_id, title, message, type, priority, target_audience, status, created_by)
   VALUES (?, 'DEMO: Welcome to Academic Year 2026-2027', 'Grexio Demo International School classes and smart attendance are active.', 'announcement', 'high', 'all', 'active', ?)`,
  [schoolId, adminUserId]
);
db.run(
  `INSERT INTO notifications (school_id, title, message, type, priority, target_audience, status, created_by)
   VALUES (?, 'DEMO: Parent-Teacher Meeting Notice', 'PTM for Standard 1 and Standard 2 is scheduled this Saturday at 10:00 AM.', 'event', 'medium', 'parents', 'active', ?)`,
  [schoolId, adminUserId]
);

db.run(
  `INSERT INTO school_events (school_id, title, description, category, event_date, start_time, end_time, venue, streaming_method, audience_type, status, created_by)
   VALUES (?, 'DEMO Annual Day Celebration 2026', 'Cultural programmes and student awards for Grexio Demo International School.', 'Annual Day celebrations', ?, '10:00', '12:30', 'Main Auditorium, Coimbatore', 'youtube_url', 'entire_school', 'Scheduled', ?)`,
  [schoolId, nextWeek, adminUserId]
);

console.log(`[DEMO] Successfully seeded ${DEMO_CODE} (school_id=${schoolId}): 3 teachers, ${insertedStudents.length} students, attendance (${dates.length} days), homework, fees, exams, announcements, and events.`);
