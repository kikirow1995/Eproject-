// The take-off: every length of cable, accessory, device and board on the drawing, counted. Where the length of a circuit has
// been typed in, its cable is that long here too.

import { CABLE_TYPE, ratedAs } from '../elec/bs7671'
import { cableSize } from '../elec/cables'
import { resultFor, type CircuitResult } from '../elec/calc'
import { cableLength } from '../elec/routes'
import { JOINT, asWired, cableMakeup, connectorCount, switchWays } from './lighting'
import type { Cable, Circuit, ID, Project } from './types'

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
  /** What the wiring made it from: until it has a price of its own, the price of this will do. */
  plain?: string
}

export const MAT_GROUPS: { id: MatGroup; title: string; unit: string }[] = [
  { id: 'board', title: 'Boards', unit: '' },
  { id: 'device', title: 'Protective devices', unit: '' },
  { id: 'cable', title: 'Cable', unit: 'm' },
  { id: 'item', title: 'Accessories and equipment', unit: '' },
  { id: 'connector', title: 'Connectors', unit: '' },
]

export const deviceName = (c: Circuit): string =>
  `${c.ocpd.type} ${c.ocpd.type === 'BS3871' ? ratedAs(c.ocpd) : `${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} A`}${c.ocpd.type === 'RCBO' ? ` ${c.rcdIdn} mA type ${c.rcdType}` : ''}${c.phase === '3P' ? ' three-phase' : ''}${c.afdd ? ' + AFDD' : ''}`

/** What a cable is ordered as: its cores and what they are in, and its size. */
function cableName(p: Project, c: Circuit, cb: Cable): string {
  const z = cableSize(c, cb)
  const t = CABLE_TYPE[z.type]
  const m = cableMakeup(p, cb)
  const what = cb.spec?.name || (z.type === 'te' ? m.name : `${t.label}, ${m.name}`)
  return `${what} — ${z.csa}${t.cpc || z.type.startsWith('singles') ? `/${z.cpc}` : ''} mm²`
}

/** The plain cable of a circuit, for what there is of it that nobody has drawn. */
const plainCable = (c: Circuit): Cable => ({ id: '', circuitId: c.id, a: { t: 'b', id: c.boardId }, b: { t: 'b', id: c.boardId }, route: 'auto', via: [], role: 'feed' })

/**
 * Metres of a typed length that are nowhere on the drawing: all of it with nothing drawn, the rest of the way where what is
 * drawn does not get back to the board, and the spur of a ring that is drawn without one. `drawn`: what there is, at the
 * length the sums take it to be.
 */
function undrawn(r: CircuitResult, drawn: number): number {
  const typed = r.circuit.lengthOverride ?? 0
  if (r.circuit.kind === 'ring') return drawn > typed + 0.05 ? 0 : r.totalLength - drawn
  const home = r.graph.board >= 0 && r.graph.adj[r.graph.board].length > 0
  return home ? 0 : typed - drawn
}

/** Everything on the drawing, or only what belongs to some of its circuits. `exact`: cable to the centimetre, for one count to be taken from another. */
export function takeOff(p: Project, only?: ReadonlySet<ID>, exact = false): MatRow[] {
  const rows = new Map<string, MatRow>()
  const add = (key: string, group: MatGroup, label: string, qty: number, more?: Pick<MatRow, 'kind' | 'plain'>) => {
    const r = rows.get(key)
    if (r) r.qty += qty
    else rows.set(key, { key, group, label, qty, ...more })
  }
  const circuits = new Map(p.circuits.map((c) => [c.id, c]))
  const wanted = (id: ID | undefined) => !only || (!!id && only.has(id))
  const addCable = (c: Circuit, cb: Cable, metres: number) => {
    const label = cableName(p, c, cb)
    add(`cable:${label}`, 'cable', label, metres)
  }
  // a length that was typed in goes before the drawing, as it does in the sums: what is drawn is as much longer or shorter
  const typed = new Map<ID, { r: CircuitResult; drawn: number }>()
  for (const c of p.circuits) if (wanted(c.id) && (c.lengthOverride ?? 0) > 0) typed.set(c.id, { r: resultFor(p, c), drawn: 0 })
  for (const cb of p.cables) {
    const c = circuits.get(cb.circuitId)
    if (!c || !wanted(c.id)) continue
    const own = typed.get(c.id)
    const metres = cableLength(p, cb, c) * (own?.r.stretch ?? 1)
    if (own) own.drawn += metres
    addCable(c, cb, metres)
  }
  for (const { r, drawn } of typed.values()) {
    const rest = undrawn(r, drawn)
    if (rest > 0.05) addCable(r.circuit, plainCable(r.circuit), rest)
  }
  // a switch is ordered as what the wiring makes it: one of a pair at the ends of a landing is a two-way switch
  const ways = switchWays(p)
  for (const pt of p.points) {
    if (!wanted(pt.circuitId)) continue
    const as = asWired(pt.kind, ways.get(pt.id))
    add(`item:${as.key}`, 'item', as.label, 1, { kind: as.kind, ...(as.key !== pt.kind ? { plain: `item:${pt.kind}` } : {}) })
  }
  for (const c of p.circuits) if (wanted(c.id)) add(`device:${deviceName(c)}`, 'device', deviceName(c), 1)
  // a board is part of the whole job, not of any one circuit
  if (!only)
    for (const b of p.boards) {
      const label = b.kind === 'consumer-unit' || b.kind === 'distribution-board' ? `${b.kind === 'consumer-unit' ? 'Consumer unit' : 'Distribution board'}, ${b.ways} way${b.phases === 3 ? ', three-phase' : ''}${b.spd ? ' with SPD' : ''}` : { 'switch-fuse': 'Switch-fuse', isolator: 'Isolator', meter: 'Meter position', 'feeder-pillar': 'Feeder pillar' }[b.kind]
      if (b.kind !== 'meter') add(`board:${label}`, 'board', label, 1)
    }
  for (const [k, n] of connectorCount(p, only)) add(`connector:${k}`, 'connector', JOINT[k].label, n)
  const at = Object.fromEntries(MAT_GROUPS.map((g, i) => [g.id, i])) as Record<MatGroup, number>
  return [...rows.values()].map((r) => (r.group === 'cable' && !exact ? { ...r, qty: Math.ceil(r.qty - 1e-6) } : r)).sort((a, b) => at[a.group] - at[b.group] || a.label.localeCompare(b.label))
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

/** The take-off in words, to send to the wholesaler: what is wanted and how many, with no prices. It goes by the job number, for the wholesaler to put on the order and on the invoice for it. */
export function orderText(p: Project, rows: MatRow[]): string {
  const out = [...(p.ref.trim() ? [`Order reference: ${p.ref.trim()}`] : []), `Materials for ${p.name}`]
  for (const g of MAT_GROUPS) {
    const of = rows.filter((r) => r.group === g.id && r.qty > 0)
    if (!of.length) continue
    out.push('', g.title.toUpperCase())
    for (const r of of) out.push(g.id === 'cable' ? `${r.label}: ${buyLength(r.label, r.qty)}${cutToLength(r.label) ? '' : ` (${r.qty} m needed)`}` : `${r.qty} × ${r.label}`)
  }
  return out.join('\n')
}
