// Items on an inspection schedule for things a job may not have at all: a
// bathroom, solar panels, a battery. What the app can tell from the project is
// offered as N/A with the reason; the rest is listed for the user to say.

import { hasBath } from '../model/catalog'
import { onRegister } from '../model/library'
import type { Project } from '../model/types'
import { supplyState } from './gives'
import { chkKey, CODED, CODED_FULL, itemLabel, notHere, str, type FormDef, type SectionDef } from './schema'

type Checklist = Extract<SectionDef, { kind: 'checklist' }>

interface Thing {
  /** The items about it, on each form. A line that both schedules of a condition report have is kept under the same name on the two, so there is one list for them. */
  eic: string[]
  eicr: string[]
  what: string
  /** False: it is not there. True: it is. Undefined: the project does not say. */
  has: (p: Project) => boolean | undefined
}

const drawn = (p: Project) => p.buildings.some((b) => b.levels.some((l) => l.rooms.length > 1))
/** Equipment only counts as missing where equipment has been put in at all. */
const fitted = (p: Project) => p.circuits.length > 0 && (p.points.length > 0 || p.assets.some(onRegister))
const said = (there: boolean, known: boolean): boolean | undefined => there || (known ? false : undefined)

const isGenerator = (p: Project) => p.points.some((x) => x.kind === 'inverter' || x.kind === 'pv-isolator') || p.assets.some((a) => a.category === 'renewables') || p.certificates.some((c) => c.formId === 'pv')
const isBattery = (p: Project) => p.points.some((x) => x.kind === 'battery') || p.assets.some((a) => a.category === 'renewables' && /batter|storage/i.test(`${a.name} ${a.kind ?? ''}`))
const isBath = (p: Project) => p.buildings.some((b) => b.levels.some((l) => l.rooms.some((r) => hasBath(r.type)))) || p.points.some((x) => x.kind === 'shower') || p.circuits.some((c) => c.kind === 'shower')
const isRcd = (p: Project) => p.circuits.some((c) => c.rcd) || p.boards.some((b) => b.mainType === 'rcd')

const THINGS: Thing[] = [
  { eic: ['2.0'], eicr: ['2.1', '4.11', '4.21', '4.22'], what: 'solar panels, generator or other supply', has: (p) => said(isGenerator(p) || isBattery(p), fitted(p)) },
  { eic: ['14.0'], eicr: ['8.1', '8.2', '12.3', '12.4', '12.5'], what: 'solar panels or battery working with the mains', has: (p) => said(isGenerator(p) || isBattery(p), fitted(p)) },
  { eic: ['15.0'], eicr: ['9.1'], what: 'battery', has: (p) => said(isBattery(p), fitted(p)) },
  { eic: ['12.0'], eicr: ['6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7', '6.8'], what: 'bath or shower room', has: (p) => said(isBath(p), drawn(p)) },
  { eic: [], eicr: ['3.2'], what: 'earth electrode', has: (p) => said(p.supply.earthing === 'TT' || p.supply.earthing === 'IT' || p.points.some((x) => x.kind === 'earth-rod'), supplyState(p).has('earthing')) },
  { eic: [], eicr: ['4.10', 'F5.13'], what: 'RCD', has: (p) => said(isRcd(p), p.circuits.length > 0) },
  { eic: [], eicr: ['4.23'], what: 'AFDD', has: (p) => said(p.circuits.some((c) => c.afdd), p.circuits.length > 0) },
  { eic: ['13.0'], eicr: ['7.1', '7.2', '11.3', '11.4', '11.5'], what: 'other special installation, such as a pool, a sauna or a caravan', has: () => undefined },
  { eic: [], eicr: ['9.7.1', '9.7.2', '9.7.3', '9.7.4'], what: 'recessed downlighters', has: (p) => said(p.points.some((x) => x.kind === 'downlight'), fitted(p)) },
  { eic: ['16.0'], eicr: ['9.2'], what: 'equipment powered over its data cable', has: () => undefined },
]

export interface Absent {
  what: string
  items: string[]
  /** The numbers they are known by. */
  says: string[]
  /** The project shows there is none, so it is ticked to start with. */
  sure: boolean
}

