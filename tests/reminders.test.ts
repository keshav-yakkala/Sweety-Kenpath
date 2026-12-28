import { randomUUID } from 'node:crypto'
import { QueueEvents } from 'bullmq'
import bcrypt from 'bcrypt'
import { expect, it } from 'vitest'
import { reminders, logIncompleteDays } from '../server/reminders.js'
import { todayInIndia } from '../shared/calendar.js'
import { slots } from '../shared/model.js'
import { isolatedDatabase } from './db.js'

const url = process.env.TEST_REDIS_URL
it.skipIf(!url)(
  'runs actual BullMQ jobs, keeps one schedule and logs each incomplete patient at most once',
  async () => {
    const storage = await isolatedDatabase()
    const { db } = storage
    const service = reminders(db, url!, 'worker-test-' + randomUUID())
    const events = new QueueEvents('reminders', service.options)
    events.on('error', () => {})
    try {
      await events.waitUntilReady()
      await service.schedule()
      await service.schedule()
      const schedules = await service.queue.getJobSchedulers()
      expect(schedules).toHaveLength(1)
      expect(schedules[0]).toMatchObject({ pattern: '0 0 20 * * *', tz: 'Asia/Kolkata' })
      const hash = await bcrypt.hash('fictional', 4)
      const today = todayInIndia()
      for (const n of [0, 3, 4, 5]) {
        const result = await db.query(
          'INSERT INTO users(name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id',
          ['Test', 'u' + n + '@example.org', hash, n === 5 ? 'doctor' : 'patient'],
        )
        if (n !== 5)
          for (const slot of slots.slice(0, n))
            await db.query(
              'INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,101)',
              [result.rows[0].id, today, slot],
            )
      }
      const run = async () => {
        const job = await service.queue.add('manual', {}, service.jobOptions)
        return job.waitUntilFinished(events, 20000)
      }
      expect(await run()).toBe(2)
      expect(await run()).toBe(0)
      const { rows } = await db.query(
        'SELECT reading_count FROM reminder_log WHERE reminder_day=$1 ORDER BY reading_count',
        [today],
      )
      expect(rows.map((r) => r.reading_count)).toEqual([0, 3])
      // Two simultaneous log attempts on an empty historical day insert only three patient rows.
      const result = await Promise.all([1, 2].map(() => logIncompleteDays(db, '2023-01-01')))
      expect(result[0]! + result[1]!).toBe(3)
    } finally {
      await events.close()
      await service.worker.close()
      await service.queue.removeJobScheduler('evening-log')
      await service.queue.obliterate({ force: true })
      await service.queue.close()
      await storage.close()
    }
  },
  45000,
)
