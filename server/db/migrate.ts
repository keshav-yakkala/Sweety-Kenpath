import { database } from './connection.js'
import { migrate } from './migrations.js'

const db = database()
try {
  await migrate(db)
  console.log('Database is up to date.')
} finally {
  await db.end()
}
