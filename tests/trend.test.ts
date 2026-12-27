import { it, expect } from 'vitest'
import { series } from '../client/src/insights.js'
import { slots, type ReadingInput } from '../shared/model.js'

it('places averages and slot readings on their actual day, preserving gaps', () => {
  const range = {
    from: '2024-02-01',
    to: '2024-02-03',
    count: 3,
    highest: 107,
    lowest: 102,
    average: 104,
  }
  const rows: ReadingInput[] = [
    { date: range.from, slot: slots[0], value: 102 },
    { date: range.from, slot: slots[2], value: 107 },
    { date: range.to, slot: slots[0], value: 103 },
    { date: '2024-01-31', slot: slots[0], value: 201 },
  ]
  expect(series(range, rows, '').map((r) => r.value)).toEqual([104.5, null, 103])
  expect(series(range, rows, slots[2]).map((r) => r.value)).toEqual([107, null, null])
})
