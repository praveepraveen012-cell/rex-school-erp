# GREXOTIX SCHOOL MANAGEMENT — FREE TRIAL FIX, REAL-TIME SMS & ROLE-BASED DASHBOARD REPORT

**Date:** October 28, 2026  
**Platform:** Grexotix School Management SaaS Platform (Web App & Flutter/Dart Mobile App)  
**Repository:** `neverskip-school-erp`  
**Branch:** `main` (Remote: `https://github.com/praveepraveen012-cell/rex-school-erp.git`)  
**Production Deployment:** GitHub Pages (`https://praveepraveen012-cell.github.io/rex-school-erp/`)  

---

## 1. Executive Summary & Root Cause Analysis

### Background & Problem Statement
1. **SMS Provider Consolidation:** Previously, legacy references to Twilio and Fast2SMS existed in configuration, homework services, and documentation. The platform required eliminating Twilio and Fast2SMS completely, retaining **My Dreams Technology (MDT)** as the sole, authoritative SMS gateway across all services.
2. **Elimination of Demo OTP:** The platform previously had demo fallbacks with hardcoded `123456` in Flutter mobile (`login_screen.dart`, `api_service.dart`), Web app (`js/api.js`, `js/auth-ui.js`), and backend `env.js`. The OTP pipeline required true real-time generation and live dispatch with no demo shortcuts.
3. **Real-time SMS Dispatch & Error Transparency:** `otpService.js` previously dispatched SMS asynchronously without awaiting the My Dreams Technology API response. If the gateway rejected delivery (e.g. low balance or missing credentials), the failure was swallowed and fake success was reported. Real-time synchronous dispatch and transparent gateway error reporting were required.
4. **7-Day Free Trial Visibility & Registration:** The 7-day free trial button was previously missing or obscured on landing screens.
5. **Teacher Dashboard Workflow Cleanup:** The teacher dashboard contained an extraneous "Assigned Student(s)" standalone menu item that mapped to administrative student management, breaching role boundaries.

### Root Cause Analysis & Solutions Implemented
- **Legacy Provider Artifacts:** Replaced all Twilio and Fast2SMS references. Converted `backend/services/smsService.js` and `backend/services/otpService.js` to route 100% of SMS dispatches exclusively through the **My Dreams Technology Gateway** (`http://app.mydreamstechnology.in/vb/apikey.php`).
- **Demo Fallback Stripping:** Removed `devDefaultOtp: '123456'` and `enableDevOtp: true` from backend `.env` and `env.js`. Removed `123456` placeholders and auto-filling from `js/auth-ui.js`, `js/api.js`, and Flutter `lib/screens/login_screen.dart`.
- **Awaiting Gateway Feedback:** Made `otpService.generateOtp` fully `async`. It now awaits `smsService.sendOtpSms` before returning a response. When the gateway returns a status (e.g. `{"status":"false","code":"009","description":"Parent has Less Balance!"}`), the system reports the exact error to the user rather than faking success.

---

## 2. Deliverable 1: 7-Day Free Trial Visibility & Landing Options

A prominent, high-contrast action button is live on the first screen across both Web and Android Mobile:

**🎁 Start Your 7-Day Free Trial**

### Web Application (`index.html`, `js/auth-ui.js`)
- **Top Header Nav & Hero Banner:** High-visibility purple gradient button (`🎁 Start 7-Day Free Trial`).
- **Unified 4-Entry Landing Screen:**
  1. **🎁 Register Your School — Start 7-Day Free Trial** (Opens full trial registration with dual OTP verification)
  2. **Existing School Login** (Dedicated School ID `GRX-SCH-XXXXXX` and Password)
  3. **Teacher Login** (Staff mobile authentication with real-time dynamic 6-digit OTP)
  4. **Parent Login** (Multi-child single sign-on via registered mobile OTP)

### Android Mobile App (`lib/screens/login_screen.dart`, `lib/screens/dashboards/super_admin_dashboard_view.dart`)
- **First-Screen Card Button:** Prominent `🎁 Start Your 7-Day Free Trial` button at the top of the auth container.
- **Top Trial Banner:** Integrated into `super_admin_dashboard_view.dart` displaying remaining trial days and a **Subscribe Now** action button.
- **Tab Controller Sync:** 4 clearly labeled tabs matching web options.

---

## 3. Deliverable 2: My Dreams Technology (MDT) as the Sole SMS Gateway

All SMS communications are routed exclusively through the **My Dreams Technology** platform.

### Gateway Specification
- **Endpoint:** `http://app.mydreamstechnology.in/vb/apikey.php`
- **Method:** `POST` / `GET` with URL-encoded parameters.
- **Parameters:**
  - `apikey`: Configured in `backend/.env` (`MDT_API_KEY`)
  - `senderid`: Registered DLT header (`MDT_SENDER_ID`, default: `MDTDMO`)
  - `number`: 10-digit clean mobile number
  - `message`: Text message body
  - `format`: `json`
  - `templateid`: Registered DLT template ID (optional)

### Modules Covered by My Dreams Technology
1. **School Registration Phone OTP:** `/api/auth/registration/send-phone-otp`
2. **Teacher Login OTP:** `/api/auth/teacher/send-otp` and `/api/auth/teacher/login-credentials`
3. **Parent Login OTP:** `/api/auth/parent/send-otp`
4. **Absentee Alert SMS:** `smsService.sendAbsenteeAlert()` sent daily when teachers mark attendance
5. **Emergency & Broadcast SMS:** `smsService.sendBroadcastSms()`
6. **Direct SMS Dispatch & Admin Testing:** `/api/sms/test`

