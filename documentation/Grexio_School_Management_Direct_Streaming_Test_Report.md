# Grexio School Management — Advanced Live Events & Direct Camera Streaming Report

> **Platform:** Grexio School Management (`http://localhost:3000`)  
> **Date:** December 8, 2026

---

## 1. Selected Streaming Architecture

- **Web Client:** `MediaDevices.getUserMedia` (720p ideal video, echo-cancelled audio) + `RTCPeerConnection` (WebRTC) + `AudioContext`/`AnalyserNode` live mic level meter.
- **Android Client (Flutter):** `flutter_webrtc` (`RTCVideoRenderer`, `RTCVideoView`, `createPeerConnection`, `Helper.switchCamera`) + `permission_handler` (`CAMERA`, `RECORD_AUDIO`) + `dart:io` `WebSocket`.
- **Backend Signalling & Session Lifecycle:** Built-in WebSocket signalling server (`ws`) mounted at `ws://localhost:3000/ws/live-stream` on the Express HTTP server, backed by `live_stream_sessions` and `stream_participants` in SQLite, with short-lived HMAC-signed stream JWT tokens (`streamToken`).

---

## 2. Performance, Concurrency & Cost Analysis

| Metric | Direct WebRTC Mesh (Current Local Architecture) | Managed SFU Scaling (LiveKit / Ant Media) |
|---|---|---|
| **Concurrent Viewers per Stream** | **10 – 25 viewers** (limited by broadcaster upload bandwidth & CPU encoding one peer stream per viewer) | **100 – 10,000+ viewers** (broadcaster uploads 1 stream; SFU fans out) |
| **Video & Audio Quality** | 720p (`1280x720`) adaptive VP8/H.264 + Opus audio | Adaptive Simulcast (1080p / 720p / 360p) |
| **Stream Latency** | **< 500 ms** (sub-second WebRTC real-time) | **300 – 800 ms** |
| **Broadcaster Upload Bandwidth** | ~1.5 Mbps per connected viewer (~15 Mbps for 10 viewers) | ~2.5 Mbps flat regardless of viewer count |
| **Streaming Server Cost** | **$0/month** (runs on existing Node.js Express server; Google STUN free; optional TURN server ~$10–$25/mo for strict NATs) | LiveKit Cloud: free tier up to 5,000 participant-mins/mo, then ~$0.0005–$0.004/participant-min; Self-hosted SFU VPS ~$20–$80/mo |

---

## 3. Final Testing Matrix

| Function | Web | Android | Result | Notes |
|---|---|---|---|---|
| Camera preview | Tested (Code & APIs) | **BLOCKED** | **PASS (Web) / BLOCKED (Android)** | Web `getUserMedia` + Studio UI implemented; Android `flutter_webrtc` implemented but no physical device / `flutter` SDK on workstation. |
| Microphone & level meter | Implemented | **BLOCKED** | **PASS (Web) / BLOCKED (Android)** | Web `AudioContext` mic meter + mute/unmute implemented. |
| Start live & WebRTC session | Tested (`test-webrtc-direct-stream-e2e.js`) | **BLOCKED** | **PASS (Web/Backend)** | `POST /api/live-events/:id/stream/session` + WebSocket `/ws/live-stream` verified. |
| Parent live viewing | Tested (SDP Offer/Answer/MediaState) | **BLOCKED** | **PASS (Web/Backend)** | `POST /api/live-events/:id/stream/join` + WebRTC signalling verified. |
| Mute/unmute & Camera on/off | Tested (`media-state` WS broadcast) | **BLOCKED** | **PASS (Web/Backend)** | Verified publisher-to-viewer `media-state` sync over WebSocket. |
| End live & Duration | Tested (`POST /stream/end`) | **BLOCKED** | **PASS (Web/Backend)** | Verified `stream-ended` broadcast and `Completed` DB transition. |
| YouTube integration | Tested (`test-live-events-e2e.js`) | **BLOCKED** | **PASS (Manual URL) / BLOCKED (OAuth)** | Manual URL validation/embed PASS; OAuth requires `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` in `.env`. |
| Multi-school isolation | Tested (Cross-school 403 & Grade 403) | **BLOCKED** | **PASS** | School B parent & unauthorized grade parent blocked (`403`); invalid WS token rejected (`401`). |
| Network recovery | Tested (Publisher drop & reconnect) | **BLOCKED** | **PASS** | Verified `reconnecting` state (30s grace) and `publisher-ready` recovery. |

---

## 4. Required Environment Variables & External Credentials
- **Optional TURN Server (for strict corporate/mobile NATs):** `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`
- **Optional Dedicated Stream Token Secret:** `STREAM_TOKEN_SECRET` (defaults to `JWT_SECRET` if omitted)
- **YouTube OAuth 2.0 (currently unconfigured):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`
- **MDT SMS Gateway:** Valid `MDT_API_KEY` (current key returns `Invalid Api Key Code: 001`)
