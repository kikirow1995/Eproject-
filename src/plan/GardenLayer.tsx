// The garden on plan: lawns, patios, decking, beds, ponds and steps drawn as
// what they are, with their heights; fences, hedges and walls as lines.

import { bbox, interiorPoint } from '../geom/geom'
import { GROUND_KIND, isLine, slopes, stepsIn } from '../model/ground'
import type { Ground, GroundKind, ID, Vec2 } from '../model/types'

const path = (pts: Vec2[], close: boolean) => pts.map((q, i) => `${i ? 'L' : 'M'} ${q.x} ${q.y}`).join(' ') + (close ? ' Z' : '')

/** +300 mm, −150 mm, 1.2 m */
export function levelTag(m: number): string {
  const mm = Math.round(m * 1000)
  const a = Math.abs(mm)
  const s = a >= 1000 ? `${(a / 1000).toFixed(2).replace(/\.?0+$/, '')} m` : `${a} mm`
  return mm === 0 ? '±0' : `${mm > 0 ? '+' : '−'}${s}`
}

/** The fills each kind of surface is drawn with. Sizes are in metres: the plan is drawn in metres. */
export function GardenDefs() {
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
}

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

/** The lines across a flight of steps, one for each riser, and an arrow that points up it. */
function StepLines({ g, px }: { g: Ground; px: (n: number) => number }) {
  const b = bbox(g.pts)
  const n = stepsIn(g)
  const d = (((g.dir ?? 0) % 4) + 4) % 4
  const lines: string[] = []
  for (let i = 1; i < n; i++) {
    const t = i / n
    if (d === 1 || d === 3) {
      const x = d === 1 ? b.minX + (b.maxX - b.minX) * t : b.maxX - (b.maxX - b.minX) * t
      lines.push(`M ${x} ${b.minY} V ${b.maxY}`)
    } else {
      const y = d === 2 ? b.minY + (b.maxY - b.minY) * t : b.maxY - (b.maxY - b.minY) * t
      lines.push(`M ${b.minX} ${y} H ${b.maxX}`)
    }
  }
  return <path d={lines.join(' ')} stroke="#5d5a52" strokeWidth={px(1.2)} fill="none" clipPath={`url(#gclip-${g.id})`} />
}

