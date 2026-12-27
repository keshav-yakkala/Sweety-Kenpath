import { it, expect } from 'vitest'
import { comparison, signed } from '../client/src/insights.js'
import { periods } from '../shared/calendar.js'
import { slots, type ReadingInput, type Reports } from '../shared/model.js'

function model(date: string, trend: ReadingInput[]): Reports {
  const empty = { count: 0, average: null, lowest: null, highest: null }
  const ranges = periods(date)
  return {
    trend,
    daily: { ...ranges.daily, ...empty, readings: [] },
    monthToDate: { ...ranges.monthToDate, ...empty },
    previousMonth: { ...ranges.previousMonth, ...empty },
  }
}
it('matches calendar days across February and preserves the full report range', () => {
  const report = model('2024-03-31', [
    { date: '2024-02-29', slot: slots[1], value: 104 },
    { date: '2024-03-01', slot: slots[0], value: 95 },
    { date: '2024-03-01', slot: slots[1], value: 114 },
    { date: '2024-03-29', slot: slots[1], value: 122 },
    { date: '2024-03-30', slot: slots[1], value: 180 },
  ])
  const result = comparison(report)
  expect(result.length).toBe(29)
  expect(result.current).toMatchObject({ count: 3, days: 2, average: 110.3, to: '2024-03-29' })
  expect(result.previous).toMatchObject({ count: 1, days: 1, average: 104, to: '2024-02-29' })
  expect(result.delta).toBe(6.3)
  expect(result.bySlot[0]?.delta).toBeNull()
  expect(result.bySlot[1]?.delta).toBe(14)
  expect(report.monthToDate.to).toBe('2024-03-31')
})
it('matches only the selected part of the prior year and withholds comparisons when data is missing', () => {
  const report = model('2026-01-15', [
    { date: '2025-12-16', slot: slots[2], value: 100 },
    { date: '2026-01-15', slot: slots[2], value: 90 },
  ])
  expect(comparison(report).delta).toBeNull()
  expect(comparison(report).previous.to).toBe('2025-12-15')
  report.trend.push({ date: '2025-12-15', slot: slots[2], value: 102 })
  expect(signed(comparison(report).delta)).toBe('-12.0')
  expect(signed(null)).toBe('—')
})
