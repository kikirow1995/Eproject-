// What the items on the plan stand in: rooms, walls with their doors and windows, stairs, the other buildings round about,
// and the roads. Each is drawn again only when something about it has changed, and not for every move of an item.

import { memo, type CSSProperties } from 'react'
import { hungOn } from '../geom/doors'
import { add, bbox, centroid, dist, lerp, levelPoints, mul, norm, polyArea, stairCount, stairLayout, sub, throughWall, v, type WallSeg } from '../geom/geom'
import { wallsDrawn } from '../geom/glass'
import { stepsIn, wayDown } from '../geom/stairs'
import { roomFloor } from '../geom/regions'
import { roomColor } from '../model/catalog'
import { doorMarks, sideOut } from '../model/doormarks'
import type { Building, ID, Level, Opening, Road, Room, Stair, Vec2, Wall } from '../model/types'
import { PlanMarks } from './OpeningMarks'
import { GlassWalls, Overhead } from './Glass'
import type { Tints } from './tints'

const deg = (r: number) => (r * 180) / Math.PI
const corners = (poly: Vec2[]) => poly.map((q) => `${q.x},${q.y}`).join(' ')
/** An outline, and any holes in it, as one shape to fill. */
const outline = (rings: Vec2[][]) => rings.map((r) => `M ${r.map((q) => `${q.x} ${q.y}`).join(' L ')} Z`).join(' ')
/** Where a building stands and which way it is turned: everything in it is drawn from there. */
export const standsAt = (b: Building) => `translate(${b.origin.x} ${b.origin.y}) rotate(${b.rotation})`
/** For one that is turned round on its site: what turns the words in it back, so that they are read the right way up (styles.css). */
export const wordsUp = (b: Building) => (b.rotation % 360 ? { className: 'plan-turned', style: { '--up': `${-b.rotation}deg` } as CSSProperties } : {})

interface RoomsProps {
  level: Level
  /** The storey being drawn on, whose rooms can be pressed; the one below it, as a guide; or that of a building beside it. */
  as: 'here' | 'below' | 'beside'
  sel?: ID
  /** The one its name is being changed for. */
  naming?: ID
  /** The one somebody has just been brought to. */
  target?: ID
  /** The colours of what the floors are finished in, where those are on show. */
  tints?: Tints
}
export const Rooms = memo(function Rooms({ level, as, sel, naming, target, tints }: RoomsProps) {
  const ghost = as === 'below'
  const loose = (r: Room) => !!r.open || r.source === 'zone'
  // each is the floor that is its own, so that one inside another can be seen and pressed whichever was drawn first; and
  // over those the spaces that are only marked out, the smallest on top
  const size = (r: Room) => Math.abs(polyArea(r.poly))
  const order = [...level.rooms].sort((a, b) => Number(loose(a)) - Number(loose(b)) || size(b) - size(a))
  return (
    <g opacity={ghost ? 0.4 : as === 'here' ? 1 : 0.45}>
      {order.map((r) => {
        const isSel = sel === r.id || naming === r.id
        const ring = isSel || target === r.id
        return (
          <path
            key={r.id}
            data-hit={as === 'here' ? `room:${r.id}` : undefined}
            d={outline(ghost ? [r.poly] : roomFloor(level, r).flat())}
            fillRule="evenodd"
            fill={ghost ? 'none' : (!r.tint && tints?.(r.floor)) || roomColor(r)}
            fillOpacity={ghost ? 0 : isSel ? 0.42 : r.tint ? 0.12 : loose(r) ? 0.16 : 0.24}
            stroke={ghost ? 'var(--faint)' : ring ? 'var(--accent)' : loose(r) ? (r.source === 'zone' && r.tint) || 'var(--faint)' : 'none'}
            strokeWidth={ring ? 2.5 : r.source === 'zone' && r.tint ? 2 : 1}
            strokeDasharray={ghost || loose(r) ? (r.tint ? '9 5' : '5 4') : undefined}
            vectorEffect="non-scaling-stroke"
          />
        )
      })}
    </g>
  )
})

