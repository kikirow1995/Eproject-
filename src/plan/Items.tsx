// The things that stand on the plan — items, boards, equipment, notes and cables — each drawn by its symbol, and again
// only when something about that one has changed.

import { memo } from 'react'
import { catOf } from '../model/assets'
import { FAN_SWEEP, pointKind } from '../model/catalog'
import { isCeilingFan, type Way } from '../model/lighting'
import type { Asset, Board, Cable, ID, Point, Vec2, Wish } from '../model/types'
import { OTHER, WISH_COLOR } from '../model/wishes'
import { NAMED_FROM, boardOff, boardWords, equipAt, letterAt, nameAt, offWall, symSize, turnOf } from './marks'
import { AssetSymbol, BoardSymbol, PointSymbol } from './symbols'

const deg = (r: number) => (r * 180) / Math.PI

/** A cable as it is drawn on the plan. */
export interface DrawnCable {
  id: ID
  d: string
  /** Its corners, the way of the site. */
  pts: Vec2[]
  /** The parts of it in the ceiling or under the floor that is being looked at. */
  dIn: string
  risers: { at: Vec2; up: boolean }[]
  color: string
  role: Cable['role']
  cores: number
  tag: string
  circuitId: ID
  issue?: 'fail' | 'warn'
  mid: Vec2
}

/** One cable on the plan. Drawn again only when something about it has changed, not for every move of the mouse. */
export const CableLine = memo(function CableLine({ c, k, selected, lit, inVoid, work }: { c: DrawnCable; k: number; selected: boolean; lit: boolean; inVoid: boolean; work?: 'hot' | 'dead' }) {
  const px = (n: number) => n / k
  // a switch drop is dashed, a switched feed dash-dotted, and anything with three cores is a double line
  const dash = c.role === 'switch' ? '5 4' : c.role === 'switched' ? '9 3 2 3' : undefined
  const w = (selected ? 3 : 2) + (c.cores > 2 ? 2.6 : 0)
  return (
    <g data-hit={`cable:${c.id}`} style={{ cursor: 'pointer' }} opacity={work === 'dead' ? 0.22 : undefined}>
      {work === 'hot' && <path d={c.d} className="op-hot" strokeWidth={w + 4.5} vectorEffect="non-scaling-stroke" />}
      {(selected || lit) && <path d={c.d} stroke={lit ? 'var(--bad)' : '#fff'} strokeWidth={w + 5} opacity={0.55} vectorEffect="non-scaling-stroke" />}
      {inVoid ? (
        <>
          {/* what is not in this space is only hinted at; what is in it is drawn in full */}
          <path d={c.d} stroke={c.color} strokeWidth={1.2} strokeDasharray="2 5" vectorEffect="non-scaling-stroke" opacity={0.4} />
          {c.dIn && <path d={c.dIn} stroke={c.color} strokeWidth={w + 0.6} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />}
        </>
      ) : (
        <path d={c.d} stroke={c.color} strokeWidth={w} strokeDasharray={dash} vectorEffect="non-scaling-stroke" opacity={0.92} />
      )}
      {c.cores > 2 && <path d={inVoid ? c.dIn || 'M0 0' : c.d} stroke="var(--plan-bg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
      <path d={c.d} stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" />
      {c.tag && k > 55 && (
        <text x={c.mid.x} y={c.mid.y - px(6)} textAnchor="middle" fontSize={px(9)} className="plan-cable-tag" fill={c.color}>
          {c.tag}
        </text>
      )}
      {c.issue && (
        <g transform={`translate(${c.mid.x} ${c.mid.y}) scale(${px(1)})`}>
          <path d="M 0 -9 L 9 7 L -9 7 Z" fill={c.issue === 'fail' ? 'var(--bad)' : 'var(--warn)'} stroke="var(--plan-bg)" strokeWidth={1.5} strokeLinejoin="round" />
          <text x={0} y={5} textAnchor="middle" fontSize={11} fontWeight={900} fill="#111">
            !
          </text>
        </g>
      )}
    </g>
  )
})

/** A note put down on the plan: a slip of paper with its corner turned up, in the colour of the kind of note it is. */
export const NoteMark = memo(function NoteMark({ color, selected }: { color: string; selected: boolean }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M -0.95 -0.95 H 0.95 V 0.3 L 0.3 0.95 H -0.95 Z" fill={color} stroke={selected ? '#fff' : 'rgba(0,0,0,.55)'} strokeWidth={selected ? 2.4 : 1} vectorEffect="non-scaling-stroke" />
      <path d="M 0.95 0.3 H 0.3 V 0.95 Z" fill="rgba(0,0,0,.35)" />
      <path d="M -0.5 -0.4 H 0.5 M -0.5 0 H 0.5 M -0.5 0.4 H 0" stroke="#111" strokeWidth={1.3} fill="none" vectorEffect="non-scaling-stroke" />
    </g>
  )
})

