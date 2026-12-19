import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/api_service.dart';
import 'direct_stream_screen.dart';

class LiveEventsScreen extends StatefulWidget {
  const LiveEventsScreen({super.key});

  @override
  State<LiveEventsScreen> createState() => _LiveEventsScreenState();
}

class _LiveEventsScreenState extends State<LiveEventsScreen> {
  bool _loading = true;
  String? _error;
  List<dynamic> _events = [];

  bool get _isSchoolAdmin {
    final role = ApiService.activeRole.toUpperCase();
    return role == 'SUPER_ADMIN' || role == 'SCHOOL_ADMIN';
  }

  @override
  void initState() {
    super.initState();
    _loadEvents();
  }

  Future<void> _loadEvents() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final res = await ApiService.getLiveEvents();
    if (!mounted) return;
    if (res['success'] == true) {
      setState(() {
        _events = List<dynamic>.from(res['events'] ?? []);
        _loading = false;
      });
    } else {
      setState(() {
        _error = res['error']?.toString() ?? 'Failed to load live events.';
        _loading = false;
      });
    }
  }

  Future<void> _watchStream(Map<String, dynamic> ev) async {
    final eventId = (ev['id'] as num?)?.toInt();
    if (ev['streaming_method'] == 'direct_camera') {
      if (eventId == null) return;
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => DirectStreamViewerScreen(
            eventId: eventId,
            eventTitle: ev['title']?.toString() ?? 'Live Event',
            schoolName: ev['school_name']?.toString() ?? 'Grexio School Management',
          ),
        ),
      );
      return;
    }

    final stream = (ev['stream'] as Map<String, dynamic>?) ?? {};
    final ytUrl = stream['youtube_url']?.toString() ?? '';
    final streamStatus = stream['youtube_stream_status']?.toString() ?? 'unverified';

    if (ytUrl.isEmpty || streamStatus == 'unavailable') {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(stream['last_error']?.toString().isNotEmpty == true
              ? stream['last_error'].toString()
              : 'YouTube stream is currently unavailable.'),
          backgroundColor: Colors.red.shade700,
        ),
      );
      return;
    }

    if (eventId != null) {
      ApiService.recordLiveEventView(eventId);
    }

    final uri = Uri.parse(ytUrl);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.inAppBrowserView);
    } else {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  Future<void> _changeStatus(int eventId, String status, {bool? replayEnabled}) async {
    final res = await ApiService.updateLiveEventStatus(eventId, status, replayEnabled: replayEnabled);
    if (!mounted) return;
    if (res['success'] == true) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Event marked as $status'), backgroundColor: Colors.green.shade700),
      );
      _loadEvents();
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(res['error']?.toString() ?? 'Status update failed'), backgroundColor: Colors.red.shade700),
      );
    }
  }

  void _openCreateEventDialog() {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final venueCtrl = TextEditingController();
    final ytUrlCtrl = TextEditingController();
    String category = 'Annual Day celebrations';
    String audienceType = 'entire_school';
    String streamingMethod = 'youtube_url';
    final now = DateTime.now();
    final dateCtrl = TextEditingController(
      text: '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}',
    );
    final startCtrl = TextEditingController(text: '10:00');

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Create Live Event', style: TextStyle(fontWeight: FontWeight.bold)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Event Title *')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  value: category,
                  decoration: const InputDecoration(labelText: 'Category'),
                  items: const [
                    'Annual Day celebrations',
                    'Sports Day',
                    'Cultural programmes',
                    'School functions',
                    'Independence Day celebrations',
                    'Republic Day celebrations',
                    'Parent-Teacher Meetings',
                    'Guest lectures',
                    'Special announcements',
                    'Other school events',
                  ].map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                  onChanged: (v) => setDialogState(() => category = v ?? category),
                ),
                const SizedBox(height: 8),
                TextField(controller: dateCtrl, decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD) *')),
                const SizedBox(height: 8),
                TextField(controller: startCtrl, decoration: const InputDecoration(labelText: 'Start Time (HH:MM) *')),
                const SizedBox(height: 8),
                TextField(controller: venueCtrl, decoration: const InputDecoration(labelText: 'Venue')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  value: audienceType,
                  decoration: const InputDecoration(labelText: 'Audience'),
                  items: const [
                    DropdownMenuItem(value: 'entire_school', child: Text('Entire School')),
                    DropdownMenuItem(value: 'all_students_parents', child: Text('All Students & Parents')),
                    DropdownMenuItem(value: 'teachers', child: Text('Teachers Only')),
                  ],
                  onChanged: (v) => setDialogState(() => audienceType = v ?? audienceType),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  value: streamingMethod,
                  decoration: const InputDecoration(labelText: 'Streaming Method'),
                  items: const [
                    DropdownMenuItem(value: 'youtube_url', child: Text('Option 1: YouTube Live URL')),
                    DropdownMenuItem(value: 'direct_camera', child: Text('Option 2: Direct Camera Live')),
                  ],
                  onChanged: (v) => setDialogState(() => streamingMethod = v ?? streamingMethod),
                ),
                if (streamingMethod == 'youtube_url') ...[
                  const SizedBox(height: 8),
                  TextField(controller: ytUrlCtrl, decoration: const InputDecoration(labelText: 'YouTube Live URL')),
                ],
                const SizedBox(height: 8),
                TextField(controller: descCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Description')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () async {
                if (titleCtrl.text.trim().isEmpty) return;
                final res = await ApiService.createLiveEvent({
                  'title': titleCtrl.text.trim(),
                  'category': category,
                  'eventDate': dateCtrl.text.trim(),
                  'startTime': startCtrl.text.trim(),
                  'venue': venueCtrl.text.trim(),
                  'audienceType': audienceType,
                  'streamingMethod': streamingMethod,
                  if (streamingMethod == 'youtube_url') 'youtubeUrl': ytUrlCtrl.text.trim(),
                  'description': descCtrl.text.trim(),
                  'status': 'Scheduled',
                  'replayEnabled': true,
                });
                if (!mounted) return;
                Navigator.pop(ctx);
                if (res['success'] == true) {
                  _loadEvents();
                } else {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(res['error']?.toString() ?? 'Failed to create event')),
                  );
                }
              },
              child: const Text('Publish Event'),
            ),
          ],
        ),
      ),
    );
  }

  Color _statusColor(String status) {
    switch (status) {
      case 'Live':
        return const Color(0xFFDC2626);
      case 'Scheduled':
        return const Color(0xFF2563EB);
      case 'Completed':
        return const Color(0xFF059669);
      case 'Cancelled':
        return const Color(0xFF991B1B);
      default:
        return const Color(0xFF64748B);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('School Live Events'),
        backgroundColor: const Color(0xFF1E3A8A),
        foregroundColor: Colors.white,
        actions: [
          IconButton(icon: const Icon(Icons.refresh), onPressed: _loadEvents),
        ],
      ),
      floatingActionButton: _isSchoolAdmin
          ? FloatingActionButton.extended(
              onPressed: _openCreateEventDialog,
              backgroundColor: const Color(0xFFDC2626),
              icon: const Icon(Icons.live_tv, color: Colors.white),
              label: const Text('New Event', style: TextStyle(color: Colors.white)),
            )
          : null,
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_error!, style: const TextStyle(color: Colors.red))))
              : _events.isEmpty
                  ? const Center(child: Text('No Live Events available for your school/audience yet.'))
                  : RefreshIndicator(
                      onRefresh: _loadEvents,
                      child: ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: _events.length,
                        itemBuilder: (context, index) {
                          final ev = _events[index] as Map<String, dynamic>;
                          final status = ev['status']?.toString() ?? 'Scheduled';
                          final isLive = status == 'Live';
                          final isCompleted = status == 'Completed';
                          final replayEnabled = ev['replay_enabled'] == true;
                          final isDirect = ev['streaming_method'] == 'direct_camera';
                          final stream = (ev['stream'] as Map<String, dynamic>?) ?? {};
                          final hasVideo = isDirect || (stream['youtube_video_id']?.toString() ?? '').isNotEmpty;
                          final eventId = (ev['id'] as num?)?.toInt() ?? 0;

                          return Card(
                            margin: const EdgeInsets.only(bottom: 14),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                              side: BorderSide(
                                color: isLive ? const Color(0xFFDC2626) : Colors.grey.shade200,
                                width: isLive ? 2 : 1,
                              ),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                        decoration: BoxDecoration(
                                          color: _statusColor(status),
                                          borderRadius: BorderRadius.circular(20),
                                        ),
                                        child: Text(
                                          isLive ? '🔴 LIVE NOW' : status.toUpperCase(),
                                          style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold),
                                        ),
                                      ),
                                      Text(
                                        ev['category']?.toString() ?? '',
                                        style: TextStyle(fontSize: 12, color: Colors.grey.shade600, fontWeight: FontWeight.w600),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    ev['title']?.toString() ?? '',
                                    style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '📅 ${ev['event_date']} • ⏰ ${ev['start_time']} ${ev['venue']?.toString().isNotEmpty == true ? '• 📍 ${ev['venue']}' : ''}',
                                    style: TextStyle(fontSize: 13, color: Colors.grey.shade700),
                                  ),
                                  if ((ev['description']?.toString() ?? '').isNotEmpty) ...[
                                    const SizedBox(height: 6),
                                    Text(ev['description'].toString(), maxLines: 3, overflow: TextOverflow.ellipsis),
                                  ],
                                  const SizedBox(height: 12),
                                  Row(
                                    children: [
                                      if (isLive && hasVideo)
                                        Expanded(
                                          child: ElevatedButton.icon(
                                            onPressed: () => _watchStream(ev),
                                            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
                                            icon: const Icon(Icons.play_circle_fill),
                                            label: const Text('Watch Live'),
                                          ),
                                        )
                                      else if (isCompleted && replayEnabled && hasVideo)
                                        Expanded(
                                          child: ElevatedButton.icon(
                                            onPressed: () => _watchStream(ev),
                                            icon: const Icon(Icons.replay),
                                            label: const Text('Watch Recording'),
                                          ),
                                        )
                                      else if (status == 'Scheduled')
                                        Expanded(
                                          child: OutlinedButton.icon(
                                            onPressed: null,
                                            icon: const Icon(Icons.schedule),
                                            label: const Text('Stream Starts at Scheduled Time'),
                                          ),
                                        ),
                                      if (_isSchoolAdmin && isDirect && (status == 'Scheduled' || status == 'Draft' || isLive)) ...[
                                        const SizedBox(width: 8),
                                        ElevatedButton(
                                          onPressed: () async {
                                            await Navigator.push(
                                              context,
                                              MaterialPageRoute(
                                                builder: (_) => DirectBroadcastStudioScreen(
                                                  eventId: eventId,
                                                  eventTitle: ev['title']?.toString() ?? 'Live Studio',
                                                ),
                                              ),
                                            );
                                            _loadEvents();
                                          },
                                          style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
                                          child: Text(isLive ? 'Studio' : 'Camera Live'),
                                        ),
                                      ] else if (_isSchoolAdmin && (status == 'Scheduled' || status == 'Draft')) ...[
                                        const SizedBox(width: 8),
                                        ElevatedButton(
                                          onPressed: () => _changeStatus(eventId, 'Live'),
                                          style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
                                          child: const Text('Go Live'),
                                        ),
                                      ] else if (_isSchoolAdmin && isLive) ...[
                                        const SizedBox(width: 8),
                                        ElevatedButton(
                                          onPressed: () => _changeStatus(eventId, 'Completed', replayEnabled: true),
                                          style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF059669), foregroundColor: Colors.white),
                                          child: const Text('Complete'),
                                        ),
                                      ],
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
    );
  }
}
