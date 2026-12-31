// A certificate as somebody works down it, part by part: what is in one, in a few words, for its heading when it is folded
// away; whether there is anything left to do in it; what has been filled in in one that is not on it any more; and, going
// through what the check found, where they have got to.

import type { Certificate } from '../model/types'
import { withUnit } from './answers'
import { WHOSE } from './both'
import type { CheckRow, Looked } from './check'
import { codesOn, dayInFull, verdictOf } from './front'
import { chosen, isCrossed } from './lists'
import { allItems, askedFor, blank, boards, chkKey, counted, isCode, isSpare, ITEM_KEYS, manyOf, observations, partsOn, rolesOn, rowsOf, saidRows, sectionProgress, sigKey, str, tblKey, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'
import { boxesOf, isGiven, isResult, outcomeOf, saysMore } from './tables'
import { stillUsual } from './usualIn'

type Data = Record<string, unknown>

/** Boxes that are often left empty on purpose, so that nothing is waiting for them. */
export const MAY_BE_EMPTY = new Set(['clientPhone', 'clientEmail', 'clientAddress', 'occupier', 'supplyType', 'bondOther', 'alterationsAge', 'outstanding', 'variations', 'deviations', 'defects', 'isoNotes', 'jobFurther', 'r2', 'rcdDelay', 'lastInspection', 'isoLock', 'isoKey', 'isoLocksAt', 'isoNoticesAt', 'isoRestoredTime', 'isoTested', 'raControls', 'evDnoRef', 'evCert', 'workCert'])

const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * Whether a part is finished: everything in it filled in, and nothing in it that the check would ask about. What is added to
 * as the work goes on, observations and lists, is never taken to be, and nor is one that may be left empty and has been.
 */
export function isFinished(s: SectionDef, data: Data, check: readonly CheckRow[]): boolean {
  if (s.kind === 'text') return true
  if (s.kind === 'observations' || (s.kind === 'table' && !s.fixed)) return false
  if (check.some((r) => r.section === s.id && !r.pull && r.level !== 'info')) return false
  if (s.kind === 'fields') {
    const asked = askedFor(s.fields, data)
    const says = (f: FieldDef) => (f.auto ? Number(counted(f.id, data)) > 0 : !blank(data[f.id]) && data[f.id] !== false)
    return asked.every((f) => f.auto || f.quiet || f.type === 'check' || MAY_BE_EMPTY.has(f.id) || says(f)) && asked.some(says)
  }
  // the lines are always the same ones, so there is an end to it
  if (s.kind === 'table') return rowsOf(s, data).every((r) => boxesOf(s).every((c) => !blank(r[c.id]) || c.id === 'notes' || c.id === 'remarks'))
  const { done, total } = sectionProgress(s, data)
  return done > 0 && done >= total
}

/** How far a part has got, for the list of them. */
export function stateOf(s: SectionDef, data: Data, finished: boolean): 'done' | 'begun' | 'none' {
  if (finished) return 'done'
  if (s.kind === 'table') {
    // the lines that are always there are not something that has been done
    if (s.fixed) return rowsOf(s, data).some((r, i) => saysMore(s, r, s.starts?.[i])) ? 'begun' : 'none'
    const lines = saidRows(s, data).filter((r) => boxesOf(s).some((c) => !blank(r[c.id])))
    const result = outcomeOf(boxesOf(s))
    if (result && lines.some((r) => blank(r[result.id]))) return 'begun'
    return lines.length || s.none ? 'done' : 'none'
  }
  const { done, total } = sectionProgress(s, data)
  return s.kind !== 'fields' && done > 0 && done >= total ? 'done' : done ? 'begun' : 'none'
}

const short = (v: string) => (v.length > 46 ? `${v.slice(0, 44).trimEnd()}…` : v)
/** An answer that says nothing without its question. */
const bare = (v: string) => /^(yes|no|n\/a|ac|none|not apparent|not known|✓|✗)$/i.test(v)

function inWords(f: FieldDef, data: Data): string {
  const v = (f.many ? manyOf(data[f.id]) : str(data[f.id]).split('\n')).map((x) => x.trim().replace(/,+$/, '')).filter(Boolean).join(', ')
  if (!v || f.type === 'check' || bare(v)) return ''
  return short(f.type === 'date' ? dayInFull(v) : withUnit(v, f.unit))
}

/** What is in a part, in a few words. */
export function gist(s: SectionDef, data: Data): string {
  switch (s.kind) {
    case 'fields': {
      // one tester that does every test is said once
      const said = [...new Set(askedFor(s.fields, data).map((f) => inWords(f, data)).filter(Boolean))]
      return said.slice(0, 4).join(' · ')
    }
    case 'checklist': {
      if (s.pick) {
        const on = chosen(s, data)
        return on.length ? `${short(on[0].text)}${on.length > 1 ? ` · ${on.length - 1} more` : ''}` : 'Nothing ticked'
      }
      const { done, total } = sectionProgress(s, data)
      const coded = allItems(s, data).filter((i) => !i.head && isCode(data[chkKey(s.id, i.no)])).length
      return [done >= total ? `${several(total, 'item')}, all looked at` : `${done} of ${several(total, 'item')} done`, coded ? `${coded} coded` : ''].filter(Boolean).join(' · ')
    }
    case 'observations': {
      const n = observations(data).length
      return n ? several(n, 'observation') : 'None yet'
    }
    case 'boards': {
      const list = boards(data)
      return list.length ? `${several(list.length, 'board')} · ${several(list.reduce((n, b) => n + b.circuits.filter((r) => !isSpare(r)).length, 0), 'circuit')}` : 'Nothing on it yet'
    }
    case 'table': {
      if (isGiven(s)) return several(s.starts!.length, 'line')
      if (s.fixed) return `${rowsOf(s, data).filter((r, i) => saysMore(s, r, s.starts?.[i])).length} of ${several(rowsOf(s, data).length, 'line')} filled in`
      const n = saidRows(s, data).length
      return n ? `${several(n, 'line')} filled in` : s.none ? s.none.replace(/\.$/, '') : 'Nothing on it yet'
    }
    case 'signatures': {
      const names = rolesOn(s, data).flatMap((r) => {
        const name = str(data[sigKey(r.id, 'name')]).trim()
        return name ? [{ name, signed: !!data[sigKey(r.id, 'signature')] }] : []
      })
      const signed = [...new Set(names.filter((x) => x.signed).map((x) => x.name))]
      return signed.length ? `Signed by ${signed.join(' and ')}` : names.length ? `${[...new Set(names.map((x) => x.name))].join(' and ')}, not signed yet` : 'Not signed yet'
    }
    case 'text':
      return ''
  }
}

/**
 * What it says of observations where there are none. That there is nothing to put right is only said where it was looked at, and that is what
 * it came to: no line of it crossed or coded, no defect in words, and no result that says otherwise. A copy says what the other one did, and
 * one on a layout of before this one what that said.
 */
export function saysNone(form: FormDef, sec: { none?: string }, cert: Certificate): string {
  const { data } = cert
  const nothing = 'No observations recorded.'
  const well = sec.none ?? (!form.assess || (cert.status === 'issued' && !cert.laid && !cert.from) ? nothing : 'There are no items adversely affecting electrical safety.')
  if ((form.laid ?? 3) < 3 || !form.assess || cert.from) return well
  const { C3, FI } = codesOn(data)
  const wrong = (v: unknown) => isCrossed(v) || isCode(v)
  const lines = partsOn(form, data).flatMap((s) => (s.kind === 'checklist' && !s.pick ? allItems(s, data).map((it) => data[chkKey(s.id, it.no)]) : []))
  const clear = form.assess(data).level === 'ok' && !C3 && !FI && (verdictOf(cert)?.cls ?? 'ok') === 'ok' && !lines.some(wrong) && /^(n\/?a|none|nil|no)?\.?$/i.test(str(data.defects).trim())
  return clear ? well : nothing
}

/** Nothing in it that was not given: a reading of the last time that was left off is not something that somebody has written. */
const within = (v: unknown, given: unknown): boolean =>
  blank(v) || v === false || v === given || (typeof v === 'object' && !!v && typeof given === 'object' && !!given && Object.entries(v).every(([k, x]) => within(x, (given as Data)[k])))

/**
 * Whether nobody has written anything on it but who and where it is for: the rest came from the job, or is the answer that there
 * nearly always is. Printed as it is, it goes to site to be filled in by hand, and has to have lines to write on.
 */
export function isUnwritten(form: FormDef, cert: Certificate): boolean {
  if (cert.status !== 'draft' || cert.from || cert.rev) return false
  const usual = new Set(stillUsual(form, cert).map((x) => x.key))
  return Object.entries(cert.data).every(([k, v]) => within(v, cert.pulled?.got?.[k]) || usual.has(k) || WHOSE.has(k) || /^sig:.+:(name|position)$/.test(k) || k === 'variant' || k === 'of')
}

// ───────── What is not on it any more ─────────

/** What would bring something back that waits for a box: what to do, in words, and the box to do it in. */
export interface Waits {
  says: string
  /** The part and the box: neither where nothing on the form asks for it. */
  section?: string
  field?: string
}
/** What a part or a box waits for (see `holds`), as somebody would be told it: "Choose New under “The installation is”". An answer of more than one word is marked as one. */
export function waitsFor(form: Pick<FormDef, 'sections'>, data: Data, when: string): Waits {
  const [, id, how, of] = /^([^!=]+)(!?=)?(.*)$/.exec(when)!
  const all = form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.filter((f) => f.id === id).map((f) => ({ s, f })) : []))
  const on = partsOn(form, data)
  const box = all.find((x) => on.includes(x.s)) ?? all[0]
  if (!box) return { says: '' }
  const { f } = box
  const under = `under “${f.label.replace(/[:?]$/, '')}”`
  // the answers that would do, where they are few: that is easier to follow than which would not
  const rest = how === '!=' ? (f.options ?? []).filter((x) => x && !of.split('|').includes(x)) : []
  const others = rest.length > 0 && rest.length < 4
  const list = (others ? rest : of.split('|')).map((x) => (/\s/.test(x) ? `“${x}”` : x))
  const says =
    how === '=' || others
      ? `${f.options ? 'Choose' : 'Put'} ${list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0]} ${under}`
      : how
        ? `${f.options ? 'Choose' : 'Put'} something other than ${list.join(' or ')} ${under}`
        : f.options?.includes('Yes')
          ? `Choose Yes ${under}`
          : f.options
            ? `Choose one ${under}`
            : `Fill in “${f.label}”`
  return { says, section: box.s.id, field: f.id }
}

