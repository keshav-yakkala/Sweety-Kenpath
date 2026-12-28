import { ReportCache } from './cache.js'
import { database } from './db/connection.js'
import { createApp } from './app.js'

const db = database()
const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? '127.0.0.1'
await db.query('SELECT 1')
const cache = process.env.REDIS_URL ? new ReportCache(process.env.REDIS_URL) : undefined
const server = createApp(db, undefined, cache).listen(port, host, () =>
  console.log(`Sweety listening on ${host}:${port}`),
)
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(() => {
      cache?.close()
      void db.end()
    })
  })
}
