// Boxes for test readings. A tester shows letters when it is off the end of its
// scale, and some readings cannot be taken at all, so a box takes those too —
// typed, or from the buttons that come up under it.

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IR_TOP, OPEN_OHMS, parseReading, readingText, type ReadingKind } from '../elec/bs7671'
import { dateTest, recordReading, type TestKey } from '../elec/readings'
import { fmtOhm } from '../ui/kit'
import { readOnly, useStore } from '../model/store'
import type { CircuitTest, ID, ReadingKey, ReadingMark } from '../model/types'

export type ReadingValue = number | ReadingMark | undefined

/** A limit on Zs. One set by an RCD runs to hundreds of ohms, where decimals mean nothing. */
export const limitOhm = (z: number | undefined) => fmtOhm(z, z !== undefined && z >= 100 ? 0 : 2)

export const setTest = (id: ID, fn: (t: CircuitTest) => void, key: string) =>
  useStore.getState().mutate((d) => {
    const c = d.circuits.find((x) => x.id === id)
    if (c) fn(c.test)
  }, `t${key}${id}`)

export const setReading = (id: ID, key: ReadingKey, v: ReadingValue) => useStore.getState().mutate((d) => recordReading(d, id, key, v), `t${key}${id}`)

export const setTick = (id: ID, key: Extract<TestKey, 'polarity' | 'rcdButton' | 'afddButton'>, v: boolean | undefined) => 
  setTest(
    id,
    (t) => {
      t[key] = v
      dateTest(t)
    },
    key,
  )

export interface Quick {
  label: string
  say: string
  value: number | ReadingMark
}

/** What can be put in a box in one tap, for each sort of reading. */
export function quickFor(kind: ReadingKind, marks = true): Quick[] {
  const top: Quick =
    kind === 'ir'
      ? { label: `>${IR_TOP}`, say: 'Over what the tester reads', value: IR_TOP }
      : kind === 'ms'
        ? { label: 'No trip', say: 'It did not trip', value: OPEN_OHMS + 1 }
        : { label: 'Open', say: 'Open circuit, over what the tester reads', value: OPEN_OHMS + 1 }
  return marks ? [top, { label: 'N/A', say: 'Not applicable', value: 'N/A' }, { label: 'LIM', say: 'Limitation: it could not be tested', value: 'LIM' }] : [top]
}

function QuickBar(props: { at: RefObject<HTMLInputElement | null>; quick: Quick[]; onPick: (v: number | ReadingMark) => void }) {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const place = () => {
      const box = props.at.current?.getBoundingClientRect()
      const el = bar.current
      if (!box || !el) return
      const vv = window.visualViewport
      // what the page has been fitted to, and not the keyboard of an app beside this one
      const less = document.documentElement.classList.contains('fit') || (vv?.scale ?? 1) > 1.05
      const bottom = vv && less ? vv.offsetTop + vv.height : window.innerHeight
      const h = el.offsetHeight
      // under the box, unless the keyboard or the edge of the screen is there
      el.style.top = `${box.bottom + 4 + h <= bottom ? box.bottom + 4 : box.top - 4 - h}px`
      el.style.left = `${Math.max(6, Math.min(box.left, document.documentElement.clientWidth - el.offsetWidth - 6))}px`
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    window.visualViewport?.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('resize', place)
    }
  }, [props.at])
  return createPortal(
    <div ref={bar} className="quick-bar" role="group" aria-label="Instead of a figure">
      {props.quick.map((q) => (
        <button
          key={q.label}
          tabIndex={-1}
          title={q.say}
          // the box keeps the cursor, and a phone its keyboard
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => props.onPick(q.value)}
        >
          {q.label}
        </button>
      ))}
    </div>,
    document.body,
  )
}