### Live Gateway Verification
A live HTTP test against `http://app.mydreamstechnology.in/vb/apikey.php` using API Key `[CONFIGURED_IN_ENV]` and mobile `6383645039` verified the integration:
```json
{
  "status": "false",
  "code": "009",
  "description": "Parent has Less Balance!"
}
```
The backend correctly parses this response and reports:
`"My Dreams Technology SMS Error: Parent has Less Balance! (Code: 009). Please recharge your SMS balance at app.mydreamstechnology.in."`
When account credits are replenished at `app.mydreamstechnology.in`, SMS messages will immediately clear gateway routing.

---

## 4. Deliverable 3: Real-Time OTP Generation & Verification Architecture

### Security Pipeline
1. **Dynamic Cryptographic Generation:**
   - 6-digit random integers generated using `crypto.randomInt(100000, 1000000)`.
   - Never hardcoded (`123456` completely purged).
   - Stored in SQLite as SHA-256 hashes (`otp_hash` in `otp_verifications`).
2. **Rate Limiting & Cooldown:**
   - 60-second cooldown strictly enforced via database timestamp check (`datetime(created_at, '+60 seconds') > datetime('now')`).
   - Rapid resend attempts return `429 Too Many Requests`.
3. **Expiry & Brute-Force Protection:**
   - 5-minute strict time-to-live (`expires_at`).
   - Maximum 3 incorrect verification attempts before the OTP is invalidated.
4. **Single-Use Replay Protection:**
   - Once verified, the OTP record is marked consumed (`consumeOtp()` sets `verified = 2`).
   - Reused OTP attempts return `400 Bad Request`.
5. **Real-time Client Delivery:**
   - Client responses do not contain `devOtp` or `devOtpHint` in live production. The OTP is delivered solely over the cellular network via My Dreams Technology.

---

## 5. Deliverable 4: Teacher Dashboard & RBAC Cleanup

### Changes to Teacher Dashboard
- **Removed Standalone "Assigned Student(s)" Option:** Removed `teacher-students` view and routing from `js/app.js` and `lib/screens/dashboards/teacher_dashboard_view.dart`.
- **Preserved Authorized Teaching Functionality:**
  - Teacher Profile & assigned classes/sections (`Grade 10-A`, `Grade 10-B`).
  - Attendance marking for assigned classes.
  - Two-step homework creation with draft submission for School Admin approval.
  - Timetable, exam marks entry, and notifications.
- **Administrative Restriction:** Teachers are blocked from billing, school registration, staff creation, and superadmin controls.

---

## 6. Verification & Automated Test Results

### Automated Suite 1: Full SaaS Verification Suite (`backend/test-saas-complete-suite.js`)
- **Total Journeys Tested:** 17
- **Passed:** 17
- **Failed:** 0
- **Success Rate:** 100%

| Test Journey | Verification Area | Result |
| :--- | :--- | :---: |
| **TEST OTP** | Real Dynamic Phone & Email OTP Pipeline | **PASS** |
| **TEST A** | School Self-Registration & 7-Day Trial Activation | **PASS** |
| **TEST OTP-REUSE** | Reused OTP Rejection & Single-Use Enforcement | **PASS** |
| **TEST B** | Duplicate Registration Prevention | **PASS** |
| **TEST C** | Mobile/Android Registration & Shared Sync | **PASS** |
| **TEST D** | Existing School Login & Account Recovery | **PASS** |
| **TEST E** | Trial Countdown, Expiry & Data Preservation | **PASS** |
| **TEST F** | Automated Email Reminders & Cooldown | **PASS** |
| **TEST G** | School Admin Staff & Student Management | **PASS** |
| **TEST H** | Two-Step Homework Approval Workflow | **PASS** |
| **TEST I** | Parent Role Restrictions & Multi-Child Scoping | **PASS** |
| **TEST TEACHER-RBAC** | Teacher Dashboard Scoping & Role Isolation | **PASS** |
| **TEST J** | Multi-School Isolation & Cross-Tenant Protection | **PASS** |
| **TEST K** | Subscription Payments Sandbox & Tax Invoicing | **PASS** |
| **TEST L** | Existing ERP Features Regression (Fees, RFID, Bus GPS) | **PASS** |
| **TEST M** | Database Persistence & Schema Integrity | **PASS** |
| **TEST N** | Static Analysis & Build Verification | **PASS** |

### Automated Suite 2: Core ERP 34-Test Suite (`backend/test-suite.js`)
- **Total Tests:** 34
- **Passed:** 34
- **Failed:** 0
- **Success Rate:** 100%

### Automated Suite 3: Dart Syntax Balance (`backend/test-dart-syntax.js`)
- **Status:** **PASS** (100% of Dart source files in `lib/` are syntactically balanced).

---

## 7. Configuration Requirements for Live SMS Delivery

To send real SMS to mobile devices via My Dreams Technology:
1. Ensure `MDT_API_KEY` in `.env` is set to an active API key with available credits.
2. If using DLT templates, set `MDT_TEMPLATE_ID` in `.env`.
3. To recharge credits or review gateway logs, log into `http://app.mydreamstechnology.in/`.
