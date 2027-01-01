// What is said back to something that the app has pointed out: it is right as it is, it is written up, nobody wants to hear of
// it, or it is to be looked at again. Where two rules say the same thing of the same place it is said once in the list, and an
// answer to that is an answer to both of them. None of it is ever printed, or shown to a customer.

import type { Fault } from '../elec/faults'
import { fromSite, v } from '../geom/geom'
import { putAway, putAwayKind } from '../model/away'
import { tickOff, untick } from '../model/checked'
import { settingsOn } from '../model/company'
import { addNote, inWords, spotBeside, subjectOf, writer } from '../model/notes'
import { addObservation } from '../model/ops'
import { useStore, type Target, type ToastMore } from '../model/store'
import type { About, Certificate, Checked, ID, Project } from '../model/types'
import { placeOf } from '../three/where'
import { listNow, useFine } from './faultList'

/** A fault, and whatever else says the same of the same thing. */
const allOf = (f: Fault): readonly Fault[] => (f.also ? [f, ...f.also] : [f])

/** Those that somebody can say are right as they are. */
export const mayBeFine = (list: readonly Fault[]): Fault[] => list.filter((f) => !f.must)
/** What puts right the ones that have a press for it, where that is the same press for all of them. A finding is put in one at a time, by whoever looked. */
export function fixesOf(list: readonly Fault[]): { label: string; list: Fault[] } | undefined {
  const all = list.filter((f) => f.fix && (list.length === 1 || !f.fix.alone))
  const label = all[0]?.fix!.label
  return label === undefined ? undefined : { label, list: all.filter((f) => f.fix!.label === label) }
}

/** Where what is said to it is kept: with the certificate, for what is only on that. One that has been issued is not written on again. */
function keeper(d: Project, f: Fault): Project | Certificate | undefined {
  if (!f.cert || f.cert.job) return d
  const c = d.certificates.find((x) => x.id === f.cert!.id)
  return c && (c.status !== 'issued' || c.from) ? c : undefined
}

/** What is said on a certificate is a change of it, like any other. */
const saidOn = (d: Project, on: Project | Certificate) => {
  if (on !== d) on.updated = new Date().toISOString()
}

/** They are right as they are, each by itself: what is said of one holds for as long as that one is as it was. */
export function tickFaults(d: Project, list: readonly Fault[], by?: string, why?: string): void {
  for (const x of mayBeFine(list).flatMap(allOf)) {
    const on = keeper(d, x)
    if (!on) continue
    tickOff(on, { key: x.key, title: x.title, text: x.text, ...(x.mark ? { mark: x.mark } : {}) }, by, why)
    saidOn(d, on)
  }
}

/** To be looked at again. */
export function untickFaults(d: Project, list: readonly Fault[]): void {
  for (const x of list.flatMap(allOf)) {
    const on = keeper(d, x)
    if (!on) continue
    untick(on, x.key)
    saidOn(d, on)
  }
}

/** Out of sight, each by itself. */
export function hideFaults(d: Project, list: readonly Fault[]): void {
  for (const x of list.flatMap(allOf)) putAway(d, x.key, x.title, x.text)
}

/** Out of sight, with every other of its kind on the job, now and later. `list`: the ones of that kind there are. What another rule says of the same things does not come up in their place. */
export function hideKind(d: Project, kind: string, list: readonly Fault[]): void {
  const mine = list.filter((x) => x.kind === kind)
  if (!mine.length) return
  hideFaults(d, mine.flatMap((x) => x.also ?? []))
  putAwayKind(d, kind, mine[0].text)
}

// ───────────────────────── Writing one up ─────────────────────────

/** A place on the plan of a storey. */
export interface OnPlan {
  buildingId: ID
  levelId: ID
  x: number
  y: number
  h: number
}

/** Where a target is on the plan: the exact place where it has one, and otherwise where the thing is. Nothing for a circuit, which is everywhere it runs, nor for a whole storey or building. */
export function spotOf(p: Project, t: Target | undefined): OnPlan | undefined {
  if (!t) return undefined
  if (t.at) return t.at
  if (t.t === 'circuit' || t.t === 'level' || t.t === 'building') return undefined
  const at = placeOf(p, t)
  const b = p.buildings.find((x) => x.id === at?.buildingId)
  const l = b?.levels.find((x) => x.id === at?.levelId)
  if (!at || !b || !l) return undefined
  if (at.item) return { buildingId: b.id, levelId: l.id, x: at.item.x, y: at.item.y, h: at.item.h }
  const q = fromSite(b, v(at.pos.x, at.pos.z))
  return { buildingId: b.id, levelId: l.id, x: q.x, y: q.y, h: at.pos.y - l.elevation }
}

