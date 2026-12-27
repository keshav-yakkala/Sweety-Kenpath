import { database } from './db/connection.js'
import { createApp } from './app.js'

const db = database()
const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? '127.0.0.1'
await db.query('SELECT 1')
const server = createApp(db).listen(port, host, () =>
  console.log(`Sweety listening on ${host}:${port}`),
)
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(() => void db.end())
  })
}
