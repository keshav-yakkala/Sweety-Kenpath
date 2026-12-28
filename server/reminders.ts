import { Queue, Worker } from 'bullmq'
import type { Pool } from 'pg'
import { timeZone, todayInIndia } from '../shared/calendar.js'
import { namespace } from './cache.js'

// A single insert snapshots the day, includes patients with zero readings and deduplicates
// concurrent workers, retries and restarts. The durable log is the only side effect.
export async function logIncompleteDays(db: Pool, date: string) {
  const result = await db.query(
    `INSERT INTO reminder_log(patient_id,reminder_day,reading_count)
     SELECT u.id,$1::date,count(r.user_id)
     FROM users u LEFT JOIN readings r ON r.user_id=u.id AND r.reading_date=$1::date
     WHERE u.role='patient'
     GROUP BY u.id HAVING count(r.user_id)<4
     ON CONFLICT(patient_id,reminder_day) DO NOTHING`,
    [date],
  )
  return result.rowCount ?? 0
}

export function reminders(db: Pool, url: string, scope = namespace()) {
  const options = { connection: { url }, prefix: scope + ':jobs' }
  const queue = new Queue('reminders', options)
  const worker = new Worker(
    'reminders',
    async (job) => {
      const day = todayInIndia()
      // A delayed retry from yesterday must not create an early log for today.
      const due = new Date(job.timestamp + (job.opts.delay ?? 0))
      if (todayInIndia(due) !== day) return 0
      const count = await logIncompleteDays(db, day)
      console.log(`Reminder log · ${day} · ${count} new entries`)
      return count
    },
    options,
  )
  const onError = (err: Error) => console.error('Reminder service unavailable', err.name)
  queue.on('error', onError)
  worker.on('error', onError)
  const jobOptions = {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 14,
    removeOnFail: 14,
  }
  async function schedule() {
    await queue.upsertJobScheduler(
      'evening-log',
      { pattern: '0 0 20 * * *', tz: timeZone },
      { name: 'log', opts: jobOptions },
    )
  }
  async function close() {
    await worker.close()
    await queue.close()
  }
  return { worker, queue, schedule, close, options, jobOptions }
}
