import { Redis } from 'ioredis'
import type { Reports } from '../shared/model.js'

export function namespace(value = process.env.REDIS_NAMESPACE || 'sweety-local') {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(value))
    throw new Error('Use letters, digits, underscores or dashes for REDIS_NAMESPACE.')
  return value
}

// PostgreSQL supplies the generation with the access check. A slow read cannot refill
// a key used by a later generation, even when a Redis deletion failed.
export class ReportCache {
  readonly redis: Redis
  constructor(
    url: string,
    private prefix = namespace(),
  ) {
    this.redis = new Redis(url, {
      enableOfflineQueue: false,
      commandTimeout: 300,
      connectTimeout: 1000,
      maxRetriesPerRequest: 0,
      retryStrategy: (attempt) => Math.min(attempt * 250, 5000),
    })
    this.redis.on('error', () => {
      /* A disconnected cache is bypassed on every request. */
    })
  }
  private key(id: string, revision: string) {
    return `${this.prefix}:reports:v1:${id}:${revision}`
  }
  async read(id: string, revision: string, date: string): Promise<Reports | undefined> {
    if (this.redis.status !== 'ready') return
    try {
      const json = await this.redis.hget(this.key(id, revision), date)
      if (!json) return
      const data = JSON.parse(json) as Reports
      if (
        data.daily?.from === date &&
        data.monthToDate &&
        data.previousMonth &&
        Array.isArray(data.trend)
      )
        return data
    } catch {
      /* Includes bad JSON. Fall through to a database read. */
    }
  }
  async store(id: string, revision: string, date: string, report: Reports) {
    if (this.redis.status !== 'ready') return
    const key = this.key(id, revision)
    try {
      await this.redis.multi().hset(key, date, JSON.stringify(report)).expire(key, 180).exec()
    } catch {
      /* The response is already available from PostgreSQL. */
    }
  }
  async clear(id: string, revision: string) {
    if (this.redis.status !== 'ready') return
    try {
      await this.redis.unlink(this.key(id, revision))
    } catch {
      /* Old versions are unreachable and expire. */
    }
  }
  close() {
    this.redis.disconnect()
  }
}
