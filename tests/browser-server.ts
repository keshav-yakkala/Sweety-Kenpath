import bcrypt from 'bcrypt'
import { randomUUID } from 'node:crypto'
import { isolatedDatabase } from './db.js'
import { createApp } from '../server/app.js'
import { ReportCache } from '../server/cache.js'
import { todayInIndia } from '../shared/calendar.js'

const storage = await isolatedDatabase()
// Fixed synthetic fixtures live only inside this run's disposable schema.
const hash = await bcrypt.hash('fictional-doctor', 8)
const accounts = await storage.db.query(
  `INSERT INTO users(name,email,role,password_hash) VALUES
     ('Test Doctor','doctor@example.org','doctor',$1),
     ('Ari Test','ari@example.org','patient',$1),
     ('Uma Test','uma@example.org','patient',$1) RETURNING id,name`,
  [hash],
)
const id = (name: string) => accounts.rows.find((row) => row.name === name).id
await storage.db.query('INSERT INTO doctor_patients(doctor_id,patient_id) VALUES ($1,$2),($1,$3)', [
  id('Test Doctor'),
  id('Ari Test'),
  id('Uma Test'),
])
await storage.db.query(
  "INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,'After lunch',129)",
  [id('Ari Test'), todayInIndia()],
)
const cache = process.env.TEST_REDIS_URL
  ? new ReportCache(process.env.TEST_REDIS_URL, 'browser-' + randomUUID())
  : undefined
const server = createApp(storage.db, false, cache).listen(4175, '127.0.0.1')
process.once('SIGTERM', () => {
  server.close(() => {
    cache?.close()
    void storage.close()
  })
  server.closeAllConnections()
})
