import { Theme } from './Theme.js'
import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck, ArrowUpRight } from 'lucide-react'
import { api, errorMessage, type Session } from './api.js'
import { Brand } from './ui.js'

export function Auth({
  onSuccess,
  expired,
}: {
  onSuccess: (s: Session) => void
  expired: boolean
}) {
  const [register, setRegister] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(expired ? 'Your session expired. Please sign in again.' : '')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const session = await api<Session>(register ? '/auth/register' : '/auth/login', 'POST', data)
      onSuccess(session)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="auth-shell">
      <div className="auth-panel">
        <aside className="auth-art">
          <Brand />
          <div>
            <h2>
              One day <br />
              at a <em>time.</em>
            </h2>
            <p>
              Keep a personal record of your blood glucose, from your first reading to your monthly
              report.
            </p>
          </div>
        </aside>
        <div className="auth-right">
          <Theme />
          <Brand />
          <form
            key={String(register)}
            className="auth-form"
            onSubmit={submit}
            onChange={() => setError('')}
          >
            <div className="auth-kicker">
              <ShieldCheck size={16} /> Private journal
            </div>
            <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
            <p>
              {register
                ? 'Set up your personal glucose journal.'
                : 'Sign in to open your Sweety workspace.'}
            </p>
            {register && (
              <label>
                Name
                <input
                  name="name"
                  autoComplete="name"
                  maxLength={80}
                  placeholder="Your full name"
                  required
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>
            <div>
              <label htmlFor="password">Password</label>
              <div className="password-field">
                <input
                  id="password"
                  name="password"
                  type={reveal ? 'text' : 'password'}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  placeholder={register ? 'At least 8 characters' : 'Enter your password'}
                  required
                  aria-describedby={register ? 'pw-hint' : undefined}
                  minLength={register ? 8 : undefined}
                />
                <button
                  className="icon-button"
                  type="button"
                  aria-label={reveal ? 'Hide password' : 'Show password'}
                  onClick={() => setReveal((v) => !v)}
                >
                  {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {register && (
              <small id="pw-hint">Use at least 8 characters and no more than 72 bytes.</small>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button type="submit" className="button primary" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
              {register ? <ArrowUpRight size={18} /> : <ArrowRight size={18} />}
            </button>
            <div className="auth-switch">
              {register ? 'Already have an account?' : 'New to Sweety?'}{' '}
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => {
                  setRegister(!register)
                  setError('')
                  setReveal(false)
                }}
              >
                {register ? 'Sign in' : 'Create an account'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  )
}
