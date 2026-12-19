const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');
const config = require('../config/env');

// Ensure database directory exists
const dbDir = path.dirname(config.dbFile);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Connect to SQLite DatabaseSync
const db = new DatabaseSync(config.dbFile);

// Enable Foreign Keys and Performance Settings
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');

// Execute DDL schema
const schemaPath = path.join(__dirname, 'schema.sql');
const schemaSql = fs.readFileSync(schemaPath, 'utf8');
db.exec(schemaSql);

// Ensure homework schema has all approval, 5 PM lock, and auto-send fields
try {
  const hwColumns = db.prepare('PRAGMA table_info(homework)').all().map(c => c.name);
  if (!hwColumns.includes('send_mode')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      CREATE TABLE IF NOT EXISTS homework_migrated (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
        subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
        teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        attachment_url TEXT,
        assigned_date DATE NOT NULL,
        due_date DATE NOT NULL,
        status TEXT DEFAULT 'READY_FOR_REVIEW' CHECK(status IN ('DRAFT', 'READY_FOR_REVIEW', 'SCHEDULED', 'SENT', 'EDIT_LOCKED', 'FAILED', 'published', 'draft', 'archived')),
        send_mode TEXT DEFAULT 'MANUAL' CHECK(send_mode IN ('MANUAL', 'AUTO_5PM')),
        auto_send_enabled INTEGER DEFAULT 0 CHECK(auto_send_enabled IN (0, 1)),
        scheduled_send_at DATETIME,
        sent_at DATETIME,
        sent_by INTEGER REFERENCES users(id),
        edit_locked_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db.exec(`
      INSERT INTO homework_migrated (id, class_id, section_id, subject_id, teacher_id, title, description, attachment_url, assigned_date, due_date, status, created_at, updated_at)
      SELECT id, class_id, section_id, subject_id, teacher_id, title, description, attachment_url, assigned_date, due_date,
             CASE WHEN status = 'published' THEN 'SENT' ELSE UPPER(status) END,
             created_at, updated_at FROM homework;
    `);
    db.exec('DROP TABLE homework;');
    db.exec('ALTER TABLE homework_migrated RENAME TO homework;');
    db.exec('CREATE INDEX IF NOT EXISTS idx_homework_class_section ON homework(class_id, section_id, due_date);');
    db.exec('PRAGMA foreign_keys = ON;');
  }
} catch (migErr) {
  console.warn('Homework schema migration notice:', migErr.message);
}

// Ensure homework_automation_settings exists and has default row
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS homework_automation_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      auto_send_enabled INTEGER DEFAULT 1 CHECK(auto_send_enabled IN (0, 1)),
      auto_send_time TEXT DEFAULT '17:00',
      timezone TEXT DEFAULT 'Asia/Kolkata',
      send_method TEXT DEFAULT 'WhatsApp',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    INSERT OR IGNORE INTO homework_automation_settings (id, auto_send_enabled, auto_send_time, timezone, send_method)
    VALUES (1, 1, '17:00', 'Asia/Kolkata', 'WhatsApp');
  `);

  // Ensure email_verifications exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS email_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      purpose TEXT DEFAULT 'REGISTRATION',
      attempts INTEGER DEFAULT 0,
      verified INTEGER DEFAULT 0,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_email_verifications ON email_verifications(email, verified);
  `);
} catch (settingErr) {
  console.warn('Settings table init notice:', settingErr.message);
}

