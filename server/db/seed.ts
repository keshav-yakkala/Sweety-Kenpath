import bcrypt from 'bcrypt'
import { periods, shiftDay, todayInIndia } from '../../shared/calendar.js'
import { slots } from '../../shared/model.js'
import { database, transaction } from './connection.js'

const email = 'demo@sweety.example'
const password = 'DemoOnly!2026'
const today = todayInIndia()
const first = periods(today).previousMonth.from
const db = database()

try {
  const count = await transaction(db, async (client) => {
    const hash = await bcrypt.hash(password, 12)
    await client.query(
      "INSERT INTO users (name,email,password_hash) VALUES ('Maya Rao',$1,$2) ON CONFLICT (email) DO NOTHING",
      [email, hash],
    )
    const { rows } = await client.query(
      'SELECT id,password_hash FROM users WHERE email=$1 FOR UPDATE',
      [email],
    )
    const demo = rows[0]
    if (!demo || !(await bcrypt.compare(password, demo.password_hash)))
      throw new Error('Demo email already in use. Seed cancelled.')
    // A repeatable pattern, with an open dinner slot today for the walkthrough.
    let inserted = 0
    for (let date = first; date <= today; date = shiftDay(date, 1)) {
      const day = Number(date.slice(-2))
      // Month-specific offsets distinguish the comparison lines and show missing days as gaps.
      const month = Number(date.slice(5, 7))
      if (date !== today && day === 12 + (month % 9)) continue
      const variation = [0, 4, -6, 2, 9, -3, 1, 12, 5, -4, 2, -6, 0, 7, 4, -2][
        (day + 4 * month) % 16
      ]!
      for (const [i, slot] of slots.entries()) {
        if (date === today ? i === 3 : (day + i * 3) % 9 === 0) continue
        const value =
          date === today
            ? [94, 132, 118][i]
            : [92, 129, 116, 120][i]! +
              variation +
              ((day * (i + 2) + month * i) % 7) +
              ((month + i) % 5)
        const result = await client.query(
          `INSERT INTO readings (user_id,reading_date,slot,value)
 VALUES ($1,$2,$3,$4) ON CONFLICT (user_id,reading_date,slot) DO NOTHING`,
          [demo.id, date, slot, value],
        )
        inserted += result.rowCount ?? 0
      }
    }
    return inserted
  })
  console.log(`Demo account ${email} ready. Added ${count} synthetic readings.`)
} finally {
  await db.end()
}