export interface PartOff extends Waits {
  id: string
  title: string
  /** How much there is in it: "4 boxes", "12 items". */
  has: string
}
/**
 * What somebody has filled in in the parts that are not on the certificate as it stands. It is kept, and is not printed. What
 * the job put there by itself is nobody's work, and nor is what nearly every one of its kind says, put in for them at the
 * start, so nothing is said of those.
 */
export function partsOff(form: Pick<FormDef, 'sections'>, cert: Pick<Certificate, 'data' | 'pulled' | 'usual'>): PartOff[] {
  const { data } = cert
  const got = cert.pulled?.got ?? {}
  const given = new Set(stillUsual(form, cert).map((x) => x.key))
  const on = partsOn(form, data)
  // a box that another part has as well is still there to be seen
  const seen = new Set(on.flatMap((s) => (s.kind === 'fields' ? s.fields.map((f) => f.id) : [])))
  const mine = (id: string) => !seen.has(id) && !given.has(id) && !blank(data[id]) && data[id] !== false && str(data[id]).trim() !== str(got[id]).trim()
  const much = (s: SectionDef): string => {
    switch (s.kind) {
      case 'fields': {
        const n = s.fields.filter((f) => !f.auto && mine(f.id)).length
        return n ? several(n, 'box', 'boxes') : ''
      }
      case 'checklist': {
        const n = allItems(s, data).filter((it) => !it.head && ITEM_KEYS.map((k) => `${k}:${s.id}:${it.no}`).some((k) => !blank(data[k]) && !given.has(k))).length
        return n ? several(n, 'item') : ''
      }
      case 'table': {
        const key = tblKey(s.id)
        const typed = (r: Row, i: number) => boxesOf(s).some((c) => !blank(r[c.id]) && r[c.id] !== s.starts?.[i]?.[c.id] && !given.has(`${key}:${i}:${c.id}`))
        const n = data[key] ? rowsOf(s, data).filter((r, i) => (!r.rid || boxesOf(s).some((c) => isResult(c) && !blank(r[c.id]))) && typed(r, i)).length : 0
        return n ? several(n, 'line') : ''
      }
      case 'observations':
        return s.own && observations(data).length ? several(observations(data).length, 'observation') : ''
      case 'boards':
        return boards(data).some((b) => b.circuits.length) && !got.boards ? several(boards(data).length, 'board') : ''
      case 'signatures': {
        const n = s.roles.filter((r) => !blank(data[sigKey(r.id, 'signature')])).length
        return n ? several(n, 'signature') : ''
      }
      case 'text':
        return ''
    }
  }
  return form.sections.flatMap((s): PartOff[] => {
    if (!on.includes(s)) {
      const has = much(s)
      return has ? [{ id: s.id, title: s.title, has, ...waitsFor(form, data, s.when!) }] : []
    }
    // somebody who signed for a part of it that nobody signs for now
    if (s.kind !== 'signatures') return []
    const signs = rolesOn(s, data)
    return s.roles.flatMap((r) => (signs.includes(r) || blank(data[sigKey(r.id, 'signature')]) ? [] : [{ id: `${s.id}:${r.id}`, title: r.label, has: '1 signature', ...waitsFor(form, data, r.when!) }]))
  })
}

