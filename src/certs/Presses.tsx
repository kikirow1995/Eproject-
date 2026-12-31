// A few answers beside each other, each of them one press. Tab goes to the row as a whole, to the answer that is chosen or to
// the first, and the arrows go along it, so that somebody at a keyboard gets down a long list with one press of Tab an item.

import { memo, useState, type KeyboardEvent } from 'react'
import './certs.css'
import './editor.css'
import { useOneOff } from './once'

export interface PressesProps {
  options: readonly string[]
  /** What is chosen: one of them, or several. */
  on: string | readonly string[]
  onPick: (o: string) => void
  /** The class of an answer once it is chosen: see `toneOf`. */
  tone: (o: string) => string
  /** What it is that is being answered, in words, or the id of what says so. */
  label?: string
  by?: string
  className?: string
  /** Only to be read. Inside a part that is shut as a whole there is no need to say so. */
  locked?: boolean
}

/** A tick or a cross by itself is drawn far smaller than a letter of the same size, so it has a size of its own. */
const MARK = /^[✓✗]$/

/** Along the row with the arrows, and round again from the end. */
export function along(e: KeyboardEvent<HTMLElement>): void {
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!step) return
  const all = [...e.currentTarget.querySelectorAll('button')]
  const i = all.indexOf(e.target as HTMLButtonElement)
  if (i < 0) return
  e.preventDefault()
  all[(i + step + all.length) % all.length].focus()
}

/** A letter is an answer for whoever came to the row by the keyboard. After a press with the mouse it is the first of the words to go with that answer: a cross and then "No charge" does not come to N/A. */
export const takesLetters = (on: Element): boolean => on.getAttribute('aria-pressed') !== 'true' || !on.hasAttribute('data-hand')

export const Presses = memo(function Presses({ options, on, onPick, tone, label, by, className = '', locked }: PressesProps) {
  const [at, setAt] = useState<number>()
  const once = useOneOff()
  const is = (o: string) => (typeof on === 'string' ? on === o : on.includes(o))
  const stop = at ?? Math.max(0, options.findIndex(is))
  return (
    <div className={`outcomes ${className}`} role="group" aria-label={label} aria-labelledby={by} onKeyDown={along} onBlur={(e) => (e.target.removeAttribute('data-hand'), !e.currentTarget.contains(e.relatedTarget) && setAt(undefined))}>
      {options.map((o, i) => (
        <button key={o} type="button" disabled={locked} className={`${MARK.test(o) ? 'cx-glyph' : ''} ${is(o) ? `on ${tone(o)}` : ''}`} aria-pressed={is(o)} tabIndex={i === stop ? 0 : -1} onFocus={() => setAt(i)} onClick={(e) => (e.currentTarget.toggleAttribute('data-hand', e.detail > 0), once(e.timeStamp, o) && onPick(o))}>
          {o}
        </button>
      ))}
    </div>
  )
})
