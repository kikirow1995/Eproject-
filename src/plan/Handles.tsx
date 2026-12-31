// What the tools put on the drawing while they are in use: a wall or a room half drawn, the cable in hand, and the handles on
// whatever is selected. It is the same on the plan and over the building in 3D; `ink` says where each place comes out.

import type { ReactNode, SVGProps } from 'react'
import { bbox, centroid, dist, lerp, levelPoints, norm, snapV, stairLayout, stairRise, stairSteps, sub, toSite, v } from '../geom/geom'
import { steppedOver } from '../geom/stairs'
import { pointKind } from '../model/catalog'
import { isLine } from '../model/ground'
import { legsOf } from '../model/legs'
import { nextLeg, siteOf } from '../model/placing'
import { ROAD_KIND } from '../model/site'
import { readOnly, useStore } from '../model/store'
import type { ID, Leg, Vec2 } from '../model/types'
import { Follow } from './Follow'
import { GardenDraft } from './GardenLayer'
import type { Ink } from './ink'
import { KitInHand, ThingInHand } from './ThingMarks'
import { outlining, type Tools } from './tools'

interface Props {
  t: Tools
  ink: Ink
}

const LINE = { vectorEffect: 'non-scaling-stroke' as const }
/** The colour a stretch of a hand-drawn run is shown in, by where it is run. */
export const legColor = (leg: Leg | null | undefined) => (leg ? `var(--leg-${leg.in})` : 'var(--accent)')

