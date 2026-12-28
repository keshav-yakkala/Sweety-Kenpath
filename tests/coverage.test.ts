import { expect, it } from 'vitest'
import { coverage } from '../client/src/insights.js'
import { slots, type Summary } from '../shared/model.js'

it('shows missing days as zero and clips coverage to the exact month window', () => {
  const period: Summary = {
    from: '2024-02-01',
    to: '2024-02-29',
    count: 4,
    average: 122,
    lowest: 122,
    highest: 122,
  }
  const rows = ['2024-01-31', '2024-02-29', '2024-03-01'].flatMap((date) =>
    slots.map((slot) => ({ date, slot, value: 122 })),
  )
  expect(coverage(period, rows)).toEqual([...Array(28).fill(0), 4])
  expect(coverage({ ...period, to: '2024-02-15' }, rows)).toEqual(Array(15).fill(0))
})
