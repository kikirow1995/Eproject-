// The parts of a building that were put in one at a time, on the plan and on a wall looked at square-on (see ../model/fabric.ts). They are
// over the walls, for a pillar in a wall to be found and pressed there.

import { memo } from 'react'
import { sectionFace } from '../geom/section'
import { fabricOf, isBuilt, OWN_TONE } from '../model/fabric'
import { colour } from '../model/fields'
import { surfaceOf } from '../model/surfaces'
import type { Asset, ID, Level, Project } from '../model/types'
import { builtLines } from './built'
import './built.css'

const deg = (r: number) => (r * 180) / Math.PI
const d = (pts: readonly (readonly [number, number])[], open?: boolean) => `M${pts.map(([x, y]) => `${x.toFixed(4)} ${y.toFixed(4)}`).join('L')}${open ? '' : 'Z'}`

/** The colour that one is seen to be. */
const toneOf = (p: Pick<Project, 'lib'>, a: Asset): string | undefined => surfaceOf(a.faced, p)?.base ?? colour(a.tints?.[0]) ?? OWN_TONE[a.lib ?? '']

const BuiltItem = memo(function BuiltItem({ a, tone, selected, k }: { a: Asset; tone?: string; selected: boolean; k: number }) {
  // a strip two centimetres deep is got hold of by what is either side of it
  const wide = (Math.max(0, 22 / k - Math.min(a.w, a.d)))
  return (
    <g data-hit={`asset:${a.id}`} data-holds={isBuilt(a, 'pillar') || undefined} className={`plan-built ${selected ? 'sel' : ''}`} transform={`translate(${a.x} ${a.y}) rotate(${deg(a.angle)})`}>
      {builtLines(a).map((x, i) => <path key={i} d={d(x.pts, x.open)} className={x.as} style={x.as === 'face' && tone && !selected ? { stroke: tone } : undefined} />)}
      <rect x={-a.w / 2 - wide / 2} y={-a.d / 2 - wide / 2} width={a.w + wide} height={a.d + wide} className="grab" style={isBuilt(a, 'open') ? { pointerEvents: 'stroke' } : undefined} />
    </g>
  )
})

/** Those of a storey, or only what is up in its ceiling. */
export function BuiltParts({ p, level, k, picked, ceiling }: { p: Project; level: Level; k: number; picked?: ID; ceiling?: boolean }) {
  const order = { open: 0, beam: 1, section: 2, pillar: 3 }
  const here = p.assets.flatMap((a) => {
    const f = a.levelId === level.id ? fabricOf(a) : undefined
    return f && (!ceiling || f.built === 'beam' || f.built === 'open') ? [{ a, n: order[f.built] }] : []
  })
  return (
    <>
      {here.sort((x, y) => x.n - y.n).map(({ a }) => (
        <BuiltItem key={a.id} a={a} tone={toneOf(p, a)} selected={a.id === picked} k={k} />
      ))}
    </>
  )
}

/** One of them on a wall that is looked at: a section as it is, with the doors and windows left open in it, and any other as much of the wall as it takes up. */
export function BuiltOnWall({ p, a, level, s, wide, square, picked }: { p: Project; a: Asset; level: Level; s: number; wide: number; square: boolean; picked: boolean }) {
  const tone = toneOf(p, a)
  const shape = square && isBuilt(a, 'section') ? sectionFace(level, a).map((reg) => reg.map((ring) => d(ring.map((q) => [q.x, -q.y] as const))).join('')).join('') : d([[-wide / 2, 0], [wide / 2, 0], [wide / 2, -a.ht], [-wide / 2, -a.ht]])
  return (
    <g data-hit={`asset:${a.id}`} className={`plan-built ${picked ? 'sel' : ''}`} transform={`translate(${s} ${-a.h})`}>
      <path d={shape} fillRule="evenodd" className="wall" style={tone ? { fill: tone } : undefined} />
    </g>
  )
}