/** `pick`: the walls that have been drawn by hand, when they can be pressed. */
export const Walls = memo(function Walls({ walls, openings, pick, sel, k }: { walls: WallSeg[]; openings?: Opening[]; pick?: Wall[]; sel?: ID; k: number }) {
  const px = (n: number) => n / k
  return (
    <g>
      <GlassWalls walls={walls} k={k} />
      {walls.map((w, i) => (w.make ? null : <line key={i} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="var(--plan-wall)" strokeWidth={Math.max(w.thickness, px(2))} strokeLinecap="square" />))}
      {pick?.map((w) => <line key={w.id} data-hit={`wall:${w.id}`} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="transparent" strokeWidth={Math.max(0.3, px(16))} strokeLinecap="butt" style={{ cursor: 'pointer' }} />)}
      {openings?.map((o) => {
        const isSel = sel === o.id
        const hw = o.width / 2
        const t = Math.max(0.26, px(4), throughWall(walls, o) + 0.01)
        const marks = doorMarks(o, t / 2, sideOut(walls, o))
        return (
          <g key={o.id} transform={`translate(${o.x} ${o.y}) rotate(${deg(o.angle)})`} data-hit={`opening:${o.id}`} style={{ cursor: 'pointer' }}>
            <rect x={-hw} y={-t / 2} width={o.width} height={t} fill="var(--plan-bg)" />
            {marks && <PlanMarks marks={marks} glazed={o.kind === 'window'} sel={isSel} />}
            {!marks && o.kind === 'window' && (
              <>
                <rect x={-hw} y={-t / 2} width={o.width} height={t} fill="var(--blue-soft)" stroke={isSel ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <line x1={-hw} y1={0} x2={hw} y2={0} stroke={isSel ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              </>
            )}
            {!marks && o.kind === 'door' && (
              <g transform={o.swing ? 'scale(1 -1)' : undefined}>
                {hungOn(o).map(({ end, long }) => (
                  <g key={end}>
                    <path d={`M ${end * hw} ${long} A ${long} ${long} 0 0 ${end < 0 ? 0 : 1} ${end * (hw - long)} 0`} fill="none" stroke={isSel ? 'var(--accent)' : 'var(--muted)'} strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
                    <line x1={end * hw} y1={0} x2={end * hw} y2={long} stroke={isSel ? 'var(--accent)' : 'var(--plan-wall)'} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  </g>
                ))}
              </g>
            )}
            {o.kind === 'gap' && <line x1={-hw} y1={0} x2={hw} y2={0} stroke={isSel ? 'var(--accent)' : 'var(--faint)'} strokeWidth={1.2} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
            <rect x={-hw} y={-px(12)} width={o.width} height={px(24)} fill="transparent" />
          </g>
        )
      })}
    </g>
  )
})

interface StairProps {
  st: Stair
  /** From this floor to the one it goes up to, metres. */
  rise: number
  k: number
  /** Coming up from the storey below: the opening they come up through here, which is as much of them as is drawn. */
  well?: Vec2[]
  /** There to be pressed. */
  live?: boolean
  sel?: boolean
  target?: boolean
}
/** A staircase: every step, landing and winder, a line of travel with its arrow, and UP or DN. */
export const StairMark = memo(function StairMark({ st, rise, k, well, live, sel, target }: StairProps) {
  const px = (n: number) => n / k
  const lay = stairLayout(st, stairCount(st, rise))
  const down = !!well
  const line = sel || target ? 'var(--accent)' : 'var(--muted)'
  // start the line of travel a little way onto the first step there is
  const path = well ? wayDown(lay, well) : [...lay.path]
  if (path.length > 1) path[0] = add(path[0], mul(norm(sub(path[1], path[0])), Math.min(0.12, dist(path[0], path[1]) / 3)))
  const tip = path[path.length - 1]
  const from = path[path.length - 2] ?? tip
  const ad = norm(sub(tip, from))
  const an = v(-ad.y, ad.x)
  const ah = Math.min(0.2, st.width * 0.28)
  const head = [tip, add(sub(tip, mul(ad, ah)), mul(an, ah * 0.5)), sub(sub(tip, mul(ad, ah)), mul(an, ah * 0.5))]
  const start = path[0]
  // the way down starts at the edge of the opening: its letters go on the inside of that, clear of the name of the landing
  const said = down && path[1] ? add(start, mul(norm(sub(path[1], start)), px(11))) : start
  return (
    <g opacity={down ? 0.75 : 1}>
      <g data-hit={live ? `stair:${st.id}` : undefined} style={{ cursor: live ? 'pointer' : undefined }}>
        <polygon points={corners(well ?? lay.outline)} fill="var(--plan-bg)" fillOpacity={down ? 0.5 : 0.92} stroke="none" />
        {(well ? stepsIn(lay, well).map((poly) => ({ poly, kind: 'step' })) : lay.treads).map((t, i) => (
          <polygon key={i} points={corners(t.poly)} fill={t.kind === 'landing' ? 'var(--accent-soft)' : 'none'} fillOpacity={0.5} stroke="var(--faint)" strokeWidth={1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        ))}
        <polygon points={corners(well ?? lay.outline)} fill="none" stroke={line} strokeWidth={sel || target ? 2.5 : 1.4} strokeDasharray={down ? '5 4' : undefined} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <polyline points={corners(path)} fill="none" stroke={line} strokeWidth={1.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <polygon points={corners(head)} fill={line} />
        <circle cx={start.x} cy={start.y} r={Math.min(0.05, st.width * 0.08)} fill={line} />
      </g>
      {/* step numbers while it is being edited, so "one step, then the turn" can be checked at a glance */}
      {sel &&
        !down &&
        st.going * k > 9 &&
        lay.treads.map((t, i) => {
          const c = centroid(t.poly)
          return (
            <text key={i} x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central" fontSize={px(9)} className="plan-dim" pointerEvents="none" style={{ fill: 'var(--muted)' }}>
              {t.kind === 'landing' && t.i === lay.treads[i - 1]?.i ? '' : t.i}
            </text>
          )
        })}
      {k > 22 && (
        <text x={said.x} y={said.y} dy={down ? 0 : -px(6)} textAnchor="middle" dominantBaseline={down ? 'central' : undefined} fontSize={px(9.5)} className="plan-dim" pointerEvents="none">
          {down ? 'DN' : 'UP'}
        </text>
      )}
    </g>
  )
})

/** One that is not being drawn in: its ground floor in outline, and its name. */
export const OtherBuilding = memo(function OtherBuilding({ b, hit, k }: { b: Building; hit: string; k: number }) {
  const lv = b.levels[0]
  const pts = levelPoints(lv, b)
  const bb = pts.length ? bbox(pts) : undefined
  return (
    <g transform={standsAt(b)} data-hit={hit} style={{ cursor: 'pointer' }}>
      <Rooms level={lv} as="beside" />
      <g opacity={0.45}>
        <Walls walls={wallsDrawn(lv)} k={k} />
        <Overhead building={b} level={lv} />
      </g>
      {bb && (
        <g {...wordsUp(b)}>
          <text x={(bb.minX + bb.maxX) / 2} y={bb.minY - 8 / k} textAnchor="middle" fontSize={12 / k} className="plan-room-sub" style={{ fontWeight: 700 }}>
            {b.name}
          </text>
        </g>
      )}
    </g>
  )
})

/** Roads, paths and yards. */
export const Roads = memo(function Roads({ list, live, sel, k, labels, tints }: { list: Road[]; /** They can be pressed. */ live: boolean; sel?: ID; k: number; labels: boolean; tints?: Tints }) {
  const px = (n: number) => n / k
  return (
    <g className="plan-roads">
      {list.map((r) => {
        const area = r.kind === 'parking'
        const isSel = sel === r.id
        const laid = tints?.(r.look)
        const d = r.pts.map((q, i) => `${i ? 'L' : 'M'} ${q.x} ${q.y}`).join(' ') + (area ? ' Z' : '')
        const half = Math.floor((r.pts.length - 1) / 2)
        const mid = area ? centroid(r.pts) : r.pts.length > 1 ? lerp(r.pts[half], r.pts[half + 1], 0.5) : r.pts[0]
        return (
          <g key={r.id} data-hit={live ? `road:${r.id}` : undefined} style={live ? { cursor: 'pointer' } : { pointerEvents: 'none' }}>
            {area ? (
              <path d={d} className={`plan-road yard ${isSel ? 'sel' : ''}`} strokeWidth={px(isSel ? 2.5 : 1.2)} style={{ fill: laid }} />
            ) : (
              <>
                {isSel && <path d={d} fill="none" stroke="var(--accent)" strokeWidth={r.width + px(6)} strokeLinejoin="round" strokeLinecap="butt" opacity={0.7} />}
                <path d={d} fill="none" className={`plan-road ${r.kind}`} strokeWidth={Math.max(r.width, px(3))} strokeLinejoin="round" strokeLinecap="butt" style={{ stroke: laid }} />
                {r.kind === 'road' && r.width * k > 14 && <path d={d} fill="none" className="plan-road-mark" strokeWidth={px(1.4)} strokeDasharray={`${2} ${3}`} />}
              </>
            )}
            {labels && mid && (
              <text x={mid.x} y={mid.y + px(4)} textAnchor="middle" fontSize={px(11)} className="plan-road-label">
                {r.width * k > 60 || area ? r.name : (r.code ?? r.name)}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
})