/** Those that wait for the same answer come back together, so that what it is is said once. */
export const offTogether = (off: readonly PartOff[]): PartOff[][] => [...new Set(off.map((x) => x.says))].map((says) => off.filter((x) => x.says === says))

// ───────── Going through what the check found ─────────

/** The line of a schedule, or the box, that a point is about. One about a whole list points at the first item left in it. */
const placeOf = (r: CheckRow) => (r.field?.startsWith('chk:') ? '' : (/^(b\d+:r\d+|t-\w+:r\d+|b\d+):/.exec(r.field ?? '')?.[1] ?? r.field ?? ''))
const plain = (t: string) => t.replace(/\d+/g, '').trim()

/** The same point as before: one that is partly put right says something else, and may point at the next box along. */
const same = (a: CheckRow, b: CheckRow) => a.section === b.section && (placeOf(a) || placeOf(b) ? placeOf(a) === placeOf(b) : plain(a.text) === plain(b.text))

/** The point somebody was last taken to, and where in the list it was. -1: it is none of those that are gone through one after another. */
export interface At {
  row: CheckRow
  i: number
}

/** What is to be in sight of a declaration, which is taller than a phone, by what its check has found: the name, then the one press that signs it or else the pad, or only the date. */
export const WANTED: Record<string, string> = { 'no-name': 'input, select', unsigned: 'button.cx-edit, select.cx-as, canvas', undated: '[data-f$="date"] input', future: '[data-f$="date"] input' }

