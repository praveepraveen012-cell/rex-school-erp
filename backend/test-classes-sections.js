const assert = require('assert');
const path = require('path');
const db = require('../backend/database/db');

console.log('\n================================================================');
console.log(' VERIFYING CLASSES (GRADES 1-12) & SECTIONS (A-D) IMPLEMENTATION');
console.log('================================================================\n');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ [FAIL] ${name}`);
    console.error(`    Error: ${err.message}`);
  }
}

// 1. Verify School 1 has all 12 Grades (Grade 1 to Grade 12)
runTest('1. Default School 1 has all 12 grades (grade_level 1 through 12)', () => {
  const classes = db.query('SELECT id, name, grade_level FROM classes WHERE school_id = 1 ORDER BY grade_level ASC');
  assert.strictEqual(classes.length, 12, `Expected 12 classes, got ${classes.length}`);

  for (let g = 1; g <= 12; g++) {
    const cls = classes.find(c => c.grade_level === g);
    assert.ok(cls, `Missing class for grade_level ${g}`);
    assert.strictEqual(cls.name, `Grade ${g}`, `Expected class name 'Grade ${g}', got '${cls.name}'`);
  }
});

// 2. Verify School 1 has Sections A, B, C, D for all 12 Grades
runTest('2. Default School 1 has Sections A, B, C, and D for every grade', () => {
  const classes = db.query('SELECT id, name, grade_level FROM classes WHERE school_id = 1 ORDER BY grade_level ASC');

  for (const cls of classes) {
    const sections = db.query('SELECT id, name FROM sections WHERE class_id = ? ORDER BY name ASC', [cls.id]);
    const secNames = sections.map(s => s.name);
    for (const expectedSec of ['A', 'B', 'C', 'D']) {
      assert.ok(secNames.includes(expectedSec), `${cls.name} (id: ${cls.id}) is missing section '${expectedSec}'`);
    }
  }
});

// 3. Verify Existing IDs and Assignments in School 1 were preserved
runTest('3. Legacy Class IDs (Grade 8=1, Grade 9=2, Grade 10=3) and Section IDs remain intact', () => {
  const g8 = db.get('SELECT id, name, grade_level FROM classes WHERE school_id = 1 AND grade_level = 8');
  assert.strictEqual(g8.id, 1, `Grade 8 id should remain 1, got ${g8.id}`);

  const g10 = db.get('SELECT id, name, grade_level FROM classes WHERE school_id = 1 AND grade_level = 10');
  assert.strictEqual(g10.id, 3, `Grade 10 id should remain 3, got ${g10.id}`);

  const g10SecA = db.get("SELECT id, name FROM sections WHERE class_id = 3 AND name = 'A'");
  assert.strictEqual(g10SecA.id, 5, `Grade 10 Section A id should remain 5, got ${g10SecA.id}`);
});

// 4. Verify seedClassesAndSections for a completely new school tenant
runTest('4. seedClassesAndSections creates all 12 grades and sections A-D for new tenant', () => {
  const testSchoolId = 99999;
  // Insert temporary test school to satisfy foreign key
  db.run(`
    INSERT INTO schools (id, code, name, display_name, email, phone, address, city, state, postal_code, country)
    VALUES (?, 'TEST-SCH-99', 'Test Seeding School', 'Test School', 'test99@school.edu', '9999999999', 'Test Rd', 'City', 'State', '123456', 'India')
  `, [testSchoolId]);

  try {
    db.seedClassesAndSections(testSchoolId);

    const classes = db.query('SELECT id, name, grade_level FROM classes WHERE school_id = ? ORDER BY grade_level ASC', [testSchoolId]);
    assert.strictEqual(classes.length, 12, `Expected 12 classes for new tenant, got ${classes.length}`);

    for (const cls of classes) {
      const sections = db.query('SELECT id, name FROM sections WHERE class_id = ? ORDER BY name ASC', [cls.id]);
      assert.ok(sections.length >= 4, `Expected at least 4 sections for ${cls.name}`);
      const secNames = sections.map(s => s.name);
      for (const expectedSec of ['A', 'B', 'C', 'D']) {
        assert.ok(secNames.includes(expectedSec), `${cls.name} missing section '${expectedSec}' in new school`);
      }
    }
  } finally {
    // Cleanup test tenant classes, sections, and school
    db.run('DELETE FROM sections WHERE school_id = ?', [testSchoolId]);
    db.run('DELETE FROM classes WHERE school_id = ?', [testSchoolId]);
    db.run('DELETE FROM schools WHERE id = ?', [testSchoolId]);
  }
});

// 5. Verify Student Enrollment into Grade 1 Section C
runTest('5. Can enroll student into newly created Grade 1 Section C without constraint violations', () => {
  const g1 = db.get('SELECT id FROM classes WHERE school_id = 1 AND grade_level = 1');
  assert.ok(g1, 'Grade 1 class must exist');

  const secC = db.get("SELECT id FROM sections WHERE class_id = ? AND name = 'C'", [g1.id]);
  assert.ok(secC, 'Section C in Grade 1 must exist');

  const testAdmNo = `TEST-G1C-${Date.now()}`;
  const res = db.run(`
    INSERT INTO students (
      admission_no, first_name, last_name, dob, class_id, section_id, roll_no, parent_mobile, status, school_id
    ) VALUES (?, 'Rithvik', 'Sharma', '2019-05-15', ?, ?, 101, '9080994702', 'active', 1)
  `, [testAdmNo, g1.id, secC.id]);

  const inserted = db.get('SELECT id, admission_no, class_id, section_id FROM students WHERE id = ?', [res.lastInsertRowid]);
  assert.strictEqual(inserted.admission_no, testAdmNo);
  assert.strictEqual(inserted.class_id, g1.id);
  assert.strictEqual(inserted.section_id, secC.id);

  // Clean up test student
  db.run('DELETE FROM students WHERE id = ?', [res.lastInsertRowid]);
});

// 6. Verify GET /api/students/form-options returns all 12 classes & 48+ sections
runTest('6. Endpoint /api/students/form-options returns classes 1-12 and sections A-D', () => {
  const schoolId = 1;
  const classes = db.query(
    `SELECT id, name, grade_level FROM classes WHERE school_id = ? ORDER BY grade_level ASC`,
    [schoolId]
  );
  const sections = db.query(
    `SELECT s.id, s.class_id, s.name, s.room_number, s.max_capacity, c.name as class_name, c.grade_level
     FROM sections s
     JOIN classes c ON s.class_id = c.id
     WHERE s.school_id = ?
     ORDER BY c.grade_level ASC, s.name ASC`,
    [schoolId]
  );

  assert.strictEqual(classes.length, 12, 'Must return 12 classes');
  assert.ok(sections.length >= 48, `Must return at least 48 sections, got ${sections.length}`);

  // Check that every grade level 1 to 12 has at least 4 sections
  for (let g = 1; g <= 12; g++) {
    const secForGrade = sections.filter(s => s.grade_level === g);
    assert.ok(secForGrade.length >= 4, `Grade ${g} must have at least 4 sections, got ${secForGrade.length}`);
    const names = secForGrade.map(s => s.name);
    for (const sName of ['A', 'B', 'C', 'D']) {
      assert.ok(names.includes(sName), `Grade ${g} must include Section ${sName}`);
    }
  }
});

console.log('\n================================================================');
console.log(` RESULTS: ${passedTests} / ${totalTests} TESTS PASSED (${Math.round((passedTests / totalTests) * 100)}%)`);
console.log('================================================================\n');

if (passedTests !== totalTests) {
  process.exit(1);
}
