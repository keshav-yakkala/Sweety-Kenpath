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
| 3. Docker Compose        | [Configuration](../docker-compose.yml) defines the web app, PostgreSQL, Redis and the worker. Docker Compose 5.8.1 accepted it with `config --quiet`. Startup was attempted but the engine socket was inaccessible. The CI recipe includes a startup test.                                                         |
| 4. React Testing Library | [Form tests](../tests/reading-form.test.tsx) simulate typing, submission, editing and error handling.                                                                                                                                                                                                              |
| 5. Redis report cache    | [Live Redis tests](../tests/cache.test.ts) cover hits, cross-user separation, a stale refill, editing, moving, deleting, assignment removal and an offline cache.                                                                                                                                                  |
| 6. BullMQ                | [Real worker tests](../tests/reminders.test.ts) upsert one schedule, run jobs twice, test simultaneous inserts and exclude doctors and full days. The manual command added two rows for the demo patients, then zero on repetition. The scheduled time was checked in BullMQ. The test did not wait for 20:00 IST. |
| 7. Assigned doctors      | [Role tests](../tests/doctor.test.ts) include attempted self-promotion, an invalid pairing, unassigned access, role-restricted actions and revocation. [Doctor screen](doctor.png) and [patient picker](patients.png).                                                                                             |

## Results on 28 December 2026

- Node 24.24.0, PostgreSQL 17.12, Redis 7.2.7, Chromium 158 and Firefox 162 on Linux.
- Clean installation with `npm ci`, strict TypeScript, production build, ESLint and formatting checks.
- 30 tests in 11 Vitest suites and 11 Playwright journeys. Run the browser suite with
  `npm run test:e2e -- --timeout=300000` on slower machines. Tests include automated axe checks.
  On a heavily loaded host, the cache test hit its earlier 30-second limit.
  Redis and worker tests now inherit the suite timeout. For the final run we used one worker
  and allowed extra time with `npm test -- --maxWorkers=1 --testTimeout=120000 --hookTimeout=120000`.
  This changes test runner settings only. No assertions are skipped.
- The first pass found a mismatch between the visible and spoken chart controls.
  The mobile screenshot check also exposed a hidden label widening the comparison view.
  The fixes use one visible label, scoped styles and a regression test across seven widths.
- Desktop, tablet and phone layouts were exercised from 320 to 1440 CSS pixels. Separate
  browser checks used `npm run dev` on port 5173 and `npm start` on 3000. These included
  sign-in, date navigation, CSV downloads, the doctor roster and read-only reports, with the
  browser in Los Angeles and the app day in India. The compiled app also passed a separate
  Firefox 162.0.1 check of sign-in and sign-out, mobile create and delete, reports, a
  six-row filtered CSV, patient switching and dark mode. Both engines reported zero
  console errors in the production walkthrough.
- The seed inserted 361 synthetic readings on this date, then zero on a second run. Counts vary
  with the date. A clean dependency audit reported zero known advisories at the time of the run.
- This was a local run. The GitHub Actions workflow, real handheld hardware, a live
  screen reader, Safari and sustained production load remain unverified.

## Changes since version 3

- [Day summary](overview.png) and [slot entry](form-mobile.png) group the current numbers,
  recent days and four time slots together. History allows in-place edits and deletions.
- [Chart detail](reports.png) opens the selected date, including the previous month.
  [Coverage tests](../tests/coverage.test.ts) check missing days, the selected cutoff and leap years.
- [Browser tests](../tests/e2e/tracker.spec.ts) also exercise keyboard selection, moving a
  reading into an occupied slot, clearing an expired session and returning focus after a dialog.
- Report requests stop while History is open. The doctor view rechecks assignments on return
  and every minute when visible. The API checks each report request independently of the UI.

## Repeatable performance check

`npm run benchmark` creates a test user and 730 days × 4 slots = 2,920 readings. A real Express
listener and an authenticated cookie are used for loopback HTTP requests. Each case discards
five warm-ups, then measures 50 sequential requests including JSON parsing with a monotonic clock.
The miss case clears the key before starting the timer. The hit case uses the warm key.
The script checks the cache headers and response counts. Percentiles use nearest rank.

| Case                       |   Median | 95th percentile |
| -------------------------- | -------: | --------------: |
| Report, cache miss         | 69.49 ms |       388.97 ms |
| Report, cache hit          | 14.73 ms |        54.57 ms |
| History, first 20 readings | 51.12 ms |       132.92 ms |

Timings depend on the shared host and other activity. These numbers describe a single local run
before the browser suite started.
A report query is bounded by two months and the owner/date/slot unique index. History includes
a total count over matching rows. Literal substring search and CSV generation scale with the
user’s history. Consider indexed search and streaming only if larger histories justify them.

Vite reported 271.97 kB of JavaScript (85.40 kB gzip estimate) for v4, compared with
266.84 kB (83.82 kB gzip estimate) for the production v3 build. The UI adds editable history,
calendar navigation and date checks. The calendar and chart now bucket readings by date in
one pass per period. The older illustrations remain in the repository outside the served
asset directory. Actual transfer sizes depend on the serving configuration.
