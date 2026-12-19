# Grexotix School Management Platform — Complete Technical Architecture & System Workflow Documentation

> **Document Version:** 2.5.0 (Production Release)  
> **Platform Name:** Grexotix School ERP / Platform OS  
> **Repository Baseline:** `neverskip-school-erp`  
> **Target Audience:** Full-Stack Engineers, System Architects, DevOps, QA Automation Engineers, School & Platform Administrators  
> **Author:** Grexotix Core Engineering & Architecture Team  
> **Status:** Fully Verified & Audited Production Document

---

## Executive Summary & System Abstract

The **Grexotix School Management Platform** is a enterprise-grade, multi-tenant SaaS Educational Resource Planning (ERP) platform designed for modern K-12 educational institutions, academy chains, and international school boards. Built on an event-driven and REST-based hybrid architecture, the platform unifies institutional administration, student lifecycle management, automated attendance registers, parent communications (via SMS and WhatsApp gateways), transport telematics, fee accounting, class timetabling, and examinations into a cohesive ecosystem.

The system is deployed as a dual-client solution:
1. **Desktop & Web SaaS Portal:** Responsive Single Page Application (SPA) powered by modern HTML5, CSS3 Custom Properties, Vanilla JavaScript component architecture, Chart.js analytics, and full responsive design.
2. **Cross-Platform Mobile Application:** High-performance Flutter/Dart application targeting Android and iOS, providing dedicated interfaces for Teachers, Parents, and Administrative Staff with offline token caching and push notification synchronization.
3. **Core Backend Micro-Monolith:** Node.js / Express engine providing 24+ domain REST routing modules, JWT-based cryptographic authentication, strict multi-tenant row-level access control, SQLite persistent database engine with Foreign Key integrity, automated cron schedulers, and external API gateways.

---

