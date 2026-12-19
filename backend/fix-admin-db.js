const db = require('./database/db');
const bcrypt = require('bcryptjs');

console.log('=== FIXING ADMINISTRATOR ACCOUNTS IN DATABASE ===');

const passwordHash = bcrypt.hashSync('Grexio@2026#', 10);

// 1. Update User 1
db.run(
  `UPDATE users
   SET username = 'admin@grexotix',
       email = 'admin@grexotix',
       role = 'SUPER_ADMIN',
       school_id = NULL,
       status = 'active',
       password_hash = ?,
       updated_at = CURRENT_TIMESTAMP
   WHERE id = 1`,
  [passwordHash]
);
console.log('✅ User 1 updated: admin@grexotix / SUPER_ADMIN / school_id: NULL');

// 2. Reassign any records pointing to User 7 to User 1
try { db.run("UPDATE school_registrations SET reviewed_by = 1 WHERE reviewed_by = 7"); } catch(e){}
try { db.run("UPDATE audit_logs SET user_id = 1 WHERE user_id = 7"); } catch(e){}
try { db.run("UPDATE notifications SET created_by = 1 WHERE created_by = 7"); } catch(e){}

// 3. Now disable or remove User 7
try {
  db.run("DELETE FROM users WHERE id = 7");
  console.log('✅ Removed duplicate User 7');
} catch (e) {
  db.run("UPDATE users SET username = 'legacy_disabled_7', email = 'legacy_disabled_7@disabled.local', status = 'disabled', role = 'DISABLED' WHERE id = 7");
  console.log('✅ Disabled duplicate User 7');
}

// 4. Verify canonical admin
const admin = db.get("SELECT id, username, email, role, school_id, status FROM users WHERE id = 1");
console.log('Canonical Administrator Record in DB:', admin);
console.log('Password Match for Grexio@2026#:', bcrypt.compareSync('Grexio@2026#', db.get("SELECT password_hash FROM users WHERE id = 1").password_hash));
