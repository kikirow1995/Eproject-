// Boxes for typing a size. They are in metres, but a tape and a drawing are as
// often read in millimetres: a number too big to be metres is taken as those.

import { useRef, useState, type ReactNode } from 'react'
import { Field, NumInput } from './kit'

/** Bigger than any door, window or ceiling height in metres. */
export const BIG = 20
/** The same for how high something is fixed, which can be on a mast or the roof of a warehouse. */
export const BIG_UP = 40
/** The same for the length of a wall or the size of a room. */
export const BIG_WALL = 300

/** What was typed, in metres. */
export const asMetres = (n: number, big = BIG): number => (Math.abs(n) > big ? n / 1000 : n)

interface SizeProps {
  value: number | undefined
  /** `visit` counts the times the box has been gone into: what is typed in one visit is one change. */
  onChange: (metres: number, visit: number) => void
  /** Numbers over this are millimetres. */
  big?: number
  min?: number
  dp?: number
  title?: string
  className?: string
  placeholder?: string
}

function useSize({ value, onChange, big = BIG, min, dp = 3 }: SizeProps) {
  const visit = useRef(0)
  const [read, setRead] = useState<number>()
  return {
    /** The size in metres, said back while millimetres are being typed. */
    read,
    on: {
      onFocus: () => {
        visit.current++
        setRead(undefined)
      },
      onBlur: () => setRead(undefined),
    },
    input: {
      value,
      dp,
      allowEmpty: false,
      onChange: (n: number | undefined) => {
        if (n === undefined) return
        const m = asMetres(n, big)
        setRead(m !== n ? m : undefined)
        if (min === undefined || m >= min) onChange(m, visit.current)
      },
    },
  }
}

/** A size on its own, for a tight row. */
export function SizeInput(props: SizeProps) {
  const s = useSize(props)
  return (
    <span className="size-in" {...s.on}>
      <NumInput {...s.input} className={props.className} title={props.title} placeholder={props.placeholder} />
      {s.read !== undefined && <span className="size-read">{Number(s.read.toFixed(3))} m</span>}
    </span>
  )
}

/** A size with its label. */
export function Size(props: SizeProps & { label: ReactNode; hint?: ReactNode }) {
  const s = useSize(props)
  return (
    <div {...s.on} style={{ minWidth: 0 }}>
      <Field label={props.label} hint={s.read !== undefined ? `= ${Number(s.read.toFixed(3))} m` : props.hint}>
        <div className="with-unit">
          <NumInput {...s.input} title={props.title} placeholder={props.placeholder} />
          <span className="unit">m</span>
        </div>
      </Field>
    </div>
  )
}

/** An angle, in degrees. */
export function Turn(props: { value: number; onChange: (degrees: number, visit: number) => void }) {
  const visit = useRef(0)
  return (
    <div className="with-unit turn-in" onFocus={() => void visit.current++}>
      <NumInput className="input" value={props.value} dp={1} allowEmpty={false} onChange={(n) => n !== undefined && props.onChange(n, visit.current)} title="Degrees, clockwise" />
      <span className="unit">°</span>
    </div>
  )
}
