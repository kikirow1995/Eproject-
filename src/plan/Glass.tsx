// Walls of glass on the plan: drawn as a window is, but all the way along and round the corners.

import { memo } from 'react'
import { slopeBreaks } from '../geom/attic'
import { v, type WallSeg } from '../geom/geom'
import { glassRuns, overheadOf, type Glazed } from '../geom/glass'
import { POST } from '../geom/oneroof'
import type { Building, Level } from '../model/types'
import './glass.css'

export const GlassWalls = memo(function GlassWalls({ walls, k }: { walls: WallSeg[]; k: number }) {
  if (!walls.some((w) => w.make)) return null
  const px = (n: number) => n / k
  return (
    <g fill="none" strokeLinejoin="miter" strokeLinecap="butt">
      {glassRuns(walls).map(({ pts, t, closed }, i) => {
        const d = `M ${pts.map((q) => `${q.x} ${q.y}`).join(' L ')}${closed ? ' Z' : ''}`
        const wide = Math.max(t, px(5))
        return (
          <g key={i}>
            <path d={d} stroke="var(--blue)" strokeWidth={wide} />
            <path d={d} stroke="var(--plan-bg)" strokeWidth={wide - px(2.6)} />
            <path d={d} stroke="var(--blue-soft)" strokeWidth={wide - px(2.6)} />
            <path d={d} stroke="var(--blue)" strokeWidth={px(1.2)} />
          </g>
        )
      })}
    </g>
  )
})

/** The posts that a porch or a carport stands on, and the lantern in a flat roof. */
export const Overhead = memo(function Overhead({ building, level }: { building: Building; level: Level }) {
  const over = overheadOf(building, level)
  if (!over) return null
  const h = POST / 2
  return (
    <g pointerEvents="none">
      {over.lines.map((pts, i) => (
        <path key={i} d={`M ${pts.map((q) => `${q.x} ${q.y}`).join(' L ')} Z`} fill="var(--blue-soft)" stroke="var(--blue)" strokeWidth={1} strokeDasharray="5 4" opacity={0.7} vectorEffect="non-scaling-stroke" />
      ))}
      {over.posts.map((q, i) => (
        <rect key={i} x={q.x - h} y={q.y - h} width={POST} height={POST} fill="var(--plan-wall)" stroke="var(--plan-wall)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      ))}
    </g>
  )
})

/** The same looked at square on: glass from the low wall up to the roof, and the bars between the panes. `top`: how high the wall is at a distance along it. */
export const GlassFace = memo(function GlassFace({ glass, top, y }: { glass: Glazed[]; top: (s: number) => number; y: (z: number) => number }) {
  return (
    <g pointerEvents="none">
      {glass.map((g, i) => {
        const up = (s: number) => Math.max(g.low, top(s))
        const edge = slopeBreaks(v(g.s0, 0), v(g.s1, 0), (q) => up(q.x)).map((q) => ({ s: q.x, z: up(q.x) }))
        return (
          <g key={i} className="elev-glass">
            <path d={`M ${g.s0} ${y(g.low)} L ${edge.map((q) => `${q.s} ${y(q.z)}`).join(' L ')} L ${g.s1} ${y(g.low)} Z`} />
            <path className="elev-bars" d={[...g.bars.map((s) => `M ${s} ${y(g.low)} L ${s} ${y(up(s))}`), ...(edge.some((q) => q.z > g.top + 0.08) ? [`M ${g.s0} ${y(g.top)} L ${g.s1} ${y(g.top)}`] : [])].join(' ')} />
          </g>
        )
      })}
    </g>
  )
})