/** A round mark, so many dots across the middle whatever the scale. */
export function Dot({ ink, q, high, r, ...rest }: { ink: Ink; q: Vec2; high?: number; r: number } & Omit<SVGProps<SVGCircleElement>, 'r' | 'ref'>) {
  const c = ink.at(q, high)
  return c ? <circle cx={c.x} cy={c.y} r={ink.px(r)} {...LINE} {...rest} /> : null
}
/** Something to take hold of: `hit` is what it is to the tools, and it can be taken hold of a little way round it. `below`: so many dots under the place, to keep clear of a name that is written there. */
export function Handle({ ink, q, high, hit, cursor = 'grab', wide = 16, below = 0, children }: { ink: Ink; q: Vec2; high?: number; hit: string; cursor?: string; wide?: number; below?: number; children: (at: Vec2) => ReactNode }) {
  const at = ink.at(q, high)
  if (!at) return null
  const c = { x: at.x, y: at.y + ink.px(below) }
  return (
    <g>
      {children(c)}
      <circle data-hit={hit} cx={c.x} cy={c.y} r={ink.px(wide)} fill="transparent" style={{ cursor }} />
    </g>
  )
}
/** One to change the build by: whoever has a copy only to look at has none of these, as there is nothing that they would do. */
export function Grip(props: Parameters<typeof Handle>[0]) {
  return useStore(readOnly) ? null : <Handle {...props} />
}
const Knob = ({ at, px, r = 6.5 }: { at: Vec2; px: Ink['px']; r?: number }) => <circle cx={at.x} cy={at.y} r={px(r)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={2} {...LINE} />
const Pad = ({ at, px, size = 14 }: { at: Vec2; px: Ink['px']; size?: number }) => <rect x={at.x - px(size / 2)} y={at.y - px(size / 2)} width={px(size)} height={px(size)} rx={px(3)} fill="var(--plan-bg)" stroke="var(--accent)" strokeWidth={2} {...LINE} />

/** How far off a line what is written beside it goes, in dots: further, the more upright the line is, as the words are wider than they are high. `d` is the way the line goes. */
const beside = (off: number, d: Vec2, wide: number) => off + Math.abs(d.y) * wide

/** How long a stretch is, written beside it: so many dots off. */
export function LengthTag({ ink, a, b, high, color = 'var(--accent)', off = 14 }: { ink: Ink; a: Vec2; b: Vec2; high?: number; color?: string; off?: number }) {
  if (ink.far(a, b, high) < 30) return null
  const [p1, p2] = [ink.at(a, high), ink.at(b, high)]
  if (!p1 || !p2) return null
  const d = norm(sub(p2, p1))
  const o = ink.px(beside(off, d, 12))
  return (
    <text x={(p1.x + p2.x) / 2 - d.y * o} y={(p1.y + p2.y) / 2 + d.x * o} textAnchor="middle" dominantBaseline="middle" fontSize={ink.px(12.5)} className="plan-dim" style={{ fill: color }}>
      {dist(a, b).toFixed(2)} m
    </text>
  )
}

/** A box being dragged out, and how big it is so far. */
function Box({ ink, a, b, turn, dashed }: { ink: Ink; a: Vec2; b: Vec2; turn: (q: Vec2) => Vec2; dashed?: boolean }) {
  const pts = [a, v(b.x, a.y), b, v(a.x, b.y)].map(turn)
  const mid = ink.at(turn(lerp(a, b, 0.5)))
  return (
    <g pointerEvents="none">
      <path d={ink.path(pts, true)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} strokeDasharray={dashed ? '6 4' : undefined} strokeLinejoin="round" {...LINE} />
      {mid && (
        <text x={mid.x} y={mid.y} textAnchor="middle" dominantBaseline="middle" fontSize={ink.px(13)} className="plan-dim">
          {Math.abs(b.x - a.x).toFixed(2)} × {Math.abs(b.y - a.y).toFixed(2)} m
        </text>
      )}
    </g>
  )
}

/** A line being measured, and how long it is. */
function Measured({ ink, a, b }: { ink: Ink; a: Vec2; b: Vec2 }) {
  const mid = ink.at(lerp(a, b, 0.5))
  return (
    <g pointerEvents="none">
      <path d={ink.path([a, b])} fill="none" stroke="var(--blue)" strokeWidth={2} strokeDasharray="6 4" {...LINE} />
      <Dot ink={ink} q={a} r={4} fill="var(--blue)" />
      <Dot ink={ink} q={b} r={4} fill="var(--blue)" />
      {mid && (
        <text x={mid.x} y={mid.y - ink.px(10)} textAnchor="middle" fontSize={ink.px(14)} className="plan-dim">
          {dist(a, b).toFixed(2)} m
        </text>
      )}
    </g>
  )
}

/** The corners of something laid out of doors, and a place half-way along each side to make another. */
function CornerHandles({ ink, id, pts, closed, kind, midways }: { ink: Ink; id: ID; pts: Vec2[]; closed: boolean; kind: 'r' | 'g'; midways: boolean }) {
  return (
    <g>
      {pts.map((q, i) => {
        const n = pts[(i + 1) % pts.length]
        const hasNext = closed || i < pts.length - 1
        return (
          <g key={i}>
            {hasNext && midways && (
              <Grip ink={ink} q={lerp(q, n, 0.5)} hit={`${kind}m:${id}:${i}`} cursor="copy" wide={14}>
                {(c) => <circle cx={c.x} cy={c.y} r={ink.px(4.5)} fill="var(--plan-bg)" stroke="var(--accent)" strokeWidth={1.5} {...LINE} />}
              </Grip>
            )}
            <Grip ink={ink} q={q} hit={`${kind}v:${id}:${i}`} cursor="move">
              {(c) => <circle cx={c.x} cy={c.y} r={ink.px(6.5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={1.5} {...LINE} />}
            </Grip>
          </g>
        )
      })}
    </g>
  )
}

/** What is laid out of doors: the piece being drawn, and the handles on the one selected. `live`: it can be taken hold of. */
export function OutdoorHandles({ t, ink, live }: Props & { live: boolean }) {
  const { ui, building, mouse, roadPts, selRoad, selGround, siteMode } = t
  return (
    <>
      {ui.tool === 'road' && roadPts.length > 0 && (
        <Follow mouse={mouse}>
          {(at) => {
            const kind = ui.roadKind ?? 'road'
            const yard = kind === 'parking'
            const pts = at ? [...roadPts, snapV(toSite(building, at), 0.25)] : roadPts
            return (
              <g pointerEvents="none">
                {yard ? (
                  <path d={ink.path(pts, true)} className="plan-road yard" opacity={0.7} strokeWidth={1.5} {...LINE} />
                ) : (
                  ink.flat && <path d={ink.path(pts)} fill="none" className={`plan-road ${kind}`} opacity={0.7} strokeWidth={ROAD_KIND[kind].width} strokeLinejoin="round" />
                )}
                <path d={ink.path(pts)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" {...LINE} />
                {roadPts.map((q, i) => (
                  <Dot key={i} ink={ink} q={q} r={5} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={1.5} />
                ))}
              </g>
            )
          }}
        </Follow>
      )}
      {ui.tool === 'ground' && roadPts.length > 0 && <Follow mouse={mouse}>{(at) => <GardenDraft kind={ui.groundKind ?? 'lawn'} pts={roadPts} tip={at ? snapV(toSite(building, at), 0.1) : undefined} ink={ink} />}</Follow>}
      {selGround && ui.tool === 'select' && live && <CornerHandles ink={ink} id={selGround.id} pts={selGround.pts} closed={!isLine(selGround)} kind="g" midways />}
      {selRoad && (ui.tool === 'select' || siteMode) && <CornerHandles ink={ink} id={selRoad.id} pts={selRoad.pts} closed={selRoad.kind === 'parking'} kind="r" midways={!siteMode} />}
    </>
  )
}

/** The sides of the room that is selected: how long each is, and handles to move its sides and corners by. */
function RoomHandles({ t, ink }: Props) {
  const room = t.selRoom
  if (!room) return null
  const at = (q: Vec2) => toSite(t.building, q)
  const mid = ink.at(at(centroid(room.poly)))
  // a space that has been closed in by walls goes by its walls: those are what is moved
  const own = room.source !== 'walls'
  const only = t.glassEnds?.sides
  return (
    <g>
      {room.poly.map((a, i) => {
        const b = room.poly[(i + 1) % room.poly.length]
        const [p1, p2] = [ink.at(at(a)), ink.at(at(b))]
        const m = ink.at(at(lerp(a, b, 0.5)))
        if (!m) return null
        const d = p1 && p2 ? norm(sub(p2, p1)) : v(1, 0)
        const out = (mid && (m.x - mid.x) * -d.y + (m.y - mid.y) * d.x < 0 ? -1 : 1) * ink.px(beside(16, d, 8))
        return (
          <g key={i}>
            {t.ui.layers.dims && p1 && p2 && ink.far(at(a), at(b)) > 44 && (
              <text x={m.x - d.y * out} y={m.y + d.x * out} textAnchor="middle" dominantBaseline="middle" fontSize={ink.px(11)} className="plan-dim">
                {dist(a, b).toFixed(2)}
              </text>
            )}
            {own && (!only || only.includes(i)) && (
              <Grip ink={ink} q={at(lerp(a, b, 0.5))} hit={`edge:${room.id}:${i}`} cursor="move">
                {(c) => <Pad at={c} px={ink.px} />}
              </Grip>
            )}
          </g>
        )
      })}
      {own &&
        !only &&
        room.poly.map((q, i) => (
          <Grip key={`v${i}`} ink={ink} q={at(q)} hit={`vertex:${room.id}:${i}`}>
            {(c) => <Knob at={c} px={ink.px} />}
          </Grip>
        ))}
    </g>
  )
}

/** The wall that is selected: its length, and a handle on each end. */
function WallHandles({ t, ink }: Props) {
  const w = t.selWall
  if (!w) return null
  const ends = { a: toSite(t.building, w.a), b: toSite(t.building, w.b) }
  return (
    <g>
      <path d={ink.path([ends.a, ends.b])} fill="none" stroke="var(--accent)" strokeWidth={3} pointerEvents="none" {...LINE} />
      {/* in 3D there is a handle in the middle of it, to move it by */}
      {t.ui.layers.dims && <LengthTag ink={ink} a={ends.a} b={ends.b} off={ink.flat ? 14 : 24} />}
      {(['a', 'b'] as const).map((end) => (
        <Grip key={end} ink={ink} q={ends[end]} hit={`wend:${w.id}:${end}`}>
          {(c) => <Knob at={c} px={ink.px} />}
        </Grip>
      ))}
    </g>
  )
}

/**
 * The opening over the stairs that are selected, on their own storey and on the one they come up to: each side of it can be
 * moved, but for the one that is stepped over at the top.
 */
function WellHandles({ t, ink }: Props) {
  if (!t.selWell) return null
  const { st, well, lay, high } = t.selWell
  const at = (q: Vec2) => toSite(t.building, q)
  return (
    <g>
      <path d={ink.path(well.map(at), true, high)} className="plan-well" pointerEvents="none" {...LINE} />
      {well.map((a, i) => {
        const b = well[(i + 1) % well.length]
        if (steppedOver(lay, st.width, a, b) || ink.far(at(a), at(b), high) < 26) return null
        return (
          <Grip key={i} ink={ink} q={at(lerp(a, b, 0.5))} high={high} hit={`well:${st.id}:${i}`} cursor="move">
            {(c) => <Pad at={c} px={ink.px} size={12} />}
          </Grip>
        )
      })}
    </g>
  )
}

/** The two places the size of the drawing being traced is set by. */
function TraceMarks({ t, ink }: Props) {
  const at = t.marks.map((q) => toSite(t.building, q))
  return (
    <g pointerEvents="none">
      {at.length === 2 && <path d={ink.path(at)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" {...LINE} />}
      {at.map((q, i) => {
        const c = ink.at(q)
        return (
          c && (
            <g key={i} transform={`translate(${c.x} ${c.y}) scale(${ink.px(1)})`} stroke="var(--accent)" strokeWidth={2} fill="none">
              <circle r={13} fill="var(--accent-soft)" />
              <path d="M -20 0 H 20 M 0 -20 V 20" />
            </g>
          )
        )
      })}
    </g>
  )
}

/** The stairs as they would go in, if they were let go of now. */
function StairDraft({ t, ink, a, b }: Props & { a: Vec2; b: Vec2 }) {
  const at = (q: Vec2) => toSite(t.building, q)
  const ghost = stairLayout({ id: '', name: '', ...t.stairAtDrag(a, dist(a, b) < 0.4 ? undefined : b) }, stairSteps(stairRise(t.building, t.level)))
  return (
    <g pointerEvents="none">
      <path d={ink.path(ghost.outline.map(at), true)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" {...LINE} />
      <path d={ink.path(ghost.path.map(at))} fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 4" {...LINE} />
      <Dot ink={ink} q={at(a)} r={4.5} fill="var(--accent)" />
    </g>
  )
}

/** A run of walls: those that are in, the one being dragged out, and where the next would go. */
function WallDraft({ t, ink }: Props) {
  const { poly, draft, chainEnd, mouse } = t
  const at = (q: Vec2) => toSite(t.building, q)
  return (
    <g pointerEvents="none">
      {poly.length > 1 && <path d={ink.path(poly.map(at))} fill="none" stroke="var(--accent)" strokeWidth={3} {...LINE} />}
      {draft?.t === 'wall' && (
        <>
          <path d={ink.path([at(draft.a), at(draft.b)])} fill="none" stroke="var(--accent)" strokeWidth={3} {...LINE} />
          <LengthTag ink={ink} a={at(draft.a)} b={at(draft.b)} />
          <Dot ink={ink} q={at(draft.a)} r={5} fill="var(--accent)" />
          <Dot ink={ink} q={at(draft.b)} r={5} fill="var(--plan-bg)" stroke="var(--accent)" strokeWidth={2} />
        </>
      )}
      {!draft && (
        <Follow mouse={mouse}>
          {(under) => {
            if (!under) return null
            // where the wall would start, and then where the next one would end
            const q = chainEnd ? t.wallEnd(chainEnd, t.snap(under, { anchors: [chainEnd] })) : t.snap(under)
            if (!chainEnd) return <Dot ink={ink} q={at(q)} r={5} fill="none" stroke="var(--accent)" strokeWidth={2} />
            return (
              <>
                <path d={ink.path([at(chainEnd), at(q)])} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" {...LINE} />
                <LengthTag ink={ink} a={at(chainEnd)} b={at(q)} />
              </>
            )
          }}
        </Follow>
      )}
      {poly.map((q, i) => (
        <Dot key={i} ink={ink} q={at(q)} r={i === poly.length - 1 ? 6 : 4} fill={i === poly.length - 1 ? 'var(--plan-bg)' : 'var(--accent)'} stroke="var(--accent)" strokeWidth={2} />
      ))}
    </g>
  )
}

/** A room being drawn corner by corner. */
function ShapeDraft({ t, ink }: Props) {
  const { poly, mouse } = t
  const at = (q: Vec2) => toSite(t.building, q)
  return (
    <g pointerEvents="none">
      <Follow mouse={mouse}>{(under) => <path d={ink.path([...poly, ...(under ? [t.snap(under, { anchors: poly.slice(-1) })] : [])].map(at))} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} {...LINE} />}</Follow>
      {poly.map((q, i) => (
        <Dot key={i} ink={ink} q={at(q)} r={i === 0 ? 7 : 4.5} fill={i === 0 ? 'var(--plan-bg)' : 'var(--accent)'} stroke="var(--accent)" strokeWidth={2} />
      ))}
    </g>
  )
}

/** The cable being drawn: from where it starts, round the corners put down so far, each stretch in the colour of where it runs. */
function CableDraft({ t, ink }: Props) {
  const { p, ui, building, mouse, trace, voidView } = t
  const cd = ui.cableDraft
  const start = cd && siteOf(p, cd.from)
  if (!cd || !start) return null
  const pts = [start, ...cd.pts.map((q) => q.at)]
  const tip = pts[pts.length - 1]
  const next = nextLeg()

  // looking at a ceiling or under a floor: the place the run came into that space from the wall below (or above)
  const inHere = (l: Leg | null | undefined) => (l ? l.in === voidView : voidView === 'ceiling')
  let rise = -1
  if (voidView && inHere(next)) {
    rise = cd.pts.length
    while (rise > 0 && inHere(cd.pts[rise - 1].leg)) rise--
    const from = cd.from.t === 'p' ? p.points.find((q) => q.id === cd.from.id) : undefined
    // a light on the ceiling is in the ceiling already
    if (rise === 0 && from && pointKind(from.kind).mount === voidView) rise = -1
  }
  const riseAt = rise >= 0 ? pts[rise] : undefined
  const { px } = ink
  return (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {cd.pts.map((q, i) => (
        <path key={i} d={ink.path([pts[i], q.at])} stroke={legColor(q.leg)} strokeWidth={3.5} pointerEvents="none" {...LINE} />
      ))}
      <Follow mouse={mouse}>
        {(at) => {
          const ahead = trace ?? (at ? [t.cornerAt(toSite(building, at))] : [])
          return ahead.length > 0 && <path d={ink.path([tip, ...ahead])} stroke={legColor(next)} strokeWidth={trace ? 3.5 : 2.5} strokeDasharray={trace ? undefined : '6 4'} pointerEvents="none" {...LINE} />
        }}
      </Follow>
      {cd.pts.map((q, i) => (
        <Dot key={`c${i}`} ink={ink} q={q.at} r={4.5} fill="var(--plan-bg)" stroke={legColor(q.leg)} strokeWidth={2} pointerEvents="none" />
      ))}
      {!trace && <CableEnd ink={ink} q={tip} />}
      {riseAt && (
        <g pointerEvents="none">
          <Dot ink={ink} q={riseAt} r={7} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={2} />
          <Dot ink={ink} q={riseAt} r={2.4} fill="var(--plan-bg)" />
          <text x={riseAt.x + px(13)} y={riseAt.y - px(10)} fontSize={px(11.5)} className="plan-pt-label" style={{ textAnchor: 'start', fontWeight: 800 }}>
            {voidView === 'ceiling' ? 'Comes up here' : 'Comes down here'}
          </text>
        </g>
      )}
    </g>
  )
}
/** The end of the run so far: press here and drag to draw on from it. */
export function CableEnd({ ink, q, high }: { ink: Ink; q: Vec2; high?: number }) {
  return (
    <g style={{ cursor: 'crosshair' }}>
      <Dot ink={ink} q={q} high={high} r={11} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} strokeDasharray="3 3" />
      <Dot ink={ink} q={q} high={high} r={3.5} fill="var(--accent)" />
    </g>
  )
}

/** The selected cable: a handle on every corner, and one between to pull a new corner out of. */
function CableHandles({ t, ink }: Props) {
  const { selCable, selRun } = t
  if (!selCable || !selRun) return null
  const { mids, all, color = 'var(--accent)' } = selRun
  const legs = selCable.manual ? legsOf(selCable) : []
  const { px } = ink
  // in 3D each is as high up as the cable is there, which is drawn there already
  const high = (q: Vec2) => (ink.flat ? undefined : selRun.high(q))
  return (
    <g>
      {/* each stretch of a hand-drawn run in the colour of where it is run, and numbered as in the panel */}
      {selCable.manual &&
        all.slice(0, -1).map((a, i) => {
          const b = all[i + 1]
          const half = lerp(a, b, 0.5)
          const m = ink.at(half, high(half))
          const d = norm(sub(b, a))
          return (
            <g key={`l${i}`} pointerEvents="none">
              {ink.flat && legs[i] && <path d={ink.path([a, b])} stroke={legColor(legs[i])} strokeWidth={7} opacity={0.5} strokeLinecap="round" {...LINE} />}
              {m && all.length > 2 && ink.far(a, b, high(half)) > 60 && (
                <text x={m.x - d.y * px(15)} y={m.y + d.x * px(15)} textAnchor="middle" dominantBaseline="central" fontSize={px(10.5)} className="plan-leg-no">
                  {i + 1}
                </text>
              )}
            </g>
          )
        })}
      {all.slice(0, -1).map((a, i) => {
        const half = lerp(a, all[i + 1], 0.5)
        if (ink.far(a, all[i + 1], high(half)) < 44) return null
        return (
          <Grip key={`m${i}`} ink={ink} q={half} high={high(half)} hit={`mid:${selCable.id}:${i}`} wide={15}>
            {(c) => <circle cx={c.x} cy={c.y} r={px(5)} fill="var(--plan-bg)" stroke={color} strokeWidth={2} {...LINE} />}
          </Grip>
        )
      })}
      {mids.map((q, i) => (
        <Grip key={`c${i}`} ink={ink} q={q} high={high(q)} hit={`via:${selCable.id}:${i}`}>
          {(c) => <rect x={c.x - px(6)} y={c.y - px(6)} width={px(12)} height={px(12)} rx={px(2.5)} fill={selCable.manual ? 'var(--accent)' : color} stroke="var(--plan-bg)" strokeWidth={2} {...LINE} />}
        </Grip>
      ))}
    </g>
  )
}

/** The building that is selected, to be moved about the site. */
function BuildingOutline({ t, ink }: Props) {
  if (!(t.siteMode || !ink.flat) || t.sel?.t !== 'building' || t.sel.id !== t.building.id) return null
  const pts = levelPoints(t.level, t.building)
  if (!pts.length) return null
  const bb = bbox(pts)
  const box = [v(bb.minX - 0.4, bb.minY - 0.4), v(bb.maxX + 0.4, bb.minY - 0.4), v(bb.maxX + 0.4, bb.maxY + 0.4), v(bb.minX - 0.4, bb.maxY + 0.4)]
  return <path d={ink.path(box.map((q) => toSite(t.building, q)), true)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" strokeLinejoin="round" pointerEvents="none" {...LINE} />
}

/** What is in hand, and the handles on what is selected indoors. `cable`: the selected cable is on the drawing, and has its handles on it. */
export function Handles({ t, ink, cable }: Props & { cable: boolean }) {
  const { ui, draft } = t
  const turn = (q: Vec2) => toSite(t.building, q)
  const picking = ui.tool === 'select'
  return (
    <g>
      <BuildingOutline t={t} ink={ink} />
      {picking && <RoomHandles t={t} ink={ink} />}
      {picking && <WallHandles t={t} ink={ink} />}
      {picking && <WellHandles t={t} ink={ink} />}
      {ui.tool === 'trace' && t.sizing && t.marks.length > 0 && <TraceMarks t={t} ink={ink} />}
      {(draft?.t === 'rect' || draft?.t === 'zone') && <Box ink={ink} a={draft.a} b={draft.b} turn={turn} dashed={draft.t === 'zone'} />}
      {draft?.t === 'measure' && <Measured ink={ink} a={turn(draft.a)} b={turn(draft.b)} />}
      {draft?.t === 'stairs' && dist(draft.a, draft.b) > 0.05 && <StairDraft t={t} ink={ink} a={draft.a} b={draft.b} />}
      {ui.tool === 'wall' && <WallDraft t={t} ink={ink} />}
      {outlining(ui.tool) && t.poly.length > 0 && <ShapeDraft t={t} ink={ink} />}
      {ui.tool === 'connect' && ink.flat && <CableDraft t={t} ink={ink} />}
      {cable && !t.siteMode && <CableHandles t={t} ink={ink} />}
      {ui.tool === 'asset' && (ui.placeLib ? <ThingInHand t={t} ink={ink} /> : <KitInHand t={t} ink={ink} />)}
    </g>
  )
}
