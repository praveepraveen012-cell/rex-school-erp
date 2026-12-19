const db = require('./database/db');

console.log('=== SCHOOLS ===');
console.log(db.query('SELECT id, name, code FROM schools'));

console.log('=== STUDENTS ===');
console.log(db.query('SELECT id, first_name, last_name, admission_no, class_id, section_id, school_id FROM students'));

console.log('=== CLASSES ===');
console.log(db.query('SELECT id, name, grade_level, school_id FROM classes'));

console.log('=== SECTIONS (first 20) ===');
console.log(db.query('SELECT id, class_id, name, school_id FROM sections LIMIT 20'));

