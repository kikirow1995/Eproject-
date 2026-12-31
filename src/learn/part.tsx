// What the things cut open are named with: a part and a line to it, and how far it is from here to there. The parts that a slide is about are
// lit, and the rest stand back.

import { createContext, useContext } from 'react'
import { Call } from './draw'

export const Lit = createContext<readonly string[] | undefined>(undefined)
/** The name of a part, with a line to it. */
export function Part({ name, x, y, to, at = 'middle', wide = 84 }: { name: string; x: number; y: number; to?: [number, number]; at?: 'start' | 'middle' | 'end'; wide?: number }) {
  const lit = useContext(Lit)
  const on = !!lit?.includes(name)
  return (
    <g opacity={lit && !on ? 0.45 : 1}>
      <Call x={x} y={y} to={to} at={at} wide={wide} on={on}>
        {name}
      </Call>
    </g>
  )
}
/** How far it is from here to there, with a word on it: over the middle of it, or starting at `x`. */
export function Dim({ a, b, text, side = 0, x }: { a: [number, number]; b: [number, number]; text: string; side?: number; x?: number }) {
  const [mx, my] = [x ?? (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const up = a[0] === b[0]
  return (
    <g>
      <path d={`M ${a[0]} ${a[1]} L ${b[0]} ${b[1]} ${up ? `M ${a[0] - 4} ${a[1]} h 8 M ${b[0] - 4} ${b[1]} h 8` : `M ${a[0]} ${a[1] - 4} v 8 M ${b[0]} ${b[1] - 4} v 8`}`} className="sh-line" strokeWidth={1.2} />
      <text x={up ? mx + (side || 6) : mx} y={up ? my + 4 : my + (side || -6)} textAnchor={up ? (side < 0 ? 'end' : 'start') : x === undefined ? 'middle' : 'start'} className="sh-num" style={{ fontSize: 10.5 }}>
        {text}
      </text>
    </g>
  )
}
/** Bare metal, on a dark page and on a light one. */
export const METAL = '#aeb7c2'
