# Grexio School Management (School OS) — Engineering Audit Report

**Audit Date:** 2026-12-22  
**Environment:** Local Windows (`http://127.0.0.1:3000`, Node.js v26.13.1, SQLite, Microsoft Edge CDP)  
**Test Command:** `npm test` (`node backend/run-engineering-suite.js`)

## 1. Project Architecture
- **Web Frontend**: Vanilla HTML/CSS/JS SPA (`index.html`, `css/`, `js/`), PWA (`manifest.json`, `sw.js`). *(Note: No React/Vite build step is used; `index.html` loads `js/*.js` directly.)*
- **Mobile Application**: Flutter / Dart (`pubspec.yaml`, `lib/`, `android/`, `ios/`).
- **Backend**: Node.js + Express v5 (`server.js`, `backend/app.js`, 26 route modules in `backend/routes/`).
- **Database**: SQLite (`database.sqlite` via `backend/database/db.js`, relational schema with foreign keys ON in `backend/database/schema.sql`).
- **Hosting & CI/CD**: `.github/workflows/deploy.yml` (GitHub Pages static deployment), `build_apk.yml`, `build_ios.yml`, plus newly added `.github/workflows/ci.yml`.

## 2. Ten-Area Engineering Readiness Assessment

| # | Area | Initial Status | Post-Fix Status | Evidence / Notes |
|---|---|---|---|---|
| 1 | Authentication | FAIL | **PASS** | `POST /api/auth/logout` now revokes JWT in `sessions`; all 4 roles & invalid logins verified (`npm test`) |
| 2 | Authorization & Multi-School Isolation | FAIL | **PASS** | Removed `school_id` fallback in `auth.js`; verified Teacher/Parent/Cross-School `403` isolation |
| 3 | Security Audit | FAIL | **PASS (with note)** | Production fails fast on weak/missing `JWT_SECRET`; CORS restricted in prod; sensitive files return `403`. `npm audit --omit=dev` reports 4 non-critical deps (2 moderate, 2 high) |
| 4 | Bot Protection & Abuse Prevention | GAP | **PASS** | `rateLimiter.js` enforces strict limits in production (`30`/`10` per 5m) even behind local reverse proxy; enquiry endpoint rate-limited |
| 5 | Edge Cases & Failure Handling | PASS | **PASS** | Empty/invalid inputs, Standard 1-A -> Smart Attendance sync, and duplicate transaction handling verified |
| 6 | Payment & Subscription Verification | FAIL | **PASS (Sandbox)** | Added `transactionRef` idempotency (`409 DUPLICATE_TRANSACTION`) & prod sandbox block; live gateway webhook integration still required before charging real money |
| 7 | Performance Testing | PASS | **PASS** | `/api/health` 3ms, `/api/auth/login` 109ms, `/api/students` 3ms, 20 concurrent health checks 19ms |
| 8 | Automated Test Suite | GAP | **PASS** | Unified `npm test` (`16/16` passing) covering unit, security, auth, isolation, E2E, payments, and burst load |
| 9 | CI/CD, Monitoring & Rollback | GAP | **GAP (Partial)** | Added `.github/workflows/ci.yml`; `deploy.yml` still uploads `.` to GitHub Pages; automated DB backup/restore not yet executed |
| 10 | Web, Android & iOS Compatibility | PASS (Web) / UNKNOWN (Native) | **PASS (Web) / UNKNOWN (Native)** | Web responsive verified across 12 viewports (`320px–1920px`); Dart syntax balanced; Flutter/Xcode not installed on this Windows host |
