# Law Pulse — Security Audit

Date: 2026-12-02 · Scope: `backend/src/**`, `backend/prisma/schema.prisma`, `public/**` (`api.js`, `js/*.js`, `html/`), configs, dependencies.
Method: manual zero-trust review of every route, middleware, service and Prisma query (OWASP Top 10 2021, OWASP API Top 10 2023, ASVS 4.0 L2), plus `npm audit`.
Line numbers below refer to the code **after** the fixes in this audit.

---

## 1. Architecture map

```
Browser (public/index.html built from public/html/*, scripts in public/js share one global scope)
  │  access JWT in memory (api.js) ─ Authorization: Bearer
  │  refresh token: HttpOnly, SameSite=Strict cookie lp_refresh, Path=/api/v1/auth
  ▼
Express 4 (backend/src/app.js)
  request id → morgan → Helmet (CSP, HSTS, nosniff, frameguard, Referrer-Policy) → Permissions-Policy
  → CORS allow-list → json/urlencoded (100 kB; raw body kept for /payments/webhook/*) → cookie-parser
  → /api/v1: apiLimiter (1000/15 min/IP) + Cache-Control: no-store → routes.js
  → /api/docs (Swagger) → express.static(public/, /html blocked) → notFound → errorHandler
Routes (backend/src/routes.js → modules/*/…routes.js)
  public:   health, auth (register/login/refresh/logout), specializations, lawyers directory, reviews/:id,
            faqs, contact (optional auth), payments/webhook/:provider (HMAC-signed)
  CLIENT:   /clients/*, /payments (checkout), /complaints, /conversations, /documents, /ai
  LAWYER:   /lawyers/profile|photo|availability|reviews (any status), /lawyers/consultations|cases|schedule
            (requireApprovedLawyer), /verification, /escrow/balance
  ADMIN:    /admin/* (each router: authenticate + authorize("ADMIN")), /escrow/:id/release|refund
Middleware: authenticate (JWT HS256 pinned, iss/aud, re-reads user: status, role, passwordChangedAt)
            authorize(...roles), requireApprovedLawyer, validate (Zod, replaces body/query/params = strips unknown keys),
            requireCsrfHeader (refresh/logout), rateLimit (api, login per IP+email, login per IP, forms, per-user limiters)
Services:   storage (random keys, magic-byte checks, path containment, res.download), payments adapter (demo, HMAC +
            timestamp + timingSafeEqual), ai adapter (demo, local only — no outbound HTTP), booking locks
            (SELECT … FOR UPDATE), audit log (same transaction), notify
Data:       MySQL 8.4 via Prisma 6 (parameterised; the only raw SQL is 4 tagged $queryRaw templates)
```

### What was verified and found sound (no change needed)

