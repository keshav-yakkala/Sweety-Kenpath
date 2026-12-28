import type { Summary } from '../../shared/model.js'
import { useEffect, useRef, type ReactNode } from 'react'
import { Sunrise, Coffee, Soup, Moon, X, RefreshCw, CloudOff } from 'lucide-react'
import { slots, type Slot } from '../../shared/model.js'

export function Brand() {
  return (
    <div className="brand">
      <img src="/mark.svg" alt="" width="36" height="40" />
      Sweety
    </div>
  )
}
export function SlotIcon({ slot }: { slot: Slot }) {
  const icons = [Sunrise, Coffee, Soup, Moon] as const
  const index = slots.indexOf(slot)
  const Icon = icons[index]!
  return (
    <span className={'slot-icon slot-' + index}>
      <Icon size={20} aria-hidden />
    </span>
  )
}
export function formatDate(
  date: string,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
    new Date(date + 'T00:00:00Z'),
  )
}
export function Loading() {
  return (
    <div className="state" role="status">
      <span className="spinner" /> Loading…
    </div>
  )
}
export function ErrorState({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="state" role="alert">
      <CloudOff aria-hidden size={32} />
      <h2>Couldn’t load this view</h2>
      <p>{error}</p>
      <button className="button secondary" onClick={retry}>
        <RefreshCw size={16} />
        Try again
      </button>
    </div>
  )
}

export function Dialog({
  title,
  close,
  busy,
  children,
}: {
  title: string
  close: () => void
  busy: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    const trigger = document.activeElement
    el.showModal()
    el.querySelector<HTMLInputElement>('[data-focus]')?.focus()
    return () => {
      el.close()
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-heading"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="dialog-top">
        <h2 id="dialog-heading">{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close"
          disabled={busy}
          onClick={close}
        >
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function formatPeriod({ from, to }: Pick<Summary, 'from' | 'to'>) {
  if (from === to) return formatDate(to)
  return Number(from.slice(-2)) + ' – ' + formatDate(to)
}
