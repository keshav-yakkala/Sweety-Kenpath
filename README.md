# Sweety

A personal glucose journal and a read-only report viewer for assigned doctors.
Built with React, TypeScript, Express and PostgreSQL. Redis caches reports and BullMQ
runs a daily log job. All examples and screenshots use fictional accounts.

![Sweety daily overview with a slot log, chart and seven-day history](docs/overview.png)

[Phone](docs/mobile.png) · [Tablet](docs/tablet.png) · [Reports](docs/reports.png) · [Doctor](docs/doctor.png) · [Dark mode](docs/dark.png) · [Verification matrix](docs/verification.md) · [API and design](docs/api.md)

## Explore version 4

The new layout pairs the selected day with its four slots. Pick any day in the seven-day strip,
or use the date field to go further back. The dots under each date count recorded slots.
Light and dark themes use the same controls. The theme preference stays on this device.

- [Sign in](docs/signin.png) or [register](docs/register.png) as a patient. Choose an
  [empty slot](docs/empty.png) to prefill the date and time in the [reading form](docs/form.png).
  Changing the date checks the destination slots. The server validates again on save.
- In [History](docs/history.png), edit or delete a row without losing the applied filters.
  A pending-change message tells you when a draft filter is different from the export.
- The [patient selector](docs/patients.png) shows assigned patients only. A doctor's
  [phone view](docs/doctor-mobile.png) has the same read-only restrictions as desktop.

Use the [native setup](#native-setup) for the path tested on a clean checkout.
The Compose configuration passed validation here. Container startup still needs a Docker engine.

## Start with Docker Compose

Install Docker Engine with the Compose plugin or Docker Desktop. In the repository root run
`cp .env.example .env`. On Windows use `Copy-Item .env.example .env` in PowerShell.
Set `POSTGRES_PASSWORD` in `.env` to a new local password. For example,
`openssl rand -hex 24` generates one. Leave the default port at 3000.

```sh
docker compose up --build --wait
docker compose exec app node dist/server/db/seed.js
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). Compose starts PostgreSQL, Redis, the web
app and a separate reminder worker. The app applies migrations before serving traffic.
The worker waits for the app and Redis. Only the web port is published, on loopback.
`docker compose down` stops the stack and keeps the volumes. The PostgreSQL password
initializes a new volume. Changing it in the file alone will not rotate an existing role.

## Demo accounts

The seed is optional and intended only for a fresh local demo database. All three accounts use
`DemoOnly!2026`. A new registration always creates a patient.

| Account      | Email                   | Try this                                                         |
| ------------ | ----------------------- | ---------------------------------------------------------------- |
| Maya Rao     | `demo@sweety.example`   | Add dinner to complete today's four slots.                       |
| Dev Mehta    | `dev@sweety.example`    | Inspect a second, separate journal with more gaps.               |
| Dr. Asha Sen | `doctor@sweety.example` | Switch between the two assigned patients and open their reports. |

On a fresh seed Maya's three readings average 114.7 mg/dl. Save `113` after dinner to see 114.3,
edit it to `124` for 117.0, then delete it to return to 114.7. Choose a recent day or open the
reading calendar. The ring, dots and calendar shades count occupied slots only.

**Reports** keeps the month-to-date and previous calendar month separate. **Compare days**
aligns matching day numbers for an additional comparison. Select the daily average or one
slot. Hover, drag or focus the chart and press the arrow keys.
Choose a detail below the chart to open that day, or press Enter for the primary series.
Gaps indicate missing readings. The calendar supports arrows, Home and End.

**History** accepts dates, an exact slot and a partial value, ISO date or slot name. Try
`lunch` or `2026-10`. Apply filters or use a date preset. **Export CSV** includes every
matching page. Reset to export the whole account. Each monthly card can download its own
underlying readings. Downloads remain on the device after logout. Keep them private.

## Native setup

Use Node.js 24 with npm, PostgreSQL 17 and Redis 7.2 or newer. Start both data services locally.
Configure Redis with `maxmemory-policy noeviction` for BullMQ. Run the following in `psql`
as an administrator. The password prompt avoids storing the role password in a SQL file.

```sql
CREATE ROLE sweety LOGIN;
\password sweety
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

From the repository root run

```sh
npm ci
cp .env.example .env
```

Replace `replace_me` in **both** database URLs with the password you set. URL-encode reserved
characters. Use separate Redis database numbers for the app and tests. Choose a unique
`REDIS_NAMESPACE` for each installation sharing Redis. The [environment template](.env.example)
lists every app setting. Native setup and Compose use separate databases and share a web port.
Run one at a time.

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). The dev command starts Express on 3000,
waits for `/health` and starts Vite on 5173. To run them separately, use `npm run server`
and `npm run client` in different terminals. Vite proxies the API. For a production build,
stop the development processes and run

