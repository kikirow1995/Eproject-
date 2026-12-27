// Items on an inspection schedule for things a job may not have at all: a
// bathroom, solar panels, a battery. What the app can tell from the project is
// offered as N/A with the reason; the rest is listed for the user to say.

import { hasBath } from '../model/catalog'
import type { Project } from '../model/types'
import { supplyState } from './gives'
import { chkKey, itemLabel, str, type FormDef, type SectionDef } from './schema'

type Checklist = Extract<SectionDef, { kind: 'checklist' }>

interface Thing {
  /** The items about it, on each form. */
  eic: string[]
  eicr: string[]
  what: string
  /** False: it is not there. True: it is. Undefined: the project does not say. */
  has: (p: Project) => boolean | undefined
}

const drawn = (p: Project) => p.buildings.some((b) => b.levels.some((l) => l.rooms.length > 1))
/** Equipment only counts as missing where equipment has been put in at all. */
const fitted = (p: Project) => p.circuits.length > 0 && (p.points.length > 0 || p.assets.length > 0)
const said = (there: boolean, known: boolean): boolean | undefined => there || (known ? false : undefined)

const isGenerator = (p: Project) => p.points.some((x) => x.kind === 'inverter' || x.kind === 'pv-isolator') || p.assets.some((a) => a.category === 'renewables') || p.certificates.some((c) => c.formId === 'pv')
const isBattery = (p: Project) => p.points.some((x) => x.kind === 'battery') || p.assets.some((a) => a.category === 'renewables' && /batter|storage/i.test(`${a.name} ${a.kind ?? ''}`))
const isBath = (p: Project) => p.buildings.some((b) => b.levels.some((l) => l.rooms.some((r) => hasBath(r.type)))) || p.points.some((x) => x.kind === 'shower') || p.circuits.some((c) => c.kind === 'shower')
const isRcd = (p: Project) => p.circuits.some((c) => c.rcd) || p.boards.some((b) => b.mainType === 'rcd')

const THINGS: Thing[] = [
  { eic: ['2.0'], eicr: ['2.1', '4.11', '4.21', '4.22'], what: 'solar panels, generator or other supply', has: (p) => said(isGenerator(p) || isBattery(p), fitted(p)) },
  { eic: ['14.0'], eicr: ['8.1', '8.2'], what: 'solar panels or battery working with the mains', has: (p) => said(isGenerator(p) || isBattery(p), fitted(p)) },
  { eic: ['15.0'], eicr: ['9.1'], what: 'battery', has: (p) => said(isBattery(p), fitted(p)) },
  { eic: ['12.0'], eicr: ['6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7', '6.8'], what: 'bath or shower room', has: (p) => said(isBath(p), drawn(p)) },
  { eic: [], eicr: ['3.2'], what: 'earth electrode', has: (p) => said(p.supply.earthing === 'TT' || p.supply.earthing === 'IT' || p.points.some((x) => x.kind === 'earth-rod'), supplyState(p).has('earthing')) },
  { eic: [], eicr: ['4.10'], what: 'RCD', has: (p) => said(isRcd(p), p.circuits.length > 0) },
  { eic: [], eicr: ['4.23'], what: 'AFDD', has: (p) => said(p.circuits.some((c) => c.afdd), p.circuits.length > 0) },
  { eic: ['13.0'], eicr: ['7.1', '7.2'], what: 'other special installation, such as a pool, a sauna or a caravan', has: () => undefined },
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

/** Things the job may not have, with the items about them that are still blank. Anything the project does have is left out. */
export function mayBeAbsent(form: FormDef, sec: Checklist, data: Record<string, unknown>, p: Project): Absent[] {
  const key = form.id === 'eic' ? 'eic' : form.id === 'eicr' ? 'eicr' : undefined
  if (!key || sec.id !== 'insp') return []
  return THINGS.flatMap((t) => {
    const has = t.has(p)
    const items = t[key].filter((no) => !str(data[chkKey(sec.id, no)]))
    return has || !items.length ? [] : [{ what: t.what, items, says: items.map((no) => itemLabel(no, sec.items)), sure: has === false }]
  })
}
