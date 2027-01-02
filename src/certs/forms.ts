// Certificate and report definitions: the list of them all, and which of them a certificate is on.
//
// The BS 7671 forms follow the structure of the Appendix 6 model forms as amended by A4:2026 (PME/PNB earthing options, SPD
// and AFDD entries, board RCD row, breaking capacity, two-tier EICR classification). The other forms follow the model
// certificates in the standards named on each. What they say is in the files they come from here; what more than one of them
// has is in formKit.
//
// A form is only ever changed by giving what goes out from then on a new layout (see `LAID`): the one it had is copied word
// for word into a file of its own first, as second.ts was, because a certificate that has been issued is drawn again from
// its form each time it is looked at, and has to come out as it was. The third and the fourth are the same forms, printed in
// two ways: a change of what is on one of these would change what went out on the third as well, so that has to be kept first.

import { STANDARD } from '../elec/bs7671'
import type { Certificate } from '../model/types'
import { BEFORE } from './before'
import { a } from './formKit'
import { CIRCUIT_VARIANTS, EIC, EICR } from './formsCircuits'
import { EL_COMPLETION, EL_DEVICES, EL_EXISTING, EL_MONTHLY, EL_PERIODIC, EL_SMALL } from './formsEmergency'
import { FIRE_ACCEPT, FIRE_COMMISSION, FIRE_DESIGN, FIRE_DEVICES, FIRE_INSTALL, FIRE_MODIFY, FIRE_SERVICE, FIRE_VERIFY } from './formsFire'
import { EXTINGUISHERS, FIRE_DOMESTIC, FIRE_DOMESTIC_SERVICE } from './formsHome'
import { DANGER, EV, HANDOVER, ISOLATION, MEIWC, MEIWC_MANY, REMEDIAL, RISK, VISUAL } from './formsMinor'
import { PAT } from './formsPat'
import { SHEET_BOARD, SHEET_COMMENTS, SHEET_DEVIATIONS, SHEET_OBSERVATIONS } from './formsSheets'
import { PV, PV_ARRAY, PV_CHECK, PV_HANDOVER, PV_INSPECT, SSEG } from './formsSolar'
import { certShort, certTitle, LAID, OTHER, saysReference } from './names'
import { blank, chkKey, holds, isItemKey, ITEM_KEYS, manyOf, mayBeUnsigned, notHere, str, type FormDef, type SectionDef } from './schema'
import { SECOND } from './second'

export { REMEDIAL_PART } from './formsMinor'

/** Every form, in the order they are offered in. */
export const FORMS: FormDef[] = [
  EIC, EICR, MEIWC, MEIWC_MANY, VISUAL, REMEDIAL,
  FIRE_DESIGN, FIRE_INSTALL, FIRE_COMMISSION, FIRE_ACCEPT, FIRE_VERIFY, FIRE_SERVICE, FIRE_MODIFY, FIRE_DEVICES, FIRE_DOMESTIC, FIRE_DOMESTIC_SERVICE, EXTINGUISHERS,
  EL_COMPLETION, EL_SMALL, EL_EXISTING, EL_PERIODIC, EL_MONTHLY, EL_DEVICES,
  EV, PV, PV_ARRAY, PV_INSPECT, PV_CHECK, PV_HANDOVER, SSEG,
  DANGER, ISOLATION, RISK, HANDOVER, PAT,
  SHEET_BOARD, SHEET_DEVIATIONS, SHEET_COMMENTS, SHEET_OBSERVATIONS,
]
export const FORM: Record<string, FormDef> = Object.fromEntries(FORMS.map((f) => [f.id, f]))
export const FORM_CATEGORIES = [...new Set(FORMS.map((f) => f.category))]

/** The same form in another cut: which one is kept under `variant` on the certificate, and it is still that form to everything else. */
export const VARIANTS: Record<string, Record<string, FormDef>> = CIRCUIT_VARIANTS
/** Everything that can be started, each cut of a form after the form itself. */
export const PICKS: FormDef[] = FORMS.flatMap((f) => [f, ...Object.values(VARIANTS[f.id] ?? {})])
/** What one of those goes by where there is only a word for it: "eicr", "eicr:full". */
export const pickId = (f: Pick<FormDef, 'id' | 'variant'>): string => (f.variant ? `${f.id}:${f.variant}` : f.id)
const PICK = new Map(PICKS.map((f) => [pickId(f), f]))
export const pickOf = (id: string): FormDef | undefined => PICK.get(id)
/** What it goes by where one is chosen: a cut of a form has a name of its own there. */
export const pickName = (f: Pick<FormDef, 'pick' | 'short'>): string => f.pick ?? f.short
/** A form in the cut that is asked for, or as it is where there is no such cut of it. */
export const inCut = (formId: string, variant: unknown): FormDef | undefined => VARIANTS[formId]?.[str(variant)] ?? FORM[formId]

/** What a certificate, or a template, would be started again as. */
export const pickOn = (c: { formId: string; data?: Record<string, unknown> }): string => {
  const form = inCut(c.formId, c.data?.variant)
  return form ? pickId(form) : c.formId
}