// Ensure Driver Assignment & Telematics Schema Extensions
try {
  const bCols = db.prepare('PRAGMA table_info(buses)').all().map(c => c.name);
  if (!bCols.includes('driver_id')) {
    try { db.exec('ALTER TABLE buses ADD COLUMN driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL;'); } catch (_) {}
  }
  if (!bCols.includes('route_id')) {
    try { db.exec('ALTER TABLE buses ADD COLUMN route_id INTEGER REFERENCES bus_routes(id) ON DELETE SET NULL;'); } catch (_) {}
  }

  // Ensure driver_assignment_history table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS driver_assignment_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bus_id INTEGER NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
      driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      unassigned_at DATETIME,
      school_id INTEGER REFERENCES schools(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_driver_hist_bus ON driver_assignment_history(bus_id);
    CREATE INDEX IF NOT EXISTS idx_driver_hist_driver ON driver_assignment_history(driver_id);
  `);

  // Backfill buses.driver_id and route_id from existing assignments
  db.exec(`
    UPDATE buses
    SET driver_id = (SELECT id FROM drivers WHERE assigned_bus_id = buses.id LIMIT 1)
    WHERE driver_id IS NULL;

    UPDATE buses
    SET route_id = (SELECT id FROM bus_routes WHERE assigned_bus_id = buses.id LIMIT 1)
    WHERE route_id IS NULL;
  `);
} catch (e) {
  console.warn('Driver assignment schema init notice:', e.message);
}

// Ensure Multi-Child Transport, Demo Tracking & Fee Schema Extensions
try {
  // 1. Fee Payments columns migration
  const feeCols = db.prepare('PRAGMA table_info(fee_payments)').all().map(c => c.name);
  if (!feeCols.includes('payment_type')) {
    try { db.exec("ALTER TABLE fee_payments ADD COLUMN payment_type TEXT DEFAULT 'FULL' CHECK(payment_type IN ('FULL', 'SPLIT'));"); } catch (_) {}
  }
  if (!feeCols.includes('previously_paid')) {
    try { db.exec("ALTER TABLE fee_payments ADD COLUMN previously_paid REAL DEFAULT 0;"); } catch (_) {}
  }
  if (!feeCols.includes('parent_id')) {
    try { db.exec("ALTER TABLE fee_payments ADD COLUMN parent_id INTEGER REFERENCES parents(id);"); } catch (_) {}
  }
  if (!feeCols.includes('created_by')) {
    try { db.exec("ALTER TABLE fee_payments ADD COLUMN created_by INTEGER REFERENCES users(id);"); } catch (_) {}
  }

  // 2. Bus Stops columns migration (latitude, longitude)
  const stopCols = db.prepare('PRAGMA table_info(bus_stops)').all().map(c => c.name);
  if (!stopCols.includes('latitude')) {
    try { db.exec("ALTER TABLE bus_stops ADD COLUMN latitude REAL;"); } catch (_) {}
  }
  if (!stopCols.includes('longitude')) {
    try { db.exec("ALTER TABLE bus_stops ADD COLUMN longitude REAL;"); } catch (_) {}
  }

  // 3. Ensure bus_tracking_state table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS bus_tracking_state (
      bus_id INTEGER PRIMARY KEY REFERENCES buses(id) ON DELETE CASCADE,
      route_id INTEGER REFERENCES bus_routes(id) ON DELETE SET NULL,
      driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      tracking_mode TEXT DEFAULT 'DEMO' CHECK(tracking_mode IN ('DEMO', 'LIVE_GPS')),
      is_active INTEGER DEFAULT 0,
      speed_multiplier INTEGER DEFAULT 1,
      current_stop_index INTEGER DEFAULT 0,
      progress_percent REAL DEFAULT 0.0,
      latitude REAL,
      longitude REAL,
      current_stop_name TEXT,
      next_stop_name TEXT,
      eta_minutes INTEGER DEFAULT 15,
      status_text TEXT DEFAULT 'Stationary',
      last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Student Complete EMIS Registration Fields
  const studentCols = db.prepare('PRAGMA table_info(students)').all().map(c => c.name);
  const newStudentColumns = [
    { name: 'middle_name', type: 'TEXT' },
    { name: 'aadhaar_no', type: 'TEXT' },
    { name: 'mother_tongue', type: 'TEXT' },
    { name: 'nationality', type: "TEXT DEFAULT 'Indian'" },
    { name: 'house', type: 'TEXT' },
    { name: 'identification_marks', type: 'TEXT' },
    { name: 'religion', type: 'TEXT' },
    { name: 'community', type: 'TEXT' },
    { name: 'door_no', type: 'TEXT' },
    { name: 'street', type: 'TEXT' },
    { name: 'village_town', type: 'TEXT' },
    { name: 'district', type: 'TEXT' },
    { name: 'state', type: 'TEXT' },
    { name: 'pin_code', type: 'TEXT' },
    { name: 'permanent_address', type: 'TEXT' },
    { name: 'communication_address', type: 'TEXT' },
    { name: 'father_name', type: 'TEXT' },
    { name: 'mother_name', type: 'TEXT' },
    { name: 'guardian_name', type: 'TEXT' },
    { name: 'guardian_relationship', type: 'TEXT' },
    { name: 'alternate_mobile', type: 'TEXT' },
    { name: 'father_qualification', type: 'TEXT' },
    { name: 'mother_qualification', type: 'TEXT' },
    { name: 'father_occupation', type: 'TEXT' },
    { name: 'mother_occupation', type: 'TEXT' },
    { name: 'annual_income', type: 'TEXT' },
    { name: 'class_admitted', type: 'TEXT' },
    { name: 'previous_school', type: 'TEXT' },
    { name: 'bank_name', type: 'TEXT' },
    { name: 'account_holder_name', type: 'TEXT' },
    { name: 'account_no', type: 'TEXT' },
    { name: 'ifsc_code', type: 'TEXT' },
    { name: 'branch_name', type: 'TEXT' },
    { name: 'transport_required', type: 'INTEGER DEFAULT 0' },
    { name: 'bus_id', type: 'INTEGER REFERENCES buses(id)' },
    { name: 'route_id', type: 'INTEGER REFERENCES bus_routes(id)' },
    { name: 'pickup_stop_id', type: 'INTEGER REFERENCES bus_stops(id)' }
  ];

  for (const col of newStudentColumns) {
    if (!studentCols.includes(col.name)) {
      try {
        db.exec(`ALTER TABLE students ADD COLUMN ${col.name} ${col.type};`);
      } catch (_) {}
    }
  }
} catch (transportErr) {
  console.warn('Transport and fee seed notice:', transportErr.message);
}

// ============================================================================
// Multi-Tenant SaaS Architecture Migration & Platform Admin Seeding
// ============================================================================
try {
  const bcrypt = require('bcryptjs');

  // 1. Ensure PLATFORM_ADMIN role exists
  db.exec(`
    INSERT OR IGNORE INTO roles (name, description) VALUES
      ('PLATFORM_ADMIN', 'Grexotix Platform Administrator managing multi-school registrations, approvals, and platform operations');
  `);

  // 2. Multi-tenant columns migration
  const tenantTables = [
    'users', 'classes', 'sections', 'subjects', 'academic_years', 'teachers',
    'parents', 'students', 'homework', 'attendance', 'fee_structures', 'fee_payments',
    'buses', 'bus_routes', 'drivers', 'school_settings', 'audit_logs', 'notifications', 'events',
    'library_books', 'inventory_items', 'visitors', 'hostels'
  ];

  for (const table of tenantTables) {
    try {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
      if (!cols.includes('school_id')) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN school_id INTEGER REFERENCES schools(id) ON DELETE CASCADE;`);
      }
    } catch (_) {}
  }

  // 3. Ensure Grexotix Platform Administrator Account exists
  const platformAdmin = db.prepare("SELECT id FROM users WHERE role = 'PLATFORM_ADMIN'").get();
  if (!platformAdmin) {
    const hash = bcrypt.hashSync('GrexotixAdmin2026!', 10);
    db.prepare(`
      INSERT INTO users (username, email, mobile, password_hash, role, status, school_id)
      VALUES (?, ?, ?, ?, 'PLATFORM_ADMIN', 'active', NULL)
    `).run('grexotix_admin', 'admin@grexotix.com', '9999900001', hash);
  } else {
    db.prepare("UPDATE users SET school_id = NULL WHERE role = 'PLATFORM_ADMIN'").run();
  }

  // Enforce fee restriction: Super Admin must NEVER possess fees.pay permission
  try {
    db.prepare("DELETE FROM role_permissions WHERE role = 'SUPER_ADMIN' AND permission_code = 'fees.pay'").run();
    const platPerms = ['platform.manage', 'platform.schools', 'platform.registrations', 'platform.settings', 'platform.audit', 'platform.dashboard'];
    for (const p of platPerms) {
      db.prepare("INSERT OR IGNORE INTO permissions (code, module, description) VALUES (?, 'PLATFORM', ?)").run(p, 'Platform Management');
      db.prepare("INSERT OR IGNORE INTO role_permissions (role, permission_code) VALUES ('PLATFORM_ADMIN', ?)").run(p);
    }
  } catch (_) {}
} catch (tenantErr) {
  console.warn('Multi-tenant schema initialization notice:', tenantErr.message);
}

