import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:permission_handler/permission_handler.dart';
import '../services/api_service.dart';

String _buildWsUrl(String wsPath, String token) {
  final apiUri = Uri.parse(ApiService.baseUrl);
  final wsScheme = apiUri.scheme == 'https' ? 'wss' : 'ws';
  final portPart = apiUri.hasPort ? ':${apiUri.port}' : '';
  return '$wsScheme://${apiUri.host}$portPart$wsPath?token=${Uri.encodeComponent(token)}';
}

/// School Admin Direct Camera Live Broadcast Studio (Flutter WebRTC Publisher)
class DirectBroadcastStudioScreen extends StatefulWidget {
  final int eventId;
  final String eventTitle;

  const DirectBroadcastStudioScreen({
    super.key,
    required this.eventId,
    required this.eventTitle,
  });

  @override
  State<DirectBroadcastStudioScreen> createState() => _DirectBroadcastStudioScreenState();
}

class _DirectBroadcastStudioScreenState extends State<DirectBroadcastStudioScreen> {
  final RTCVideoRenderer _localRenderer = RTCVideoRenderer();
  MediaStream? _localStream;
  WebSocket? _ws;
  final Map<String, RTCPeerConnection> _peers = {};
  List<dynamic> _iceServers = const [
    {'urls': 'stun:stun.l.google.com:19302'}
  ];