/** What a target is, for something written about it. */
const aboutOf = (t: Target | undefined): About => (!t || t.t === 'obs' || t.t === 'note' || t.t === 'wish' ? { t: 'job' } : { t: t.t, id: t.id, ...(t.part !== undefined ? { part: t.part } : {}) })

/** Written up as an observation for the report, with its code, on the item it is about or at the place it is. Gives back which. */
export function writeObs(d: Project, f: Fault, code: 'C1' | 'C2' | 'C3' | 'FI'): ID {
  const t = f.target
  const on = t && !t.at && (t.t === 'point' || t.t === 'board' || t.t === 'asset') ? { t: t.t, id: t.id } : undefined
  const item = on && (on.t === 'point' ? d.points : on.t === 'board' ? d.boards : d.assets).find((x) => x.id === on.id)
  // beside an item, so that neither hides the other
  const at = item ? { buildingId: item.buildingId, levelId: item.levelId, ...spotBeside(d, item, on!.t !== 'asset', 0.4), h: item.h } : spotOf(d, t)
  const s = on || t?.t === 'circuit' ? undefined : subjectOf(d, aboutOf(t))
  return addObservation(d, {
    code,
    text: f.text,
    // the plan says where an item is, and the circuit is kept beside it
    where: item ? '' : s ? inWords(s) : f.where || f.title,
    ...(f.circuitId ? { circuitId: f.circuitId } : {}),
    from: f.key,
    ...(at ? { buildingId: at.buildingId, levelId: at.levelId, x: at.x, y: at.y, h: at.h } : {}),
    ...(item && on ? { on } : {}),
  }).id
}

/** Written down as something to do, at the place it is: for what is about the building or the drawing, which is no part of a report on the wiring. Gives back which. */
export function writeNote(d: Project, f: Fault, by?: string): ID {
  const on = aboutOf(f.target)
  const s = subjectOf(d, on)
  const at = f.target?.at ?? (on.t === 'point' || on.t === 'board' || on.t === 'asset' ? undefined : spotOf(d, f.target))
  return addNote(d, {
    // what it is about is said beside a note: only what that does not say is put with the words
    text: s && on.t !== 'job' && (s.name.includes(f.title) || f.title.includes(s.name)) ? f.text : `${f.title}: ${f.text}`,
    kind: 'todo',
    on,
    from: f.key,
    ...(by ? { by } : {}),
    ...(at ? { at: { buildingId: at.buildingId, levelId: at.levelId, x: at.x, y: at.y, h: at.h } } : {}),
  }).id
}

// ───────────────────────── In words ─────────────────────────

/** The day it was where they are, whatever it was in Greenwich. */
const day = (at: string): string => {
  const d = new Date(at)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}