/** Something a customer would like: a plus in a ring. */
const WishMark = ({ selected }: { selected: boolean }) => (
  <g strokeLinecap="round">
    <circle r={0.92} fill={WISH_COLOR} stroke={selected ? '#fff' : 'rgba(0,0,0,.6)'} strokeWidth={selected ? 2.4 : 1.2} vectorEffect="non-scaling-stroke" />
    <path d="M 0 -0.45 V 0.45 M -0.45 0 H 0.45" stroke="#0b1a14" strokeWidth={2.2} vectorEffect="non-scaling-stroke" />
  </g>
)

/** Something a customer would like, drawn as it would be if it were there, with a mark on it to say that it is not. `flat`: how big on a wall that is being looked at. */
export const WishItem = memo(function WishItem({ w, k, selected, out = 0, flat }: { w: Wish; k: number; selected: boolean; out?: number; flat?: number }) {
  const sym = flat ?? symSize(k)
  if (w.kind === OTHER)
    return (
      <g data-hit={`wish:${w.id}`} transform={`translate(${w.x} ${w.y})`} style={{ cursor: 'pointer' }}>
        <g transform={`scale(${sym * 1.05})`}>
          <WishMark selected={selected} />
        </g>
        <circle r={15 / k} fill="transparent" />
      </g>
    )
  const off = flat ? { x: 0, y: 0 } : offWall(w.kind, w.angle, sym, out)
  return (
    <g data-hit={`wish:${w.id}`} transform={`translate(${w.x + off.x} ${w.y + off.y})`} style={{ cursor: 'pointer' }}>
      <circle r={sym * 1.75} fill={selected ? 'var(--blue-soft)' : `${WISH_COLOR}29`} stroke={selected ? 'var(--blue)' : WISH_COLOR} strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      <g transform={`scale(${sym})`}>
        <PointSymbol kind={w.kind} color={WISH_COLOR} selected={selected} turn={flat ? undefined : turnOf(w.kind, w.angle)} />
      </g>
      <g transform={`translate(${sym * 1.35} ${-sym * 1.35}) scale(${sym * 0.62})`}>
        <WishMark selected={false} />
      </g>
      <circle r={15 / k} fill="transparent" />
    </g>
  )
})

