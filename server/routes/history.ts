import type { Request } from 'express'
import { isDate, todayInIndia } from '../../shared/calendar.js'
import { isSlot, messages, type ReadingInput } from '../../shared/model.js'
import { HttpError } from '../errors.js'

// Both history and CSV bind the authenticated owner as $1. Filters can only narrow the result.
export const historyWhere = `user_id=$1
 AND ($2::date IS NULL OR reading_date >= $2)
 AND ($3::date IS NULL OR reading_date <= $3)
 AND ($4::reading_slot IS NULL OR slot=$4)
 AND ($5::text='' OR strpos(lower(slot::text || ' ' || value::int || ' ' ||
                  to_char(reading_date, 'YYYY-MM-DD')), lower($5)) > 0)`

export function historyParams(owner: string, query: Request['query']) {
  const { from, to, slot, q = '' } = query
  const today = todayInIndia()
  for (const day of [from, to]) {
    if (day === undefined) continue
    if (!isDate(day)) throw new HttpError(400, messages.date)
    if (day > today) throw new HttpError(400, messages.future)
  }
  if (from && to && from > to) throw new HttpError(400, 'Start date must be on or before end date.')
  if (slot !== undefined && !isSlot(slot)) throw new HttpError(400, messages.slot)
  if (typeof q !== 'string' || q.length > 60 || q.includes('\0'))
    throw new HttpError(400, 'Use up to 60 characters for search.')
  return [owner, from ?? null, to ?? null, slot ?? null, q.trim()]
}

// Only ISO dates, fixed enum members and integers can enter this file. No names, IDs or search text.
export function csv(rows: ReadingInput[]) {
  const lines = rows.map((r) => `${r.date},"${r.slot}",${r.value}`)
  return ['Date,Time slot,Glucose (mg/dl)', ...lines, ''].join('\r\n')
}
