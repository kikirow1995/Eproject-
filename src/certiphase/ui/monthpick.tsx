// A month to pick days from: press the first, then the last.

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useChoices } from '../data/store'
import { daysOff } from '../model/holidays'
import type { Day } from '../model/types'
import { addMonths, firstOf, long, month, monthOf, today, weekday } from '../model/when'
import { cls } from './kit'

export interface Mark {
  /** Already has something on it. */
  look?: 'mine' | 'asked'
  /** How many of the others are off. */
  others?: number
  words?: string
}
export function MonthPick({ from, to, pick, marks, works = [1, 2, 3, 4, 5], shown, one }: { from: Day; to: Day; pick: (from: Day, to: Day) => void; marks?: (day: Day) => Mark | undefined; works?: number[]; /** Told which month is showing. */ shown?: (first: Day) => void; one?: boolean }) {
  const [on, setOn] = useState(firstOf(from || today()))
  // waiting for the second press
  const [half, setHalf] = useState(false)
  const choices = useChoices()
  const weeks = useMemo(() => monthOf(on), [on])
  const off = useMemo(() => daysOff(weeks[0][0], weeks.at(-1)![6], choices), [weeks, choices])
  const show = (n: number) => {
    const m = addMonths(on, n)
    setOn(m)
    shown?.(m)
  }
  const press = (d: Day) => {
    if (one) return pick(d, d)
    if (half && d >= from) {
      setHalf(false)
      return pick(from, d)
    }
    setHalf(true)
    pick(d, d)
  }
  return (
    <div className="cp-month">
      <div className="cp-month-head">
        <button type="button" className="cp-round" onClick={() => show(-1)} aria-label="Previous month">
          <ChevronLeft size={20} />
        </button>
        <b aria-live="polite">{month(on)}</b>
        <button type="button" className="cp-round" onClick={() => show(1)} aria-label="Next month">
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="cp-month-days" role="group" aria-label={month(on)}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} aria-hidden="true">
            {d}
          </span>
        ))}
        {weeks.flat().map((d) => {
          const m = marks?.(d)
          const shut = off.get(d)
          const words = [shut?.name, m?.words, m?.others ? `${m.others} other${m.others === 1 ? '' : 's'} on leave` : ''].filter(Boolean).join(', ')
          return (
            <button
              key={d}
              type="button"
              aria-pressed={d >= from && d <= to}
              aria-label={`${long(d)}${words ? `: ${words}` : ''}`}
              title={words || undefined}
              className={cls(d.slice(0, 7) !== on.slice(0, 7) && 'out', d === today() && 'now', (!works.includes(weekday(d)) || shut) && 'off', shut && 'shut', m?.look, d >= from && d <= to && 'in', d === from && 'cp-from', d === to && 'cp-to')}
              onClick={() => press(d)}
            >
              <i>{Number(d.slice(8))}</i>
              {!!m?.others && <em>{m.others}</em>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
export const Key = ({ children }: { children: ReactNode }) => <div className="cp-key">{children}</div>
