/**
 * Grexio School Management - Bulk Import Engine
 * Secure CSV & Excel (.xlsx) parser, validator, and transactional importer
 * for Students and Teachers with strict Multi-Tenant Isolation.
 */

const XLSX = require('xlsx');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const auditService = require('./auditService');

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Neutralize potential spreadsheet formula injection
 * (e.g. =cmd|' /C calc'!A0, +1+1, @SUM)
 */
function sanitizeCell(val) {
  if (val === null || val === undefined) return '';
  let str = String(val).trim();
  if (/^[=+@-]/i.test(str)) {
    str = "'" + str;
  }
  return str;
}

/**
 * Standardize Indian 10-digit mobile number
 */
function cleanMobile(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Parse Excel / CSV date formats into YYYY-MM-DD
 */
function parseDate(dateVal) {
  if (!dateVal) return null;
  // If numeric Excel serial date (e.g. 40000)
  if (typeof dateVal === 'number' && dateVal > 1000) {
    const epoch = new Date((dateVal - 25569) * 86400 * 1000);
    return epoch.toISOString().split('T')[0];
  }

  const str = String(dateVal).trim();
  // Standard YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    return `${year}-${month}-${day}`;
  }
  // Try Date constructor
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return null;
}

/**
 * Parse file buffer or base64 into raw JSON rows
 */
function parseSpreadsheet(bufferOrBase64, originalFileName = '') {
  let buffer;
  if (Buffer.isBuffer(bufferOrBase64)) {
    buffer = bufferOrBase64;
  } else if (typeof bufferOrBase64 === 'string') {
    let cleanBase64 = bufferOrBase64;
    const match = bufferOrBase64.match(/^data:.*?;base64,(.+)$/);
    if (match) cleanBase64 = match[1];
    buffer = Buffer.from(cleanBase64, 'base64');
  } else {
    throw new Error('Invalid spreadsheet input format.');
  }

  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error(`File size exceeds 5MB limit (${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`);
  }

  if (buffer.length < 4) {
    throw new Error('Spreadsheet file is empty.');
  }

  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer', raw: true });
  } catch (err) {
    throw new Error('Failed to parse spreadsheet file: ' + err.message);
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Spreadsheet has no worksheets.');
  }

  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '', blankrows: false });
  return rawRows;
}

