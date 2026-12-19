async function testAuth() {
  const base = 'http://localhost:3000/api';

  console.log('--- 1. Admin Login ---');
  let res = await fetch(`${base}/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailOrUsername: 'admin', password: 'AdminPassword123!' })
  });
  console.log('Admin:', res.status, await res.json());

  console.log('\n--- 2. Teacher Send OTP ---');
  res = await fetch(`${base}/auth/teacher/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9876500004' })
  });
  console.log('Teacher OTP send:', res.status, await res.json());

  console.log('\n--- 3. Teacher Verify OTP ---');
  res = await fetch(`${base}/auth/teacher/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9876500004', otp: '123456' })
  });
  const teacherData = await res.json();
  console.log('Teacher OTP verify:', res.status, teacherData);

  console.log('\n--- 4. Parent Login ---');
  res = await fetch(`${base}/auth/parent/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9876543210' })
  });
  console.log('Parent login:', res.status, await res.json());

  console.log('\n--- 5. Platform Admin Login ---');
  res = await fetch(`${base}/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailOrUsername: 'admin@grexotix.com', password: 'GrexotixAdmin2026!' })
  });
  console.log('Platform Admin login:', res.status, await res.json());
}

testAuth().catch(console.error);
