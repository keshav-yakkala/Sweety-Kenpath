import { isolatedDatabase } from './db.js'
import { createApp } from '../server/app.js'

const storage = await isolatedDatabase()
const server = createApp(storage.db, false).listen(4175, '127.0.0.1')
process.once('SIGTERM', () => {
  server.close(() => void storage.close())
  server.closeAllConnections()
})
