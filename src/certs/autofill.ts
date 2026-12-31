// Fill certificates from the project model, the recorded test results and
// the company settings. Only what someone has entered or confirmed is carried
// across: modelled expectations and the figures a new job starts with never are.

import { CABLE_TYPE, deviceShort, OCPD_TYPE } from '../elec/bs7671'
import { circuitRef, uid } from '../model/ops'
import { ASSET_TYPE } from '../model/site'
import type { Asset, Board, Certificate, CertTemplate, ID, Project, Settings } from '../model/types'
import { workDone } from '../model/worklog'
import { whoIsHere } from '../platform/me'
import { describeCircuits, readingsMark, scheduleBoards, takesCircuits } from './covers'
import { circuitAt, equipmentAt, fireDevices, isExtinguisher, solarSays, testCells } from './equipment'
import { inspectedBefore } from './follow'
import { formOf, onNewest, pickOf } from './forms'
import { jobSays, jobSums, locationOf, minorWorksValues, obsRow, projectObservations, schedules, supplyState, unitSays, zeAt } from './gives'
import { isDate } from './due'
import { samePlace } from './life'
import { certNo, nextNumber } from './numbering'
import { operatorOf } from './operators'
import { countsFrom, ofItsVisit, patDay, patRows, testedWith } from './patRows'
import { putTemplate } from './templates'
import { testersFor } from './testers'
import { allItems, blank, BOARD_RESULTS, boards, codedSchedule, itemLabel, keepCode, mayBeUnsigned, notHere, observations, RESULT_COLS, rows, sigKey, str, tblKey, type BoardSched, type FormDef, type Row } from './schema'

export { circuitRow, MW_BOX, projectObservations } from './gives'

/** Values every form can draw on, keyed by the shared field ids. */
export function commonValues(p: Project, s: Settings, formId = '', covers?: readonly ID[]): Record<string, unknown> {
  return {
    ...jobSays(p, formId, covers),
    ...jobSums(p, formId, covers),
    ...testersFor(s, formId === 'pat'),
    schedInspections: '1',
  }
}

export function fieldIds(form: FormDef): Set<string> {
  const ids = new Set<string>()
  for (const sec of form.sections) if (sec.kind === 'fields') for (const f of sec.fields) ids.add(f.id)
  return ids
}

/**
 * What one circuit gives a form that names a circuit, in that form's own
 * boxes and nothing else: the same box id means different things on
 * different forms.
 */
export function circuitValues(form: FormDef, p: Project, circuitId: ID): Record<string, unknown> {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return {}
  const b = p.boards.find((x) => x.id === c.boardId)
  const ref = circuitRef(p, c)
  /** Where all of it is, if that is one place. */
  const places = [...new Set(p.points.filter((x) => x.circuitId === c.id).map((x) => locationOf(p, x)))]
  const device = c.ocpd.type === 'BS3871' ? deviceShort(c.ocpd) : `${c.ocpd.type}${OCPD_TYPE[c.ocpd.type].curves ? ` ${c.ocpd.curve}${c.ocpd.rating}` : ` ${c.ocpd.rating}`} A`
  const vals: Record<string, unknown> =
    form.id === 'meiwc'
      ? minorWorksValues(p, circuitId)
      : form.id === 'ev'
        ? // it has no box for the board: with more than one there is a way of that number on each
          { circuitRef: `${b && p.boards.length > 1 ? `${b.name} · ` : ''}${ref}. ${c.name}`, devRating: device, liveCsa: `${CABLE_TYPE[c.cable].short} ${c.csa} mm²` }
        : { circuitRef: `${b ? `${b.name} · ` : ''}${ref}. ${c.name}`, dbRef: b ? `${b.name}, way ${ref} (${device})` : '', isoWhere: b ? locationOf(p, b) : '', equipmentWhere: places.length === 1 ? places[0] : '' }
  const ids = fieldIds(form)
  return Object.fromEntries(Object.entries(vals).filter(([k]) => ids.has(k)))
}

