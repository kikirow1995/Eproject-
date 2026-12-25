// Fill certificates from the project model, the recorded test results and
// the company settings. Only what someone has entered or confirmed is carried
// across: modelled expectations and the figures a new job starts with never are.

import { CABLE_TYPE, deviceShort, OCPD_TYPE } from '../elec/bs7671'
import { testedLately } from '../model/assets'
import { circuitRef, uid } from '../model/ops'
import type { Asset, Certificate, CertTemplate, ID, PatRecord, Project, Settings } from '../model/types'
import { workDone } from '../model/worklog'
import { whoIsHere } from '../platform/me'
import { describeCircuits, readingsMark, takesCircuits } from './covers'
import { circuitAt, equipmentAt, fireDevices, solarSays, testCells } from './equipment'
import { inspectedBefore } from './follow'
import { FORM } from './forms'
import { jobSays, jobSums, locationOf, minorWorksValues, obsRow, projectObservations, schedules } from './gives'
import { samePlace } from './life'
import { certNo, nextNumber } from './numbering'
import { putTemplate } from './templates'
import { testersFor } from './testers'
import { blank, BOARD_RESULTS, boards, keepCode, notHere, observations, OPTIONAL_ROLES, RESULT_COLS, sigKey, str, tblKey, type BoardSched, type FormDef, type Row } from './schema'

export { circuitRow, MW_BOX, projectObservations } from './gives'

