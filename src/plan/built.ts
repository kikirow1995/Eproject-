// The lines that pillars, beams, sections of a wall and open ceilings are drawn with on a plan, on the screen and on paper: what holds
// something up is solid, as the walls are, and what is overhead is only dashed.

import { fabricOf, STANDS_OUT } from '../model/fabric'
import type { Asset } from '../model/types'

export interface BuiltLine {
  /** `solid`: as the walls. `block`: what stands out of a wall. `face`: the front of it, in the colour of that. `over`: up over whatever is there. `mark`: a thin line that says what sort it is. */
  as: 'solid' | 'block' | 'face' | 'over' | 'mark'
  pts: [number, number][]
  open?: true
}
const box = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

/** Across it and from the back of it to the front, in metres from its middle: turned as it is, they are where it is. */
export function builtLines(a: Pick<Asset, 'lib' | 'w' | 'd' | 'frame'>): BuiltLine[] {
  const f = fabricOf(a)
  const [x, y] = [a.w / 2, a.d / 2]
  const all = box(-x, -y, x, y)
  if (!f) return []
  if (f.built === 'beam') return [{ as: 'over', pts: all }]
  if (f.built === 'open')
    return [{ as: 'over', pts: all }, ...Array.from({ length: Math.min(40, Math.max(0, Math.floor(a.w / 0.4))) }, (_, i, n = Math.floor(a.w / 0.4)): BuiltLine => ({ as: 'mark', open: true, pts: [[-x + (a.w * (i + 0.5)) / n, -y], [-x + (a.w * (i + 0.5)) / n, y]] }))]
  if (f.built === 'section') {
    const e = a.frame && a.frame < x - 0.01 ? a.frame : 0
    const out = a.d >= STANDS_OUT
    return [
      // over the top of a frame there is as much of it as at the sides, up where nobody walks into it
      ...(e ? [{ as: 'over' as const, pts: box(e - x, -y, x - e, y) }, { as: 'block' as const, pts: box(-x, -y, e - x, y) }, { as: 'block' as const, pts: box(x - e, -y, x, y) }] : out ? [{ as: 'block' as const, pts: all }] : []),
      ...(e ? [[-x, e - x], [x - e, x]] : [[-x, x]]).map(([p, q]): BuiltLine => ({ as: 'face', open: true, pts: [[p, y], [q, y]] })),
    ]
  }
  if (f.form === 'round') return [{ as: 'solid', pts: Array.from({ length: 32 }, (_, i) => [x * Math.cos((i * Math.PI) / 16), x * Math.sin((i * Math.PI) / 16)]) }]
  if (f.form === 'steel') {
    const [t, e] = [Math.max(0.01, a.w * 0.08), Math.max(0.012, a.d * 0.1)]
    return [{ as: 'solid', pts: [[-x, -y], [x, -y], [x, e - y], [t, e - y], [t, y - e], [x, y - e], [x, y], [-x, y], [-x, y - e], [-t, y - e], [-t, e - y], [-x, e - y]] }]
  }
  // sawn wood has a cross in it
  if (f.form === 'wood') return [{ as: 'block', pts: all }, { as: 'mark', open: true, pts: [[-x, -y], [x, y]] }, { as: 'mark', open: true, pts: [[-x, y], [x, -y]] }]
  return [{ as: 'solid', pts: all }]
}