const known = new WeakMap<Project, Map<string, Record<string, unknown>>>()
/** The same, kept for as long as the job is as it is: where every circuit is offered they are asked for each time that is drawn. */
export function circuitSays(form: FormDef, p: Project, circuitId: ID): Record<string, unknown> {
  // one that is being changed is asked every time
  if (!Object.isFrozen(p)) return circuitValues(form, p, circuitId)
  const all = known.get(p) ?? new Map<string, Record<string, unknown>>()
  known.set(p, all)
  const at = `${form.id}:${circuitId}`
  const says = all.get(at) ?? circuitValues(form, p, circuitId)
  all.set(at, says)
  return says
}

/** What a form says of the one piece of equipment it is for. */
const EQUIPMENT = ['evMake', 'evModel', 'evSerial', 'evLocation', 'panel', 'panelLocation']
/** The boxes that go with what a form is about, a circuit or a piece of equipment: all of them change with it. */
export function boxesAbout(form: FormDef, p: Project, of: ID): string[] {
  const c = circuitAt(p, form.id, of)
  const ids = fieldIds(form)
  return [...(c ? Object.keys(circuitValues(form, p, c.id)) : []), ...(equipmentAt(p, form.id, of) ? EQUIPMENT.filter((id) => ids.has(id)) : [])]
}

const isTester = (id: string) => /^inst[A-Z]/.test(id)
/** What the premises are, whose network they are on and what it was tested with: a template that was made at another place, or by somebody else, says so only where nothing here does. */
function saidHere(p: Project, data: Readonly<Record<string, unknown>>): (id: string) => boolean {
  // a job that is only a certificate starts as a home, and nobody has said that it is one
  const premises = !blank(data.premises) && !(p.only && p.premises === 'domestic')
  const tester = Object.keys(data).some((id) => isTester(id) && !blank(data[id]))
  return (id) => (id === 'premises' && premises) || (id === 'dno' && !blank(data.dno)) || (tester && isTester(id))
}

/**
 * A template as it goes on a certificate for one of the job's circuits, or a piece of its equipment: what the job says of that
 * stands, as the template was made from another one. What a circuit has none of is said by an empty box, so those stay empty.
 */
export function templateFor(t: CertTemplate, form: FormDef, p: Project, data: Readonly<Record<string, unknown>>, of: ID | undefined): CertTemplate {
  const c = circuitAt(p, form.id, of)
  const circuit = new Set(c ? Object.keys(circuitValues(form, p, c.id)) : [])
  const said = saidHere(p, data)
  const out = [...(of ? boxesAbout(form, p, of) : []).filter((id) => circuit.has(id) || !blank(data[id])), ...Object.keys(t.data).filter(said)]
  return out.length ? { ...t, data: Object.fromEntries(Object.entries(t.data).filter(([k]) => !out.includes(k))) } : t
}

/** Which certificate is being filled in, where it is there already, and what it was started from. */
export interface Self {
  id?: ID
  /** The observation, the circuit or the piece of equipment it is about. Kept with it, so that what the job says later is of the same one. */
  of?: ID
  /** The day a job sheet is for, where that was typed on it. */
  day?: string
}
export const selfOf = (c: Pick<Certificate, 'id' | 'data' | 'pulled'>): Self => {
  const [of, day] = [str(c.data.of), str(c.data.jobDate)]
  return { id: c.id, ...(of ? { of } : {}), ...(day && day !== c.pulled?.got?.jobDate ? { day } : {}) }
}

/** The danger as a notice of it classes it. */
const DANGER: Partial<Record<string, string>> = { C1: 'C1 — Danger present, risk of injury', C2: 'C2 — Potentially dangerous' }

/** What has been written up in the daily log, for a job sheet: since the last sheet, or on the day it is for. */
function daySheet(p: Project, self: Self): Record<string, unknown> {
  const last = p.certificates
    .filter((c) => c.formId === 'handover' && c.id !== self.id && !c.replacedBy)
    .map((c) => str(c.data.jobDate))
    .sort()
    .at(-1)
  const w = workDone(p, self.day ? { day: self.day } : { since: last || undefined })
  if (!w) return {}
  // the same thing used on two days is one line of the sheet
  const used = new Map<string, { item: string; qty: number }>()
  for (const m of w.materials) {
    const [item, key] = [m.text.trim(), m.text.trim().toLowerCase()]
    used.set(key, { item: used.get(key)?.item ?? item, qty: (used.get(key)?.qty ?? 0) + m.qty })
  }
  return { jobDate: w.to, extent: w.words, jobFurther: w.waiting, [tblKey('materials')]: [...used].map(([key, m]) => ({ rid: `used:${key}`, item: m.item, qty: String(Math.round(m.qty * 1000) / 1000), notes: '' })) }
}