/** Values every form can draw on, keyed by the shared field ids. */
export function commonValues(p: Project, s: Settings, formId = ''): Record<string, unknown> {
  return {
    ...jobSays(p, formId),
    ...jobSums(p, formId),
    ...testersFor(s),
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
  const device = c.ocpd.type === 'BS3871' ? deviceShort(c.ocpd) : `${c.ocpd.type}${OCPD_TYPE[c.ocpd.type].curves ? ` ${c.ocpd.curve}${c.ocpd.rating}` : ` ${c.ocpd.rating}`} A`
  const vals: Record<string, unknown> =
    form.id === 'meiwc'
      ? minorWorksValues(p, circuitId)
      : form.id === 'ev'
        ? { circuitRef: `${ref}. ${c.name}`, devRating: device, liveCsa: `${CABLE_TYPE[c.cable].short} ${c.csa} mm²` }
        : { circuitRef: `${b ? `${b.name} · ` : ''}${ref}. ${c.name}`, dbRef: b ? `${b.name}, way ${ref} (${device})` : '' }
  const ids = fieldIds(form)
  return Object.fromEntries(Object.entries(vals).filter(([k]) => ids.has(k)))
}

/** What a form says of the one piece of equipment it is for. */
const EQUIPMENT = ['evMake', 'evModel', 'evSerial', 'evLocation', 'panel', 'panelLocation']
/** The boxes that go with what a form is about, a circuit or a piece of equipment: all of them change with it. */
export function boxesAbout(form: FormDef, p: Project, of: ID): string[] {
  const c = circuitAt(p, form.id, of)
  const ids = fieldIds(form)
  return [...(c ? Object.keys(circuitValues(form, p, c.id)) : []), ...(equipmentAt(p, form.id, of) ? EQUIPMENT.filter((id) => ids.has(id)) : [])]
}

/** The test record that counts as an appliance's last: the latest by date, whatever order they were typed in. */
export function latestPat(a: Pick<Asset, 'pat'>): PatRecord | undefined {
  let last: PatRecord | undefined
  for (const r of a.pat) if (!last || r.date > last.date) last = r
  return last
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

function tableSeeds(form: FormDef, p: Project, self: Self): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  /** What is on the register of something drawn. */
  const record = (x: { id: ID }) => p.assets.find((a) => a.pointId === x.id)
  if (form.id === 'pat') {
    out[tblKey('items')] = p.assets
      .filter((a) => a.category === 'appliance')
      .map((a) => {
        const last = latestPat(a)
        // the item always, its results only where it has just been tested: an old pass is not a pass today
        const now = testedLately(a) ? last : undefined
        return {
          rid: a.id,
          tag: a.tag,
          desc: [a.name, a.make, a.model].filter(Boolean).join(' '),
          location: locationOf(p, a),
          ...(now ? testCells(now) : { cls: last?.cls ?? '', date: '', visual: '', earth: '', ir: '', fuse: '', result: '', notes: '' }),
        }
      })
  }
  if (form.id === 'fire-domestic') {
    const kinds: Record<string, string> = { smoke: 'Optical smoke', heat: 'Heat', co: 'Carbon monoxide' }
    out[tblKey('alarms')] = p.points.filter((x) => kinds[x.kind]).map((x) => ({ rid: x.id, location: locationOf(p, x), type: kinds[x.kind], make: [record(x)?.make, record(x)?.model].filter(Boolean).join(' '), expiry: '', tested: '', linked: '' }))
  }
  if (form.id === 'el-completion' || form.id === 'el-periodic') {
    const lights = p.points.filter((x) => x.kind === 'emergency-light' || x.kind === 'exit-sign')
    out[tblKey('luminaires')] = lights.map((x, i) => ({ rid: x.id, ref: `EL${i + 1}`, location: locationOf(p, x), type: x.label || (x.kind === 'exit-sign' ? 'Exit sign' : 'Emergency luminaire'), func: '', duration: '', notes: '' }))
    if (lights.length) out.elCount = String(lights.length)
  }
  // the one drawn says where it is and what feeds it, with or without a record of its own
  const one = equipmentAt(p, form.id, self.of)
  const c = circuitAt(p, form.id, self.of ?? one?.id) ?? (form.id === 'ev' && !self.of ? p.circuits.find((x) => x.kind === 'ev') : undefined)
  if (c && !takesCircuits(form.id)) Object.assign(out, circuitValues(form, p, c.id))
  if (form.id === 'ev' && one) Object.assign(out, one.asset ? { evMake: one.asset.make, evModel: one.asset.model, evSerial: one.asset.serial } : {}, { evLocation: locationOf(p, one.at) })
  if (form.id === 'fire-install' || form.id === 'fire-commission' || form.id === 'fire-service') {
    if (one?.asset) out.panel = [one.asset.make, one.asset.model].filter(Boolean).join(' ') || one.asset.name
    if (one) out.panelLocation = locationOf(p, one.at)
    out.devices = fireDevices(p)
  }
  if (form.id === 'pv') Object.assign(out, solarSays(p))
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
  const common = commonValues(p, s, form.id)
  const ids = fieldIds(form)
  for (const sec of form.sections) {
    if (sec.kind === 'boards') out.boards = schedules(p, part)
    if (sec.kind === 'observations') out.obs = projectObservations(p)
  }
  for (const [k, v] of Object.entries(common)) if (ids.has(k) && v !== '' && v !== undefined && v !== false) out[k] = v
  for (const [k, v] of Object.entries(tableSeeds(form, p, self))) if (v !== '' && v !== undefined) out[k] = v
  Object.assign(out, wording(form, p, part))
  if (form.id === 'meiwc' && part?.length) for (const [k, v] of Object.entries(minorWorksValues(p, part[0]))) if (v !== '' && v !== undefined) out[k] = v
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
  return {
    clientName: d.clientName,
    clientPhone: d.clientPhone,
    siteAddress: d.siteAddress,
    reportNo: certNo(report),
    reportDate: report.issued ?? '',
    reportBy: [inspector, report.snapshot?.company.name, report.file?.by].filter(Boolean).join(', '),
    [tblKey('works')]: observations(d)
      .filter((o) => TO_PUT_RIGHT.has(o.code))
      .map((o) => ({ rid: o.oid ?? '', code: o.code, item: o.item, fault: [o.text, [o.where, o.circuit].filter(Boolean).join(', ')].filter(Boolean).join(' — '), done: o.oid && p.observations.find((x) => x.id === o.oid)?.resolved ? '✓' : '', how: '', date: '', cert: '' })),
  }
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
export function newCertificate(formId: string, p: Project, s: Settings, opts: Start = {}): Certificate {
  const form = FORM[formId]
  const now = new Date().toISOString()
  const scope = takesCircuits(formId) && opts.scope ? [...opts.scope] : undefined
  // which one it is about is kept, so that it is still that one when there are more
  const of = opts.of ?? equipmentAt(p, formId)?.id
  const data = autofill(form, p, s, scope, { of })
  const got = gave(data)
  if (of) data.of = of
  if (opts.afresh) {
    if (data.boards) data.boards = withoutReadings(data.boards as BoardSched[])
    for (const id of DAY_READINGS) if (!notHere(data[id])) delete data[id]
  }
  // where nothing is drawn, the one before it knows the place better than the job does
  if (opts.from) for (const [k, v] of Object.entries(samePlace(opts.from, form))) if (k === 'boards' ? !boards(data).some((b) => b.circuits.length) : blank(data[k])) data[k] = v
  // the one before it is here to be looked at. Not part of what the job gives, as an amendment would take the certificate it stands in for to be the one before
  if (formId === 'eicr') Object.assign(data, inspectedBefore(p))
  const about = formId === 'remedial' ? (opts.about ?? lastReport(p)) : undefined
  if (about) for (const [k, v] of Object.entries(remedialValues(about, p))) if (v !== '' && v !== undefined) data[k] = v
  if (opts.template?.formId === formId) putTemplate(form, data, opts.template, { fresh: true })
  // what is known to be against an item of the inspection schedule is put against it there
  for (const o of observations(data)) keepCode(data, o.item)
  const eng = whoIsHere(s)
  if (eng)
    for (const sec of form.sections)
      if (sec.kind === 'signatures')
        for (const r of sec.roles) {
          if (OPTIONAL_ROLES.has(r.id)) continue
          data[sigKey(r.id, 'name')] = eng.name
          data[sigKey(r.id, 'position')] = eng.position
        }
  const cert: Certificate = { id: uid(), formId, number: nextNumber(form.prefix, p.certificates, s.certSeq).number, status: 'draft', created: now, updated: now, data }
  if (scope) cert.covers = scope
  if (about) cert.about = about.id
  cert.pulled = { at: now, mark: takesCircuits(formId) ? readingsMark(p, scope, formId) : '', got, ...(opts.afresh ? { afresh: true } : {}) }
  return cert
}
