// What is offered beside a box on the quick way through a certificate, so that it can be pressed and need not be typed: what
// the job and the certificates before this one say, what was written there before, and what is commonly said in it. It is only
// ever offered: what goes on the certificate is what somebody pressed or typed. No screen code, so that it can be tested.

import { circuitRef } from '../model/ops'
import type { Certificate, ID, Project, Settings } from '../model/types'
import { whoIsHere } from '../platform/me'
import type { Absent } from './absent'
import { mayBeToday } from './answers'
import { circuitSays, remedialValues } from './autofill'
import { keepBoards, keepWorked } from './boardAsks'
import { needOf } from './check'
import { remade } from './circuitAsks'
import { limits } from './device'
import { addMonths, intervalMonths } from './due'
import { devicesListed } from './equipment'
import { codesOn, dayInFull, daysInFull, testedOn } from './front'
import { MW_BOX } from './gives'
import { isCrossed } from './lists'
import { MINOR, minorLine } from './looks'
import { certNo } from './numbering'
import { operatorOf } from './operators'
import { phraseKey, saved, searchLibrary } from './phrases'
import { offered, workedStill } from './quick'
import { blank, boards, chkKey, CIRCUIT_COLS, manyOf, observations, reading, rows, str, tblKey, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'
import { AFTER } from './quickSteps'
import { testersKnown } from './testers'
import { USUAL, usualRows } from './usual'

type Data = Record<string, unknown>

export interface Offer {
  says: string
  /** What is put in, where that is not what it says: this box, and any others that go with it. */
  put?: Record<string, unknown>
  /** The circuit of the job that it stands for: what is there of another one goes when this is pressed (see `pickCircuit`). */
  of?: ID
}

/** Boxes with something to be read or measured in them, by their units: they are typed on the number pad, which has no letters for LIM and N/A. */
const READ = new Set(['Ω', 'MΩ', 'kA', 'ms', 'dB(A)'])
const NUMBER = new Set([...READ, 'A', 'V', 'mA', 'mm²', 'Hz', 'h', 'Ah', 'kW', 'kWp', 'kWh', 'kWh/year', 'minutes', 'weeks', 'years', 'metres', 'm'])
export const isNumber = (f: Pick<FieldDef, 'type' | 'unit'>): boolean => f.type === 'number' || (f.type === 'text' && !!f.unit && NUMBER.has(f.unit))

/** The boxes about one circuit that stand on their own, and the column of a schedule each of them is. */
const AS_COLUMN: Record<string, string> = {
  ...Object.fromEntries(Object.entries(MW_BOX).map(([col, id]) => [id, col])),
  devBs: 'bs', devType: 'type', devRating: 'rating', devKa: 'ka', liveCsa: 'live', cpcCsa: 'cpc', refMethod: 'method', wiringType: 'wiring', rcdBs: 'rcdBs', rcdIdn: 'rcdIdn', rcdRating: 'rcdRating', afddRating: 'rating', maxZs: 'maxZs', irV: 'irV',
}

const PV_IS = ['Solar panels on the roof, with one inverter', 'Solar panels with battery storage', 'Battery storage added to solar panels that were there already']
const TO_BE_DONE = ['Replacing the consumer unit', 'Adding a circuit', 'Altering a circuit', 'Finding and repairing a fault', 'Inspection and testing', 'Replacing accessories']
/** What is commonly said in a box, by what the box is: on one form alone where its name has the form after it. */
const STOCK: Record<string, readonly string[]> = {
  reason: ['Landlord’s electrical safety check', 'Change of occupancy', 'Routine inspection, now due', 'Mortgage or insurance request'],
  'extent@eicr': ['The whole of the fixed electrical installation'],
  'extent@eic': ['Full rewire', 'New consumer unit', 'New circuit', 'Electrical installation of a new building'],
  'extent@visual': ['The whole of the electrical installation'],
  ...Object.fromEntries(['pv', 'pv-inspect', 'pv-check', 'pv-handover'].map((id) => [`extent@${id}`, PV_IS])),
  'extent@pv-array': ['All the strings of a new array', 'One string, after a repair'],
  'extent@sseg': ['Solar panels with one inverter', 'Solar panels with battery storage', 'Battery storage'],
  'extent@isolation': TO_BE_DONE,
  'extent@risk': TO_BE_DONE,
  'extent@handover': ['Consumer unit replaced', 'Circuit added', 'Circuit altered', 'Fault found and repaired', 'Inspection and testing', 'Accessories replaced'],
  'extent@meiwc': ['One socket-outlet added', 'One light added', 'One fused connection unit added', 'Socket-outlets moved'],
  verifyScope: ['The whole of the system'],
  existingComments: ['No defects seen', 'Not inspected, but for the circuit worked on'],
  nextReason: ['The type of installation and its use', 'Its age and condition', 'Change of occupancy'],
  nextInspection: ['1 year', '3 years', '5 years', '10 years'],
  wiringAge: ['5', '10', '20', '30', '40', 'Not known'],
  alterationsAge: ['1', '5', '10', '20', 'Not known'],
  propertyAge: ['Not known'],
  commissioned: ['Not known'],
  electrodeType: ['Rod', 'Tape', 'Plate'],
  electrodeLocation: ['Outside, by the meter', 'Front garden', 'Back garden', 'Under the floor'],
  electrodeMethod: ['Electrode tester', 'Loop tester'],
  maxDemandBasis: ['A per phase', 'A per phase, after diversity'],
  bondOther: ['N/A'],
  u: ['230', '400'],
  u0: ['230'],
  freq: ['50'],
  supplies: ['1'],
  supplyBs: ['BS 1361', 'BS 88-3', 'BS 88-2', 'LIM'],
  supplyType: ['2', 'C', 'gG', 'LIM'],
  supplyRating: ['60', '80', '100', 'LIM'],
  supplyKa: ['16.5', '33', '80', 'LIM'],
  earthCsa: ['6', '10', '16'],
  bondCsa: ['6', '10', '16', 'N/A'],
  mainBs: ['BS EN 60947-3', 'BS EN 61008', 'BS EN 60947-2'],
  mainType: ['N/A', 'B', 'C', 'gG'],
  mainRating: ['63', '80', '100', '125'],
  mainVoltage: ['230', '400'],
  mainFuse: ['N/A'],
  mainIdn: ['30', '100', '300', 'N/A'],
  mainDelay: ['0', 'N/A'],
  rcdDelay: ['0', 'N/A'],
  zones: ['1', '2', '4', '8'],
  elDuration: ['3', '1'],
  onBattery: ['1', '2', '5'],
  objectives: ['Protection of life: early warning for everyone in the building', 'Protection of property: a fire found early, and the fire service called'],
  nonCompliances: ['None'],
  outstanding: ['None'],
  // asked only where some of it is still to be done
  'outstanding@remedial': ['The items above that are not ticked', 'Waiting for parts', 'Waiting for access', 'Waiting for the client to agree to the work'],
  comments: ['None'],
  workDone: ['Serviced and tested. Nothing else was needed'],
  defects: ['None'],
  // asked only where one of them failed
  'defects@el-monthly': ['Battery to be replaced', 'Lamp to be replaced', 'Luminaire to be replaced'],
  soakWeeks: ['1', '2', '4'],
  'soakWeeks@fire-commission': ['1', '2', '4', 'N/A'],
  standby: ['24', '72'],
  falseAlarms: ['0', '1', '2', 'Not known'],
  falseAlarmRate: ['0', 'Not known'],
  occupier: ['Tenant', 'Nobody at present'],
  'operationalLimitations@visual': ['None', 'No accessories were taken off', 'Nothing hidden in walls, floors or the loft was looked at'],
  cuBreakers: ['B', 'C', 'B, C', '1', '2', '3', 'Not known'],
  cuRcdBs: ['BS EN 61008', 'BS EN 61009', 'N/A'],
  cuRcdIdn: ['30', '100', '300'],
  specification: ['The designer’s drawings and specification', 'BS 5839-1'],
  falseAlarmCauses: ['None known', 'Cooking', 'Steam', 'Dust from building work'],
  modification: ['Detector added', 'Detector moved', 'Detector changed for another type', 'Call point added', 'Sounder added', 'Zone added', 'Panel replaced'],
  related: ['None'],
  systemMaker: ['Not known'],
  systemMakerPhone: ['Not known'],
  systemInstaller: ['Not known'],
  systemInstallerPhone: ['Not known'],
  'nextInterval@el-periodic': ['1 month', '1 year'],
  evLocation: ['Front wall, outside', 'Side wall, outside', 'Garage', 'Driveway', 'Car park'],
  // in words here, as the job has them where the circuit is drawn
  'circuitRef@ev': ['EV charge point', 'Car charger'],
  'devRating@ev': ['RCBO B40 A', 'RCBO C40 A', 'MCB B40 A', 'MCB C40 A', 'RCBO B32 A', 'RCBO C32 A'],
  'liveCsa@ev': ['T&E 6 mm²', 'T&E 10 mm²', 'SWA XLPE 4 mm²', 'SWA XLPE 6 mm²', 'SWA XLPE 10 mm²'],
  evLoadHow: ['Clamp on the meter tails, set to 60 A', 'Clamp on the meter tails, set to 80 A', 'Clamp on the meter tails, set to 100 A'],
  evDnoRef: ['Not given yet'],
  pvWhere: ['Main roof, facing south', 'Roof facing east and west', 'Garage roof', 'Flat roof', 'On the ground'],
  pvStorage: ['None'],
  circuitsTested: ['All of the PV system', 'The strings', 'The AC side'],
  accreditation: ['MCS', 'NICEIC', 'NAPIT', 'ECA', 'SELECT'],
  dangerWhat: ['Live parts that can be touched', 'Front or blanks missing from the consumer unit, with live parts that can be touched', 'Damaged socket-outlet, with live parts that can be touched', 'Damaged cable, with live conductors that can be touched', 'Signs of burning or overheating', 'No earth, so metalwork that can be touched could become live', 'Line and neutral reversed at the supply', 'Water getting into electrical equipment'],
  dangerWhyOn: ['The customer did not agree to it being switched off', 'It feeds something that cannot be switched off'],
  isoLocksAt: ['Consumer unit', 'Main switch', 'Local isolator'],
  isoNoticesAt: ['Consumer unit', 'Main switch', 'Local isolator'],
  instProving: ['Known live source'],
  isoOther: ['None', 'Solar panels, isolated at the inverter', 'Battery, isolated at its own switch', 'Generator, locked off'],
  jobRest: ['Waiting for parts', 'To be tested once the supply is on', 'Making good, by others'],
  dangerAction: ['Circuit isolated and locked off, and a warning label fitted', 'Made safe, and left switched off', 'None: the customer did not agree to it being switched off'],
  dangerNext: ['Repair before it is used again', 'An inspection and test of the whole installation'],
  raControls: ['None'],
  jobFurther: ['None'],
  isoNotes: ['None'],
}

/** The same for a column of a table, by the table and the column. */
const ON_A_LINE: Record<string, readonly string[]> = {
  'items.desc': ['Kettle', 'Toaster', 'Microwave', 'Fridge', 'Extension lead', 'Mains lead', 'Monitor', 'Computer', 'Laptop charger', 'Printer', 'Desk lamp', 'Fan heater', 'Fan', 'Vacuum cleaner', 'Phone charger', 'Television', 'Coffee machine', 'Dishwasher', 'Washing machine', 'Iron', 'Drill'],
  'items.lead': ['1.5 × 0.75', '2 × 1', '2 × 1.5', 'N/A'],
  'items.leak': ['N/A'],
  'untested.desc': ['Kettle', 'Toaster', 'Microwave', 'Fridge', 'Extension lead', 'Monitor', 'Computer', 'Laptop charger', 'Printer'],
  'works.what': ['Socket-outlet added', 'Light added', 'Fused connection unit added', 'Accessory replaced', 'Socket-outlet moved'],
  'cables.circuit': ['Loop 1', 'Zone 1', 'Sounder circuit 1', 'Supply to the panel'],
  'cables.cable': ['Fire-resistant, 1.5 mm²', 'Fire-resistant, 2.5 mm²'],
  'materials.item': ['Double socket', 'Single socket', 'Light switch', 'Fused connection unit', 'Light fitting', 'Downlight', 'RCBO', 'Consumer unit', 'Smoke alarm', 'Heat alarm', 'Back box', 'Junction box', 'Twin and earth, 1.5 mm²', 'Twin and earth, 2.5 mm²', 'Twin and earth, 6 mm²', 'Trunking', 'Conduit'],
}
/** What an extinguisher holds goes by what is in it. */
const HOLDS: [is: RegExp, sizes: readonly string[]][] = [
  [/co2|clean/i, ['2 kg', '5 kg']],
  [/powder/i, ['1 kg', '2 kg', '4 kg', '6 kg', '9 kg']],
  [/wet/i, ['2 L', '3 L', '6 L']],
  [/water|foam/i, ['2 L', '3 L', '6 L', '9 L']],
  [/blanket/i, ['1 m × 1 m', '1.2 m × 1.2 m', '1.8 m × 1.2 m']],
]
/** Which circuit a piece of work was on: one of those on the schedule, or before there is one what most homes have. */
function circuitsOn(data: Data): string[] {
  const on = boards(data).flatMap((b, _, all) => b.circuits.filter((r) => !blank(r.desc)).map((r) => [all.length > 1 && `${str(b.f.name)} · `, r.no && `${r.no}. `, r.desc].filter(Boolean).join('')))
  return on.length ? on : USUAL.map((x) => x.name)
}
/** What is commonly done about something that was found, by the words it was found in. `whole`: there is nothing to add to that, such as that it was replaced. */
const PUT_RIGHT: [is: RegExp, done: readonly string[], whole?: boolean][] = [
  [/supplementary/i, ['Supplementary bonding fitted'], true],
  [/^(?!.*supplementary).*\bbond/i, ['Main bonding conductor fitted', 'Main bonding conductor replaced', 'Bonding connection made good, and labelled'], true],
  [/means of earthing|earth electrode|earthing conductor/i, ['Earthing conductor fitted', 'Earth electrode fitted', 'Earth connection made good'], true],
  [/\bcpc\b|protective conductor|not earthed|no earth\b/i, ['Protective conductor connected', 'Protective conductor fitted', 'Circuit rewired']],
  [/\brcds?\b|rcbo|residual|additional protection/i, ['RCBO fitted', 'RCD fitted', 'Consumer unit replaced']],
  [/polarity|transposed|\breversed\b/i, ['Polarity put right']],
  [/\bring\b/i, ['Break in the ring found and repaired', 'Changed to a radial circuit']],
  [/borrowed|shared/i, ['Circuits separated, each with a neutral of its own'], true],
  [/single.pole|in the neutral/i, ['Moved to the line conductor'], true],
  [/rating (exceeds|is too)|overload|current.carrying/i, ['Device changed for one of the right rating', 'Cable replaced']],
  [/insulation|low reading/i, ['Fault found and repaired', 'Cable replaced']],
  [/\bz ?s\b|loop impedance|disconnection time/i, ['Loose connection made good', 'Device changed for one of the right type and rating']],
  [/fire.resisting|penetrat|not sealed/i, ['Sealed with fire-resisting material'], true],
  [/damag|broken|crack|burn|scorch|overheat|worn|perish/i, ['Accessory replaced', 'Cable replaced']],
  [/\bblank|enclosure|\bopening|\bhole|\bcover\b|\bbarrier|live parts|\bip ?[24]/i, ['Blank fitted', 'Cover fitted', 'Enclosure replaced']],
  [/\bloose\b|\bterminal|\bconnection/i, ['Connections made good']],
  [/could not be traced|not known|identif/i, ['Circuit traced and labelled']],
  [/\blabel|\bnotice|\bwarning|\bchart\b/i, ['Label fitted', 'Notice fitted', 'Circuit chart fitted'], true],
  [/fuse ?board|consumer unit|distribution board/i, ['Consumer unit replaced']],
  [/smoke|heat alarm|detector/i, ['Alarm fitted', 'Alarm replaced'], true],
]
function putRight(r: Readonly<Record<string, string>>): string[] {
  // where it is comes after what it is, and says nothing of what was done
  const found = (r.fault ?? '').split(' — ')[0]
  const on = PUT_RIGHT.filter(([is]) => is.test(found))
  const done = [...new Set(on.flatMap(([, says]) => says))].slice(0, 4)
  return [...done, ...(r.code === 'FI' ? ['Looked into: nothing had to be done'] : []), ...(on.some(([, , whole]) => whole) ? [] : [...(done.length > 2 ? [] : ['Repaired', 'Replaced']), 'Disconnected, and made safe'])]
}
/** What is commonly said in one box of a line. `data`: the certificate that the line is on, and `p`: the job. */
export function onALine(table: string, col: string, r: Readonly<Record<string, string>>, data: Data = {}, p?: Pick<Project, 'certificates'>): readonly string[] {
  if (table === 'works' && col === 'circuit') return circuitsOn(data)
  // a report that somebody else wrote is copied from paper: what is commonly found, of the code it was given, and by what has been typed of it so far
  if (table === 'works' && col === 'fault') return r.fault?.trim() || r.code ? searchLibrary(r.fault ?? '', r.code || undefined).map((o) => o.text).slice(0, 6) : []
  if (table === 'works' && col === 'how') return putRight(r)
  // what was altered has a certificate of its own, and its number goes beside what it put right
  if (table === 'works' && col === 'cert') return (p?.certificates ?? []).filter((c) => /^(eic|meiwc)\b/.test(c.formId) && c.number && !c.replacedBy).slice(0, 4).map(certNo)
  // cable and what it runs in go by the metre
  if (table === 'materials' && col === 'qty') return /cable|twin and earth|flex\b|swa\b|trunking|conduit/i.test(r.item ?? '') ? ['5 m', '10 m', '25 m', '50 m'] : ['1', '2', '3', '4']
  // as many zones as the system is down as having, and the first few where it does not say or has one loop for all of them
  if (table === 'devices' && col === 'zone') return Array.from({ length: Math.min(12, Math.max(4, Number(/^\s*(\d+)/.exec(str(data.zones))?.[1] ?? 0))) }, (_, i) => String(i + 1))
  if (col === 'capacity') return HOLDS.find(([is]) => is.test(r.type ?? ''))?.[1] ?? []
  return ON_A_LINE[`${table}.${col}`] ?? []
}

/** What is commonly written in beside an item of a list, by what it asks for. */
const BESIDE: Record<string, readonly string[]> = { 'This visit': ['100%', '50%', '25%'], 'Action taken': ['None needed'], 'Local or remote': ['Local', 'Remote'], 'Which was done': ['Recommissioned to Clause 45', 'Tested to Clause 46'] }
/** `firms`: the ones that the certificate has on it, for a box that asks who did something. */
export const besideItem = (asks: string, firms: readonly string[] = []): readonly string[] => BESIDE[asks] ?? (/ by$/.test(asks) ? [...new Set(firms.map((x) => x.trim()).filter(Boolean))] : [])

/** Where the certificate says itself whether there is one: what its alarms are, the grade of them, and which test it was. */
const heatAlarm = (d: Data) => {
  const kinds = rows(d, 'alarms').filter((r) => !Object.values(r).every(blank)).map((r) => str(r.type))
  return kinds.some((x) => /^(heat|multi)/i.test(x)) ? true : kinds.length && kinds.every(Boolean) ? false : undefined
}
const byGrade = (no: RegExp, yes: RegExp) => (d: Data) => (no.test(str(d.fireGrade)) ? false : yes.test(str(d.fireGrade)) ? true : undefined)
/** What a list asks about that is not there everywhere: the form and the list, the items, what they are about, and whether it is there. */
const NOT_ALWAYS: [form: string, list: string, items: readonly string[], what: string, has?: (d: Data) => boolean | undefined][] = [
  ['el-periodic', 'checks', ['4'], 'full duration test this time', (d) => (/^monthly/i.test(str(d.testType)) ? false : /^annual/i.test(str(d.testType)) ? true : undefined)],
  ['fire-domestic', 'commissioning', ['11'], 'heat alarm', heatAlarm],
  ['fire-domestic-service', 'service', ['8', '9'], 'alarms on the mains', byGrade(/^F/, /^[A-D]/)],
  ['fire-domestic-service', 'service', ['10'], 'batteries that can be changed', byGrade(/^(D1|F1)$/, /^(D2|F2)$/)],
  ['fire-domestic-service', 'service', ['13'], 'false alarms since the last visit'],
  ['fire-accept', 'accepted', ['6'], 'tests asked for when it was bought'],
  ['visual', 'cuNotices', ['4'], 'wiring in both the old and the new colours'],
  ['pv-inspect', 'inShock', ['2.1'], 'RCD on the circuit'],
  ['pv-inspect', 'inShock', ['2.3', '2.4'], 'bonding of the frame'],
]
/** The items of a list that the certificate has nothing for, or may have nothing for, with nothing said of them yet. What the job knows of, and what a fire alarm for a building may be without, is in absent.ts. */
export function notThere(form: Pick<FormDef, 'id'>, sec: Pick<SectionDef, 'id'>, data: Data): Omit<Absent, 'says'>[] {
  return NOT_ALWAYS.flatMap(([on, list, nos, what, has]) => {
    if (on !== form.id || list !== sec.id) return []
    const [there, items] = [has?.(data), nos.filter((no) => blank(data[chkKey(sec.id, no)]))]
    return there || !items.length ? [] : [{ what, items, sure: there === false }]
  })
}

/** A sentence or two that is wanted again is worth showing in full. One that is a page is not. */
const MOST = 160
/** A time of day, which is Now more often than not. */
export const isTime = (f: FieldDef) => f.type === 'text' && (/time$/i.test(f.id) || /^(time|arrived|left|started|finished)\b/i.test(f.label)) && !f.unit
export const isPlace = (f: Pick<FieldDef, 'type' | 'label' | 'unit'>) => f.type === 'text' && !f.unit && /\blocation\b|^where\b/i.test(f.label)
const isCertNo = (f: FieldDef) => f.type === 'text' && f.id !== 'mcsNo' && /\b(certificate|report) (number|reference)\b|\breference of that report\b|^number of the .*certificate/i.test(f.label)
/** Which certificates a box that asks for the number of one can be about, by their form: the wiring has one of its own, and so has the array. */
const WIRING = /^(eic|meiwc|meiwc-many)$/
const ABOUT: Record<string, RegExp> = { reportNo: /^(eicr|visual)$/, workCert: WIRING, evCert: WIRING, refInspection: /^(eic|eicr|meiwc|meiwc-many)$/, refTest: /^(eic|eicr|meiwc|meiwc-many)$/, refArrayInspection: /^pv-inspect$/, refArrayTest: /^pv-array$/ }
/** What is numbered like a certificate, and is never one that something else goes with. */
const NO_CERT = /^(sheet-.+|danger|isolation|risk|handover)$/
/** The certificates of this job whose number may be what a box asks for, the last one first. */
const numbered = (f: FieldDef, cert: Pick<Certificate, 'id'>, p: Project): Certificate[] =>
  p.certificates.filter((c) => c.id !== cert.id && c.number && !c.replacedBy && (ABOUT[f.id]?.test(c.formId) ?? !NO_CERT.test(c.formId))).slice(0, 4)
/** The box that says which circuit it is about. */
export const isCircuit = (f: Pick<FieldDef, 'id'>) => f.id === 'circuitRef'
/** The boxes in the order they are asked. Which circuit it is comes before what pressing one of the job's own would fill in: the board, its number, what it is made of. */
export function circuitFirst(fields: readonly FieldDef[], form: FormDef, p: Project): readonly FieldDef[] {
  const k = fields.findIndex(isCircuit)
  const one = p.circuits[0]
  if (k < 1 || !one) return fields
  const fills = new Set(Object.keys(circuitSays(form, p, one.id)))
  const to = fields.findIndex((f) => fills.has(f.id))
  return to < 0 || to >= k ? fields : [...fields.slice(0, to), fields[k], ...fields.slice(to, k), ...fields.slice(k + 1)]
}
/** What is the same from one job to the next, and too short to be kept as wording: what your own instruments are, and what you fit. */
const KEPT = new Set(['evMake', 'evModel', 'panel', 'systemMaker', 'systemInstaller', 'instVoltage', 'instProving', 'pvModules', 'pvInverter', 'pvStorage', 'accreditation', 'specification', 'dnoOther'])
/** Whether what is typed in a box is kept, to be offered in it the next time. */
export const isKept = (f: Pick<FieldDef, 'id' | 'type'>) => f.type === 'text' && KEPT.has(f.id)
const isMe = (f: FieldDef) => f.type === 'text' && /^(assessed|key held|inspected|tested|carried out) by$/i.test(f.label)

/** Where things are in most homes, and where they are at work, for a job that nothing has been drawn on. */
const HOME = ['Hall', 'Kitchen', 'Living room', 'Landing', 'Bedroom 1', 'Bedroom 2', 'Bathroom', 'Under the stairs', 'Utility room', 'Garage', 'Loft', 'Meter cupboard', 'Outside']
const WORK = ['Office', 'Reception', 'Corridor', 'Staircase', 'Kitchen', 'Store', 'Staff room', 'Plant room', 'Meter cupboard', 'Outside']
/** The standards that are for places of work and the like: a fire alarm to part 1, emergency lights, extinguishers, and what is tested in service. */
const AT_WORK = /5839-1\b|5266|5306|in-service/i
/** The rooms of a job by name, each once: where nearly everything on a certificate is. With none drawn, those there are in most places of its kind. `premises`: what it says they are, and where nothing does, the kind that this form is for comes first. */
export function roomNames(p: Pick<Project, 'buildings'> & Partial<Pick<Project, 'premises'>>, form?: Pick<FormDef, 'standard'>, premises = ''): string[] {
  const own = [...new Set(p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms.map((r) => r.name.trim()))).filter(Boolean))]
  if (own.length) return own
  // a job is a home until somebody says otherwise, so that it is one says nothing
  const kind = premises.trim() || (p.premises === 'domestic' ? '' : (p.premises ?? ''))
  if (/^domestic/i.test(kind)) return HOME
  if (/^(commercial|industrial)/i.test(kind)) return WORK
  return [...new Set(AT_WORK.test(form?.standard ?? '') ? [...WORK, ...HOME] : [...HOME, ...WORK])]
}

