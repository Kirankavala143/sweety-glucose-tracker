# Sweety — glucose journal

A React, Express and PostgreSQL application for recording up to four glucose readings a day and reviewing daily and monthly summaries.

**Development disclosure:** This is an AI-assisted implementation prepared with ChatGPT for Kiran's review. It is not claimed to be independently authored by Kiran. Before using it in a hiring process, review, understand, test and adapt the implementation yourself; disclose the AI assistance accurately. The repository is provided for Kiran’s technical review; no hiring-assessment submission has been performed. Only use synthetic demo data.

## Features

- Register and sign in with bcrypt password hashing and JWT authentication. Each user can access only their own records.
- Add, view, edit and delete readings for four allowed daily slots. The server validates dates, integer values from 40–600 mg/dL, and duplicate slots. The database also enforces unique slots, allowed slots and valid values, making more than four per day impossible.
- Daily, month-to-date and previous full calendar month reports (highest/lowest/average/count, empty state, daily slot list).
- Optional extras implemented: paginated reading endpoint, daily-average trend chart for monthly reports, Docker Compose for PostgreSQL.
- Responsive UI with loading states, meaningful errors, accessible controls and explicit confirmation before delete.
- Seed script and automated API tests.

## Setup (Windows PowerShell)

Requirements: Node.js 20 or 22+ (npm), PostgreSQL 14+ or Docker Desktop, a terminal and a browser.

1. Open the extracted `Sweety` directory in VS Code.
2. Install npm dependencies (root terminal):
   ```powershell
   npm ci
   Copy-Item server/.env.example server/.env
   Copy-Item client/.env.example client/.env
   ```
3. Set up PostgreSQL. **Option A** (Docker):
   ```powershell
   docker compose up -d db
   docker compose ps
   ```
   The provided local database credentials match `server/.env.example`. Wait until the service is healthy. The sample password is development-only.
   
   **Option B** (existing PostgreSQL): create an empty database named `sweety` in pgAdmin or psql, then update `DATABASE_URL` in `server/.env` to match your own credentials. Never point this application at an employer or production database.
   
4. Generate a fresh signing secret:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Copy the resulting value into `JWT_SECRET` in `server/.env`. Do not commit the real .env file.
5. Initialise the schema and optional synthetic data:
   ```powershell
   npm run db:init
   npm run db:seed
   ```
6. Run both processes:
   ```powershell
   npm run dev
   ```
   Alternatively use two terminals, `npm run dev -w server` and `npm run dev -w client`. Open http://localhost:5173. The API is at http://localhost:5000/api. For the seed user, sign in with `demo@example.test` / `DemoSweety123!`. This is a local demo account only; never deploy this seed publicly.

On macOS/Linux the same instructions apply except use `cp server/.env.example server/.env` and `cp client/.env.example client/.env`.

The Vite development proxy targets localhost:5000; if PORT changes, update `client/vite.config.js` or `VITE_API_URL`. For production, serve the built React assets and configure HTTPS plus the real API origin. This example is not a production healthcare service.

## Tests

```sh
npm test
npm run build
```

The automated backend suite uses Supertest with PGlite, an embedded PostgreSQL engine in WASM. It applies the actual SQL schema, exercises the Express routes, verifies the bcrypt hash and checks SQL constraints, account isolation, report dates/aggregation, pagination and CRUD. No existing database is deleted or altered by tests. The deployed application uses the standard `pg` driver and a normal PostgreSQL database. The same API suite and the browser workflow were also verified in a fresh actual PostgreSQL 16.16 database using the standard pg driver. See docs/TEST_RESULTS.md. Run the manual checklist with your own local database before publishing. Use the test user and synthetic readings only.

## API overview

All endpoints are prefixed with `/api`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /health | Check database connectivity |
| POST | /auth/register | Name, email, password |
| POST | /auth/login | Email and password |
| GET | /readings?date=YYYY-MM-DD&page=1&limit=20 | List user's readings |
| POST | /readings | Create reading: date, slot, numeric value |
| PUT | /readings/:id | Update a user's reading |
| DELETE | /readings/:id | Delete a user's reading |
| GET | /reports?date=YYYY-MM-DD&period=daily | daily, mtd, or monthly |

Send `Authorization: Bearer <token>` for protected requests. Slot keys are `fasting`, `breakfast`, `lunch`, `dinner`. Example payload: `{"date":"2026-10-15","slot":"fasting","value":100}`.

## Project map

- `server/src/schema.sql`: relational database constraints.
- `server/src/app.js`: API routes, authentication, authorization and queries.
- `server/src/validation.js`: date, value and report period helpers.
- `server/src/db.js`, `migrate.js`, `seed.js`: PostgreSQL connectivity and setup.
- `server/test/app.test.js`: API and database tests.
- `client/src/main.jsx`: React sign-in, journal, form, reports and chart.
- `client/src/style.css`: responsive layout.
- `docs/REVIEW_CHECKLIST.md`: manual verification and interview notes.

## Notes

- Dates use the Asia/Kolkata calendar for this India-focused sample. The server timezone is configurable; if changed, set the same VITE_APP_TIMEZONE in client/.env.
- A reading must be unique for each user/date/slot. Four slots and a uniqueness constraint inherently cap daily readings at four, including concurrent writes.
- Monthly means the **previous full calendar month**, not the current one. Month-to-date stops at the selected date. Average is rounded at the database and rendered to one decimal.
- Access tokens expire after eight hours and are deliberately kept in React memory only; refreshing requires sign-in again. For production, consider short-lived access tokens with secure HttpOnly refresh cookies, rate-limit storage shared across instances, email verification and password reset, migrations and audit logs.
- PostgreSQL stores dates and readings; user passwords are hashed before inserting. SQL values are parameterized. Reports contain only the authenticated user's own records.
- This application records and displays readings without clinical interpretations. It is not intended for diagnosis or treatment. Never use real patient data in public examples or screenshots.
- Redis, BullMQ and doctor role are optional and not implemented. Future work could include UI component tests, real PostgreSQL CI and stronger session management.

