# API and design

The React client and API share one origin. JSON writes use `Content-Type: application/json` and
**all mutations**, including logout and deletion, require `X-Sweety: 1`. The server does not enable
cross-origin requests. A successful registration or login sets an HTTP-only session cookie.
Clients should reuse that cookie.

## Endpoints

| Method and path                 | Request                         | Result                                           |
| ------------------------------- | ------------------------------- | ------------------------------------------------ |
| `POST /auth/register`           | `name`, `email`, `password`     | 201 with user and today's date                   |
| `POST /auth/login`              | `email`, `password`             | 200 with user and today's date                   |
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