| Area | Evidence |
|---|---|
| JWT | `utils/tokens.js:9-27` — HS256 pinned on sign **and** verify, issuer/audience checked, 15 min TTL, secret ≥ 32 chars enforced (`config/environment.js:13`). |
| Session revocation | `middleware/authenticate.js:23-33` re-reads the user each request: deleted/suspended/role-changed users and tokens older than `passwordChangedAt` are refused. Suspend/delete revoke refresh tokens (`admin.service.js:150`). |
| Refresh rotation | `auth.service.js:105-135` — opaque 48-byte token, SHA-256 at rest, atomic claim (`updateMany … revokedAt:null`), family revocation on reuse outside a 30 s grace window, logout revokes the family, password change revokes all. |
| Passwords | bcrypt cost 12 (min 10), 72-byte cap, dummy-hash compare for unknown emails (constant-ish time), generic "Invalid email or password". |
| CSRF | Cookie is `SameSite=Strict`, scoped to `/api/v1/auth`; refresh/logout additionally require `X-Requested-With` and an allow-listed `Origin` (`middleware/csrf.js`). Bearer endpoints are not CSRF-able. |
| Access control / BOLA | Every service scopes queries by the caller (`findOwn`/`findVisible` patterns in consultations, cases, appointments, documents, payments, complaints, chat, notifications, reviews); foreign ids answer 404. Admin routers apply `authorize("ADMIN")` at router level; `/admin` catch-all is mounted last. No endpoint accepts `role`, `status`, `verificationStatus`, `ratingAvg`, `isPremium`, `amount` or `userId` from a client. |
| Mass assignment | `middleware/validate.js` replaces `req.body/query/params` with the Zod output (`z.object` strips unknown keys); every write route has a body schema. Register uses a discriminated union limited to CLIENT/LAWYER. |
| Injection | No string-built SQL; `$queryRaw` only as tagged templates (`payment.service.js:68,87`, `booking.js:12`, health). No `eval`, `child_process`, or outbound `fetch`/`http` (no SSRF surface; legal-resource URLs are stored and returned only, `http(s)` enforced). |
| Payments / escrow | Amount and currency come from the lawyer profile server-side; idempotency key unique per client; webhook HMAC-SHA256 over `t.rawBody`, 5-min tolerance, `timingSafeEqual`, event id unique (replay = duplicate); amount/currency re-checked on success; release/refund lock the payment row and the ledger is unique on `(paymentId,type)`; demo provider refused in production. |
| Business races | Booking/overlap and review rating recomputation lock the lawyer row; state transitions use compare-and-set `updateMany … where status`; one review per consultation is a DB unique. |
| Uploads | Memory upload capped (`UPLOAD_MAX_MB`, 1 file, 10 fields); type decided by magic bytes, not client MIME; random 128-bit storage names outside `public/`; `resolveKey` containment check; downloads use `res.download` (attachment) + Helmet `nosniff`; original name sanitised. |
| Data exposure | `toUserDto` never includes `passwordHash`/tokens; public lawyer DTO has no email/phone/bar email/age; client contact details hidden from a lawyer until the request is accepted; reviews show "First L."; AI stores only text hash + masked national IDs. |
| Error handling | `middleware/errorHandler.js` returns a fixed message for unexpected errors; stack/SQL only logged server-side. |
| Frontend | No `innerHTML`/`insertAdjacentHTML`/`eval` with data — all rendering goes through `el()` (`textContent`/`setAttribute`); notification links restricted to known in-app routes (`js/toolbar.js:57`); access token never in storage (`api.js:15`); `localStorage` holds only a lawyer id. |
| Webhook body | `express.json` `verify` keeps raw bytes only for the webhook path. |

---

## 2. Findings (ranked)

No Critical or High issue was found. The fixes below close every finding classed as a real, exploitable weakness.

| ID | Severity | Title | CWE | Status |
|---|---|---|---|---|
| SEC-01 | **Medium** | Login brute-force limit bypass by padding/case-changing the email | CWE-307 | Fixed |
| SEC-02 | **Medium** | No per-IP cap on failed logins (password spraying) | CWE-307 | Fixed |
| SEC-03 | **Medium** | CSP allowed entire CDN hosts in `script-src` | CWE-1021 / CWE-829 | Fixed |
| SEC-04 | Low | SweetAlert2 `title` rendered as HTML with user-controlled text | CWE-79 | Fixed |
| SEC-05 | Low | No `Permissions-Policy` header | CWE-693 | Fixed |
| SEC-06 | Low | Production request logs include query strings (PII) | CWE-532 | Fixed |
| SEC-07 | Low | Race lets a lawyer exceed the 10 verification-document cap | CWE-367 / CWE-770 | Fixed |
| SEC-08 | Low | Consultation fee is not snapshotted at booking time | CWE-840 | Accepted (design) |
| SEC-09 | Low | Account enumeration through registration | CWE-204 | Accepted |
| SEC-10 | Low | Insecure behaviour when `NODE_ENV` is not `production` | CWE-16 | Deployment requirement |
| SEC-11 | Low | Third-party CDN scripts without Subresource Integrity | CWE-353 | Recommendation |
| SEC-12 | Low | Vulnerable transitive dependencies (`npm audit`) | CWE-1395 | Accepted, mitigated |
| SEC-13 | Info | Upload/memory and storage quotas | CWE-770 | Recommendation |
| SEC-14 | Info | Misc. hardening notes | — | Recommendation |

