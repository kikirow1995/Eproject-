// The garden on plan: lawns, patios, decking, beds, ponds and steps drawn as
// what they are, with their heights; fences, hedges and walls as lines.

import { memo, useMemo } from 'react'
import { GROUND_KIND, isLine, slopes } from '../model/ground'
import type { Ground, GroundKind, ID, Vec2 } from '../model/types'
import type { Tints } from './tints'
import { climbOf, gardenNames, risers, roomy } from './garden'
import type { Ink } from './ink'
import { bandOf, roughWidth, rowsOf, scalesOf } from './names'

const path = (pts: Vec2[], close: boolean) => pts.map((q, i) => `${i ? 'L' : 'M'} ${q.x} ${q.y}`).join(' ') + (close ? ' Z' : '')

/** The fills each kind of surface is drawn with. Sizes are in metres: the plan is drawn in metres. */
export const GardenDefs = memo(function GardenDefs() {
  return (
    <>
      <pattern id="g-lawn" width={1.2} height={1.2} patternUnits="userSpaceOnUse">
        <rect width={1.2} height={1.2} fill="#6f9f58" />
        <path d="M .15 .3 l .05 -.14 M .2 .3 l .06 -.1 M .7 .55 l .05 -.14 M .75 .55 l .06 -.1 M .35 .95 l .05 -.14 M .4 .95 l .06 -.1 M .95 1.05 l .05 -.14" stroke="#8fc074" strokeWidth={0.025} fill="none" />
      </pattern>
      <pattern id="g-patio" width={0.6} height={0.6} patternUnits="userSpaceOnUse">
        <rect width={0.6} height={0.6} fill="#c3bdb0" />
        <path d="M 0 0 H .6 M 0 0 V .6" stroke="#8f897c" strokeWidth={0.02} fill="none" />
      </pattern>
      <pattern id="g-decking" width={1.8} height={0.3} patternUnits="userSpaceOnUse">
        <rect width={1.8} height={0.3} fill="#ad865a" />
        <path d="M 0 0 H 1.8 M 0 .15 H 1.8 M .6 0 V .15 M 1.4 .15 V .3" stroke="#7c5c38" strokeWidth={0.018} fill="none" />
      </pattern>
      <pattern id="g-paving" width={0.4} height={0.2} patternUnits="userSpaceOnUse">
        <rect width={0.4} height={0.2} fill="#b47f66" />
        <path d="M 0 0 H .4 M 0 .1 H .4 M 0 0 V .1 M .2 .1 V .2" stroke="#8a5a44" strokeWidth={0.014} fill="none" />
      </pattern>
      <pattern id="g-gravel" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
        <rect width={0.5} height={0.5} fill="#cdc4ab" />
        <circle cx={0.08} cy={0.1} r={0.022} fill="#9c9278" />
        <circle cx={0.3} cy={0.06} r={0.018} fill="#a89e86" />
        <circle cx={0.42} cy={0.26} r={0.024} fill="#9c9278" />
        <circle cx={0.18} cy={0.32} r={0.02} fill="#b3a98f" />
        <circle cx={0.33} cy={0.43} r={0.022} fill="#9c9278" />
        <circle cx={0.05} cy={0.44} r={0.016} fill="#a89e86" />
      </pattern>
      <pattern id="g-bed" width={0.9} height={0.9} patternUnits="userSpaceOnUse">
        <rect width={0.9} height={0.9} fill="#775638" />
        <circle cx={0.22} cy={0.25} r={0.11} fill="#4f8a45" />
        <circle cx={0.68} cy={0.6} r={0.13} fill="#5c9a4e" />
        <circle cx={0.3} cy={0.72} r={0.06} fill="#c96a8a" />
        <circle cx={0.7} cy={0.18} r={0.05} fill="#e0c04a" />
      </pattern>
      <pattern id="g-pond" width={1.2} height={0.6} patternUnits="userSpaceOnUse">
        <rect width={1.2} height={0.6} fill="#5a9bc2" />
        <path d="M .1 .2 q .15 -.1 .3 0 t .3 0 M .5 .48 q .15 -.1 .3 0 t .3 0" stroke="#a9d3ea" strokeWidth={0.022} fill="none" />
      </pattern>
    </>
  )
})

const FILL: Partial<Record<GroundKind, string>> = {
  lawn: 'url(#g-lawn)',
  patio: 'url(#g-patio)',
  decking: 'url(#g-decking)',
  paving: 'url(#g-paving)',
  gravel: 'url(#g-gravel)',
  bed: 'url(#g-bed)',
  pond: 'url(#g-pond)',
  steps: '#a9a69c',
}

const lines = (list: Vec2[][]) => list.map((q) => path(q, false)).join(' ')

/** The letters of a name out here, in pixels. */
const LETTERS = 11

