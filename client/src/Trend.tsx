import { useId, useState } from 'react'
import { ChevronDown, ChartLine, ArrowUpRight } from 'lucide-react'
import { slots, type Reports } from '../../shared/model.js'
import { formatDate, formatPeriod } from './ui.js'
import { series } from './insights.js'

type Points = ReturnType<typeof series>
type XY = { x: number; y: number }

// Start a new path after a missing date. Each segment stays between its two observations.
function paths(points: (XY | null)[]) {
  const runs: XY[][] = []
  points.forEach((point, i) => {
    if (!point) return
    if (!points[i - 1]) runs.push([])
    runs.at(-1)!.push(point)
  })
  return runs.map((run) => {
    const start = run[0]!
    let line = `M${start.x} ${start.y}`
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1]!,
        b = run[i]!
      const middle = (a.x + b.x) / 2
      line += ` C${middle} ${a.y}, ${middle} ${b.y}, ${b.x} ${b.y}`
    }
    return { line, area: line + ` L${run.at(-1)!.x} 100 H${start.x} Z` }
  })
}

type Choose = { choose: (date: string) => void }
function Plot({
  current,
  prior,
  average,
  choose,
}: { current: Points; prior: Points; average: boolean } & Choose) {
  const gradient = useId()
  const [active, setActive] = useState<number>()
  const values = [...current, ...prior].flatMap((p) => (p.value === null ? [] : [p.value]))
  if (!values.length)
    return (
      <div className="chart-empty">
        <ChartLine size={30} />
        <strong>No readings to plot for this period.</strong>
        <span>Try another period or time slot.</span>
      </div>
    )

  const low = Math.min(...values),
    high = Math.max(...values)
  const step = Math.max(5, Math.ceil((high - low + 4) / 15) * 5)
  const base = Math.floor((low - 2) / step) * step
  const count = current.length
  const x = (i: number) => (count === 1 ? 50 : (i * 100) / (count - 1))
  const y = (v: number) => 100 - ((v - base) * 100) / (step * 4)
  const index = active ?? count - 1
  const label = [current, prior]
    .filter((points) => points.length)
    .map((points) => {
      const { date, value } = points[index]!
      return (
        formatDate(date, { day: 'numeric', month: 'short' }) +
        ' · ' +
        (value === null ? 'No reading' : value.toFixed(average ? 1 : 0) + ' mg/dl')
      )
    })
  const ticks = Math.min(6, count)
  return (
    <>
      <div className="plot">
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="grid-line" aria-hidden key={i} style={{ bottom: 25 * i + '%' }}>
            <span>{base + step * i}</span>
          </div>
        ))}
        {[prior, current].map((rows, layer) => {
          const points = rows.map(({ value }, i) =>
            value === null ? null : { x: x(i), y: y(value) },
          )
          return (
            <div className={layer === 0 ? 'trace prior' : 'trace'} key={layer} aria-hidden>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                {layer === 1 && (
                  <defs>
                    <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                      <stop stopColor="currentColor" stopOpacity=".27" />
                      <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
                    </linearGradient>
                  </defs>
                )}
                {paths(points).map(({ area, line }, i) => (
                  <g key={i}>
                    {layer === 1 && <path d={area} fill={`url(#${gradient})`} />}
                    <path
                      d={line}
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray={layer === 0 ? '5 5' : undefined}
                      strokeLinecap="round"
                      strokeWidth={layer === 0 ? 2 : 2.6}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                ))}
              </svg>
              {points.map(
                (p, i) =>
                  p && (
                    <span
                      className={'dot' + (i === index ? ' active' : '')}
                      style={{ left: p.x + '%', top: p.y + '%' }}
                      key={i}
                    />
                  ),
              )}
            </div>
          )
        })}
        {Array.from({ length: ticks }, (_, i) => {
          const position = ticks === 1 ? 0 : Math.round((i * (count - 1)) / (ticks - 1))
          return (
            <span key={i} className="tick" aria-hidden style={{ left: x(position) + '%' }}>
              {position + 1}
            </span>
          )
        })}
        {active !== undefined && (
          <div className="guide" aria-hidden style={{ left: x(index) + '%' }}>
            <span style={{ transform: `translateX(-${x(index)}%)` }}>{label.join('\n')}</span>
          </div>
        )}
        <input
          aria-label="Explore chart by day"
          type="range"
          min={1}
          max={count}
          value={index + 1}
          aria-valuetext={label.join(' / ')}
          onFocus={() => setActive(index)}
          aria-describedby="trend-help"
          onKeyDown={(e) => {
            if (e.key === 'Enter') choose(current[index]!.date)
            if (e.key === 'Escape') {
              setActive(undefined)
              e.currentTarget.blur()
            }
          }}
          onChange={(e) => setActive(Number(e.target.value) - 1)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            const fraction = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
            setActive(Math.round(fraction * (count - 1)))
          }}
        />
      </div>
      <div className="point-details">
        {[current, prior]
          .filter((p) => p.length)
          .map((points, i) => {
            const point = points[index]!
            return (
              <button
                key={point.date}
                className={i ? 'prior-day' : ''}
                onClick={() => choose(point.date)}
                aria-label={'Open daily log for ' + formatDate(point.date) + ' · ' + label[i]}
              >
                <span>{formatDate(point.date, { day: 'numeric', month: 'short' })}</span>
                <strong>
                  {point.value === null
                    ? 'No reading'
                    : point.value.toFixed(average ? 1 : 0) + ' mg/dl'}
                </strong>
                <ArrowUpRight size={15} aria-hidden />
              </button>
            )
          })}
        <span id="trend-help" className={prior.length ? 'sr-only' : 'muted'}>
          Use arrow keys to explore. Enter opens the day.
        </span>
      </div>
    </>
  )
}

export function Trend({
  report,
  expanded = false,
  choose,
}: { report: Reports; expanded?: boolean } & Choose) {
  const [period, setPeriod] = useState(expanded ? 'compare' : 'current')
  const [slot, setSlot] = useState('')
  const range = period === 'previous' ? report.previousMonth : report.monthToDate
  const rows = series(range, report.trend, slot)
  const prior =
    period === 'compare'
      ? series(report.previousMonth, report.trend, slot).slice(0, rows.length)
      : []
  const current = prior.length ? rows.slice(0, prior.length) : rows
  return (
    <section
      className={expanded ? 'panel chart expanded' : 'panel chart'}
      aria-labelledby="trend-title"
    >
      <div className="panel-head">
        <h2 id="trend-title">Glucose trend</h2>
        <div className="select-wrap period-select">
          <select
            aria-label="Chart period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="current">Month to date</option>
            <option value="previous">Previous month</option>
            <option value="compare">Compare days</option>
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
        {prior.length ? (
          <div className="chart-legend">
            <span>{formatDate(range.from, { month: 'short' })}</span>
            <span>{formatDate(report.previousMonth.from, { month: 'short' })}</span> mg/dl
          </div>
        ) : (
          <span className="muted">{formatPeriod(range)} · mg/dl</span>
        )}
      </div>
      <Plot
        key={range.from + range.to + period + slot}
        choose={choose}
        current={current}
        prior={prior}
        average={!slot}
      />
      {expanded && (
        <p className="muted">
          Hover, drag or use the arrow keys to explore each day. Gaps mean no reading was logged.
        </p>
      )}
    </section>
  )
}
