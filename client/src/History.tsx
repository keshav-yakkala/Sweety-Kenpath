import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReadingPage } from '../../shared/model.js'
import { useResource } from './api.js'
import { ErrorState, Loading, SlotIcon, formatDate } from './ui.js'

export function History({ choose }: { choose: (date: string) => void }) {
  const [page, setPage] = useState(1)
  const { data, error, retry } = useResource<ReadingPage>('/readings?limit=12&page=' + page, 0)
  if (error) return <ErrorState error={error} retry={retry} />
  if (!data) return <Loading />
  const { total, limit, readings } = data
  const pages = Math.max(1, Math.ceil(total / limit))
  return (
    <section className="panel history" aria-label="Reading history">
      <div className="panel-head">
        <h2>
          {total} {total === 1 ? 'reading' : 'readings'}
        </h2>
        <span className="muted">Newest dates first</span>
      </div>
      {readings.length === 0 && (
        <p className="empty-hint">
          {total ? 'No more readings. Go back a page.' : 'Your saved readings will appear here.'}
        </p>
      )}
      <ul>
        {readings.map((r) => (
          <li key={r.id}>
            <button className="history-row" onClick={() => choose(r.date)}>
              <SlotIcon slot={r.slot} />
              <span className="history-date">{formatDate(r.date)}</span>
              <span>{r.slot}</span>
              <strong>
                {r.value} <span>mg/dl</span>
              </strong>
              <ChevronRight size={17} />
            </button>
          </li>
        ))}
      </ul>
      {total > 0 && (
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
  )
}
