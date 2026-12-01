# LawPulse

Law Pulse connects clients with trusted lawyers through one smart platform, making it easier to find the right legal expert, book consultations, manage appointments, and communicate securely — all in one place.

Legal platform with three portals (Client, Lawyer, Admin): find a verified lawyer, book and pay for a
consultation (held in escrow), follow the case, chat, upload documents, review, complain, and AI legal tools.

**Stack:** Node.js · Express · Prisma · MySQL 8 · JWT + refresh cookie · Zod · Swagger · HTML / CSS / JavaScript frontend

Everything runs from `backend/`, which serves both the API and the web app in `public/`.
**Full documentation: [backend/README.md](backend/README.md).**

## Run it

```bash
cd backend
npm install
cp .env.example .env          # fill in database URLs and secrets
npx prisma migrate deploy
npm run seed                  # demo data
npm run dev
```

Open http://localhost:4000 (API docs: http://localhost:4000/api/docs).
From this folder, `npm start`, `npm run dev`, `npm test` and `npm run seed` do the same.

## Local MySQL on this computer

MySQL 8.4.3 (official ZIP, no Windows service) is installed in `C:\Users\asus\mysql`:

- **Start:** double-click `C:\Users\asus\mysql\start-mysql.cmd` (keep the window open).
- **Stop:** run `C:\Users\asus\mysql\stop-mysql.cmd`.
- It listens on `127.0.0.1:3306` only. `root` has no password (local-only); the app uses its own
  `law_pulse` user, whose password is in `backend/.env`.

## More demo lawyers + portraits (development database)

```bash
npm run lawyers:demo                       # adds 15 fictional lawyers, 10 practice areas, draws missing photos
npm run lawyers:demo -- --replace-photos   # also redraws existing photos
```

Safe to run again (skips what exists). Photos are illustrations drawn locally (no real people).
A lawyer can replace theirs from **My Profile → Upload photo**.

## New lawyers: when they show in Find Lawyer

Set `NEW_LAWYER_STATUS` in `backend/.env`, then restart the server:

| Value | What happens after a lawyer signs up |
|---|---|
| `PENDING` | The lawyer goes straight to the admin **Lawyers → Pending** tab. Once the admin clicks **Accept**, the lawyer shows in Find Lawyer. |
| `DRAFT` (default) | The lawyer first completes the profile, uploads the bar card and clicks *Submit for review*; then the admin accepts. |
| `APPROVED` | The lawyer shows in Find Lawyer at once, no admin review (refused in production). |

## Frontend code quality

The web app: `public/index.html` (one page, **generated** from the small files in `public/html/` by `npm run build:html`; `npm start` builds it too), `public/css/` (13 style files, numbered in load order)
and `public/js/` (13 script files, `core.js` first, `main.js` last).

```bash
npm install          # once, installs ESLint, Stylelint, html-validate, Prettier, Vitest
npm run build:html   # public/html/*.html -> public/index.html (edit public/html/, not public/index.html)
npm run lint         # ESLint (JS) + Stylelint (CSS) + html-validate (HTML)
npm run format       # Prettier (fixes formatting)
npm run test:web     # Vitest: frontend tests in tests/frontend/ (helpers, api.js, HTML/CSS/JS links)
npm run check        # all of the above (fails if public/index.html is not rebuilt)
```

The original `script.js`, `style.css`, `style2.css` and `index.html` are kept in `backup/`.

## Delete an account (development database)

```bash
npm run user:delete -- someone@example.com          # shows what would be deleted (dry run)
npm run user:delete -- someone@example.com --yes    # deletes permanently
```

Removes the client/lawyer and everything linked to it (consultations, cases, appointments, chats, reviews, documents and their files) in one transaction.
Refuses admins and accounts with payments (suspend those from the admin pages instead). MySQL must be running.

## Demo accounts (test data, fictional people)

| Portal | Email                | Password  |
| ------ | -------------------- | --------- |
| Client | client@lawpulse.test | client123 |
| Lawyer | lawyer@lawpulse.test | lawyer123 |
| Admin  | admin@lawpulse.test  | admin123  |

## Project documents

- [CODE_GUIDE_AR.md](CODE_GUIDE_AR.md) — دليل بالعربي: الكود متكتب إزاي وإزاي تعدّل فيه (مع أمثلة)
- `Law_Pulse_Guide.pdf` — running the project + expected questions
- `Law_Pulse_Visual_Guide.pdf` — the project explained with diagrams (frontend, backend, database, all APIs)
- Postman: `backend/docs/postman/`

