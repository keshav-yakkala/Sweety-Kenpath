import { config } from 'dotenv'
import { Pool, type PoolClient } from 'pg'

config({ quiet: true })

export function database(url = process.env.DATABASE_URL, schema?: string) {
  if (!url) throw new Error('Set DATABASE_URL before starting Sweety.')
  const pool = new Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: schema || url === process.env.TEST_DATABASE_URL ? 20000 : 5000,
    options: schema ? '--search_path=' + schema : undefined,
  })
  pool.on('error', (err) => console.error('Idle database connection failed:', err.name))
  return pool
}

export async function transaction<T>(
  db: Pool,
  work: (connection: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
