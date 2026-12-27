// Reading dates are civil days, never instants. UTC is only used for calendar arithmetic.
export const timeZone = 'Asia/Kolkata'

export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function isDate(input: unknown): input is string {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input) || input.startsWith('0000'))
    return false
  const d = new Date(input + 'T00:00:00Z')
  return Number.isFinite(d.valueOf()) && d.toISOString().slice(0, 10) === input
}

export function shiftDay(date: string, days: number) {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function monthStart(date: string) {
  return date.slice(0, 7) + '-01'
}

export function periods(date: string) {
  const first = monthStart(date)
  const previousEnd = shiftDay(first, -1)
  return {
    daily: { from: date, to: date },
    monthToDate: { from: first, to: date },
    previousMonth: { from: monthStart(previousEnd), to: previousEnd },
  }
}