### SEC-01 — Login rate-limit bypass via email padding (Medium, CWE-307) — FIXED
- **Where:** `backend/src/middleware/rateLimit.js:36-49` (key generator).
- **Problem:** the limiter ran before validation and keyed on `req.body.email.toLowerCase()` **without trimming**, while Zod trims before the lookup. `"victim@x.com"`, `" victim@x.com"`, `"victim@x.com  "`, `"\tvictim@x.com"` … all hit the same account but each got its own 5-attempt budget.
- **Exploit:** a script cycles through whitespace paddings (thousands of variants) and guesses passwords for one account at ~1000 requests / 15 min per IP (only the global API limiter applied) — an effective unlimited online brute force.
- **Fix:** `loginEmailKey()` normalises exactly like the validator (`trim().toLowerCase()`; non-strings share one bucket).
- **Test:** `backend/tests/rateLimit.test.js` — "SEC-01: padding or re-casing the email does not give a fresh attempt budget".

### SEC-02 — No per-IP failed-login cap / password spraying (Medium, CWE-307) — FIXED
- **Where:** `backend/src/middleware/rateLimit.js:51-60`, `modules/auth/auth.routes.js:14`.
- **Problem:** the only login limiter was per IP **+ email**. One IP could try one common password against unlimited accounts (5 tries each).
- **Exploit:** credential stuffing / spraying `Spring2026` across a leaked email list from one host.
- **Fix:** second limiter `loginIpLimiter` — 30 **failed** logins per IP per 15 min across all emails (successful logins never count, so shared NATs are not locked out by real users).
- **Test:** `backend/tests/rateLimit-ip.test.js`.

### SEC-03 — CSP `script-src` allowed whole CDN hosts (Medium, CWE-1021/829) — FIXED
- **Where:** `backend/src/app.js:41-58`.
- **Problem:** `script-src 'self' https://unpkg.com https://cdn.jsdelivr.net`. Both CDNs serve *any* npm package, including attacker-published ones, so the CSP gave no protection against injected `<script src>` (a well-known CSP bypass; e.g. loading an old AngularJS/known gadget from the CDN).
- **Exploit:** any future HTML-injection bug becomes full XSS → read the in-memory access token, act as the victim (admin escrow release, etc.).
- **Fix:** sources pinned to the exact version folders actually used: `https://unpkg.com/lucide@0.460.0/dist/umd/` and `https://cdn.jsdelivr.net/npm/sweetalert2@11.14.5/dist/` (`CDN_SCRIPTS`). A comment tells maintainers to keep it in sync with `public/html/index.html`.
- **Tests:** `backend/tests/security.test.js` — CSP has no bare host and no `unsafe-inline/eval`; every CDN `<script>` in `public/html/index.html` is covered by a pinned source (catches version drift).

### SEC-04 — SweetAlert2 titles rendered as HTML (Low, CWE-79) — FIXED
- **Where:** `public/js/core.js:228-250` (`alertSuccess`, `alertError`, `confirmAction`).
- **Problem:** SweetAlert2 treats `title` as HTML. Callers pass data-derived titles (e.g. `"Delete " + spec.name` in `js/admin.js:833`; generic helpers invite more). Stored specialization names → HTML injection in another admin's dialog. Inline handlers were already blocked by CSP, but markup/phishing-style injection (fake buttons, links) was not.
- **Fix:** all three helpers use `titleText` (plain text).
- **Test:** a Vitest test (`tests/frontend/security.test.mjs`) is kept with the local frontend test tooling, which is not part of this repository; the fix was also checked in the browser (see §5).

### SEC-05 — Missing Permissions-Policy (Low, CWE-693) — FIXED
- **Where:** `backend/src/app.js:60-64`. Adds `camera=(), microphone=(), geolocation=(), payment=(), usb=()`.
- **Test:** `backend/tests/security.test.js` ("SEC-05").

