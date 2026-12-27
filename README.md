# Sweety

Sweety is a personal blood glucose log built with React, TypeScript, Express and PostgreSQL.
Pick a day to log a reading, compare the same part of two months, or download a filtered history.
The screenshots below show the running app with fictional data.

![Sweety overview with a daily log, monthly trend and two calendar reports](docs/overview.png)

[Sign in](docs/signin.png) · [Add a reading](docs/form.png) · [Reports](docs/reports.png) · [History](docs/history.png) · [Mobile view](docs/mobile.png) · [Dark mode](docs/dark.png) · [API and design](docs/api.md)

## Explore Sweety

- **Overview** shows the daily average, high, low and count. Select an empty slot to prefill
  the date and time slot, or use **Add reading** for the first available slot. The ring counts
  filled slots. A dot on the form marks a slot already used on the selected day.
- **Reports** keeps the month-to-date and previous-month summaries together. Use the reading
  calendar to open a day. Its shade reflects the number of entries. Each report can download
  its underlying readings as CSV.
- **Compare days** overlays the same day numbers in two months. Switch between the daily average
  and any of the four slots. Hover, drag or focus the plot and use the arrow keys. Missing days
  leave gaps. The comparison table shows averages, sample sizes and changes by time slot.
- **History** combines an inclusive date range, a time slot and a text search. Try `lunch` or
  `2026-10`. Choose **Apply filters** or use **Last 7 days** or **This month**. **Export CSV**
  includes all pages of the applied results. Reset the filters to export the entire account.
- Use the moon or sun button to switch themes. The browser remembers the preference. On phones
  the daily log comes first and the navigation stays within reach at the bottom of the screen.

## Quick start with Docker Compose

Use Docker with the Compose v2 or newer CLI. From the project root, copy the example file.

```sh
cp .env.example .env
```

Set `POSTGRES_PASSWORD` in `.env` to a fresh local value. For example, generate one with
`openssl rand -hex 24`. Compose supplies the database connection internally. Then run

```sh
docker compose up --build --wait
docker compose exec app node dist/server/db/seed.js
```

Open **[127.0.0.1:3000](http://127.0.0.1:3000)**. Use the demo account below or create a new one.
Compose waits for PostgreSQL and applies migrations at startup. Only the app port is published, on
loopback. `docker compose down` stops the stack and keeps the database volume.
The database uses its initial password until you change that role's password in PostgreSQL.

## Demo account

| Email                 | Password        |
| --------------------- | --------------- |
| `demo@sweety.example` | `DemoOnly!2026` |

The seed creates a fictional account and sample data from the start of the previous month through
today. It leaves tonight's slot open. Repeating the seed fills missing slots in the sample pattern
and preserves existing values. It stops if the demo email belongs to an account with a different
password. Use the public demo login only in a local test environment. Use synthetic data only.

**Try it.** On a fresh seed, choose **Add** beside **After dinner** and save `113`. The count
changes from 3 to 4 and the average from 114.7 to 114.3 mg/dl. Edit dinner to `124` to see
117.0 mg/dl. Delete that reading to return to the starting values. Select **Previous month**
on the chart and use the arrow keys to inspect individual days. Open **Reports** and look for a
gap in the previous month. Select that date on the calendar to see the empty state.

## Local installation without Docker

Use Node.js 24 LTS, npm and PostgreSQL 17. Run all commands from the repository root.
Start PostgreSQL first. In `psql` as a role with permission to create roles and databases,
run these commands once. The password prompt keeps the password out of the SQL text.

```sql
CREATE ROLE sweety LOGIN;
\password sweety
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

```sh
npm ci
cp .env.example .env
```

Replace `replace_me` in **both database URLs** with the password you set. URL-encode any reserved
characters in the password. On Windows, `Copy-Item .env.example .env` works in PowerShell.
Keep the default host and ports for the following commands.

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

Open **[127.0.0.1:5173](http://127.0.0.1:5173)**. The combined command starts Express on
port 3000, waits for `/health` and starts Vite on port 5173. To run them in different terminals,
use `npm run server` and `npm run client`. Vite proxies the API to Express.
For a compiled local build, stop the development processes, then run

```sh
npm run build
npm start
```

Express now serves both the client and the API at **[127.0.0.1:3000](http://127.0.0.1:3000)**.
The [environment template](.env.example) documents the settings. A native install and
Compose use separate databases and share the same default app port, so run one at a time.

## Tests

Use the native setup and set `TEST_DATABASE_URL` to a **separate** database ending in `_test`.
The test role needs permission to create schemas. Each integration suite migrates a unique schema
and drops that schema at the end. Tests create their own users and need no demo seed.

```sh
npm run format:check
npm run build
npm test
npx playwright install chromium --only-shell
npm run test:e2e
```

- `npm run build` includes strict type checking. `npm run typecheck` runs that check alone.
- `npm test` runs Vitest, React Testing Library and Supertest against PostgreSQL. Coverage includes
  bcrypt and session expiry, ownership, racing writes, direct SQL constraints, value limits,
  validation, pagination, CSV isolation, filter validation, rounding, leap days and year transitions.
- `npm run test:e2e` launches an isolated Express server on port 4175 and exercises the **built**
  client. Rebuild after frontend changes. Chromium covers signup through deletion, session
  persistence, mobile layouts, error recovery, keyboard chart controls, real CSV downloads,
  date comparisons, theme persistence and automated axe checks.
  Set `CHROMIUM_PATH` to an installed Chromium executable to skip the browser download.
- The [CI workflow](.github/workflows/check.yml) also defines a Compose startup check.

## Notes

- A day runs from midnight to midnight in **Asia/Kolkata**. The API uses `YYYY-MM-DD` and PostgreSQL
  stores a `date`. A future date is rejected on both create and edit.
- For **15 October 2026**, daily covers 15 October, month to date covers 1–15 October and
  previous month covers 1–30 September. Both endpoints of each range are included. Every
  reading has equal weight. Empty summaries have a count of zero and null statistics.
- A full destination day takes precedence over a duplicate slot. Editing a reading excludes
  its own row. The [design notes](docs/api.md) explain how the database handles concurrent saves.
- **Same days, two months** is a separate comparison. For 15 October it compares 1–15 October
  to 1–15 September. If the previous month is shorter, both windows end at its last day.
  The change is the selected period’s displayed average minus the earlier period’s displayed
  average. A dash means at least one side has no readings.
- History requests 12 rows per page. The API default is 20. CSV files contain date, slot and
  value only. Save them somewhere private. Downloaded files persist after signing out.
- The app is a coding exercise for recording and summarizing values. It gives no clinical advice.
  OpenAI Codex assisted with the design, implementation, tests and documentation.
  The interface uses original SVG artwork, locally served Fraunces and Manrope fonts via
  Fontsource, and Lucide icons.

### What I would improve

With more time I would add per-account time zones with explicit rules for travel, streamed
exports for large histories and version checks for two tabs editing the same entry. Before using real data I would also review
deployment security, retention and recovery requirements, and test with assistive technologies on
physical devices. The current report query reads at most 248 rows per user, so caching adds little
value here. Reminders and clinician access would need clear consent and permission rules.
