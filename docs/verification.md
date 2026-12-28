# What was verified

The checks below use fictional accounts and disposable test schemas. Run the commands in
the [README](../README.md) from a clean checkout. For full coverage set both test URLs before
running the suites. The test role must be allowed to create schemas.

## Required behavior

| Requirement                                                                | Implementation and evidence                                                                                                                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node.js, Express, PostgreSQL and React                                     | [Express app](../server/app.ts), [migrations](../server/db), [React entry](../client/src/main.tsx). The web app runs through both the Vite proxy and the compiled Express server.                            |
| Registration, login, bcrypt and session expiry                             | [Auth tests](../tests/auth.test.ts) verify password hashing, session expiry and revocation, validation and unauthenticated access.                                                                           |
| Patients see only their own readings                                       | [API tests](../tests/readings.test.ts) exercise owner filters for CRUD and reports. [Export tests](../tests/export.test.ts) verify separate account results.                                                 |
| Four named time slots, date and integer value                              | [Shared model](../shared/model.ts), [SQL constraints](../server/db/001_initial.sql) and direct SQL/API tests.                                                                                                |
| Required, 40–600 inclusive, duplicate, four per day and future date errors | [Form tests](../tests/reading-form.test.tsx) and [browser journeys](../tests/e2e/tracker.spec.ts) cover individual errors. The API suite includes parallel requests, date moves and boundary values.         |
| Daily, month to date and full previous calendar month                      | [Calendar tests](../tests/calendar.test.ts) cover the October example, year rollover and leap days. [Report route](../server/routes/reports.ts) supplies daily entries, minimum, maximum, average and count. |
| One decimal and empty periods                                              | [Reporting tests](../tests/readings.test.ts), [comparison tests](../tests/comparison.test.ts) and [empty day screenshot](empty.png).                                                                         |

## Seven optional features

| Feature                  | Verification                                                                                                                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Pagination            | The API defaults to `GET /readings?page=1&limit=20`. The UI requests 12, tests page boundaries and navigates to the selected day.                                                                                                                                                                                  |
| 2. Monthly line chart    | [SVG chart](../client/src/Trend.tsx) with keyboard and pointer navigation. Tests cover average and individual series, matching day numbers, empty periods and gaps.                                                                                                                                                |
| 3. Docker Compose        | [Configuration](../docker-compose.yml) defines the web app, PostgreSQL, Redis and the worker. The Compose CLI and official schema accepted it. Startup was attempted but the engine socket was inaccessible. The CI recipe includes a startup test.                                                                |
| 4. React Testing Library | [Form tests](../tests/reading-form.test.tsx) simulate typing, submission, editing and error handling.                                                                                                                                                                                                              |
| 5. Redis report cache    | [Live Redis tests](../tests/cache.test.ts) cover hits, cross-user separation, a stale refill, editing, moving, deleting, assignment removal and an offline cache.                                                                                                                                                  |
| 6. BullMQ                | [Real worker tests](../tests/reminders.test.ts) upsert one schedule, run jobs twice, test simultaneous inserts and exclude doctors and full days. The manual command added two rows for the demo patients, then zero on repetition. The scheduled time was checked in BullMQ. The test did not wait for 20:00 IST. |
| 7. Assigned doctors      | [Role tests](../tests/doctor.test.ts) include attempted self-promotion, an invalid pairing, unassigned access, role-restricted actions and revocation. [Doctor screen](doctor.png) and [patient picker](patients.png).                                                                                             |

## Results on 28 December 2026

- Node 24.24.0, PostgreSQL 17.12, Redis 7.2.7 and Chromium 158 on Linux.
- Clean installation with `npm ci`, strict TypeScript, production build, ESLint and formatting checks.
- 29 tests in 10 Vitest suites and 8 Playwright journeys. On the busy shared host, two
  journeys timed out during a parallel recording check. The full browser suite was repeated
  separately with `npm run test:e2e -- --timeout=300000` and the same assertions. The browser tests
  include automated axe checks on selected states. Desktop, tablet and phone layouts were checked at widths
  between 320 and 1440 CSS pixels. The demo sign-in, report, CSV and doctor flows were also
  exercised with the browser timezone set to Los Angeles and the app day set to India.
- The seed inserted 361 synthetic readings on this date, then zero on a second run. Counts vary
  with the date. A clean dependency audit reported zero known advisories at the time of the run.
- This was a local run. The GitHub Actions workflow, real handheld hardware, a live
  screen reader, other browser engines and sustained production load remain unverified.

## Repeatable performance check

`npm run benchmark` creates a test user and 730 days × 4 slots = 2,920 readings. A real Express
listener and an authenticated cookie are used for loopback HTTP requests. Each case discards
five warm-ups, then measures 50 sequential requests including JSON parsing with a monotonic clock.
The miss case clears the key before starting the timer. The hit case uses the warm key.
The script checks the cache headers and response counts. Percentiles use nearest rank.

| Case                       |   Median | 95th percentile |
| -------------------------- | -------: | --------------: |
| Report, cache miss         | 49.04 ms |       361.57 ms |
| Report, cache hit          | 13.96 ms |        54.89 ms |
| History, first 20 readings | 35.43 ms |       304.35 ms |

Timings depend on the shared host and other activity. These numbers describe a single local run
while Chromium tests and video processing were active.
A report query is bounded by two months and the owner/date/slot unique index. History includes
a total count over matching rows. Literal substring search and CSV generation scale with the
user’s history. Consider indexed search and streaming only if larger histories justify them.

A development-mode build of this interface produced 523.74 kB of JavaScript
(147.28 kB gzip estimate). Forcing the production React build reduced it to 266.84 kB
(83.82 kB gzip estimate) in the final build. Vite reports estimated
compressed sizes. Actual network transfer depends on the serving configuration.