const iso = (v: unknown): string | undefined => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) ? str(v) : undefined)
/** The day this one was done, for what is so long after it. */
const dayGiven = (data: Data): string | undefined => ['visitDate', 'inspDateTo', 'inspDateFrom', 'dateCompleted'].map((id) => iso(data[id])).find(Boolean)
const dayOf = (data: Data, today: string): string => dayGiven(data) ?? today
const said = (months: number) => (months % 12 ? `${months} month${months === 1 ? '' : 's'}` : `${months / 12} year${months === 12 ? '' : 's'}`)

export interface Around {
  form: FormDef
  cert: Pick<Certificate, 'id' | 'data'>
  p: Project
  s: Settings
  /** The day and the time it is here. */
  today: string
  time: string
}

const [GOOD, FAIR, UNSURE, POOR] = ['Good, with no sign of damage or wear', 'Satisfactory for its age. Improvement is recommended', 'Satisfactory for its age. Further investigation is advised', 'Poor. Work is needed before it is safe to go on using']
/** The condition of the whole of it, in the words that what was found leaves room for: nobody says of a C2 that there is no sign of damage. */
function conditionFor(data: Data): string[] {
  const { C1, C2, C3, FI } = codesOn(data)
  if (C1 + C2) return [POOR]
  return C3 + FI ? [...(C3 ? [FAIR] : []), ...(FI ? [UNSURE] : [])] : [GOOD, FAIR, POOR]
}

