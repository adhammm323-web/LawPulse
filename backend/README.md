# Law Pulse — backend (and web app server)

Express + Prisma + MySQL REST API for the Law Pulse legal platform (clients, lawyers, admins).
It also serves the web app in `../public/` on the same origin, so the whole product runs from this folder.

- Web app: http://localhost:4000
- API: http://localhost:4000/api/v1
- API docs (Swagger): http://localhost:4000/api/docs (raw: `/api/docs.json`)
- Postman: `docs/postman/` (collection + local environment)

**Status:** 226 automated tests pass (`npm test`).
Payments and AI run on local **demo** adapters until a real provider is chosen (see *Open decisions*).

---

## Quick start

Requirements: Node.js 20+ (tested on 24), MySQL 8.

1. Create the databases and the app user (once, as MySQL root):
   ```sql
   CREATE DATABASE law_pulse_v2        CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE DATABASE law_pulse_v2_shadow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE DATABASE law_pulse_v2_test   CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   GRANT ALL PRIVILEGES ON law_pulse_v2.*        TO 'law_pulse'@'localhost';
   GRANT ALL PRIVILEGES ON law_pulse_v2_shadow.* TO 'law_pulse'@'localhost';
   GRANT ALL PRIVILEGES ON law_pulse_v2_test.*   TO 'law_pulse'@'localhost';
   ```
   Repeat the grants for `'law_pulse'@'127.0.0.1'`. The old `law_pulse` database is not touched.
2. `cp .env.example .env`, then fill in the database URLs and generate each secret with
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
3. Install, build the schema, load demo data, start:
   ```bash
   npm install
   npx prisma migrate deploy
   npm run seed        # demo data: deletes all rows first, refuses NODE_ENV=production
   npm run dev         # or: npm start
   ```
   From the project root, `npm start` / `npm run dev` / `npm test` run the same commands here.

### Demo accounts (fictional people, test values only)

