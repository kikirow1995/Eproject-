// What a round of the appliances gives to their certificate: a line for each, in as many boxes as the form has. This is the one
// place where the two meet, so a form with more boxes, or with other names for what became of one, is seen to here.

import { testedLately } from '../model/assets'
import { toTest } from '../model/patround'
import { addMonths } from './due'
import { today } from '../model/ops'
import type { Asset, Elec, PatRecord, Project } from '../model/types'
import { irText, locationOf, measured } from './gives'
import type { ColumnDef, FormDef, Row } from './schema'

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

/** The lines of the certificate for the appliances of a job: every one of them, with its results where it has been tested on this visit. An old pass is not a pass today. */
export function patRows(p: Project, form: FormDef, now = today()): Row[] {
  const cols = columnsOf(form)
  const has = new Set(cols.map((c) => c.id))
  const untested = !!cols.find((c) => c.id === 'result')?.options?.includes('Not tested')
  return p.assets.filter(toTest).map((a) => {
    const last = lastOf(a)
    const r = testedLately(a, now) ? last : undefined
    const missed = !r && a.missed && a.missed.on >= addMonths(now, -1) ? a.missed.why : undefined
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