/** What a fire alarm is for, by its category: one for life, one for property, and a combined system for both. */
function objectivesOf(data: Data): readonly string[] {
  const [life, property] = [/\b[LM]\d?\b/, /\bP\d\b/].map((is) => is.test(str(data.fireCategory)))
  const [first, second] = STOCK.objectives
  return life && property ? ['Protection of life and of property: early warning for everyone in the building, and the fire service called'] : life ? [first] : property ? [second] : [first, second]
}
/** What it covers, for the categories that are that very thing. What is protected on the others is for whoever designs it to say, and the whole of a building is another category. */
const COVERS: Record<string, string> = { L4: 'The escape routes', L3: 'The escape routes, and the rooms that open on to them', L2: 'The escape routes, the rooms that open on to them, and the rooms of high risk' }

const BATTERIES = 'Batteries checked. Nothing else was needed'
const poor = (data: Data) => str(data.overall) === 'UNSATISFACTORY'
/** Something was found that is not right: crossed on a list, written up, or said by the result. */
const amiss = (data: Data) => poor(data) || observations(data).length > 0 || Object.entries(data).some(([k, v]) => k.startsWith('chk:') && isCrossed(v))
/** What was written about everything that is crossed, and about each alarm or extinguisher that failed, in one go. Undefined where nothing is. */
function crossed(data: Data): string | undefined {
  const lines = ['alarms', 'extinguishers'].flatMap((t) => rows(data, t).filter((r) => r.result === 'Fail' || isCrossed(r.tested) || isCrossed(r.linked)))
  const all = [
    ...Object.entries(data).flatMap(([k, v]) => (k.startsWith('chk:') && isCrossed(v) ? [str(data[k.replace('chk:', 'rem:')]).trim()] : [])),
    ...lines.map((r) => {
      const [which, words] = [[r.type, r.location].filter(Boolean).join(', '), str(r.notes).trim() || (r.codes === 'Condemned' ? 'condemned' : '')]
      return which && words ? `${which}: ${words}` : words
    }),
  ]
  return all.length ? [...new Set(all.filter(Boolean))].join('. ') : undefined
}
/** What was done to a fire alarm, by how far the visit goes: nothing is serviced on a call-out, and a quarterly look goes no further than the batteries. That nothing else was needed is only offered where nothing was found. */
function workOn(data: Data): readonly string[] {
  if (/call-out/i.test(str(data.visitType))) return ['Detector replaced', 'Call point replaced', 'Standby batteries replaced', 'Fault in the wiring found and put right', 'False alarm looked into. No fault was found']
  const covers = manyOf(data.visitCovers)
  if (covers.length === 1 && /batteries/i.test(covers[0])) return amiss(data) ? ['Batteries checked', 'Batteries checked, and replaced'] : [BATTERIES]
  return amiss(data) ? ['Serviced and tested', ...['the standby batteries', 'a detector', 'a call point'].map((x) => `Serviced and tested, and ${x} replaced`)] : STOCK.workDone
}