/** What an alarm or an extinguisher is, going by its name on the register. */
const ALARM_NAMED: [string, RegExp][] = [['Heat', /\bheat\b/i], ['Carbon monoxide', /\bco\b|carbon/i], ['Multi-sensor', /multi.?sensor/i], ['Ionisation smoke', /ioni[sz]ation/i], ['Optical smoke', /^(?!.*(multi|ioni[sz])).*\b(smoke|optical)\b/i]]
const EXTINGUISHER_NAMED: [string, RegExp][] = [['CO2', /\bco2\b|carbon dioxide/i], ['Foam', /\bfoam\b/i], ['Dry powder', /\bpowder\b/i], ['Wet chemical', /\bwet chem/i], ['Water mist', /\bmist\b/i], ['Water', /\bwater\b(?! mist)/i], ['Fire blanket', /\bblanket\b/i]]
/** A lead says so in its name, and is tested for more than the rest are. */
const LEAD_NAMED = /\b(appliance|extension|iec|kettle|mains|power|trailing) leads?\b|\b(cable reel|cord set)s?\b|\b(extension|lead)s?$/i
/** Nothing is said of one whose name could be any of several. */
const oneOf = (list: readonly [string, RegExp][], name: string): string => {
  const is = list.filter(([, re]) => re.test(name))
  return is.length === 1 ? is[0][0] : ''
}

/** Emergency lighting on the register that is no light of its own: the whole of a system, or what runs it or tests it. */
const NO_LIGHT = /\b(system|central|charger|log ?book|(control|test) panel|(key|test) switch(es)?)\b/i
/** What is drawn of a fire alarm, as the list of its devices calls it, and the same of an alarm that is only on the register. */
const FIRE_DEVICE: Record<string, string> = { 'fire-panel': 'Fire alarm panel', smoke: 'Smoke detector', heat: 'Heat detector', co: 'Carbon monoxide detector', 'call-point': 'Manual call point', sounder: 'Sounder / beacon' }
const detectorNamed = (name: string): string => {
  const is = oneOf(ALARM_NAMED, name)
  return /smoke/.test(is) ? 'Smoke detector' : is && `${is} detector`
}

