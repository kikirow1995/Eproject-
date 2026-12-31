// What a round of the appliances gives to their certificate: a line for each, in as many boxes as the form has. This is the one
// place where the two meet, so a form with more boxes, or with other names for what became of one, is seen to here.

import { toTest } from '../model/patround'
import { addMonths, isDate } from './due'
import { today } from '../model/ops'
import type { Asset, Certificate, Elec, PatRecord, Project } from '../model/types'
import { irText, locationOf, measured } from './gives'
import { blank, rows, type ColumnDef, type FormDef, type Row } from './schema'

/** A lead says so in its name, and is tested for more than the rest are. */
const LEAD_NAMED = /\b(appliance|extension|iec|kettle|mains|power|trailing) leads?\b|\b(cable reel|cord set)s?\b|\b(extension|lead)s?$/i
/** What was said of something. Where nothing was, that is not a no. */
const tick = (v: boolean | undefined): string => (v === undefined ? '' : v ? '✓' : '✗')
const sortOf = (a: Asset): string => (a.elec?.sort ? a.elec.sort[0].toUpperCase() + a.elec.sort.slice(1) : LEAD_NAMED.test(a.name) ? 'Lead' : '')
const leadOf = ({ m, csa }: NonNullable<Elec['lead']> = {}): string => (m && csa ? `${m} × ${csa}` : m ? `${m} m` : csa ? `${csa} mm²` : '')
/** The test that counts as its last: the latest by date, whatever order they were typed in. */
const lastOf = (a: Asset) => a.pat.reduce<PatRecord | undefined>((x, r) => (!x || r.date > x.date ? r : x), undefined)

/** The columns that a form has for what was tested. */
const columnsOf = (form: FormDef): ColumnDef[] => form.sections.flatMap((s) => (s.kind === 'table' && s.id === 'items' ? s.columns : []))

/** The day that they were tested: the last of them, for a round that went on over several. */
export const patDay = (rows: readonly Row[]): string => rows.reduce((day, r) => (typeof r.date === 'string' && r.date > day ? r.date : day), '')

/** What they were tested with, by the record of the test that is on each line. */
export const testedWith = (p: Project, items: readonly Row[]): string[] =>
  [...new Set(items.flatMap((r) => (r.date && p.assets.find((a) => a.id === r.rid)?.pat.find((x) => x.date === r.date)?.with?.trim()) || []))]

/** The first of some days, where there is one among them. */
const firstOf = (days: readonly unknown[]): string | undefined => days.filter(isDate).sort()[0]
/**
 * The first day that a test counts for one which is there already: a month before it was begun or, for an amendment, before the first of
 * them went out, and no later than a test that it has been given. What was found on its own visit is not too old for it because it was a
 * while in the writing.
 */
export const countsFrom = (c: Pick<Certificate, 'created' | 'firstIssued' | 'pulled'>): string => {
  const month = addMonths(firstOf([c.created.slice(0, 10), c.firstIssued]) ?? today(), -1)
  return firstOf([month, ...rows(c.pulled?.got ?? {}, 'items').map((r) => r.date)]) ?? month
}

/** The last day on which what comes on the job is of the visit that an amendment is of: a month from the day it first went out. A round after that has a certificate of its own. */
export const visitEnds = (c: Pick<Certificate, 'firstIssued'>): string => (isDate(c.firstIssued) ? addMonths(c.firstIssued, 1) : '')
/** The columns for what was found, beside those for what the thing is. */
const FOUND = new Set(['cls', 'fuse', 'visual', 'polarity', 'earth', 'irV', 'ir', 'leak', 'rcdMs', 'works', 'result', 'action', 'date', 'next', 'label', 'notes'])
/**
 * Those lines as an amendment has them. What was found is what the job gave it then, and not what this year's round has found. What it takes
 * is what was put right on the records of its own visit, what never got onto it, and a test that was done again soon after. What it put on
 * the records itself is no news to it.
 */
export function ofItsVisit(c: Pick<Certificate, 'data' | 'pulled' | 'firstIssued'>, lines: readonly Row[]): Row[] {
  const [out, end] = [c.firstIssued ?? '', visitEnds(c)]
  const [given, there] = [c.pulled?.got ?? {}, c.data].map((d) => new Map(rows(d, 'items').map((r) => [r.rid, r])))
  return lines.map((r) => {
    const was = given.get(r.rid)
    if (r.date && r.date <= end) {
      if (r.date > out) return r
      if (!blank(was?.result) || r.result !== there.get(r.rid)?.result) return { ...r, ...('next' in r ? { next: was?.next ?? '' } : {}) }
    }
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, FOUND.has(k) ? (was?.[k] ?? '') : v]))
  })
}

/**
 * The lines of the certificate for the appliances of a job: every one of them, with its results where it has been tested on this visit. An
 * old pass is not a pass today. `since`: the first day that counts, where it is not a month ago.
 */
export function patRows(p: Project, form: FormDef, now = today(), since = addMonths(now, -1)): Row[] {
  const cols = columnsOf(form)
  const has = new Set(cols.map((c) => c.id))
  const untested = !!cols.find((c) => c.id === 'result')?.options?.includes('Not tested')
  return p.assets.filter(toTest).map((a) => {
    const last = lastOf(a)
    const r = last && last.date >= since ? last : undefined
    const missed = !r && a.missed && a.missed.on >= since ? a.missed.why : undefined
    const became = r?.did ?? missed
    const read = a.elec?.read
    const all: Row = {
      tag: a.tag,
      desc: (has.has('make') ? [a.name] : [a.name, a.make, a.model]).filter(Boolean).join(' '),
      make: a.make,
      model: a.model,
      serial: a.serial,
      location: locationOf(p, a),
      sort: sortOf(a),
      // what is only usual for such a thing is no more than somewhere to start: it is not put down as what this one is
      cls: r?.cls ?? (read?.cls ? a.elec?.cls : last?.cls) ?? '',
      lead: read?.lead ? leadOf(a.elec?.lead) : '',
      fuseNeeded: a.elec?.plug === false ? 'N/A' : read?.fuse && a.elec?.fuse ? String(a.elec.fuse) : '',
      fuse: r?.fuse ?? '',
      visual: tick(r?.visual),
      polarity: tick(r?.polarity),
      earth: measured('ohm', r?.earthOhm),
      irV: r?.irV ? String(r.irV) : '',
      ir: irText(r?.irMOhm),
      leak: r?.leakMa === undefined ? '' : String(r.leakMa),
      rcdMs: '',
      works: tick(r?.works),
      result: r ? (r.result === 'pass' ? 'Pass' : 'Fail') : missed && untested ? 'Not tested' : '',
      action: became ?? '',
      date: r?.date ?? '',
      // when that test said it is due again, which may not be when the rest are
      next: r && a.nextDue > r.date ? a.nextDue : '',
      label: r?.label ?? '',
      // a form with no box for what became of it has it in the notes
      notes: [!has.has('action') && became && (missed ? `Not tested: ${became.toLowerCase()}` : became), r?.note].filter(Boolean).join('. '),
    }
    return { rid: a.id, ...Object.fromEntries(Object.entries(all).filter(([k]) => has.has(k))) }
  })
}