/** So many false alarms in a year for every hundred detectors, which are the first of the figures for how many devices there are. None is none, however many there are, and a system that has only call points has no detectors to go by. */
function falseRate(d: Data): string {
  const [n, of] = [str(d.falseAlarms).trim(), Number(/^\s*(\d+)/.exec(str(d.devices))?.[1])]
  if (n && str(d.fireCategory) === 'M') return 'Not applicable'
  return /^0+$/.test(n) ? '0' : /^\d+$/.test(n) && of ? String(Number(((Number(n) * 100) / of).toFixed(1))) : ''
}

/** Where the panel on a list of devices is, if there is one and no more. */
const panelAt = (d: Data): string => {
  const panels = rows(d, 'devices').filter((r) => str(r.type) === 'Fire alarm panel')
  return panels.length === 1 ? str(panels[0].location) : ''
}

/** When a day on site begins, for a job sheet that is filled in at the end of it: as many as there is room for beside the box. */
const STARTS = ['08:00', '08:30']

/** What to offer for a box, the likeliest first. */
export function offersFor(f: FieldDef, { form, cert, p, s, today, time }: Around): Offer[] {
  const { data } = cert
  const put = (says: string, to: unknown): Offer => ({ says, put: { [f.id]: to } })
  const plain = (list: readonly (string | undefined)[], max = 12) => [...new Set(list.map((x) => x?.trim() ?? '').filter(Boolean))].slice(0, max).map((says) => ({ says }))

  if (f.type === 'date') {
    if (/^next/.test(f.id)) {
      const day = dayOf(data, today)
      // a home that is let is looked at every five years at the longest
      const all = !/inspection/i.test(f.id) ? [1, 3, 6, 12] : form.variant === 'rented' ? [12, 36, 60] : [12, 36, 60, 120]
      // so long as it says beside it is one of them
      const by = intervalMonths(str(data.nextInterval))
      // how long it is until then is written in a box beside it on some of them, and goes with the day
      const beside = f.id === 'nextVisit' && boxesById(form).get('nextInterval')?.f.type === 'text'
      return (by && !all.includes(by) ? [by, ...all] : all).map((n): Offer => ({ says: said(n), put: { ...(beside ? { nextInterval: said(n) } : {}), [f.id]: addMonths(day, n) } }))
    }
    const out: Offer[] = []
    const days = testedOn(data)
    if (days && /^(inspDateFrom|inspDateTo|visitDate|dateCompleted)$/.test(f.id) && days[1] !== today) {
      const [from, to] = days
      const both = to !== from && f.id === 'inspDateFrom' && blank(data.inspDateTo) && has(form, 'inspDateTo')
      out.push({ says: `Tested ${daysInFull(from, to).replace(` ${today.slice(0, 4)}`, '')}`, put: both ? { inspDateFrom: from, inspDateTo: to } : { [f.id]: f.id === 'inspDateFrom' ? from : to } })
    }
    if (mayBeToday(f)) out.unshift(put('Today', today))
    // the time it was goes with the day, where it is asked for beside it
    const clock = f.id.replace(/Date$/, 'Time')
    if (clock !== f.id && has(form, clock)) out.push({ says: 'Now', put: { [f.id]: today, [clock]: time } })
    if (f.na) out.push(put('N/A', 'N/A'))
    return out
  }
  if (f.type !== 'text' && f.type !== 'area' && f.type !== 'number') return []

  // the testers there are have a row of their own under the box
  if (f.id === 'instMft') return []
  if (isTime(f)) return [put('Now', time), ...(f.id === 'jobArrive' ? STARTS.filter((x) => x < time).map((x) => put(x, x)) : [])]
  // the box is for where it is and for what it is
  if (f.id === 'dbWhere' && !p.boards.length) return plain([...AT_THE_BOARD, 'Kitchen', 'Loft', 'Outside'].map((x) => `${x}, consumer unit`))
  // the two addresses are the same one more often than not
  if (f.id === 'siteAddress' || f.id === 'clientAddress') {
    const other = f.id === 'siteAddress' ? 'clientAddress' : 'siteAddress'
    return blank(data[other]) || !has(form, other) ? [] : [put(f.id === 'siteAddress' ? 'The client’s address' : 'The installation’s address', data[other])]
  }
  if (f.id === 'agreedWith') return plain([str(data.clientName), str(data.occupier)])
  // on most small systems the one who puts it in commissions it as well
  if (f.id === 'resultsTo' || f.id === 'drawingsTo') return plain([s.company.name, str(data.clientName), f.id === 'drawingsTo' ? 'Supplied by others' : undefined])
  // with some down, it is not none
  if (f.id === 'falseAlarmRate' && (falseRate(data) || /[1-9]/.test(str(data.falseAlarms)))) return plain([falseRate(data), 'Not known'])
  if (f.id === 'elCount') {
    const n = ['luminaires', 'fittings'].reduce((x, id) => x || rows(data, id).length, 0)
    return n ? [put(`${n} on the list`, String(n))] : []
  }
  // who and where is for whoever knows it to say
  if (['clientName', 'clientPhone', 'clientEmail'].includes(f.id)) return []
  if (f.id === 'reportNo') return reportOffers(f, form, cert, p)
  if (f.id === 'occupier') return [...(blank(data.clientName) ? [] : [put('The client', data.clientName)]), ...STOCK.occupier.map((says) => ({ says }))]
  if (isCircuit(f)) {
    const of = p.circuits.map((c): Offer => {
      const b = p.boards.find((x) => x.id === c.boardId)
      // what the job knows of a circuit goes in with it, where nothing has been said
      const all = circuitSays(form, p, c.id)
      return { says: `${b && b !== p.boards[0] ? `${b.name} ` : ''}${circuitRef(p, c)}. ${c.name}`, put: { ...Object.fromEntries(Object.entries(all).filter(([k, v]) => blank(data[k]) && !blank(v))), [f.id]: all[f.id] ?? c.name }, of: c.id }
    })
    return [...of, ...(of.length ? [] : form.id === 'ev' ? plain(STOCK['circuitRef@ev']) : usualOnes(form, data)), ...(ABOUT_MANY.has(form.id) ? [{ says: 'The whole installation' }] : [])]
  }

  // what the job began it with says which circuit it is on, and what was done there is put before that
  const on = f.id === 'extent' ? /^[^—\n]{3,60} — (.*\bcircuit\b[^\n]*)$/i.exec(str(data.extent).trim())?.[1] : undefined
  if (on && STOCK[`extent@${form.id}`]) return STOCK[`extent@${form.id}`].map((says) => put(says, `${says} — ${on}`))

  const before = p.certificates.find((c) => c.formId === form.id && c.id !== cert.id && !c.file && !blank(c.data[f.id]))
  const col = STOCK[`${f.id}@${form.id}`] ? undefined : CIRCUIT_COLS.find((c) => c.id === AS_COLUMN[f.id])
  const own = saved(s, phraseKey(form.id, f.id)).filter((x) => x.length <= MOST)
  const condition = f.id === 'generalCondition' ? conditionFor(data) : []
  const work = f.id !== 'workDone' ? undefined : form.id === 'fire-service' ? workOn(data) : form.id === 'fire-domestic-service' && amiss(data) ? ['Serviced and tested', 'Serviced and tested, and an alarm replaced', 'Serviced and tested, and a battery changed'] : undefined
  // what has to be put right is not nothing where the result is that something has
  // and what was wrong is the start of what has to be done about it, though it may have been put right since
  const left = f.id === 'outstanding' || f.id === 'nonCompliances' || (f.id === 'defects' && !f.quiet) ? crossed(data) : undefined
  const wrong = f.id === 'defects' ? poor(data) : left !== undefined
  const fire = f.id === 'objectives' ? objectivesOf(data) : f.id === 'areasProtected' ? manyOf(data.fireCategory).flatMap((x) => COVERS[x] ?? []) : undefined
  const list: (string | undefined)[] = [
    f.usual,
    left && left.length <= MOST ? left : undefined,
    ...condition,
    // words that were written here before: not figures, which were of another day
    ...(isNumber(f) || col ? [] : [...own.slice(0, isKept(f) ? 6 : 3), before && str(before.data[f.id]).length <= MOST && !/^\d/.test(str(before.data[f.id])) ? str(before.data[f.id]) : undefined]),
    // a sheet for what there is to say is not wanted where there is nothing
    ...(f.id === 'comments' && f.need === 'must' ? [] : (work ?? fire ?? STOCK[`${f.id}@${form.id}`] ?? STOCK[f.id] ?? (f.id.startsWith('departures') ? ['None'] : isExtent(f) ? ['The whole of the system'] : []))),
    ...(col?.id === 'irV' ? ['500', '250', '1000'] : col ? offered(col, boards(data).flatMap((b) => b.circuits), saved(s, `col:${col.id}`), { bs: str(data.devBs), rating: str(data.devRating) }) : []),
    ...(isMe(f) ? [whoIsHere(s)?.name] : []),
    ...(f.id === 'dbRef' || f.id === 'isoLocksAt' || f.id === 'isoNoticesAt' ? p.boards.map((b) => b.name) : []),
    ...(f.id === 'dbRef' && !p.boards.length ? (form.id === 'meiwc' ? ['Consumer unit', 'DB1'] : form.id === 'isolation' ? ['Consumer unit, circuit-breaker', 'Consumer unit, main switch', 'Fused connection unit', 'Local isolator'] : []) : []),
    ...(f.id === 'instVoltage' ? testersKnown(s).slice(0, 5) : []),
    ...(isCertNo(f) ? numbered(f, cert, p).map((c) => certNo(c)) : []),
    ...(isPlace(f) && isBoardPlace(f) && !p.buildings.some((b) => b.levels.some((l) => l.rooms.length)) ? AT_THE_BOARD : []),
    ...(isPlace(f) && !NOT_A_ROOM.test(f.label) ? roomNames(p, form).slice(0, 30) : []),
    ...(READ.has(f.unit ?? '') ? ['LIM', 'N/A'] : isNumber(f) && f.need !== 'must' ? ['N/A'] : []),
  ]
  // what was said of it the time before may be what cannot be said of it now
  const out = work ? [...STOCK.workDone, BATTERIES].filter((x) => !work.includes(x)) : condition.length ? [GOOD, FAIR, UNSURE, POOR].filter((x) => !condition.includes(x)) : []
  return plain(list.filter((x) => !x || !(out.includes(x) || (wrong && x === 'None'))), isPlace(f) ? 30 : 12)
}
/** The report that is acted on says itself when it was, whose, and what it left to be put right. That goes in where there is nothing yet, or only what came from another of them: nothing that somebody has written about it is put away. */
function reportOffers(f: FieldDef, form: FormDef, cert: Around['cert'], p: Project): Offer[] {
  const works = tblKey('works')
  const of = numbered(f, cert, p).map((c) => ({ says: certNo(c), all: remedialValues(c, p) }))
  const now = rows(cert.data, 'works')
  const asCame = form.sections.some((x) => tblKey(x.id) === works) && (!now.length || of.some((x) => JSON.stringify(x.all[works]) === JSON.stringify(now)))
  return of.map(({ says, all }) => ({ says, put: Object.fromEntries(Object.entries(all).flatMap(([k, v]) => ((k.startsWith('report') && has(form, k)) || (k === works && asCame) ? [[k, v ?? '']] : []))) }))
}
/** The circuits most homes have, by the boxes of the one that a form is for: what each is nearly always wired in, and the size of what protects it. Whatever can only be read off the board is left to be asked. */
let atHome: Record<string, string>[] | undefined
/** With no circuits drawn those are what is offered. One that is pressed after another takes its place, and what was typed by hand stays. */
function usualOnes(form: FormDef, data: Data): Offer[] {
  atHome ??= usualRows(USUAL, 'mcb', 0, true).map((r, i) => ({ circuitRef: USUAL[i].name, refMethod: r.method, wiringType: r.wiring, liveCsa: r.live, cpcCsa: r.cpc, devType: r.type, devRating: r.rating, ring: USUAL[i].id === 'ring' ? 'Yes' : 'No' }))
  const now = atHome.find((x) => x.circuitRef === str(data.circuitRef).trim())
  return atHome.map((x) => ({ says: x.circuitRef, put: Object.fromEntries(Object.entries(x).filter(([k]) => k === 'circuitRef' || (has(form, k) && (blank(data[k]) || str(data[k]) === now?.[k])))) }))
}
/** Whether what an offer puts in is there. The lines it brings are filled in from then on, and are not what tells. */
export const isIn = (data: Data, put: Record<string, unknown>): boolean => Object.entries(put).every(([k, v]) => Array.isArray(v) || str(data[k]).trim() === str(v).trim())
/** Where the circuit is only named, and may be all of them. */
const ABOUT_MANY = new Set(['danger', 'isolation'])
/** What is called a location, and is not the name of a room. */
const NOT_A_ROOM = /array|electrode/i
/** Where the board and the main switch are in most homes, for a job with nothing drawn. */
export const AT_THE_BOARD = ['Meter cupboard', 'Under the stairs', 'Hall', 'Garage', 'Utility room']
const isBoardPlace = (f: Pick<FieldDef, 'label'>) => /consumer unit|main switch|distribution board/i.test(f.label)
/** How much of a system it is about, where the form has not said it already. */
const isExtent = (f: FieldDef) => f.id === 'extent' && !f.usual && /^extent of/i.test(f.label)
const has = (form: Pick<FormDef, 'sections'>, id: string) => form.sections.some((x) => x.kind === 'fields' && x.fields.some((f) => f.id === id))