/** What the job gives the lists of a form, and what goes with them: a line for each appliance, alarm, light or device there is. */
export function tableSeeds(form: FormDef, p: Project, self: Self): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  /** What is on the register of something drawn. */
  const record = (x: { id: ID }) => p.assets.find((a) => a.pointId === x.id)
  if (form.id === 'pat') {
    const own = p.certificates.find((c) => c.id === self.id)
    const all = patRows(p, form, undefined, own && countsFrom(own))
    const items = own?.rev ? ofItsVisit(own, all) : all
    Object.assign(out, { [tblKey('items')]: items, visitDate: patDay(items) })
  }
  if (form.id === 'fire-domestic' || form.id === 'fire-domestic-service') {
    const kinds: Record<string, string> = { smoke: 'Optical smoke', heat: 'Heat', co: 'Carbon monoxide' }
    const row = (x: Asset | Project['points'][number], type: string, a?: Asset) => ({ rid: x.id, location: locationOf(p, x), type, make: [a?.make, a?.model].filter(Boolean).join(' '), expiry: '', tested: '', linked: '', ...(form.id === 'fire-domestic' ? {} : { notes: '' }) })
    out[tblKey('alarms')] = [
      ...p.points.filter((x) => kinds[x.kind]).map((x) => row(x, kinds[x.kind], record(x))),
      // and the ones that are on the register and not drawn, each by what it is called
      ...p.assets.filter((a) => a.kind === 'alarm' && !p.points.some((x) => x.id === a.pointId)).map((a) => row(a, oneOf(ALARM_NAMED, a.name), a)),
    ]
  }
  if (form.id === 'extinguishers')
    out[tblKey('extinguishers')] = p.assets.filter(isExtinguisher).map((a) => {
      const says = `${a.name} ${a.model}`
      // two of a kind in one room are told apart by the number on them, and one that has none of its maker's has the one it was given here
      return { rid: a.id, location: locationOf(p, a), make: a.make, type: a.kind === 'fire-blanket' ? 'Fire blanket' : oneOf(EXTINGUISHER_NAMED, says), fireClass: '', capacity: /\d+(\.\d+)?\s?(kg|l|ltr|litres?)\b/i.exec(says)?.[0] ?? '', serial: a.serial || a.tag, made: '', codes: '', result: '', next: '', notes: '' }
    })
  if (form.id.startsWith('el-')) {
    const drawn = p.points.filter((x) => x.kind === 'emergency-light' || x.kind === 'exit-sign')
    const lights = [
      ...drawn.map((x) => ({ x, tag: record(x)?.tag, type: x.label || (x.kind === 'exit-sign' ? 'Exit sign' : 'Emergency luminaire') })),
      // and the ones that are on the register and not drawn, each by what it is called
      ...p.assets.filter((a) => a.category === 'emergency' && !NO_LIGHT.test(a.name) && !drawn.some((x) => x.id === a.pointId)).map((a) => ({ x: a, tag: a.tag, type: a.name === ASSET_TYPE['emergency-pack'].label ? 'Emergency luminaire' : a.name })),
    ]
    // one that has a number on the register is known by that, and the rest by their place on the list: never two by the same one
    const list = form.sections.find((x) => x.id === 'luminaires' || x.id === 'fittings')
    // and each keeps the one that it has on this certificate already, where one more was drawn since
    const there = list ? rows(p.certificates.find((c) => c.id === self.id)?.data ?? {}, list.id) : []
    const tags = new Set([...lights.map((x) => x.tag), ...there.map((r) => r.ref)])
    const place = (n: number): string => (tags.has(`EL${n}`) ? place(n + 1) : (tags.add(`EL${n}`), `EL${n}`))
    if (list?.kind === 'table') out[tblKey(list.id)] = lights.map(({ x, tag, type }, i) => ({ ...Object.fromEntries(list.columns.map((c) => [c.id, ''])), rid: x.id, ref: tag || there.find((r) => r.rid === x.id)?.ref || place(i + 1), location: locationOf(p, x), type }))
    // the two that are nothing but the list say how many by the length of it
    if (lights.length && list?.id !== 'fittings') out.elCount = String(lights.length)
  }
  const devices = form.id === 'visual' ? form.sections.flatMap((x) => (x.kind === 'fields' ? x.fields : [])).find((f) => f.id === 'cuDevices') : undefined
  if (devices?.options) Object.assign(out, unitSays(p, devices.options))
  // the one drawn says where it is and what feeds it, with or without a record of its own
  const one = equipmentAt(p, form.id, self.of)
  const c = circuitAt(p, form.id, self.of ?? one?.id) ?? (form.id === 'ev' && !self.of ? p.circuits.find((x) => x.kind === 'ev') : undefined)
  if (c && !takesCircuits(form.id)) Object.assign(out, circuitValues(form, p, c.id))
  if (form.id === 'ev' && supplyState(p).has('phases')) out.evPhases = p.supply.phases === 3 ? 'Three-phase' : 'Single-phase'
  if (form.id === 'ev' && one) Object.assign(out, one.asset ? { evMake: one.asset.make, evModel: one.asset.model, evSerial: one.asset.serial } : {}, { evLocation: locationOf(p, one.at) })
  // the system and its panel are described alike on every certificate for BS 5839-1
  if (form.id.startsWith('fire-') && !form.id.startsWith('fire-domestic')) {
    if (one?.asset) out.panel = [one.asset.make, one.asset.model].filter(Boolean).join(' ') || one.asset.name
    if (one) out.panelLocation = locationOf(p, one.at)
    out.devices = fireDevices(p)
  }
  if (form.id === 'fire-devices') {
    const row = (x: Asset | Project['points'][number], type: string, a?: Asset, label = '', zone = '') => ({ rid: x.id, no: a?.tag ?? '', zone, type, location: locationOf(p, x), comments: [label, [a?.make, a?.model].filter(Boolean).join(' ')].filter(Boolean).join(', ') })
    /** Known only where the circuit it is on is named after it. */
    const zoneOf = (id?: ID) => /\bzone\s+([\w-]+)/i.exec(p.circuits.find((x) => x.id === id)?.name ?? '')?.[1]
    const isPanel = (r: { type: string }) => Number(r.type === FIRE_DEVICE['fire-panel'])
    const list = [
      ...p.points.filter((x) => FIRE_DEVICE[x.kind]).map((x) => row(x, FIRE_DEVICE[x.kind], record(x), x.label, zoneOf(x.circuitId))),
      // and the ones that are on the register and not drawn, each by what it is called
      ...p.assets.filter((a) => (a.kind === 'fire-panel' || a.kind === 'alarm') && !p.points.some((x) => x.id === a.pointId)).map((a) => row(a, a.kind === 'alarm' ? detectorNamed(a.name) : FIRE_DEVICE['fire-panel'], a)),
    ]
      // the panel first, as the rest are on it
      .sort((a, b) => isPanel(b) - isPanel(a))
    // One with no number of its own keeps the one it has on this list, or has its place on it, or the next that is free: none is given twice, and none changes because another was drawn
    const there = rows(p.certificates.find((c) => c.id === self.id)?.data ?? {}, 'devices')
    const [taken, used] = [new Set([...list, ...there].map((r) => r.no)), new Set<Row>()]
    const had = (r: Row): string | undefined => {
      const x = there.find((x) => x.rid === r.rid) ?? there.find((x) => !x.rid && !used.has(x) && x.type === r.type && x.location === r.location)
      if (x) used.add(x)
      return x?.no
    }
    const free = (n: number): string => {
      while (taken.has(String(n))) n++
      taken.add(String(n))
      return String(n)
    }
    out[tblKey('devices')] = list.map((r, i) => ({ ...r, no: r.no || had(r) || free(i + 1) }))
  }
  if (/^(pv|sseg)/.test(form.id)) Object.assign(out, solarSays(p, form, self.id))
  if (form.id === 'handover') Object.assign(out, daySheet(p, self))
  const o = form.id === 'danger' ? p.observations.find((x) => x.id === self.of) : undefined
  if (o) {
    const r = obsRow(p, o)
    Object.assign(out, { dangerWhat: r.text, dangerWhere: r.where, circuitRef: r.circuit ?? '', dangerCode: DANGER[r.code] ?? '', dangerDate: o.created ? localDay(o.created) : '' })
  }
  return out
}
/** The day by the clock on the wall, not the one in Greenwich. */
const localDay = (at: string): string => {
  const d = new Date(at)
  return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** What the app writes for the work itself: the kind of work, and what it covers. Both follow from the circuits chosen. */
export function wording(form: FormDef, p: Project, scope?: readonly ID[]): Record<string, string> {
  const out: Record<string, string> = {}
  const put = (lead: string) => {
    const text = describeCircuits(p, scope, lead)
    if (text) out.extent = text
  }
  if (form.id === 'eic') {
    out.workType = scope ? 'Addition to an existing installation' : 'New installation'
    put(scope ? 'New circuits —' : 'New installation —')
  }
  if (form.id === 'eicr' && scope) put('Limited to —')
  if (form.id === 'meiwc' && scope?.length) put('Work on —')
  return out
}

/**
 * Everything the project can tell a form, for a new certificate or a refresh.
 * `scope` is the circuits the certificate is for; leave it out for the whole
 * installation. No dates are put in: a date is the day something was done,
 * not the day the form was opened.
 */
export function autofill(form: FormDef, p: Project, s: Settings, scope?: readonly ID[], self: Self = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const part = takesCircuits(form.id) ? scope : undefined
  const common = commonValues(p, s, form.id, part)
  const ids = fieldIds(form)
  for (const sec of form.sections) {
    if (sec.kind === 'boards') out.boards = schedules(p, part)
    if (sec.kind === 'observations' && !sec.own) out.obs = projectObservations(p)
  }
  for (const [k, v] of Object.entries(common)) if (ids.has(k) && v !== '' && v !== undefined && v !== false) out[k] = v
  for (const [k, v] of Object.entries(tableSeeds(form, p, self))) if (v !== '' && v !== undefined) out[k] = v
  // whoever makes it out may not be who went round, nor have that tester with them. What is not known of theirs is asked for: it is not the same as that of the one here
  if (form.id === 'pat')
    for (const [k, v] of Object.entries(testersFor(s, true, testedWith(p, rows(out, 'items')))))
      if (v) out[k] = v
      else delete out[k]
  Object.assign(out, wording(form, p, part))
  if (form.id === 'meiwc' && part?.length) for (const [k, v] of Object.entries(minorWorksValues(p, part[0]))) if (v !== '' && v !== undefined) out[k] = v
  if (form.id === 'meiwc' || form.id === 'meiwc-many') {
    // the box is for what was read at the board that the circuits are on, which the Ze of the supply is not. Where they are on more
    // than one board, each has its own on its schedule
    const on = scheduleBoards(p, form.id === 'meiwc' ? part?.slice(0, 1) : part)
    const z = on.length === 1 ? zeAt(p, on[0]) : ''
    if (z) out.ze = z
    else delete out.ze
  }
  return out
}

/** What the project gave, to keep with the certificate: a copy of its own, without the boxes it had nothing for. */
export function gave(fresh: Record<string, unknown>): Record<string, unknown> {
  const drop = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(drop)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && x !== false).map(([k, x]) => [k, drop(x)]))
    return v
  }
  return drop(fresh) as Record<string, unknown>
}

