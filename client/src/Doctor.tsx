import { useState } from 'react'
import { Search, ChevronRight, UsersRound, ShieldCheck, ChevronsUpDown } from 'lucide-react'
import type { User } from '../../shared/model.js'
import { Dialog } from './ui.js'

export type Patient = Pick<User, 'id' | 'name'>
export type Roster = { patients: Patient[] }

export function PatientPicker({
  patients,
  selected,
  choose,
}: {
  patients: Patient[]
  selected: Patient
  choose: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, filter] = useState('')
  const visible = patients.filter((person) =>
    person.name.toLowerCase().includes(query.toLowerCase().trim()),
  )
  function close() {
    setOpen(false)
    filter('')
  }
  return (
    <>
      <div className="care-context panel">
        <div className="care-title">
          <span className="roster-icon">
            <UsersRound size={21} />
          </span>
          <div>
            <p>Assigned patient</p>
            <strong>{selected.name}</strong>
          </div>
        </div>
        <span className="readonly">
          <ShieldCheck size={16} /> Read only
        </span>
        <button className="button secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          Switch patient <ChevronsUpDown size={16} />
        </button>
      </div>
      {open && (
        <Dialog title="Assigned patients" close={close} busy={false}>
          <div className="roster">
            <label className="roster-search">
              <Search size={18} />
              <input
                type="search"
                value={query}
                onChange={(e) => filter(e.target.value)}
                data-focus
                placeholder="Find a patient by name"
                aria-label="Find a patient"
              />
            </label>
            <div className="roster-results">
              {visible.map((person) => (
                <button
                  key={person.id}
                  aria-pressed={person.id === selected.id}
                  onClick={() => {
                    choose(person.id)
                    close()
                  }}
                >
                  <span className="avatar" aria-hidden>
                    {person.name[0]?.toUpperCase()}
                  </span>
                  <span>
                    {person.name}
                    <small>Patient · {person.id.slice(0, 8)}</small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
              {!visible.length && <p role="status">No assigned patients match that name.</p>}
            </div>
            <p className="muted">Only patients assigned to your account appear here.</p>
          </div>
        </Dialog>
      )}
    </>
  )
}
