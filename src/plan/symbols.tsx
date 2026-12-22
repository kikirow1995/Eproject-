// Plan symbols, drawn in a unit box (−1…1) and scaled by the caller. They
// follow the conventions of UK electrical layout drawings (BS EN 60617 style).

import type { ReactNode } from 'react'
import { pointKind } from '../model/catalog'

const NS = { vectorEffect: 'non-scaling-stroke' as const }

export function PointSymbol(props: { kind: string; color: string; selected?: boolean; dim?: boolean }): ReactNode {
  const { kind, color } = props
  const k = pointKind(kind)
  const stroke = color
  const sw = props.selected ? 2.6 : 1.8
  const common = { stroke, strokeWidth: sw, fill: 'var(--plan-bg)', ...NS }
  const text = (t: string, size = 0.85) => (
    <text x={0} y={0.05} textAnchor="middle" dominantBaseline="middle" fontSize={size} fontWeight={800} fill={stroke} style={{ pointerEvents: 'none' }}>
      {t}
    </text>
  )
  if (kind === 'socket1' || kind === 'socket2' || kind === 'socket-floor' || kind === 'commando') {
    // Semicircle on the wall with one stem per gang.
    return (
      <g opacity={props.dim ? 0.35 : 1}>
        <path d="M -0.8 -0.5 A 0.8 0.8 0 0 0 0.8 -0.5 Z" {...common} fill={color} fillOpacity={0.9} />
        {kind === 'socket2' ? (
          <>
            <line x1={-0.3} y1={0.3} x2={-0.3} y2={0.95} {...common} />
            <line x1={0.3} y1={0.3} x2={0.3} y2={0.95} {...common} />
          </>
        ) : (
          <line x1={0} y1={0.3} x2={0} y2={0.95} {...common} />
        )}
        {kind === 'socket-floor' && <rect x={-1} y={-0.75} width={2} height={1.85} rx={0.2} {...common} fill="none" />}
        {kind === 'commando' && <circle cx={0} cy={-0.1} r={0.22} fill="var(--plan-bg)" />}
      </g>
    )
  }
  if (kind === 'ceiling-fan' || kind === 'ceiling-fan-light') {
    // a fan seen from below: four blades round the motor, with the lamp's cross in the middle where it has one
    return (
      <g opacity={props.dim ? 0.35 : 1}>
        <circle r={1.15} stroke={stroke} strokeWidth={1.1} strokeDasharray="3 2" fill="var(--plan-bg)" {...NS} />
        {[45, 135, 225, 315].map((a) => (
          <path key={a} d="M 0.12 -0.12 Q 0.62 -0.36 1.0 -0.2 Q 1.08 0 1.0 0.2 Q 0.62 0.1 0.12 0.12 Z" transform={`rotate(${a})`} {...common} strokeWidth={sw * 0.7} fill={color} fillOpacity={0.45} />
        ))}
        <circle r={kind === 'ceiling-fan-light' ? 0.42 : 0.22} {...common} fill={kind === 'ceiling-fan-light' ? 'var(--plan-bg)' : color} />
        {kind === 'ceiling-fan-light' && <path d="M -0.29 -0.29 L 0.29 0.29 M -0.29 0.29 L 0.29 -0.29" {...common} fill="none" />}
      </g>
    )
  }
  if (kind === 'fan-control') {
    return (
      <g opacity={props.dim ? 0.35 : 1}>
        <circle r={0.75} {...common} />
        <path d="M -0.42 0.32 A 0.53 0.53 0 1 1 0.42 0.32" {...common} fill="none" />
        <line x1={0} y1={0} x2={0.3} y2={-0.34} {...common} />
      </g>
    )
  }
  if (k.group === 'Lighting') {
    if (kind === 'batten')
      return (
        <g opacity={props.dim ? 0.35 : 1}>
          <rect x={-1.5} y={-0.32} width={3} height={0.64} rx={0.14} {...common} fill={color} fillOpacity={0.35} />
          <line x1={-1.5} y1={0} x2={1.5} y2={0} {...common} />
        </g>
      )
    const r = kind === 'downlight' ? 0.55 : 0.8
    const em = kind === 'emergency-light' || kind === 'exit-sign'
    return (
      <g opacity={props.dim ? 0.35 : 1}>
        {em ? <rect x={-0.8} y={-0.8} width={1.6} height={1.6} rx={0.15} {...common} fill={color} fillOpacity={0.3} /> : <circle r={r} {...common} fill={color} fillOpacity={kind === 'downlight' ? 0.55 : 0.2} />}
        <line x1={-r * 0.7} y1={-r * 0.7} x2={r * 0.7} y2={r * 0.7} {...common} />
        <line x1={-r * 0.7} y1={r * 0.7} x2={r * 0.7} y2={-r * 0.7} {...common} />
        {(kind === 'wall-light' || kind === 'outside-light' || kind === 'floodlight') && <path d="M -0.8 0 A 0.8 0.8 0 0 0 0.8 0 Z" fill={color} fillOpacity={0.7} transform="rotate(180)" />}
      </g>
    )
  }
  if (k.control && (kind.startsWith('switch') || kind === 'dimmer' || kind === 'pull-cord')) {
    return (
      <g opacity={props.dim ? 0.35 : 1}>
        <circle r={0.42} {...common} fill={color} />
        <path d="M 0.3 -0.3 L 0.95 -0.95 L 1.3 -0.6" {...common} fill="none" />
        {(kind === 'switch2' || kind === 'switch3' || kind === 'switch-2way') && <path d="M -0.3 -0.3 L -0.95 -0.95 L -1.3 -0.6" {...common} fill="none" />}
        {kind === 'switch3' && <path d="M 0 -0.42 L 0 -1.34 L 0.5 -1.34" {...common} fill="none" />}
        {kind === 'dimmer' && <path d="M -0.9 0.9 L 0.9 0.9 L 0.9 0.4 Z" fill={color} />}
        {kind === 'pull-cord' && <line x1={0} y1={0.42} x2={0} y2={1.1} {...common} strokeDasharray="3 2" />}
      </g>
    )
  }
  if (kind === 'spike-light' || kind === 'post-lantern' || kind === 'deck-light') {
    // garden lights, seen from above: a small lamp — on a spike, on a post, or let into the deck
    const r = kind === 'post-lantern' ? 0.7 : 0.5
    return (
      <g opacity={props.dim ? 0.35 : 1}>
        {kind === 'spike-light' && <path d="M 0 0.5 L 0 1.25 M -0.3 0.95 L 0 1.25 L 0.3 0.95" {...common} fill="none" />}
        {kind === 'post-lantern' && <rect x={-1.0} y={-1.0} width={2} height={2} transform="rotate(45)" stroke={stroke} strokeWidth={1.1} fill="none" {...NS} />}
        {kind === 'deck-light' && <circle r={0.85} stroke={stroke} strokeWidth={1.1} strokeDasharray="2 2" fill="none" {...NS} />}
        <circle r={r} {...common} fill={color} fillOpacity={0.45} />
        <line x1={-r * 0.7} y1={-r * 0.7} x2={r * 0.7} y2={r * 0.7} {...common} />
        <line x1={-r * 0.7} y1={r * 0.7} x2={r * 0.7} y2={-r * 0.7} {...common} />
      </g>
    )
  }
  if (kind === 'lamp-post' || kind === 'flood-mast' || kind === 'bollard-light') {
    // a column seen from above: the lantern's cross in a ring, with the arm it hangs from
    const r = kind === 'bollard-light' ? 0.55 : 0.85
    return (
      <g opacity={props.dim ? 0.35 : 1}>
        {kind === 'lamp-post' && <line x1={0} y1={0} x2={1.5} y2={0} {...common} strokeWidth={sw + 1} />}
        {kind === 'flood-mast' && <path d="M -1.35 -1.0 L 0 0 L 1.35 -1.0" {...common} fill="none" />}
        <circle r={r} {...common} fill={color} fillOpacity={0.25} />
        <line x1={-r * 0.7} y1={-r * 0.7} x2={r * 0.7} y2={r * 0.7} {...common} />
        <line x1={-r * 0.7} y1={r * 0.7} x2={r * 0.7} y2={-r * 0.7} {...common} />
        {kind !== 'bollard-light' && <circle r={r + 0.35} stroke={stroke} strokeWidth={1.1} fill="none" {...NS} />}
        {kind === 'bollard-light' && <rect x={-0.8} y={-0.8} width={1.6} height={1.6} rx={0.2} stroke={stroke} strokeWidth={1.1} fill="none" {...NS} />}
      </g>
    )
  }
  const round = k.group === 'Fire & safety' || kind === 'jb' || kind === 'motor' || kind === 'pir' || kind === 'cctv-column' || kind === 'pump'
  return (
    <g opacity={props.dim ? 0.35 : 1}>
      {round ? <circle r={0.9} {...common} /> : <rect x={-0.95} y={-0.75} width={1.9} height={1.5} rx={0.22} {...common} />}
      {text(k.short, k.short.length > 2 ? 0.62 : 0.8)}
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

/** Small inline icon of a point symbol for menus and lists. */
export function KindIcon(props: { kind: string; color?: string; size?: number }) {
  const s = props.size ?? 26
  return (
    <svg width={s} height={s} viewBox="-1.7 -1.5 3.4 3" style={{ flex: '0 0 auto', ['--plan-bg' as string]: 'var(--panel)' }}>
      <PointSymbol kind={props.kind} color={props.color ?? 'var(--muted)'} />
    </svg>
  )
}