/** Boxes outside the schedules that hold a reading taken on the day. */
export const DAY_READINGS = new Set(['ze', 'ipf', 'electrodeRa', 'polaritySupply', 'mainTime'])

/** The schedules with every reading and result taken out. "N/A" stays: what a circuit does not have it still does not have. */
export function withoutReadings(list: readonly BoardSched[]): BoardSched[] {
  const wipe = (r: Row, results: ReadonlySet<string>): Row => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'tested' || k === 'exp' || (results.has(k) && !notHere(v)) ? '' : v]))
  return list.map((b) => ({ ...b, f: wipe(b.f, BOARD_RESULTS), circuits: b.circuits.map((r) => wipe(r, RESULT_COLS)) }))
}

/** Codes on a report that have to be put right, or looked into, before the installation can be called safe. */
export const TO_PUT_RIGHT = new Set(['C1', 'C2', 'FI'])

/** What a report leaves to be put right, to start the confirmation that it has been. */
export function remedialValues(report: Certificate, p: Project): Record<string, unknown> {
  const d = report.data
  const inspector = str(d[sigKey('inspector', 'name')])
  // an item goes by the number that is printed on the report, which may not be the one it is kept under
  const form = formOf(report)
  const sched = form && codedSchedule(form)
  const listed = sched ? allItems(sched, d) : []
  return {
    clientName: d.clientName,
    clientPhone: d.clientPhone,
    clientEmail: d.clientEmail,
    clientAddress: d.clientAddress,
    siteAddress: d.siteAddress,
    reportNo: certNo(report),
    // one that took a day may have N/A for the day that it ended on
    reportInspected: [d.inspDateTo, d.inspDateFrom].find(isDate) ?? '',
    reportDate: report.issued ?? '',
    reportBy: [inspector, report.snapshot?.company.name, report.file?.by].filter(Boolean).join(', '),
    [tblKey('works')]: observations(d)
      .filter((o) => TO_PUT_RIGHT.has(o.code))
      .map((o) => ({ rid: o.oid ?? '', code: o.code, item: itemLabel(o.item, listed), fault: [o.text, [o.where, o.circuit].filter(Boolean).join(', ')].filter(Boolean).join(' — '), done: o.oid && p.observations.find((x) => x.id === o.oid)?.resolved ? '✓' : '', how: '', date: '', cert: '' })),
  }
}

