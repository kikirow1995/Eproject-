// What every long list has at the top of it, and how it is put under headings: a box to search it, which
// order it is in, what it is grouped by, and headings that fold away.

import { Check, ChevronDown, Search, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import './arrange.css'

export function FindBox({ value, onChange, placeholder, label, autoFocus, mark }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; autoFocus?: boolean; mark?: string }) {
  return (
    <label className="find-in">
      <Search size={16} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} enterKeyHint="search" autoComplete="off" autoFocus={autoFocus} data-tour={mark} />
      {value && (
        <button
          className="icon-btn sm"
          onClick={(e) => {
            e.preventDefault()
            onChange('')
          }}
          aria-label="Clear the search"
        >
          <X size={15} />
        </button>
      )}
    </label>
  )
}

/** A chooser with what it chooses written beside it, small enough for two to go side by side on a phone. */
export function Pick<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly { value: T; label: string }[] }) {
  // what is chosen is written out here, and the chooser itself lies over it unseen: an iPhone moves the whole
  // page in on one with writing smaller than it likes, and writing that size leaves no room for two on a phone
  return (
    <label className="arr-by">
      <span className="arr-by-in">
        <small>{label}</small>
        <b className="ellipsis">{options.find((o) => o.value === value)?.label}</b>
      </span>
      <ChevronDown size={14} />
      <select value={value} onChange={(e) => onChange(e.target.value as T)} aria-label={label}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Which of them to show: the ones there are none of are left out. */
export function Chips<T extends string>({ all, value, onChange, label }: { all: readonly { id: T; label: string; n: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  const shown = all.filter((c, i) => i === 0 || c.n > 0 || c.id === value)
  if (shown.length < 2) return null
  return (
    <div className="chip-row" role="group" aria-label={label}>
      {shown.map((c) => (
        <button key={c.id} className={`find-chip ${value === c.id ? 'on' : ''}`} aria-pressed={value === c.id} onClick={() => onChange(value === c.id ? all[0].id : c.id)}>
          {c.label} <b>{c.n}</b>
        </button>
      ))}
    </div>
  )
}

/** One thing that can be done, on a line of its own in a list of them (`do-list`). */
export function Do({ icon, children, small, onClick, bad, on, tour }: { icon: ReactNode; children: ReactNode; small?: ReactNode; onClick: () => void; bad?: boolean; on?: boolean; tour?: string }) {
  return (
    <button className={`do-item ${bad ? 'bad' : ''} ${on ? 'on' : ''}`} onClick={onClick} data-tour={tour}>
      {icon}
      <span>
        {children}
        {small && <small>{small}</small>}
      </span>
      {on && <Check size={18} />}
    </button>
  )
}

/** The same, for where something has got to: picked from a list. */
export function DoPick<T extends string>({ icon, label, say, value, onChange, options }: { icon: ReactNode; label: string; say?: string; value: T; onChange: (v: T) => void; options: readonly { value: T; label: string }[] }) {
  return (
    <label className="do-item">
      {icon}
      <span>{label}</span>
      <select value={value} aria-label={say ?? label} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** A heading with what is under it, which folds away with a tap. */
export function Under({ label, n, icon, extra, children }: { label: string; n?: number; icon?: ReactNode; extra?: ReactNode; children: ReactNode }) {
  const [shut, setShut] = useState(false)
  return (
    <section className="under">
      <div className="under-head">
        <button aria-expanded={!shut} onClick={() => setShut(!shut)}>
          <ChevronDown size={16} style={{ rotate: shut ? '-90deg' : undefined }} />
          {icon}
          <h3 className="two-lines">{label}</h3>
          {n !== undefined && <span className="under-n">{n}</span>}
        </button>
        {extra}
      </div>
      {!shut && children}
    </section>
  )
}

/**
 * So many of a long list at a time, so that hundreds of them do not hold a phone up, and what is after them can be got
 * to. (Never a list that scrolls by itself inside a dialog that scrolls: with a finger there is no getting past it.)
 * `every`: something that changes when the list is a different one.
 */
export function Some<T>({ rows, children, first = 60, every }: { rows: readonly T[]; children: (rows: readonly T[]) => ReactNode; first?: number; every?: string }) {
  const [to, setTo] = useState(first)
  useEffect(() => setTo(first), [every, first])
  // the last one is not worth a press of its own
  const n = rows.length === to + 1 ? to + 1 : to
  return (
    <>
      {children(rows.slice(0, n))}
      {rows.length > n && (
        <button className="btn sm ghost more-of" onClick={() => setTo(n + first * 2)}>
          Show {Math.min(rows.length - n, first * 2)} more of {rows.length}
        </button>
      )}
    </>
  )
}
