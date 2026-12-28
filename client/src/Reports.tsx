import { useState } from 'react'
import { isDate } from '../../shared/calendar.js'
import { CalendarDays, ArrowUpRight, ChevronRight } from 'lucide-react'
import type { Reports, Summary } from '../../shared/model.js'
import { comparison, signed, dayOfMonth } from './insights.js'
import { SlotIcon, formatPeriod, formatDate } from './ui.js'
import { Export } from './Export.js'
import { Trend } from './Trend.js'

type Props = { report: Reports; choose: (day: string) => void; readOnly?: boolean }
export function MonthCards({
  report,
  explore,
  readOnly,
}: {
  report: Reports
  explore?: () => void
  readOnly?: boolean
}) {
  return (
    <section
      className={explore ? 'summaries panel compact-months' : 'summaries'}
      aria-label="Monthly reports"
    >
      <div className="panel-head">
        <h2>Monthly reports</h2>
        {explore && (
          <button className="link" onClick={explore}>
            Compare periods <ArrowUpRight size={17} />
          </button>
        )}
      </div>
      <div className="pair">
        {(
          [
            ['Month to date', report.monthToDate],
            ['Previous month', report.previousMonth],
          ] as const
        ).map(([label, s]) => (
          <article key={label} className={explore ? 'month' : 'panel month'}>
            <div className="panel-head">
              <div>
                <h3>{label}</h3>
                <p className="muted">{formatPeriod(s)}</p>
              </div>
              {explore || readOnly ? (
                <CalendarDays className="soft-icon" size={19} />
              ) : (
                <Export
                  query={`from=${s.from}&to=${s.to}`}
                  label={`Export ${formatDate(s.to, { month: 'short' })} CSV`}
                  disabled={!s.count}
                />
              )}
            </div>
            {s.count ? (
              <dl>
                {[s.average?.toFixed(1), s.highest, s.lowest, s.count].map((number, i) => (
                  <div key={i}>
                    <dt>{['Average', 'Highest', 'Lowest', 'Readings'][i]}</dt>
                    <dd>
                      {number}
                      {i < 3 && <span className="sr-only"> mg/dl</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="empty-hint">No readings for this period yet.</p>
            )}
            {s.count > 0 && (
              <div className="coverage" aria-hidden="true">
                {Array.from({ length: dayOfMonth(s.to) }, (_, i) => {
                  const total = report.trend.filter(
                    (r) =>
                      r.date.slice(0, 7) === s.from.slice(0, 7) && dayOfMonth(r.date) === i + 1,
                  ).length
                  return <i key={i} className={'level-' + total} />
                })}
              </div>
            )}
          </article>
        ))}
      </div>
      <p className="units">Glucose in mg/dl · Shading shows readings per day</p>
    </section>
  )
}
function short(date: string) {
  return formatDate(date, { month: 'short' })
}

function Compare({ report }: { report: Reports }) {
  const { length, current, previous, delta, bySlot } = comparison(report)
  return (
    <section aria-label="Matched comparison" className="panel compare">
      <div className="panel-head">
        <h2>Same days, two months</h2>
        <span className="tag">
          {length} {length === 1 ? 'day' : 'days'} each
        </span>
      </div>
      <div className="compare-grid">
        {[current, previous].map((p) => (
          <div key={p.from}>
            <span>{formatPeriod(p)}</span>
            <strong>
              {p.average?.toFixed(1) ?? '—'} <small>mg/dl</small>
            </strong>
            <p>
              {p.count} {p.count === 1 ? 'reading' : 'readings'} across {p.days}{' '}
              {p.days === 1 ? 'day' : 'days'}
            </p>
          </div>
        ))}
        <div>
          <span>Average change</span>
          <strong>
            {signed(delta)} <small>mg/dl</small>
          </strong>
          <p>
            {delta === null
              ? 'Both periods need readings'
              : short(current.to) + ' minus ' + short(previous.to)}
          </p>
        </div>
      </div>
      <p className="explain">
        Both windows start on day 1 and end on day {length}. Each reading counts once. Days without
        entries are skipped.
      </p>
      <table>
        <caption>
          Average by slot <span>mg/dl</span>
        </caption>
        <thead>
          <tr>
            <th>Time slot</th>
            <th>{short(current.to)}</th>
            <th>{short(previous.to)}</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {bySlot.map((row) => (
            <tr key={row.slot}>
              <th scope="row">
                <span>
                  <SlotIcon slot={row.slot} />
                  {row.slot}
                </span>
              </th>
              <td>{row.current.average?.toFixed(1) ?? '—'}</td>
              <td>{row.previous.average?.toFixed(1) ?? '—'}</td>
              <td>{signed(row.delta)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
export function Calendar({ report, choose }: Props) {
  const [previous, setPrevious] = useState(false)
  const period: Summary = previous ? report.previousMonth : report.monthToDate
  const offset = (new Date(period.from + 'T00:00:00Z').getUTCDay() + 6) % 7
  const days = Array.from(
    { length: dayOfMonth(period.to) },
    (_, i) => period.from.slice(0, 8) + String(i + 1).padStart(2, '0'),
  )
  const counts = days.map((date) => report.trend.filter((r) => r.date === date).length)
  return (
    <section className="panel month-calendar" aria-label="Reading calendar">
      <div className="panel-head">
        <h2>Reading calendar</h2>
      </div>
      <div className="month-tabs">
        {[report.monthToDate, report.previousMonth].map((range, i) => (
          <button
            key={range.from}
            aria-pressed={previous === Boolean(i)}
            disabled={!isDate(range.from)}
            onClick={() => setPrevious(Boolean(i))}
          >
            {formatDate(range.from, { month: 'short', year: 'numeric' })}
          </button>
        ))}
      </div>
      <p className="muted">
        {counts.filter((n) => n > 0).length} of {days.length} days logged · Select a day to open it
      </p>
      <div
        className="cal-grid"
        onKeyDown={(e) => {
          const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
          const i = buttons.indexOf(e.target as HTMLButtonElement)
          const next: Record<string, number> = {
            ArrowLeft: i - 1,
            ArrowRight: i + 1,
            ArrowUp: i - 7,
            ArrowDown: i + 7,
            Home: 0,
            End: buttons.length - 1,
          }
          if (i >= 0 && Object.hasOwn(next, e.key)) {
            e.preventDefault()
            buttons[Math.max(0, Math.min(buttons.length - 1, next[e.key]!))]?.focus()
          }
        }}
      >
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
          <span key={d}>{d}</span>
        ))}
        {days.map((date, i) => (
          <button
            key={date}
            style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
            className={'level-' + counts[i]}
            aria-current={date === report.daily.from ? 'date' : undefined}
            aria-label={`${formatDate(date)}, ${counts[i]} of 4 readings`}
            title={`${formatDate(date)} · ${counts[i]} of 4 readings`}
            onClick={() => choose(date)}
          >
            {i + 1}
            <span className="calendar-count" aria-hidden>
              {Array.from({ length: counts[i]! }, (_, j) => (
                <i key={j} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="legend">
        Readings per day{' '}
        {[0, 1, 2, 3, 4].map((n) => (
          <span key={n} className={'level-' + n}>
            {n}
          </span>
        ))}
      </div>
    </section>
  )
}

export function ReportsView({ report, choose, readOnly }: Props) {
  return (
    <>
      <MonthCards report={report} readOnly={readOnly} />
      <Trend report={report} choose={choose} expanded />
      <div className="insight-grid">
        <Compare report={report} />
        <Calendar key={report.daily.from} report={report} choose={choose} />
      </div>

      <button className="link back-day" onClick={() => choose(report.daily.from)}>
        View daily log for {formatDate(report.daily.from)}
        <ChevronRight size={16} />
      </button>
    </>
  )
}
