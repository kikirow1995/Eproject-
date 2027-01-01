// Which circuits a certificate is for, and which circuits no issued
// certificate covers yet. No screen code in here: the list, the editor, the
// new-certificate flow and the tests all ask the same questions.

import { kept } from '../geom/still'
import { ON_A_LOOP, POINT_KIND } from '../model/catalog'
import { isWritten, obsWhere } from '../model/notes'
import { circuitRef } from '../model/ops'
import type { Board, Building, Certificate, Circuit, ID, Point, Project } from '../model/types'

/** The forms that certify or report on circuits. */
const CIRCUIT_FORMS = new Set(['eic', 'eicr', 'meiwc', 'meiwc-many', 'sheet-board'])
/** And those that are for the whole installation unless they say which circuits. */
export const forWhole = (formId: string): boolean => formId === 'eic' || formId === 'eicr'
export const takesCircuits = (formId: string): boolean => CIRCUIT_FORMS.has(formId)

interface Sched {
  id: string
  f?: Record<string, string>
  circuits?: Record<string, string>[]
}

/** The circuit that a Minor Works certificate names: its number and what it is, in two boxes, or together in the one that there was before. */
const typedCircuit = (c: Certificate): string => [c.data.circuitNo, c.data.circuitRef].map((x) => String(x ?? '').trim()).filter(Boolean).join('. ')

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
    const ref = typedCircuit(c)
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

/** One from outside that nobody has said covers anything here: it speaks for no circuit. */
const unsaid = (c: Certificate): boolean => !!(c.file || c.from) && !c.covers

/** Circuits that no certificate standing today covers. One that has been replaced no longer speaks for anything. */
export function uncertified(p: Project): Circuit[] {
  const done = new Set<ID>()
  for (const c of p.certificates) if (c.status === 'issued' && !c.replacedBy) for (const id of coveredBy(p, c)) done.add(id)
  return p.circuits.filter((c) => !done.has(c.id))
}

/** The circuits that a new one is begun with; undefined is all of them. A Minor Works has one, once that can be told. One more board is for what is on no certificate yet, where the rest is on one. */
export function beginsWith(formId: string, p: Project, asked?: ID[]): ID[] | undefined {
  const added = asked ?? uncertified(p).map((c) => c.id)
  if (formId === 'meiwc') return added.length === 1 ? added : []
  return formId === 'sheet-board' && added.length && added.length < p.circuits.length ? added : asked
}

/** The certificate for circuits that was issued most recently. */
export function lastIssued(p: Project): Certificate | undefined {
  return p.certificates
    .filter((c) => c.status === 'issued' && !c.replacedBy && takesCircuits(c.formId) && !unsaid(c))
    .sort((a, b) => (b.issued ?? '').localeCompare(a.issued ?? '') || b.updated.localeCompare(a.updated))[0]
}

/** Circuits on a certificate that is still being written, and which one. */
export function inHand(p: Project): Map<ID, Certificate> {
  const out = new Map<ID, Certificate>()
  for (const c of p.certificates) if (c.status !== 'issued' && takesCircuits(c.formId)) for (const id of coveredBy(p, c)) if (!out.has(id)) out.set(id, c)
  return out
}

/**
 * What has been added since the last issued certificate, for the prompt on the list. A Minor Works, or an EIC for one new circuit, says
 * nothing of the rest, which was there all along and is not to be offered an EIC. So what is on no certificate has only come since where
 * one of them was for everything, or where the most of it is on certificates by now, as on a site that is done plot by plot.
 */
