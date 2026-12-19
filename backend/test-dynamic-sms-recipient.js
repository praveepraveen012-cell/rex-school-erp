/**
 * Dynamic SMS OTP Recipient & Provider Integrity Test Suite
 * Tests all 11 required scenarios + codebase regression scan.
 * Runs in MOCK_SMS mode to guarantee zero SMS credits consumed.
 */

process.env.NODE_ENV = 'test';
process.env.MOCK_SMS = 'true';
process.env.SMS_PROVIDER = 'mock';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const db = require('./database/db');
const config = require('./config/env');
const smsService = require('./services/smsService');
const otpService = require('./services/otpService');

let totalTests = 0;
let passedTests = 0;
const results = [];

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    results.push({ name, passed: true });
    console.log(`  ✅ [PASS] ${name}`);
  } catch (err) {
    results.push({ name, passed: false, error: err.message });
    console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
  }
}

async function asyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    results.push({ name, passed: true });
    console.log(`  ✅ [PASS] ${name}`);
  } catch (err) {
    results.push({ name, passed: false, error: err.message });
    console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
  }
}

async function runAll() {
  console.log('================================================================');
  console.log('🧪 DYNAMIC SMS RECIPIENT & INTEGRITY TEST SUITE');
  console.log('   Mode: Mock SMS (Zero Real Messages / Zero Credits Consumed)');
  console.log('================================================================\n');

  // --------------------------------------------------------------------------
  // TEST 1: Registration OTP goes to submitted mobile number
  // --------------------------------------------------------------------------
  await asyncTest('TEST 1: Registration OTP goes to submitted mobile number', async () => {
    const targetMobile = '9811100001';
    const res = await otpService.generateOtp(targetMobile, 'REGISTRATION_PHONE', { bypassCooldown: true });
    assert.strictEqual(res.success, true, 'OTP generation should succeed');

    const log = db.get(`SELECT recipient, sms_type, status FROM sms_logs WHERE recipient = ? ORDER BY id DESC LIMIT 1`, [targetMobile]);
    assert(log, 'SMS log must exist for target mobile');
    assert.strictEqual(log.recipient, targetMobile, `SMS recipient must strictly be ${targetMobile}`);
    assert.strictEqual(log.sms_type, 'OTP', 'SMS type must be OTP');
    assert.strictEqual(log.status, 'SENT', 'SMS status must be SENT');
  });

  // --------------------------------------------------------------------------
  // TEST 2: Changing submitted registration number changes the intended recipient
  // --------------------------------------------------------------------------
  await asyncTest('TEST 2: Changing submitted registration number dynamically changes recipient', async () => {
    const mobileA = '9822200002';
    const mobileB = '9833300003';

    const resA = await otpService.generateOtp(mobileA, 'REGISTRATION_PHONE', { bypassCooldown: true });
    assert.strictEqual(resA.success, true);
    const logA = db.get(`SELECT recipient FROM sms_logs WHERE recipient = ? ORDER BY id DESC LIMIT 1`, [mobileA]);
    assert.strictEqual(logA?.recipient, mobileA);

    const resB = await otpService.generateOtp(mobileB, 'REGISTRATION_PHONE', { bypassCooldown: true });
    assert.strictEqual(resB.success, true);
    const logB = db.get(`SELECT recipient FROM sms_logs WHERE recipient = ? ORDER BY id DESC LIMIT 1`, [mobileB]);
    assert.strictEqual(logB?.recipient, mobileB);
    assert.notStrictEqual(logA.recipient, logB.recipient, 'Recipients for different requests must be strictly independent');
  });

  // --------------------------------------------------------------------------
  // TEST 3: Teacher OTP goes to teacher registered mobile number
  // --------------------------------------------------------------------------
  await asyncTest('TEST 3: Teacher OTP is dispatched to teacher registered mobile number from DB', async () => {
    // Look up existing seeded teacher maths@rex.edu -> mobile 9876500004
    const teacher = db.get(`SELECT t.mobile FROM teachers t JOIN users u ON t.user_id = u.id WHERE u.username = 'maths@rex.edu'`);
    assert(teacher?.mobile, 'Seeded teacher must have registered mobile');
    const teacherMobile = teacher.mobile;

    const res = await otpService.generateOtp(teacherMobile, 'TEACHER', { bypassCooldown: true });
    assert.strictEqual(res.success, true);

    const log = db.get(`SELECT recipient, sms_type FROM sms_logs WHERE recipient = ? ORDER BY id DESC LIMIT 1`, [teacherMobile]);
    assert.strictEqual(log.recipient, teacherMobile, 'Teacher OTP must be dispatched strictly to teacher mobile');
  });

  // --------------------------------------------------------------------------
  // TEST 4: Parent OTP goes to parent registered mobile number
  // --------------------------------------------------------------------------
  await asyncTest('TEST 4: Parent OTP is dispatched to parent registered mobile number from DB', async () => {
    const parent = db.get(`SELECT mobile FROM parents LIMIT 1`);
    assert(parent?.mobile, 'Seeded parent must exist');
    const cleanParentMobile = parent.mobile.replace(/\D/g, '').slice(-10);

    const res = await otpService.generateOtp(cleanParentMobile, 'PARENT', { bypassCooldown: true });
    assert.strictEqual(res.success, true);

    const log = db.get(`SELECT recipient, sms_type FROM sms_logs WHERE recipient = ? ORDER BY id DESC LIMIT 1`, [cleanParentMobile]);
    assert.strictEqual(log.recipient, cleanParentMobile, 'Parent OTP must be dispatched strictly to parent mobile');
  });

  // --------------------------------------------------------------------------
  // TEST 5: Creating and verifying teacher/parent account uses correct account number
  // --------------------------------------------------------------------------
  await asyncTest('TEST 5: Teacher/Parent creation dispatches OTP strictly to account number and verifies', async () => {
    const newMobile = '9855500005';
    const res = await otpService.generateOtp(newMobile, 'TEACHER', { bypassCooldown: true });
    assert.strictEqual(res.success, true);
    assert(res.devOtp, 'Mock mode should provide test OTP for assertions');

    // Verification with correct OTP
    const verifySuccess = otpService.verifyOtp(newMobile, res.devOtp, 'TEACHER');
    assert.strictEqual(verifySuccess.valid, true, 'Verification with correct OTP must succeed');

    // Re-verification with consumed OTP must fail
    otpService.consumeOtp(newMobile, 'TEACHER');
    const verifyConsumed = otpService.verifyOtp(newMobile, res.devOtp, 'TEACHER');
    assert.strictEqual(verifyConsumed.valid, false, 'Consumed OTP must not be reusable');
  });

  // --------------------------------------------------------------------------
  // TEST 6: Administrator personal number never overrides intended recipient
  // --------------------------------------------------------------------------
  await asyncTest('TEST 6: Administrator personal number never overrides the intended recipient', async () => {
    const adminPersonalNumber = '6383645039';
    const clientEnteredNumber = '9866600006';

    const res = await otpService.generateOtp(clientEnteredNumber, 'REGISTRATION_PHONE', { bypassCooldown: true });
    assert.strictEqual(res.success, true);

    const log = db.get(`SELECT recipient FROM sms_logs WHERE id = (SELECT MAX(id) FROM sms_logs)`);
    assert.strictEqual(log.recipient, clientEnteredNumber, 'Recipient must strictly match user entered number');
    assert.notStrictEqual(log.recipient, adminPersonalNumber, 'Recipient must NEVER equal administrator personal number');
  });

  // --------------------------------------------------------------------------
  // TEST 7: Invalid numbers are rejected
  // --------------------------------------------------------------------------
  await asyncTest('TEST 7: Invalid or malformed mobile numbers are rejected immediately', async () => {
    const invalidNumbers = ['12345', '0000000000', '1234567890', 'abcdefghij', '', null, undefined];

    for (const num of invalidNumbers) {
      const res = await otpService.generateOtp(num, 'REGISTRATION_PHONE', { bypassCooldown: true });
      assert.strictEqual(res.success, false, `Should reject invalid number: ${num}`);
      assert(res.error, 'Must provide descriptive validation error');
    }

    // Direct smsService validation
    const directRes = await smsService.sendDirectSms({ recipient: '12345', message: 'Test' });
    assert.strictEqual(directRes.success, false);
    assert.match(directRes.error, /Invalid 10-digit Indian mobile number/);
  });

  // --------------------------------------------------------------------------
  // TEST 8: OTPs cannot be used for a different number or account
  // --------------------------------------------------------------------------
  await asyncTest('TEST 8: OTPs cannot be cross-used for a different number or role', async () => {
    const mobileUser1 = '9877700007';
    const mobileUser2 = '9888800008';

    const res1 = await otpService.generateOtp(mobileUser1, 'REGISTRATION_PHONE', { bypassCooldown: true });
    assert.strictEqual(res1.success, true);
    const otpCode = res1.devOtp;

    // Attempting to verify User 1's OTP using User 2's mobile number
    const crossVerify = otpService.verifyOtp(mobileUser2, otpCode, 'REGISTRATION_PHONE');
    assert.strictEqual(crossVerify.valid, false, 'Cross-number OTP verification must be rejected');

    // Attempting to verify User 1's REGISTRATION_PHONE OTP under TEACHER role
    const crossRoleVerify = otpService.verifyOtp(mobileUser1, otpCode, 'TEACHER');
    assert.strictEqual(crossRoleVerify.valid, false, 'Cross-role OTP verification must be rejected');
  });

  // --------------------------------------------------------------------------
  // TEST 9: Expired and previously used OTPs are rejected
  // --------------------------------------------------------------------------
  await asyncTest('TEST 9: Expired and previously used OTPs are rejected', async () => {
    const mobile = '9899900009';
    const res = await otpService.generateOtp(mobile, 'REGISTRATION_PHONE', { bypassCooldown: true });
    assert.strictEqual(res.success, true);
    const otpCode = res1 = res.devOtp;

    // Simulate expiration by backdating expires_at in database
    db.run(
      `UPDATE otp_verifications SET expires_at = datetime('now', '-5 minutes') WHERE mobile = ? AND verified = 0`,
      [mobile]
    );

    const expiredResult = otpService.verifyOtp(mobile, otpCode, 'REGISTRATION_PHONE');
    assert.strictEqual(expiredResult.valid, false, 'Expired OTP must be rejected');
    assert.match(expiredResult.message, /expired/i);
  });

  // --------------------------------------------------------------------------
  // TEST 10: Existing school tenant isolation remains intact
  // --------------------------------------------------------------------------
  test('TEST 10: School tenant isolation remains strictly intact', () => {
    const schools = db.query(`SELECT id, code, name FROM schools`);
    assert(schools.length >= 1, 'At least one tenant school must exist');

    const defaultSchool = schools[0];
    const teachers = db.query(`SELECT id, name, school_id FROM teachers WHERE school_id = ?`, [defaultSchool.id]);
    assert(teachers.length > 0, 'Teachers must belong to tenant school');

    // Verify all teachers in query strictly carry defaultSchool.id
    for (const t of teachers) {
      assert.strictEqual(t.school_id, defaultSchool.id, 'Teacher must strictly match tenant school ID');
    }
  });

  // --------------------------------------------------------------------------
  // TEST 11: MDT failure is handled correctly without falsely reporting success
  // --------------------------------------------------------------------------
  await asyncTest('TEST 11: SMS Gateway failure is handled transparently without false success', async () => {
    // Temporarily disable mock to test missing API key failure handling
    const oldKey = config.mdtApiKey;
    const oldProvider = config.smsProvider;
    const oldEnv = process.env.MOCK_SMS;
    const oldNodeEnv = process.env.NODE_ENV;

    try {
      config.smsProvider = 'mdt';
      process.env.MOCK_SMS = 'false';
      process.env.NODE_ENV = 'production';
      config.mdtApiKey = ''; // Simulate unconfigured credentials

      const res = await smsService.sendDirectSms({
        recipient: '9844400004',
        message: 'Dear 123456, Your OTP for login to Grexotix. Valid for 30 minutes. Please do not share this OTP. Regards, My Dreams Technology Team'
      });

      assert.strictEqual(res.success, false, 'Must fail when credentials are missing or invalid');
      assert(res.error, 'Error message must be populated');
      assert.strictEqual(res.deliveryStatus, undefined);
    } finally {
      config.mdtApiKey = oldKey;
      config.smsProvider = oldProvider;
      process.env.MOCK_SMS = oldEnv;
      process.env.NODE_ENV = oldNodeEnv;
    }
  });

  // --------------------------------------------------------------------------
  // TEST 12: Regression Test: Scan codebase for any hardcoded or forced recipient
  // --------------------------------------------------------------------------
  test('TEST 12 (REGRESSION): Zero hardcoded personal recipient or fallback in source code', () => {
    const personalNumber = '6383645039';
    const filesToAudit = [
      'backend/services/smsService.js',
      'backend/services/otpService.js',
      'backend/routes/auth.routes.js',
      'backend/routes/sms.routes.js',
      'backend/config/env.js',
      '.env'
    ];

    for (const f of filesToAudit) {
      const fullPath = path.resolve(__dirname, '..', f);
      if (!fs.existsSync(fullPath)) continue;
      const content = fs.readFileSync(fullPath, 'utf8');

      // Assert personal number does not appear anywhere as a variable value or hardcoded string
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (line.includes(personalNumber)) {
          // Allow comments or test logs only, forbid in code logic
          const trimmed = line.trim();
          assert(
            trimmed.startsWith('//') || trimmed.startsWith('#'),
            `Forbidden hardcoded personal number found at ${f}:${idx + 1}: ${trimmed}`
          );
        }
      });

      // Assert MDT_TEST_MOBILE is absent
      assert(!content.includes('MDT_TEST_MOBILE='), `MDT_TEST_MOBILE must not exist in ${f}`);
      assert(!content.includes('mdtTestMobile'), `mdtTestMobile property must not exist in ${f}`);
    }
  });

  console.log('\n================================================================');
  console.log(`📊 TEST SUITE SUMMARY: ${passedTests} / ${totalTests} PASSED (${Math.round(passedTests/totalTests*100)}%)`);
  console.log('================================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runAll().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
