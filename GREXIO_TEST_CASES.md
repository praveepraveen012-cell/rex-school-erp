# Grexio School Management — Executed Test Cases

**Command:** `npm test` (`node backend/run-engineering-suite.js`)  
**Result:** **16 Passed / 0 Failed**

| Category | Test Name | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| Unit/Build | JS syntax check (server, app, home, api, preview) | Exit 0 | 5 core JS files syntax valid | **PASS** |
| Unit/Build | Flutter Dart syntax check (lib/) | Exit 0 | All Dart files syntactically balanced | **PASS** |
| Security | Production fails fast if JWT_SECRET is missing/weak | Process throws | Fatal startup guard verified | **PASS** |
| Security | Sensitive files blocked over HTTP (`/.env`, `/database.sqlite`, `/package.json`) | HTTP 403 | All 3 returned 403 | **PASS** |
| Auth | Health check endpoint responds 200 | HTTP 200 `status: ok` | 200 OK (3 ms) | **PASS** |
| Auth | Empty & invalid credentials rejected | 400 / 401 | 400 empty, 401 wrong password | **PASS** |
| Auth | Valid logins for School Admin, Teacher, Parent, App Admin | 4x HTTP 200 + JWT | 4/4 roles authenticated (109 ms) | **PASS** |
| Auth | Logout invalidates JWT token on server | 401 `SESSION_REVOKED` | Revoked token rejected 401 | **PASS** |
| Isolation | Teacher blocked from fees & platform admin | HTTP 403 | Both returned 403 | **PASS** |
| Isolation | Parent sees only linked child & blocked from other student fees | 1 student, 403 other | Strictly isolated to 1 child | **PASS** |
| Isolation | Cross-school isolation (`GRX-TEST-001` vs `GREXIODEMO001`) | HTTP 403/404 | Blocked with 403 | **PASS** |
| E2E | Standard 1-A students appear in Smart Attendance sheet | Std 1-A roster returned | 6 students synced (3 ms) | **PASS** |
| Validation | Public School Enquiry rejects invalid email & accepts valid submission | 400 bad, 201 valid | Verified 400 & 201 | **PASS** |
| Payments | Subscription verify enforces duplicate `transactionRef` idempotency | HTTP 409 | Duplicate blocked 409 | **PASS** |
| Payments | Fee payment rejects negative/unauthorized amounts | HTTP 400/403 | Rejected 403 | **PASS** |
| Performance | 20 concurrent `/api/health` requests | All 200 < 2000ms | 20/20 in 19 ms | **PASS** |
| Native Mobile | `flutter build apk` / `flutter build ios` | Signed/debug builds | Not run (no Flutter/Xcode on host) | **NOT RUN** |
