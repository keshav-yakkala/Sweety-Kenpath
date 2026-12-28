import { shiftDay, isDate } from '../../shared/calendar.js'
import type { Reports } from '../../shared/model.js'
import { formatDate } from './ui.js'

type Props = { report: Reports; choose: (date: string) => void }

export function Week({ report, choose }: Props) {
  const end = report.daily.to
  // Every seven-day window ending at the selection fits the two months already loaded.
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(end, i - 6)).filter(isDate)
  const slotsByDate = days.map((date) => report.trend.filter((row) => row.date === date).length)
  return (
    <section className="week panel" aria-label="Seven days ending on the selected date">
      <div className="week-title">
        <h2>Recent days</h2>
        <span className="muted">
          {slotsByDate.reduce((a, b) => a + b, 0)} of {4 * days.length} slots logged
        </span>
      </div>
      <div className="week-days">
        {days.map((date, i) => {
          const weekday = formatDate(date, { weekday: 'short' })
          const label = weekday + ' ' + formatDate(date) + ' · ' + slotsByDate[i] + ' of 4 readings'
          return (
            <button
              key={date}
              aria-label={label}
              title={label}
              aria-current={date === end ? 'date' : undefined}
              onClick={() => choose(date)}
            >
              <span>{weekday}</span> <strong>{Number(date.slice(-2))}</strong>
              <span className="marks" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <i key={n} className={n <= (slotsByDate[i] ?? 0) ? 'filled' : ''} />
                ))}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