/** What a fire alarm system may be without, by the list that has lines about it. A job never says, so it is asked and not taken for granted. What most of them do not have says N/A there to begin with. */
const FIRE: Record<string, readonly (readonly [what: string, items: readonly string[]])[]> = {
  'fire-commission checks': [['visual alarm devices', ['4']], ['link to a receiving centre', ['10']], ['interfaces with other systems', ['11']]],
  'fire-accept accepted': [['link to a receiving centre', ['3']]],
  'fire-service tested': [['link to a receiving centre', ['2.7', '2.8']]],
  'fire-service yearInspected': [['visual alarm devices', ['4.3', '4.4']]],
  'fire-service yearTested': [['interfaces with other systems', ['5.4']]],
}

/** Things the job may not have, with the items about them that are still blank. Anything the project does have is left out. */
export function mayBeAbsent(form: FormDef, sec: Checklist, data: Record<string, unknown>, p: Project): Absent[] {
  const fire = FIRE[`${form.id} ${sec.id}`]
  if (fire)
    return fire.flatMap(([what, all]) => {
      const items = all.filter((no) => !str(data[chkKey(sec.id, no)]))
      return items.length ? [{ what, items, says: items.map((no) => itemLabel(no, sec.items)), sure: false }] : []
    })
  const key = form.id === 'eic' ? 'eic' : form.id === 'eicr' ? 'eicr' : undefined
  if (!key || (sec.id !== CODED && sec.id !== CODED_FULL)) return []
  const on = new Set(sec.items.map((x) => x.no))
  return THINGS.flatMap((t) => {
    const has = t.has(p)
    const items = t[key].filter((no) => on.has(no) && !str(data[chkKey(sec.id, no)]))
    return has || !items.length ? [] : [{ what: t.what, items, says: items.map((no) => itemLabel(no, sec.items)), sure: has === false }]
  })
}

/** The items of the other forms that say N/A to begin with, about something that this job may well have. */
const READY: Record<string, readonly (readonly [no: string, has: (p: Project) => boolean])[]> = { 'fire-domestic': [['12', (p) => p.circuits.some((c) => c.kind === 'fire')]] }
/** Items about a thing that is there which come to nothing all the same, as a rule: SELV in a bathroom, a second one of it, a supply that takes over from the mains. */
const STILL_NONE = new Set(['4.21', '6.2', '8.2', '12.3', '12.4', '12.5'])
/** Each form as it is where some of those things are there, so that it is the same one for as long as they are. */
const made = new WeakMap<FormDef, Map<string, FormDef>>()
/** The form as it is for this job. That there is none of a thing is the ready answer to the items about it, as most jobs have none: not so where this one has it. */
export function onThisJob(form: FormDef, p: Project): FormDef {
  const key = form.id === 'eic' ? 'eic' : form.id === 'eicr' ? 'eicr' : undefined
  const there = new Set(key ? THINGS.flatMap((t) => (t.has(p) ? t[key].filter((no) => !STILL_NONE.has(no)) : [])) : READY[form.id]?.filter(([, has]) => has(p)).map(([no]) => no))
  if (!there.size) return form
  const [cuts, as] = [made.get(form) ?? new Map<string, FormDef>(), [...there].join()]
  const cut = cuts.get(as) ?? { ...form, sections: form.sections.map((s): SectionDef => (s.kind === 'checklist' && s.items.some((x) => x.usual && there.has(x.no)) ? { ...s, items: s.items.map((x) => (there.has(x.no) ? { ...x, usual: undefined } : x)) } : s)) }
  made.set(form, cuts.set(as, cut))
  return cut
}

/** What the job does have, with the items of a report that say there is none of it. A certificate is only for the work that was done, which may have had nothing to do with it. */
export function saidNone(form: FormDef, sec: SectionDef, data: Record<string, unknown>, p: Project): Omit<Absent, 'sure'>[] {
  if (form.id !== 'eicr' || sec.kind !== 'checklist' || (sec.id !== CODED && sec.id !== CODED_FULL)) return []
  return THINGS.flatMap((t) => {
    const items = t.has(p) ? t.eicr.filter((no) => !STILL_NONE.has(no) && notHere(data[chkKey(sec.id, no)])) : []
    return items.length ? [{ what: t.what, items, says: items.map((no) => itemLabel(no, sec.items)) }] : []
  })
}