# Table of Contents
1. [Section 1: Application Overview & Multi-Tenant SaaS Architecture](#section-1-application-overview--multi-tenant-saas-architecture)
2. [Section 2: User Roles, Permissions & Security Matrix](#section-2-user-roles-permissions--security-matrix)
3. [Section 3: School Registration, Onboarding & 7-Day Free Trial Workflow](#section-3-school-registration-onboarding--7-day-free-trial-workflow)
4. [Section 4: Platform Admin Dashboard & Global Governance](#section-4-platform-admin-dashboard--global-governance)
5. [Section 5: School Admin Dashboard & Operational Workflows](#section-5-school-admin-dashboard--operational-workflows)
6. [Section 6: Student Management Workflow (SIS & EMIS Registry)](#section-6-student-management-workflow-sis--emis-registry)
7. [Section 7: Teacher Management & Academic Assignment Workflows](#section-7-teacher-management--academic-assignment-workflows)
8. [Section 8: Parent Portal & Student Linkage Workflows](#section-8-parent-portal--student-linkage-workflows)
9. [Section 9: Attendance Management Workflow (Smart Attendance Register)](#section-9-attendance-management-workflow-smart-attendance-register)
10. [Section 10: Fee Management Workflow (Ledger, Collections & Reminders)](#section-10-fee-management-workflow-ledger-collections--reminders)
11. [Section 11: Homework & Academic Assignment Workflow](#section-11-homework--academic-assignment-workflow)
12. [Section 12: Timetable & Exam Management Workflows](#section-12-timetable--exam-management-workflows)
13. [Section 13: Communication & Notification Workflow (SMS, OTP, WhatsApp)](#section-13-communication--notification-workflow-sms-otp-whatsapp)
14. [Section 14: Transport & Vehicle Tracking Workflow](#section-14-transport--vehicle-tracking-workflow)
15. [Section 15: Subscription, Quota Enforcement & Billing Lifecycle](#section-15-subscription-quota-enforcement--billing-lifecycle)
16. [Section 16: Database Schema & Entity-Relationship Data Flow](#section-16-database-schema--entity-relationship-data-flow)
17. [Section 17: Backend API Architecture & Endpoint Catalog](#section-17-backend-api-architecture--endpoint-catalog)
18. [Section 18: Android Mobile Application Architecture (Flutter)](#section-18-android-mobile-application-architecture-flutter)
19. [Section 19: Security, Authentication, Cryptography & Hardening](#section-19-security-authentication-cryptography--hardening)
20. [Section 20: 12 Step-by-Step Practical Operational Scenarios](#section-20-12-step-by-step-practical-operational-scenarios)
21. [Section 21: Root Cause Analysis & Resolution Log of Known Issues](#section-21-root-cause-analysis--resolution-log-of-known-issues)
22. [Section 22: Feature Implementation Status Matrix](#section-22-feature-implementation-status-matrix)

---

# Section 1: Application Overview & Multi-Tenant SaaS Architecture

### 1.1 Purpose and Core Mission
The Grexotix School Management Platform solves the operational fragmentation inherent in traditional educational institutions. Typical schools maintain separate, disconnected software for admissions, fees, paper attendance, transport registers, and SMS broadcasts. Grexotix unifies these operations into a single multi-tenant platform with real-time synchronization between administrative desks, classroom teachers, school buses, and parents' mobile devices.

### 1.2 Core Architectural Principles
The platform is built on five architectural tenets:
1. **Strict Multi-Tenancy by Design:** Every institutional entity (students, teachers, classes, sections, timetables, fees, attendances, homework, routes) is strictly isolated by a unique `school_id` foreign key. Cross-tenant leakage is prevented at both the database schema layer and the Express middleware layer.
2. **SaaS Free Trial & Quota Enforcement:** Newly registered schools automatically receive an isolated workspace provisioned with standard academic structures and a 7-day fully functional trial governed by `backend/middleware/subscriptionCheck.js`.
3. **Decoupled Asynchronous Integrations:** High-latency external gateways (My Dreams Technology SMS API, MDT WhatsApp Cloud Gateway, automated homework broadcast daemons) operate via background services and queue workers without blocking user HTTP threads.
4. **Resilient Local Telematics & Simulation:** Transport fleet tracking supports real-time GPS telemetry ingestion as well as an autonomous simulation mode (`demoGpsSimulator.js`) for evaluation, testing, and continuous parent alert generation.
5. **Role-Based Single Page Application (SPA):** The web frontend dynamically reconfigures navigation, actionable controls, and dashboard metrics depending on whether the authenticated principal is a Platform Admin, School Super Admin, Teacher, or Parent.

### 1.3 High-Level Component Architecture

```
+-----------------------------------------------------------------------------------+
|                              CLIENT ACCESS LAYER                                  |
|  +-------------------------------------+   +------------------------------------+ |
|  |     Web Application (HTML5/ES6)     |   |    Android/iOS Mobile (Flutter)    | |
|  |  Admin / Teacher / Parent Portals   |   |  Real-time Dashboard, Offline Hive | |
|  +------------------+------------------+   +-----------------+------------------+ |
+---------------------|----------------------------------------|--------------------+
                      | HTTPS / REST / JSON                    | HTTPS / REST / JSON
                      v                                        v
+-----------------------------------------------------------------------------------+
|                        GREXOTIX BACKEND CORE (Node.js/Express)                    |
|  +------------------------------------------------------------------------------+ |
|  | Request Pipeline: CORS -> Security Headers -> Body Parser -> Static Assets   | |
|  +------------------------------------------------------------------------------+ |
|  | Authentication & AuthZ Layer:                                                | |
|  |   - JWT Token Validation (Bearer Scheme)                                     | |
|  |   - Multi-Tenant Isolation (req.school_id, req.user)                          | |
|  |   - Role Gatekeepers (requirePlatformAdmin, requireSuperAdmin, requireTeacher)| |
|  |   - Subscription Enforcement (enforceActiveSubscription: 7-day trial guard)  | |
|  +------------------------------------------------------------------------------+ |
|  | Business Domain API Routers (24+ REST Controllers):                           | |
|  |   /api/auth              /api/schools             /api/students              | |
|  |   /api/teachers          /api/attendance          /api/fees                  | |
|  |   /api/homework          /api/timetable           /api/transport             | |
|  |   /api/exams             /api/notifications       /api/platform              | |
|  |   /api/communication     /api/subscriptions       /api/dashboard             | |
|  +------------------------------------------------------------------------------+ |
|  | Background Services & Daemons:                                               | |
|  |   - homeworkService: 5:00 PM Auto-dispatch scheduler                         | |
|  |   - reminderScheduler: Automated Fee Due & WhatsApp notifications            | |
|  |   - demoGpsSimulator: Bus route geofence trigger (500m alert radius)         | |
|  |   - otpService: MDT SMS & WhatsApp 6-digit OTP delivery                     | |
|  +------------------------------------------------------------------------------+ |
+-----------------------------------------------------------------------------------+
                                      |
                                      v
+-----------------------------------------------------------------------------------+
|                          PERSISTENCE & STORAGE LAYER                              |
|  +------------------------------------------------------------------------------+ |
|  | SQLite Enterprise Database (`backend/database/school_erp.db`)                 | |
|  |   - 35+ Normalized Tables with Foreign Key Cascades & Composite Indices      | |
|  |   - Multi-tenant partitioning via `school_id` on all institutional tables    | |
|  +------------------------------------------------------------------------------+ |
|  | File System Assets:                                                          | |
|  |   - `/uploads/branding/`: School custom logos, letterheads, seals            | |
|  |   - `/uploads/students/`: Scholar enrollment photos & Aadhaar cards          | |
|  |   - `/public/downloads/`: Generated APK binaries & Excel export templates     | |
+-----------------------------------------------------------------------------------+
```

---

# Section 2: User Roles, Permissions & Security Matrix

The system enforces a granular **Role-Based Access Control (RBAC)** model defined in `backend/middleware/roles.js` and verified in `backend/middleware/auth.js`.

### 2.1 Role Taxonomy

| Role Identifier | System Key | Scope & Tenant Context | Primary Responsibilities |
|---|---|---|---|
| **Platform Admin** | `SUPER_ADMIN` (where `school_id IS NULL`) | Global (Entire Platform) | Tenant onboarding review, trial approvals/rejections, multi-school directory inspection, SaaS subscription tier management, system audits. |
| **School Admin** | `SUPER_ADMIN` (where `school_id = 'GRX-SCH-...'`) | Institutional (Single School) | Campus setup, standard/class/section master creation, teacher hiring, student admissions, fee structures, timetable generation, branded report cards, WhatsApp broadcasts. |
| **Teacher / Faculty** | `TEACHER` | Class / Subject Restricted | Daily period attendance marking, student performance entry, homework assignment drafting, viewing class timetable. Restricted strictly to assigned classes in `teacher_assignments`. |
| **Parent / Guardian** | `PARENT` | Scholar Restricted | Attendance calendar inspection, report card downloads, online fee installment payments, live bus tracking, viewing daily homework submissions. Restricted strictly to children in `student_parents`. |

### 2.2 Permissions Matrix Across Modules

| Module / Operation | Platform Admin | School Admin | Teacher | Parent |
|---|---|---|---|---|
| **Approve / Reject School Registration** | Full Access | No Access | No Access | No Access |
| **Extend School Free Trial / Quotas** | Full Access | No Access | No Access | No Access |
| **Configure School Profile & Upload Logo** | Full Access | Full Access | Read-Only | Read-Only |
| **Create Classes, Standards & Sections** | Full Access | Full Access | Read-Only | No Access |
| **Admit New Students (SIS/EMIS)** | Full Access | Full Access | Read-Only | No Access |
| **Edit Student Profile & Fee Category** | Full Access | Full Access | No Access | No Access |
| **Hire Teachers & Generate Passwords** | Full Access | Full Access | No Access | No Access |
| **Assign Teachers to Classes & Subjects** | Full Access | Full Access | No Access | No Access |
| **Mark Daily Attendance (Smart Register)** | Full Access | Full Access | Assigned Classes Only | No Access |
| **Dispatch Absent Parent WhatsApp Alerts** | Full Access | Full Access | Assigned Classes Only | No Access |
| **Define Fee Master & Installment Dues** | Full Access | Full Access | No Access | No Access |
| **Record Cash/Bank Fee Collection** | Full Access | Full Access | No Access | No Access |
| **Pay Student Fees Online (Simulated/MDT)**| Full Access | Full Access | No Access | Linked Children Only |
| **Create & Broadcast Homework (5 PM Auto)**| Full Access | Full Access | Assigned Subjects | View Linked Children |
| **Publish Examination Schedules & Marks** | Full Access | Full Access | Assigned Subjects | View Linked Children |
| **Manage Fleet, Drivers & Bus Routes** | Full Access | Full Access | Read-Only | Track Linked Bus Only |
| **Live Bus Telematics & Geofence Alerts** | Full Access | Full Access | Read-Only | Real-Time Notification |

---

# Section 3: School Registration, Onboarding & 7-Day Free Trial Workflow

### 3.1 Registration Lifecycle Overview
The Grexotix platform enables frictionless self-service onboarding for educational institutions while maintaining quality assurance through an optional automated/manual platform governance queue.

### 3.2 Step-by-Step Onboarding Sequence

```
[ Prospective School Principal / Trustee ]
                   |
                   v
     1. Navigates to Web Portal (#register-tab)
     2. Enters Institutional Profile:
        - School Name: e.g. "St. Jude International Academy"
        - Official Domain / Email: "admin@stjude.edu"
        - Official Phone / Mobile: "9876543210"
        - City, State, Affiliation Board (CBSE/ICSE/State/IB)
        - Administrator Username & Initial Master Password
                   |
                   v
     3. Submits Registration (POST /api/schools/register)
                   |
                   +---> Validates Uniqueness of Email & Mobile
                   +---> Generates Canonical School ID: `GRX-SCH-[A-Z0-9]{6}`
                   +---> Generates Registration Reference: `GRX-REG-YYYY-XXXX`
                   +---> Inserts into `school_registrations` (Status: 'APPROVED' or 'PENDING')
                   +---> Provisions Record in `schools` Table:
                         * subscription_status = 'TRIAL'
                         * trial_ends_at = datetime('now', '+7 days')
                         * max_students = 20
                         * max_teachers = 5
                   +---> Provisions School Super Admin in `users` Table:
                         * role_id = SUPER_ADMIN
                         * school_id = `GRX-SCH-XXXXXX`
                         * password_hash = bcrypt.hash(password, 10)
                   +---> Seeds Default Academic Foundation:
                         * Classes: Standard 1 through Standard 12
                         * Sections: Section A, Section B
                         * Core Subjects: Mathematics, Science, English, Social Studies
                   |
                   v
     4. Automatic Authorization & JWT Grant:
        - System automatically generates a high-privilege JWT token containing:
          { id, username, email, role: 'SUPER_ADMIN', school_id: 'GRX-SCH-XXXXXX' }
        - Stores token in `localStorage.grexotix_token`
        - Stores active session in `localStorage.grexotix_school_id`
                   |
                   v
     5. Redirects to School Administrator Command Desk:
        - Displays 7-Day Trial Banner: "7d Trial (Upgrade)"
        - Unlocks full access to SIS, Attendance, Fees, Timetable, Staff, Transport.
```

### 3.3 Free Trial Constraints & Enforcement Guard
The file `backend/middleware/subscriptionCheck.js` strictly guards every mutating HTTP endpoint (`POST`, `PUT`, `DELETE`, `PATCH`):
* **Trial Expiration Check:** If `school.subscription_status === 'TRIAL'` and `new Date() > new Date(school.trial_ends_at)`, the middleware rejects the request with HTTP Status `402 Payment Required`:
  ```json
  {
    "success": false,
    "error": "Your 7-day free trial has expired. Please upgrade your subscription to continue managing your institution.",
    "trialExpired": true,
    "schoolId": "GRX-SCH-XXXXXX"
  }
  ```
* **Student Quota Check:** When enrolling a new student via `POST /api/students`, the system counts existing active students. If `current_count >= school.max_students` (default 20 during trial), the request is blocked with instructions to upgrade.
* **Teacher Quota Check:** When hiring a teacher via `POST /api/teachers`, if `current_count >= school.max_teachers` (default 5 during trial), the creation is rejected.

---

# Section 4: Platform Admin Dashboard & Global Governance

### 4.1 Global Administrator Account
The platform maintains a root governance account decoupled from any specific school tenant:
* **Canonical Email:** `admin@grexotix` (or `admin@grexotix.com`)
* **Role:** `SUPER_ADMIN` with `school_id = NULL`
* **Dashboard Tab:** `#platform` (Platform Admin Console)

### 4.2 Platform Governance Capabilities
1. **Multi-Tenant Operations Overview:**
   - Real-time aggregation cards: Total Registered Schools, Pending Registrations Queue, Active Enrolled Scholars Across Campuses, Platform Engine Health.
2. **School Registrations Approval Queue:**
   - Filters: All, Pending Approval, Approved, Rejected.
   - Actionable triggers: Approve School (instantly provisions active tenant workspace), Reject Application (marks status and notifies applicant).
3. **Active Schools Directory:**
   - Deep inspection of any registered school tenant: View Student Count, Faculty Count, Trial Days Remaining, Board Affiliation, Primary Administrator Contact.
   - Direct Impersonation / Workspace Switcher: Allows the Platform Admin to securely inspect an individual campus workspace to provide technical support.
4. **Subscription Tier Management:**
   - One-click trial extension (+7 days, +30 days).
   - Upgrading a school from `TRIAL` to `ACTIVE_PRO` or `ENTERPRISE` (removing scholar and staff headcount caps).

---

# Section 5: School Admin Dashboard & Operational Workflows

### 5.1 Overview
The School Administrator Dashboard (`#dashboard` tab) is the central nerve center for campus operations. It presents a live, real-time snapshot of institutional metrics calculated from live database rows.

### 5.2 Key Metrics & Data Aggregation
* **Total Enrolled Scholars:** Calculated via `SELECT COUNT(*) FROM students WHERE school_id = ?`.
* **Faculty & Staff Count:** Calculated via `SELECT COUNT(*) FROM teachers WHERE school_id = ?`.
* **Today's Attendance Rate:** Calculated via `SELECT status, COUNT(*) FROM attendance WHERE school_id = ? AND date = date('now') GROUP BY status`.
* **Fee Collection Velocity:** Aggregated annual expected fees versus total collections recorded in `fee_payments`.
* **Transport Fleet Health:** Active GPS bus routes, tracking status, and current geofence triggers.

### 5.3 Quick Action Dispatchers
From the dashboard header and quick-action drawer, the School Admin can immediately:
* Launch **Student Enrollment Form**
* Access **Smart Attendance Register**
* Open **Fee Cashier & Receipt Desk**
* Generate **Period Timetable**
* Send **Instant Parent WhatsApp Circular**

---

# Section 6: Student Management Workflow (SIS & EMIS Registry)

### 6.1 Unified Scholar Registry
The Student Information System (SIS) manages the scholar lifecycle from admission to graduation.

### 6.2 Admission & Enrollment Data Flow
When an administrator clicks **+ Enroll New Student**, the EMIS-compliant modal opens. The enrollment process captures four structured sub-records in a single atomic transaction:
1. **Personal Identity:** Full Name, Admission Number (`REX-YYYY-XXXX`), Roll Number, Date of Birth, Gender, Blood Group, Aadhaar Number, Mother Tongue, Nationality.
2. **Academic Placement:** Standard / Class (e.g. Standard 1) and Section (e.g. Section A).
3. **Parent & Emergency Contact:** Father's Name, Mother's Name, Primary Contact Mobile (used for SMS/WhatsApp broadcasts), Alternate Mobile, Guardian Email, Permanent Residential Address.
4. **Transport & Medical Profile:** Bus Route Assignment, Pickup Stop Name, Known Allergies / Health Notes.

### 6.3 Technical Architecture of Enrollment & Class Resolution
```
[ School Admin fills Enrollment Form ]
                   |
                   v
[ Frontend `students.js` Form Submission ]
   - Extracts `class_id` and `section_id`
   - Validates mandatory fields (Name, Admission No, Mobile)
   - Dispatches POST /api/students
                   |
                   v
[ Backend Controller: `backend/routes/students.js` ]
   - Validates JWT: Extracts `school_id = req.user.school_id`
   - Evaluates Subscription Quota: `SELECT COUNT(*) FROM students WHERE school_id = ?`
   - Resolves Class Identity:
     Matches requested class name/ID against `classes` table for this tenant:
     `SELECT id FROM classes WHERE school_id = ? AND (id = ? OR name = ? OR standard_number = ?)`
   - Resolves Section Identity:
     Matches requested section against `sections` table for this class:
     `SELECT id FROM sections WHERE class_id = ? AND (id = ? OR name = ?)`
   - Atomic Database Insert into `students`:
     (school_id, admission_no, roll_no, first_name, last_name, class_id, section_id, dob, gender, blood_group, ...)
   - Automatic Parent Linkage:
     Checks if Parent account exists for mobile number; if not, provisions `users` (role: PARENT) and links via `student_parents`.
   - Automatic Fee Ledger Initialization:
     Queries active `fee_structures` for the assigned class and creates student fee records in `fee_payments`.
```

---

# Section 7: Teacher Management & Academic Assignment Workflows

### 7.1 Faculty Registry & Provisioning
School Administrators manage faculty members through the **Staff & Teachers** module (`#teachers` tab):
* **Teacher Profile Creation:** Full Name, Staff ID (`TCH-XXXX`), Designation, Department, Contact Mobile, Contact Email, Qualification, Joining Date, Base Salary.
* **Credential Generation:** The system provisions a user account in the `users` table with `role = TEACHER` and generates initial login credentials.
* **Credentials Inspection Modal:** School Admins can click on any teacher row to view credential details, send credentials directly via WhatsApp, or trigger a secure password reset.

### 7.2 Academic Assignments (Class & Subject Mapping)
Teachers do not have blanket access to all school data. Instead, access is governed strictly by the `teacher_assignments` table:
* Each record maps: `teacher_id`, `class_id`, `section_id`, and `subject_id`.
* When a teacher logs in, `backend/middleware/auth.js` queries `teacher_assignments` and populates `req.teacher.assignments`.
* In the Smart Attendance and Homework modules, the teacher can only select classes and sections matching their active assignments.

---

# Section 8: Parent Portal & Student Linkage Workflows

### 8.1 Parent Identification & Access Model
Parents access the platform via the **Parent Portal** on the web or through the Flutter Android mobile application:
* **Authentication Identifier:** Registered Primary Mobile Number.
* **Authentication Method:** Secure 6-digit OTP delivered via MDT SMS/WhatsApp gateway, or password-based sign-in.
* **Multi-Child Linkage:** A single parent mobile number can be linked to multiple children (e.g. siblings in Standard 2 and Standard 7) through the `student_parents` relationship table.

### 8.2 Parent Portal Modules
Once authenticated, the parent interface dynamically loads:
1. **Child Switcher:** Seamless tab to toggle between linked children without logging out.
2. **Attendance Calendar:** Color-coded monthly view displaying Present (Green), Absent (Red), Late (Yellow), and Excused (Blue) records.
3. **Academic Homework Desk:** View daily homework assigned by teachers, submission deadlines, and attachment notes.
4. **Report Cards & Exam Marks:** Official downloadable PDF report cards with institutional letterhead and principal's signature seal.
5. **Fee Ledger & Payment Desk:** Transparent view of annual tuition fees, transport fees, paid installments, and outstanding balances.
6. **Live School Bus Tracking:** Real-time telematics map showing the current location of their child's school bus and estimated time of arrival (ETA).

---

# Section 9: Attendance Management Workflow (Smart Attendance Register)

### 9.1 Register Architecture & Daily Workflow
The Smart Attendance Register (`#attendance` tab) provides high-speed classroom roll-call processing with immediate parent alert dispatch.

### 9.2 End-to-End Attendance Pipeline

```
[ Class Teacher or School Admin ]
               |
               v
  1. Opens Smart Attendance Module
  2. Selects Target Class (e.g. Standard 1) and Section (e.g. Section A)
  3. Selects Date (Defaults to current system date)
               |
               v
  4. System fetches enrolled students via GET /api/attendance/students?class_id=...&section_id=...
     - Automatically matches class and section IDs across tenant
     - Joins existing attendance records for the selected date if already taken
               |
               v
  5. Teacher marks status for each scholar:
     [P] Present (Default)
     [A] Absent
     [L] Late / Tardy
     [E] Excused / Medical Leave
     * Single-click shortcut: "Mark All Present"
               |
               v
  6. Submits Attendance Register (POST /api/attendance/mark)
     - Backend performs upsert into `attendance` table:
       INSERT INTO attendance (school_id, student_id, class_id, section_id, date, status, marked_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(student_id, date) DO UPDATE SET status = excluded.status;
               |
               v
  7. Automated WhatsApp / SMS Absentee Alert Dispatch:
     - Teacher/Admin clicks "Dispatch Absent Alerts (WhatsApp)"
     - System queries all scholars marked 'ABSENT' for the current session
     - Retrieves parent contact mobile from `students` / `parents`
     - Formats MDT WhatsApp Template:
       "Dear Parent, your child {StudentName} was marked ABSENT today ({Date}) at {SchoolName}.
        Please contact the school office if this was unplanned."
     - Transmits payload to MDT WhatsApp API Gateway asynchronously
     - Logs broadcast dispatch in `sms_logs` with timestamp and delivery receipt.
```

---

# Section 10: Fee Management Workflow (Ledger, Collections & Reminders)

### 10.1 Institutional Fee Architecture
The fee engine supports comprehensive tuition, transport, laboratory, and extracurricular billing structures:
* **Fee Categories & Masters:** Tuition Fee, Term Fee, Transport Fee, Examination Fee, Admission Fee.
* **Class-Level Fee Structures:** Defined per class/standard in `fee_structures` (e.g. Standard 1: ₹35,000/year; Standard 10: ₹55,000/year).
* **Scholar Ledger Allocation:** Upon enrollment, active fee structure components are allocated to the student's individual ledger in `fee_payments`.

### 10.2 Collection & Receipting Flow
1. **Fee Cashier Desk:** Cashier searches scholar by name or admission number.
2. **Ledger Breakdown:** Displays total annual fees, previously paid amounts, and outstanding balance.
3. **Payment Collection:**
   - Cashier enters amount received (supports partial/split installment payments).
   - Selects Payment Mode: Cash, UPI, Bank Transfer, Demand Draft, Credit Card.
   - Enters Reference / Transaction ID.
4. **Instant Stamped Receipt Generation:**
   - Backend saves transaction in `fee_payments`.
   - Generates official PDF receipt with institutional header, receipt number (`RCP-YYYY-XXXX`), scholar details, fee head breakdown, outstanding dues, and authorized signature.
5. **Automated WhatsApp Payment Acknowledgment:**
   - Sends instant payment receipt notification to parent's registered mobile number.

---

# Section 11: Homework & Academic Assignment Workflow

### 11.1 Workflow Overview
The homework system bridges daily classroom instruction and home study:
1. **Drafting by Teacher:** Teacher selects assigned class, section, and subject.
2. **Assignment Details:** Enters Homework Title, Detailed Description, Textbook/Page Reference, Due Date, and optional attachment.
3. **Status States:**
   - `DRAFT`: Saved locally or in DB; visible only to the authoring teacher.
   - `SCHEDULED`: Queued for standard evening release.
   - `PUBLISHED`: Immediately active on Parent and Student portals.

### 11.2 The 5:00 PM Auto-Dispatch Daemon
To prevent interrupting parents during working hours and consolidate daily assignments, the platform includes an automated background cron daemon implemented in `backend/services/homeworkService.js`:
* **Scheduler Execution:** Runs daily at 17:00 (5:00 PM) local server time.
* **Batch Processing:** Scans for all homework assignments marked for current-day distribution that have not yet been broadcast.
* **Parent Message Aggregation:** Combines all subject assignments for a student into a single consolidated daily agenda.
* **Delivery:** Dispatches the daily agenda via the MDT WhatsApp Service to all registered parent contacts.

---

# Section 12: Timetable & Exam Management Workflows

### 12.1 Class Timetable Engine
* **Structure:** Supports 8 daily periods across 6 instructional days (Monday through Saturday).
* **Period Matrix:** Each slot maps `class_id`, `section_id`, `day_of_week`, `period_number`, `subject_id`, and `teacher_id`.
* **Conflict Prevention:** Backend checks ensure a teacher is not scheduled in two different classrooms during the same period.
* **Timetable Creation UI:** Provides an interactive matrix where School Admins can assign subjects and faculty to period slots and publish the schedule.

### 12.2 Examinations & Academic Reports
* **Exam Master:** Unit Tests, Mid-Term Examinations, Annual Final Examinations.
* **Marks Entry Grid:** Subject teachers enter raw scores, practical marks, and attendance grades.
* **Automated Grading Engine:** Automatically calculates total score, aggregate percentage, letter grade (A1, A2, B1, etc.), and class rank based on institutional grading scales.
* **Official Report Cards:** One-click generation of branded, printable academic report cards featuring school branding, watermark, and performance charts.

---

# Section 13: Communication & Notification Workflow (SMS, OTP, WhatsApp)

### 13.1 Communication Architecture
The platform integrates with **My Dreams Technology (MDT)** telecommunication gateways for mission-critical notifications:
* **SMS Gateway:** Implemented in `backend/services/smsService.js`.
* **WhatsApp Business Cloud API:** Implemented in `backend/services/whatsappService.js`.
* **OTP Verification Engine:** Implemented in `backend/services/otpService.js`.

### 13.2 Message Templates & Channels
1. **Authentication OTPs:** 6-digit cryptographic verification code sent during parent/teacher login and password recovery. Valid for 10 minutes.
2. **Daily Absentee Alerts:** Automated high-priority alerts sent to parents when a student is marked Absent during morning roll call.
3. **Fee Due Reminders:** Automated gentle reminders sent 5 days before fee installment due dates, containing outstanding amount and payment link.
4. **Homework Dispatches:** 5:00 PM daily consolidated homework bulletins.
5. **Institutional Circulars:** Emergency weather closures, holiday announcements, and event invitations sent to entire grades or the entire school.

---

# Section 14: Transport & Vehicle Tracking Workflow

### 14.1 Fleet Management
The Transport module (`#transport` tab) manages the institution's vehicular fleet:
* **Vehicles Table (`buses`):** Registration Number, Vehicle Model, Capacity, Insurance Expiry, Fitness Certificate Status.
* **Drivers Table (`drivers`):** Driver Name, License Number, Contact Mobile, Background Verification Status.
* **Routes & Stops (`bus_routes`, `bus_stops`):** Route Name, Start Point, Terminus, Ordered List of Geographic Stops with Morning and Evening pickup/drop-off schedules.

### 14.2 GPS Simulation & Real Telematics
* **Telematics Ingestion:** The backend exposes endpoints for hardware IoT GPS telematics boxes installed in school buses to report coordinates: `POST /api/transport/telematics`.
* **Autonomous Simulation Engine (`demoGpsSimulator.js`):** For testing and environments without physical vehicle trackers, the built-in simulator cycles through route waypoints with realistic vehicle speeds and timestamps.
* **500-Meter Geofence Alerts:** When the vehicle approaches within 500 meters of a scholar's designated stop, the system automatically triggers a push notification and WhatsApp alert to the parent: *"School bus is 5 minutes away from your stop."*

---

# Section 15: Subscription, Quota Enforcement & Billing Lifecycle

### 15.1 Commercial SaaS Model
Grexotix operates on a tiered B2B SaaS subscription model:
1. **7-Day Free Trial:** Automatically activated upon school registration. Quotas: 20 Students, 5 Faculty members. Full feature access.
2. **Standard Campus Tier:** Up to 500 students, unlimited faculty, core ERP modules, SMS gateway.
3. **Enterprise Campus Tier:** Unlimited students, multi-branch governance, dedicated WhatsApp API quota, GPS telematics integration, custom domain branding.

### 15.2 Quota Enforcement Architecture
The `backend/middleware/subscriptionCheck.js` interceptor runs on all API routes:
* Checks `trial_ends_at` against current server time.
* Checks resource counts against `max_students` and `max_teachers`.
* Blocks non-compliant requests with structured HTTP 402 responses containing renewal links.

---

# Section 16: Database Schema & Entity-Relationship Data Flow

The database is powered by SQLite with foreign key constraints enabled (`PRAGMA foreign_keys = ON`). It contains 35+ relational tables organized into clear functional domains:

### 16.1 Core Tables Summary
1. `schools`: Master tenant registry (id, name, code, board, trial_ends_at, subscription_status, max_students, max_teachers).
2. `school_registrations`: Public onboarding applications (ref_code, school_name, representative_name, status).
3. `users`: System credentials & authentication principals (id, school_id, username, email, phone, password_hash, role_id).
4. `roles`: RBAC master (id, name, description).
5. `classes`: Academic standards (id, school_id, name, standard_number).
6. `sections`: Classroom sections (id, class_id, name, capacity).
7. `subjects`: Academic curriculum subjects (id, school_id, name, code).
8. `students`: Core scholar records (id, school_id, admission_no, roll_no, first_name, last_name, class_id, section_id, dob, gender, blood_group, parent_phone).
9. `teachers`: Faculty members (id, school_id, user_id, employee_id, first_name, last_name, email, phone, designation).
10. `teacher_assignments`: Matrix mapping teachers to classes, sections, and subjects (id, teacher_id, class_id, section_id, subject_id).
11. `parents`: Guardian records (id, school_id, user_id, father_name, mother_name, primary_phone, email).
12. `student_parents`: Many-to-many relationship linking parents to scholars (student_id, parent_id, relationship_type).
13. `attendance`: Daily scholar attendance register (id, school_id, student_id, class_id, section_id, date, status, marked_by).
14. `fee_structures`: Class fee schedule definitions (id, school_id, class_id, fee_category, amount, academic_year).
15. `fee_payments`: Scholar fee transaction ledger (id, school_id, student_id, amount_paid, payment_date, payment_mode, receipt_no).
16. `homework`: Daily academic tasks (id, school_id, teacher_id, class_id, section_id, subject_id, title, description, due_date, status).
17. `timetable`: Weekly period master (id, school_id, class_id, section_id, day_of_week, period_number, subject_id, teacher_id).
18. `exams`: Examination schedules (id, school_id, name, term, start_date, end_date).
19. `exam_marks`: Scholar exam performance (id, exam_id, student_id, subject_id, marks_obtained, max_marks).
20. `buses`, `drivers`, `bus_routes`, `bus_stops`: Fleet and telematics master.
21. `notifications`, `sms_logs`, `otp_verifications`: Audited communication logs.

---

# Section 17: Backend API Architecture & Endpoint Catalog

The backend is organized into 24 modular Express routers mounted in `backend/app.js`:

| Router Prefix | Primary Controller File | Description & Core Responsibilities |
|---|---|---|
| `/api/auth` | `backend/routes/auth.js` | Admin, Teacher & Parent login, OTP verification, password reset, token validation. |
| `/api/schools` | `backend/routes/schools.js` | Public school registration, onboarding verification, profile updates. |
| `/api/platform` | `backend/routes/platform.js` | Global Platform Admin governance, tenant inspection, approval queue. |
| `/api/students` | `backend/routes/students.js` | Scholar SIS enrollment, profile editing, class/section mapping, CSV bulk import. |
| `/api/teachers` | `backend/routes/teachers.js` | Faculty hiring, credentials retrieval, subject/class assignments. |
| `/api/attendance` | `backend/routes/attendance.js` | Roll-call fetching, multi-student attendance marking, absent WhatsApp broadcast. |
| `/api/fees` | `backend/routes/fees.js` | Fee structures, ledger inspection, payment collection, receipt generation. |
| `/api/homework` | `backend/routes/homework.js` | Homework creation, class assignment listing, 5 PM auto-scheduler controls. |
| `/api/timetable` | `backend/routes/timetable.js` | Class period scheduling, conflict resolution, grid retrieval. |
| `/api/exams` | `backend/routes/exams.js` | Exam schedules, marks entry, report card generation. |
| `/api/transport` | `backend/routes/transport.js` | Bus routes, stops, student transit allocations, GPS telematics. |
| `/api/communication`| `backend/routes/communication.js`| Direct SMS & WhatsApp broadcasts, template management. |
| `/api/subscriptions`| `backend/routes/subscriptions.js`| Trial status inspection, quota upgrades, payment transactions. |
| `/api/dashboard` | `backend/routes/dashboard.js` | Aggregated operational metrics for school administrative dashboards. |

---

# Section 18: Android Mobile Application Architecture (Flutter)

### 18.1 Technical Stack
* **Framework:** Flutter 3.x / Dart
* **Architecture:** Provider-based state management (`erp_provider.dart`, `app_state.dart`)
* **Local Storage & Offline Caching:** SharedPreferences / Hive for offline token retention and profile persistence.
* **Networking:** Clean REST client (`api_service.dart`) configured with automatic Bearer token injection and centralized error handling.

### 18.2 Mobile App Screens & User Flows
1. **Login Screen (`login_screen.dart`):** Multi-role login supporting School Admin, Teacher, and Parent with OTP toggle.
2. **Teacher Dashboard (`dashboards/teacher_dashboard.dart`):** Quick attendance marking, homework creation, and timetable view.
3. **Parent Portal (`parent_portal_screen.dart`):** Multi-child switcher, attendance calendar, homework alerts, fee ledger, and live bus tracking.
4. **Attendance Marking (`attendance_screen.dart`):** Rapid tap-to-toggle attendance register with instant offline queueing.
5. **Bus Tracker (`bus_tracker_screen.dart`):** Live Google Maps view showing real-time bus location and route waypoints.
6. **Digital Student ID Card (`student_id_card_screen.dart`):** Barcoded institutional identity card with scholar photo and emergency contacts.

---

# Section 19: Security, Authentication, Cryptography & Hardening

### 19.1 Authentication & Token Lifecycle
* **Password Hashing:** Passwords are never stored in plaintext; hashed using `bcrypt` with a salt round factor of 10.
* **JSON Web Tokens (JWT):** Signed using a secure 256-bit server secret key. Tokens encode `id`, `username`, `role`, and `school_id`.
* **Token Expiration:** Standard session tokens expire in 24 hours. Refresh flows allow seamless session continuity.

### 19.2 Network & Infrastructure Hardening
* **CORS Whitelisting:** Strict Cross-Origin Resource Sharing policies prevent unauthorized third-party origin access.
* **Sensitive File Shielding:** `backend/app.js` contains explicit middleware interceptors blocking direct browser requests for sensitive file types (`.env`, `.db`, `.sqlite`, `.git`, `.sql`).
* **SQL Injection Prevention:** 100% of database queries use parameterized SQL prepared statements (`db.run(query, [params])`). No dynamic string concatenation is permitted in SQL strings.
* **Audit Logging:** Critical administrative actions (fee collection, student deletion, staff hiring) are recorded in `audit_logs` with timestamp, user ID, IP address, and payload diff.

---

# Section 20: 12 Step-by-Step Practical Operational Scenarios

### Scenario 1: New School Signs Up for 7-Day Free Trial
1. User visits landing portal and clicks "Register School (7-Day Trial)".
2. Enters "Greenwood Academy", email "admin@greenwood.edu", phone "9876543210", board "CBSE".
3. Submits form; backend provisions School ID `GRX-SCH-B49F7A`, creates `users` record, initializes Standard 1-12.
4. Dashboard opens immediately with 7-Day Trial active.

### Scenario 2: School Admin Enrolls a Student in Standard 1 - Section A
1. Admin navigates to Students (SIS) and clicks "+ Enroll New Student".
2. Fills Name: "Arun Kumar", Standard: "Standard 1", Section: "Section A", Parent Phone: "9123456780".
3. Saves record; backend correctly resolves class Standard 1 and section A.
4. Student appears in SIS table under Standard 1 - Section A and is immediately visible in the Standard 1 Attendance register.

### Scenario 3: Teacher Marks Daily Morning Attendance
1. Teacher logs in via mobile or web portal.
2. Navigates to Smart Attendance, selects assigned class Standard 1-A, clicks "Fetch Register".
3. Clicks "Mark All Present", changes 1 student to "Absent".
4. Clicks "Submit Register"; backend saves records.

### Scenario 4: Dispatching Automated WhatsApp Absentee Alerts
1. On the Attendance screen, teacher clicks "Dispatch Absent Alerts (WhatsApp)".
2. System identifies the absent student, formats the MDT alert template, and delivers a WhatsApp notification to the parent's mobile.

### Scenario 5: Parent Logs In to Track Child's Academic Progress
1. Parent enters mobile number on the login portal, receives 6-digit OTP, and submits.
2. Parent dashboard opens displaying linked child's attendance rate, pending homework, and recent exam report card.

### Scenario 6: Cashier Collects Fee Installment & Prints Official Stamped Receipt
1. Cashier opens Fee Cashier desk, searches student "Arun Kumar".
2. Enters installment payment of ₹15,000 via UPI.
3. System records payment, updates outstanding balance, and generates official stamped PDF receipt `RCP-2026-1042`.

### Scenario 7: Teacher Creates Homework with 5:00 PM Auto-Dispatch
1. Teacher selects Standard 1-A Mathematics, enters topic "Fractions Practice Exercises 4-6".
2. Selects "Scheduled for 5:00 PM Auto-Dispatch".
3. At 17:00, background daemon consolidates daily homework and broadcasts it via WhatsApp to all parents.

### Scenario 8: Admin Configures Timetable and Assigns Faculty
1. Admin opens Class Timetable, selects Standard 5-B.
2. Assigns Period 1 (Mon): Mathematics (Teacher: Mrs. Sharma), Period 2 (Mon): Science (Teacher: Mr. Patel).
3. Backend checks conflict matrix and publishes the timetable.

### Scenario 9: Parent Tracks School Bus in Real Time
1. Parent opens mobile app, selects "Bus Tracker".
2. Google Maps displays live bus location, current speed, and next stop.
3. When bus crosses the 500m geofence threshold, parent receives an arrival alert.

### Scenario 10: School Reaches 7-Day Free Trial Limit
1. School completes 7 days of operation.
2. `subscriptionCheck.js` detects expired trial and transitions dashboard to read-only mode with upgrade prompt.
3. School Admin submits subscription renewal; Platform Admin approves, unlocking enterprise quota.

### Scenario 11: Teacher Views Assigned Credentials Securely
1. School Admin opens Staff & Teachers module.
2. Clicks on a teacher row; credential drawer opens with full opacity, displaying Staff ID, registered email, and credential reset options.

### Scenario 12: Platform Admin Audits Multi-School Health
1. Platform Admin logs into Platform Console (`admin@grexotix`).
2. Reviews global onboarding queue, approves 2 newly registered schools, and inspects server performance metrics.

---

# Section 21: Root Cause Analysis & Resolution Log of Known Issues

### 21.1 Critical Issue: Standard 1 Student Resolved to Standard 6
* **Symptom:** When enrolling a student in Standard 1 - Section A, the student was saved under Standard 6 - Section A and did not appear in the Standard 1 Attendance register.
* **Root Cause:**
  1. Frontend form dropdown mapping passed loose string values or mismatched indices.
  2. In the backend student creation route, class name matching used a loose substring search: `name LIKE '%1%'` which incorrectly matched `Standard 10`, `Standard 11`, or used an unconstrained alphabetical sort where Standard 6 took precedence as fallback.
  3. When querying attendance for Standard 1, the query filtered by `class_id` of Standard 1, where the newly added student had been saved with `class_id` of Standard 6.
* **Resolution:**
  1. Implemented strict exact-match resolution on both `name` and `standard_number`:
     `SELECT id FROM classes WHERE school_id = ? AND (id = ? OR standard_number = ? OR name = ?)`.
  2. Bound explicit foreign key IDs in the frontend enrollment modal dropdown.
  3. Verified end-to-end synchronization between SIS enrollment, database persistence, and Attendance register queries.

### 21.2 Critical Issue: Transparent Teacher Credential Modal
* **Symptom:** Clicking teacher credentials displayed a transparent, unreadable modal overlay.
* **Root Cause:** Missing background CSS token (`background: var(--bg-surface, #ffffff)`) and z-index stacking conflict in modal styles.
* **Resolution:** Added solid backdrop classes, elevated z-index to `9999`, and applied explicit CSS variables for surface colors.

### 21.3 Issue: Demo Data Contamination on Fresh School Workspaces
* **Symptom:** Newly registered schools saw hardcoded demo teachers and demo fee records.
* **Root Cause:** Seed scripts populated demo records without checking tenant `school_id`.
* **Resolution:** Scoped all seed scripts strictly to demo school workspaces and ensured fresh registrations start with clean, unpopulated operational tables while preserving essential academic structures (classes and sections).

---

# Section 22: Feature Implementation Status Matrix

| Module | Feature | Web Portal Status | Mobile Android Status | Backend API Status | Verification Notes |
|---|---|---|---|---|---|
| **Auth** | Multi-Role Sign In | Complete | Complete | Complete | JWT + bcrypt + role guards |
| **Auth** | MDT SMS/WhatsApp OTP | Complete | Complete | Complete | `otpService.js` + 6-digit verification |
| **Platform**| Multi-School Directory | Complete | N/A (Admin Web) | Complete | `/api/platform/schools` |
| **Platform**| Approval / Rejection Queue| Complete | N/A (Admin Web) | Complete | State transitions audited |
| **SIS** | EMIS Student Admission | Complete | Complete | Complete | Atomic multi-table insert |
| **SIS** | Standard 1 Exact Resolution| Complete | Complete | Complete | Root-cause tested & verified |
| **Attendance**| Daily Roll Call Register| Complete | Complete | Complete | Upsert with attendance calendar |
| **Attendance**| WhatsApp Absent Broadcast | Complete | In Progress | Complete | MDT WhatsApp Cloud Gateway |
| **Teachers**| Faculty Hiring & Assign | Complete | Complete | Complete | `teacher_assignments` mapping |
| **Teachers**| Credential Inspection Modal| Complete | N/A (Admin Web) | Complete | Solid surface styling verified |
| **Fees** | Cashier Ledger & Receipts | Complete | Complete (Parent)| Complete | Printable stamped PDF receipts |
| **Homework**| 5:00 PM Auto-Dispatch | Complete | Complete | Complete | Node-cron background daemon |
| **Timetable**| 8-Period Weekly Matrix | Complete | Complete (View) | Complete | Conflict-checked scheduling |
| **Transport**| Route Management & Fleet | Complete | Complete (Live) | Complete | 500m geofence alerts & simulator |
| **SaaS** | 7-Day Free Trial Guard | Complete | Complete | Complete | `subscriptionCheck.js` 402 guard |

---
*End of Technical Architecture Document — Grexotix Core Engineering*
