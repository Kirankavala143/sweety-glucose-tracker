# Verification report — 31 December 2026

AI-assisted implementation tested with synthetic accounts/readings only.

| Check | Result |
|---|---|
| React production build (Vite) | PASS |
| API tests with embedded PostgreSQL/PGlite | PASS – 8/8 |
| API suite with actual PostgreSQL 16.16 and standard pg driver in a fresh temporary test database | PASS – 8/8 |
| Database schema initialization via npm run db:init | PASS |
| Demo seed and repeat seed (no overwrite) | PASS |
| Browser workflow with the actual PostgreSQL 16.16 API and Vite frontend | PASS |
| Responsive 390px-wide mobile layout | PASS – no horizontal overflow |
| Browser runtime | PASS – no uncaught page errors in tested flow |

API tests covered registration, bcrypt hash verification, duplicate email, invalid and valid login, authorization, reading validation and boundaries, duplicate slot and four-slot maximum, cross-account read/edit/delete/report isolation, correct calendar periods and aggregate results, pagination, updating and deleting, malformed JSON/query parameters, invalid tokens, cache/security headers, and concurrent duplicate inserts.

Browser workflow covered signup, signout, login, invalid reading, creating/updating/deleting readings, daily summary and empty prior-month report, switching reports, chart display and mobile layout. Screenshots in this folder were captured from the working app with synthetic demo data and actual PostgreSQL. They are review evidence, not the applicant's own verification.

Final QA fixed malformed-body/pagination handling, disabled writes while a request is pending, prevented stale report results during date/period changes, and added a retry state for failed daily loads.

**Not verified:** Windows installation on Kiran's machine, Docker Desktop itself, public deployment, healthcare compliance, or optional Redis/BullMQ/doctor-role features. The applicant must personally run and review the app and record their own genuine verification and development notes before deciding whether to submit.

Optional repeatable browser check: start the app with a fresh local demo database, install Python Playwright and its Chromium browser, then from the root execute `python docs/browser_smoke.py`. This creates a synthetic demo user and captures new screenshots. Do not run against live user data or an employer database.
