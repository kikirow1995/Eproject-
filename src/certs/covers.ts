// Which circuits a certificate is for, and which circuits no issued
// certificate covers yet. No screen code in here: the list, the editor, the
// new-certificate flow and the tests all ask the same questions.

import { circuitRef } from '../model/ops'
import type { Board, Certificate, Circuit, ID, Project } from '../model/types'

/** The forms that certify or report on circuits. */
const CIRCUIT_FORMS = new Set(['eic', 'eicr', 'meiwc'])
export const takesCircuits = (formId: string): boolean => CIRCUIT_FORMS.has(formId)

interface Sched {
  id: string
  f?: Record<string, string>
  circuits?: Record<string, string>[]
}

/** The circuits a certificate lists — on its schedules, or named on a Minor Works — matched to the project. */
export function listedCircuits(p: Project, c: Certificate): ID[] {
  const out = new Set<ID>()
  for (const s of (c.data.boards as Sched[] | undefined) ?? []) {
    const board = p.boards.find((b) => b.id === s.id) ?? p.boards.find((b) => b.name === s.f?.name)
    for (const r of s.circuits ?? []) {
      // rows filled from the project remember their circuit; ones typed by hand are matched by board and number
      const hit = r.cid ? p.circuits.find((x) => x.id === r.cid) : board && p.circuits.find((x) => x.boardId === board.id && circuitRef(p, x) === (r.no ?? '').trim())
      if (hit) out.add(hit.id)
    }
  }
  if (c.formId === 'meiwc' && !out.size) {
    const ref = String(c.data.circuitRef ?? '').trim()
    const hit = ref ? p.circuits.find((x) => `${circuitRef(p, x)}. ${x.name}` === ref) : undefined
    if (hit) out.add(hit.id)
  }
  return [...out]
}

/** The circuits a certificate is for: what was recorded for it, or — where nothing was — what it lists. */
export function coveredBy(p: Project, c: Certificate): ID[] {
  if (!takesCircuits(c.formId)) return []
  if (!c.covers) return listedCircuits(p, c)
  const live = new Set(p.circuits.map((x) => x.id))
  return c.covers.filter((id) => live.has(id))
}

/** What an issued certificate is taken to cover from then on: the circuits it actually lists, or failing that the ones it was started for. */
export function settleCovers(p: Project, c: Certificate): ID[] | undefined {
  if (!takesCircuits(c.formId)) return undefined
  const listed = listedCircuits(p, c)
  return listed.length ? listed : c.covers
}

/** Circuits that no issued certificate covers. */
export function uncertified(p: Project): Circuit[] {
  const done = new Set<ID>()
  for (const c of p.certificates) if (c.status === 'issued') for (const id of coveredBy(p, c)) done.add(id)
  return p.circuits.filter((c) => !done.has(c.id))
}

/** The certificate for circuits that was issued most recently. */
export function lastIssued(p: Project): Certificate | undefined {
  return p.certificates
    .filter((c) => c.status === 'issued' && takesCircuits(c.formId))
    .sort((a, b) => (b.issued ?? '').localeCompare(a.issued ?? '') || b.updated.localeCompare(a.updated))[0]
}

/** Circuits on a certificate that is still being written, and which one. */
export function inHand(p: Project): Map<ID, Certificate> {
  const out = new Map<ID, Certificate>()
  for (const c of p.certificates) if (c.status !== 'issued' && takesCircuits(c.formId)) for (const id of coveredBy(p, c)) if (!out.has(id)) out.set(id, c)
  return out
}

/** What has been added since the last issued certificate, for the prompt on the list. */
export function addedSince(p: Project): { since: Certificate; circuits: Circuit[]; loose: Circuit[]; draft?: Certificate } | undefined {
  const since = lastIssued(p)
  if (!since) return undefined
  const circuits = uncertified(p)
  if (!circuits.length) return undefined
  const hand = inHand(p)
  const loose = circuits.filter((c) => !hand.has(c.id))
  return { since, circuits, loose, draft: circuits.map((c) => hand.get(c.id)).find(Boolean) }
}

/** The boards that get a schedule: those with circuits in scope, and — for a whole installation — any board made to hold circuits. */
export function scheduleBoards(p: Project, scope?: readonly ID[]): Board[] {
  const only = scope ? new Set(scope) : undefined
  return p.boards.filter((b) => {
    const has = p.circuits.some((c) => c.boardId === b.id && (!only || only.has(c.id)))
    if (only) return has
    // a meter or an isolator is not a distribution board: no schedule unless circuits have been put on it
    return has || (b.kind !== 'meter' && b.kind !== 'isolator')
  })
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A line for the list and the editor: "3 circuits: 7 Garage sockets, 8 Car charger…". */
export function coverSummary(p: Project, c: Certificate): string {
  if (!takesCircuits(c.formId)) return ''
  if (!c.covers) return 'Whole installation'
  const ids = coveredBy(p, c)
  if (!ids.length) return 'No circuits chosen'
  if (ids.length > 1 && ids.length === p.circuits.length) return `Every circuit (${ids.length})`
  const names = ids
    .map((id) => p.circuits.find((x) => x.id === id))
    .filter((x): x is Circuit => !!x)
    .map((x) => `${circuitRef(p, x)} ${x.name}`)
  return `${plural(ids.length, 'circuit')}: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`
}

/** Words for the description of the work, from the circuits chosen. */
export function describeCircuits(p: Project, ids: readonly ID[] | undefined, lead: string): string {
  const boards = scheduleBoards(p, ids)
  const only = ids ? new Set(ids) : undefined
  const parts = boards
    .map((b) => {
      const cs = p.circuits.filter((c) => c.boardId === b.id && (!only || only.has(c.id))).sort((a, c) => a.way - c.way)
      if (!cs.length) return ''
      // a whole installation is summed up; an addition is named circuit by circuit
      return only ? `${b.name}: ${cs.map((c) => `circuit ${circuitRef(p, c)} ${c.name} (${c.ocpd.rating} A)`).join(', ')}` : `${b.name} (${plural(cs.length, 'circuit')})`
    })
    .filter(Boolean)
  return parts.length ? `${lead} ${parts.join('; ')}.` : ''
}

/**
 * A mark of the circuits and readings a certificate draws on. When the mark
 * taken at the last fill no longer matches, the project has moved on.
 * Cheap on purpose (no calculation), so it can be worked out on every render.
 */
export function readingsMark(p: Project, scope?: readonly ID[]): string {
  const only = scope ? new Set(scope) : undefined
  const parts: unknown[] = [p.supply.ze, p.supply.pfc, p.supply.polarityConfirmed]
  for (const b of p.boards) parts.push(b.id, b.zdb ?? '', b.ipf ?? '')
  for (const c of p.circuits) {
    if (only && !only.has(c.id)) continue
    const t = c.test ?? {}
    parts.push(c.id, c.way, c.phase, c.name, c.ocpd.type, c.ocpd.curve, c.ocpd.rating, c.csa, c.cpc, c.rcd, c.rcdIdn, t.r1, t.rn, t.r2, t.r1r2, t.r2only, t.irLL, t.irLE, t.irVolts, t.polarity, t.zs, t.rcdMs, t.rcdButton, t.afddButton, t.remarks)
  }
  // FNV-1a over the joined text: short, and the same on every device
  const text = parts.map((x) => (x === undefined ? '' : String(x))).join('|')
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}
