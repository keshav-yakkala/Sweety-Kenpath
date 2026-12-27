import { readdir, readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { transaction } from './connection.js'

export async function migrate(db: Pool) {
  const dir = 'server/db'
  const files = (await readdir(dir)).filter((name) => /^\d+_.+\.sql$/.test(name)).sort()
  await transaction(db, async (client) => {
    // Two app instances can start at the same time.
    await client.query('SELECT pg_advisory_xact_lock(1927414)')
    await client.query(
      'CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    )
    for (const name of files) {
      const applied = await client.query('SELECT 1 FROM migrations WHERE name=$1', [name])
      if (applied.rowCount) continue
      await client.query(await readFile(dir + '/' + name, 'utf8'))
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [name])
    }
  })
}