export function ReadingInput(props: {
  kind?: ReadingKind
  value: number | undefined
  mark?: ReadingMark
  onChange: (v: ReadingValue) => void
  label: string
  dp?: number
  placeholder?: string
  title?: string
  className?: string
  id?: string
  /** Whether N/A and LIM can be put here. */
  marks?: boolean
  /** The buttons are somewhere else on the screen. */
  plain?: boolean
  onEnter?: () => void
}) {
  const kind = props.kind ?? 'ohm'
  const shown = props.mark ?? readingText(kind, props.value, props.dp)
  const [text, setText] = useState(shown)
  const [on, setOn] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  /** What was last sent on from here: anything else in the record came from somewhere else. */
  const sent = useRef(shown)
  useEffect(() => {
    if (document.activeElement !== box.current || shown !== sent.current) setText(shown)
    sent.current = shown
  }, [shown])
  const send = (v: ReadingValue) => {
    sent.current = typeof v === 'string' ? v : readingText(kind, v, props.dp)
    props.onChange(v)
  }
  const odd = on && parseReading(kind, text) === null
  return (
    <>
      <input
        ref={box}
        id={props.id}
        className={`${props.className ?? ''} ${odd ? 'odd' : ''}`}
        inputMode="decimal"
        autoComplete="off"
        aria-label={props.label}
        title={props.title}
        value={text}
        placeholder={props.placeholder}
        onFocus={(e) => {
          setOn(true)
          e.target.select()
        }}
        onBlur={() => {
          setOn(false)
          setText(shown)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && props.onEnter) {
            e.preventDefault()
            props.onEnter()
          }
        }}
        onChange={(e) => {
          setText(e.target.value)
          const v = parseReading(kind, e.target.value)
          if (v === null || (typeof v === 'string' && props.marks === false)) return
          send(v)
        }}
      />
      {on && !props.plain && (
        <QuickBar
          at={box}
          quick={quickFor(kind, props.marks !== false)}
          onPick={(v) => {
            send(v)
            setText(typeof v === 'string' ? v : readingText(kind, v, props.dp))
          }}
        />
      )}
    </>
  )
}

/** A reading: a box to type it in — or, where nothing can be changed, the reading itself. */
export function Cell(props: {
  kind?: ReadingKind
  value: number | undefined
  mark?: ReadingMark
  onChange: (v: ReadingValue) => void
  label: string
  placeholder?: string
  state?: 'ok' | 'bad' | ''
  dp?: number
  title?: string
  marks?: boolean
  /** Only the expected figure carried over, not a reading. */
  expected?: boolean
}) {
  const ro = useStore(readOnly)
  const none = props.value === undefined && !props.mark
  const state = props.mark ? '' : none ? 'none' : props.expected ? 'exp' : props.state ?? ''
  if (ro)
    return (
      <span className={`cell-ro ${state}`} title={props.title}>
        {none ? '—' : props.mark ?? readingText(props.kind ?? 'ohm', props.value, props.dp)}
      </span>
    )
  return <ReadingInput {...props} title={props.expected ? 'Expected, not measured. Type over it with what you read.' : props.title} className={`cell ${state === 'none' ? '' : state}`} />
}

/** Said under a figure that nobody has measured. */
export const ExpectedTag = () => <span className="tiny exp-mark">expected</span>

export function Tick(props: { value: boolean | undefined; onChange: (v: boolean | undefined) => void; label: string }) {
  const ro = useStore(readOnly)
  const v = props.value
  return (
    <button
      className={`btn sm tick ${v === undefined ? '' : v ? 'ok' : 'bad'}`}
      aria-label={`${props.label}: ${v === undefined ? 'not recorded' : v ? 'satisfactory' : 'unsatisfactory'}`}
      disabled={ro}
      title={`${props.label}: ${v === undefined ? 'not recorded' : v ? 'satisfactory' : 'unsatisfactory'}`}
      onClick={() => props.onChange(v === undefined ? true : v ? false : undefined)}
    >
      {v === undefined ? '–' : v ? '✓' : '✗'}
    </button>
  )
}
