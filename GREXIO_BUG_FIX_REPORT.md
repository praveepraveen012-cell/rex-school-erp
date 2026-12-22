# Grexio School Management — Bug Fix Report

## Defects Reproduced & Fixed

1. **[P1 Critical] Unbound Non-Platform Users Assigned Active School Automatically**
   - **File:** `backend/middleware/auth.js`
   - **Root Cause:** When `user.school_id` was null for a non-platform user, `authenticate()` queried the most recent active school and bound `req.schoolId` to it.
   - **Fix:** Removed fallback; now returns `403 Forbidden: Account is not bound to an active school workspace.`

2. **[P1 Critical] Production JWT Secret Silent Fallback**
   - **File:** `backend/config/env.js`
   - **Root Cause:** `jwtSecret` fell back to a hardcoded string even when `NODE_ENV=production`.
   - **Fix:** Added startup guard throwing fatal error in production if `JWT_SECRET` is missing or `< 32` chars.

3. **[P1 Critical] Subscription Payment Missing Idempotency & Production Sandbox Guard**
   - **File:** `backend/routes/subscriptions.routes.js`
   - **Root Cause:** `POST /api/subscriptions/verify` fell back to `schoolId = 1`, accepted duplicate `transactionRef` values, and allowed `TXN-SANDBOX` in production.
   - **Fix:** Removed `|| 1` fallback, enforced `409 DUPLICATE_TRANSACTION` idempotency, and blocked sandbox refs when `NODE_ENV=production`.

4. **[P1 Critical] Fee Payment Duplicate `gatewayTransactionId` Handling**
   - **File:** `backend/routes/fees.routes.js`
   - **Root Cause:** Re-submitting the same `gatewayTransactionId` hit SQLite `UNIQUE` constraint instead of a clean idempotency response.
   - **Fix:** Added pre-insert check returning `409 DUPLICATE_TRANSACTION` with existing `receiptNo`.

5. **[P2 High] Logout Did Not Invalidate JWT Server-Side**
   - **Files:** `backend/routes/auth.routes.js`, `backend/middleware/auth.js`
   - **Root Cause:** `POST /api/auth/logout` only logged an audit event; the JWT remained valid until expiry.
   - **Fix:** Revoked token SHA-256 hash is stored in `sessions` (`revoked = 1`) on logout and rejected in `authenticate()` with `401 SESSION_REVOKED`.

6. **[P2 High] Wildcard CORS & Production Rate-Limiter Localhost Bypass**
   - **Files:** `backend/app.js`, `backend/middleware/rateLimiter.js`
   - **Root Cause:** `cors({ origin: '*' })` allowed any origin, and `rateLimiter.js` gave `500` attempts to `127.0.0.1` even behind a production reverse proxy.
   - **Fix:** Restricted production CORS to `ALLOWED_ORIGINS` (`grexio.grexotix.com`) and enforced strict `max` limits in production.