/** The date that is so long after this one was done, in words: for beside a box that says how long. */
export const byThen = (data: Data, today: string): string => {
  const n = intervalMonths(str(data.nextInterval))
  return n ? dayInFull(addMonths(dayOf(data, today), n)) : ''
}

/** What is meant by an answer, where the form itself says so: a six-monthly visit is the periodic one, and the lists to go through come up with that. */
const MEANS: Record<string, readonly [on: string, by: Record<string, RegExp>]> = { visitCovers: ['visitType', { Quarterly: /^quarterly/i, 'Six-monthly': /^periodic/i, Annual: /^periodic|12-month/i }] }

/** Everything on a list that passed is due again on the day that the rest of it is, until somebody gives one a day of its own. */
function dueTogether(form: Pick<FormDef, 'sections'>, was: Data, d: Data): void {
  const list = form.sections.find((s) => s.kind === 'table' && s.columns.some((c) => c.id === 'next' && c.auto))
  if (!list || !has(form, 'nextVisit')) return
  const due = (x: Data, r?: Row) => (r?.result === 'Pass' ? (iso(x.nextVisit) ?? '') : '')
  const [had, now] = [rows(was, list.id), rows(d, list.id)]
  const next = now.map((r, i) => {
    const [a, b] = [due(was, had[i]), due(d, r)]
    return a !== b && (blank(r.next) || r.next === a) ? { ...r, next: b } : r
  })
  if (next.some((r, i) => r !== now[i])) d[tblKey(list.id)] = next
}

