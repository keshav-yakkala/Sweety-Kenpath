import { RowActions } from './Overview.js'
import type { Editor } from './ReadingForm.js'
import { useEffect, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, Search, SearchX, RotateCcw } from 'lucide-react'
import { slots, type ReadingPage } from '../../shared/model.js'
import { monthStart, shiftDay } from '../../shared/calendar.js'
import { useResource } from './api.js'
import { ErrorState, Loading, SlotIcon, formatDate } from './ui.js'
import { Export } from './Export.js'

const blank = { q: '', slot: '', from: '', to: '' }
type Filters = typeof blank

export function History({
  choose,
  today,
  open,
  version,
}: {
  choose: (day: string) => void
  today: string
  open: (editor: Editor) => void
  version: number
}) {
  const [page, setPage] = useState(1)
  const [draft, edit] = useState(blank)
  const [query, setQuery] = useState('')
  const [warning, warn] = useState('')
  const { data, error, retry } = useResource<ReadingPage>(
    `/readings?limit=12&page=${page}&${query}`,
    version,
  )
  function apply(filters: Filters) {
    if (filters.from && filters.to && filters.from > filters.to) {
      warn('Start date must be on or before end date.')
      return
    }
    if (filters.to > today || filters.from > today) {
      warn('Date cannot be in the future.')
      return
    }
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters))
      if (value.trim()) params.set(key, value.trim())
    setPage(1)
    edit(filters)
    warn('')
    setQuery(params.toString())
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    apply(draft)
  }
  const active = new URLSearchParams(query)
  const pending = Object.entries(draft).some(([k, v]) => v.trim() !== (active.get(k) ?? ''))
  const lastMonth = shiftDay(monthStart(today), -1)
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 0
  useEffect(() => {
    if (pages && page > pages) setPage(pages)
  }, [pages, page])
  return (
    <>
      <form className="panel filters" noValidate onSubmit={submit} onChange={() => warn('')}>
        <label className="search">
          Search
          <span>
            <Search size={17} />
            <input
              type="search"
              placeholder="Value, date or time slot"
              maxLength={60}
              value={draft.q}
              onChange={(e) => edit({ ...draft, q: e.target.value })}
            />
          </span>
        </label>
        <label>
          Time slot
          <select value={draft.slot} onChange={(e) => edit({ ...draft, slot: e.target.value })}>
            <option value="">All slots</option>
            {slots.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={draft.from}
            max={today}
            onChange={(e) => edit({ ...draft, from: e.target.value })}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={draft.to}
            max={today}
            onChange={(e) => edit({ ...draft, to: e.target.value })}
          />
        </label>
        <button type="submit" className="button primary">
          Apply filters
        </button>
        <div className="presets">
          <button
            type="button"
            className="pill"
            onClick={() => apply({ ...draft, from: shiftDay(today, -6), to: today })}
          >
            Last 7 days
          </button>
          <button
            type="button"
            className="pill"
            onClick={() => apply({ ...draft, from: monthStart(today), to: today })}
          >
            This month
          </button>
          <button
            type="button"
            className="pill"
            onClick={() => apply({ ...draft, from: monthStart(lastMonth), to: lastMonth })}
          >
            Last month
          </button>
          <button type="button" className="link" onClick={() => apply(blank)}>
            <RotateCcw size={15} /> Reset
          </button>
          {pending && !warning && (
            <p className="pending" role="status">
              Apply changes to update results and exports.
            </p>
          )}
          {warning && (
            <span className="error" role="alert">
              {warning}
            </span>
          )}
        </div>
      </form>
      {error ? (
        <ErrorState error={error} retry={retry} />
      ) : !data ? (
        <Loading />
      ) : (
        <section className="panel history" aria-label="Reading history">
          <div className="panel-head">
            <div>
              <h2>
                {data.total} {data.total === 1 ? 'reading' : 'readings'}
              </h2>
              <p className="muted">
                {query
                  ? Array.from(active.entries(), ([k, v]) =>
                      k === 'q' ? '“' + v + '”' : k === 'slot' ? v : k + ' ' + formatDate(v),
                    ).join(' · ')
                  : 'All dates · Newest first'}
              </p>
            </div>
            <Export query={query} disabled={!data.total} />
          </div>
          {!data.readings.length && (
            <div className="state">
              <SearchX size={30} />
              {query
                ? 'No matching readings. Try a wider date range.'
                : 'Your saved readings will appear here.'}
              {query && (
                <button className="link" onClick={() => apply(blank)}>
                  Clear filters
                </button>
              )}
            </div>
          )}
          <div className="column-labels" aria-hidden>
            <span>Date</span>
            <span>Time slot</span>
            <span>Glucose</span>
            <span>Actions</span>
          </div>
          <ul>
            {data.readings.map((r) => (
              <li key={r.id}>
                <button className="history-row" onClick={() => choose(r.date)}>
                  <SlotIcon slot={r.slot} />
                  <span className="history-date">
                    {formatDate(r.date)} <small>{formatDate(r.date, { weekday: 'short' })}</small>
                  </span>
                  <span>{r.slot}</span>
                  <strong>
                    {r.value} <span>mg/dl</span>
                  </strong>
                  <ChevronRight size={17} />
                </button>
                <RowActions reading={r} open={open} />
              </li>
            ))}
          </ul>
          {data.total > 0 && (
            <div className="pagination">
              <button
                className="button secondary"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <span aria-live="polite">
                Page {page} of {pages}
              </span>
              <button
                className="button secondary"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </section>
      )}
    </>
  )
}
