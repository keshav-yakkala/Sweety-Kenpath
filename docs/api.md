# API and design

The React client and API share one origin. JSON writes use `Content-Type: application/json` and
**all mutations**, including logout and deletion, require `X-Sweety: 1`. The server does not enable
cross-origin requests. A successful registration or login sets an HTTP-only session cookie.
Clients should reuse that cookie.

## Endpoints

| Method and path                 | Request                         | Result                                           |
| ------------------------------- | ------------------------------- | ------------------------------------------------ |
| `POST /auth/register`           | `name`, `email`, `password`     | 201 with patient and today's date                |
| `POST /auth/login`              | `email`, `password`             | 200 with user, role and today's date             |
| `GET /auth/me`                  | Session cookie if available     | 200 with user or null and today's date           |
| `POST /auth/logout`             | Session cookie                  | 204 and session revocation                       |
| `GET /readings?page=1&limit=20` | Page starts at 1, limit 1–100   | `readings`, `page`, `limit`, `total`             |
| `GET /readings/export.csv`      | Same filters as history         | Attachment with all matching readings            |
| `GET /readings/:id`             | Reading UUID                    | One owned reading                                |
| `POST /readings`                | All three fields below          | 201 with saved reading                           |
| `PUT /readings/:id`             | All three fields below          | 200 with updated reading                         |
| `DELETE /readings/:id`          | Reading UUID                    | 204                                              |
| `GET /reports?date=2026-10-15`  | Optional date defaults to today | `daily`, `monthToDate`, `previousMonth`, `trend` |
| `GET /health`                   | None                            | 200 if PostgreSQL responds                       |

### Reading payload

```json
{ "date": "2026-10-15", "slot": "After lunch", "value": 118 }
```

Dates must be real calendar dates no later than today in India. Allowed slots in display order
are `Morning (fasting)`, `After breakfast`, `After lunch` and `After dinner`. The value is a JSON
integer from 40 to 600 inclusive. A saved reading also has an `id`.

For example, submitting the same slot again on a partially filled day returns HTTP 409.

```json
{ "error": "You already have an After lunch reading for this date.", "field": "slot" }
```

Other responses include 400 for malformed data, 401 for invalid or expired sessions, 403 for a
missing write header, 404 for an absent or unowned reading and 429 for repeated failed sign-ins.
Errors have an `error` string and an optional `field`. History is sorted newest day first, then
by slot. A page beyond the last has an empty array and the full account-specific total.

## Search and export

`GET /readings` and `GET /readings/export.csv` share four optional filters. An example request is
`GET /readings/export.csv?from=2024-02-01&to=2024-02-29&slot=After%20lunch&q=111`.

| Filter       | Meaning                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------- |
| `from`, `to` | Inclusive ISO dates, individually optional. Reversed, invalid and future bounds return 400.     |
| `slot`       | One exact slot name.                                                                            |
| `q`          | Up to 60 characters. Literal case-insensitive substring search across slot, value and ISO date. |

The [shared filter](../server/routes/history.ts) uses bound SQL parameters and always starts with
the session owner. Search treats `%` and `_` literally. The page and its total share one query.
The export ignores pagination, uses the same order, and includes no names, email addresses, IDs or
user-entered search strings. Only dates, enum values and integers enter the CSV. Empty exports
contain only the header. Responses use `Cache-Control: no-store`.

```csv
Date,Time slot,Glucose (mg/dl)
2024-02-29,"After lunch",111
```

The browser exports the **applied** filters shown above the list. Editing the filter form does
not change the download until filters are applied. Report buttons pass their exact `from` and
`to` dates. Files are assembled in memory and intended for personal histories.

## How a save works

1. [ReadingForm](../client/src/ReadingForm.tsx) converts a digit-only entry into a number.
   The form and [Express route](../server/routes/readings.ts) both run the
   [shared validator](../shared/model.ts). Direct API requests receive the same checks.
2. [Authentication](../server/routes/auth.ts) looks up the digest of the random session cookie.
   Only a current session supplies the owner ID. A supplied `userId` cannot change ownership.
   Fetch, update, delete, history, export and report queries all include the owner.
3. A transaction locks that account's user row so two saves for that user make the full-day
   decision in sequence. On edit it checks ownership and excludes the original reading from
   the destination count. Another account can still write independently.
4. The [schema](../server/db/001_initial.sql) restricts slots to four enum members and enforces
   uniqueness on `(user_id, reading_date, slot)`. A fifth row must repeat a slot. A database check
   also rejects fractional or out-of-range values, and a trigger rejects future dates.
5. The client reloads the selected day's reports after a successful mutation. Requests for a
   previous date are aborted, and a response is only displayed under its own query key.

## How the reports agree

One [bounded query](../server/routes/reports.ts) reads the previous month and the selected
month through the chosen day, in one PostgreSQL snapshot. The server partitions the results.
Each summary contains `from`, `to`, `count`, `highest`, `lowest` and `average`. The daily summary
also includes its ordered `readings`. The trend array contains only dates, slots and values.

