const bcrypt = require('bcryptjs');
const db = require('./database/db');

const schoolCode = 'GRX-TEST-001';
const schoolEmail = 'testschool@grexio.edu';
const adminEmail = 'admin@testschool.edu';
const adminPass = 'Test@1234';
const hash = bcrypt.hashSync(adminPass, 10);
const trialEnds = new Date(Date.now() + 30 * 86400000).toISOString();

let school = db.get('SELECT * FROM schools WHERE code = ? OR email = ?', [schoolCode, schoolEmail]);
if (!school) {
  const sRes = db.run(
    `INSERT INTO schools (code, name, display_name, email, phone, address, city, state, postal_code, country, affiliation_board, status, subscription_status, trial_starts_at, trial_ends_at)
     VALUES (?, 'Grexio Test International School', 'Grexio Test International School', ?, '9899900000', '100 Testing Campus Road', 'Bengaluru', 'Karnataka', '560001', 'India', 'CBSE', 'ACTIVE', 'TRIAL_ACTIVE', CURRENT_TIMESTAMP, ?)`,
    [schoolCode, schoolEmail, trialEnds]
  );
  school = db.get('SELECT * FROM schools WHERE id = ?', [sRes.lastInsertRowid]);
} else {
  db.run(`UPDATE schools SET status = 'ACTIVE', subscription_status = 'TRIAL_ACTIVE', trial_ends_at = ? WHERE id = ?`, [trialEnds, school.id]);
}

db.seedClassesAndSections(school.id);

// School Admin User (active, no verification needed)
let adminUser = db.get('SELECT * FROM users WHERE email = ? OR username = ?', [adminEmail, adminEmail]);
if (!adminUser) {
  db.run(
    `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id)
     VALUES (?, ?, '9899900000', ?, 'SCHOOL_ADMIN', 'active', ?)`,
    [adminEmail, adminEmail, hash, school.id]
  );
} else {
  db.run(`UPDATE users SET password_hash = ?, role = 'SCHOOL_ADMIN', status = 'active', school_id = ? WHERE id = ?`, [hash, school.id, adminUser.id]);
}

// Ensure 5 subjects exist for this school
const subjectNames = [
  { name: 'Mathematics', code: 'MATH' },
  { name: 'Science', code: 'SCI' },
  { name: 'English', code: 'ENG' },
  { name: 'Social Studies', code: 'SST' },
  { name: 'Computer Science', code: 'CS' }
];
const subjectIds = [];
for (const sub of subjectNames) {
  let row = db.get('SELECT id FROM subjects WHERE school_id = ? AND name = ?', [school.id, sub.name]);
  if (!row) {
    const r = db.run('INSERT INTO subjects (school_id, name, code) VALUES (?, ?, ?)', [school.id, sub.name, sub.code]);
    subjectIds.push(r.lastInsertRowid);
  } else {
    subjectIds.push(row.id);
  }
}

// 5 Teachers in different departments & assigned to different classes
const teachersSeed = [
  { emp: 'TCH-T01', name: 'Mrs. Ananya Sharma', mobile: '9811100001', email: 'ananya@testschool.edu', dept: 'Mathematics', grade: 1, sec: 'A', subIdx: 0 },
  { emp: 'TCH-T02', name: 'Mr. Vikram Nair', mobile: '9811100002', email: 'vikram@testschool.edu', dept: 'Science', grade: 3, sec: 'A', subIdx: 1 },
  { emp: 'TCH-T03', name: 'Ms. Meera Iyer', mobile: '9811100003', email: 'meera@testschool.edu', dept: 'English', grade: 5, sec: 'B', subIdx: 2 },
  { emp: 'TCH-T04', name: 'Mr. Arjun Reddy', mobile: '9811100004', email: 'arjun@testschool.edu', dept: 'Social Studies', grade: 8, sec: 'A', subIdx: 3 },
  { emp: 'TCH-T05', name: 'Mrs. Kavitha Menon', mobile: '9811100005', email: 'kavitha@testschool.edu', dept: 'Computer Science', grade: 10, sec: 'A', subIdx: 4 }
];