// ───────── Which layout ─────────

/** The lists that a form had on its second layout and has no longer. What is ticked on one of those has nowhere to be shown on the form of today. */
const DROPPED = Object.fromEntries(Object.entries(SECOND).map(([id, old]) => [id, old!.sections.filter((s) => s.kind === 'checklist' && !FORM[id]?.sections.some((x) => x.id === s.id)).map((s) => `chk:${s.id}:`)]))
type Of = Pick<Certificate, 'formId'> & Partial<Pick<Certificate, 'file' | 'from' | 'laid' | 'status' | 'data' | 'snapshot'>>
const ticked = (c: Of) => !!DROPPED[c.formId]?.length && Object.entries(c.data ?? {}).some(([k, v]) => str(v) !== '' && DROPPED[c.formId].some((at) => k.startsWith(at)))

/**
 * Which layout of its form a certificate is on. One that has gone out is on the one it went out on, for good; one copied from
 * another app is on the one it was copied onto. One being written is on the newest, unless a list has been gone through on it
 * that the newest has another in place of: it can be finished as it was started, or put on the newest (`onNewest`).
 */
export function layoutOf(c: Of): 1 | 2 | 3 | 4 {
  if (c.file) return LAID
  if (c.from) return c.laid ?? 2
  if (c.status === 'issued') return c.laid ?? 1
  return ticked(c) ? 2 : LAID
}
/** The parts of these had the letters of BS 7671 before their titles up to the third layout, and one of them was pointed at by its letter. Now every part of every form has a number, in the order that they are printed in. */
const LETTERED: Record<string, { parts: string[]; says?: [now: string, then: string] }> = {
  eicr: { parts: ['client', 'reason', 'installation', 'extent', 'summary', 'recommendations', 'sign', 'schedules', 'supply', 'particulars', 'obs'] },
  meiwc: { parts: ['client', 'works', 'earthing', 'circuit', 'readings', 'sign'], says: ['under “Description of the minor works”', 'in Section B'] },
  'meiwc-many': { parts: ['client', 'works', 'work', 'earthing', 'sign'], says: ['under “Departures, completion and the existing installation”', 'in Section C'] },
}
const third = new Map<FormDef, FormDef>()
/** A form of today as it was on the third layout. */
function onThird(form: FormDef): FormDef {
  const was = LETTERED[form.id]
  if (!was) return form
  let made = third.get(form)
  if (!made) {
    const [now, then] = was.says ?? ['', '']
    const sections = form.sections.map((s): SectionDef => {
      const at = was.parts.indexOf(s.id)
      const title = at < 0 ? s.title : `${'ABCDEFGHIJK'[at]}. ${s.title}`
      return s.kind === 'signatures' && now ? { ...s, title, roles: s.roles.map((r) => (r.declaration ? { ...r, declaration: r.declaration.replace(now, then) } : r)) } : { ...s, title }
    })
    third.set(form, (made = { ...form, sections }))
  }
  return made
}
const laidOut = (c: Of): FormDef | undefined => {
  const now = inCut(c.formId, c.data?.variant)
  if (!now) return undefined
  const at = layoutOf(c)
  return at === LAID ? now : at === 3 ? onThird(now) : ((at === 1 ? BEFORE[c.formId] : undefined) ?? SECOND[c.formId] ?? now)
}

const words = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** A draft or a template that was started on the layout before, put on the newest: what was ticked goes to the same item there, where there is one, and the number that has no place is given back. */
export function onNewest(c: Pick<Certificate, 'formId'> & { data: Record<string, unknown> }): number {
  const [old, now] = [SECOND[c.formId], inCut(c.formId, c.data.variant)]
  if (!old || !now) return 0
  const at = new Map(now.sections.flatMap((s) => (s.kind === 'checklist' ? s.items.filter((x) => !x.head).map((x) => [words(x.text), [s, x.no]] as const) : [])))
  let left = 0
  const filled = new Set<SectionDef>()
  for (const s of old.sections) {
    if (s.kind !== 'checklist' || now.sections.some((x) => x.id === s.id)) continue
    for (const x of s.items) {
      const v = str(c.data[chkKey(s.id, x.no)])
      const to = at.get(words(x.text))
      if (v && to && (to[0] as Extract<SectionDef, { kind: 'checklist' }>).outcomes.includes(v)) {
        // with whatever was written beside it
        for (const k of ITEM_KEYS) if (!blank(c.data[`${k}:${s.id}:${x.no}`])) c.data[`${k}:${to[0].id}:${to[1]}`] ??= c.data[`${k}:${s.id}:${x.no}`]
        if (!notHere(v)) filled.add(to[0])
      } else if (v) left++
    }
    for (const k of Object.keys(c.data)) if (isItemKey(k) && k.split(':')[1] === s.id) delete c.data[k]
  }
  // a list that has been gone through is on it, where nothing has been said yet of what it waits for
  for (const s of filled) {
    const [, id, of] = /^([^!=]+)=([^|]+)/.exec(s.when ?? '') ?? []
    const box = id && !holds(s.when, c.data) && now.sections.flatMap((x) => (x.kind === 'fields' ? x.fields : [])).find((f) => f.id === id)
    if (box && (box.many || !str(c.data[id]))) c.data[id] = [...(box.many ? manyOf(c.data[id]) : []), of].join('; ')
  }
  return left
}