/** A line for each circuit that was worked on, board by board, for what was done to it to be written beside. */
function workedOn(p: Project, scope: readonly ID[]): Row[] {
  const several = p.circuits.some((c) => c.boardId !== p.circuits[0].boardId)
  const on = (b: Board) => p.circuits.filter((c) => c.boardId === b.id && scope.includes(c.id)).sort((x, y) => x.way - y.way)
  return p.boards.flatMap((b) => on(b).map((c) => ({ rid: c.id, what: '', where: '', circuit: `${several ? `${b.name} · ` : ''}${circuitRef(p, c)}. ${c.name}` })))
}

/** The report a confirmation of remedial work would follow from, where nobody has said: the last one issued. */
const lastReport = (p: Project): Certificate | undefined => p.certificates.filter((c) => c.formId === 'eicr' && c.status === 'issued' && !c.replacedBy).sort((a, b) => (b.issued ?? '').localeCompare(a.issued ?? ''))[0]

export interface Start {
  /** The circuits it is for. Left out: the whole installation. */
  scope?: readonly ID[]
  /** A new inspection of a job tested before: the readings in the project are left off. */
  afresh?: boolean
  /** The report it follows from. */
  about?: Certificate
  /** An earlier one on a job with nothing drawn, for what it says of the place. */
  from?: Certificate
  /** What it is about, where it was started from that: an observation, a circuit or a piece of equipment. */
  of?: ID
  /** How it is to be filled in where the job does not say. */
  template?: CertTemplate
}