`client@lawpulse.test`, `lawyer@lawpulse.test`, `admin@lawpulse.test` (passwords: `SEED_DEMO_PASSWORD_*` in `.env`;
the login page's *Demo accounts* box fills them in). `prisma/seed.js` adds more clients and lawyers in every
verification state, consultations, cases, payments, complaints and FAQ entries.

---

## Configuration (`.env`)

| Variable | Default | Meaning |
| --- | --- | --- |
| `NODE_ENV` | development | `production` turns on secure cookies, proxy trust and refuses demo adapters |
| `PORT` | 4000 | HTTP port |
| `DATABASE_URL` / `SHADOW_DATABASE_URL` / `TEST_DATABASE_URL` | — | MySQL URLs (shadow: `migrate dev` only; test: `npm test`) |
| `JWT_ACCESS_SECRET`, `REFRESH_COOKIE_SECRET` | — | ≥ 32 random characters each |
| `JWT_ACCESS_TTL` | 15m | access-token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | 7 | refresh-cookie lifetime |
| `BCRYPT_ROUNDS` | 12 | password hashing cost (10–15) |
| `CORS_ORIGINS` | — | comma-separated browser origins allowed to call the API |
| `UPLOAD_DIR`, `UPLOAD_MAX_MB` | uploads, 10 | private file storage (never served statically) |
| `APP_TIMEZONE` | Africa/Cairo | lawyer hours and "today" |
| `CONSULTATION_MINUTES` | 60 | length of one consultation |
| `PAYMENT_PROVIDER` | none | `none` (payments off, 503) or `demo` (local test provider) |
| `PAYMENT_WEBHOOK_SECRET` | — | HMAC secret for webhook signatures (required unless `none`) |
| `AI_PROVIDER` | none | `none` (AI off, 503) or `demo` (rule-based extraction + keyword search) |
| `AI_TIMEOUT_MS` | 15000 | provider timeout (504 after it) |
| `SEED_ADMIN_EMAIL`, `SEED_DEMO_PASSWORD_*` | — | seed data only |

The app validates all of this at startup and refuses to start on a missing/weak value, or with a demo
adapter under `NODE_ENV=production`.

---

## Architecture

```
prisma/schema.prisma        29 models; migrations add CHECK constraints
prisma/seed.js              fictional demo data (--test for the test database)
src/app.js                  security middleware, /api/v1, Swagger, the web app (../public), errors
src/config/                 Zod-validated environment, Prisma client
src/middleware/             authenticate (+ optional), authorize, validate, csrf, rateLimit, upload, errors
src/services/               storage, audit, notify, booking (locks), payments/ adapters, ai/ adapters
src/modules/<feature>/      routes -> controller/service per feature
src/docs/                   OpenAPI description (one file per area)
scripts/                    check-docs.js (routes vs. docs), build-postman.js, prepare-test-db.js
tests/                      Jest + Supertest against law_pulse_v2_test
docs/postman/               generated Postman collection + environment
```

Conventions:
- Success `{ success: true, message, data }` (+ `meta` for lists); error `{ success: false, message, errors: [{ field, message }] }`.
- `validate({ body, query, params })` replaces each part with the parsed value, so unknown fields are dropped (no mass assignment).
- Lists: `?page=&limit=` (max 100) and `?sort=field:asc|desc` from a per-endpoint allow-list.
- Another user's record answers **404**, never 403, so ids are not revealed.

---

## Security summary

- **Passwords**: bcrypt; 8–72 bytes with a letter and a number. Login: 5 tries / 15 min per IP + email.
- **Sessions**: JWT access token (15 min) kept in page memory only. The refresh token is a random value in an
  HttpOnly, SameSite=Strict cookie scoped to `/api/v1/auth` (Secure in production); only its SHA-256 is stored.
  It rotates on every refresh; reusing an old one logs that login out everywhere. Cookie endpoints also need the
  `X-Requested-With` header and an allowed Origin (CSRF).
- **Every request re-reads the user**: suspension, deletion and password changes apply immediately.
- **Authorization**: role checks per route, ownership checks in every query, approved-lawyer gate for lawyer work.
- **Headers**: Helmet with a CSP that allows only this origin plus the two pinned CDN libraries the web app uses
  (no inline scripts or handlers). CORS allow-list with credentials.
- **Files**: type checked by content (magic bytes), random names, private folder, downloads as attachments.
- **Money**: server-side amounts, idempotency keys, signed + replay-protected webhooks, append-only escrow ledger,
  row locks against double release/refund.
- **Audit log**: every admin action (verification, users, reviews, complaints, FAQ, contact inbox, escrow, legal
  resources) is written in the same transaction, without copying personal data into the log.
- **Errors** never expose stack traces or SQL; Prisma errors map to 409/404/503.

---

## Business rules

### Booking
- Times are ISO 8601 instants; lawyer hours and "today" use `APP_TIMEZONE` (DST-aware). The web app shows Cairo time.
- A request is `CONSULTATION_MINUTES` long, inside the lawyer's weekly hours, 1 h – 90 days ahead, one PENDING per client + lawyer.
- Consultation: PENDING → ACCEPTED / REJECTED / CANCELLED; ACCEPTED → CANCELLED (before start) / COMPLETED (after start).
  Accepting opens a case and an appointment. No double-booking: the lawyer row is locked (`SELECT … FOR UPDATE`) and overlap is checked.
- Case: OPEN → IN_PROGRESS | CLOSED; IN_PROGRESS ⇄ UNDER_REVIEW; any → CLOSED (final, cancels future appointments).

### Reviews, complaints, notifications
- Reviews only for COMPLETED consultations, one each; the lawyer's rating cache is recomputed in the same transaction. Public reviews show "First L.".
- Complaints (clients and lawyers): OPEN → IN_REVIEW / RESOLVED / REJECTED; IN_REVIEW → RESOLVED / REJECTED; closed → IN_REVIEW (reopen). Users see replies from "Law Pulse Support".
- Notifications are stored per user and written in the same transaction as the change that causes them.

### Payments and escrow
- `PAYMENT_PROVIDER=none` → checkout answers 503. `demo` → local provider; the web app shows a "test payment" dialog.
- Checkout for an ACCEPTED consultation; the server sets the amount (lawyer's fee). `Idempotency-Key` header required; one open checkout per consultation.
- Only a webhook signed with `PAYMENT_WEBHOOK_SECRET` (`X-LawPulse-Signature: t=…,v1=HMAC-SHA256("t.rawBody")`, ≤ 5 min old) can mark a payment SUCCEEDED, and only if amount and currency match. Each event id is processed once.
- Success → HOLD. Admin RELEASE needs a COMPLETED consultation and no open complaint about the payment; admin REFUND needs a reason. Never both, never twice.

### AI
- `AI_PROVIDER=none` → 503 "AI service is not configured." and nothing recorded. `demo` → rule-based extraction (dates, money, laws/articles, case numbers, courts, emails, phones, masked national IDs; English + Arabic) and keyword search over published FAQ + enabled legal resources.
- Results only ever come from real records. Analysed text is not stored (only SHA-256 + length). Failures are recorded (502 / 504). Every answer says "Not legal advice".

### Accounts (admin)
- Suspend (reason required) ends all sessions at once; reactivate notifies the user.
- Delete = soft delete + anonymise (name, email, phone, password, profile details, sessions, notifications, availability, own documents); payments, reviews and audit entries keep their links. Refused while the user has open consultations, open cases or held escrow money; never for your own account or the last active admin.

---

## API overview

The full, always-current list is in Swagger (`/api/docs`); `npm run docs:check` fails if any route is undocumented.

| Area | Endpoints |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/register`, `/login`, `/refresh-token`, `/logout`; `GET /auth/me`; `PATCH /auth/change-password` |
| Profiles | `GET/PATCH /clients/profile`; `GET/POST/PATCH /lawyers/profile`; `GET /specializations` |
| Directory | `GET /lawyers`, `/lawyers/search`, `/lawyers/:id`, `/lawyers/:id/availability`, `/lawyers/:id/reviews` |
| Verification | `POST /lawyers/verification-documents`; `GET /verification/status`; `POST /verification/submit`; admin `GET /admin/verifications[/:id]`, document file, `PATCH …/approve`, `…/reject` |
| Booking | client `GET/POST /clients/consultations`, `GET …/:id`, `PATCH …/:id/cancel`; lawyer `GET /lawyers/consultations[/:id]`, `PATCH …/respond`, `…/complete`; `GET/PUT /lawyers/availability`; `GET /lawyers/schedule` |
| Cases & appointments | `GET /lawyers/cases[/:id]`, `POST /lawyers/cases/:id/updates`; `GET /cases/:id`, `PATCH /cases/:id/status`; `GET/POST /appointments`, `GET/PATCH/DELETE /appointments/:id` |
| Dashboards | `GET /clients/dashboard`, `/lawyers/dashboard`, `/admin/dashboard` |
| Documents | `POST /documents/upload`, `GET/POST /clients/documents`, `GET /documents/:id`, `…/download`, `DELETE /documents/:id` |
| Chat | `GET /conversations`, `GET/POST /conversations/:id/messages` |
| Reviews | `POST/GET /lawyers/:id/reviews`, `GET /lawyers/reviews`, `GET /reviews/:id`; admin `GET /admin/reviews`, `PATCH …/:id/status` |
| Complaints | `GET/POST /complaints`, `GET /complaints/:id`; admin list, detail, `PATCH …/status`, `POST …/response` |
| Notifications | `GET /notifications[/:id]`, `PATCH …/:id/read`, `PATCH …/read-all`, `DELETE …/:id` |
| FAQ & contact | `GET /faqs[/:id]`, `POST /contact`; admin `/admin/faqs`, `/admin/contact-messages` |
| Payments & escrow | `POST/GET /payments`, `GET /payments/:id`, `POST /payments/:id/demo-confirm`, `POST /payments/webhook/:provider`; `GET /escrow/balance`, `/escrow/transactions`; admin `POST /escrow/:paymentId/release`, `…/refund`, `GET /admin/payments[/:id]` |
| AI | `POST /ai/ner/analyze`, `GET /ai/ner/history`, `POST /ai/semantic-search`, `GET /ai/semantic-search/history`; admin `GET /admin/ai/stats`, `/admin/legal-resources` |
| Admin users | `GET /admin/users`, `/admin/clients`, `/admin/lawyers`, `/admin/users/:id`; `PATCH /admin/users/:id/status`; `DELETE /admin/users/:id`; `GET /admin/audit-logs` |

### Postman
`npm run docs:postman` regenerates `docs/postman/` from the OpenAPI file. Import both files, set the
`*Password` variables in the environment, run a request from **Start here**: the access token is saved
automatically for the other requests.

---

## Tests

```bash
npm run db:test:prepare   # once: migrate + seed law_pulse_v2_test
npm test                  # 185 tests; re-seeds the test database and wipes uploads-test/ first
npm run docs:check        # every route documented, nothing stale
```

Covered: auth and sessions (rotation, reuse, CSRF, rate limits), ownership/IDOR on every resource, state machines,
double-booking and double-spend races, webhook signatures and replays, idempotency, file type checks, audit and
notification side effects, AI failure paths (502/503/504), admin rules, the web app's CSP.

---

## Deployment checklist

1. `NODE_ENV=production`, strong secrets, `CORS_ORIGINS` = the real site origin, HTTPS in front (the app trusts one proxy).
2. A real payment provider adapter in `src/services/payments/` and `PAYMENT_PROVIDER=<name>` (or keep `none`).
3. A real AI adapter in `src/services/ai/` and `AI_PROVIDER=<name>` (or keep `none`).
4. `npx prisma migrate deploy` (never `migrate dev` or `seed` in production).
5. Back up the database and `UPLOAD_DIR` (it holds private documents) together.
6. Run as a service (pm2/systemd/Docker) with logs collected; `GET /api/v1/health` checks the database.
7. Optional cleanup job: delete expired/revoked rows from `refresh_tokens`.

---

## Open decisions and known limits

- **Payment provider** (Q6) and refund policy; **withdrawals and Premium billing** (Q7) — the web app shows them as "not available yet".
- **AI provider and legal texts** (Q8) — the demo adapter finds patterns and keywords, not names or meaning.
- Lawyer profile photos are not supported yet (initials are shown).
- One consultation length for everyone (`CONSULTATION_MINUTES`); expired PENDING requests are flagged, not closed automatically.
- Contact messages are answered by email outside the app; the inbox only tracks status.
