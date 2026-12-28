import { Week } from './Week.js'
import { MonthCards } from './Reports.js'
import { Trend } from './Trend.js'
import {
  ArrowDownRight,
  ArrowUpRight,
  Activity,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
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
  return (
    <section aria-label="Daily summary" className="hero">
      <div className="hero-copy">
        <div className="metric-title">
          <Activity size={19} /> Daily average
        </div>
        {daily.count ? (
          <p className="average">
            {daily.average?.toFixed(1)} <span>mg/dl</span>
          </p>
        ) : (
          <p className="fresh">No readings yet.</p>
        )}
        <dl className="hero-stats">
          <div>
            <dt>
              <ArrowUpRight size={16} />
              Highest
            </dt>
            <dd>
              {daily.highest ?? '—'} <span>mg/dl</span>
            </dd>
          </div>
          <div>
            <dt>
              <ArrowDownRight size={16} />
              Lowest
            </dt>
            <dd>
              {daily.lowest ?? '—'} <span>mg/dl</span>
            </dd>
          </div>
          <div>
            <dt>Readings</dt>
            <dd>
              {daily.count} <span>of 4</span>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
function Progress({ count }: { count: number }) {
  return (
    <span className="progress" aria-label={count + ' of 4 slots logged'}>
      <svg viewBox="0 0 32 32" width="31" height="31" aria-hidden>
        <circle cx="16" cy="16" r="12" fill="none" stroke="var(--line)" strokeWidth="4" />
        <circle
          cx="16"
          cy="16"
          r="12"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          pathLength="4"
          strokeDasharray={count + ' 4'}
          transform="rotate(-90 16 16)"
        />
      </svg>
      {count}/4 logged
    </span>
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

type ReportProps = { report: Reports; open?: (e: Editor) => void }

function DailyLog({ report: { daily }, open }: ReportProps) {
  return (
    <section className="panel log" aria-labelledby="log-heading">
      <div className="panel-head">
        <h2 id="log-heading">Daily log</h2>
        <Progress count={daily.count} />
      </div>
      {!daily.count && (
        <p className="empty-hint">
          {open
            ? 'Choose a time slot to log your first reading.'
            : 'No entries on this date. Select a different day.'}
        </p>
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
                  {open && <RowActions reading={reading} open={open} />}
                </>
              ) : open ? (
                <button
                  className="link add-slot"
                  aria-label={'Add ' + slot}
                  onClick={() => open({ action: 'add', slot, date: daily.from })}
                >
                  <Plus size={16} />
                  Add
                </button>
              ) : (
                <span className="not-logged">No entry</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function Overview({
  report,
  open,
  explore,
  choose,
}: ReportProps & { explore: () => void; choose: (date: string) => void }) {
  return (
    <>
      <div className="main-grid">
        <div className="day-stack">
          <Stats daily={report.daily} />
          <Week report={report} choose={choose} />
        </div>
        <DailyLog report={report} open={open} />
        <Trend report={report} choose={choose} />
        <MonthCards report={report} explore={explore} />
      </div>
    </>
  )
}
