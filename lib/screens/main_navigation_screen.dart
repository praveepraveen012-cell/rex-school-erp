import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/erp_provider.dart';
import '../services/app_state.dart';
import '../services/api_service.dart';
import 'login_screen.dart';

// Role Dashboards
import 'dashboards/super_admin_dashboard_view.dart';
import 'dashboards/teacher_dashboard_view.dart';
import 'dashboards/parent_dashboard_view.dart';

// Primary Module Screens
import 'dashboard_screen.dart';
import 'attendance_screen.dart';
import 'fees_screen.dart';
import 'bus_tracker_screen.dart';
import 'parent_portal_screen.dart';

// Academics & Services
import 'homework_screen.dart';
import 'leave_screen.dart';
import 'report_card_screen.dart';
import 'notice_board_screen.dart';
import 'timetable_screen.dart';
import 'class_diary_screen.dart';
import 'staff_room_screen.dart';
import 'classroom_screen.dart';
import 'assignment_screen.dart';
import 'content_library_screen.dart';
import 'evaluation_screen.dart';

// Campus & Administration
import 'contact_directory_screen.dart';
import 'school_strength_screen.dart';
import 'admission_screen.dart';
import 'virtual_office_screen.dart';
import 'fee_analysis_screen.dart';
import 'calendar_screen.dart';
import 'message_center_screen.dart';
import 'feedback_screen.dart';

// Grexotix Operating Modules
import 'ai_assistant_screen.dart';
import 'campus_operations_screen.dart';
import 'hr_management_screen.dart';
import 'management_intelligence_screen.dart';
import 'question_bank_screen.dart';
import 'settings_modules_screen.dart';
import 'student_id_card_screen.dart';

class MainNavigationScreen extends StatefulWidget {
  const MainNavigationScreen({super.key});

  @override
  State<MainNavigationScreen> createState() => _MainNavigationScreenState();
}

class _MainNavigationScreenState extends State<MainNavigationScreen> {
  int _currentIndex = 0;
  String? _lastRole;

  String _resolveRole(ERPProvider erp) {
    // 1. ApiService is the primary authority based on user authentication
    final apiRole = ApiService.activeRole.toUpperCase();
    if (apiRole == 'SUPER_ADMIN') return 'SUPER_ADMIN';
    if (apiRole == 'TEACHER') return 'TEACHER';
    if (apiRole == 'PARENT') return 'PARENT';

    // 2. Fallback to ERPProvider state
    final erpRole = erp.currentRole.toLowerCase();
    if (erpRole == 'teacher') return 'TEACHER';
    if (erpRole == 'parent') return 'PARENT';
    if (erpRole == 'admin' || erpRole == 'super_admin') return 'SUPER_ADMIN';

    return 'PARENT';
  }

  List<Widget> _getPagesForRole(String role) {
    if (role == 'SUPER_ADMIN') {
      return const [
        SuperAdminDashboardView(),
        SchoolStrengthScreen(),
        StaffRoomScreen(),
        FeeAnalysisScreen(),
        VirtualOfficeScreen(),
      ];
    } else if (role == 'TEACHER') {
      return const [
        TeacherDashboardView(),
        AttendanceScreen(),
        HomeworkScreen(),
        NoticeBoardScreen(),
        StaffRoomScreen(),
      ];
    } else {
      return const [
        ParentDashboardView(),
        HomeworkScreen(),
        BusTrackerScreen(),
        FeesScreen(),
        ParentPortalScreen(),
      ];
    }
  }