/**
 * What goes with what is said in another box: the day the next one is due, with how long it is until then and the day of this
 * one, and what an answer means. It is put in once it is known, and kept in step for as long as nobody has given another.
 * `was`: how it stood before what has just been changed.
 */
export function keepInStep(form: Pick<FormDef, 'sections'>, was: Data, d: Data): void {
  const keep = (id: string, comesTo: (x: Data) => string) => {
    const [before, now] = [comesTo(was), comesTo(d)]
    if (now !== before && (blank(d[id]) || str(d[id]) === before)) d[id] = now
  }
  if (has(form, 'nextInterval') && has(form, 'nextVisit'))
    keep('nextVisit', (x) => {
      const [n, day] = [intervalMonths(str(x.nextInterval)), dayGiven(x)]
      return n && day ? addMonths(day, n) : ''
    })
  dueTogether(form, was, d)
  if (has(form, 'falseAlarmRate')) keep('falseAlarmRate', falseRate)
  if (form.sections.some((s) => s.kind === 'table' && s.id === 'devices') && has(form, 'panelLocation')) {
    keep('devices', devicesListed)
    keep('panelLocation', panelAt)
  }
  // the work was finished on the day of the last of it
  if (has(form, 'dateCompleted') && form.sections.some((s) => s.kind === 'table' && s.id === 'works' && s.columns.some((c) => c.id === 'date')))
    keep('dateCompleted', (x) => rows(x, 'works').map((r) => str(r.date)).filter((v) => /^\d{4}-\d\d-\d\d$/.test(v)).sort().at(-1) ?? '')
  const operators = has(form, 'mpan') ? boxesById(form).get('dno')?.f.options : undefined
  if (operators) keep('dno', (x) => operatorOf(str(x.mpan), operators))
  // nobody has the number of a firm that is not known
  for (const id of ['systemMaker', 'systemInstaller']) if (has(form, `${id}Phone`)) keep(`${id}Phone`, (x) => (str(x[id]) === UNKNOWN ? UNKNOWN : ''))
  // what the main switch is made to says what is not in it: nobody has to say that of a plain switch, a circuit-breaker or a fuse
  if (has(form, 'mainBs')) {
    keep('mainRcdType', (x) => (/60947-3|60898|\b(3871|3036|1361|88)\b/.test(str(x.mainBs)) ? 'N/A' : ''))
    keep('mainFuse', (x) => (/61008/.test(str(x.mainBs)) ? 'N/A' : ''))
  }
  keepBoards(was, d)
  keepWorked(was, d)
  // the same for the figures of a circuit that is in boxes of its own, where what is read at its board stands in the box for Ze
  if (has(form, 'circuitRemarks')) {
    const at = (x: Data): Row => ({ zdb: /\bZdb\b/.test(boxesById(form).get('ze')?.f.label ?? '') ? str(x.ze) : '' })
    const line = (x: Data): Row => ({ ...minorLine(x), remarks: str(x.circuitRemarks) })
    const [now, next] = [line(d), workedStill(line(d), line(was), at(d), at(was))]
    if (next !== now) Object.assign(d, { r1r2: next.r1r2, zs: next.zs, circuitRemarks: next.remarks })
  }
  // a circuit in boxes of its own is kept as a line of a schedule is: the most that its Zs may be goes with its device, an RCBO is its own RCD, and a fuse has none of the letters of a breaker
  if (has(form, 'devBs') && has(form, 'maxZs')) {
    const tt = (x: Data) => str(x.earthing) === 'TT'
    const [r, now] = [minorLine(was), minorLine(d)]
    const to = Object.fromEntries(['bs', 'type', 'rating'].filter((k) => r[k] !== now[k]).map((k) => [k, now[k]]))
    const next = Object.keys(to).length ? remade(r, to, tt(d)) : now
    for (const k of ['type', 'rating', 'rcdBs', 'rcdRating', 'rcdType', 'rcdIdn', 'rcdMs', 'rcdBtn']) if (r[k] === now[k] && next[k] !== now[k]) d[MINOR[k]] = next[k] ?? ''
    // the most that its Zs may be goes by all of that, so it comes after it
    keep('maxZs', (x) => limits(minorLine(x), tt(x)).maxZs)
    // one that trips at 30 mA is not made with a time delay
    keep('rcdDelay', (x) => ((reading(x.rcdIdn) ?? 99) <= 30 ? 'N/A' : ''))
  }
  // where every device is an RCBO every circuit has an RCD, and what it is made to is in its name
  if (has(form, 'cuRcdBs')) {
    const all = (x: Data) => /^RCBOs \([^;]*\)$/.test(str(x.cuDevices))
    keep('cuRcd', (x) => (all(x) ? 'Every circuit' : ''))
    keep('cuRcdBs', (x) => (all(x) && str(x.mainSwitch) !== 'RCD' && str(x.cuRcd) !== 'None' ? 'BS EN 61009' : ''))
  }
  for (const [id, [on, by]] of Object.entries(MEANS)) {
    const f = boxesById(form).get(id)?.f
    if (f?.options) keep(id, (x) => (by[str(x[on])] ? f.options!.filter((o) => by[str(x[on])].test(o)).join('; ') : ''))
  }
}

