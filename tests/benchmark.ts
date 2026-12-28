import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { ReportCache } from '../server/cache.js'
import { createApp } from '../server/app.js'
import { todayInIndia } from '../shared/calendar.js'
import { isolatedDatabase } from './db.js'

// Run locally, with a disposable test schema and a random cache namespace.
const url = process.env.TEST_REDIS_URL
if (!url) throw new Error('Set TEST_REDIS_URL to run the HTTP benchmark.')
const storage = await isolatedDatabase()
const cache = new ReportCache(url, 'bench-' + randomUUID())
const server = createApp(storage.db, false, cache).listen(0, '127.0.0.1')
try {
  await once(server, 'listening')
  if (cache.redis.status !== 'ready') await once(cache.redis, 'ready')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Loopback listener unavailable.')
  const base = 'http://127.0.0.1:' + address.port
  const registration = await fetch(base + '/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sweety': '1' },
    body: JSON.stringify({
      name: 'Synthetic',
      email: 'benchmark@example.org',
      password: 'synthetic-only',
    }),
  })
  if (!registration.ok) throw new Error('Test account setup failed.')
  const cookie = registration.headers.get('set-cookie')!.split(';')[0]!
  const id = (await registration.json()).user.id
  const today = todayInIndia()
  const inserted = await storage.db.query(
    `INSERT INTO readings(user_id,reading_date,slot,value)
    SELECT $1,$2::date-n,slot,90+(n%41)
    FROM generate_series(0,729) n CROSS JOIN unnest(enum_range(NULL::reading_slot)) slot`,
    [id, today],
  )
  await storage.db.query('ANALYZE readings')
  const revision = (await storage.db.query('SELECT report_revision FROM users WHERE id=$1', [id]))
    .rows[0].report_revision
  console.log('Synthetic rows', inserted.rowCount)
  const report = '/reports?date=' + today
  const runs = 50
  async function measure(path: string, mode?: 'HIT' | 'MISS') {
    const samples: number[] = []
    for (let i = 0; i < runs + 5; i++) {
      if (mode === 'MISS') await cache.clear(id, revision)
      const start = performance.now()
      const response = await fetch(base + path, { headers: { cookie } })
      const data = await response.json()
      const ms = performance.now() - start
      if (
        !response.ok ||
        (mode && (response.headers.get('X-Report-Cache') !== mode || data.daily.count !== 4)) ||
        (!mode && data.readings.length !== 20)
      )
        throw new Error('Unexpected response during ' + (mode ?? 'history'))
      if (i >= 5) samples.push(ms)
    }
    samples.sort((a, b) => a - b)
    const percentile = (p: number) => samples[Math.ceil(p * runs) - 1]!.toFixed(2)
    console.log(mode ?? 'HISTORY', runs, 'p50', percentile(0.5), 'ms p95', percentile(0.95), 'ms')
  }
  await measure(report, 'MISS')
  await measure(report, 'HIT')
  await measure('/readings?page=1&limit=20')
  await cache.clear(id, revision)
} finally {
  server.close()
  server.closeAllConnections()
  cache.close()
  await storage.close()
}
