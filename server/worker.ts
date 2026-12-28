import { QueueEvents } from 'bullmq'
import { database } from './db/connection.js'
import { reminders } from './reminders.js'

const url = process.env.REDIS_URL
if (!url) throw new Error('Set REDIS_URL to run the reminder worker.')
const db = database()
const service = reminders(db, url)
async function stop() {
  await service.close()
  await db.end()
}
if (process.argv.includes('--once')) {
  const events = new QueueEvents('reminders', service.options)
  events.on('error', (err) => console.error('Queue events unavailable', err.name))
  try {
    await events.waitUntilReady()
    const job = await service.queue.add('manual', {}, service.jobOptions)
    const count = await job.waitUntilFinished(events, 30000)
    console.log('Manual run completed. New reminder rows', count)
  } finally {
    await events.close()
    await stop()
  }
} else {
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void stop())
  await service.schedule()
  console.log('Daily reminder log scheduled for 20:00 Asia/Kolkata.')
}