/** An arrow across a sloping surface, pointing the way it climbs. */
function Climb({ g, px }: { g: Ground; px: (n: number) => number }) {
  const { a, e, head } = climbOf(g, px(LETTERS))
  return (
    <g pointerEvents="none" className="garden-climb">
      <path d={lines([[a, e], head])} fill="none" strokeWidth={px(2)} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

/** Drawn again only when something in it has changed, and not for every move of an item. `over`: the buildings that stand on it. */
export const GardenLayer = memo(function GardenLayer({ list, over, selId, hit, k, labels, dim, tints }: { list: Ground[]; over: Vec2[][]; selId?: ID; hit: boolean; k: number; labels: boolean; dim?: boolean; tints?: Tints }) {
  const band = bandOf(k)
  const names = useMemo(() => {
    const size = LETTERS / scalesOf(band)[0]
    return labels ? gardenNames(list, over, { size, sub: size, wide: roughWidth }) : undefined
  }, [labels, list, over, band])
  if (!list.length) return null
  const px = (n: number) => n / k
  return (
    <g className={`plan-garden ${dim ? 'dim' : ''}`}>
      {list.map((g) => {
        const info = GROUND_KIND[g.kind]
        const isSel = selId === g.id
        const hitName = hit ? `ground:${g.id}` : undefined
        const style = hitName ? { cursor: 'pointer' } : { pointerEvents: 'none' as const }
        if (isLine(g)) {
          if (g.pts.length < 2) return null
          const d = path(g.pts, false)
          const w = Math.max(info.thick ?? 0.1, px(g.kind === 'hedge' ? 5 : 3))
          return (
            <g key={g.id} data-hit={hitName} style={style}>
              {/* a wide band to tap on */}
              <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(w, px(18))} />
              {isSel && <path d={d} fill="none" stroke="var(--accent)" strokeWidth={w + px(6)} strokeLinejoin="round" opacity={0.7} />}
              <path d={d} fill="none" stroke={tints?.(g.look) ?? info.color} strokeWidth={w} strokeLinejoin="round" strokeLinecap={g.kind === 'hedge' ? 'round' : 'butt'} />
              {g.kind === 'fence' && g.pts.map((q, i) => <rect key={i} x={q.x - px(2.5)} y={q.y - px(2.5)} width={px(5)} height={px(5)} fill="#5f4628" />)}
              {g.kind === 'hedge' && <path d={d} fill="none" stroke="#6fa35c" strokeWidth={w * 0.35} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={`${px(3)} ${px(7)}`} />}
            </g>
          )
        }
        if (g.pts.length < 3) return null
        const d = path(g.pts, true)
        const sloping = slopes(g)
        return (
          <g key={g.id} data-hit={hitName} style={style}>
            <path d={d} fill={tints?.(g.look) ?? FILL[g.kind] ?? info.color} className={`plan-ground ${g.kind} ${isSel ? 'sel' : ''}`} strokeWidth={px(isSel ? 2.5 : 1)} />
            {/* a raised edge is drawn heavier on the side that would cast a shadow */}
            {g.level > 0.05 && !sloping && <path d={d} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth={px(2.2)} transform={`translate(${px(1.4)} ${px(1.4)})`} pointerEvents="none" opacity={0.5} />}
            {g.kind === 'steps' && sloping && <path d={lines(risers(g))} stroke="#5d5a52" strokeWidth={px(1.2)} fill="none" />}
            {/* which way it climbs */}
            {sloping && roomy(g, px(LETTERS)) && <Climb g={g} px={px} />}
          </g>
        )
      })}
      {names &&
        list.map((g) => {
          const n = names.get(g.id)
          return (
            n &&
            rowsOf(n, px(LETTERS), px(LETTERS)).map((row, i) => (
              <text key={g.id + i} x={n.x} y={row.y} textAnchor="middle" fontSize={row.size} className={`plan-ground-label ${row.sub ? 'lvl' : ''}`} pointerEvents="none">
                {row.text}
              </text>
            ))
          )
        })}
    </g>
  )
})

/** A piece of garden part-way through being drawn. */
export function GardenDraft({ kind, pts, tip, ink }: { kind: GroundKind; pts: Vec2[]; tip?: Vec2; ink: Ink }) {
  const info = GROUND_KIND[kind]
  const all = tip ? [...pts, tip] : pts
  const line = !!info.line
  const d = ink.path(all, !line && all.length > 2)
  return (
    <g pointerEvents="none">
      {line ? (
        <path d={d} fill="none" stroke={info.color} opacity={0.8} strokeWidth={ink.flat ? Math.max(info.thick ?? 0.1, ink.px(3)) : 4} strokeLinejoin="round" />
      ) : (
        all.length > 2 && <path d={d} fill={(ink.flat && FILL[kind]) || info.color} opacity={0.6} />
      )}
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      {pts.map((q, i) => {
        const c = ink.at(q)
        return c && <circle key={i} cx={c.x} cy={c.y} r={ink.px(5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      })}
    </g>
  )
}
