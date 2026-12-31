// A door or a window drawn flat, as model/doormarks.ts tells it: from above on the plan, and square on on its wall and in the menus.

import { doorFace, type FacePart, type Mark } from '../model/doormarks'
import { v } from '../geom/geom'
import { asStyle, STYLE } from '../model/openstyles'
import type { OpeningStyle, Vec2 } from '../model/types'
import './openings.css'

const through = (pts: Vec2[], shut?: boolean) => `M ${pts.map((q) => `${q.x} ${q.y}`).join(' L ')}${shut ? ' Z' : ''}`
/** A quarter of the way round a middle, whichever way is the short one. */
const quarter = ([a, b]: Vec2[], c: Vec2) => {
  const r = Math.hypot(a.x - c.x, a.y - c.y)
  return `M ${a.x} ${a.y} A ${r} ${r} 0 0 ${(a.x - c.x) * (b.y - c.y) - (a.y - c.y) * (b.x - c.x) > 0 ? 1 : 0} ${b.x} ${b.y}`
}

/** From above. What is of glass is drawn as every window is, and the rest as every door. */
export function PlanMarks({ marks, glazed, sel }: { marks: Mark[]; glazed: boolean; sel: boolean }) {
  const colour = { leaf: 'var(--plan-wall)', edge: glazed ? 'var(--blue)' : 'var(--muted)', way: 'var(--muted)', over: glazed ? 'var(--blue)' : 'var(--muted)' }
  const wide = { leaf: 2, edge: 1.3, way: 1.2, over: 1.2 }
  return marks.map(({ as, pts, shut, glass, round }, i) => (
    <path key={i} d={round ? quarter(pts, round) : through(pts, shut)} fill={glass ? 'var(--blue-soft)' : 'none'} stroke={sel ? 'var(--accent)' : colour[as]} strokeWidth={wide[as]} strokeDasharray={as === 'over' ? '5 4' : undefined} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  ))
}

/** Square on. `at` is where a place on it goes in the drawing. */
export function FaceMarks({ face, at }: { face: FacePart[]; at: (q: Vec2) => Vec2 }) {
  return face.map(({ as, pts, shut }, i) => <path key={i} d={through(pts.map(at), shut)} className={`face-${as}`} vectorEffect="non-scaling-stroke" />)
}

/** One that nobody has said the style of: a leaf with its handle, and a pane of glass with a bar each way. */
const PLAIN = {
  door: { width: 0.838, height: 1.981, sill: 0, face: [{ as: 'dark', pts: [v(0.3, 0.98), v(0.2, 0.98)] }] },
  window: { width: 1.2, height: 1.2, sill: 0, face: [{ as: 'glass', shut: true, pts: [v(-0.54, 0.06), v(0.54, 0.06), v(0.54, 1.14), v(-0.54, 1.14)] }, { as: 'line', pts: [v(0, 0.06), v(0, 1.14)] }, { as: 'line', pts: [v(-0.54, 0.6), v(0.54, 0.6)] }] },
} satisfies Record<'door' | 'window', { width: number; height: number; sill: number; face: FacePart[] }>

/** A picture of one of a style, or of a plain one, for choosing it by. */
export function StylePicture({ id, size = 40 }: { id: OpeningStyle | 'door' | 'window'; size?: number }) {
  const o = id === 'door' || id === 'window' ? PLAIN[id] : { id: '', kind: STYLE[id].of, x: 0, y: 0, angle: 0, ...asStyle(id), ...(id === 'sectional' ? { bars: 4 } : {}) }
  const span = Math.max(o.width, o.height) * 1.06
  const face = 'face' in o ? o.face : (doorFace(o, Infinity) ?? [])
  return (
    <svg width={size} height={size} viewBox={`${-span / 2} ${-span / 2} ${span} ${span}`} aria-hidden="true" className="style-picture">
      <rect x={-o.width / 2} y={-o.height / 2} width={o.width} height={o.height} className="face-frame" vectorEffect="non-scaling-stroke" />
      <FaceMarks face={face} at={(q) => ({ x: q.x, y: o.sill + o.height / 2 - q.y })} />
    </svg>
  )
}