// ───────── The form of one certificate ─────────

/** What was on a certificate copied from another app and has no box of its own here, so that nothing of it is lost. */
const ALSO: SectionDef = { kind: 'fields', id: 'also', title: 'Also on the original', fields: [a('also', 'What else it said', { quiet: true })] }

const inWords = new Map<string, FormDef>()
/** A form as it reads on a certificate copied from another app: with the edition of each standard that one was issued to, under the title it had, with the parts it had, and a place for what has no box here. */
function copied(form: FormDef, from: Pick<NonNullable<Certificate['from']>, 'standard' | 'title' | 'schedule' | 'without' | 'says'>): FormDef {
  const key = [form.id, form.variant, form.laid, from.standard, from.title, from.schedule, ...(from.without ?? []), JSON.stringify(from.says ?? {})].join('|')
  let made = inWords.get(key)
  if (!made) {
    // each of its standards in the edition that the original has, and what is said here of any other is still so
    const its = from.standard.split(' · ')
    const editions = [STANDARD, ...form.standard.split(' · ')].flatMap((s) => {
      const name = s.replace(/:\d{4}.*$/, '')
      const to = name === s ? undefined : its.find((x) => x.replace(/:\d{4}.*$/, '') === name)
      return to === undefined ? [] : [[s, to] as const]
    })
    made = JSON.parse(JSON.stringify(form), (_, v: unknown) => (typeof v === 'string' ? editions.reduce((t, [was, to]) => t.replaceAll(was, to), v) : v)) as FormDef
    // it has the parts that the original has, whatever its boxes say, and none that the original has not
    if (from.without) {
      made.standard = from.standard
      const none = new Set(from.without)
      made.sections = made.sections.filter((s) => !none.has(s.id) && !(s.kind === 'signatures' && s.roles.every((r) => none.has(`sig:${r.id}`))))
      for (const s of made.sections) {
        if (s.kind !== 'text') delete s.when
        if (s.kind === 'signatures') s.roles = s.roles.filter((r) => !none.has(`sig:${r.id}`))
      }
    }
    // and over a signature it has what was signed, which is not for anybody to say in other words
    for (const s of from.says ? made.sections : []) {
      const said = (id: string) => from.says![id]
      if (s.kind === 'signatures') {
        for (const r of s.roles) if (said(`sig:${r.id}`) !== undefined) r.declaration = said(`sig:${r.id}`) || undefined
        // who signed for all of it is there once, if they signed the same thing for each part of it
        const all = new Set(s.roles.filter((r) => !mayBeUnsigned(r)).map((r) => r.declaration))
        if (s.one && s.roles.some((r) => said(`sig:${r.id}`) !== undefined)) s.one = all.size === 1 ? { ...s.one, declaration: [...all][0] } : undefined
      } else if (said(s.id) !== undefined && s.kind === 'text') s.body = [said(s.id)]
      else if (said(s.id) !== undefined) s.note = said(s.id) || undefined
      // where none are listed, that there are none is not said unless the original does
      if (s.kind === 'observations' && said(`${s.id}:none`) !== undefined) s.none = said(`${s.id}:none`)
    }
    Object.assign(made, { title: from.title ?? form.title }, form.assess ? { assess: form.assess } : {})
    const list = made.sections.find((s) => s.kind === 'checklist')
    if (list && from.schedule) list.title = from.schedule
    // it has its own lists of what was found, and what is said of the two here is not so of those
    if (from.schedule) for (const s of made.sections) if (s.kind === 'observations') delete s.note
    const end = made.sections.findIndex((s) => s.kind === 'text')
    made.sections.splice(end < 0 ? made.sections.length : end, 0, ALSO)
    inWords.set(key, made)
  }
  return made
}

const referenced = new WeakMap<FormDef, FormDef>()
function asReference(form: FormDef | undefined): FormDef | undefined {
  if (!form) return form
  let was = referenced.get(form)
  if (!was) referenced.set(form, (was = { ...form, sections: form.sections.map((s) => (s.kind === 'fields' ? { ...s, fields: s.fields.map((f) => (f.id === 'jobRef' ? { ...f, label: 'Job reference' } : f)) } : s)) }))
  return was
}

/** The form a certificate is on, as it was laid out when it went out. One from outside may be on none of these: it goes by what was said of it. */
export function formOf(c: Of): FormDef | undefined {
  const form = c.status === 'issued' && saysReference(c) ? asReference(laidOut(c)) : laidOut(c)
  if (form && c.from) return copied(form, c.from)
  // an amendment of one that was copied goes on having what that had no box for
  if (form && c.data?.also && (c.laid || c.status !== 'issued')) return copied(form, { standard: STANDARD })
  if (!c.file || form) return form
  return { id: OTHER, title: certTitle(c), short: certShort(c), prefix: '', standard: '', category: 'Safety and site records', description: '', sections: [] }
}
