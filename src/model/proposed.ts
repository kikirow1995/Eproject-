// Work an electrician is pricing before any of it is done, shown on the drawing where it is to go (see wishes.ts). What it
// takes is worked out as if it had been put on: the job is taken off with it there and without it, and the difference is
// what goes on the quote, its cable and any new circuit with it. So the figures are the ones there will be once it is on.

import { current, isDraft } from 'immer'
import { whileStill } from '../geom/still'
import { placeAuto } from './auto'
import { takeOff, type MatRow } from './materials'
import { removeCircuit, removePoint } from './ops'
import type { ID, Point, Project, ProposedAt, Wish } from './types'
import { OTHER, wishName, wishWhere, wishWords, wishesOf } from './wishes'

/** The ones it is for, as they stand: on the drawing by now, or still only shown there. One left out since is not in it. */
function standing(p: Project, ids: readonly ID[]): { on: Wish[]; off: Wish[] } {
  const mine = (p.wishes ?? []).filter((w) => ids.includes(w.id))
  const waiting = new Set(wishesOf(p).map((w) => w.id))
  const points = new Set(p.points.map((x) => x.id))
  return { on: mine.filter((w) => !w.out && !!w.got && points.has(w.got)), off: mine.filter((w) => w.kind !== OTHER && waiting.has(w.id)) }
}

/** A copy of the job to try things on, with every length as it is drawn: a length typed for the whole of a circuit says nothing of what is added to it. */
function trial(p: Project): Project {
  const d = structuredClone({ ...p, photos: undefined, certificates: [], notebook: undefined, progress: undefined }) as Project
  for (const c of d.circuits) delete c.lengthOverride
  return d
}

/** What was counted last is kept, by the parts of the job it was counted from: a job is priced again every time it is saved. */
const kept: { from: unknown[]; rows: MatRow[] }[] = []
const parts = (p: Project, ids: readonly ID[]): unknown[] => [p.id, p.cables, p.points, p.circuits, p.boards, p.buildings, p.switching, p.slackPct, p.wishes, ids.join()]

/** What this takes, over and above what is there without it. */
export function proposedRows(as: Project, ids: readonly ID[]): MatRow[] {
  const p = isDraft(as) ? current(as) : as
  const frozen = Object.isFrozen(p)
  const from = parts(p, ids)
  const had = frozen && kept.find((k) => k.from.every((x, i) => x === from[i]))
  if (had) return had.rows
  const { on, off } = standing(p, ids)
  if (!on.length && !off.length) return []
  const without = trial(p)
  for (const w of on) removePoint(without, w.got!)
  // a circuit that was made for them is not there without them
  if (on.length) for (const c of [...without.circuits]) if (!without.points.some((x) => x.circuitId === c.id) && p.points.some((x) => x.circuitId === c.id)) removeCircuit(without, c.id)
  const withAll = trial(p)
  for (const { kind, buildingId, levelId, x, y, h, angle } of off) placeAuto(withAll, kind, { buildingId, levelId, x, y, h, angle })
  // neither of them changes while it is counted, so the way round the walls is worked out once and not for every cable
  const count = (x: Project) => whileStill(() => takeOff(x, undefined, true))
  const was = new Map(count(without).map((r) => [r.key, r.qty]))
  const rows = count(withAll).flatMap((r) => {
    const n = r.qty - (was.get(r.key) ?? 0)
    return n > 0.05 ? [{ ...r, qty: r.group === 'cable' ? Math.ceil(n - 1e-6) : Math.round(n) }] : []
  })
  if (frozen) {
    kept.unshift({ from, rows })
    kept.length = Math.min(kept.length, 12)
  }
  return rows
}

/** The job with nothing on it but these, to be drawn: what they are for, item by item, and where the ones in somebody's own words are. */
export function onlyProposed(p: Project, ids: readonly ID[]): { job: Project; says: { levelId: ID; x: number; y: number; words: string }[] } {
  const { on, off } = standing(p, ids)
  const got = new Set(on.map((w) => w.got))
  const points = [...p.points.filter((x) => got.has(x.id)), ...off.map(({ id, kind, buildingId, levelId, x, y, h, angle }): Point => ({ id, kind, buildingId, levelId, x, y, h, angle, label: '', notes: '', test: {} }))]
  const says = (p.wishes ?? []).filter((w) => w.kind === OTHER && !w.out && ids.includes(w.id) && !!w.words?.trim()).map((w) => ({ levelId: w.levelId, x: w.x, y: w.y, words: wishName(w) }))
  return { job: { ...p, points: points.map(({ circuitId: _, ...x }) => x), boards: [], cables: [], circuits: [], switching: [] }, says }
}

/** How many of what go where, in the order they were shown. What is in somebody's own words has a line of its own on the quote. */
export function proposedAt(p: Project, ids: readonly ID[]): ProposedAt[] {
  const { on, off } = standing(p, ids)
  const out = new Map<string, ProposedAt>()
  for (const w of [...on, ...off]) {
    if (w.kind === OTHER) continue
    const line = { where: wishWhere(p, w), kind: w.kind, words: wishWords(w).replace(/\s+/g, ' ') }
    const key = JSON.stringify(line)
    const had = out.get(key)
    if (had) had.n++
    else out.set(key, { where: line.where, kind: line.kind, n: 1, ...(line.words ? { words: line.words } : {}) })
  }
  return [...out.values()]
}
