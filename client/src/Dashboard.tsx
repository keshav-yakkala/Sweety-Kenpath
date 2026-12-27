import { useEffect, useRef, useState } from 'react'
import { History as Clock, LayoutGrid, CheckCircle2, ChevronDown, LogOut, Plus } from 'lucide-react'
import { slots, type Reports, type User } from '../../shared/model.js'
import { api, errorMessage, useResource } from './api.js'
import { History } from './History.js'
import { Brand, Loading, ErrorState } from './ui.js'
import { DayPicker, Overview } from './Overview.js'
import { ReadingDialog, type Editor } from './ReadingForm.js'

function Account({ user, logout }: { user: User; logout: () => void }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const menu = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (!menu.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase()
  async function signOut() {
    try {
      await api('/auth/logout', 'POST')
      logout()
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  return (
    <div
      ref={menu}
      className="account"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button ref={toggle} className="profile" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">
          {initials}
        </span>
        <span className="name">{user.name}</span>
        <span className="sr-only"> account</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="account-popup panel">
          <strong>{user.name}</strong>
          <p>{user.email}</p>
          <button onClick={signOut}>
            <LogOut size={17} />
            Sign out
          </button>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function Dashboard({
  user,
  today,
  logout,
}: {
  user: User
  today: string
  logout: () => void
}) {
  const [history, showHistory] = useState(false)
  const [date, setDate] = useState(today)
  const [editor, setEditor] = useState<Editor>()
  const [version, refresh] = useState(0)
  const [toast, setToast] = useState('')
  const { data, error, retry } = useResource<Reports>('/reports?date=' + date, version)
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(timer)
  }, [toast, version])
  function saved(day: string, message: string) {
    showHistory(false)
    setDate(day)
    setToast(message)
    setEditor(undefined)
    refresh((n) => n + 1)
  }
  const nextSlot =
    slots.find((slot) => !data?.daily.readings.some((r) => r.slot === slot)) ?? slots[0]
  return (
    <>
      <header>
        <div className="container topbar">
          <Brand />
          <nav aria-label="Main">
            <button aria-current={!history ? 'page' : undefined} onClick={() => showHistory(false)}>
              <LayoutGrid size={17} />
              Overview
            </button>
            <button aria-current={history ? 'page' : undefined} onClick={() => showHistory(true)}>
              <Clock size={17} />
              History
            </button>
          </nav>
          <Account user={user} logout={logout} />
        </div>
      </header>
      <main className="container dashboard">
        <div className="page-title">
          <h1>{history ? 'Reading history' : 'Glucose overview'}</h1>
          {!history && <DayPicker date={date} today={today} choose={setDate} />}
          <button
            className="button primary new"
            onClick={() => setEditor({ action: 'add', date, slot: nextSlot })}
          >
            <Plus size={19} />
            Add reading
          </button>
        </div>
        {history ? (
          <History
            today={today}
            choose={(day) => {
              setDate(day)
              showHistory(false)
            }}
          />
        ) : error ? (
          <ErrorState error={error} retry={retry} />
        ) : data ? (
          <Overview report={data} open={setEditor} />
        ) : (
          <Loading />
        )}
        <footer>Dates follow India Standard Time (IST).</footer>
      </main>
      {editor && (
        <ReadingDialog
          editor={editor}
          today={today}
          onSaved={saved}
          close={() => setEditor(undefined)}
        />
      )}
      <div role="status" className={toast ? 'toast' : ''}>
        {toast && (
          <>
            <CheckCircle2 size={18} />
            {toast}
          </>
        )}
      </div>
    </>
  )
}
