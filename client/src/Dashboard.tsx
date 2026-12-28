import { PatientPicker, type Roster } from './Doctor.js'
import { UsersRound } from 'lucide-react'
import { Theme } from './Theme.js'
import { ReportsView } from './Reports.js'
import { useEffect, useRef, useState } from 'react'
import {
  ChartNoAxesCombined,
  History as Clock,
  LayoutGrid,
  CheckCircle2,
  ChevronDown,
  LogOut,
  Plus,
} from 'lucide-react'
import { slots, type Reports, type User } from '../../shared/model.js'
import { api, errorMessage, useResource } from './api.js'
import { History } from './History.js'
import { Brand, Loading, ErrorState } from './ui.js'
import { DayPicker, Overview } from './Overview.js'
import { ReadingDialog, type Editor } from './ReadingForm.js'

function Account({ user, logout }: { user: User; logout: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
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
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api('/auth/logout', 'POST')
      logout()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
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
          <button disabled={busy} onClick={signOut}>
            <LogOut size={17} />
            {busy ? 'Signing out…' : 'Sign out'}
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

type Props = { user: User; today: string; logout: () => void }

function CareWorkspace(props: Props) {
  const [selected, select] = useState('')
  const [revision, refresh] = useState(0)
  // Refresh the roster as well as the active report so revocations clear both views.
  useEffect(() => {
    function update() {
      if (!document.hidden) refresh((n) => n + 1)
    }
    const timer = window.setInterval(update, 60000)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  const { data, error, retry } = useResource<Roster>('/doctor/patients', 0, revision)
  const current = data?.patients.find((person) => person.id === selected) ?? data?.patients[0]
  if (!current || !data)
    return (
      <>
        <header className="sidebar">
          <Brand />

          <Theme />
          <Account user={props.user} logout={props.logout} />
        </header>
        <main className="dashboard">
          <div className="workspace">
            <h1>Doctor workspace</h1>
            {error ? (
              <ErrorState error={error} retry={retry} />
            ) : !data ? (
              <Loading />
            ) : (
              <div className="panel state">
                <UsersRound size={36} />
                <h2>No assigned patients yet</h2>
                <p>Patient reports will appear here when your account receives an assignment.</p>
                <button className="button secondary" onClick={retry}>
                  Refresh patients
                </button>
              </div>
            )}
          </div>
        </main>
      </>
    )
  return (
    <Workspace
      key={current.id}
      revision={revision}
      {...props}
      care={{ patients: data.patients, selected: current, choose: select }}
    />
  )
}

export function Dashboard(props: Props) {
  return props.user.role === 'doctor' ? <CareWorkspace {...props} /> : <Workspace {...props} />
}

function Workspace({
  user,
  today,
  logout,
  care,
  revision = 0,
}: Props & { revision?: number; care?: Parameters<typeof PatientPicker>[0] }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [view, navigate] = useState<View>('Overview')
  const [date, setDate] = useState(today)
  const [editor, setEditor] = useState<Editor>()
  const [version, refresh] = useState(0)
  const [toast, setToast] = useState('')
  const base = care ? '/doctor/patients/' + care.selected.id : ''
  const { data, error, retry } = useResource<Reports>(
    view === 'History' ? null : base + '/reports?date=' + date,
    version,
    revision,
  )
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2700)
    return () => clearTimeout(timer)
  }, [toast, version])
  function go(next: View) {
    if (view !== next) requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
    navigate(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function choose(day: string) {
    setDate(day)
    go('Overview')
  }
  function saved(day: string, message: string) {
    if (view !== 'History' || editor?.action === 'add') setDate(day)
    setToast(message)
    setEditor(undefined)
    refresh((n) => n + 1)
    if (view !== 'Overview' && (view !== 'History' || editor?.action === 'add')) go('Overview')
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
        <p className="workspace-type">{care ? 'Doctor workspace' : 'Personal journal'}</p>
        <nav aria-label="Main">
          {nav
            .filter(([name]) => !care || name !== 'History')
            .map(([name, Icon]) => (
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

        <Theme />
        <Account user={user} logout={logout} />
      </header>
      <main id="main" tabIndex={-1} className="dashboard">
        <div className="workspace">
          {care && <PatientPicker {...care} />}
          <div className="page-title">
            <h1 ref={heading} tabIndex={-1}>
              {view === 'Overview' ? (
                care ? (
                  'Patient overview'
                ) : date === today ? (
                  <>
                    Hello, <em>{first}</em>
                  </>
                ) : (
                  'Daily overview'
                )
              ) : view === 'History' ? (
                'Reading history'
              ) : care ? (
                'Patient reports'
              ) : (
                'Your reports'
              )}
            </h1>
            {view !== 'History' && <DayPicker date={date} today={today} choose={setDate} />}
            {!care && (
              <button
                className="button primary new"
                onClick={() => setEditor({ action: 'add', date, slot: nextSlot })}
              >
                <Plus size={19} />
                Add reading
              </button>
            )}
          </div>
          <div className="view" key={view}>
            {view === 'History' ? (
              <History choose={choose} today={today} open={setEditor} version={version} />
            ) : error ? (
              <ErrorState error={error} retry={retry} />
            ) : !data ? (
              <Loading />
            ) : view === 'Reports' ? (
              <ReportsView report={data} choose={choose} readOnly={!!care} />
            ) : (
              <Overview
                report={data}
                choose={choose}
                open={care ? undefined : setEditor}
                explore={() => go('Reports')}
              />
            )}
          </div>
        </div>
      </main>
      {!care && editor && (
        <ReadingDialog
          editor={editor}
          today={today}
          checkSlots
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
