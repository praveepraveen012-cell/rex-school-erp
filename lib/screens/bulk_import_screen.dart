import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../services/api_service.dart';

class BulkImportScreen extends StatefulWidget {
  final int initialTab;
  const BulkImportScreen({super.key, this.initialTab = 0});

  @override
  State<BulkImportScreen> createState() => _BulkImportScreenState();
}

class _BulkImportScreenState extends State<BulkImportScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;

  // Student Import State
  final _studentCsvController = TextEditingController();
  bool _studentParsing = false;
  bool _studentImporting = false;
  Map<String, dynamic>? _studentPreviewData;
  String? _studentError;

  // Teacher Import State
  final _teacherCsvController = TextEditingController();
  bool _teacherParsing = false;
  bool _teacherImporting = false;
  Map<String, dynamic>? _teacherPreviewData;
  String? _teacherError;

  static const String sampleStudentsCsv =
      "Student Name,Admission Number,Class,Section,Parent Name,Parent Mobile,Date of Birth\n"
      "Aarav Patel,STU-2026-001,Grade 10,A,Rajesh Patel,9876543210,2010-05-15\n"
      "Priya Sharma,STU-2026-002,Grade 1,C,Sunil Sharma,9876543211,2019-08-20\n"
      "Rohan Iyer,STU-2026-003,Grade 6,D,Venkatesh Iyer,9876543212,2014-03-12";

  static const String sampleTeachersCsv =
      "Employee ID,Teacher Name,Mobile Number,Email Address,Department,Designation\n"
      "EMP-MTH-01,Anitha Raman,9876500004,anitha.math@grexotix.edu,Mathematics,Senior Secondary HOD\n"
      "EMP-SCI-02,Suresh Menon,9876500005,suresh.physics@grexotix.edu,Science,Physics Faculty\n"
      "EMP-ENG-03,Deepa Nair,9876500006,deepa.english@grexotix.edu,English,Language Department Lead";

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this, initialIndex: widget.initialTab);
  }

  @override
  void dispose() {
    _tabController.dispose();
    _studentCsvController.dispose();
    _teacherCsvController.dispose();
    super.dispose();
  }

  // --------------------------------------------------------------------------
  // Student Import Handlers
  // --------------------------------------------------------------------------
  Future<void> _handleStudentPreview() async {
    final text = _studentCsvController.text.trim();
    if (text.isEmpty) {
      setState(() => _studentError = "Please enter or paste CSV data to preview.");
      return;
    }

    setState(() {
      _studentParsing = true;
      _studentError = null;
      _studentPreviewData = null;
    });

    final res = await ApiService.previewStudentImport(text, fileName: 'students_bulk.csv');
    setState(() => _studentParsing = false);

    if (res['success'] == true) {
      setState(() => _studentPreviewData = res);
    } else {
      setState(() => _studentError = res['error'] ?? "Failed to parse students spreadsheet.");
    }
  }

  Future<void> _handleStudentConfirm() async {
    final validRecords = _studentPreviewData?['validRecords'] as List<dynamic>?;
    if (validRecords == null || validRecords.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text("No valid student records to import.")),
      );
      return;
    }

    setState(() => _studentImporting = true);
    final res = await ApiService.confirmStudentImport(validRecords);
    setState(() => _studentImporting = false);

    if (mounted) {
      if (res['success'] == true) {
        showDialog(
          context: context,
          builder: (_) => AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Row(
              children: const [
                Icon(Icons.check_circle, color: Color(0xFF10B981), size: 28),
                SizedBox(width: 8),
                Text("Students Imported!", style: TextStyle(fontWeight: FontWeight.bold)),
              ],
            ),
            content: Text(
              "Successfully enrolled ${res['importedCount'] ?? validRecords.length} students into the school database.\n\n"
              "Parent accounts have been automatically created and linked to their registered mobile numbers. Parents can now log in via dynamic SMS OTP.",
              style: const TextStyle(fontSize: 13, height: 1.4),
            ),
            actions: [
              ElevatedButton(
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF1E3A8A)),
                onPressed: () {
                  Navigator.pop(context);
                  setState(() {
                    _studentPreviewData = null;
                    _studentCsvController.clear();
                  });
                },
                child: const Text("Done", style: TextStyle(color: Colors.white)),
              ),
            ],
          ),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(res['error'] ?? "Import transaction failed."),
            backgroundColor: const Color(0xFFDC2626),
          ),
        );
      }
    }
  }

  // --------------------------------------------------------------------------
  // Teacher Import Handlers
  // --------------------------------------------------------------------------
  Future<void> _handleTeacherPreview() async {
    final text = _teacherCsvController.text.trim();
    if (text.isEmpty) {
      setState(() => _teacherError = "Please enter or paste CSV data to preview.");
      return;
    }

    setState(() {
      _teacherParsing = true;
      _teacherError = null;
      _teacherPreviewData = null;
    });

    final res = await ApiService.previewTeacherImport(text, fileName: 'teachers_bulk.csv');
    setState(() => _teacherParsing = false);

    if (res['success'] == true) {
      setState(() => _teacherPreviewData = res);
    } else {
      setState(() => _teacherError = res['error'] ?? "Failed to parse teachers spreadsheet.");
    }
  }

  Future<void> _handleTeacherConfirm() async {
    final validRecords = _teacherPreviewData?['validRecords'] as List<dynamic>?;
    if (validRecords == null || validRecords.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text("No valid teacher records to import.")),
      );
      return;
    }

    setState(() => _teacherImporting = true);
    final res = await ApiService.confirmTeacherImport(validRecords);
    setState(() => _teacherImporting = false);

    if (mounted) {
      if (res['success'] == true) {
        showDialog(
          context: context,
          builder: (_) => AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Row(
              children: const [
                Icon(Icons.check_circle, color: Color(0xFF10B981), size: 28),
                SizedBox(width: 8),
                Text("Teachers Imported!", style: TextStyle(fontWeight: FontWeight.bold)),
              ],
            ),
            content: Text(
              "Successfully created ${res['importedCount'] ?? validRecords.length} faculty accounts.\n\n"
              "Each teacher's registered mobile number is now active in the system. Teachers can immediately log in using their mobile number via SMS OTP or username.",
              style: const TextStyle(fontSize: 13, height: 1.4),
            ),
            actions: [
              ElevatedButton(
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF059669)),
                onPressed: () {
                  Navigator.pop(context);
                  setState(() {
                    _teacherPreviewData = null;
                    _teacherCsvController.clear();
                  });
                },
                child: const Text("Done", style: TextStyle(color: Colors.white)),
              ),
            ],
          ),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(res['error'] ?? "Teacher import transaction failed."),
            backgroundColor: const Color(0xFFDC2626),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text(
          "Bulk Import Hub (CSV / Excel)",
          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
        ),
        backgroundColor: const Color(0xFF1E3A8A),
        foregroundColor: Colors.white,
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: const Color(0xFFF59E0B),
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          tabs: const [
            Tab(icon: Icon(Icons.school, size: 20), text: "Students Import"),
            Tab(icon: Icon(Icons.badge, size: 20), text: "Teachers Import"),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          _buildStudentsTab(),
          _buildTeachersTab(),
        ],
      ),
    );
  }

  // --------------------------------------------------------------------------
  // Students Import Tab
  // --------------------------------------------------------------------------
  Widget _buildStudentsTab() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header Card
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFEEF2FF),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFC7D2FE)),
            ),
            child: Row(
              children: [
                const Icon(Icons.cloud_upload, color: Color(0xFF4338CA), size: 28),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: const [
                      Text(
                        "Bulk Student Enrollment & Parent Linking",
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF312E81)),
                      ),
                      SizedBox(height: 2),
                      Text(
                        "Paste CSV records below. Parent accounts and mobile credentials will be created automatically with strict tenant isolation.",
                        style: TextStyle(fontSize: 11, color: Color(0xFF4B5563)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          // Template Quick Actions
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text("CSV Data Input", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF1E293B))),
              TextButton.icon(
                icon: const Icon(Icons.playlist_add, size: 16),
                label: const Text("Load Sample CSV", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                style: TextButton.styleFrom(foregroundColor: const Color(0xFF4338CA)),
                onPressed: () {
                  setState(() {
                    _studentCsvController.text = sampleStudentsCsv;
                    _studentError = null;
                  });
                },
              ),
            ],
          ),

          // Text Field
          TextField(
            controller: _studentCsvController,
            maxLines: 7,
            style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
            decoration: InputDecoration(
              hintText: "Student Name,Admission Number,Class,Section,Parent Name,Parent Mobile,Date of Birth\nAarav Patel,STU-001,Grade 10,A,Rajesh,9876543210,2010-05-15",
              hintStyle: const TextStyle(fontSize: 11, color: Colors.black38),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
              filled: true,
              fillColor: Colors.white,
              contentPadding: const EdgeInsets.all(12),
            ),
          ),
          const SizedBox(height: 12),

          // Error Message
          if (_studentError != null)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: const Color(0xFFFEE2E2), borderRadius: BorderRadius.circular(8)),
              child: Text(_studentError!, style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12, fontWeight: FontWeight.w600)),
            ),

          // Parse Button
          ElevatedButton.icon(
            icon: _studentParsing
                ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                : const Icon(Icons.analytics_outlined, size: 18),
            label: Text(_studentParsing ? "Parsing & Validating..." : "Preview & Validate Records", style: const TextStyle(fontWeight: FontWeight.bold)),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF1E3A8A),
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 13),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            onPressed: _studentParsing ? null : _handleStudentPreview,
          ),

          // Preview Metrics & Records
          if (_studentPreviewData != null) ...[
            const SizedBox(height: 16),
            _buildSummaryRow(_studentPreviewData!['summary'] ?? _studentPreviewData!),
            const SizedBox(height: 14),

            // Confirm Import Button
            ElevatedButton.icon(
              icon: _studentImporting
                  ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                  : const Icon(Icons.check_circle_outline, size: 18),
              label: Text(
                _studentImporting ? "Importing Records..." : "Confirm & Import Valid Students (${_studentPreviewData!['summary']?['validRows'] ?? _studentPreviewData!['validRows'] ?? 0})",
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF047857),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
              onPressed: _studentImporting ? null : _handleStudentConfirm,
            ),
          ],
        ],
      ),
    );
  }

  // --------------------------------------------------------------------------
  // Teachers Import Tab
  // --------------------------------------------------------------------------
  Widget _buildTeachersTab() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header Card
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFECFDF5),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFA7F3D0)),
            ),
            child: Row(
              children: [
                const Icon(Icons.person_add_alt_1, color: Color(0xFF059669), size: 28),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: const [
                      Text(
                        "Bulk Faculty & Teacher Account Import",
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF065F46)),
                      ),
                      SizedBox(height: 2),
                      Text(
                        "Paste CSV records with Employee IDs and registered mobile numbers. Teachers can immediately log in using SMS OTP or credentials.",
                        style: TextStyle(fontSize: 11, color: Color(0xFF4B5563)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          // Template Quick Actions
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text("CSV Data Input", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF1E293B))),
              TextButton.icon(
                icon: const Icon(Icons.playlist_add, size: 16),
                label: const Text("Load Sample CSV", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                style: TextButton.styleFrom(foregroundColor: const Color(0xFF059669)),
                onPressed: () {
                  setState(() {
                    _teacherCsvController.text = sampleTeachersCsv;
                    _teacherError = null;
                  });
                },
              ),
            ],
          ),

          // Text Field
          TextField(
            controller: _teacherCsvController,
            maxLines: 7,
            style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
            decoration: InputDecoration(
              hintText: "Employee ID,Teacher Name,Mobile Number,Email Address,Department,Designation\nEMP-01,Anitha Raman,9876500004,anitha@school.edu,Mathematics,HOD",
              hintStyle: const TextStyle(fontSize: 11, color: Colors.black38),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
              filled: true,
              fillColor: Colors.white,
              contentPadding: const EdgeInsets.all(12),
            ),
          ),
          const SizedBox(height: 12),

          // Error Message
          if (_teacherError != null)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: const Color(0xFFFEE2E2), borderRadius: BorderRadius.circular(8)),
              child: Text(_teacherError!, style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12, fontWeight: FontWeight.w600)),
            ),

          // Parse Button
          ElevatedButton.icon(
            icon: _teacherParsing
                ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                : const Icon(Icons.analytics_outlined, size: 18),
            label: Text(_teacherParsing ? "Parsing & Validating..." : "Preview & Validate Teachers", style: const TextStyle(fontWeight: FontWeight.bold)),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF059669),
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 13),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            onPressed: _teacherParsing ? null : _handleTeacherPreview,
          ),

          // Preview Metrics & Records
          if (_teacherPreviewData != null) ...[
            const SizedBox(height: 16),
            _buildSummaryRow(_teacherPreviewData!['summary'] ?? _teacherPreviewData!),
            const SizedBox(height: 14),

            // Confirm Import Button
            ElevatedButton.icon(
              icon: _teacherImporting
                  ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                  : const Icon(Icons.check_circle_outline, size: 18),
              label: Text(
                _teacherImporting ? "Importing Faculty..." : "Confirm & Import Valid Teachers (${_teacherPreviewData!['summary']?['validRows'] ?? _teacherPreviewData!['validRows'] ?? 0})",
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF047857),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
              onPressed: _teacherImporting ? null : _handleTeacherConfirm,
            ),
          ],
        ],
      ),
    );
  }

  // --------------------------------------------------------------------------
  // Summary Metric Chips
  // --------------------------------------------------------------------------
  Widget _buildSummaryRow(Map<String, dynamic> summary) {
    final total = summary['totalRows'] ?? 0;
    final valid = summary['validRows'] ?? 0;
    final invalid = summary['invalidRows'] ?? 0;
    final duplicates = summary['duplicateRows'] ?? 0;

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text("Validation Summary", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF0F172A))),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: _buildBadge("Total", total.toString(), const Color(0xFF1E293B), const Color(0xFFF1F5F9))),
              const SizedBox(width: 6),
              Expanded(child: _buildBadge("Valid", valid.toString(), const Color(0xFF047857), const Color(0xFFD1FAE5))),
              const SizedBox(width: 6),
              Expanded(child: _buildBadge("Invalid", invalid.toString(), const Color(0xFFDC2626), const Color(0xFFFEE2E2))),
              const SizedBox(width: 6),
              Expanded(child: _buildBadge("Duplicate", duplicates.toString(), const Color(0xFFD97706), const Color(0xFFFEF3C7))),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildBadge(String label, String value, Color textColor, Color bgColor) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
      decoration: BoxDecoration(color: bgColor, borderRadius: BorderRadius.circular(8)),
      child: Column(
        children: [
          Text(value, style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: textColor)),
          Text(label, style: TextStyle(fontSize: 10, color: textColor.withOpacity(0.8))),
        ],
      ),
    );
  }
}