/** One item on the plan, drawn again only when something about it has changed. */
export const PointItem = memo(function PointItem(props: {
  pt: Point
  k: number
  color: string
  dim: boolean
  selected: boolean
  /** A cable is being drawn from it, or the next item will be wired from it. */
  from: boolean
  target: boolean
  /** Works, or is worked by, what is selected. */
  tied: boolean
  letter?: string
  /** The side of it its letter goes, where it is not the usual one. */
  side?: number
  /** What the wiring makes of a switch. */
  way?: Way
  /** From where it is held out to the face of its wall, metres. */
  out: number
  labels: boolean
  inVoid: boolean
  /** While the switches are being worked: whether it is on, off or without a supply; a switch is there to be pressed. */
  work?: 'on' | 'off' | 'dead' | 'press' | 'pressed'
  spin?: boolean
}) {
  const { pt, k, color, dim, selected, from, inVoid, work } = props
  const px = (n: number) => n / k
  const sym = symSize(k)
  const wallM = pointKind(pt.kind).mount === 'wall'
  const off = offWall(pt.kind, pt.angle, sym, props.out)
  const name = nameAt(pt.kind, pt.angle, sym, props.letter ? px(11.5) : 0)
  return (
    <g data-hit={`point:${pt.id}`} transform={`translate(${pt.x + off.x} ${pt.y + off.y})`} style={{ cursor: 'pointer' }} opacity={work === 'dead' ? 0.35 : undefined}>
      {(work === 'press' || work === 'pressed') && <circle r={sym * 1.4} className={`op-ring ${work === 'pressed' ? 'on' : ''}`} vectorEffect="non-scaling-stroke" />}
      {work === 'on' && !props.spin && <circle r={sym * 1.5} className="op-lit" />}
      {(selected || from || props.target) && (
        <circle r={sym * 1.9} fill={from ? 'var(--accent-soft)' : 'var(--blue-soft)'} stroke={from ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeDasharray={selected ? undefined : '4 3'} />
      )}
      {!selected && props.tied && <circle r={sym * 1.7} fill="var(--tie-soft)" stroke="var(--tie)" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      {/* a ceiling fan: the sweep of its blades, to size */}
      {isCeilingFan(pt.kind) && <circle r={FAN_SWEEP} fill="none" stroke={color} strokeWidth={1} strokeDasharray="5 4" opacity={dim ? 0.2 : 0.55} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
      {/* from the ceiling, or from under the floor, what is on the walls is further off: drawn fainter */}
      <g transform={`scale(${sym})`} opacity={inVoid && wallM ? 0.62 : 1}>
        <PointSymbol kind={pt.kind} color={color} selected={selected} dim={dim} turn={turnOf(pt.kind, pt.angle)} way={props.way} spin={props.spin} />
      </g>
      <circle r={px(work ? 19 : 15)} fill="transparent" />
      {props.letter && (
        <text {...letterAt(pt.kind, pt.angle, sym, props.side)} fontSize={px(11.5)} className="plan-sw-letter">
          {props.letter}
        </text>
      )}
      {props.labels && k > NAMED_FROM && pt.label && !dim && !inVoid && (
        <text {...name} fontSize={px(9.5)} className="plan-pt-label">
          {pt.label}
        </text>
      )}
      {/* seen from the ceiling or from under the floor, something on a wall is a drop: how far up the wall it is */}
      {inVoid && wallM && k > 38 && !dim && (
        <text {...name} fontSize={px(9.5)} className="plan-pt-label plan-drop-tag">
          {Math.round(pt.h * 1000)} up
        </text>
      )}
    </g>
  )
})

/** A board, by its symbol against its wall. */
export const BoardItem = memo(function BoardItem({ b, k, out, selected, from, named, dim }: { b: Board; k: number; out: number; selected?: boolean; from: boolean; named: boolean; /** Only something else is to be seen. */ dim?: boolean }) {
  const sym = symSize(k)
  const pillar = b.kind === 'feeder-pillar'
  const off = boardOff(b, sym, out)
  return (
    <g data-hit={`board:${b.id}`} transform={`translate(${b.x + off.x} ${b.y + off.y})`} style={{ cursor: 'pointer' }} opacity={dim ? 0.25 : undefined}>
      {(selected || from) && <circle r={sym * 2.1} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
      <g transform={`rotate(${pillar ? 0 : deg(b.angle) - 90}) scale(${sym})`}>
        <BoardSymbol selected={selected} pillar={pillar} />
      </g>
      <circle r={16 / k} fill="transparent" />
      {named && (
        <text {...boardWords(b, sym)} fontSize={10 / k} className="plan-pt-label" style={{ fontWeight: 800 }}>
          {b.name}
        </text>
      )}
    </g>
  )
})

/** Something on the asset register that is not drawn as anything else: the ground it takes up, and its letter. */
export const AssetItem = memo(function AssetItem({ a, k, selected, named, side }: { a: Asset; k: number; selected: boolean; named: boolean; side?: number }) {
  const sym = symSize(k)
  const cat = catOf(a)
  const inset = Math.min(0.06, a.d * 0.2)
  return (
    <g data-hit={`asset:${a.id}`} transform={`translate(${a.x} ${a.y})`} style={{ cursor: 'pointer' }}>
      {/* as it stands, with its front to the room; its letter is upright whichever way that is */}
      <rect x={-a.w / 2} y={-a.d / 2} width={a.w} height={a.d} transform={`rotate(${deg(a.angle)})`} fill={cat.color} fillOpacity={0.18} stroke={cat.color} strokeWidth={1} vectorEffect="non-scaling-stroke" rx={0.03} />
      {/* the line along its front: it is all that says which way round a square one is */}
      {a.front && <path d={`M ${-a.w / 2 + inset} 0 H ${a.w / 2 - inset}`} transform={`rotate(${deg(a.angle)}) translate(0 ${a.d / 2 - inset})`} stroke={cat.color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />}
      <g transform={`scale(${sym * 0.95})`}>
        <AssetSymbol color={cat.color} selected={selected} letter={cat.label[0]} />
      </g>
      <circle r={15 / k} fill="transparent" />
      {named && (
        <text {...equipAt(sym, side)} fontSize={10 / k} className="plan-pt-label">
          {a.name}
        </text>
      )}
    </g>
  )
})