/**
 * A new certificate for the job. Its number is one more than anything this
 * job or this device has used; whoever puts it into the project moves the
 * device's count on. Names are offered from Settings, but nothing is signed
 * and nothing is dated.
 */
export function newCertificate(pick: string, p: Project, s: Settings, opts: Start = {}): Certificate {
  // it may be a form in another cut: "eicr:full"
  const form = pickOf(pick)!
  const formId = form.id
  const now = new Date().toISOString()
  const scope = takesCircuits(formId) && opts.scope ? [...opts.scope] : undefined
  // which one it is about is kept, so that it is still that one when there are more
  const of = opts.of ?? equipmentAt(p, formId)?.id
  const data = autofill(form, p, s, scope, { of })
  const got = gave(data)
  if (form.variant) data.variant = form.variant
  if (of) data.of = of
  if (opts.afresh) {
    if (data.boards) data.boards = withoutReadings(data.boards as BoardSched[])
    for (const id of DAY_READINGS) if (!notHere(data[id])) delete data[id]
  }
  // where nothing is drawn, the one before it knows the place better than the job does
  if (opts.from) for (const [k, v] of Object.entries(samePlace(opts.from, form))) if (k === 'boards' ? !boards(data).some((b) => b.circuits.length) : blank(data[k])) data[k] = v
  // whoever fills in a notice to the network operator has only to give the supply number, and the job may have it already
  const operators = blank(data.dno) ? form.sections.flatMap((x) => (x.kind === 'fields' ? x.fields : [])).find((f) => f.id === 'dno')?.options : undefined
  if (operators) data.dno = operatorOf(str(data.mpan), operators)
  // the one before it is here to be looked at. Not part of what the job gives, as an amendment would take the certificate it stands in for to be the one before
  const ids = fieldIds(form)
  if (formId === 'eicr' || formId === 'visual') for (const [k, v] of Object.entries(inspectedBefore(p))) if (ids.has(k)) data[k] = v
  // only to start with: once there is something written, which of it is about which circuit is for whoever did the work to say
  if (formId === 'meiwc-many' && scope?.length) data[tblKey('works')] = workedOn(p, scope)
  const about = formId === 'remedial' ? (opts.about ?? lastReport(p)) : undefined
  if (about) for (const [k, v] of Object.entries(remedialValues(about, p))) if (v !== '' && v !== undefined) data[k] = v
  if (opts.template?.formId === formId) {
    const t = structuredClone(opts.template)
    onNewest({ formId, data: t.data })
    putTemplate(form, data, templateFor(t, form, p, data, formId === 'meiwc' ? scope?.[0] : of), { fresh: true })
  }
  // what is known to be against an item of the inspection schedule is put against it there
  for (const o of observations(data)) keepCode(data, o.item)
  const eng = whoIsHere(s)
  if (eng)
    for (const sec of form.sections)
      if (sec.kind === 'signatures')
        for (const r of sec.roles) {
          // what the customer signs is never for us to, not even where it cannot go out without
          if (mayBeUnsigned(r) || r.id === 'customer') continue
          data[sigKey(r.id, 'name')] = eng.name
          data[sigKey(r.id, 'position')] = eng.position
        }
  const cert: Certificate = { id: uid(), formId, number: nextNumber(form.prefix, p.certificates, s.certSeq).number, status: 'draft', created: now, updated: now, data }
  if (scope) cert.covers = scope
  if (about) cert.about = about.id
  cert.pulled = { at: now, mark: takesCircuits(formId) ? readingsMark(p, scope, formId) : '', got, ...(opts.afresh ? { afresh: true } : {}) }
  return cert
}
