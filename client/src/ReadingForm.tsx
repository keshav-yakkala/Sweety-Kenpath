import { useState, type FormEvent } from 'react'
import {
  slots,
  validateReading,
  type Reading,
  type Reports,
  type Slot,
} from '../../shared/model.js'
import { ApiError, api, errorMessage } from './api.js'
import { Dialog, SlotIcon, formatDate } from './ui.js'

export type Editor =
  { action: 'add'; date: string; slot: Slot } | { action: 'edit' | 'delete'; reading: Reading }
type Props = {
  editor: Editor
  today: string
  currentDay?: Reports['daily']
  close: () => void
  onSaved: (date: string, message: string) => void
}

export function ReadingDialog({ editor, today, currentDay, close, onSaved }: Props) {
  const existing = editor.action === 'add' ? undefined : editor.reading
  const [date, setDate] = useState(editor.action === 'add' ? editor.date : editor.reading.date)
  const [slot, setSlot] = useState<Slot>(
    editor.action === 'add' ? editor.slot : editor.reading.slot,
  )
  const [raw, setRaw] = useState(existing?.value.toString() ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; field?: string }>()
  const isDelete = editor.action === 'delete'
  const title = isDelete ? 'Delete reading?' : existing ? 'Edit reading' : 'Add reading'
  const url = existing ? '/readings/' + existing.id : '/readings'
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(undefined)
    const value = raw.trim() === '' ? undefined : /^\d+$/.test(raw.trim()) ? Number(raw) : NaN
    const checked = validateReading({ date, slot, value }, today)
    if (!isDelete && 'error' in checked) {
      setError({ message: checked.error, field: checked.field })
      return
    }
    setBusy(true)
    try {
      if (isDelete) {
        await api(url, 'DELETE')
        onSaved(date, 'Reading deleted.')
      } else if ('data' in checked) {
        const result = await api<Reading>(url, existing ? 'PUT' : 'POST', checked.data)
        onSaved(result.date, existing ? 'Reading updated.' : 'Reading added.')
      }
    } catch (err) {
      setError({
        message: errorMessage(err),
        field: err instanceof ApiError ? err.field : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={title} close={close} busy={busy}>
      <form
        noValidate
        className="reading-form"
        onSubmit={submit}
        onChange={() => setError(undefined)}
      >
        {isDelete ? (
          <p>
            Remove the <strong>{slot}</strong> reading of <strong>{raw} mg/dl</strong> for{' '}
            {formatDate(date)}? This can’t be undone.
          </p>
        ) : (
          <>
            <label>
              Glucose value
              <span className="value-input">
                <input
                  data-focus
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  value={raw}
                  onChange={(e) => setRaw(e.target.value)}
                  placeholder="e.g. 105"
                  aria-label="Glucose value"
                  aria-describedby="value-note form-error"
                  aria-invalid={error?.field === 'value'}
                />
                <span>mg/dl</span>
              </span>
            </label>
            <p id="value-note">Enter a whole number from 40 to 600.</p>
            <label>
              Date
              <input
                type="date"
                required
                value={date}
                max={today}
                aria-invalid={error?.field === 'date'}
                aria-describedby="form-error"
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <fieldset aria-describedby="form-error">
              <legend>Time slot</legend>
              <div className="slot-options">
                {slots.map((option) => (
                  <label key={option}>
                    <input
                      type="radio"
                      name="slot"
                      checked={slot === option}
                      aria-invalid={error?.field === 'slot'}
                      onChange={() => setSlot(option)}
                    />
                    <SlotIcon slot={option} />
                    <span>{option}</span>
                    {date === currentDay?.from &&
                      currentDay.readings.some(
                        (r) => r.slot === option && r.id !== existing?.id,
                      ) && <span className="occupied" aria-hidden="true" title="Already logged" />}
                  </label>
                ))}
              </div>
            </fieldset>
            {date === currentDay?.from &&
              currentDay.readings.some((r) => r.id !== existing?.id) && (
                <p className="taken">
                  <span /> Already logged on this day
                </p>
              )}
          </>
        )}
        <div id="form-error">
          {error && (
            <p className="error" role="alert">
              {error.message}
            </p>
          )}
        </div>
        <div className="actions">
          <button
            type="button"
            className="button secondary"
            data-focus={isDelete ? '' : undefined}
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={'button ' + (isDelete ? 'danger' : 'primary')}
            disabled={busy}
          >
            {busy
              ? 'Please wait…'
              : isDelete
                ? 'Delete reading'
                : existing
                  ? 'Save changes'
                  : 'Save reading'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
