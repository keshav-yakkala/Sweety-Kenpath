import { Router } from 'express'
import { DatabaseError, type Pool } from 'pg'
import { todayInIndia } from '../../shared/calendar.js'
import {
  messages,
  slots,
  validateReading,
  type Reading,
  type ReadingInput,
} from '../../shared/model.js'
import { transaction } from '../db/connection.js'
import { HttpError } from '../errors.js'

export const readingColumns = `id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value::int`
const missing = () => new HttpError(404, 'Reading not found.')

async function save(db: Pool, userId: string, reading: ReadingInput, id?: string) {
  const { date, slot, value } = reading
  return transaction(db, async (client) => {
    // Serialize writes for this one account. The small lock also covers date moves.
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId])
    if (id) {
      const own = await client.query(
        'SELECT 1 FROM readings WHERE user_id=$1 AND id=$2 FOR UPDATE',
        [userId, id],
      )
      if (!own.rowCount) throw missing()
    }
    const other = await client.query(
      'SELECT slot FROM readings WHERE user_id=$1 AND reading_date=$2 AND id IS DISTINCT FROM $3::uuid',
      [userId, date, id ?? null],
    )
    if (other.rows.length >= slots.length) throw new HttpError(409, messages.full, 'date')
    try {
      const params = [userId, date, slot, value]
      const result = id
        ? await client.query<Reading>(
            `UPDATE readings SET reading_date=$2,slot=$3,value=$4 WHERE user_id=$1 AND id=$5 RETURNING ${readingColumns}`,
            [...params, id],
          )
        : await client.query<Reading>(
            `INSERT INTO readings (user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4) RETURNING ${readingColumns}`,
            params,
          )
      return result.rows[0]
    } catch (err) {
      if (err instanceof DatabaseError && err.constraint === 'readings_per_slot')
        throw new HttpError(409, messages.duplicate(slot), 'slot')
      throw err
    }
  })
}

export function readingsRouter(db: Pool) {
  const router = Router()
  router.param('id', (_req, _res, next, id) => {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) throw missing()
    next()
  })
  router.get('/', async (_req, res) => {
    const { rows } = await db.query<Reading>(
      `SELECT ${readingColumns} FROM readings WHERE user_id=$1 ORDER BY reading_date DESC,slot`,
      [res.locals.userId],
    )
    res.json({ readings: rows })
  })
  router.get('/:id', async (req, res) => {
    const { rows } = await db.query<Reading>(
      `SELECT ${readingColumns} FROM readings WHERE user_id=$1 AND id=$2`,
      [res.locals.userId, req.params.id],
    )
    if (!rows[0]) throw missing()
    res.json(rows[0])
  })
  router.post('/', async (req, res) => {
    const result = validateReading(req.body, todayInIndia())
    if ('error' in result) throw new HttpError(400, result.error, result.field)
    res.status(201).json(await save(db, res.locals.userId, result.data))
  })
  router.put('/:id', async (req, res) => {
    const result = validateReading(req.body, todayInIndia())
    if ('error' in result) throw new HttpError(400, result.error, result.field)
    res.json(await save(db, res.locals.userId, result.data, req.params.id))
  })
  router.delete('/:id', async (req, res) => {
    const result = await db.query('DELETE FROM readings WHERE user_id=$1 AND id=$2', [
      res.locals.userId,
      req.params.id,
    ])
    if (!result.rowCount) throw missing()
    res.sendStatus(204)
  })
  return router
}