  bool _permissionsGranted = false;
  bool _isLive = false;
  bool _micMuted = false;
  bool _cameraEnabled = true;
  int _viewerCount = 0;
  int _elapsedSeconds = 0;
  Timer? _timer;
  String _statusText = 'Initializing camera & microphone...';
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _initStudio();
  }

  Future<void> _initStudio() async {
    await _localRenderer.initialize();
    final statuses = await [Permission.camera, Permission.microphone].request();
    final camOk = statuses[Permission.camera]?.isGranted ?? false;
    final micOk = statuses[Permission.microphone]?.isGranted ?? false;

    if (!camOk || !micOk) {
      if (!mounted) return;
      setState(() {
        _permissionsGranted = false;
        _errorText = 'Camera and Microphone permissions are required to broadcast live.';
        _statusText = 'Permissions Denied';
      });
      return;
    }

    try {
      final stream = await navigator.mediaDevices.getUserMedia({
        'audio': true,
        'video': {'facingMode': 'user', 'width': 1280, 'height': 720}
      });
      _localStream = stream;
      _localRenderer.srcObject = stream;
      if (!mounted) return;
      setState(() {
        _permissionsGranted = true;
        _errorText = null;
        _statusText = 'Camera & Mic Ready. Tap Start Live to broadcast.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorText = 'Camera error: $e';
        _statusText = 'Camera Unavailable';
      });
    }
  }

  Future<void> _startLive() async {
    if (_localStream == null) return;
    setState(() => _statusText = 'Starting live broadcast session...');
    final res = await ApiService.createDirectStreamSession(widget.eventId);
    if (res['success'] != true) {
      if (!mounted) return;
      setState(() => _errorText = res['error']?.toString() ?? 'Failed to start session');
      return;
    }

    _iceServers = List<dynamic>.from(res['iceServers'] ?? _iceServers);
    final wsUrl = _buildWsUrl(res['wsPath']?.toString() ?? '/ws/live-stream', res['streamToken'].toString());

    try {
      _ws = await WebSocket.connect(wsUrl);
      setState(() {
        _isLive = true;
        _statusText = 'Broadcasting LIVE';
      });
      _timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (mounted && _isLive) setState(() => _elapsedSeconds++);
      });

      _ws!.listen((raw) async {
        final msg = jsonDecode(raw.toString()) as Map<String, dynamic>;
        final type = msg['type']?.toString();
        if (type == 'viewer-joined') {
          if (mounted) setState(() => _viewerCount = (msg['viewerCount'] as num?)?.toInt() ?? _viewerCount);
          await _createPeerForViewer(msg['viewerId'].toString());
        } else if (type == 'viewer-left') {
          if (mounted) setState(() => _viewerCount = (msg['viewerCount'] as num?)?.toInt() ?? _viewerCount);
          final vId = msg['viewerId'].toString();
          await _peers[vId]?.close();
          _peers.remove(vId);
        } else if (type == 'answer' && msg['viewerId'] != null && msg['sdp'] != null) {
          final pc = _peers[msg['viewerId'].toString()];
          if (pc != null) {
            final sdp = msg['sdp'] as Map<String, dynamic>;
            await pc.setRemoteDescription(RTCSessionDescription(sdp['sdp'], sdp['type']));
          }
        } else if (type == 'ice-candidate' && msg['viewerId'] != null && msg['candidate'] != null) {
          final pc = _peers[msg['viewerId'].toString()];
          if (pc != null) {
            final c = msg['candidate'] as Map<String, dynamic>;
            await pc.addIceCandidate(RTCIceCandidate(c['candidate'], c['sdpMid'], c['sdpMLineIndex']));
          }
        }
      }, onDone: () {
        if (mounted && _isLive) setState(() => _statusText = 'Connection interrupted. Reconnecting...');
      });
    } catch (e) {
      if (mounted) setState(() => _errorText = 'WebSocket error: $e');
    }
  }

  Future<void> _createPeerForViewer(String viewerId) async {
    final pc = await createPeerConnection({'iceServers': _iceServers});
    _peers[viewerId] = pc;
    for (final track in _localStream!.getTracks()) {
      await pc.addTrack(track, _localStream!);
    }
    pc.onIceCandidate = (c) {
      if (c.candidate != null && _ws != null) {
        _ws!.add(jsonEncode({
          'type': 'ice-candidate',
          'targetViewerId': viewerId,
          'candidate': {'candidate': c.candidate, 'sdpMid': c.sdpMid, 'sdpMLineIndex': c.sdpMLineIndex}
        }));
      }
    };
    final offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    _ws?.add(jsonEncode({
      'type': 'offer',
      'targetViewerId': viewerId,
      'sdp': {'sdp': offer.sdp, 'type': offer.type}
    }));
  }

  void _toggleMic() {
    if (_localStream == null) return;
    setState(() => _micMuted = !_micMuted);
    for (final t in _localStream!.getAudioTracks()) {
      t.enabled = !_micMuted;
    }
    _ws?.add(jsonEncode({'type': 'media-state', 'micMuted': _micMuted, 'cameraEnabled': _cameraEnabled}));
  }

  void _toggleCamera() {
    if (_localStream == null) return;
    setState(() => _cameraEnabled = !_cameraEnabled);
    for (final t in _localStream!.getVideoTracks()) {
      t.enabled = _cameraEnabled;
    }
    _ws?.add(jsonEncode({'type': 'media-state', 'micMuted': _micMuted, 'cameraEnabled': _cameraEnabled}));
  }

  Future<void> _switchCamera() async {
    final vTracks = _localStream?.getVideoTracks() ?? [];
    if (vTracks.isNotEmpty) {
      await Helper.switchCamera(vTracks.first);
    }
  }

  Future<void> _endLive() async {
    final confirmEnd = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('End Live Broadcast?'),
        content: const Text('All connected parents and students will be disconnected.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
            child: const Text('End Live'),
          ),
        ],
      ),
    );
    if (confirmEnd != true) return;

    await ApiService.endDirectStream(widget.eventId);
    if (mounted) Navigator.pop(context, true);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _localStream?.getTracks().forEach((t) => t.stop());
    _localStream?.dispose();
    for (final pc in _peers.values) {
      pc.close();
    }
    _ws?.close();
    _localRenderer.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mins = (_elapsedSeconds ~/ 60).toString().padLeft(2, '0');
    final secs = (_elapsedSeconds % 60).toString().padLeft(2, '0');

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      appBar: AppBar(
        backgroundColor: const Color(0xFF0F172A),
        foregroundColor: Colors.white,
        title: Text(widget.eventTitle, style: const TextStyle(fontSize: 16)),
        actions: [
          if (_isLive)
            Container(
              margin: const EdgeInsets.symmetric(vertical: 12, horizontal: 12),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: const Color(0xFFDC2626), borderRadius: BorderRadius.circular(20)),
              child: Text('🔴 LIVE $mins:$secs • 👁 $_viewerCount', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
            ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: _errorText != null
                ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_errorText!, style: const TextStyle(color: Colors.redAccent))))
                : RTCVideoView(_localRenderer, mirror: true, objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitCover),
          ),
          Container(
            padding: const EdgeInsets.all(16),
            color: const Color(0xFF1E293B),
            child: Column(
              children: [
                Text(_statusText, style: const TextStyle(color: Colors.white70, fontSize: 13)),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    IconButton(onPressed: _toggleMic, icon: Icon(_micMuted ? Icons.mic_off : Icons.mic, color: Colors.white)),
                    IconButton(onPressed: _toggleCamera, icon: Icon(_cameraEnabled ? Icons.videocam : Icons.videocam_off, color: Colors.white)),
                    IconButton(onPressed: _switchCamera, icon: const Icon(Icons.cameraswitch, color: Colors.white)),
                    if (!_isLive)
                      ElevatedButton(
                        onPressed: _permissionsGranted ? _startLive : null,
                        style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
                        child: const Text('Start Live'),
                      )
                    else
                      ElevatedButton(
                        onPressed: _endLive,
                        style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF991B1B), foregroundColor: Colors.white),
                        child: const Text('End Live'),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Parent / Student / Teacher Direct Camera Live Viewer (Flutter WebRTC Viewer)
class DirectStreamViewerScreen extends StatefulWidget {
  final int eventId;
  final String eventTitle;
  final String schoolName;

  const DirectStreamViewerScreen({
    super.key,
    required this.eventId,
    required this.eventTitle,
    required this.schoolName,
  });

  @override
  State<DirectStreamViewerScreen> createState() => _DirectStreamViewerScreenState();
}

class _DirectStreamViewerScreenState extends State<DirectStreamViewerScreen> {
  final RTCVideoRenderer _remoteRenderer = RTCVideoRenderer();
  RTCPeerConnection? _pc;
  WebSocket? _ws;
  String _statusText = 'Connecting to live school broadcast...';
  bool _ended = false;

  @override
  void initState() {
    super.initState();
    _connect();
  }

  Future<void> _connect() async {
    await _remoteRenderer.initialize();
    final joinRes = await ApiService.joinDirectStream(widget.eventId);
    if (joinRes['success'] != true) {
      if (mounted) setState(() => _statusText = joinRes['error']?.toString() ?? 'Unable to join stream.');
      return;
    }

    final iceServers = List<dynamic>.from(joinRes['iceServers'] ?? const [{'urls': 'stun:stun.l.google.com:19302'}]);
    _pc = await createPeerConnection({'iceServers': iceServers});
    _pc!.onTrack = (event) {
      if (event.streams.isNotEmpty && mounted) {
        setState(() {
          _remoteRenderer.srcObject = event.streams.first;
          _statusText = 'Connected';
        });
      }
    };

    final wsUrl = _buildWsUrl(joinRes['wsPath']?.toString() ?? '/ws/live-stream', joinRes['streamToken'].toString());
    _ws = await WebSocket.connect(wsUrl);

    _pc!.onIceCandidate = (c) {
      if (c.candidate != null) {
        _ws?.add(jsonEncode({
          'type': 'ice-candidate',
          'candidate': {'candidate': c.candidate, 'sdpMid': c.sdpMid, 'sdpMLineIndex': c.sdpMLineIndex}
        }));
      }
    };

    _ws!.listen((raw) async {
      final msg = jsonDecode(raw.toString()) as Map<String, dynamic>;
      final type = msg['type']?.toString();
      if (type == 'offer' && msg['sdp'] != null) {
        final sdp = msg['sdp'] as Map<String, dynamic>;
        await _pc!.setRemoteDescription(RTCSessionDescription(sdp['sdp'], sdp['type']));
        final answer = await _pc!.createAnswer();
        await _pc!.setLocalDescription(answer);
        _ws?.add(jsonEncode({'type': 'answer', 'sdp': {'sdp': answer.sdp, 'type': answer.type}}));
      } else if (type == 'ice-candidate' && msg['candidate'] != null) {
        final c = msg['candidate'] as Map<String, dynamic>;
        await _pc!.addIceCandidate(RTCIceCandidate(c['candidate'], c['sdpMid'], c['sdpMLineIndex']));
      } else if (type == 'publisher-reconnecting') {
        if (mounted) setState(() => _statusText = 'Broadcaster reconnecting...');
      } else if (type == 'stream-ended') {
        if (mounted) setState(() { _ended = true; _statusText = 'Broadcast has ended.'; });
      }
    });
  }

  @override
  void dispose() {
    ApiService.leaveDirectStream(widget.eventId);
    _pc?.close();
    _ws?.close();
    _remoteRenderer.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: const Color(0xFF0F172A),
        foregroundColor: Colors.white,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.eventTitle, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
            Text(widget.schoolName, style: const TextStyle(fontSize: 11, color: Colors.white70)),
          ],
        ),
        actions: [
          if (!_ended)
            Container(
              margin: const EdgeInsets.symmetric(vertical: 14, horizontal: 12),
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(color: const Color(0xFFDC2626), borderRadius: BorderRadius.circular(12)),
              child: const Text('🔴 LIVE', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
            ),
        ],
      ),
      body: Stack(
        children: [
          RTCVideoView(_remoteRenderer, objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain),
          if (_remoteRenderer.srcObject == null || _ended)
            Center(
              child: Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(12)),
                child: Text(_statusText, style: const TextStyle(color: Colors.white)),
              ),
            ),
        ],
      ),
    );
  }
}