const stop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`)

/** "Checked by Sam Carter, 3 March 2027: It was there before this work." */
export const checkedSaid = (x: Pick<Checked, 'by' | 'at' | 'why'>): string => `${x.by ? `Checked by ${[x.by, day(x.at)].filter(Boolean).join(', ')}` : ['Checked', day(x.at)].filter(Boolean).join(' on ')}${x.why ? `: ${x.why}` : ''}`

/** A number is one of the Wiring Regulations; anything else says for itself what it is. */
export const regSaid = (reg: string): string => (/^\d/.test(reg) ? `Reg. ${reg}` : reg)

const FIGURES = /\d+(?:\.\d+)?\s?(?:MΩ|Ω|%|°|kW|kA|mA|mm²|mm|ms|dB\(A\)|m²|m|A|V|s)(?![A-Za-z²])/g

/** What is said of one that somebody checked and that is no longer as it was: who, when, what it was then, and why it was right. */
export function sinceSaid(f: Pick<Fault, 'text' | 'was' | 'bare'>): string {
  const was = f.was
  if (!was) return ''
  const whoWhen = was.by ? `${was.by} checked this on ${day(was.at)}` : `This was checked on ${day(was.at)}`
  // it is to be put right, and is only fine with a reason: without saying so, it looks as if the tick had not been taken in
  if (f.bare) return `${whoWhen}, and ${was.by ? 'gave no reason' : 'no reason was given'}. It stays here until it has one.`
  const now = new Set(f.text.match(FIGURES) ?? [])
  const gone = (was.text.match(FIGURES) ?? []).filter((x) => !now.has(x))
  const then = gone.length ? ` It was ${gone.length > 1 ? `${gone.slice(0, -1).join(', ')} and ${gone[gone.length - 1]}` : gone[0]}.` : was.text !== f.text ? ` It said: ${stop(was.text)}` : ''
  return `${whoWhen}, and it has changed since.${then}${was.why ? ` The reason was: ${stop(was.why)}` : ''}`
}

// ───────────────────────── As it is pressed ─────────────────────────

const act = () => useStore.getState()
const settingsNow = () => {
  const { project, settings } = act()
  return project ? settingsOn(project, settings) : settings
}
/** Who is writing, where that is known. */
export const writing = (): string | undefined => writer(settingsNow())

/**
 * A change, and what is said of it once it has gone in: a message about the change before it goes as this one comes. The list
 * goes by it straight away. Where nothing came of it nothing is said, as Undo would take back something else.
 */
function change(fn: (d: Project) => void, text: string, more?: ToastMore): boolean {
  const was = act().project
  act().mutate(fn)
  if (act().project === was) return false
  window.setTimeout(() => act().toastUndo(text, more), 0)
  void listNow()
  return true
}

/** They would rather not say who they are: it is not asked again until the app is opened again. */
let nameless = false
export const leaveNameOut = (): void => void (nameless = true)

/** Kept, and said, with a way to take it back and one to say why. */
export function keepAnswer(list: readonly Fault[], why?: string): void {
  const by = writing()
  change((d) => tickFaults(d, list, by, why), list.length > 1 ? `${list.length} checked` : 'Checked', why ? undefined : { label: 'Say why', run: () => useFine.setState({ on: { list, like: [], who: false, why: true } }) })
}

/** "It is fine": done at once for what is only to be checked. What is to be put right is asked about first, and so is whose phone this is, where several share the app and nobody has said. */
export function itIsFine(list: readonly Fault[], o: { like?: readonly Fault[]; then?: () => void } = {}): void {
  const s = settingsNow()
  const who = !nameless && !writer(s) && s.engineers.some((e) => e.name.trim())
  const why = list.some((f) => f.level === 'fail')
  if (who || why) return useFine.setState({ on: { list, like: o.like ?? [], who, why, then: o.then } })
  keepAnswer(list)
  o.then?.()
}

/** They are to be looked at again. */
export function lookAgain(list: readonly Fault[]): void {
  change((d) => untickFaults(d, list), list.length > 1 ? `${list.length} are back in the list` : 'Back in the list')
}

/** The press that puts them right, where they have one. Says whether anything came of it: where the job was changed meanwhile there may be nothing left for it to do. */
export function putRight(list: readonly Fault[]): boolean {
  const done = change((d) => list.forEach((f) => f.fix?.do(d)), list.length > 1 ? `${list.length} put right` : 'Put right')
  if (!done) act().toast('There was nothing left to put right')
  return done
}

/** Out of sight, with a way back and, where there are others like it, a way to be done with them all. `alike`: every one of its kind there is. */
export function getRid(list: readonly Fault[], alike: readonly Fault[] = []): void {
  const [f] = list
  const more = alike.filter((x) => !list.includes(x)).length
  change((d) => hideFaults(d, list), list.length > 1 ? `${list.length} put away` : 'Put away', more ? { label: more === 1 ? 'The other one too' : `All ${more} others like it`, run: () => getRidOfKind(f, alike) } : undefined)
}
export function getRidOfKind(f: Fault, alike: readonly Fault[]): void {
  change((d) => hideKind(d, f.kind, alike.length ? alike : [f]), 'Put away everywhere on this build')
}

/** Reasons that are a press away. */
export const reasonsFor = (list: readonly Fault[]): string[] => {
  const all = (...groups: Fault['group'][]) => list.every((f) => groups.includes(f.group))
  return [
    all('test', 'cert') ? 'Measured again, and it is right' : all('asset') ? 'Looked at again, and it is fine' : 'Measured on site, and it is right',
    'It was there before this work',
    'The maker’s instructions allow it',
    ...(list.some((f) => f.measured || ['design', 'wiring', 'build', 'place', 'unfinished'].includes(f.group)) ? ['Only the drawing is out'] : []),
    'Agreed with the client',
  ]
}
