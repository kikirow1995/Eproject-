// The take-off: every length of cable, accessory, device and board on the drawing, counted.

import { CABLE_TYPE } from '../elec/bs7671'
import { cableSize } from '../elec/cables'
import { cableLength } from '../elec/routes'
import { pointKind } from './catalog'
import { JOINT, cableMakeup, connectorCount } from './lighting'
import type { Circuit, ID, Project } from './types'

export type MatGroup = 'cable' | 'item' | 'device' | 'board' | 'connector'

export interface MatRow {
  /** The same thing has the same key on every job, so a price put against it is found again. */
  key: string
  group: MatGroup
  label: string
  /** Metres for cable, a count for everything else. */
  qty: number
  /** For an item, the kind of point it is. */
  kind?: string
}

export const MAT_GROUPS: { id: MatGroup; title: string; unit: string }[] = [
  { id: 'board', title: 'Boards', unit: '' },
  { id: 'device', title: 'Protective devices', unit: '' },
  { id: 'cable', title: 'Cable', unit: 'm' },
  { id: 'item', title: 'Accessories and equipment', unit: '' },
  { id: 'connector', title: 'Connectors', unit: '' },
]

export const deviceName = (c: Circuit): string =>
  `${c.ocpd.type} ${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} A${c.ocpd.type === 'RCBO' ? ` ${c.rcdIdn} mA type ${c.rcdType}` : ''}${c.phase === '3P' ? ' three-phase' : ''}${c.afdd ? ' + AFDD' : ''}`

/** Everything on the drawing, or only what belongs to some of its circuits. */
export function takeOff(p: Project, only?: ReadonlySet<ID>): MatRow[] {
  const rows = new Map<string, MatRow>()
  const add = (key: string, group: MatGroup, label: string, qty: number, kind?: string) => {
    const r = rows.get(key)
    if (r) r.qty += qty
    else rows.set(key, { key, group, label, qty, ...(kind ? { kind } : {}) })
  }
  const circuits = new Map(p.circuits.map((c) => [c.id, c]))
  const wanted = (id: ID | undefined) => !only || (!!id && only.has(id))
  for (const cb of p.cables) {
    const c = circuits.get(cb.circuitId)
    if (!c || !wanted(c.id)) continue
    const z = cableSize(c, cb)
    const t = CABLE_TYPE[z.type]
    const m = cableMakeup(p, cb)
    const what = cb.spec?.name || (z.type === 'te' ? m.name : `${t.label}, ${m.name}`)
    const label = `${what} — ${z.csa}${t.cpc || z.type.startsWith('singles') ? `/${z.cpc}` : ''} mm²`
    add(`cable:${label}`, 'cable', label, cableLength(p, cb, c))
  }
  for (const pt of p.points) if (wanted(pt.circuitId)) add(`item:${pt.kind}`, 'item', pointKind(pt.kind).label, 1, pt.kind)
  for (const c of p.circuits) if (wanted(c.id)) add(`device:${deviceName(c)}`, 'device', deviceName(c), 1)
  // a board is part of the whole job, not of any one circuit
  if (!only)
    for (const b of p.boards) {
      const label = b.kind === 'consumer-unit' || b.kind === 'distribution-board' ? `${b.kind === 'consumer-unit' ? 'Consumer unit' : 'Distribution board'}, ${b.ways} way${b.phases === 3 ? ', three-phase' : ''}${b.spd ? ' with SPD' : ''}` : { 'switch-fuse': 'Switch-fuse', isolator: 'Isolator', meter: 'Meter position', 'feeder-pillar': 'Feeder pillar' }[b.kind]
      if (b.kind !== 'meter') add(`board:${label}`, 'board', label, 1)
    }
  for (const [k, n] of connectorCount(p, only)) add(`connector:${k}`, 'connector', JOINT[k].label, n)
  const at = Object.fromEntries(MAT_GROUPS.map((g, i) => [g.id, i])) as Record<MatGroup, number>
  return [...rows.values()].map((r) => (r.group === 'cable' ? { ...r, qty: Math.ceil(r.qty - 1e-6) } : r)).sort((a, b) => at[a.group] - at[b.group] || a.label.localeCompare(b.label))
}

/** How cable is bought: reels of the everyday sizes, and anything armoured or heavy cut to length. */
const REELS = [100, 50, 25]
const cutToLength = (label: string): boolean => /armoured|SWA/i.test(label) || (Number(/— ([\d.]+)/.exec(label)?.[1]) || 0) >= 10

/** What to ask for to have this many metres: "1 × 100 m and 1 × 50 m", or "38 m, cut to length". */
export function buyLength(label: string, metres: number): string {
  if (cutToLength(label)) return `${Math.ceil(metres)} m, cut to length`
  const out: { n: number; reel: number }[] = []
  let left = Math.ceil(metres)
  for (const reel of REELS) {
    const n = Math.floor(left / reel)
    if (n) out.push({ n, reel })
    left -= n * reel
  }
  // what is left over takes the smallest reel that covers it
  if (left > 0) {
    const reel = [...REELS].reverse().find((r) => r >= left)!
    const had = out.find((x) => x.reel === reel)
    if (had) had.n++
    else out.push({ n: 1, reel })
  }
  // two of one size are one of the next
  for (const small of [25, 50]) {
    const two = out.find((x) => x.reel === small && x.n === 2)
    if (!two) continue
    out.splice(out.indexOf(two), 1)
    const next = out.find((x) => x.reel === small * 2)
    if (next) next.n++
    else out.push({ n: 1, reel: small * 2 })
  }
  out.sort((a, b) => b.reel - a.reel)
  return out.map((x) => `${x.n} × ${x.reel} m`).join(' and ')
}

/** The take-off in words, to send to the wholesaler: what is wanted and how many, with no prices. */
export function orderText(p: Project, rows: MatRow[]): string {
  const out = [`Materials for ${p.name}${p.ref ? ` (${p.ref})` : ''}`]
  for (const g of MAT_GROUPS) {
    const of = rows.filter((r) => r.group === g.id && r.qty > 0)
    if (!of.length) continue
    out.push('', g.title.toUpperCase())
    for (const r of of) out.push(g.id === 'cable' ? `${r.label}: ${buyLength(r.label, r.qty)}${cutToLength(r.label) ? '' : ` (${r.qty} m needed)`}` : `${r.qty} × ${r.label}`)
  }
  return out.join('\n')
}
