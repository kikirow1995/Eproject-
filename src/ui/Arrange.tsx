// What every long list has at the top of it, and how it is put under headings: a box to search it, which
// order it is in, what it is grouped by, and headings that fold away.

import { Check, ChevronDown, Search, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import './arrange.css'

export function FindBox({ value, onChange, placeholder, label, autoFocus, mark, go }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; autoFocus?: boolean; mark?: string; /** Enter opens the first that is found, and a phone's keyboard says so. */ go?: boolean }) {
  return (
    <label className="find-in">
      <Search size={16} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} enterKeyHint={go ? 'go' : 'search'} autoComplete="off" autoFocus={autoFocus} data-tour={mark} />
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

/** A heading with what is under it, which folds away with a tap. `folded`: it is folded to begin with. */
export function Under({ label, n, icon, extra, folded = false, children }: { label: string; n?: number; icon?: ReactNode; extra?: ReactNode; folded?: boolean; children: ReactNode }) {
  // until it has been pressed it goes by how far down the page it is, which changes as the list does
  const [pressed, setShut] = useState<boolean>()
  const shut = pressed ?? folded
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

/** How many of a long list are shown before the rest is asked for. */
const FIRST = 60

/**
 * So many of a long list at a time, so that hundreds of them do not hold a phone up, and what is after them can be got
 * to. (Never a list that scrolls by itself inside a dialog that scrolls: with a finger there is no getting past it.)
 * `every`: something that changes when the list is a different one. `asFar`: the place in the list of one that has to be
 * on the page wherever it is, because somebody is being taken to it.
 */
export function Some<T>({ rows, children, first = FIRST, every, asFar = -1 }: { rows: readonly T[]; children: (rows: readonly T[]) => ReactNode; first?: number; every?: string; asFar?: number }) {
  const [to, setTo] = useState(first)
  const list = `${first}:${every}`
  const [was, setWas] = useState(list)
  // put right before anything is drawn: a list that is a different one never has hundreds on the page first
  if (was !== list) {
    setWas(list)
    setTo(first)
  } else if (asFar >= to) setTo(asFar + 1)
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

/** How many lines there are on the page before the headings further down are folded. */
const LINES = 120

/**
 * A long list under its headings: so many of the headings at a time, and once there are a good many lines on the page
 * the headings after that are folded until they are pressed. Years of work under their months open as quickly as a
 * week of it, and every month is there to be seen.
 */
export function Heads<G extends { rows: readonly unknown[] }>({ groups, every, children }: { groups: readonly G[]; every?: string; children: (g: G, folded: boolean) => ReactNode }) {
  return (
    <Some rows={groups} every={every}>
      {(some) => {
        // somebody who has asked for more of the headings is shown more of what is under them as well
        const most = Math.max(LINES, some.length * 2)
        let lines = 0
        return some.map((g) => {
          const folded = lines >= most
          if (!folded) lines += Math.min(g.rows.length, FIRST)
          return children(g, folded)
        })
      }}
    </Some>
  )
}