// ============================================================================
// SaaS PLATFORM EXTENSIONS: 7-Day Trial, Subscriptions, Email Reminders & Homework Approval
// ============================================================================
try {
  // 1. Roles: Ensure PLATFORM_ADMIN and SCHOOL_ADMIN exist
  db.exec(`
    INSERT OR IGNORE INTO roles (name, description) VALUES ('PLATFORM_ADMIN', 'Platform owner with SaaS-wide administration privileges');
    INSERT OR IGNORE INTO roles (name, description) VALUES ('SCHOOL_ADMIN', 'School administrator with full school tenant operational privileges');
    INSERT OR IGNORE INTO roles (name, description) VALUES ('SUPER_ADMIN', 'School super admin with administrative privileges');
    INSERT OR IGNORE INTO roles (name, description) VALUES ('TEACHER', 'Teacher with assigned class attendance and homework drafting privileges');
    INSERT OR IGNORE INTO roles (name, description) VALUES ('PARENT', 'Parent with linked student viewing privileges');
  `);

  // 2. Schools Table Columns Migration
  const schoolCols = db.prepare('PRAGMA table_info(schools)').all().map(c => c.name);
  if (!schoolCols.includes('trial_starts_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN trial_starts_at DATETIME;"); } catch (_) {}
  }
  if (!schoolCols.includes('trial_ends_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN trial_ends_at DATETIME;"); } catch (_) {}
  }
  if (!schoolCols.includes('subscription_status')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN subscription_status TEXT DEFAULT 'TRIAL_ACTIVE';"); } catch (_) {}
  }
  if (!schoolCols.includes('selected_plan')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN selected_plan TEXT DEFAULT 'TRIAL';"); } catch (_) {}
  }
  if (!schoolCols.includes('subscription_starts_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN subscription_starts_at DATETIME;"); } catch (_) {}
  }
  if (!schoolCols.includes('subscription_ends_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN subscription_ends_at DATETIME;"); } catch (_) {}
  }
  if (!schoolCols.includes('verified_payment_ref')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN verified_payment_ref TEXT;"); } catch (_) {}
  }
  if (!schoolCols.includes('billing_cycle')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN billing_cycle TEXT DEFAULT 'MONTHLY';"); } catch (_) {}
  }
  if (!schoolCols.includes('teacher_limit')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN teacher_limit INTEGER DEFAULT 5;"); } catch (_) {}
  }
  if (!schoolCols.includes('student_limit')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN student_limit INTEGER DEFAULT 20;"); } catch (_) {}
  }
  if (!schoolCols.includes('school_logo_path')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN school_logo_path TEXT;"); } catch (_) {}
  }
  if (!schoolCols.includes('trial_start_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN trial_start_at DATETIME;"); } catch (_) {}
  }
  if (!schoolCols.includes('trial_end_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN trial_end_at DATETIME;"); } catch (_) {}
  }
  if (!schoolCols.includes('subscription_start_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN subscription_start_at DATETIME;"); } catch (_) {}
  }
  if (!schoolCols.includes('subscription_end_at')) {
    try { db.exec("ALTER TABLE schools ADD COLUMN subscription_end_at DATETIME;"); } catch (_) {}
  }

  // Populate default 7-day trial and limits for existing schools if null
  db.exec(`
    UPDATE schools
    SET trial_starts_at = COALESCE(trial_starts_at, created_at, CURRENT_TIMESTAMP),
        trial_ends_at = COALESCE(trial_ends_at, datetime(COALESCE(created_at, CURRENT_TIMESTAMP), '+7 days')),
        trial_start_at = COALESCE(trial_start_at, trial_starts_at, created_at, CURRENT_TIMESTAMP),
        trial_end_at = COALESCE(trial_end_at, trial_ends_at, datetime(COALESCE(created_at, CURRENT_TIMESTAMP), '+7 days')),
        subscription_status = COALESCE(subscription_status, 'TRIAL_ACTIVE'),
        selected_plan = COALESCE(selected_plan, 'TRIAL'),
        teacher_limit = COALESCE(teacher_limit, 5),
        student_limit = COALESCE(student_limit, 20)
    WHERE trial_ends_at IS NULL OR teacher_limit IS NULL;
  `);

  // Notifications table school_id migration
  const notifCols = db.prepare('PRAGMA table_info(notifications)').all().map(c => c.name);
  if (!notifCols.includes('school_id')) {
    try { db.exec("ALTER TABLE notifications ADD COLUMN school_id INTEGER REFERENCES schools(id) ON DELETE CASCADE;"); } catch (_) {}
  }

  // 3. School Subscriptions Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS school_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      billing_cycle TEXT DEFAULT 'MONTHLY' CHECK(billing_cycle IN ('MONTHLY', 'ANNUAL')),
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'INR',
      status TEXT NOT NULL,
      trial_starts_at DATETIME,
      trial_ends_at DATETIME,
      subscription_starts_at DATETIME,
      subscription_ends_at DATETIME,
      payment_gateway TEXT DEFAULT 'SANDBOX',
      transaction_ref TEXT,
      payment_status TEXT DEFAULT 'PENDING',
      invoice_number TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_school_subs_school ON school_subscriptions(school_id);
    CREATE INDEX IF NOT EXISTS idx_school_subs_status ON school_subscriptions(status);
  `);

  const subCols = db.prepare('PRAGMA table_info(school_subscriptions)').all().map(c => c.name);
  if (!subCols.includes('plan_name')) {
    try { db.exec("ALTER TABLE school_subscriptions ADD COLUMN plan_name TEXT;"); } catch (_) {}
  }
  if (!subCols.includes('billing_cycle')) {
    try { db.exec("ALTER TABLE school_subscriptions ADD COLUMN billing_cycle TEXT DEFAULT 'MONTHLY';"); } catch (_) {}
  }
  if (!subCols.includes('subscription_starts_at')) {
    try { db.exec("ALTER TABLE school_subscriptions ADD COLUMN subscription_starts_at DATETIME;"); } catch (_) {}
  }
  if (!subCols.includes('subscription_ends_at')) {
    try { db.exec("ALTER TABLE school_subscriptions ADD COLUMN subscription_ends_at DATETIME;"); } catch (_) {}
  }
  if (!subCols.includes('invoice_number')) {
    try { db.exec("ALTER TABLE school_subscriptions ADD COLUMN invoice_number TEXT;"); } catch (_) {}
  }
  if (!subCols.includes('trial_starts_at')) {
    try { db.exec("ALTER TABLE school_subscriptions ADD COLUMN trial_starts_at DATETIME;"); } catch (_) {}
  }

  // 4. Email Reminders & Notification Logs Table
  const emailLogCols = db.prepare('PRAGMA table_info(email_logs)').all().map(c => c.name);
  if (!emailLogCols.includes('email_type')) {
    try { db.exec("ALTER TABLE email_logs ADD COLUMN email_type TEXT;"); } catch (_) {}
    try { db.exec("UPDATE email_logs SET email_type = template_name WHERE email_type IS NULL AND template_name IS NOT NULL;"); } catch (_) {}
  }
  if (!emailLogCols.includes('delivery_status')) {
    try { db.exec("ALTER TABLE email_logs ADD COLUMN delivery_status TEXT DEFAULT 'SENT';"); } catch (_) {}
    try { db.exec("UPDATE email_logs SET delivery_status = status WHERE delivery_status IS NULL AND status IS NOT NULL;"); } catch (_) {}
  }
  if (!emailLogCols.includes('provider')) {
    try { db.exec("ALTER TABLE email_logs ADD COLUMN provider TEXT DEFAULT 'SIMULATED';"); } catch (_) {}
  }
  if (!emailLogCols.includes('content_preview')) {
    try { db.exec("ALTER TABLE email_logs ADD COLUMN content_preview TEXT;"); } catch (_) {}
  }
  if (!emailLogCols.includes('provider_message_id')) {
    try { db.exec("ALTER TABLE email_logs ADD COLUMN provider_message_id TEXT;"); } catch (_) {}
  }
  try {
    db.exec("CREATE INDEX IF NOT EXISTS idx_email_logs_school ON email_logs(school_id, email_type);");
    db.exec("CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON email_logs(recipient_email);");
  } catch (_) {}

  // 5. Homework Schema Extensions for Approval Workflow
  const hwCols = db.prepare('PRAGMA table_info(homework)').all().map(c => c.name);
  if (!hwCols.includes('approval_status')) {
    try { db.exec("ALTER TABLE homework ADD COLUMN approval_status TEXT DEFAULT 'PENDING_APPROVAL';"); } catch (_) {}
  }
  if (!hwCols.includes('submitted_at')) {
    try { db.exec("ALTER TABLE homework ADD COLUMN submitted_at DATETIME;"); } catch (_) {}
  }
  if (!hwCols.includes('approved_by')) {
    try { db.exec("ALTER TABLE homework ADD COLUMN approved_by INTEGER REFERENCES users(id);"); } catch (_) {}
  }
  if (!hwCols.includes('approved_at')) {
    try { db.exec("ALTER TABLE homework ADD COLUMN approved_at DATETIME;"); } catch (_) {}
  }
  if (!hwCols.includes('rejected_by')) {
    try { db.exec("ALTER TABLE homework ADD COLUMN rejected_by INTEGER REFERENCES users(id);"); } catch (_) {}
  }
  if (!hwCols.includes('rejected_at')) {
    try { db.exec("ALTER TABLE homework ADD COLUMN rejected_at DATETIME;"); } catch (_) {}
  }
  if (!hwCols.includes('rejection_reason')) {
    try { db.exec("ALTER TABLE homework ADD COLUMN rejection_reason TEXT;"); } catch (_) {}
  }

  // 6. Homework Audit Logs Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS homework_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      homework_id INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
      school_id INTEGER REFERENCES schools(id),
      user_id INTEGER REFERENCES users(id),
      user_role TEXT,
      action TEXT NOT NULL,
      previous_status TEXT,
      new_status TEXT,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_hw_audit_hw_id ON homework_audit_logs(homework_id);
  `);

  // 7. Password Reset Tokens Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      expires_at DATETIME NOT NULL,
      used INTEGER DEFAULT 0 CHECK(used IN (0, 1)),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_pwd_reset_token ON password_reset_tokens(token);
  `);

  // 8. Mobile Verification Status Columns Migration
  for (const t of ['users', 'teachers', 'parents']) {
    try {
      const cols = db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
      if (!cols.includes('mobile_verified')) {
        db.exec(`ALTER TABLE ${t} ADD COLUMN mobile_verified INTEGER DEFAULT 0;`);
      }
    } catch (_) {}
  }

  // Ensure otp_verifications table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS otp_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mobile TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      role TEXT DEFAULT 'TEACHER',
      attempts INTEGER DEFAULT 0,
      verified INTEGER DEFAULT 0,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_otp_verifications_mobile ON otp_verifications(mobile);
    CREATE INDEX IF NOT EXISTS idx_otp_verifications_role ON otp_verifications(role);
  `);

} catch (saasErr) {
  console.warn('SaaS schema initialization notice:', saasErr.message);
}

/**
 * Database Query Helpers for consistent API
 */
const dbHelper = {
  raw: db,

  /**
   * Run a query that returns multiple rows
   * @param {string} sql
   * @param {Array} params
   * @returns {Array<Object>}
   */
  query(sql, params = []) {
    const safeParams = params.map(p => p === undefined ? null : p);
    const stmt = db.prepare(sql);
    return stmt.all(...safeParams);
  },

  /**
   * Run a query that returns a single row
   * @param {string} sql
   * @param {Array} params
   * @returns {Object|null}
   */
  get(sql, params = []) {
    const safeParams = params.map(p => p === undefined ? null : p);
    const stmt = db.prepare(sql);
    return stmt.get(...safeParams) || null;
  },

  /**
   * Run an INSERT/UPDATE/DELETE query
   * @param {string} sql
   * @param {Array} params
   * @returns {{ changes: number, lastInsertRowid: number|bigint }}
   */
  run(sql, params = []) {
    const safeParams = params.map(p => p === undefined ? null : p);
    const stmt = db.prepare(sql);
    return stmt.run(...safeParams);
  },

  /**
   * Execute multiple SQL statements
   * @param {string} sql
   */
  exec(sql) {
    return db.exec(sql);
  },

  /**
   * Run a function within a database transaction
   * @param {Function} callback
   * @returns {*}
   */
  transaction(callback) {
    db.exec('BEGIN TRANSACTION;');
    try {
      const result = callback();
      db.exec('COMMIT;');
      return result;
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
};

/**
 * Ensures Grades 1 to 12 with Sections A to D exist for the specified school tenant.
 * Preserves existing class and section IDs.
 * @param {number|string} schoolId
 */
function seedClassesAndSections(schoolId = 1) {
  const targetSchoolId = parseInt(schoolId, 10);
  if (!targetSchoolId) return;

  // Verify that the school exists in schools table to prevent foreign key errors
  const schoolExists = dbHelper.get('SELECT id FROM schools WHERE id = ?', [targetSchoolId]);
  if (!schoolExists) return;

  const sectionsList = ['A', 'B', 'C', 'D'];

  for (let grade = 1; grade <= 12; grade++) {
    const className = `Grade ${grade}`;
    let cls = dbHelper.get(
      'SELECT id, name FROM classes WHERE school_id = ? AND grade_level = ?',
      [targetSchoolId, grade]
    );

    let classId;
    if (!cls) {
      cls = dbHelper.get(
        'SELECT id, name FROM classes WHERE school_id = ? AND (name = ? OR name = ?)',
        [targetSchoolId, className, `Class ${grade}`]
      );
    }

    if (!cls) {
      const res = dbHelper.run(
        'INSERT INTO classes (name, grade_level, school_id) VALUES (?, ?, ?)',
        [className, grade, targetSchoolId]
      );
      classId = res.lastInsertRowid;
    } else {
      classId = cls.id;
    }

    for (const secName of sectionsList) {
      const existingSec = dbHelper.get(
        'SELECT id FROM sections WHERE class_id = ? AND name = ?',
        [classId, secName]
      );
      if (!existingSec) {
        dbHelper.run(
          'INSERT INTO sections (class_id, name, room_number, max_capacity, school_id) VALUES (?, ?, ?, ?, ?)',
          [classId, secName, `Room-${grade}${secName}`, 40, targetSchoolId]
        );
      }
    }
  }
}

dbHelper.seedClassesAndSections = seedClassesAndSections;

// Ensure all existing schools in DB have complete Grades 1 to 12 and Sections A to D
try {
  const existingSchools = dbHelper.query('SELECT id FROM schools');
  if (existingSchools && existingSchools.length > 0) {
    for (const s of existingSchools) {
      seedClassesAndSections(s.id);
    }
  }
} catch (seedErr) {
  console.warn('Class/Section seeding notice:', seedErr.message);
}

// Ensure school_events allows 'direct_camera' streaming_method
try {
  const seSqlRow = dbHelper.get("SELECT sql FROM sqlite_master WHERE type='table' AND name='school_events'");
  if (seSqlRow && seSqlRow.sql && !seSqlRow.sql.includes('direct_camera')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      CREATE TABLE school_events_migrated (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        poster_url TEXT DEFAULT '',
        poster_path TEXT DEFAULT '',
        category TEXT NOT NULL DEFAULT 'Other school events',
        event_date DATE NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT DEFAULT '',
        venue TEXT DEFAULT '',
        streaming_method TEXT NOT NULL DEFAULT 'youtube_url' CHECK(streaming_method IN ('youtube_url', 'youtube_oauth', 'direct_camera', 'in_person')),
        audience_type TEXT NOT NULL DEFAULT 'entire_school' CHECK(audience_type IN ('all_students_parents', 'selected_classes', 'selected_sections', 'teachers', 'entire_school')),
        status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft', 'Scheduled', 'Live', 'Completed', 'Cancelled')),
        replay_enabled INTEGER DEFAULT 0 CHECK(replay_enabled IN (0, 1)),
        teacher_manage_allowed INTEGER DEFAULT 0 CHECK(teacher_manage_allowed IN (0, 1)),
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO school_events_migrated SELECT * FROM school_events;
      DROP TABLE school_events;
      ALTER TABLE school_events_migrated RENAME TO school_events;
      CREATE INDEX IF NOT EXISTS idx_school_events_school_status ON school_events(school_id, status, event_date);
    `);
    db.exec('PRAGMA foreign_keys = ON;');
    console.log('✅ Migrated school_events table to support direct_camera streaming.');
  }
} catch (seMigErr) {
  console.warn('school_events migration notice:', seMigErr.message);
  try { db.exec('PRAGMA foreign_keys = ON;'); } catch (_) {}
}

module.exports = dbHelper;
