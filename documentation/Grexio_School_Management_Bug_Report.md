# Grexio School Management — Bug & Verification Report

> **Project:** Grexio School Management (`grexio school app`)  
> **Date:** December 7, 2026  
> **Environment:** Local Development (`http://localhost:3000`, Node.js `v26.13.1`, built-in `node:sqlite`)

---

## 1. Bugs Found & Fixed During Implementation and Testing

### BUG-01: Live Event In-App Notification `CHECK` Constraint Failure
- **Module:** `backend/services/liveEventNotificationService.js`
- **Symptom:** Creating a `notifications` row for a published/scheduled Live Event failed with `SQLite Error: CHECK constraint failed: type IN ('general', 'academic', 'attendance', 'event', 'emergency', 'holiday', 'announcement')`.
- **Root Cause:** The notification insert used uppercase `'EVENT'` instead of lowercase `'event'`.
- **Fix Applied:** Changed `'EVENT'` to `'event'` in `liveEventNotificationService.js`.
- **Status:** **FIXED & VERIFIED** (in-app notifications and `notification_recipients` rows now insert cleanly).

### BUG-02: SQLite `UNION ALL` Ordering Error in Platform Live Events Overview
- **Module:** `backend/routes/liveEvents.routes.js` (`GET /api/live-events/platform/overview`)
- **Symptom:** Endpoint returned HTTP `500` with `1st ORDER BY term does not match any column in the result set`.
- **Root Cause:** `ORDER BY updated_at DESC` was applied directly to a `UNION ALL` without wrapping the union in a subquery.
- **Fix Applied:** Wrapped the `UNION ALL` in `SELECT * FROM (...) ORDER BY updated_at DESC LIMIT 30`.
- **Status:** **FIXED & VERIFIED** (endpoint returns HTTP `200` with integration error logs and per-school stats).

### BUG-03: Residual Old Brand Strings in Secondary Phrases
- **Module:** `index.html`, `manifest.json`, `package.json`, `lib/screens/login_screen.dart`
- **Symptom:** After primary app title replacement, secondary strings (`Product of Grexotix`, `Grexotix Technologies`, `Grexotix Cloud Workspace`, `NeverSkip Inspired`) still appeared in footers, descriptions, and login subtitles.
- **Fix Applied:** Replaced secondary brand phrases across 13 files with `Product of Grexio`, `Grexio Technologies`, `Grexio Cloud Workspace`, and `Grexio School Management` while preserving internal technical identifiers (`RexApi`, `ERPStorage`, Android application ID).
- **Status:** **FIXED & VERIFIED**.

---

## 2. Previously Reported Critical Bug — Re-Verified

### Standard 1, Section A Student Class Assignment & Smart Attendance Sync
- **Verification:** Enrolled a new student (`Aarav StandardOne`) in `Grade 1` (Standard 1), `Section A` via `POST /api/students`.
- **Observed Result:**
  - Database `students` row saved with exact `class_id` of `Grade 1` and `section_id` of `Section A` (NOT Grade 6).
  - `GET /api/students?classId=<Grade1>&sectionId=<SecA>` immediately returned the student in the Smart Attendance roster.
  - `POST /api/attendance` marked the student `present` and `GET /api/attendance` returned the saved record.
- **Status:** **PASS (Resolved)**.

---

## 3. Blocked / External Dependency Items (Not Local Code Bugs)

| Item | Status | Exact Reason / Missing Credential |
|---|---|---|
| **YouTube Automatic OAuth 2.0 Channel Connection** | **BLOCKED** | Server `.env` does not contain `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (and optional `YOUTUBE_API_KEY`). OAuth consent/token endpoints gracefully return HTTP `503` listing the missing variables. Option A (Manual YouTube Live Stream URL) is active and verified. |
| **Live SMS Delivery via MDT Gateway** | **BLOCKED** | Configured `MDT_API_KEY` in `.env` is rejected by `app.mydreamstechnology.in` with `Invalid Api Key (Code: 001)`. SMS failures are logged safely in `sms_logs` and `event_notifications` without breaking app workflows. |
| **Android APK Rebuild (`flutter build apk`)** | **BLOCKED** | `flutter` CLI SDK is not installed in the system `PATH` on this workstation. All Dart source files (`AndroidManifest.xml`, `main.dart`, `api_service.dart`, `live_events_screen.dart`, dashboards) were updated and reviewed, but a fresh `.apk` binary could not be compiled locally; existing `GrexotixSchoolManagement-v2.5.apk` remains on disk. |
