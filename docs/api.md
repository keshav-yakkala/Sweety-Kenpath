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

## How a save works

1. [ReadingForm](../client/src/ReadingForm.tsx) converts a digit-only entry into a number.
   The form and [Express route](../server/routes/readings.ts) both run the
   [shared validator](../shared/model.ts). Direct API requests receive the same checks.
2. [Authentication](../server/routes/auth.ts) looks up the digest of the random session cookie.
   Only a current session supplies the owner ID. A supplied `userId` cannot change ownership.
   Fetch, update, delete, history and report queries all include the owner.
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