  List<BottomNavigationBarItem> _getNavItemsForRole(String role) {
    if (role == 'SUPER_ADMIN') {
      return const [
        BottomNavigationBarItem(
          icon: Icon(Icons.dashboard_outlined),
          activeIcon: Icon(Icons.dashboard_rounded),
          label: "Home",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.groups_outlined),
          activeIcon: Icon(Icons.groups_rounded),
          label: "Students",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.badge_outlined),
          activeIcon: Icon(Icons.badge_rounded),
          label: "Teachers",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.insert_chart_outlined_rounded),
          activeIcon: Icon(Icons.insert_chart_rounded),
          label: "Reports",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.more_horiz_rounded),
          activeIcon: Icon(Icons.more_horiz_rounded),
          label: "More",
        ),
      ];
    } else if (role == 'TEACHER') {
      return const [
        BottomNavigationBarItem(
          icon: Icon(Icons.dashboard_outlined),
          activeIcon: Icon(Icons.dashboard_rounded),
          label: "Home",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.how_to_reg_outlined),
          activeIcon: Icon(Icons.how_to_reg_rounded),
          label: "Attendance",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.menu_book_outlined),
          activeIcon: Icon(Icons.menu_book_rounded),
          label: "Homework",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.campaign_outlined),
          activeIcon: Icon(Icons.campaign_rounded),
          label: "Events",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.person_outline),
          activeIcon: Icon(Icons.person_rounded),
          label: "Profile",
        ),
      ];
    } else {
      return const [
        BottomNavigationBarItem(
          icon: Icon(Icons.home_outlined),
          activeIcon: Icon(Icons.home_rounded),
          label: "Home",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.menu_book_outlined),
          activeIcon: Icon(Icons.menu_book_rounded),
          label: "Homework",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.directions_bus_outlined),
          activeIcon: Icon(Icons.directions_bus_filled_rounded),
          label: "Bus",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.account_balance_wallet_outlined),
          activeIcon: Icon(Icons.account_balance_wallet_rounded),
          label: "Fees",
        ),
        BottomNavigationBarItem(
          icon: Icon(Icons.more_horiz_rounded),
          activeIcon: Icon(Icons.more_horiz_rounded),
          label: "More",
        ),
      ];
    }
  }

  void _handleSignOut() {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text("Sign Out"),
        content: const Text("Are you sure you want to sign out of Rex Management App?"),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text("Cancel"),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626)),
            onPressed: () {
              Navigator.pop(ctx);
              ApiService.logout();
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute(builder: (_) => const LoginScreen()),
                (route) => false,
              );
            },
            child: const Text("Sign Out", style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _showChildSwitcher(ERPProvider erp) {
    final students = ApiService.linkedStudents.isNotEmpty
        ? ApiService.linkedStudents
        : [
            {'id': 1, 'first_name': 'Aarav', 'last_name': 'Sharma', 'class_name': 'Grade 10', 'section_name': 'A', 'admission_no': 'REX-2024-001'},
            {'id': 7, 'first_name': 'Ananya', 'last_name': 'Sharma', 'class_name': 'Grade 8', 'section_name': 'B', 'admission_no': 'REX-2024-007'},
          ];

    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Row(
                children: [
                  Icon(Icons.family_restroom, color: Color(0xFF1E3A8A)),
                  SizedBox(width: 8),
                  Text(
                    "Switch Student Ward",
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              const Text(
                "Select which child's academic, bus, and attendance records to view:",
                style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
              ),
              const SizedBox(height: 16),
              ...students.map((s) {
                final fullName = "${s['first_name']} ${s['last_name']}".trim();
                final classInfo = "${s['class_name'] ?? 'Grade 10'}-${s['section_name'] ?? 'A'}";
                final isActive = (ApiService.activeStudent?['id'] == s['id']) ||
                    (ApiService.activeStudent == null && fullName.contains('Aarav'));

                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  decoration: BoxDecoration(
                    color: isActive ? const Color(0xFFEFF6FF) : Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: isActive ? const Color(0xFF2563EB) : const Color(0xFFE2E8F0),
                      width: isActive ? 2 : 1,
                    ),
                  ),
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: isActive ? const Color(0xFF1E3A8A) : const Color(0xFFE2E8F0),
                      child: Text(
                        s['first_name']?[0] ?? 'S',
                        style: TextStyle(
                          color: isActive ? Colors.white : const Color(0xFF0F172A),
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                    title: Text(fullName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                    subtitle: Text("Class: $classInfo • Admission: ${s['admission_no'] ?? 'REX-2024'}"),
                    trailing: isActive ? const Icon(Icons.check_circle, color: Color(0xFF2563EB)) : null,
                    onTap: () {
                      ApiService.switchChild(s);
                      Navigator.pop(ctx);
                      setState(() {});
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text("Switched active ward to $fullName ($classInfo)"),
                          backgroundColor: const Color(0xFF1E3A8A),
                        ),
                      );
                    },
                  ),
                );
              }),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final erp = Provider.of<ERPProvider>(context);
    final role = _resolveRole(erp);

    // Reset current index if role switched
    if (_lastRole != role) {
      _lastRole = role;
      _currentIndex = 0;
    }

    final pages = _getPagesForRole(role);
    final navItems = _getNavItemsForRole(role);

    if (_currentIndex >= pages.length) {
      _currentIndex = 0;
    }

    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF0F172A),
        foregroundColor: Colors.white,
        elevation: 0,
        leading: Builder(
          builder: (ctx) => IconButton(
            icon: const Icon(Icons.menu_rounded, color: Colors.white),
            onPressed: () => Scaffold.of(ctx).openDrawer(),
          ),
        ),
        title: Row(
          children: [
            Container(
              height: 32,
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(6),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withOpacity(0.2),
                    blurRadius: 4,
                  ),
                ],
              ),
              child: Image.asset(
                'assets/branding/grexio-primary-transparent.png',
                height: 22,
                fit: BoxFit.contain,
                alignment: Alignment.center,
                errorBuilder: (ctx, err, stack) => const Icon(
                  Icons.school,
                  color: Color(0xFF7928CA),
                  size: 20,
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    role == 'SUPER_ADMIN'
                        ? "Grexotix Admin Desk"
                        : role == 'TEACHER'
                            ? "Grexotix Faculty App"
                            : "Grexotix Parent Portal",
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      letterSpacing: -0.2,
                      color: Colors.white,
                    ),
                  ),
                  const Text(
                    "Powered by Grexotix • Smart School OS",
                    style: TextStyle(
                      fontSize: 10,
                      color: Colors.white70,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          // Audio chime mute/unmute button
          IconButton(
            tooltip: erp.soundEnabled ? "Sound Alerts On" : "Muted",
            icon: Icon(
              erp.soundEnabled ? Icons.volume_up : Icons.volume_off,
              color: erp.soundEnabled ? const Color(0xFFF59E0B) : Colors.white38,
              size: 20,
            ),
            onPressed: () => erp.toggleSound(),
          ),

          // Multi-child switcher chip for parents
          if (role == 'PARENT')
            InkWell(
              onTap: () => _showChildSwitcher(erp),
              borderRadius: BorderRadius.circular(16),
              child: Container(
                margin: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: const Color(0xFF1E3A8A),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0xFF3B82F6).withOpacity(0.5)),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.swap_horiz, color: Color(0xFF93C5FD), size: 14),
                    const SizedBox(width: 4),
                    Text(
                      ApiService.activeStudent?['first_name'] ?? "Aarav",
                      style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold),
                    ),
                  ],
                ),
              ),
            ),

          // Role Badge
          Container(
            margin: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: Colors.white.withOpacity(0.12),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Colors.white.withOpacity(0.2)),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  role == 'SUPER_ADMIN'
                      ? Icons.admin_panel_settings
                      : role == 'TEACHER'
                          ? Icons.school
                          : Icons.family_restroom,
                  color: const Color(0xFFFCD34D),
                  size: 13,
                ),
                const SizedBox(width: 4),
                Text(
                  role == 'SUPER_ADMIN'
                      ? "Admin"
                      : role == 'TEACHER'
                          ? "Faculty"
                          : "Parent",
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),

          // Sign Out Button
          IconButton(
            tooltip: "Sign Out",
            icon: const Icon(Icons.logout_rounded, color: Colors.white70, size: 20),
            onPressed: _handleSignOut,
          ),
          const SizedBox(width: 4),
        ],
      ),

      drawer: Drawer(
        child: Column(
          children: [
            // Drawer Header - Center Aligned Regal Presentation
            Container(
              width: double.infinity,
              padding: EdgeInsets.fromLTRB(20, MediaQuery.of(context).padding.top + 16, 20, 20),
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [Color(0xFF0F172A), Color(0xFF1E3A8A)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFFFFF),
                        borderRadius: BorderRadius.circular(12),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withOpacity(0.25),
                            blurRadius: 10,
                            offset: const Offset(0, 3),
                          ),
                        ],
                      ),
                      child: Image.asset(
                        'assets/branding/grexio-primary-transparent.png',
                        height: 38,
                        fit: BoxFit.contain,
                        alignment: Alignment.center,
                        errorBuilder: (ctx, err, stack) => const Icon(
                          Icons.school,
                          size: 38,
                          color: Color(0xFF7928CA),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    "Grexio School Management",
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                      fontSize: 15,
                      letterSpacing: -0.2,
                    ),
                  ),
                  const SizedBox(height: 2),
                  const Text(
                    "Empowering Schools with Smart Management",
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Color(0xFFC084FC),
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.12),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      role == 'SUPER_ADMIN'
                          ? "School Workspace • Super Admin"
                          : role == 'TEACHER'
                              ? "School Workspace • Faculty"
                              : "Parent Portal • Linked Ward",
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Color(0xFFFCD34D),
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    "Product of Grexio",
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Colors.white54,
                      fontSize: 9,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ],
              ),
            ),

            // Navigation List Items strictly tailored by role
            Expanded(
              child: ListView(
                padding: EdgeInsets.zero,
                children: [
                  if (role == 'SUPER_ADMIN') ...[
                    _buildDrawerSectionHeader("PRIMARY MODULES"),
                    _buildDrawerItem(
                      icon: Icons.dashboard_outlined,
                      title: "Principal Command Center",
                      isSelected: _currentIndex == 0,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 0);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.groups_outlined,
                      title: "School Strength & Students",
                      isSelected: _currentIndex == 1,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 1);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.badge_outlined,
                      title: "Faculty & Staff Room",
                      isSelected: _currentIndex == 2,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 2);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.insert_chart_outlined_rounded,
                      title: "Audit Reports & Analytics",
                      isSelected: _currentIndex == 3,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 3);
                      },
                    ),
                    _buildDrawerSectionHeader("ADMINISTRATIVE DESKS"),
                    _buildDrawerItem(
                      icon: Icons.account_balance_wallet_outlined,
                      title: "Fee Cashier & Ledger",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const FeesScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.how_to_reg_outlined,
                      title: "Smart Attendance Register",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const AttendanceScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.directions_bus_outlined,
                      title: "Live GPS Bus Fleet",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const BusTrackerScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.campaign_outlined,
                      title: "Automated SMS & Notices",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const MessageCenterScreen()));
                      },
                    ),
                    _buildDrawerSectionHeader("GREXOTIX DIGITAL OPERATING SYSTEM"),
                    _buildDrawerItem(
                      icon: Icons.auto_awesome,
                      title: "AI Principal Assistant",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const AiAssistantScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.app_registration_rounded,
                      title: "Admissions & Enrolment",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const AdmissionScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.quiz_outlined,
                      title: "Question Bank & Assessments",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const QuestionBankScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.corporate_fare_outlined,
                      title: "Campus Operations Hub",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const CampusOperationsScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.badge_outlined,
                      title: "HR, Attendance & Payroll",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const HrManagementScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.insights_rounded,
                      title: "Management Intelligence & KPIs",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const ManagementIntelligenceScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.tune_rounded,
                      title: "Modular Architecture & Campus",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const SettingsModulesScreen()));
                      },
                    ),
                  ] else if (role == 'TEACHER') ...[
                    _buildDrawerSectionHeader("FACULTY MODULES"),
                    _buildDrawerItem(
                      icon: Icons.dashboard_outlined,
                      title: "Teacher Dashboard",
                      isSelected: _currentIndex == 0,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 0);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.how_to_reg_outlined,
                      title: "Mark Class Attendance",
                      isSelected: _currentIndex == 1,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 1);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.menu_book_outlined,
                      title: "Digital Homework Desk",
                      isSelected: _currentIndex == 2,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 2);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.campaign_outlined,
                      title: "Events & Announcements",
                      isSelected: _currentIndex == 3,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 3);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.person_outline,
                      title: "Faculty Profile",
                      isSelected: _currentIndex == 4,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 4);
                      },
                    ),
                    _buildDrawerSectionHeader("CLASSROOM MANAGEMENT"),
                    _buildDrawerItem(
                      icon: Icons.auto_stories_outlined,
                      title: "Class Diary & Lesson Logs",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const ClassDiaryScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.calendar_view_week_outlined,
                      title: "My Timetable Schedule",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const TimetableScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.assignment_outlined,
                      title: "Student Projects & Assignments",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const AssignmentScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.auto_awesome,
                      title: "AI Teacher Assistant",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const AiAssistantScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.quiz_outlined,
                      title: "Question Bank & Tests",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const QuestionBankScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.beach_access_outlined,
                      title: "Faculty Leave Application",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const HrManagementScreen(initialTab: 1)));
                      },
                    ),
                  ] else ...[
                    _buildDrawerSectionHeader("PARENT PORTAL"),
                    _buildDrawerItem(
                      icon: Icons.home_outlined,
                      title: "Child Dashboard",
                      isSelected: _currentIndex == 0,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 0);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.menu_book_outlined,
                      title: "Child's Homework",
                      isSelected: _currentIndex == 1,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 1);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.directions_bus_outlined,
                      title: "Live GPS Bus Tracking",
                      isSelected: _currentIndex == 2,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 2);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.account_balance_wallet_outlined,
                      title: "Tuition Fees & Payments",
                      isSelected: _currentIndex == 3,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 3);
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.person_outline,
                      title: "Child's Profile & Details",
                      isSelected: _currentIndex == 4,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 4);
                      },
                    ),
                    _buildDrawerSectionHeader("ACADEMIC RECORDS"),
                    _buildDrawerItem(
                      icon: Icons.grade_outlined,
                      title: "CBSE Marksheet / Report Card",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const ReportCardScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.calendar_view_week_outlined,
                      title: "Class Timetable",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const TimetableScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.event_note_outlined,
                      title: "School Calendar & Events",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const SchoolCalendarScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.auto_awesome,
                      title: "AI Parent Assistant",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const AiAssistantScreen()));
                      },
                    ),
                    _buildDrawerItem(
                      icon: Icons.qr_code_2_rounded,
                      title: "Digital Student ID Card",
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.push(context, MaterialPageRoute(builder: (_) => const StudentIdCardScreen()));
                      },
                    ),
                  ],

                  _buildDrawerSectionHeader("SESSION & SUPPORT"),
                  _buildDrawerItem(
                    icon: Icons.help_outline,
                    title: "Helpdesk & Feedback",
                    onTap: () {
                      Navigator.pop(context);
                      Navigator.push(context, MaterialPageRoute(builder: (_) => const FeedbackScreen()));
                    },
                  ),
                  ListTile(
                    leading: const Icon(Icons.logout_rounded, color: Color(0xFFDC2626)),
                    title: const Text(
                      "Sign Out",
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFFDC2626),
                      ),
                    ),
                    subtitle: const Text(
                      "Return to login",
                      style: TextStyle(fontSize: 11),
                    ),
                    onTap: () {
                      Navigator.pop(context);
                      _handleSignOut();
                    },
                  ),
                ],
              ),
            ),

            // Footer
            Container(
              padding: const EdgeInsets.all(16),
              color: const Color(0xFFF8FAFC),
              child: const Row(
                children: [
                  Icon(Icons.shield_outlined, color: Color(0xFF16A34A), size: 18),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      "Rex Management App • Role Verified",
                      style: TextStyle(
                        fontSize: 11,
                        color: Color(0xFF64748B),
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),

      body: IndexedStack(
        index: _currentIndex,
        children: pages,
      ),

      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.06),
              blurRadius: 10,
              offset: const Offset(0, -3),
            ),
          ],
        ),
        child: BottomNavigationBar(
          currentIndex: _currentIndex,
          onTap: (index) => setState(() => _currentIndex = index),
          type: BottomNavigationBarType.fixed,
          backgroundColor: Colors.white,
          selectedItemColor: const Color(0xFF1E3A8A),
          unselectedItemColor: const Color(0xFF94A3B8),
          selectedLabelStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11),
          unselectedLabelStyle: const TextStyle(fontSize: 11),
          elevation: 0,
          items: navItems,
        ),
      ),
    );
  }

  Widget _buildDrawerSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
      child: Text(
        title,
        style: const TextStyle(
          color: Color(0xFF94A3B8),
          fontSize: 11,
          fontWeight: FontWeight.bold,
          letterSpacing: 0.8,
        ),
      ),
    );
  }

  Widget _buildDrawerItem({
    required IconData icon,
    required String title,
    bool isSelected = false,
    String? badge,
    Color? badgeColor,
    required VoidCallback onTap,
  }) {
    return ListTile(
      dense: true,
      leading: Icon(
        icon,
        color: isSelected ? const Color(0xFF1E3A8A) : const Color(0xFF475569),
        size: 20,
      ),
      title: Text(
        title,
        style: TextStyle(
          fontSize: 13,
          fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
          color: isSelected ? const Color(0xFF1E3A8A) : const Color(0xFF1E293B),
        ),
      ),
      trailing: badge != null
          ? Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(
                color: badgeColor ?? const Color(0xFF2563EB),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                badge,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                ),
              ),
            )
          : null,
      selected: isSelected,
      selectedTileColor: const Color(0xFFEFF6FF),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      onTap: onTap,
    );
  }
}
