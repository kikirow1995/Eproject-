// The symbols of the plan, scaled by the caller: the items as `marks.tsx` has them, the boards, what is on the register,
// and what has been observed.

import type { ReactNode } from 'react'
import { switchWay, type Way } from '../model/lighting'
import type { Point, Project } from '../model/types'
import { markOf } from './marks'

const NS = { vectorEffect: 'non-scaling-stroke' as const, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const PAPER = 'var(--plan-bg)'

export function PointSymbol(props: {
  kind: string
  color: string
  selected?: boolean
  dim?: boolean
  /** From `turnOf`. The letters stay upright. */
  turn?: number
  /** What the wiring makes of a switch. Undefined: what it was put in as. */
  way?: Way
  /** A fan that is running. */
  spin?: boolean
}): ReactNode {
  const { kind, color } = props
  const mark = markOf(kind)
  const turn = mark.turns ? (props.turn ?? 0) : 0
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  const sw = props.selected ? 2.6 : 1.8
  const pen = { stroke: color, strokeWidth: sw, ...NS }
  const fine = { ...pen, strokeWidth: sw * 0.72 }
  const words: ReactNode[] = []
  const drawn = mark.draw({
    open: { ...pen, fill: PAPER },
    thin: { ...fine, fill: PAPER },
    line: { ...pen, fill: 'none' },
    fine: { ...fine, fill: 'none' },
    solid: { ...pen, fill: color },
    dot: { fill: color },
    onSolid: { ...pen, stroke: PAPER, fill: 'none' },
    say: (t, size, x = 0, y = 0, onSolid) => {
      words.push(
        <text key={t} x={x * cos - y * sin} y={x * sin + y * cos + size * 0.055} textAnchor="middle" dominantBaseline="middle" fontSize={size} fontWeight={800} fill={onSolid ? PAPER : color} style={{ pointerEvents: 'none' }}>
          {t}
        </text>,
      )
      return null
    },
    turning: (what) => (props.spin ? <g className="op-spin">{what}</g> : what),
    way: props.way ?? (kind === 'switch-2way' ? 'two-way' : kind === 'switch-int' ? 'intermediate' : undefined),
  })
  return (
    <g opacity={props.dim ? 0.35 : 1}>
      {turn ? <g transform={`rotate(${turn})`}>{drawn}</g> : drawn}
      {words}
    </g>
  )
}

export function BoardSymbol(props: { color?: string; selected?: boolean; pillar?: boolean }): ReactNode {
  const c = props.color ?? 'var(--plan-text)'
  // a feeder pillar stands on its own out of doors: a cabinet seen from above, with its doors
  if (props.pillar)
    return (
      <g>
        <rect x={-1.25} y={-0.8} width={2.5} height={1.6} rx={0.2} stroke={c} strokeWidth={props.selected ? 2.8 : 2} fill="var(--plan-bg)" vectorEffect="non-scaling-stroke" />
        <path d="M -1.25 0.8 L 1.25 -0.8 L 1.25 0.8 Z" fill={c} />
        <rect x={-1.6} y={-1.15} width={3.2} height={2.3} rx={0.3} stroke={c} strokeWidth={1.2} strokeDasharray="3 2" fill="none" vectorEffect="non-scaling-stroke" />
      </g>
    )
  return (
    <g>
      <rect x={-1.25} y={-0.8} width={2.5} height={1.6} rx={0.12} stroke={c} strokeWidth={props.selected ? 2.8 : 2} fill="var(--plan-bg)" vectorEffect="non-scaling-stroke" />
      <path d="M -1.25 0.8 L 1.25 -0.8 L 1.25 0.8 Z" fill={c} />
    </g>
  )
}

export function AssetSymbol(props: { color: string; selected?: boolean; letter: string }): ReactNode {
  return (
    <g>
      <path d="M 0 -1.05 L 0.95 -0.5 L 0.95 0.5 L 0 1.05 L -0.95 0.5 L -0.95 -0.5 Z" fill={props.color} fillOpacity={0.25} stroke={props.color} strokeWidth={props.selected ? 2.8 : 1.8} vectorEffect="non-scaling-stroke" />
      <text x={0} y={0.06} textAnchor="middle" dominantBaseline="middle" fontSize={0.85} fontWeight={800} fill={props.color} style={{ pointerEvents: 'none' }}>
        {props.letter}
      </text>
    </g>
  )
}

export const OBS_COLOR: Record<string, string> = { C1: '#ff3b4e', C2: '#ff7a1a', C3: '#f5c518', FI: '#b48cff', NOTE: '#4cc2ff' }

export function ObsSymbol(props: { code: string; selected?: boolean }): ReactNode {
  const c = OBS_COLOR[props.code] ?? '#4cc2ff'
  return (
    <g>
      <path d="M 0 -1.15 L 1.1 0.85 L -1.1 0.85 Z" fill={c} stroke={props.selected ? '#fff' : 'rgba(0,0,0,.55)'} strokeWidth={props.selected ? 2.4 : 1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <text x={0} y={0.25} textAnchor="middle" dominantBaseline="middle" fontSize={0.72} fontWeight={900} fill="#111" style={{ pointerEvents: 'none' }}>
        {props.code === 'NOTE' ? 'i' : props.code}
      </text>
    </g>
  )
}

/** The same of an item on the drawing: a switch is drawn as what its wiring has made it. */
export const ItemIcon = ({ p, pt, ...as }: { p: Project; pt: Point; color?: string; size?: number }) => <KindIcon kind={pt.kind} way={switchWay(p, pt.id)} {...as} />

/** Small inline icon of a point symbol for menus and lists. */
export function KindIcon(props: { kind: string; color?: string; size?: number; way?: Way }) {
  const s = props.size ?? 26
  return (
    <svg width={s} height={s} viewBox="-1.32 -1.32 2.64 2.64" style={{ flex: '0 0 auto', ['--plan-bg' as string]: 'var(--panel)' }}>
      <PointSymbol kind={props.kind} color={props.color ?? 'var(--muted)'} way={props.way} />
    </svg>
  )
}
