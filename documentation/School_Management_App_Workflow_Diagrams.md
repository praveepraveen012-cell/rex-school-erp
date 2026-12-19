# Grexotix School Management Platform — End-to-End System Workflow Diagrams

> **Document Type:** Visual Workflow Specification & Architectural Diagrams  
> **Platform Version:** 2.5.0 Production  
> **Target Audience:** Systems Architects, Software Engineers, DevOps, QA, and Technical Leadership  
> **Format:** Standard Mermaid Diagram Specifications

---

## Table of Diagrams
1. [Diagram 1: Overall System Architecture](#diagram-1-overall-system-architecture)
2. [Diagram 2: School Registration, Onboarding & 7-Day Trial Lifecycle](#diagram-2-school-registration-onboarding--7-day-trial-lifecycle)
3. [Diagram 3: Platform Admin Global Governance Workflow](#diagram-3-platform-admin-global-governance-workflow)
4. [Diagram 4: School Admin Daily Operations Workflow](#diagram-4-school-admin-daily-operations-workflow)
5. [Diagram 5: Faculty Hiring & Academic Assignment Workflow](#diagram-5-faculty-hiring--academic-assignment-workflow)
6. [Diagram 6: Parent Portal Access & Child Linking Workflow](#diagram-6-parent-portal-access--child-linking-workflow)
7. [Diagram 7: EMIS Student Enrollment & Class Mapping Workflow](#diagram-7-emis-student-enrollment--class-mapping-workflow)
8. [Diagram 8: Smart Attendance Register & WhatsApp Absentee Alert Pipeline](#diagram-8-smart-attendance-register--whatsapp-absentee-alert-pipeline)
9. [Diagram 9: Fee Ledger, Split Collection & Stamped Receipt Workflow](#diagram-9-fee-ledger-split-collection--stamped-receipt-workflow)
10. [Diagram 10: Homework Creation & 5:00 PM Auto-Dispatch Daemon](#diagram-10-homework-creation--500-pm-auto-dispatch-daemon)
11. [Diagram 11: Multi-Factor Authentication & MDT OTP Verification Flow](#diagram-11-multi-factor-authentication--mdt-otp-verification-flow)
12. [Diagram 12: Web Portal vs Flutter Mobile App Data Synchronization](#diagram-12-web-portal-vs-flutter-mobile-app-data-synchronization)

---

## Diagram 1: Overall System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Presentation Tier"]
        WEB["Responsive Web SPA (HTML5 / Vanilla JS / CSS3)"]
        MOBILE["Mobile App (Flutter / Dart - Android & iOS)"]
    end

    subgraph Gateway["Edge & Ingress Security"]
        CORS["CORS & Origin Filtering"]
        RATELIMIT["Rate Limiter & Shielding"]
        AUTH_MID["JWT Token & Session Verification"]
        TENANT_MID["Tenant Isolation Filter (req.school_id)"]
        SUB_MID["Subscription Guard (enforceActiveSubscription)"]
    end

    subgraph BackendCore["Node.js / Express Micro-Monolith"]
        AUTH_SVC["Auth Service (/api/auth)"]
        PLATFORM_SVC["Platform Service (/api/platform)"]
        STUDENT_SVC["Student SIS (/api/students)"]
        ATTENDANCE_SVC["Attendance Service (/api/attendance)"]
        FEE_SVC["Fee Ledger (/api/fees)"]
        HW_SVC["Homework Engine (/api/homework)"]
        TRANSPORT_SVC["Transport & GPS (/api/transport)"]
        EXAM_SVC["Exams & Grading (/api/exams)"]
    end

    subgraph Workers["Background Asynchronous Daemons"]
        CRON_HW["5:00 PM Homework Dispatch Daemon"]
        CRON_FEE["Fee Reminder Auto-Scheduler"]
        GPS_SIM["Demo GPS Telematics Simulator"]
    end

    subgraph Gateways["Third-Party External Services"]
        MDT_SMS["MDT SMS Gateway API"]
        MDT_WA["MDT WhatsApp Business Cloud API"]
        MAPS["Google Maps Geocoding & Telematics API"]
    end

    subgraph Database["Persistence Tier (SQLite Enterprise)"]
        DB[(school_erp.db<br/>35+ Normalized Tables<br/>Foreign Keys Enabled)]
    end

    WEB --> CORS
    MOBILE --> CORS
    CORS --> RATELIMIT --> AUTH_MID --> TENANT_MID --> SUB_MID
    
    SUB_MID --> AUTH_SVC
    SUB_MID --> PLATFORM_SVC
    SUB_MID --> STUDENT_SVC
    SUB_MID --> ATTENDANCE_SVC
    SUB_MID --> FEE_SVC
    SUB_MID --> HW_SVC
    SUB_MID --> TRANSPORT_SVC
    SUB_MID --> EXAM_SVC

    AUTH_SVC --> DB
    PLATFORM_SVC --> DB
    STUDENT_SVC --> DB
    ATTENDANCE_SVC --> DB
    FEE_SVC --> DB
    HW_SVC --> DB
    TRANSPORT_SVC --> DB
    EXAM_SVC --> DB

    CRON_HW --> HW_SVC
    CRON_HW --> MDT_WA
    CRON_FEE --> FEE_SVC
    CRON_FEE --> MDT_SMS
    GPS_SIM --> TRANSPORT_SVC
    TRANSPORT_SVC --> MAPS
    ATTENDANCE_SVC --> MDT_WA
    AUTH_SVC --> MDT_SMS
```

---

## Diagram 2: School Registration, Onboarding & 7-Day Trial Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Principal as School Principal / Trustee
    participant UI as Web Registration Tab (#register)
    participant AuthRouter as POST /api/schools/register
    participant SubCheck as Subscription Engine
    participant DB as SQLite (schools, users, classes)
    participant PlatformAdmin as Platform Admin Console

    Principal->>UI: Enter School Name, Admin Email, Mobile, Board
    UI->>AuthRouter: Send Registration Payload
    AuthRouter->>DB: Check Unique Email & Phone
    alt Email / Phone Already Exists
        DB-->>AuthRouter: Conflict Found
        AuthRouter-->>UI: 409 Conflict ("Account already registered")
        UI-->>Principal: Display Error Banner
    else New Registration Approved
        AuthRouter->>DB: INSERT INTO schools (id='GRX-SCH-...', status='TRIAL', trial_ends_at=NOW+7d, max_students=20, max_teachers=5)
        AuthRouter->>DB: INSERT INTO users (role='SUPER_ADMIN', school_id='GRX-SCH-...')
        AuthRouter->>DB: INSERT INTO classes (Standards 1-12) & sections (A, B)
        AuthRouter->>DB: INSERT INTO school_registrations (status='APPROVED')
        AuthRouter-->>UI: 201 Created (Token, School ID, Trial Expiry)
        UI->>Principal: Redirect to Dashboard ("7d Trial Active")
    end

    Note over SubCheck,DB: Day 1 - Day 7: Full ERP Access (up to 20 scholars)
    Note over SubCheck,DB: Day 8+: Trial Expired (Blocked by subscriptionCheck.js)
    
    Principal->>UI: Attempt mutating action (e.g. Add Student)
    UI->>SubCheck: POST /api/students
    SubCheck-->>UI: 402 Payment Required ("Trial Expired")
    UI-->>Principal: Present Subscription Upgrade Modal
    Principal->>PlatformAdmin: Submit Payment / License Renewal
    PlatformAdmin->>DB: UPDATE schools SET status='ACTIVE_PRO', trial_ends_at=NULL
    DB-->>Principal: Unrestricted Enterprise Workspace Restored
```

---

## Diagram 3: Platform Admin Global Governance Workflow

```mermaid
flowchart TD
    A["Platform Admin Signs In (admin@grexotix)"] --> B["Global Platform Console (#platform)"]
    B --> C["Review Key Platform Metrics"]
    C --> C1["Total Registered Schools"]
    C --> C2["Active Scholars Across Campuses"]
    C --> C3["Pending Registrations"]
    
    B --> D["School Registrations Queue"]
    D --> D1{"Status Check"}
    D1 -->|Pending| D2["Inspect Application Details"]
    D2 --> D3{"Admin Decision"}
    D3 -->|Approve| D4["Provision Active Tenant Workspace"]
    D3 -->|Reject| D5["Update Status to REJECTED & Send Notice"]

    B --> E["Active Schools Directory"]
    E --> E1["Filter by Board (CBSE / ICSE / State)"]
    E --> E2["View Headcount & Usage Quotas"]
    E --> E3["Extend Free Trial (+7d / +30d)"]
    E --> E4["Switch to Campus Workspace (Impersonation Mode)"]
```

---

## Diagram 4: School Admin Daily Operations Workflow

```mermaid
flowchart TD
    ADMIN["School Super Admin Login"] --> DASH["Central Command Desk (#dashboard)"]
    
    DASH --> SIS["Student Information System (#students)"]
    SIS --> SIS1["Enroll Scholar (EMIS Form)"]
    SIS --> SIS2["Inspect 360 Profile"]
    SIS --> SIS3["Bulk CSV Import"]
    
    DASH --> ATT["Smart Attendance (#attendance)"]
    ATT --> ATT1["Morning Class Roll Call"]
    ATT --> ATT2["One-Click WhatsApp Absent Broadcast"]
    
    DASH --> FEES["Fee Cashier & Ledger (#fees)"]
    FEES --> FEES1["Search Scholar Balance"]
    FEES --> FEES2["Collect Installment (Cash/UPI)"]
    FEES --> FEES3["Print Stamped Receipt"]
    
    DASH --> TT["Timetable & Academics (#timetable)"]
    TT --> TT1["Configure Period Schedule"]
    TT --> TT2["Assign Faculty Slots"]
    
    DASH --> COMM["Communication Hub (#communication)"]
    COMM --> COMM1["Send WhatsApp Circular"]
    COMM --> COMM2["Emergency Notice Broadcast"]
```

---

## Diagram 5: Faculty Hiring & Academic Assignment Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Admin as School Administrator
    participant UI as Staff & Teachers Desk (#teachers)
    participant API as Backend Teachers Route (/api/teachers)
    participant DB as SQLite Database
    actor Teacher as Classroom Faculty

    Admin->>UI: Click "+ Add New Teacher"
    Admin->>UI: Enter Staff ID, Name, Department, Mobile, Email
    UI->>API: POST /api/teachers
    API->>DB: INSERT INTO users (role='TEACHER', email, password_hash)
    API->>DB: INSERT INTO teachers (school_id, user_id, employee_id, ...)
    API-->>UI: 201 Created (Teacher Profile Created)

    Admin->>UI: Open "Academic Assignments" Drawer
    Admin->>UI: Select Teacher, Class (Standard 1), Section (A), Subject (Mathematics)
    UI->>API: POST /api/teachers/:id/assign
    API->>DB: INSERT INTO teacher_assignments (teacher_id, class_id, section_id, subject_id)
    API-->>UI: 200 OK (Assignment Saved)

    Note over Teacher,API: Teacher Signs In
    Teacher->>API: POST /api/auth/login (Teacher Credentials)
    API->>DB: SELECT * FROM teacher_assignments WHERE teacher_id = ?
    DB-->>API: Returns Assigned Classes & Subjects
    API-->>Teacher: JWT Token + Restricted Class Scope
    Note over Teacher: Teacher UI unlocks ONLY assigned classes in Attendance and Homework
```

---

## Diagram 6: Parent Portal Access & Child Linking Workflow

```mermaid
flowchart TD
    P_START["Parent Visits Portal / Opens Mobile App"] --> P_LOGIN["Enter Registered Mobile Number"]
    P_LOGIN --> P_OTP{"Authentication Choice"}
    P_OTP -->|OTP Flow| P_SEND_OTP["System Dispatches 6-Digit OTP via MDT SMS/WhatsApp"]
    P_SEND_OTP --> P_VERIFY_OTP["Parent Inputs OTP"]
    P_OTP -->|Password Flow| P_VERIFY_PASS["Parent Inputs Password"]
    
    P_VERIFY_OTP --> AUTH_SUCCESS["Authentication Successful"]
    P_VERIFY_PASS --> AUTH_SUCCESS

    AUTH_SUCCESS --> QUERY_CHILDREN["System Queries student_parents Table"]
    QUERY_CHILDREN --> CHILD_COUNT{"Linked Children Found?"}
    
    CHILD_COUNT -->|Single Child| DIRECT_DASH["Open Child Dashboard Directly"]
    CHILD_COUNT -->|Multiple Children| CHILD_SWITCH["Render Child Switcher Tabs (e.g. Rahul - Std 2 | Sneha - Std 7)"]
    
    CHILD_SWITCH --> PORTAL_MODULES["Access Child Portal Modules"]
    DIRECT_DASH --> PORTAL_MODULES

    PORTAL_MODULES --> M1["Attendance Calendar (Present/Absent Heatmap)"]
    PORTAL_MODULES --> M2["Daily Homework & Deadlines"]
    PORTAL_MODULES --> M3["Fee Ledger & Online Payment"]
    PORTAL_MODULES --> M4["Official Downloadable Report Cards"]
    PORTAL_MODULES --> M5["Live School Bus Telematics Map"]
```

---

## Diagram 7: EMIS Student Enrollment & Class Mapping Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Admin as School Admin
    participant Form as Enrollment Modal (students.js)
    participant Controller as POST /api/students
    participant Resolver as Class & Section Resolution Engine
    participant DB as SQLite Storage

    Admin->>Form: Fill Form: Name="Arun", Class="Standard 1", Section="A", Mobile="9123456780"
    Admin->>Form: Click "Complete & Save Scholar"
    Form->>Controller: POST /api/students with Form Data
    
    Controller->>Resolver: Resolve Class Identity
    Note over Resolver: CRITICAL FIX APPLIED: Exact Match Resolution
    Resolver->>DB: SELECT id FROM classes WHERE school_id=? AND (id=? OR standard_number='1' OR name='Standard 1')
    DB-->>Resolver: Returns EXACT ID for Standard 1 (Prevents Standard 6 Fallback)
    
    Controller->>Resolver: Resolve Section Identity
    Resolver->>DB: SELECT id FROM sections WHERE class_id=? AND (id=? OR name='A')
    DB-->>Resolver: Returns Section A ID

    Controller->>DB: BEGIN TRANSACTION
    Controller->>DB: INSERT INTO students (admission_no, roll_no, first_name, class_id, section_id, ...)
    Controller->>DB: INSERT OR IGNORE INTO parents (primary_phone)
    Controller->>DB: INSERT INTO student_parents (student_id, parent_id)
    Controller->>DB: INSERT INTO fee_payments (student_id, fee_structure_id, dues)
    Controller->>DB: COMMIT TRANSACTION

    Controller-->>Form: 201 Created (Student Enrolled)
    Form-->>Admin: Show Success Toast & Refresh SIS Table
    Note over Admin,DB: Scholar immediately appears under Standard 1 and in Standard 1 Attendance Register
```

---

## Diagram 8: Smart Attendance Register & WhatsApp Absentee Alert Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Class Teacher
    participant UI as Smart Attendance Register (#attendance)
    participant AttAPI as Attendance Routes (/api/attendance)
    participant DB as Database
    participant WA_Service as WhatsApp Service (MDT Gateway)
    actor Parent as Absent Student's Parent

    Teacher->>UI: Select Class: Standard 1, Section: A, Date: Today
    UI->>AttAPI: GET /api/attendance/students?class_id=X&section_id=Y&date=Today
    AttAPI->>DB: SELECT s.*, a.status FROM students s LEFT JOIN attendance a ...
    DB-->>AttAPI: List of Enrolled Students in Standard 1-A
    AttAPI-->>UI: Render Roll-Call Roster

    Teacher->>UI: Mark Statuses (Present, Absent, Late)
    Teacher->>UI: Click "Submit Register"
    UI->>AttAPI: POST /api/attendance/mark (Array of statuses)
    AttAPI->>DB: Upsert into attendance table
    DB-->>AttAPI: Commit Successful
    AttAPI-->>UI: 200 OK ("Attendance Register Saved")

    Teacher->>UI: Click "Dispatch Absent Alerts (WhatsApp)"
    UI->>AttAPI: POST /api/attendance/broadcast-absent
    AttAPI->>DB: SELECT student, parent_phone FROM attendance WHERE status='ABSENT' AND date=Today
    DB-->>AttAPI: Returns Absent Scholars List
    
    loop For each absent scholar
        AttAPI->>WA_Service: sendTemplateMessage(parent_phone, 'absent_notification', [name, date, school])
        WA_Service->>Parent: WhatsApp Alert: "Dear Parent, your child was marked ABSENT today..."
        WA_Service->>DB: INSERT INTO sms_logs (recipient, message, status='DELIVERED')
    end

    AttAPI-->>UI: 200 OK ("Dispatched X Absentee Alerts via WhatsApp")
```

---

## Diagram 9: Fee Ledger, Split Collection & Stamped Receipt Workflow

```mermaid
flowchart TD
    CASHIER["Cashier Opens Fee Desk (#fees)"] --> SEARCH["Search Scholar (Name or Admission No)"]
    SEARCH --> LEDGER["Load Fee Ledger from /api/fees/student/:id"]
    
    LEDGER --> BREAKDOWN["Display Financial Summary"]
    BREAKDOWN --> B1["Total Annual Dues: ₹45,000"]
    BREAKDOWN --> B2["Previously Paid: ₹20,000"]
    BREAKDOWN --> B3["Outstanding Balance: ₹25,000"]

    BREAKDOWN --> COLLECT["Click 'Collect Fee Installment'"]
    COLLECT --> MODAL["Fill Payment Modal"]
    MODAL --> M1["Installment Amount: e.g. ₹15,000"]
    MODAL --> M2["Payment Mode: UPI / Cash / Cheque / Bank Transfer"]
    MODAL --> M3["Transaction Reference ID"]
    
    MODAL --> SUBMIT["Submit Payment (POST /api/fees/collect)"]
    SUBMIT --> DB_TX["Database Transaction"]
    DB_TX --> T1["Insert record into fee_payments"]
    DB_TX --> T2["Generate Unique Receipt No: RCP-2026-XXXX"]
    DB_TX --> T3["Update outstanding balance in ledger"]

    DB_TX --> RECEIPT["Generate Official Stamped Receipt (PDF / Modal)"]
    RECEIPT --> R1["School Branded Letterhead & Registration No"]
    RECEIPT --> R2["Itemized Fee Category Breakdown"]
    RECEIPT --> R3["Authorized Signature & Digital Stamp Seal"]
    RECEIPT --> PRINT["Cashier Prints or Downloads Receipt"]
    RECEIPT --> WA_RECEIPT["Send PDF Link to Parent WhatsApp via MDT Gateway"]
```

---

## Diagram 10: Homework Creation & 5:00 PM Auto-Dispatch Daemon

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Subject Teacher
    participant UI as Homework Desk (#homework)
    participant API as /api/homework
    participant DB as SQLite Storage
    participant Daemon as 5:00 PM Cron Daemon (homeworkService.js)
    participant WA as MDT WhatsApp Cloud Gateway
    actor Parent as Parent Mobile Device

    Teacher->>UI: Select Class: Std 5-B, Subject: Science
    Teacher->>UI: Enter Title: "Photosynthesis Notes & Diagram", Due Date: Tomorrow
    Teacher->>UI: Select Option: "Queue for 5:00 PM Evening Auto-Dispatch"
    UI->>API: POST /api/homework (status='SCHEDULED', dispatch_time='17:00')
    API->>DB: INSERT INTO homework (...)
    API-->>UI: 201 Created ("Homework Queued for 5:00 PM Dispatch")

    Note over Daemon: Background Cron triggers at 17:00 (5:00 PM) Server Time
    Daemon->>DB: SELECT * FROM homework WHERE status='SCHEDULED' AND date=date('now')
    DB-->>Daemon: Returns all subject assignments for each class
    
    loop For each Class / Section
        Daemon->>DB: Aggregate all subject homework into single daily bulletin
        Daemon->>DB: SELECT parent_phone FROM student_parents JOIN students ...
        DB-->>Daemon: Parent contact numbers
        
        loop For each Parent
            Daemon->>WA: Send Consolidated WhatsApp Message
            WA->>Parent: "Grexotix Daily Homework (Std 5-B): 1. Science - Photosynthesis... 2. Math - Ch 4..."
            Daemon->>DB: INSERT INTO homework_deliveries (homework_id, parent_id, status='SENT')
        end
    end

    Daemon->>DB: UPDATE homework SET status='PUBLISHED' WHERE date=date('now')
```

---

## Diagram 11: Multi-Factor Authentication & MDT OTP Verification Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Parent / Teacher
    participant UI as Login Screen (Web / App)
    participant AuthAPI as /api/auth
    participant OTP_Svc as otpService.js
    participant MDT_GW as My Dreams Technology Gateway
    participant DB as Database (otp_verifications, users)

    User->>UI: Enter Mobile Number: "9876543210", Select Role
    UI->>AuthAPI: POST /api/auth/otp/send
    AuthAPI->>DB: Verify mobile exists in users / parents
    AuthAPI->>OTP_Svc: generateOtp(phone)
    OTP_Svc->>OTP_Svc: Generate cryptographically random 6-digit OTP
    OTP_Svc->>DB: INSERT INTO otp_verifications (phone, otp_hash, expires_at=NOW+10m)
    OTP_Svc->>MDT_GW: Dispatch SMS / WhatsApp via Endpoint
    MDT_GW-->>User: Delivers SMS/WhatsApp: "Your Grexotix verification code is: 849201"
    AuthAPI-->>UI: 200 OK ("OTP Sent Successfully")

    User->>UI: Input 6-Digit OTP: "849201"
    UI->>AuthAPI: POST /api/auth/otp/verify
    AuthAPI->>DB: SELECT * FROM otp_verifications WHERE phone=? AND expires_at > NOW
    
    alt OTP Invalid or Expired
        AuthAPI-->>UI: 401 Unauthorized ("Invalid or expired OTP code")
        UI-->>User: Display Error Banner & "Resend OTP"
    else OTP Verified
        AuthAPI->>DB: DELETE FROM otp_verifications WHERE phone=?
        AuthAPI->>AuthAPI: Sign JWT Token { id, phone, role, school_id }
        AuthAPI-->>UI: 200 OK (JWT Token, User Profile)
        UI->>UI: Save Token to localStorage / SecureStorage
        UI-->>User: Unlock Role Dashboard
    end
```

---

## Diagram 12: Web Portal vs Flutter Mobile App Data Synchronization

```mermaid
flowchart LR
    subgraph WebApp["Web Portal (SPA)"]
        W_UI["Browser DOM"]
        W_API["api.js Client"]
        W_STORE["localStorage / SessionState"]
    end

    subgraph MobileApp["Flutter Mobile Application"]
        M_UI["Flutter Widget Tree"]
        M_STATE["ERP Provider & AppState"]
        M_CACHE["Hive / SharedPreferences Offline Box"]
        M_SYNC["Background Sync Engine"]
    end

    subgraph CloudEngine["Grexotix Central API & DB"]
        CORE_API["Node.js / Express REST API"]
        CENTRAL_DB[(SQLite Enterprise Persistence)]
    end

    W_UI --> W_API -->|Bearer JWT HTTP Requests| CORE_API
    W_API --> W_STORE

    M_UI --> M_STATE
    M_STATE --> M_SYNC
    M_SYNC -->|Online: Direct HTTPS| CORE_API
    M_SYNC -->|Offline: Enqueue Mutations| M_CACHE
    M_CACHE -->|Network Restored: Flush Queue| M_SYNC

    CORE_API <--> CENTRAL_DB
```

---
*End of Workflow Diagrams Document — Grexotix Core Engineering*
