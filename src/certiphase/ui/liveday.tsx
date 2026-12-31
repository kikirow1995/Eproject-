// The boxes for a day.

import { type InputHTMLAttributes, useState } from 'react'
import { dayTyped, isDay } from '../model/when'
import type { Day } from '../model/types'

/**
 * A box for a day, which hands on a whole day or none. While one is being typed the year is not all there yet, and that is not taken for the day: at
 * one time it was, and visits and expenses could be saved for the year 27. `live`: it is acted on as it is picked, with no button after it, so that an
 * empty one, as it is while part of it is typed over, says nothing until whoever is typing has gone on to something else.
 */
export function DayBox({ value, set, live, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & { value: string; set: (v: string) => void; live?: boolean }) {
  const [text, setText] = useState(value)
  const [had, setHad] = useState(value)
  if (had !== value) {
    setHad(value)
    setText(value)
  }
  const type = (v: string) => {
    setText(v)
    if (v ? isDay(v) : !live) set(v)
  }
  const left = () => {
    if (text === value) return
    const day = dayTyped(text)
    // what is no day goes back to what it was
    setText(value)
    if (day || !text) set(day)
  }
  // with a last day to it, a browser takes no more than four figures for the year
  return <input className="cp-input" autoComplete="off" max="2199-12-31" {...rest} type="date" value={text} onChange={(e) => type(e.target.value)} onBlur={left} />
}

/** One that is acted on as it is picked. `must`: it cannot be left empty, and goes back to what it was. */
export const LiveDay = ({ id, value, save, must, max }: { id?: string; value: Day | null; save: (v: Day | null) => void; must?: boolean; max?: Day }) => <DayBox live id={id} {...(max ? { max } : {})} value={value ?? ''} set={(v) => (v || !must) && save(v || null)} />
