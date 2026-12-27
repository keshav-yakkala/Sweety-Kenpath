import {
  ArrowDownRight,
  ArrowUpRight,
  Activity,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { slots, type Reading, type Reports, type Summary } from '../../shared/model.js'
import { isDate, shiftDay } from '../../shared/calendar.js'
import { formatDate, SlotIcon } from './ui.js'
import type { Editor } from './ReadingForm.js'

type DateProps = { date: string; today: string; choose: (day: string) => void }
export function DayPicker({ date, today, choose }: DateProps) {
  return (
    <div className="date-control">
      <div className="date-switch">
        <button
          className="icon-button"
          aria-label="Previous day"
          disabled={date === '0001-01-01'}
          onClick={() => choose(shiftDay(date, -1))}
        >
          <ChevronLeft size={18} />
        </button>
        <label className="calendar">
          <CalendarDays size={16} />
          {formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          <input
            type="date"
            aria-label="Report date"
            value={date}
            min="0001-01-01"
            max={today}
            onChange={(e) => {
              const d = e.target.value
              if (isDate(d) && d <= today) choose(d)
            }}
          />
        </label>
        <button
          className="icon-button"
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => choose(shiftDay(date, 1))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <button
        type="button"
        className="button secondary today"
        disabled={date === today}
        onClick={() => choose(today)}
      >
        Today
      </button>
    </div>
  )
}

function Stats({ daily }: { daily: Summary }) {
  const cards = [
    { label: 'Daily average', value: daily.average?.toFixed(1), Icon: Activity, color: 'violet' },
    { label: 'Highest', value: daily.highest, Icon: ArrowUpRight, color: 'coral' },
    { label: 'Lowest', value: daily.lowest, Icon: ArrowDownRight, color: 'teal' },
    { label: 'Readings', value: daily.count, Icon: ClipboardList, color: 'blue' },
  ]
  return (
    <section aria-label="Daily summary" className="stats">
      {cards.map(({ label, value, Icon, color }) => (
        <div key={label} className={'panel metric ' + color}>
          <div className="metric-title">
            <span className="metric-icon">
              <Icon size={18} />
            </span>
            {label}
          </div>
          <p>
            {value ?? '—'}
            <span>{color === 'blue' ? 'of 4' : 'mg/dl'}</span>
          </p>
          {color === 'blue' && (
            <div aria-hidden className="segments">
              {slots.map((s, i) => (
                <span key={s} className={i < daily.count ? 'filled' : ''} />
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  )
}

export function RowActions({ reading, open }: { reading: Reading; open: (e: Editor) => void }) {
  return (
    <div className="row-actions">
      <button
        type="button"
        className="icon-button"
        aria-label={'Edit ' + reading.slot}
        title="Edit reading"
        onClick={() => open({ action: 'edit', reading })}
      >
        <Pencil size={16} />
      </button>
      <button
        type="button"
        className="icon-button remove"
        aria-label={'Delete ' + reading.slot}
        title="Delete reading"
        onClick={() => open({ action: 'delete', reading })}
      >
        <Trash2 size={16} />
      </button>
    </div>
  )
}

type ReportProps = { report: Reports; open: (e: Editor) => void }

function DailyLog({ report: { daily }, open }: ReportProps) {
  return (
    <section className="panel log" aria-labelledby="log-heading">
      <div className="panel-head">
        <h2 id="log-heading">Daily log</h2>
        <span className="muted">{formatDate(daily.from)}</span>
      </div>
      {!daily.count && (
        <p className="empty-hint">No readings yet. Pick a time slot to get started.</p>
      )}
      <ul>
        {slots.map((slot) => {
          const reading = daily.readings.find((r) => r.slot === slot)
          return (
            <li key={slot}>
              <SlotIcon slot={slot} />
              <span className="slot-name">{slot}</span>
              {reading ? (
                <>
                  <strong>
                    {reading.value} <span>mg/dl</span>
                  </strong>
                  <RowActions reading={reading} open={open} />
                </>
              ) : (
                <button
                  className="link add-slot"
                  aria-label={'Add ' + slot}
                  onClick={() => open({ action: 'add', slot, date: daily.from })}
                >
                  <Plus size={16} />
                  Add
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function formatPeriod({ from, to }: Summary) {
  if (from === to) return formatDate(to)
  return Number(from.slice(-2)) + ' – ' + formatDate(to)
}

function MonthlyReports({ report }: { report: Reports }) {
  return (
    <section className="panel months" aria-labelledby="months-heading">
      <div className="panel-head">
        <h2 id="months-heading">Monthly reports</h2>
        <span className="muted">Values in mg/dl</span>
      </div>
      <div className="month-head" aria-hidden="true">
        <span>Period</span>
        <span>Average</span>
        <span>Highest</span>
        <span>Lowest</span>
        <span>Readings</span>
      </div>
      {(
        [
          ['Month to date', report.monthToDate],
          ['Previous month', report.previousMonth],
        ] as const
      ).map(([name, summary]) => (
        <div className="month" key={name}>
          <div>
            <h3>{name}</h3>
            <span className="muted">{formatPeriod(summary)}</span>
          </div>
          {summary.count ? (
            <>
              {[summary.average?.toFixed(1), summary.highest, summary.lowest, summary.count].map(
                (v, i) => (
                  <div key={i} className="result">
                    <span>{['Average', 'Highest', 'Lowest', 'Readings'][i]}</span>
                    {v}
                  </div>
                ),
              )}
            </>
          ) : (
            <p className="empty-hint">No readings for this period yet.</p>
          )}
        </div>
      ))}
    </section>
  )
}

export function Overview({ report, open }: ReportProps) {
  return (
    <>
      <Stats daily={report.daily} />
      <div className="main-grid">
        <DailyLog report={report} open={open} />
      </div>
      <MonthlyReports report={report} />
    </>
  )
}
