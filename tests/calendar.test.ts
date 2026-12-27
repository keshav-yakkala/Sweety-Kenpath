import { describe, it, expect } from 'vitest'
import { isDate, periods, shiftDay, todayInIndia } from '../shared/calendar.js'

describe('Civil days', () => {
  it('accepts leap days and rejects rollover, timestamps and ambiguous dates', () => {
    expect(isDate('2024-02-29')).toBe(true)
    for (const x of [
      '2025-02-29',
      '2026-04-31',
      '2026-01-02T00:00:00Z',
      '02/02/26',
      '2026-1-1',
      null,
    ])
      expect(isDate(x)).toBe(false)
  })
  it('uses midnight in India regardless of the host timezone', () => {
    expect(todayInIndia(new Date('2026-05-01T18:29:59Z'))).toBe('2026-05-01')
    expect(todayInIndia(new Date('2026-05-01T18:30:00Z'))).toBe('2026-05-02')
    expect(shiftDay('2024-03-01', -1)).toBe('2024-02-29')
  })
  it('anchors all three periods to the selection', () => {
    expect(periods('2026-10-15')).toEqual({
      daily: { from: '2026-10-15', to: '2026-10-15' },
      monthToDate: { from: '2026-10-01', to: '2026-10-15' },
      previousMonth: { from: '2026-09-01', to: '2026-09-30' },
    })
    expect(periods('2026-01-01').previousMonth).toEqual({ from: '2025-12-01', to: '2025-12-31' })
  })
})
