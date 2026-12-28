import { randomUUID } from 'node:crypto'
import { database } from '../server/db/connection.js'
import { migrate } from '../server/db/migrations.js'

// Each test file gets a fresh schema. Refuse a missing or non-test URL.
export async function isolatedDatabase() {
  const url = process.env.TEST_DATABASE_URL
  if (!url || !new URL(url).pathname.endsWith('_test') || url === process.env.DATABASE_URL) {
    throw new Error('Set TEST_DATABASE_URL to a separate database ending in _test.')
  }
  const schema = 'run_' + randomUUID().replaceAll('-', '')
  const admin = database(url)
  const db = database(url, schema)
  async function close() {
    await db.end()
    try {
      await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
    } finally {
      await admin.end()
    }
  }
  try {
    await admin.query('CREATE SCHEMA ' + schema)
    await migrate(db)
    return { db, close }
  } catch (e) {
    await close()
    throw e
  }
}