export function addedSince(p: Project): { since: Certificate; circuits: Circuit[]; loose: Circuit[]; draft?: Certificate } | undefined {
  const since = lastIssued(p)
  if (!since) return undefined
  const circuits = uncertified(p)
  const all = p.certificates.some((c) => c.whole && c.status === 'issued' && !c.replacedBy)
  if (!circuits.length || (!all && circuits.length * 2 >= p.circuits.length)) return undefined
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

/** On a job with several buildings, the ones these circuits are in: a plot's certificate says which plot. */
function buildingsOf(p: Project, ids: readonly ID[]): Building[] {
  if (p.buildings.length < 2) return []
  const on = new Set(p.circuits.filter((c) => ids.includes(c.id)).map((c) => c.boardId))
  const at = new Set(p.boards.filter((b) => on.has(b.id)).map((b) => b.buildingId))
  return p.buildings.filter((b) => at.has(b.id))
}

/** The one building a certificate is for, where the job has several. */
export function certBuilding(p: Project, c: Certificate): Building | undefined {
  const at = unsaid(c) || c.whole ? [] : buildingsOf(p, coveredBy(p, c))
  return at.length === 1 ? at[0] : undefined
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A line for the list and the editor: "3 circuits: 7 Garage sockets, 8 Car charger…", with the building first where there are several. */
export function coverSummary(p: Project, c: Certificate): string {
  if (!takesCircuits(c.formId) || unsaid(c)) return ''
  const minor = c.formId === 'meiwc'
  if (!c.covers && !minor) return forWhole(c.formId) ? 'Whole installation' : ''
  const ids = coveredBy(p, c)
  // a Minor Works is for one circuit: the one on the job, or the one that was typed on it
  if (minor && !ids.length) {
    const typed = typedCircuit(c)
    return typed ? `1 circuit: ${typed}` : ''
  }
  if (c.whole && c.covers && !minor) return `Whole installation (${plural(c.covers.length, 'circuit')})`
  if (!ids.length) return 'No circuits chosen'
  if (ids.length > 1 && ids.length === p.circuits.length) return `Every circuit (${ids.length})`
  const at = certBuilding(p, c)
  const lead = at ? `${at.name} · ` : ''
  if (at && ids.length > 1) {
    const boards = new Set(p.boards.filter((b) => b.buildingId === at.id).map((b) => b.id))
    if (p.circuits.filter((x) => boards.has(x.boardId)).length === ids.length) return `${lead}every circuit (${ids.length})`
  }
  const names = ids
    .map((id) => p.circuits.find((x) => x.id === id))
    .filter((x): x is Circuit => !!x)
    .map((x) => `${circuitRef(p, x)} ${x.name}`)
  return `${lead}${plural(ids.length, 'circuit')}: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`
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

const SERVED = new WeakMap<readonly Point[], ReadonlyMap<ID, number>>()
const DRAWN = new WeakMap<readonly Point[], ReadonlyMap<ID, number>>()
/**
 * Outlets, lights and equipment on each circuit: what a schedule means by "points served". Switches and joints are not points. `drawn`: everything that is
 * drawn on it, a panel's loop as well, which is what the mark below has always gone by.
 */
export const pointCounts = (p: Project, drawn?: true): ReadonlyMap<ID, number> =>
  // every row of every schedule asks, and it only changes with what is drawn
  kept(drawn ? DRAWN : SERVED, p.points, () => {
    const out = new Map<ID, number>()
    const panels = new Set(drawn ? [] : p.points.flatMap((x) => (x.kind === 'fire-panel' && x.circuitId ? [x.circuitId] : [])))
    for (const x of p.points)
      if (x.circuitId && x.kind !== 'jb' && !POINT_KIND[x.kind]?.control && !(panels.has(x.circuitId) && ON_A_LOOP.has(x.kind))) out.set(x.circuitId, (out.get(x.circuitId) ?? 0) + 1)
    return out
  })

/** FNV-1a: short, and the same on every device. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/**
 * A mark of everything in the project a certificate draws on: the client and
 * address, the supply, its boards and circuits with their readings, and on a
 * report the observations. When the mark taken at the last fill no longer
 * matches, the project has moved on. Cheap on purpose (no calculation), so it
 * can be worked out on every render.
 */
export function readingsMark(p: Project, scope: readonly ID[] | undefined, formId: string): string {
  const only = scope ? new Set(scope) : undefined
  const circuits = only ? p.circuits.filter((c) => only.has(c.id)) : p.circuits
  const on = new Set(circuits.map((c) => c.boardId))
  const points = pointCounts(p, true)
  const parts = [
    [p.client, p.siteAddress, p.sitePostcode, p.occupier, p.premises],
    // that a figure has been said to be right does not make it another figure
    { ...p.supply, said: undefined },
    p.boards
      .filter((b) => !only || on.has(b.id) || b.fedBy === 'origin')
      .map((b) => [b.id, b.name, b.kind, b.fedBy, b.levelId, b.phases, b.mainType, b.mainRating, b.mainBs, b.mainIdn, b.mainRcdType, b.mainDelay, b.zdb, b.ipf, b.spd, b.spdType]),
    circuits.map((c) => [c.id, c.boardId, c.way, c.phase, c.name, c.kind, c.ocpd, c.cable, c.csa, c.cpc, c.method, c.rcd, c.rcdType, c.rcdIdn, c.afdd, c.test, points.get(c.id)]),
    // one that is only begun is on no report yet
    formId === 'eicr' ? p.observations.filter((o) => o.code === 'NOTE' || isWritten(o)).map((o) => [o.id, o.code, o.text, o.on ? obsWhere(p, o) : o.where, o.resolved, ...(o.item ? [o.item] : [])]) : [],
  ]
  return `2:${hash(JSON.stringify(parts))}`
}

/** The mark as it was taken before it covered more than readings: certificates filled then are still judged by it. */
function firstMark(p: Project, scope?: readonly ID[]): string {
  const only = scope ? new Set(scope) : undefined
  const parts: unknown[] = [p.supply.ze, p.supply.pfc, p.supply.polarityConfirmed]
  for (const b of p.boards) parts.push(b.id, b.zdb ?? '', b.ipf ?? '')
  for (const c of p.circuits) {
    if (only && !only.has(c.id)) continue
    const t = c.test ?? {}
    parts.push(c.id, c.way, c.phase, c.name, c.ocpd.type, c.ocpd.curve, c.ocpd.rating, c.csa, c.cpc, c.rcd, c.rcdIdn, t.r1, t.rn, t.r2, t.r1r2, t.r2only, t.irLL, t.irLE, t.irVolts, t.polarity, t.zs, t.rcdMs, t.rcdButton, t.afddButton, t.remarks)
  }
  return hash(parts.map((x) => (x === undefined ? '' : String(x))).join('|'))
}

/** Whether the project has changed since a certificate was last filled from it. */
export function movedOn(p: Project, c: Certificate): boolean {
  if (!c.pulled || !takesCircuits(c.formId)) return false
  const now = c.pulled.mark.startsWith('2:') ? readingsMark(p, c.covers, c.formId) : firstMark(p, c.covers)
  return now !== c.pulled.mark
}
