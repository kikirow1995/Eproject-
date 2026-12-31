// The circuits most homes have, put straight on to a schedule without drawing
// anything. Each is worked out the same way as one in a project, so its device,
// cable and maximum Zs agree with each other. Nothing measured is filled in.

import { addBoard, addCircuit, newProject } from '../model/ops'
import type { Circuit, Ocpd } from '../model/types'
import { circuitRow } from './gives'
import type { Row } from './schema'

/** The names they go by on a schedule, and the circuit template behind each. */
export const USUAL: { id: string; name: string; /** It is for one thing alone, as its name says. */ one?: boolean }[] = [
  { id: 'ring', name: 'Sockets (ring)' },
  { id: 'radial20', name: 'Sockets (radial)' },
  { id: 'lights', name: 'Lights' },
  { id: 'cooker', name: 'Cooker', one: true },
  { id: 'shower', name: 'Shower', one: true },
  { id: 'immersion', name: 'Immersion heater', one: true },
  { id: 'heating', name: 'Boiler and controls' },
  { id: 'smoke', name: 'Smoke and heat alarms' },
  { id: 'ev', name: 'Car charger', one: true },
  { id: 'outside', name: 'Outside lights' },
]

export type Protection = 'rcbo' | 'rcd' | 'mcb' | 'fuse'
export const PROTECTION: { id: Protection; label: string; text: string }[] = [
  { id: 'rcbo', label: 'RCBOs', text: 'An RCD of its own on every circuit.' },
  { id: 'rcd', label: 'MCBs with RCDs', text: 'A board split between two or more 30 mA RCDs.' },
  { id: 'mcb', label: 'MCBs only', text: 'No RCD on any of these circuits.' },
  { id: 'fuse', label: 'Rewirable fuses', text: 'An older board, with BS 3036 fuses.' },
]

/** The rewirable fuse found where there would now be an MCB of this size. */
const FUSE: Record<number, number> = { 6: 5, 10: 5, 16: 15, 20: 20, 32: 30, 40: 45 }

export interface Pick {
  id: string
  name: string
}

/** What it says on the front of the devices, the same on all of them: a board is bought with one make in it. */
export interface Marks {
  rcdType?: string
  ka?: string
}
/** What a board that is being fitted now has, unless somebody says otherwise. One that is there already has what is read off it. */
export const FITTED: Marks = { rcdType: 'A', ka: '6' }

/**
 * Rows for a schedule. `after` is how many there are already, so that the
 * numbers carry on. `found`: the board is being inspected, not fitted, so what
 * can only be read off the devices themselves is left to be read, unless
 * somebody has: `marks`.
 */
export function usualRows(picks: readonly Pick[], protection: Protection, after: number, found: boolean, marks: Marks = found ? {} : FITTED): Row[] {
  const p = newProject('')
  const b = p.buildings[0]
  const board = addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 0, angle: 0, h: 1.5 }, { ways: picks.length + 1 })
  const rcd = protection === 'rcbo' || protection === 'rcd'
  return picks.map((k, i) => {
    const c: Circuit = addCircuit(p, board.id, k.id, { name: k.name })
    const rating = protection === 'fuse' ? (FUSE[c.ocpd.rating] ?? c.ocpd.rating) : c.ocpd.rating
    const ocpd: Ocpd = protection === 'fuse' ? { type: 'BS3036', curve: 'B', rating, ka: 1 } : { ...c.ocpd, type: protection === 'rcbo' ? 'RCBO' : 'MCB' }
    c.ocpd = ocpd
    c.rcd = rcd
    const { cid: _cid, tested: _tested, ...row } = circuitRow(p, c)
    return { ...row, no: String(after + i + 1), points: USUAL.find((x) => x.id === k.id)?.one ? '1' : '', ka: protection === 'fuse' ? '' : (marks.ka ?? ''), ...(rcd ? { rcdType: marks.rcdType ?? '' } : {}) }
  })
}

/** The number the next circuit takes: one past the highest on the schedule, or past how many there are. */
export const lastNumber = (rows: readonly Row[]): number => rows.reduce((n, r) => Math.max(n, parseInt(r.no) || 0), rows.length)