```sh
npm run build
npm start
```

Express now serves the client and API at [127.0.0.1:3000](http://127.0.0.1:3000).
The API works with PostgreSQL alone if `REDIS_URL` is blank. A Redis outage bypasses
the report cache. Background jobs require Redis.

## Daily reminder log

Run `npm run worker` in another terminal to schedule the daily job at **20:00 Asia/Kolkata**.
Compose already runs this worker. To exercise the same job immediately, run
`npm run reminders:now` or `docker compose exec app node dist/server/worker.js --once`.
The manual command starts a temporary worker, so it also works without a running scheduler.

Each patient with 0–3 readings receives at most one row per day in `reminder_log`.
The worker prints aggregate counts only. No message leaves the app. Manual runs count
toward the same daily limit. Inspect totals without exposing identities using

```sql
SELECT reminder_day, reading_count, count(*) AS patients
FROM reminder_log GROUP BY 1,2 ORDER BY 1 DESC,2;
```

## Tests and performance

Use the native setup with a **separate** `TEST_DATABASE_URL` ending in `_test`, a role that
can create schemas, and a disposable `TEST_REDIS_URL`. Tests create their own fixtures.
Redis tests are skipped if its test URL is absent. Set it to run the complete suite.

```sh
npm run format:check
npm run lint
npm run build
npm test
npx playwright install chromium --only-shell
npm run test:e2e
npm run benchmark
```

- The build runs strict TypeScript checks. Use `npm run typecheck` to run them alone.
- Vitest covers shared validation, React Testing Library form interactions, database constraints,
  race handling, session and role boundaries, date arithmetic, cache freshness and real BullMQ jobs.
- Playwright serves the built client through an isolated Express server on 4175. Rebuild after UI
  changes. Set `CHROMIUM_PATH` to an installed Chromium executable to skip the browser download.
- The [verification matrix](docs/verification.md) maps each feature to tests and describes the
  loopback benchmark. The [CI workflow](.github/workflows/check.yml) includes a Compose smoke test.

## Notes

- Dates are civil days in Asia/Kolkata. On 15 October 2026 the reports cover 15 October,
  1–15 October and 1–30 September. Each reading has equal weight. Empty windows show no
  average. The separate comparison truncates both windows to the shorter day count and
  subtracts their displayed one-decimal averages. See [report math](docs/api.md).
- A full destination day takes precedence over a duplicate slot. An edit excludes its own
  row. The API defaults to 20 entries per page and the UI requests 12.
- Doctor provisioning and assignment are administrative database operations. The seed refuses
  to adopt existing unmarked accounts, including older demo accounts. Use a fresh demo database
  for the new fixtures. Migrations alone preserve existing patient data. Repeating the seed
  restores the demo assignments and missing sample rows while preserving existing values.
- This is a coding exercise using fictional data. It makes no clinical recommendations.
  OpenAI Codex assisted with implementation, design, tests and documentation. The UI uses
  original SVG art, locally served Fraunces and Manrope via Fontsource, and Lucide icons.

### Checks on slower machines

If the host is heavily loaded, use `npm test -- --maxWorkers=1 --testTimeout=120000 --hookTimeout=120000`
and `npm run test:e2e -- --timeout=300000`. The assertions are the same. See
[verification](docs/verification.md) for the exact local results and limitations.

### What I would improve

Add per-account time zones, version checks for edits made in two tabs, streaming for large CSV
exports and an audited assignment and consent workflow. Before using real data, review retention,
backup, deployment and privacy requirements, exercise failure recovery and test with assistive
technologies on physical devices.
