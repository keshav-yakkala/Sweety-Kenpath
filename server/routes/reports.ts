import type { ReportCache } from '../cache.js'
import { Router } from 'express'
import type { Pool } from 'pg'
import { isDate, periods, todayInIndia } from '../../shared/calendar.js'
import { messages, type Reading, type Reports, type Summary } from '../../shared/model.js'
import { HttpError } from '../errors.js'
import { readingColumns } from './readings.js'

function summarize(range: { from: string; to: string }, rows: Reading[]): Summary {
  const values = rows.map((row) => row.value)
  const count = values.length
  const sum = values.reduce((total, value) => total + value, 0)
  return {
    ...range,
    count,
    highest: count ? Math.max(...values) : null,
    lowest: count ? Math.min(...values) : null,
    average: count ? Math.round((sum * 10) / count) / 10 : null,
  }
}
export function reportsRouter(db: Pool, cache?: ReportCache) {
  const router = Router()
  router.get('/', async (req, res) => {
    const today = todayInIndia()
    const date = req.query.date ?? today
    if (!isDate(date)) throw new HttpError(400, messages.date, 'date')
    if (date > today) throw new HttpError(400, messages.future, 'date')
    const { userId, revision } = res.locals
    const cached = await cache?.read(userId, revision, date)
    if (cached) {
      res.set('X-Report-Cache', 'HIT').json(cached)
      return
    }
    res.set('X-Report-Cache', cache?.redis.status === 'ready' ? 'MISS' : 'BYPASS')
    const ranges = periods(date)
    // At most 62 days x 4 slots. One bounded query gives all cards the same snapshot.
    const { rows } = await db.query<Reading>(
      `SELECT ${readingColumns} FROM readings
 WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 ORDER BY reading_date,slot`,
      [
        res.locals.userId,
        ranges.previousMonth.from.startsWith('0000') ? '0001-01-01' : ranges.previousMonth.from,
        date,
      ],
    )
    const day = rows.filter((row) => row.date === date)
    const current = rows.filter((row) => row.date >= ranges.monthToDate.from)
    const previous = rows.filter((row) => row.date < ranges.monthToDate.from)
    const reports: Reports = {
      trend: rows.map(({ date, slot, value }) => ({ date, slot, value })),
      daily: { ...summarize(ranges.daily, day), readings: day },
      monthToDate: summarize(ranges.monthToDate, current),
      previousMonth: summarize(ranges.previousMonth, previous),
    }
    await cache?.store(userId, revision, date, reports)
    res.json(reports)
  })
  return router
}
