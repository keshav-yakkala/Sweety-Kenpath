import { ChartNoAxesCombined } from 'lucide-react'
import { Theme } from './Theme.js'
import { ReportsView } from './Reports.js'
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

type View = 'Overview' | 'Reports' | 'History'
const nav = [
  ['Overview', LayoutGrid],
  ['Reports', ChartNoAxesCombined],
  ['History', Clock],
] as const

export function Dashboard({
  user,
  today,
  logout,
}: {
  user: User
  today: string
  logout: () => void
}) {
  const [view, navigate] = useState<View>('Overview')
  const [date, setDate] = useState(today)
  const [editor, setEditor] = useState<Editor>()
  const [version, refresh] = useState(0)
  const [toast, setToast] = useState('')
  const { data, error, retry } = useResource<Reports>('/reports?date=' + date, version)
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2700)
    return () => clearTimeout(timer)
  }, [toast, version])
  function go(next: View) {
    navigate(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function choose(day: string) {
    setDate(day)
    go('Overview')
  }
  function saved(day: string, message: string) {
    setDate(day)
    setToast(message)
    setEditor(undefined)
    refresh((n) => n + 1)
    if (view !== 'Overview') go('Overview')
  }
  const first = user.name.split(/\s+/)[0]
  const nextSlot =
    slots.find((slot) => !data?.daily.readings.some((r) => r.slot === slot)) ?? slots[0]
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="sidebar">
        <Brand />
        <nav aria-label="Main">
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={view === name ? 'page' : undefined}
              onClick={() => go(name)}
            >
              <Icon size={19} />
              {name}
            </button>
          ))}
        </nav>
        <div className="side-landscape" aria-hidden="true" />
        <Theme />
        <Account user={user} logout={logout} />
      </header>
      <main id="main" className="dashboard">
        <div className="workspace">
          <div className="page-title">
            <h1>
              {view === 'Overview' ? (
                date === today ? (
                  <>
                    Hello, <em>{first}</em>
                  </>
                ) : (
                  'Daily overview'
                )
              ) : view === 'History' ? (
                'Reading history'
              ) : (
                'Your reports'
              )}
            </h1>
            {view !== 'History' && <DayPicker date={date} today={today} choose={setDate} />}
            <button
              className="button primary new"
              onClick={() => setEditor({ action: 'add', date, slot: nextSlot })}
            >
              <Plus size={19} />
              Add reading
            </button>
          </div>
          {view === 'History' ? (
            <History choose={choose} today={today} />
          ) : error ? (
            <ErrorState error={error} retry={retry} />
          ) : !data ? (
            <Loading />
          ) : view === 'Reports' ? (
            <ReportsView report={data} choose={choose} />
          ) : (
            <Overview report={data} open={setEditor} explore={() => go('Reports')} />
          )}
        </div>
      </main>
      {editor && (
        <ReadingDialog
          editor={editor}
          today={today}
          currentDay={data?.daily}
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