### SEC-06 — Query strings in production access logs (Low, CWE-532) — FIXED
- **Where:** `backend/src/app.js:33-38`. Morgan logged `:url` (e.g. `?q=<client name>`, `DELETE /admin/users/7?reason=…`). It now logs the path only. (Not unit-tested: logging is disabled under `NODE_ENV=test`.)

### SEC-07 — Verification-document cap race (Low, CWE-367/770) — FIXED
- **Where:** `backend/src/modules/verification/verification.service.js:56-79`.
- **Problem:** the "max 10 documents" check and the insert were not atomic; N parallel uploads all passed the check.
- **Exploit:** a (DRAFT) lawyer account fires hundreds of parallel 10 MB uploads to fill the private storage volume.
- **Fix:** re-check the count inside a transaction after `SELECT … FOR UPDATE` on the lawyer row; the stored file is removed if the insert is refused.
- **Test:** `backend/tests/security.test.js` — 14 parallel uploads → exactly 10 × 201, 4 × 409, 10 rows.

### SEC-08 — Fee not snapshotted at booking (Low, CWE-840) — ACCEPTED
- **Where:** `modules/payments/payment.service.js:96-108`. The amount is the lawyer's *current* fee at checkout, and an existing PENDING payment is reused with its old amount.
- **Scenario:** a lawyer accepts a request, then raises the fee before the client pays. The client always sees the amount in the confirmation and in the payment record before confirming, and amounts are never client-supplied, so this is a fairness issue rather than a vulnerability.
- **Recommendation:** add `Consultation.agreedFee/currency` (migration), set at booking, and use it at checkout; expire PENDING payments whose amount differs.

### SEC-09 — Registration reveals existing emails (Low, CWE-204) — ACCEPTED
- **Where:** `modules/auth/auth.service.js:55` ("An account with this email already exists."). Login and refresh do not enumerate. Registration is limited to 20/hour/IP (`formLimiter`). Removing the message requires an email-verification flow, which the product does not have yet.

### SEC-10 — Unsafe behaviour outside `NODE_ENV=production` (Low, CWE-16) — DEPLOYMENT REQUIREMENT
- `NODE_ENV` defaults to `development`, which means: refresh cookie without `Secure` (`utils/tokens.js:40`), internal error messages in 500 responses (`middleware/errorHandler.js:49`), `trust proxy` off (`app.js:25`), demo payment/AI providers allowed. Production **must** set `NODE_ENV=production` (see §4).

### SEC-11 — CDN scripts without SRI (Low, CWE-353) — RECOMMENDATION
- `public/html/index.html:26-30`. Versions are pinned and CSP is now path-pinned, but a compromised CDN could still serve modified code for that path. Recommended: self-host both files under `public/vendor/` (then drop the CDN sources from CSP) or add `integrity="sha384-…" crossorigin="anonymous"`. Not done here because it needs the exact published bytes from the CDN.

### SEC-12 — `npm audit` (Low) — ACCEPTED, MITIGATED
- Root (`package.json`): **0 vulnerabilities**.
- Backend: 5 high, all requiring breaking major upgrades:
  - `zod <4.6.6` (GHSA-mrhx-c7xc-m3w5, memory exhaustion on *oversized constrained collections*). Mitigation in place: JSON/urlencoded bodies capped at 100 kB, multipart at 10 fields × 10 kB, and every array schema has `.max()` (≤ 28 items). Upgrade path: Zod 4 migration.
  - `prisma`/`@prisma/config` → `effect`, `deepmerge-ts`: build-time CLI only (devDependency, not loaded by the running API). Upgrade path: Prisma 7.

### SEC-13 — Resource quotas (Info, CWE-770)
- Uploads are buffered in memory (≤ `UPLOAD_MAX_MB`, default 10 MB) and case documents have no per-user count/size quota. Rate limits bound the rate, not the total. Recommended: per-user document quota and a reverse-proxy body limit / upload concurrency limit.

