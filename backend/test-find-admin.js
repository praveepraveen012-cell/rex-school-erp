const db = require('./database/db');
console.log(db.query("SELECT id, username, email, role, status FROM users WHERE email LIKE '%admin@grexotix%' OR username LIKE '%admin@grexotix%'"));