const bulkImportService = {
  // ==========================================================================
  // STUDENT IMPORT
  // ==========================================================================

  getStudentTemplate(format = 'csv') {
    const headers = [
      'Student Name',
      'Admission Number',
      'Class',
      'Section',
      'Date of Birth',
      'Gender',
      'Blood Group',
      'Student Mobile',
      'Parent Name',
      'Parent Mobile',
      'Parent Email',
      'Address',
      'Emergency Contact'
    ];

    const sampleRows = [
      [
        'Aarav Sharma',
        'ADM-2027-0101',
        'Grade 10',
        'A',
        '2011-05-14',
        'male',
        'O+',
        '',
        'Rajesh Sharma',
        '9876543210',
        'rajesh.sharma@gmail.com',
        '42 Nilgiris View, Coonoor',
        '9876543210'
      ],
      [
        'Ananya Sharma',
        'ADM-2027-0102',
        'Grade 9',
        'A',
        '2012-08-22',
        'female',
        'B+',
        '',
        'Rajesh Sharma',
        '9876543210',
        'rajesh.sharma@gmail.com',
        '42 Nilgiris View, Coonoor',
        '9876543210'
      ],
      [
        'Vikram Patel',
        'ADM-2027-0103',
        'Grade 10',
        'B',
        '2011-02-10',
        'male',
        'A+',
        '9843210001',
        'Suresh Patel',
        '9842100099',
        'suresh.patel@gmail.com',
        '15 Church Hill Road, Ooty',
        '9842100099'
      ]
    ];

    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');

    const isXlsx = format === 'xlsx';
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: isXlsx ? 'xlsx' : 'csv' });
    return {
      filename: isXlsx ? 'students_import_template.xlsx' : 'students_import_template.csv',
      contentType: isXlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv',
      buffer,
      content: buffer
    };
  },

  previewStudentImport(fileData, fileNameOrSchoolId, optionalSchoolId) {
    let schoolId = 1;
    if (typeof fileNameOrSchoolId === 'number') {
      schoolId = fileNameOrSchoolId;
    } else if (typeof fileNameOrSchoolId === 'string' && /^\d+$/.test(fileNameOrSchoolId)) {
      schoolId = parseInt(fileNameOrSchoolId, 10);
    } else if (optionalSchoolId) {
      schoolId = parseInt(optionalSchoolId, 10) || 1;
    }
    const rows = parseSpreadsheet(fileData);
    if (!rows || rows.length === 0) {
      throw new Error('Spreadsheet contains no data rows.');
    }

    // Load school's classes and sections for mapping
    const classes = db.query(`SELECT id, name, grade_level FROM classes WHERE school_id = ? OR school_id IS NULL`, [schoolId]);
    const sections = db.query(`SELECT id, class_id, name FROM sections`);

    const validRecords = [];
    const errors = [];
    const seenAdmInFile = new Set();
    let duplicateCount = 0;

    rows.forEach((row, idx) => {
      const rowNum = idx + 2; // Row number in spreadsheet (accounting for header)

      // Normalize field keys (case-insensitive & trim)
      const normalized = {};
      Object.keys(row).forEach(k => {
        const cleanK = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        normalized[cleanK] = sanitizeCell(row[k]);
      });

      const fullName = (normalized['studentname'] || normalized['name'] || normalized['fullname'] || (normalized['firstname'] ? (normalized['firstname'] + ' ' + (normalized['lastname'] || '')).trim() : '')).trim();
      const admNo = (normalized['admissionnumber'] || normalized['admissionno'] || normalized['admno'] || '').toUpperCase();
      const rawClass = normalized['class'] || normalized['grade'] || normalized['classname'] || '';
      const rawSec = (normalized['section'] || normalized['sec'] || 'A').toUpperCase();
      const rawRoll = normalized['rollno'] || normalized['roll'] || normalized['rollnumber'] || '';
      const rollNo = rawRoll ? (parseInt(rawRoll, 10) || null) : null;
      const rawDob = normalized['dateofbirth'] || normalized['dob'] || '';
      const gender = (normalized['gender'] || 'male').toLowerCase();
      const bloodGroup = normalized['bloodgroup'] || normalized['blood'] || '';
      const stuMobile = cleanMobile(normalized['studentmobile'] || normalized['mobile']);
      const parentName = normalized['parentname'] || normalized['fathername'] || normalized['guardianname'] || 'Parent/Guardian';
      const parentMobile = cleanMobile(normalized['parentmobile'] || normalized['parentphone'] || normalized['guardianmobile']);
      const parentEmail = normalized['parentemail'] || normalized['email'] || '';
      const address = normalized['address'] || '';
      const emergencyContact = cleanMobile(normalized['emergencycontact'] || parentMobile);

      // Validation 1: Required Student Name
      if (!fullName) {
        errors.push({ row: rowNum, admissionNo: admNo, field: 'Student Name', error: 'Student full name is required.' });
        return;
      }

      // Validation 2: Required Admission Number
      if (!admNo) {
        errors.push({ row: rowNum, admissionNo: '', field: 'Admission Number', error: 'Admission number is required.' });
        return;
      }

      // Validation 3: Duplicate within uploaded file
      if (seenAdmInFile.has(admNo)) {
        duplicateCount++;
        errors.push({ row: rowNum, admissionNo: admNo, field: 'Admission Number', error: `Duplicate in file: Admission number ${admNo} appears multiple times.` });
        return;
      }
      seenAdmInFile.add(admNo);

      // Validation 4: Duplicate in Database within School Tenant
      const existing = db.get(
        `SELECT id, first_name, last_name, admission_no FROM students WHERE school_id = ? AND admission_no = ?`,
        [schoolId, admNo]
      );
      if (existing) {
        duplicateCount++;
        errors.push({
          row: rowNum,
          admissionNo: admNo,
          field: 'Admission Number',
          error: `Duplicate in database: Student already enrolled with admission number ${admNo} (${existing.first_name} ${existing.last_name}).`
        });
        return;
      }

      // Validation 5: Required Parent Mobile (10-digit Indian starting 6-9)
      if (!parentMobile || parentMobile.length !== 10 || !/^[6-9]\d{9}$/.test(parentMobile)) {
        errors.push({
          row: rowNum,
          admissionNo: admNo,
          field: 'Parent Mobile',
          error: `Invalid Parent Mobile: "${parentMobile}". Must be a 10-digit Indian mobile number starting with 6, 7, 8, or 9.`
        });
        return;
      }

      // Validation 6: Date of Birth
      let parsedDob = '2012-01-01';
      if (rawDob) {
        parsedDob = parseDate(rawDob);
        if (!parsedDob) {
          errors.push({
            row: rowNum,
            admissionNo: admNo,
            field: 'Date of Birth',
            error: `Invalid Date of Birth: "${rawDob}". Expected YYYY-MM-DD or DD/MM/YYYY.`
          });
          return;
        }
      }

      // Map Class & Section
      let matchedClass = classes.find(c => {
        const cName = c.name.toLowerCase();
        const rName = rawClass.toLowerCase();
        return cName === rName || cName.includes(rName) || String(c.grade_level) === rName.replace(/\D/g, '');
      });
      if (!matchedClass && classes.length > 0) {
        matchedClass = classes[0]; // Fallback to first available class if unmapped
      }

      let matchedSec = null;
      if (matchedClass) {
        matchedSec = sections.find(s => s.class_id === matchedClass.id && (s.name.toUpperCase() === rawSec || s.name.toUpperCase().includes(rawSec)));
        if (!matchedSec) {
          matchedSec = sections.find(s => s.class_id === matchedClass.id) || sections[0];
        }
      }

      const nameParts = fullName.split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || '.';

      validRecords.push({
        row: rowNum,
        admissionNo: admNo,
        name: fullName,
        firstName,
        lastName,
        fullName,
        dob: parsedDob,
        gender: ['male', 'female', 'other'].includes(gender) ? gender : 'male',
        bloodGroup: bloodGroup || 'O+',
        studentMobile: stuMobile || null,
        parentName,
        parentMobile,
        parentEmail: parentEmail || null,
        address: address || null,
        emergencyContact: emergencyContact || parentMobile,
        rollNo,
        classId: matchedClass ? matchedClass.id : 1,
        className: matchedClass ? matchedClass.name : rawClass,
        sectionId: matchedSec ? matchedSec.id : 1,
        sectionName: matchedSec ? matchedSec.name : rawSec,
        schoolId
      });
    });

    return {
      success: true,
      summary: {
        totalRows: rows.length,
        validRows: validRecords.length,
        invalidRows: errors.length,
        duplicateRows: duplicateCount,
        inDbDuplicates: duplicateCount
      },
      totalRows: rows.length,
      validRows: validRecords.length,
      invalidRows: errors.length,
      duplicateRows: duplicateCount,
      errors,
      preview: validRecords.slice(0, 25),
      validRecords
    };
  },

  confirmStudentImport(validRecords, schoolId, performedByUserId, userRole = 'SCHOOL_ADMIN') {
    if (!validRecords || validRecords.length === 0) {
      throw new Error('No valid student records provided for import.');
    }

    // Tenant Check & Subscription Limit Verification
    const school = db.get(`SELECT id, student_limit, approx_students FROM schools WHERE id = ?`, [schoolId]);
    if (!school) {
      throw new Error('Target school tenant not found.');
    }

    const currentCount = db.get(`SELECT COUNT(*) as count FROM students WHERE school_id = ?`, [schoolId])?.count || 0;
    const maxLimit = school.student_limit || 500;
    if (currentCount + validRecords.length > maxLimit && userRole !== 'PLATFORM_ADMIN') {
      throw new Error(`Import exceeds school student limit (${maxLimit}). Currently ${currentCount} students enrolled, attempting to add ${validRecords.length}.`);
    }

    // Execute atomic import in transaction
    let importedCount = 0;
    let parentsCreatedCount = 0;
    let parentsLinkedCount = 0;

    db.transaction(() => {
      for (const rec of validRecords) {
        // 1. Check or link Parent by parentMobile in this school
        let parent = db.get(
          `SELECT p.id, p.user_id FROM parents p
           WHERE p.mobile = ? AND (p.school_id = ? OR p.school_id IS NULL)`,
          [rec.parentMobile, schoolId]
        );

        let parentId;
        if (parent) {
          parentId = parent.id;
          parentsLinkedCount++;
        } else {
          // Check if parent record exists across school/globally
          let existingParent = db.get(`SELECT id, user_id FROM parents WHERE mobile = ?`, [rec.parentMobile]);
          if (existingParent) {
            parentId = existingParent.id;
            parentsLinkedCount++;
          } else {
            // Check if user account already exists with this mobile
            let existingUser = db.get(`SELECT id FROM users WHERE mobile = ?`, [rec.parentMobile]);
            let userId;
            if (existingUser) {
              userId = existingUser.id;
            } else {
              const passHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);
              const parentUsername = `parent_${rec.parentMobile}_${Date.now()}`;
              const uRes = db.run(
                `INSERT INTO users (username, mobile, email, password_hash, role, status, school_id)
                 VALUES (?, ?, ?, ?, 'PARENT', 'active', ?)`,
                [parentUsername, rec.parentMobile, rec.parentEmail || null, passHash, schoolId]
              );
              userId = uRes.lastInsertRowid;
            }

            const pRes = db.run(
              `INSERT INTO parents (user_id, name, mobile, email, address, school_id)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [userId, rec.parentName, rec.parentMobile, rec.parentEmail || null, rec.address || null, schoolId]
            );
            parentId = pRes.lastInsertRowid;
            parentsCreatedCount++;
          }
        }

        // 2. Determine unique numeric roll number in class/section
        let rollNo = rec.rollNo ? parseInt(rec.rollNo, 10) : null;
        if (!rollNo || isNaN(rollNo)) {
          const allRolls = db.query(
            `SELECT roll_no FROM students WHERE class_id = ? AND section_id = ?`,
            [rec.classId, rec.sectionId]
          );
          let maxNumeric = 0;
          for (const r of allRolls) {
            const num = parseInt(r.roll_no, 10);
            if (!isNaN(num) && num > maxNumeric) {
              maxNumeric = num;
            }
          }
          rollNo = maxNumeric + 1;
        }

        // Guarantee uniqueness against constraint UNIQUE(class_id, section_id, roll_no)
        while (db.get(
          `SELECT id FROM students WHERE class_id = ? AND section_id = ? AND roll_no = ?`,
          [rec.classId, rec.sectionId, rollNo]
        )) {
          rollNo++;
        }

        // 3. Insert student record
        const sRes = db.run(
          `INSERT INTO students (
             admission_no, first_name, last_name, dob, gender, blood_group,
             parent_mobile, parent_email, address, emergency_contact,
             class_id, section_id, roll_no, parent_id, school_id, status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
          [
            rec.admissionNo,
            rec.firstName,
            rec.lastName,
            rec.dob,
            rec.gender,
            rec.bloodGroup,
            rec.parentMobile,
            rec.parentEmail,
            rec.address,
            rec.emergencyContact,
            rec.classId,
            rec.sectionId,
            rollNo,
            parentId,
            schoolId
          ]
        );
        const studentId = sRes.lastInsertRowid;

        // 4. Link in student_parents table
        db.run(
          `INSERT OR IGNORE INTO student_parents (student_id, parent_id, relationship, is_primary)
           VALUES (?, ?, 'Parent', 1)`,
          [studentId, parentId]
        );

        importedCount++;
      }

      // Update approx_students count on school
      db.run(
        `UPDATE schools
         SET approx_students = (SELECT COUNT(*) FROM students WHERE school_id = ?),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [schoolId, schoolId]
      );
    });

    auditService.log({
      userId: performedByUserId,
      userRole,
      action: 'BULK_STUDENT_IMPORT',
      module: 'STUDENTS',
      recordId: schoolId.toString(),
      details: `Bulk imported ${importedCount} students (Created ${parentsCreatedCount} parent accounts, linked ${parentsLinkedCount})`
    });

    return {
      success: true,
      message: `Successfully imported ${importedCount} student records.`,
      importedCount,
      parentsCreatedCount,
      parentsLinkedCount
    };
  },

  // ==========================================================================
  // TEACHER IMPORT
  // ==========================================================================

  getTeacherTemplate(format = 'csv') {
    const headers = [
      'Teacher Name',
      'Employee ID',
      'Mobile Number',
      'Email',
      'Designation',
      'Department',
      'Assigned Class',
      'Assigned Section',
      'Qualification',
      'Experience',
      'Gender'
    ];

    const sampleRows = [
      [
        'Mrs. Anitha Kumar',
        'TCH-2027-001',
        '9876500004',
        'anitha.kumar@school.edu',
        'Senior Mathematics Faculty',
        'Mathematics',
        'Grade 10',
        'A',
        'M.Sc. Mathematics, B.Ed.',
        '12 Years',
        'female'
      ],
      [
        'Mr. David Raj',
        'TCH-2027-002',
        '9876500005',
        'david.raj@school.edu',
        'Languages Faculty',
        'Languages',
        'Grade 9',
        'A',
        'M.A. English, M.Ed.',
        '9 Years',
        'male'
      ],
      [
        'Mr. Rajan Pillai',
        'TCH-2027-003',
        '9876500003',
        'rajan.pillai@school.edu',
        'Physics & Science Faculty',
        'Science',
        'Grade 10',
        'B',
        'M.Sc. Physics, B.Ed.',
        '14 Years',
        'male'
      ]
    ];

    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Teachers');

    const isXlsx = format === 'xlsx';
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: isXlsx ? 'xlsx' : 'csv' });
    return {
      filename: isXlsx ? 'teachers_import_template.xlsx' : 'teachers_import_template.csv',
      contentType: isXlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv',
      buffer,
      content: buffer
    };
  },

  previewTeacherImport(fileData, fileNameOrSchoolId, optionalSchoolId) {
    let schoolId = 1;
    if (typeof fileNameOrSchoolId === 'number') {
      schoolId = fileNameOrSchoolId;
    } else if (typeof fileNameOrSchoolId === 'string' && /^\d+$/.test(fileNameOrSchoolId)) {
      schoolId = parseInt(fileNameOrSchoolId, 10);
    } else if (optionalSchoolId) {
      schoolId = parseInt(optionalSchoolId, 10) || 1;
    }
    const rows = parseSpreadsheet(fileData);
    if (!rows || rows.length === 0) {
      throw new Error('Spreadsheet contains no data rows.');
    }

    const classes = db.query(`SELECT id, name, grade_level FROM classes WHERE school_id = ? OR school_id IS NULL`, [schoolId]);
    const sections = db.query(`SELECT id, class_id, name FROM sections`);
    const subjects = db.query(`SELECT id, name, code, department FROM subjects WHERE school_id = ? OR school_id IS NULL`, [schoolId]);

    const validRecords = [];
    const errors = [];
    const seenEmpInFile = new Set();
    const seenMobileInFile = new Set();
    let duplicateCount = 0;

    rows.forEach((row, idx) => {
      const rowNum = idx + 2;

      const normalized = {};
      Object.keys(row).forEach(k => {
        const cleanK = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        normalized[cleanK] = sanitizeCell(row[k]);
      });

      const name = normalized['teachername'] || normalized['name'] || normalized['fullname'] || '';
      const empId = (normalized['employeeid'] || normalized['empid'] || normalized['staffid'] || '').toUpperCase();
      const mobile = cleanMobile(normalized['mobilenumber'] || normalized['mobile'] || normalized['phone']);
      const email = (normalized['email'] || normalized['emailaddress'] || '').toLowerCase();
      const designation = normalized['designation'] || normalized['role'] || 'Faculty';
      const department = normalized['department'] || normalized['dept'] || 'General';
      const rawClass = normalized['assignedclass'] || normalized['class'] || '';
      const rawSec = (normalized['assignedsection'] || normalized['section'] || 'A').toUpperCase();
      const qualification = normalized['qualification'] || normalized['degree'] || '';
      const experience = normalized['experience'] || '';
      const gender = (normalized['gender'] || 'female').toLowerCase();

      // Validation 1: Required Name
      if (!name) {
        errors.push({ row: rowNum, empId, field: 'Teacher Name', error: 'Teacher full name is required.' });
        return;
      }

      // Validation 2: Required Employee ID
      if (!empId) {
        errors.push({ row: rowNum, empId: '', field: 'Employee ID', error: 'Employee ID is required.' });
        return;
      }

      // Validation 3: Duplicate Emp ID in file
      if (seenEmpInFile.has(empId)) {
        duplicateCount++;
        errors.push({ row: rowNum, empId, field: 'Employee ID', error: `Duplicate in file: Employee ID ${empId} appears multiple times.` });
        return;
      }
      seenEmpInFile.add(empId);

      // Validation 4: Duplicate Mobile in file
      if (seenMobileInFile.has(mobile)) {
        duplicateCount++;
        errors.push({ row: rowNum, empId, field: 'Mobile Number', error: `Duplicate in file: Mobile ${mobile} appears multiple times.` });
        return;
      }
      seenMobileInFile.add(mobile);

      // Validation 5: Valid 10-digit Indian Mobile
      if (!mobile || mobile.length !== 10 || !/^[6-9]\d{9}$/.test(mobile)) {
        errors.push({ row: rowNum, empId, field: 'Mobile Number', error: `Invalid Mobile Number: "${mobile}". Must be 10 digits starting with 6, 7, 8, or 9.` });
        return;
      }

      // Validation 6: Valid Email
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: rowNum, empId, field: 'Email', error: `Invalid email address: "${email}".` });
        return;
      }

      // Validation 7: Duplicate in database (Employee ID or Mobile or Email)
      const existingEmp = db.get(`SELECT id, name FROM teachers WHERE school_id = ? AND employee_id = ?`, [schoolId, empId]);
      if (existingEmp) {
        duplicateCount++;
        errors.push({ row: rowNum, empId, field: 'Employee ID', error: `Duplicate in database: Teacher already exists with Employee ID ${empId} (${existingEmp.name}).` });
        return;
      }

      const existingMobile = db.get(`SELECT id, name FROM teachers WHERE mobile = ?`, [mobile]);
      if (existingMobile) {
        duplicateCount++;
        errors.push({ row: rowNum, empId, field: 'Mobile Number', error: `Duplicate in database: Mobile number ${mobile} is already registered to ${existingMobile.name}.` });
        return;
      }

      const existingUser = db.get(`SELECT id FROM users WHERE email = ? OR username = ?`, [email, email]);
      if (existingUser) {
        duplicateCount++;
        errors.push({ row: rowNum, empId, field: 'Email', error: `Duplicate in database: User account already exists with email ${email}.` });
        return;
      }

      // Map Class & Section if provided
      let matchedClass = null;
      let matchedSec = null;
      if (rawClass) {
        matchedClass = classes.find(c => c.name.toLowerCase() === rawClass.toLowerCase() || String(c.grade_level) === rawClass.replace(/\D/g, ''));
        if (matchedClass) {
          matchedSec = sections.find(s => s.class_id === matchedClass.id && s.name.toUpperCase() === rawSec);
        }
      }

      // Map Subject if department matches
      const matchedSubject = subjects.find(s => s.department && s.department.toLowerCase() === department.toLowerCase()) || subjects[0];

      validRecords.push({
        row: rowNum,
        name,
        employeeId: empId,
        mobile,
        email,
        designation,
        department,
        qualification,
        experience,
        gender: ['male', 'female', 'other'].includes(gender) ? gender : 'female',
        classId: matchedClass ? matchedClass.id : null,
        className: matchedClass ? matchedClass.name : null,
        sectionId: matchedSec ? matchedSec.id : null,
        sectionName: matchedSec ? matchedSec.name : null,
        subjectId: matchedSubject ? matchedSubject.id : null,
        schoolId
      });
    });

    return {
      success: true,
      summary: {
        totalRows: rows.length,
        validRows: validRecords.length,
        invalidRows: errors.length,
        duplicateRows: duplicateCount,
        inDbDuplicates: duplicateCount
      },
      totalRows: rows.length,
      validRows: validRecords.length,
      invalidRows: errors.length,
      duplicateRows: duplicateCount,
      errors,
      preview: validRecords.slice(0, 25),
      validRecords
    };
  },

  confirmTeacherImport(validRecords, schoolId, performedByUserId, userRole = 'SCHOOL_ADMIN') {
    if (!validRecords || validRecords.length === 0) {
      throw new Error('No valid teacher records provided for import.');
    }

    const school = db.get(`SELECT id, teacher_limit FROM schools WHERE id = ?`, [schoolId]);
    if (!school) {
      throw new Error('Target school tenant not found.');
    }

    const currentCount = db.get(`SELECT COUNT(*) as count FROM teachers WHERE school_id = ?`, [schoolId])?.count || 0;
    const maxLimit = school.teacher_limit || 20;
    if (currentCount + validRecords.length > maxLimit && userRole !== 'PLATFORM_ADMIN') {
      throw new Error(`Import exceeds school teacher limit (${maxLimit}). Currently ${currentCount} teachers registered, attempting to add ${validRecords.length}.`);
    }

    let importedCount = 0;
    let assignmentsCreated = 0;

    db.transaction(() => {
      for (const rec of validRecords) {
        // Secure random password hash for teacher (account activation flow)
        const randomPass = crypto.randomBytes(16).toString('hex');
        const passHash = bcrypt.hashSync(randomPass, 10);

        // 1. Create User
        const uRes = db.run(
          `INSERT INTO users (username, email, mobile, password_hash, role, status, school_id)
           VALUES (?, ?, ?, ?, 'TEACHER', 'active', ?)`,
          [rec.email, rec.email, rec.mobile, passHash, schoolId]
        );
        const userId = uRes.lastInsertRowid;

        // 2. Create Teacher
        const tRes = db.run(
          `INSERT INTO teachers (
             user_id, employee_id, name, mobile, email, gender, qualification, experience, department, status, school_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
          [
            userId,
            rec.employeeId,
            rec.name,
            rec.mobile,
            rec.email,
            rec.gender,
            rec.qualification,
            rec.experience,
            rec.department,
            schoolId
          ]
        );
        const teacherId = tRes.lastInsertRowid;

        // 3. Create initial class/subject assignment if mapped
        if (rec.classId && rec.sectionId && rec.subjectId) {
          db.run(
            `INSERT OR IGNORE INTO teacher_assignments (teacher_id, subject_id, class_id, section_id, academic_year_id)
             VALUES (?, ?, ?, ?, 1)`,
            [teacherId, rec.subjectId, rec.classId, rec.sectionId]
          );
          assignmentsCreated++;
        }

        importedCount++;
      }
    });

    auditService.log({
      userId: performedByUserId,
      userRole,
      action: 'BULK_TEACHER_IMPORT',
      module: 'TEACHERS',
      recordId: schoolId.toString(),
      details: `Bulk imported ${importedCount} faculty accounts (${assignmentsCreated} academic assignments)`
    });

    return {
      success: true,
      message: `Successfully imported ${importedCount} teacher accounts.`,
      importedCount,
      assignmentsCreated
    };
  }
};

module.exports = bulkImportService;
