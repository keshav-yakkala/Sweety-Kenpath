import { slots, type Reports, type ReadingInput, type Summary } from '../../shared/model.js'

export const dayOfMonth = (iso: string) => Number(iso.slice(-2))

function describe(rows: ReadingInput[]) {
  const count = rows.length
  const sum = rows.reduce((s, r) => s + r.value, 0)
  const average = count ? Math.round((sum * 10) / count) / 10 : null
  return { count, average, days: new Set(rows.map((row) => row.date)).size }
}

// Bucket by day once. Both month strips and the calendar use the same slot counts.
function days(range: Summary, rows: ReadingInput[]) {
  const groups = Array.from({ length: dayOfMonth(range.to) }, () => [] as ReadingInput[])
  for (const row of rows)
    if (row.date >= range.from && row.date <= range.to) groups[dayOfMonth(row.date) - 1]!.push(row)
  return groups
}
export function coverage(range: Summary, rows: ReadingInput[]) {
  return days(range, rows).map((entries) => entries.length)
}
export function series(range: Summary, rows: ReadingInput[], slot: string) {
  return days(range, rows).map((entries, i) => ({
    date: range.from.slice(0, 8) + String(i + 1).padStart(2, '0'),
    value: describe(slot ? entries.filter((row) => row.slot === slot) : entries).average,
  }))
}

// A second, equal-length comparison is kept separate from the required full calendar reports.
export function comparison(report: Reports) {
  const length = Math.min(dayOfMonth(report.monthToDate.to), dayOfMonth(report.previousMonth.to))
  function period(range: Summary) {
    const to = range.from.slice(0, 8) + String(length).padStart(2, '0')
    const rows = report.trend.filter((row) => row.date >= range.from && row.date <= to)
    return { from: range.from, to, rows, ...describe(rows) }
  }
  const current = period(report.monthToDate)
  const previous = period(report.previousMonth)
  function difference(a: number | null, b: number | null) {
    if (a === null || b === null) return null
    // Compare the two displayed one-decimal means, in tenths.
    return (Math.round(a * 10) - Math.round(b * 10)) / 10
  }
  const bySlot = slots.map((slot) => {
    const a = describe(current.rows.filter((row) => row.slot === slot))
    const b = describe(previous.rows.filter((row) => row.slot === slot))
    return { slot, current: a, previous: b, delta: difference(a.average, b.average) }
  })
  return { length, current, previous, delta: difference(current.average, previous.average), bySlot }
}

export function signed(value: number | null) {
  if (value === null) return '—'
  return (value > 0 ? '+' : '') + value.toFixed(1)
}