/**
 * What somebody has been brought to the certificate for, from a list that is somewhere else: by what its check calls the row, or by
 * the box where no row is about it. Undefined: it has been put right since, and there is no telling where it was.
 */
export function broughtFor(form: FormDef, { open, know, fine }: Looked, { key, at }: { key?: string; at?: string }): At | undefined {
  const is = (r: CheckRow) => r.key === key
  const i = open.findIndex((r) => is(r) || r.each?.some(is))
  // the one line that stands for several circuits is what is gone through, at the circuit that was asked for
  if (i >= 0) return { row: { ...open[i], field: (open[i].each?.find(is) ?? open[i]).field }, i }
  const row = [...know, ...fine].flatMap((r) => r.each ?? [r]).find(is)
  if (row) return { row, i: -1 }
  const part = at?.startsWith('obs:') ? form.sections.find((s) => s.kind === 'observations') : undefined
  return part && { row: { key: '', code: '', level: 'info', text: '', section: part.id, field: at }, i: -1 }
}

/** Where the point somebody was taken to is in the list now. -1: it is there no longer. */
export function whereNow(list: readonly CheckRow[], at: At): number {
  const still = list.findIndex((r) => r.key === at.row.key)
  return still >= 0 ? still : list.findIndex((r) => same(r, at.row))
}

/** The next one to go to: after the last comes the first, and where this one has been put right, whichever has taken its place. */
export function nextOf(list: readonly CheckRow[], at: At): At | undefined {
  if (!list.length) return undefined
  const now = whereNow(list, at)
  const i = now < 0 ? (at.i < list.length ? at.i : 0) : (now + 1) % list.length
  return { row: list[i], i }
}
