import bcrypt from 'bcrypt'
import { periods, shiftDay, todayInIndia } from '../../shared/calendar.js'
import { slots, type User } from '../../shared/model.js'
import { database, transaction } from './connection.js'
import type { PoolClient } from 'pg'

const today = todayInIndia()
const first = periods(today).previousMonth.from
const db = database()
const password = 'DemoOnly!2026'

async function fixture(client: PoolClient, name: string, email: string, role: User['role']) {
  const hash = await bcrypt.hash(password, 12)
  await client.query(
    `INSERT INTO users (name,email,password_hash,role,demo_fixture) VALUES ($1,$2,$3,$4,true)
     ON CONFLICT (email) DO NOTHING`,
    [name, email, hash, role],
  )
  const { rows } = await client.query(
    'SELECT id,role,password_hash,demo_fixture FROM users WHERE email=$1 FOR UPDATE',
    [email],
  )
  const user = rows[0]
  if (
    !user ||
    !user.demo_fixture ||
    user.role !== role ||
    !(await bcrypt.compare(password, user.password_hash))
  ) {
    throw new Error('Demo email in use outside this seed. Use a fresh local demo database.')
  }
  return user.id as string
}

async function readings(client: PoolClient, owner: string, sample: number) {
  const rows = []
  for (let date = first; date <= today; date = shiftDay(date, 1)) {
    const day = Number(date.slice(-2))
    const month = Number(date.slice(5, 7))
    if (date !== today && (day === 12 + (month % 9) || (sample && day % 5 === 0))) continue
    const variation = [0, 4, -6, 2, 9, -3, 1, 12, 5, -4, 2, -6, 0, 7, 4, -2][
      (day + 4 * month + sample) % 16
    ]!
    for (const [i, slot] of slots.entries()) {
      if (date === today ? i >= 3 - sample : (day + i * 3 + sample) % 9 === 0) continue
      const value =
        date === today
          ? (sample ? [106, 127] : [94, 132, 118])[i]
          : [92, 129, 116, 120][i]! +
            variation +
            ((day * (i + 2) + month * i) % 7) +
            ((month + i) % 5) +
            3 * sample
      rows.push({ date, slot, value })
    }
  }
  const result = await client.query(
    `INSERT INTO readings(user_id,reading_date,slot,value)
     SELECT $1,d.date,d.slot,d.value FROM jsonb_to_recordset($2::jsonb)
     AS d(date date,slot reading_slot,value integer)
     ON CONFLICT (user_id,reading_date,slot) DO NOTHING`,
    [owner, JSON.stringify(rows)],
  )
  return result.rowCount ?? 0
}
try {
  const count = await transaction(db, async (client) => {
    const maya = await fixture(client, 'Maya Rao', 'demo@sweety.example', 'patient')
    const dev = await fixture(client, 'Dev Mehta', 'dev@sweety.example', 'patient')
    const doctor = await fixture(client, 'Dr. Asha Sen', 'doctor@sweety.example', 'doctor')
    await client.query(
      'INSERT INTO doctor_patients(doctor_id,patient_id) VALUES ($1,$2),($1,$3) ON CONFLICT DO NOTHING',
      [doctor, maya, dev],
    )
    return (await readings(client, maya, 0)) + (await readings(client, dev, 1))
  })
  console.log(`Two demo patients and one doctor ready. Added ${count} synthetic readings.`)
} finally {
  await db.end()
}