For 99 on day one and 102 and 107 on day two, the month-to-date average is
`(99 + 102 + 107) / 3 = 102.7` after rounding. Averaging daily averages would weight smaller days
too heavily. The UI always formats a nonempty average with one decimal, including 117.0.
The [chart](../client/src/Trend.tsx) calculates daily points separately and keeps missing
days empty.

## Matched periods and missing data

The [comparison](../client/src/insights.ts) uses the existing trend rows. For 31 March 2024
the required cards still show all of March and all of February. The extra comparison uses
1–29 March and 1–29 February. The same cutoff applies to both chart lines. Each period counts
its own logged days and readings. A day missing on one side does not remove data from the other.

Means use the sum and count of raw readings, rounded once to tenths. Changes subtract the two
displayed means in integer tenths. The chart uses points for logged values and draws a connecting
curve only between adjacent logged days. A single slot has at most one point per day. A missing
day has no numeric value, and a change is undefined if either mean is missing. Calendar shades
encode counts only. Differences are descriptive and do not imply a cause or a health assessment.

## Sessions and operating limits

Registration normalizes email, requires at least eight password characters and rejects inputs longer
than 72 UTF-8 bytes. Bcrypt uses cost 12. The browser receives a random 32-byte token with
`HttpOnly` and `SameSite=Lax`. Only a SHA-256 digest of that token is stored. Sessions expire
after seven days. Login rotates the current browser's token. Logout revokes it.

This local HTTP demo uses `COOKIE_SECURE=false`. Use HTTPS and set it to `true` for a hosted
deployment. The failed-authentication limiter is per process and keyed by IP. Deployments behind
a proxy would need trusted proxy configuration and multiple replicas would need a shared limiter.

Implementation references include OWASP's [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
[session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
and [CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
guidance.

## Patients and doctors

| Method and path                                           | Access          | Result                                    |
| --------------------------------------------------------- | --------------- | ----------------------------------------- |
| `GET /doctor/patients`                                    | Doctor          | Assigned IDs and display names only       |
| `GET /doctor/patients/:patientId/reports?date=2026-10-15` | Assigned doctor | Same report shape as the patient's report |

Registration ignores client-supplied roles and creates a patient. A session resolves the current
role on every request. Patients receive 403 on doctor routes. Doctors receive 403 on the patient
CRUD, history, export and personal report routes. A patient outside the doctor's roster and an
unknown identifier both return 404. The [doctor route](../server/routes/doctor.ts) checks
assignment before the cache. Removing an assignment denies the next request, even for a warm
report. The open doctor screen refreshes when it regains focus and every minute. Reloading the
workspace also reloads the list of names. Previously displayed information cannot be recalled.

Provisioning is intentionally administrative. In a disposable database, an administrator can
associate existing accounts with a parameterized insert into `doctor_patients(doctor_id,patient_id)`
and revoke access by deleting the pair. [Composite foreign keys](../server/db/002_care_team.sql)
require the first account to be a doctor and the other to be a patient. There is no public
role switch or endpoint for assigning oneself.

## Cache consistency

1. The authenticated account lookup or assignment query reads the patient's `report_revision`.
   A PostgreSQL [trigger](../server/db/003_report_versions.sql) advances it in the transaction
   that inserts, edits, moves or deletes a reading. Rollbacks also roll back the revision.
2. The [Redis cache](../server/cache.ts) stores one hash per namespace, format, owner UUID and
   revision. Each field is an ISO selection date. Entries include the complete three-period report,
   so moving one reading to another month can affect several dates.
3. A successful API write unlinks the prior generation. If Redis is unavailable or an in-flight
   reader refills an old generation, the next authorized lookup still uses the committed revision.
   Old hashes expire 180 seconds after their last fill. A request already in progress may return
   its earlier snapshot. A new request after commit sees the new revision.
4. Missing or disconnected Redis bypasses caching. Cache commands have a short timeout and
   requests fall back to PostgreSQL on errors. Inspect `X-Report-Cache` for `HIT`, `MISS` or
   `BYPASS`. A miss means the app queried PostgreSQL while the cache was connected.

Use a distinct namespace for each installation. Change it after restoring a database backup
to prevent reuse of older revision numbers. Treat Redis as private storage because reports contain
reading data. API responses stay `no-store`. Only build assets with hashed filenames under
`/assets` are marked immutable.

## Reminder processing

The [worker](../server/reminders.ts) upserts one BullMQ scheduler named `evening-log` with the
six-field pattern `0 0 20 * * *` in `Asia/Kolkata`. Multiple processes can share the same
namespace. A manual run uses a separate job on the same queue. The worker uses the due day
to skip delayed retries that have crossed midnight.

A left join counts patients with no entries. An insert-select writes qualifying counts below four.
The [log primary key](../server/db/004_reminder_log.sql) is the patient and civil date. Conflicts
are ignored, so retries and concurrent workers cannot insert duplicate rows. The count is a
snapshot taken at processing time. Later readings do not rewrite it. A missed day is not backfilled.
No email address, glucose value or name appears in the worker output. No external notification
provider is involved. A Redis outage pauses scheduling until the worker reconnects.
