import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/manrope'
import './style.css'
import { api, errorMessage, type Session } from './api.js'
import { Auth } from './Auth.js'
import { Dashboard } from './Dashboard.js'
import { Loading, ErrorState } from './ui.js'

function App() {
  const [session, setSession] = useState<Session>()
  const [expired, setExpired] = useState(false)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    api<Session>('/auth/me', 'GET', undefined, controller.signal).then(
      (s) => {
        if (!controller.signal.aborted) setSession(s)
      },
      (e) => {
        if (!controller.signal.aborted) setError(errorMessage(e))
      },
    )
    return () => controller.abort()
  }, [attempt])
  useEffect(() => {
    function expire() {
      setSession((s) => s && { ...s, user: null })
      setExpired(true)
    }
    function sync(e: StorageEvent) {
      if (e.key === 'sweety-session') window.location.reload()
    }
    window.addEventListener('session-expired', expire)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('session-expired', expire)
      window.removeEventListener('storage', sync)
    }
  }, [])
  useEffect(() => {
    if (!session?.user) return
    const controller = new AbortController()
    let pending = false
    async function revalidate() {
      if (pending || controller.signal.aborted || document.hidden) return
      pending = true
      try {
        const next = await api<Session>('/auth/me', 'GET', undefined, controller.signal)
        if (!controller.signal.aborted) {
          setSession(next)
          if (!next.user) setExpired(true)
        }
      } catch {
        /* Network failures do not invalidate the current session. */
      } finally {
        pending = false
      }
    }
    const timer = setInterval(revalidate, 60000)
    document.addEventListener('visibilitychange', revalidate)
    window.addEventListener('pageshow', revalidate)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', revalidate)
      window.removeEventListener('pageshow', revalidate)
      controller.abort()
    }
  }, [session?.user?.id])
  function change(next: Session) {
    setSession(next)
    setExpired(false)
    // Announce a session change to other tabs without persisting any user data.
    try {
      localStorage.setItem('sweety-session', String(Date.now()))
    } catch {
      /* Private browsing */
    }
  }
  if (error)
    return (
      <ErrorState
        error={error}
        retry={() => {
          setError('')
          retry((n) => n + 1)
        }}
      />
    )
  if (!session) return <Loading />
  return session.user ? (
    <Dashboard
      key={session.user.id + session.user.role}
      user={session.user}
      today={session.today}
      logout={() => change({ ...session, user: null })}
    />
  ) : (
    <Auth expired={expired} onSuccess={change} />
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