for (const t of teachersSeed) {
  let u = db.get('SELECT id FROM users WHERE email = ? OR mobile = ?', [t.email, t.mobile]);
  if (!u) {
    const ur = db.run(
      `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'TEACHER', 'active', ?)`,
      [t.email, t.email, t.mobile, hash, school.id]
    );
    u = { id: ur.lastInsertRowid };
  }
  let tr = db.get('SELECT id FROM teachers WHERE school_id = ? AND employee_id = ?', [school.id, t.emp]);
  if (!tr) {
    const tres = db.run(
      `INSERT INTO teachers (school_id, user_id, employee_id, name, mobile, email, department, qualification, status, mobile_verified) VALUES (?, ?, ?, ?, ?, ?, ?, 'M.Sc., B.Ed.', 'active', 1)`,
      [school.id, u.id, t.emp, t.name, t.mobile, t.email, t.dept]
    );
    tr = { id: tres.lastInsertRowid };
  }
  const cls = db.get('SELECT id FROM classes WHERE school_id = ? AND grade_level = ?', [school.id, t.grade]);
  const sec = cls ? db.get('SELECT id FROM sections WHERE class_id = ? AND name = ?', [cls.id, t.sec]) : null;
  if (cls && sec) {
    const existsAssign = db.get('SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND section_id = ?', [tr.id, cls.id, sec.id]);
    if (!existsAssign) {
      db.run('INSERT INTO teacher_assignments (teacher_id, class_id, section_id, subject_id) VALUES (?, ?, ?, ?)', [tr.id, cls.id, sec.id, subjectIds[t.subIdx]]);
    }
  }
}

// 5 Students in 5 different classes
const studentsSeed = [
  { adm: 'GRX-T-101', roll: '1', first: 'Aarav', last: 'Kumar', dob: '2019-05-14', gender: 'male', grade: 1, sec: 'A', pName: 'Rajesh Kumar', pMob: '9822200001', pEmail: 'parent1@testschool.edu' },
  { adm: 'GRX-T-102', roll: '2', first: 'Diya', last: 'Patel', dob: '2017-08-22', gender: 'female', grade: 3, sec: 'A', pName: 'Nitin Patel', pMob: '9822200002', pEmail: 'parent2@testschool.edu' },
  { adm: 'GRX-T-103', roll: '3', first: 'Rohan', last: 'Verma', dob: '2015-03-10', gender: 'male', grade: 5, sec: 'B', pName: 'Sanjay Verma', pMob: '9822200003', pEmail: 'parent3@testschool.edu' },
  { adm: 'GRX-T-104', roll: '4', first: 'Sneha', last: 'Nair', dob: '2012-11-05', gender: 'female', grade: 8, sec: 'A', pName: 'Prakash Nair', pMob: '9822200004', pEmail: 'parent4@testschool.edu' },
  { adm: 'GRX-T-105', roll: '5', first: 'Kabir', last: 'Singh', dob: '2010-01-19', gender: 'male', grade: 10, sec: 'A', pName: 'Harpreet Singh', pMob: '9822200005', pEmail: 'parent5@testschool.edu' }
];

for (const st of studentsSeed) {
  let pu = db.get('SELECT id FROM users WHERE mobile = ? OR email = ?', [st.pMob, st.pEmail]);
  if (!pu) {
    const pur = db.run(
      `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id) VALUES (?, ?, ?, ?, 'PARENT', 'active', ?)`,
      [st.pEmail, st.pEmail, st.pMob, hash, school.id]
    );
    pu = { id: pur.lastInsertRowid };
  }
  let par = db.get('SELECT id FROM parents WHERE mobile = ?', [st.pMob]);
  if (!par) {
    const pr = db.run(
      'INSERT INTO parents (user_id, name, mobile, email, school_id, mobile_verified) VALUES (?, ?, ?, ?, ?, 1)',
      [pu.id, st.pName, st.pMob, st.pEmail, school.id]
    );
    par = { id: pr.lastInsertRowid };
  }
  const cls = db.get('SELECT id FROM classes WHERE school_id = ? AND grade_level = ?', [school.id, st.grade]);
  const sec = cls ? db.get('SELECT id FROM sections WHERE class_id = ? AND name = ?', [cls.id, st.sec]) : null;
  let stu = db.get('SELECT id FROM students WHERE admission_no = ?', [st.adm]);
  if (!stu && cls && sec) {
    const sr = db.run(
      `INSERT INTO students (school_id, admission_no, roll_no, first_name, last_name, dob, gender, class_id, section_id, parent_id, parent_mobile, parent_email, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [school.id, st.adm, st.roll, st.first, st.last, st.dob, st.gender, cls.id, sec.id, par.id, st.pMob, st.pEmail]
    );
    db.run(`INSERT OR IGNORE INTO student_parents (student_id, parent_id, relationship) VALUES (?, ?, 'Parent')`, [sr.lastInsertRowid, par.id]);
  }
}

console.log('Seeded test school:', { id: school.id, code: school.code, adminEmail, adminPass });
console.log('Students count:', db.get('SELECT COUNT(*) as c FROM students WHERE school_id = ?', [school.id]).c);
console.log('Teachers count:', db.get('SELECT COUNT(*) as c FROM teachers WHERE school_id = ?', [school.id]).c);
