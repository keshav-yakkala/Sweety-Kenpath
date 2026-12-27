import { useState } from 'react'
import { ChevronDown, ChartLine } from 'lucide-react'
import { slots, type Reports, type Summary, type ReadingInput } from '../../shared/model.js'
import { formatDate, formatPeriod } from './ui.js'

// Every calendar day gets a position. Empty days split the line instead of implying measurements.
export function series(range: Summary, rows: ReadingInput[], slot: string) {
  return Array.from({ length: Number(range.to.slice(-2)) }, (_, i) => {
    const date = range.from.slice(0, 8) + String(i + 1).padStart(2, '0')
    const day = rows.filter((r) => r.date === date && (!slot || r.slot === slot))
    const sum = day.reduce((total, r) => total + r.value, 0)
    return { date, value: day.length ? Math.round((sum * 10) / day.length) / 10 : null }
  })
}

function Plot({ points, average }: { points: ReturnType<typeof series>; average: boolean }) {
  const [active, setActive] = useState<number>()
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]))
  if (!values.length)
    return (
      <div className="chart-empty">
        <ChartLine size={30} />
        No readings to plot for this period.
      </div>
    )
  const low = Math.min(...values),
    high = Math.max(...values)
  const step = Math.max(5, Math.ceil((high - low + 4) / 15) * 5)
  const base = Math.floor((low - 2) / step) * step
  const x = (i: number) => (points.length === 1 ? 50 : (i * 100) / (points.length - 1))
  const y = (v: number) => 100 - ((v - base) * 100) / (step * 4)
  const lines: Array<Array<[number, number]>> = []
  points.forEach(({ value }, i) => {
    if (value === null) return
    if (points[i - 1]?.value == null) lines.push([])
    lines.at(-1)!.push([x(i), y(value)])
  })
  const index = active ?? points.length - 1
  const point = points[index]!
  const label =
    formatDate(point.date, { day: 'numeric', month: 'short' }) +
    ' · ' +
    (point.value === null ? 'No reading' : point.value.toFixed(average ? 1 : 0) + ' mg/dl')
  const ticks = Math.min(6, points.length)
  return (
    <div className="plot">
      {[0, 1, 2, 3, 4].map((i) => (
        <div className="grid-line" aria-hidden key={i} style={{ bottom: 25 * i + '%' }}>
          <span>{base + step * i}</span>
        </div>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#7960ec" stopOpacity=".21" />
            <stop offset="1" stopColor="#7960ec" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {lines.map((line, i) => {
          const vertices = line.map((pair) => pair.join(',')).join(' ')
          return (
            <g key={i}>
              <polygon
                points={`${line[0]![0]},100 ${vertices} ${line.at(-1)![0]},100`}
                fill="url(#wash)"
              />
              <polyline
                points={vertices}
                fill="none"
                stroke="#6852de"
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )
        })}
      </svg>
      {points.map(
        ({ date, value }, i) =>
          value !== null && (
            <span
              aria-hidden
              key={date}
              className={'dot' + (i === active ? ' active' : '')}
              style={{ left: x(i) + '%', top: y(value) + '%' }}
            />
          ),
      )}
      {Array.from({ length: ticks }, (_, i) => {
        const position = ticks === 1 ? 0 : Math.round((i * (points.length - 1)) / (ticks - 1))
        return (
          <span key={i} className="tick" aria-hidden style={{ left: x(position) + '%' }}>
            {position + 1}
          </span>
        )
      })}
      {active !== undefined && (
        <div className="guide" aria-hidden style={{ left: x(index) + '%' }}>
          <span
            style={{
              transform: `translateX(${x(index) < 25 ? '-15' : x(index) > 75 ? '-90' : '-50'}%)`,
            }}
          >
            {label}
          </span>
        </div>
      )}
      <input
        aria-label="Explore chart by day"
        type="range"
        min="1"
        max={points.length}
        value={index + 1}
        aria-valuetext={label}
        onFocus={() => setActive(index)}
        onBlur={() => setActive(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.currentTarget.blur()
          }
        }}
        onChange={(e) => setActive(Number(e.target.value) - 1)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const fraction = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
          setActive(Math.round(fraction * (points.length - 1)))
        }}
        onPointerLeave={(e) => {
          if (e.currentTarget !== document.activeElement) setActive(undefined)
        }}
      />
    </div>
  )
}

export function Trend({ report }: { report: Reports }) {
  const [previous, setPrevious] = useState(false)
  const [slot, setSlot] = useState('')
  const range = previous ? report.previousMonth : report.monthToDate
  return (
    <section className="panel chart" aria-labelledby="trend-title">
      <div className="panel-head">
        <h2 id="trend-title">Glucose trend</h2>
        <div className="select-wrap period-select">
          <select
            aria-label="Chart period"
            value={previous ? 'previous' : 'current'}
            onChange={(e) => setPrevious(e.target.value === 'previous')}
          >
            <option value="current">Month to date</option>
            <option value="previous">Previous month</option>
          </select>
          <ChevronDown size={14} />
        </div>
      </div>
      <div className="chart-meta">
        <div className="select-wrap series-select">
          <span aria-hidden />
          <select aria-label="Chart series" value={slot} onChange={(e) => setSlot(e.target.value)}>
            <option value="">Daily average</option>
            {slots.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <ChevronDown size={14} />
        </div>
        <span className="muted">{formatPeriod(range)} · mg/dl</span>
      </div>
      <Plot
        key={range.from + range.to + slot}
        points={series(range, report.trend, slot)}
        average={!slot}
      />
    </section>
  )
}