### SEC-14 — Other notes (Info)
- Rate-limit counters are in process memory; with several API instances use a shared store (Redis) or limits multiply.
- Access JWTs stay valid up to 15 min after logout (stateless by design; password change / suspension / deletion do cut them immediately).
- Chat stays available after a consultation is later cancelled (participants only; by design).
- Swagger UI (`/api/docs`) is public; it only documents endpoints the web app already reveals. Gate it behind auth or a flag if desired.
- `style-src 'unsafe-inline'` (Helmet default) remains because SweetAlert2 injects inline styles; scripts remain strict (`script-src-attr 'none'`, no inline/eval).
- Escrow release depends on the lawyer marking the consultation completed; it still requires an admin action and is blocked while a related complaint is open.

---

## 3. Modified files

| File | Change |
|---|---|
| `backend/src/middleware/rateLimit.js` | `loginEmailKey()` normalisation (SEC-01); new `loginIpLimiter` (SEC-02). |
| `backend/src/modules/auth/auth.routes.js` | `/login` uses `loginIpLimiter` + `loginLimiter`. |
| `backend/src/app.js` | Path-pinned CSP `script-src` (SEC-03); `Permissions-Policy` (SEC-05); path-only access log (SEC-06). |
| `backend/src/modules/verification/verification.service.js` | Atomic document cap under row lock (SEC-07). |
| `public/js/core.js` | SweetAlert2 `titleText` instead of HTML `title` (SEC-04). |
| `backend/tests/security.test.js` (new) | SEC-03, SEC-05, SEC-07 regression tests. |
| `backend/tests/rateLimit.test.js` | SEC-01 regression test. |
| `backend/tests/rateLimit-ip.test.js` (new) | SEC-02 regression test. |
| `backend/tests/frontend-support.test.js` | CSP assertion updated to the pinned sources. |
| `SECURITY_AUDIT.md` (new) | This report. |

No schema migration, new dependency or new environment variable was needed.

## 4. Deployment settings (production)

| Setting | Value / requirement |
|---|---|
| `NODE_ENV` | `production` (Secure cookie, no internal error text, `trust proxy`=1, demo providers refused). |
| `JWT_ACCESS_SECRET`, `REFRESH_COOKIE_SECRET` | ≥ 32 random chars each, different, from a secret manager; never committed. |
| `PAYMENT_WEBHOOK_SECRET` | ≥ 32 random chars when a payment provider is enabled. |
| `CORS_ORIGINS` | Exactly the public origin(s) of the site, e.g. `https://lawpulse.example` — also used by the CSRF `Origin` check on refresh/logout. |
| `BCRYPT_ROUNDS` | 12 (default) or higher. |
| `JWT_ACCESS_TTL` | Keep short (`15m`). |
| `NEW_LAWYER_STATUS` | `DRAFT` or `PENDING` (`APPROVED` is refused in production). |
| `UPLOAD_DIR` | Outside the web root, not shared with other apps, with disk-usage monitoring. |
| Reverse proxy | Exactly one proxy hop in front (matches `trust proxy 1`), TLS only, HTTP→HTTPS redirect, request-body limit ≥ `UPLOAD_MAX_MB`. |
| Database user | Least privilege (DML on `law_pulse_v2` only; migrations run with a separate account). |

## 5. Verification

Commands run on this repository after the fixes (2026-12-03):

- `backend/ npm test`: 21 suites, **235 tests passed** (includes the 6 new security tests; the CSP assertion in `frontend-support.test.js` was updated to the pinned sources).
- `backend/ npm run docs:check`: "126 API routes, 126 documented operations."
- Frontend (in the local development copy, which has the lint/Vitest tooling): ESLint, Stylelint, html-validate and Prettier clean; Vitest 29/29 including the 3 SEC-04 tests.
- Browser check on `http://localhost:4000`: Lucide and SweetAlert2 load under the pinned CSP with no console errors; `Permissions-Policy` present; a dialog titled `<b id="inj">Mona</b>` shows the literal text and creates no element.
