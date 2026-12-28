// A month to tap days on: one of them or several, each with the half of the day it is for. The electrician's own bookings
// are marked on it, and so are the days a customer has asked for.

import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useState } from 'react'
import { dayTitle } from '../model/dates'
import { today as localToday } from '../model/ops'
import { HALF, type Half, monthsOn, type Suit, weeksOf } from '../model/suits'
import './days.css'
import { Seg } from './kit'

const NTH = ['First choice', 'Second choice', 'Third choice']
/** The month to begin at: this one, or the next where that has what is left of this one in its first week. */
const begin = (today: string) => {
  const next = monthsOn(today.slice(0, 7), 1)
  return weeksOf(next)[0].includes(today) ? next : today.slice(0, 7)
}
const few = (x: readonly string[]) => (x.length > 3 ? `${x.slice(0, 3).join(', ')} and ${x.length - 3} more` : x.join(', '))
const long = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export function DayPick(p: {
  label: string
  value: readonly Suit[]
  onChange: (v: Suit[]) => void
  /** The most that can be chosen. With only the one, choosing another takes its place. */
  most?: number
  /** Which comes first says which they would rather. */
  ranked?: boolean
  /** What there is on already, by the day. */
  busy?: ReadonlyMap<string, readonly string[]>
  /** Days that have been asked for. */
  asked?: readonly Suit[]
}) {
  const today = localToday()
  const most = p.most ?? 6
  const [month, setMonth] = useState(() => (p.value[0]?.day ?? p.asked?.find((s) => s.day >= today)?.day)?.slice(0, 7) ?? begin(today))
  const at = (day: string) => p.value.findIndex((s) => s.day === day)
  const tap = (day: string) => {
    if (at(day) >= 0) return p.onChange(p.value.filter((s) => s.day !== day))
    const one = { day, half: p.asked?.find((s) => s.day === day)?.half ?? (p.value.at(-1)?.half || '') }
    const all = most === 1 ? [one] : [...p.value, one].slice(-most)
    p.onChange(p.ranked ? all : all.sort((a, b) => a.day.localeCompare(b.day)))
  }
  const first = today.slice(0, 7)
  return (
    <div className="col gap8" role="group" aria-label={p.label}>
      <div className="label">{p.label}</div>
      <div className="dp">
        <div className="dp-head">
          <button type="button" className="icon-btn sm" disabled={month <= first} aria-label="The month before" onClick={() => setMonth(monthsOn(month, -1))}>
            <ChevronLeft size={18} />
          </button>
          <b aria-live="polite">{new Date(`${month}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b>
          <button type="button" className="icon-btn sm" disabled={month >= monthsOn(first, 18)} aria-label="The month after" onClick={() => setMonth(monthsOn(month, 1))}>
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="dp-grid">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <span key={d} className="dp-name">
              {d}
            </span>
          ))}
          {weeksOf(month)
            .flat()
            .map((day) => {
              const out = day.slice(0, 7) !== month
              // the ends of the months either side are there to be tapped as well, once they have not gone by
              if (out && day < today) return <span key={day} />
              const n = at(day)
              const on = p.busy?.get(day)?.length ?? 0
              const wants = p.asked?.some((s) => s.day === day)
              return (
                <button
                  key={day}
                  type="button"
                  className={`dp-day ${n >= 0 ? 'on' : ''} ${wants ? 'asked' : ''} ${day === today ? 'now' : ''} ${out ? 'out' : ''}`}
                  disabled={day < today}
                  aria-pressed={n >= 0}
                  aria-label={[long(day), wants && 'asked for', on > 0 && `${on} booked in`].filter(Boolean).join(', ')}
                  data-day={day}
                  onClick={() => tap(day)}
                >
                  {Number(day.slice(8))}
                  {n >= 0 && p.ranked && p.value.length > 1 && <sup>{n + 1}</sup>}
                  {on > 0 && <i className="dp-busy" />}
                </button>
              )
            })}
        </div>
      </div>
      {p.value.map((s, i) => (
        <div key={s.day} className="dp-row">
          <span className="grow" style={{ minWidth: 0 }}>
            <span className="small bold">{dayTitle(s.day, today)}</span>
            {p.ranked && p.value.length > 1 && <span className="tiny muted"> {NTH[i] ?? ''}</span>}
            {!!p.busy?.get(s.day)?.length && <span className="tiny muted two-lines">Already on: {few(p.busy.get(s.day)!)}</span>}
          </span>
          <Seg<Half> value={s.half} onChange={(half) => p.onChange(p.value.map((x) => (x === s ? { ...x, half } : x)))} options={(['', 'am', 'pm'] as const).map((v) => ({ value: v, label: HALF[v] }))} />
          <button type="button" className="icon-btn sm" aria-label={`Take off ${dayTitle(s.day, today)}`} onClick={() => p.onChange(p.value.filter((x) => x !== s))}>
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  )
}
