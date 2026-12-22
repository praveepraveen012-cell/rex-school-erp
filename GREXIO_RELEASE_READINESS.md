# Grexio School Management — Release Readiness & Rollback Guide

## 1. Release Readiness Summary
- **Backend & Web Application**: **READY FOR STAGING** (`16/16` automated tests passing via `npm test`, security guards and tenant isolation verified).
- **Android & iOS Native Builds**: **PENDING MAC/ANDROID BUILD HOST** (Dart syntax balanced; `flutter build apk` / `flutter build ios` require Flutter SDK & Xcode).
- **Payment Gateway**: **SANDBOX ONLY** — configure a live payment gateway webhook before enabling real-money transactions in production.

## 2. Remaining Gaps & External Dependencies
1. **Live Payment Gateway Webhook**: Replace sandbox verification with a verified Razorpay/Stripe webhook secret.
2. **Real SMS/OTP Provider Credentials**: Configure `MDT_API_KEY` / `SMS_ENABLED=true` in server `.env` for production OTP delivery.
3. **Database Backups**: Schedule automated daily `sqlite3 database.sqlite ".backup ..."` snapshots and test restoration on staging.
4. **Native iOS Build**: Add `NSMicrophoneUsageDescription` to `ios/Runner/Info.plist` and build on macOS with Xcode & an Apple Developer Team.

## 3. Rollback Procedure
1. **Code Rollback**:
   ```bash
   git checkout <previous-verified-commit>
   npm ci
   pm2 restart grexio-server   # or node server.js
   ```
2. **Database Rollback**:
   Stop the Node.js server, restore the pre-release `database.sqlite` backup file, and restart `node server.js`. Verify `/api/health` returns `200 OK`.
3. **GitHub Pages Rollback**:
   Re-run `.github/workflows/deploy.yml` from the previous stable commit on `main`.