/** Whether N/A can be put in a box by a press that is for all that is left: never one that it cannot go out without, what it is all about, a date, somebody's name or address, what the certificate counts, or what is only known later. */
export function mayBeNa(f: FieldDef, form: Pick<FormDef, 'id'>): boolean {
  if (needOf(form, f) === 'must' || f.auto || AFTER.has(f.id) || /^(client|site|owner)[A-Z]|^(extent|reason|occupier|instMft|elCount|belongsTo|jobRef)$/.test(f.id)) return false
  if (f.type === 'text' || f.type === 'area' || f.type === 'number') return !/^(name|.* name|signed|assessed by|inspected by)$/i.test(f.label)
  return (f.type === 'choice' || f.type === 'select') && !!f.options?.includes('N/A')
}

const UNKNOWN = 'Not known'
/** What whoever tests a system that somebody else put in may well not be able to find out. */
const OF_THE_SYSTEM = ['commissioned', 'systemMaker', 'systemMakerPhone', 'systemInstaller', 'systemInstallerPhone']
/** Boxes that stand or fall together: where there is nothing of the kind, one press says so in all of them. A form as it is now asks first whether there is one, for most of them; a certificate begun on an earlier layout has them all empty. `put`: what one of them says instead of N/A. */
const TOGETHER: { says: string; ids: readonly string[]; put?: Record<string, string> }[] = [
  { says: 'No earth electrode', ids: ['electrodeType', 'electrodeLocation', 'electrodeRa', 'electrodeMethod'] },
  { says: 'The main switch is not an RCD', ids: ['mainRcdType', 'mainIdn', 'mainDelay', 'mainTime', 'mainRcdKa'] },
  { says: 'It is not a ring', ids: ['ringR1', 'ringRn', 'ringR2'] },
  { says: 'No RCD', ids: ['rcdType', 'rcdBs', 'rcdRating', 'rcdIdn', 'rcdDelay', 'rcdMs', 'rcdBtn'] },
  { says: 'Make, installer and date not known', ids: [...OF_THE_SYSTEM], put: Object.fromEntries(OF_THE_SYSTEM.map((id) => [id, UNKNOWN])) },
  { says: 'Nothing to bond', ids: ['bondMaterial', 'bondCsa', 'bondVerified', 'bondWater', 'bondGas', 'bondOil', 'bondSteel', 'bondLightning', 'bondOther'], put: { bondOther: 'Nothing to bond' } },
]
export interface Group {
  says: string
  /** The first box of them on the screen: it stands there. */
  at: string
  put: Record<string, unknown>
}
/** The presses for those of them that have at least two empty boxes among `shown`. `all`: every box of that part, as what one of them nearly always says goes as well. */
export function together(shown: readonly FieldDef[], all: readonly FieldDef[], data: Data): Group[] {
  return TOGETHER.flatMap(({ says, ids, put }) => {
    const mine = all.filter((f) => ids.includes(f.id))
    const here = shown.filter((f) => ids.includes(f.id))
    // the ones that wait for another box go by themselves once it is answered
    if (here.filter((f) => !f.when && blank(data[f.id])).length < 2) return []
    const open = mine.filter((f) => blank(data[f.id]) || str(data[f.id]) === f.usual)
    // whatever is there says that there is one
    if (mine.some((f) => !open.includes(f) && str(data[f.id]) !== 'N/A')) return []
    return [{ says, at: here[0].id, put: Object.fromEntries(open.map((f) => [f.id, put?.[f.id] ?? 'N/A'])) }]
  })
}

/** Every box that is on this form, by its id. */
export const boxesById = (form: Pick<FormDef, 'sections'>): Map<string, { f: FieldDef; sec: SectionDef }> => new Map(form.sections.flatMap((sec) => (sec.kind === 'fields' ? sec.fields.map((f) => [f.id, { f, sec }] as const) : [])))