/** An arrow across a sloping surface, pointing the way it climbs. */
function Climb({ g, px }: { g: Ground; px: (n: number) => number }) {
  const b = bbox(g.pts)
  const cx = (b.minX + b.maxX) / 2
  const cy = (b.minY + b.maxY) / 2
  const d = (((g.dir ?? 0) % 4) + 4) % 4
  const up = (g.to ?? g.level) >= g.level
  // the arrow points up the slope whichever end is the higher
  const dirV = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
  ][d]
  const s = up ? 1 : -1
  const L = Math.min(Math.max(px(26), ((d % 2 ? b.maxX - b.minX : b.maxY - b.minY) * 0.3)), px(70))
  const a = { x: cx - dirV.x * L * s * 0.5, y: cy - dirV.y * L * s * 0.5 }
  const e = { x: cx + dirV.x * L * s * 0.5, y: cy + dirV.y * L * s * 0.5 }
  const h = px(7)
  const nx = -dirV.y
  const ny = dirV.x
  return (
    <g pointerEvents="none" className="garden-climb">
      <path d={`M ${a.x} ${a.y} L ${e.x} ${e.y} M ${e.x - dirV.x * s * h + nx * h * 0.6} ${e.y - dirV.y * s * h + ny * h * 0.6} L ${e.x} ${e.y} L ${e.x - dirV.x * s * h - nx * h * 0.6} ${e.y - dirV.y * s * h - ny * h * 0.6}`} fill="none" strokeWidth={px(2)} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

export function GardenLayer({ list, selId, hit, px, k, labels, dim }: { list: Ground[]; selId?: ID; hit: boolean; px: (n: number) => number; k: number; labels: boolean; dim?: boolean }) {
  if (!list.length) return null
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
              <path d={d} fill="none" stroke={info.color} strokeWidth={w} strokeLinejoin="round" strokeLinecap={g.kind === 'hedge' ? 'round' : 'butt'} />
              {g.kind === 'fence' && g.pts.map((q, i) => <rect key={i} x={q.x - px(2.5)} y={q.y - px(2.5)} width={px(5)} height={px(5)} fill="#5f4628" />)}
              {g.kind === 'hedge' && <path d={d} fill="none" stroke="#6fa35c" strokeWidth={w * 0.35} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={`${px(3)} ${px(7)}`} />}
            </g>
          )
        }
        if (g.pts.length < 3) return null
        const d = path(g.pts, true)
        const at = interiorPoint(g.pts)
        const b = bbox(g.pts)
        const roomy = (b.maxX - b.minX) * k > 70 && (b.maxY - b.minY) * k > 34
        const sloping = slopes(g)
        const tag = sloping ? `${levelTag(g.level)} → ${levelTag(g.to!)}` : Math.abs(g.level) > 0.0005 ? levelTag(g.level) : ''
        return (
          <g key={g.id} data-hit={hitName} style={style}>
            {g.kind === 'steps' && (
              <clipPath id={`gclip-${g.id}`}>
                <path d={d} />
              </clipPath>
            )}
            <path d={d} fill={FILL[g.kind] ?? info.color} className={`plan-ground ${g.kind} ${isSel ? 'sel' : ''}`} strokeWidth={px(isSel ? 2.5 : 1)} />
            {/* a raised edge is drawn heavier on the side that would cast a shadow */}
            {g.level > 0.05 && !sloping && <path d={d} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth={px(2.2)} transform={`translate(${px(1.4)} ${px(1.4)})`} pointerEvents="none" opacity={0.5} />}
            {g.kind === 'steps' && sloping && <StepLines g={g} px={px} />}
            {sloping && roomy && <Climb g={g} px={px} />}
            {labels && roomy && (
              <text x={at.x} y={at.y - (sloping ? px(12) : 0)} textAnchor="middle" fontSize={px(11)} className="plan-ground-label" pointerEvents="none">
                {g.name}
                {tag && (
                  <tspan x={at.x} dy={px(13)} className="lvl">
                    {tag}
                  </tspan>
                )}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** A piece of garden part-way through being drawn. */
export function GardenDraft({ kind, pts, tip, px }: { kind: GroundKind; pts: Vec2[]; tip?: Vec2; px: (n: number) => number }) {
  const info = GROUND_KIND[kind]
  const all = tip ? [...pts, tip] : pts
  const line = !!info.line
  const d = path(all, !line && all.length > 2)
  return (
    <g pointerEvents="none">
      {line ? (
        <path d={d} fill="none" stroke={info.color} opacity={0.8} strokeWidth={Math.max(info.thick ?? 0.1, px(3))} strokeLinejoin="round" />
      ) : (
        all.length > 2 && <path d={d} fill={FILL[kind] ?? info.color} opacity={0.6} />
      )}
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={px(2)} strokeDasharray={`${px(6)} ${px(4)}`} />
      {pts.map((q, i) => (
        <circle key={i} cx={q.x} cy={q.y} r={px(5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={px(1.5)} />
      ))}
    </g>
  )
}

/** Handles on the corners of the piece that is selected, and half-way along each side to make a new corner. */
export function GardenHandles({ g, px }: { g: Ground; px: (n: number) => number }) {
  const closed = !isLine(g)
  return (
    <g>
      {g.pts.map((q, i) => {
        const n = g.pts[(i + 1) % g.pts.length]
        const hasNext = closed || i < g.pts.length - 1
        return (
          <g key={i}>
            {hasNext && (
              <g data-hit={`gm:${g.id}:${i}`} style={{ cursor: 'copy' }}>
                <circle cx={(q.x + n.x) / 2} cy={(q.y + n.y) / 2} r={px(14)} fill="transparent" />
                <circle cx={(q.x + n.x) / 2} cy={(q.y + n.y) / 2} r={px(4.5)} fill="var(--plan-bg)" stroke="var(--accent)" strokeWidth={px(1.5)} />
              </g>
            )}
            <g data-hit={`gv:${g.id}:${i}`} style={{ cursor: 'move' }}>
              <circle cx={q.x} cy={q.y} r={px(16)} fill="transparent" />
              <circle cx={q.x} cy={q.y} r={px(6.5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={px(1.5)} />
            </g>
          </g>
        )
      })}
    </g>
  )
}
