// The life of a certificate: issued and locked, amended as a new revision,
// copied as the start of another. These work on a project inside a store
// change, and are kept free of screen code so they can be tested.

import { today as localToday, uid } from '../model/ops'
import type { Certificate, CertSnapshot, ID, Photo, Project, Settings } from '../model/types'
import { settingsOn } from '../model/company'
import { photosOn } from '../model/photos'
import { dropFound, sharedOn, takeFromJob, tellJob, WHOSE } from './both'
import { differences } from './changes'
import { forWhole, settleCovers, takesCircuits } from './covers'
import { circuitAcross, itemsAcross, sameZe, workAcross } from './cuts'
import { inspectedBefore } from './follow'
import { LAID } from './names'
import { nextNumber } from './numbering'
import { shortList } from './schedules'
import { BOARD_FIELDS, BOARD_RESULTS, boards, boxValue, CIRCUIT_COLS, ITEM_KEYS, keepCode, listKey, notHere, numbered, observations, partsOn, RESULT_COLS, rows, sigKey, str, tblKey, WHO_PARTS, type BoardSched, type CheckItem, type FormDef, type Row, type SectionDef } from './schema'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export const NO_COMPANY: Settings['company'] = { name: '', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' }

/**
 * Whose name and logo head a certificate: the company as it stood when the
 * certificate was issued; in a copy handed to a client, whoever handed it
 * over; otherwise Settings as they stand now.
 */
export function issuer(cert: Pick<Certificate, 'snapshot'>, p: Pick<Project, 'shared' | 'from'>, s: Settings): Settings['company'] {
  if (cert.snapshot) return { ...NO_COMPANY, ...cert.snapshot.company }
  if (p.shared) return { ...NO_COMPANY, ...p.shared.by }
  return settingsOn(p, s).company
}

/** The company block, logo and engineer as they stand in Settings, to keep with an issued certificate. */
export function snapshotOf(s: Settings, cert: Certificate, form: FormDef, at: string): CertSnapshot {
  // the engineer is whoever signed the first declaration on the form
  let engineer: CertSnapshot['engineer']
  for (const sec of form.sections)
    if (sec.kind === 'signatures' && !engineer)
      for (const r of sec.roles) {
        const name = str(cert.data[sigKey(r.id, 'name')]).trim()
        if (name) {
          engineer = { name, position: str(cert.data[sigKey(r.id, 'position')]) }
          break
        }
      }
  return { company: { ...s.company }, engineer, at }
}

/**
 * The photos that go with a certificate, in the order they are printed: those
 * put with the observations it took from the project and then those put with
 * the certificate itself, but for any kept out of the client's copy. An issued
 * one keeps the ones it went out with.
 */
export function certPhotos(p: Project, c: Certificate): NonNullable<Certificate['photos']> {
  if (c.status === 'issued') return c.photos ?? []
  const shown = (list: readonly Photo[]) => list.filter((x) => !x.private)
  return [
    ...numbered(observations(c.data)).flatMap(({ o, n }) => (o.oid ? shown(photosOn(p, { t: 'obs', id: o.oid })).map((x) => ({ id: x.id, item: n, caption: x.caption?.trim() || o.text })) : [])),
    ...shown(photosWith(p, c)).map((x) => ({ id: x.id, item: 0, caption: x.caption?.trim() ?? '' })),
  ]
}
/** The photos put with a certificate itself. A notice of a danger has those of the observation that it was made from before them: they are of the same thing. */
export const photosWith = (p: Project, c: Certificate): Photo[] => [...(c.formId === 'danger' && c.data.of ? photosOn(p, { t: 'obs', id: str(c.data.of) }) : []), ...photosOn(p, { t: 'cert', id: c.id })]
/** The photos put with a certificate itself go on to the one that is written to take its place, or back again: the one that went out has a list of its own of those that went with it. */
function passPhotos(d: Project, from: ID, to: ID): void {
  for (const x of d.photos ?? []) if (x.on.t === 'cert' && x.on.id === from) x.on = { ...x.on, id: to }
}

/** What differs from the certificate an amendment replaces: worked out while it is being written, kept as it was once it is issued. */
export function changesIn(p: Pick<Project, 'certificates'>, c: Certificate, form: FormDef): string[] {
  if (c.status === 'issued') return c.changes ?? []
  const old = c.replaces ? p.certificates.find((x) => x.id === c.replaces) : undefined
  return old ? differences(form, old.data, c.data) : []
}

/**
 * Issue a certificate: it becomes a locked document, dated today, carrying
 * the company details as they are now and the circuits it covers as listed.
 * Where it is an amendment, the certificate it replaces is marked as replaced.
 * Whatever it counts or takes from the job is written down as it stands, so
 * that nothing done to the job afterwards alters it.
 */
export function issueCert(d: Project, id: ID, s: Settings, form: FormDef, accepted: string[] = [], today = localToday()): void {
  const c = d.certificates.find((x) => x.id === id)
  if (!c || c.status === 'issued') return
  tellJob(d, c)
  delete c.gave
  delete c.apart
  delete c.usual
  delete c.putBy
  const photos = certPhotos(d, c)
  if (photos.length) c.photos = photos
  else delete c.photos
  if (c.replaces) c.changes = changesIn(d, c, form)
  for (const sec of partsOn(form, c.data))
    if (sec.kind === 'fields')
      for (const f of sec.fields) {
        const v = f.auto ? boxValue(f, c.data, false) : undefined
        if (v !== undefined) c.data[f.id] = v
      }
  c.status = 'issued'
  c.laid = form.laid === 2 ? 2 : LAID
  c.issued = today
  c.firstIssued ??= today
  c.snapshot = { ...snapshotOf(s, c, form, new Date().toISOString()), ...(d.ref.trim() ? { job: d.ref.trim() } : {}) }
  // a Minor Works is for the circuits it names, never for all of them
  if (forWhole(c.formId) && !c.covers) c.whole = true
  const covers = settleCovers(d, c)
  if (covers) c.covers = covers
  if (accepted.length) c.accepted = accepted
  else delete c.accepted
  c.updated = new Date().toISOString()
  const old = c.replaces ? d.certificates.find((x) => x.id === c.replaces) : undefined
  if (old) old.replacedBy = c.id
  // what the confirmation says is done is done in the job too
  if (c.formId === 'remedial') {
    const ticked = rows(c.data, 'works').filter((r) => r.done === '✓')
    const done = new Set(ticked.flatMap((r) => (r.rid ? [r.rid] : [])))
    const now = d.observations.filter((o) => done.has(o.id) && !o.resolved)
    for (const o of now) o.resolved = true
    // an amendment stands in for the one before it: what that settled it settles too, or says after all was not done
    const before = new Set(old?.settled)
    for (const o of d.observations) if (before.has(o.id) && !done.has(o.id)) o.resolved = false
    const all = [...now.map((o) => o.id), ...[...before].filter((x) => done.has(x))]
    if (all.length) c.settled = all
    // one that was opened again since is done again, now that this says so
    for (const x of d.certificates) {
      const rest = x.reopened?.filter((t) => !ticked.some((r) => r.fault === t || r.fault?.startsWith(`${t} — `)))
      if (rest?.length) x.reopened = rest
      else delete x.reopened
    }
  }
}

/** Observations that a confirmation of remedial work says are done, on the certificates given. */
const settledBy = (certs: readonly Certificate[]) => new Set(certs.flatMap((c) => (c.formId === 'remedial' && c.status === 'issued' && !c.replacedBy ? (c.settled ?? []) : [])))

/**
 * Stepping back or forward through the changes to a job never takes back an
 * issued certificate: it has gone out. `to` is the job being stepped to; the
 * certificates issued in `from` stay issued in it. One deleted on purpose may
 * be deleted again (`missing` false), but stepping back to before it was
 * written does not lose it.
 */
export function keepIssued(from: Project, to: Project, missing: boolean): Project {
  // one brought in from outside, or copied from one that was, was not issued here: it is put on, changed and taken off like anything else
  const out = from.certificates.filter((c) => c.status === 'issued' && !c.file && !c.from)
  const lost = out.filter((c) => {
    const there = to.certificates.find((x) => x.id === c.id)
    return there ? there.status !== 'issued' : missing
  })
  if (!lost.length) return to
  const mine = new Map(lost.map((c) => [c.id, c]))
  const certificates = to.certificates.map((c) => mine.get(c.id) ?? c)
  for (const c of lost) if (!to.certificates.some((x) => x.id === c.id)) certificates.unshift(c)
  // an amendment that stays keeps the mark it put on the one it replaced
  const by = new Map(certificates.flatMap((c) => (c.status === 'issued' && c.replaces ? [[c.replaces, c.id] as const] : [])))
  // and what a confirmation says has been put right stays put right
  const done = settledBy(lost)
  const observations = done.size && to.observations.some((o) => done.has(o.id) && !o.resolved) ? to.observations.map((o) => (done.has(o.id) && !o.resolved ? { ...o, resolved: true } : o)) : to.observations
  return { ...to, observations, certificates: certificates.map((c) => (by.has(c.id) && c.replacedBy !== by.get(c.id) ? { ...c, replacedBy: by.get(c.id) } : c)) }
}

/** Take a certificate out of the job. The one it replaced, if any, stands again — or passes to whatever replaced this one, where something has. */
export function dropCert(d: Project, id: ID): void {
  const gone = d.certificates.find((c) => c.id === id)
  if (!gone) return
  dropFound(d, gone)
  d.certificates = d.certificates.filter((c) => c.id !== id)
  const before = d.certificates.find((c) => c.id === gone.replaces)
  const after = d.certificates.filter((c) => c.replaces === id)
  if (before) passPhotos(d, id, before.id)
  for (const c of after)
    if (before) c.replaces = before.id
    else delete c.replaces
  const next = after.find((c) => c.status === 'issued')
  for (const c of d.certificates)
    if (c.replacedBy === id) {
      if (next) c.replacedBy = next.id
      else delete c.replacedBy
    }
  // what it alone said had been put right has nothing to say so any more
  const still = settledBy(d.certificates)
  const back = new Set((gone.settled ?? []).filter((x) => !still.has(x)))
  for (const o of d.observations) if (back.has(o.id)) o.resolved = false
}

/** What was copied from another app, ready to go on as one of the forms here: on the list the form has, with anything more that was on theirs added to it. */
export function onOwnForm(data: Record<string, unknown>): Record<string, unknown> {
  for (const key of Object.keys(data).filter((k) => k.startsWith(listKey('')))) {
    const on = key.slice(listKey('').length)
    // one of ours that was in the words of theirs is in our own again
    const more = (data[key] as (string | CheckItem)[]).filter((x): x is CheckItem => typeof x !== 'string' && !x.head && /^o\d+$/.test(x.no))
    delete data[key]
    if (more.length) data[`extra:${on}`] = more.map((x, i): CheckItem => ({ no: `X${i + 1}`, text: [x.as, x.text].filter(Boolean).join(' '), ...(x.ref ? { ref: x.ref } : {}) }))
    for (const [i, x] of more.entries())
      for (const k of ITEM_KEYS) {
        const was = `${k}:${on}:${x.no}`
        if (data[was] === undefined) continue
        data[`${k}:${on}:X${i + 1}`] = data[was]
        delete data[was]
      }
  }
  if (data.obs) data.obs = observations(data).map(({ n: _, board, ...o }) => ({ ...o, where: o.where || board || '' }))
  return data
}

/** The amendment being written for an issued certificate, if there is one. */
export const amendmentOf = (p: Project, id: ID): Certificate | undefined => p.certificates.find((c) => c.replaces === id && c.status !== 'issued')

/**
 * Start an amendment: a new draft with the same number and the next revision
 * letter, holding everything the issued one holds except its signatures. The
 * issued certificate itself is left exactly as it went out.
 */
export function amendCert(d: Project, id: ID): Certificate | undefined {
  const old = d.certificates.find((x) => x.id === id)
  if (!old || old.status !== 'issued' || old.replacedBy) return undefined
  const open = amendmentOf(d, id)
  if (open) return open
  const now = new Date().toISOString()
  const data = clone(old.data)
  // an amended certificate is signed again, on the day it is amended
  for (const k of Object.keys(data)) if (k.startsWith('sig:') && (k.endsWith(':signature') || k.endsWith(':date'))) delete data[k]
  shortList(old.formId, data)
  if (old.from) onOwnForm(data)
  const copy: Certificate = {
    id: uid(),
    formId: old.formId,
    number: old.number,
    status: 'draft',
    created: now,
    updated: now,
    data,
    rev: (old.rev ?? 0) + 1,
    replaces: old.id,
    firstIssued: old.firstIssued ?? old.issued,
  }
  // one for the whole installation is for the whole of it still, with whatever has been added since on offer
  if (old.covers && !old.whole) copy.covers = [...old.covers]
  if (old.about) copy.about = old.about
  if (old.notice) copy.notice = { ...old.notice }
  if (old.pulled) copy.pulled = { ...old.pulled }
  // what was looked at and was right as it is still is, under the name of this one. It is signed afresh, so what was said about that is not carried on
  const kept = Object.entries(old.checked ?? {}).flatMap(([k, x]) => (/:(unsigned|undated)$/.test(k) ? [] : [[k.replace(`:${old.id}:`, `:${copy.id}:`), clone(x)] as const]))
  if (kept.length) copy.checked = Object.fromEntries(kept)
  d.certificates.splice(Math.max(0, d.certificates.indexOf(old)), 0, copy)
  passPhotos(d, old.id, copy.id)
  return copy
}

// ───────── A new certificate from an earlier one ─────────

export interface Carry {
  /** Client, address, supply and installation details. */
  details: boolean
  /** The circuits and boards on the schedules, and the rows of the other tables. */
  schedule: boolean
  /** Readings and results: the test columns, measured values, inspection outcomes of the tables. */
  results: boolean
  /** Observations and the outcomes on the inspection schedules. */
  obs: boolean
}

/** Sections that describe the job rather than record what was found. */
const DETAIL_SECTIONS = new Set(['client', 'installation', 'system', 'charger', 'job', 'what', 'work', 'works', 'design', 'supply', 'particulars', 'earthing', 'instruments', 'extent', 'reason', 'related', 'array', 'inverter', 'premises', 'belongs', 'operator', 'owner', 'meter', 'cabling', 'protection'])
/** Boxes that are findings wherever they sit, and lists of what was found. */
export const FOUND = new Set(['ze', 'ipf', 'zeHow', 'polaritySupply', 'electrodeRa', 'mainTime', 'earthVerified', 'bondVerified', 'earthingAdequate', 'earthPresent', 'existingComments', 'wiringAge', 'alterations', 'alterationsAge', 'recordsAvailable', 'lastInspection', 'agreedWith', 'operationalLimitations', 'workCert', 'untested', 'faults', 'variations', 'pvVerify', 'meterReading', 'refInspection', 'refTest', 'refArrayInspection', 'refArrayTest', 'stringsIn', 'papers', 'dnoRef', 'mcsNo', ...['earthCondition', 'metCondition', 'cuCondition', 'wiringCondition', 'dangerWhere', 'dangerTime', 'risks'], ...['jobArrive', 'jobLeave', 'jobDone', 'jobRest', 'jobExtra', 'jobHours', 'jobCerts', 'jobComments'], ...['evSerial', 'evSmart', 'evSmartRegs', 'evDno', 'evDnoRef', 'evCert'], ...['visitType', 'visitTypeOther']])
/** On a Minor Works certificate the one circuit sits in a section of its own: these of its boxes are the readings. */
export const MW_RESULTS = new Set(['r1r2', 'r2', 'ringR1', 'ringRn', 'ringR2', 'irV', 'irLL', 'irLE', 'polarity', 'zs', 'rcdMs', 'rcdBtn', 'afddBtn', 'spdOk', 'instMft'])
/** What the list of lights is called on a test of all there is to them, and on the monthly one and the list of devices. */
const LIGHTS = ['luminaires', 'fittings']
/** Columns of the other tables that are results. */
export const TABLE_RESULTS = new Set(['ir', 'cont', 'earth', 'result', 'visual', 'voc', 'isc', 'irr', 'irV', 'irPos', 'irNeg', 'tested', 'linked', 'func', 'duration', 'notes', 'fuse', 'action', 'leak', 'rcdMs', 'polarity', 'works', 'lux', 'spl', 'done', 'weight', 'temp', 'vmp', 'imp', 'zs', 'lamp', 'charge', 'normal', 'minutes', 'test', 'which', 'safeguard', 'rectify', 'codes', 'label', 'state', 'invOk', 'loss', 'how', 'cert'])

/** What an earlier certificate has that a form asks for too, as far as it is wanted. Never a signature, a date or anything that is counted. */
function comesOver(src: Certificate, form: FormDef, carry: Carry, was?: FormDef): Record<string, unknown> {
  const from = src.from ? onOwnForm(clone(src.data)) : src.data
  const data: Record<string, unknown> = {}
  const schedule = carry.schedule || carry.results
  /** A result left behind. What did not apply to a circuit still does not. */
  const without = (v: unknown) => (notHere(v) ? 'N/A' : '')
  for (const sec of form.sections) {
    if (sec.kind === 'fields') {
      for (const f of sec.fields) {
        if (f.type === 'date' || f.auto || from[f.id] === undefined || (f.id === 'ze' && !sameZe(src.formId, form.id))) continue
        const [circuit, detail] = [sec.id === 'circuit', DETAIL_SECTIONS.has(sec.id)]
        const about = circuit ? schedule : carry.details
        if ((circuit ? MW_RESULTS.has(f.id) : FOUND.has(f.id) || !detail) ? carry.results : about) data[f.id] = from[f.id]
        else if (about && (circuit || detail) && notHere(from[f.id])) data[f.id] = 'N/A'
      }
    }
    // the same number is another item on another form. What is only ticked where it applies says what the place is like, not what was found there, unless it is what was found or handed over
    if (sec.kind === 'checklist' && (sec.pick && !FOUND.has(sec.id) ? carry.details : carry.obs) && form.id === src.formId) {
      for (const [k, v] of Object.entries(from)) if (ITEM_KEYS.some((x) => k.startsWith(`${x}:${sec.id}:`))) data[k] = v
      if (from[`extra:${sec.id}`]) data[`extra:${sec.id}`] = clone(from[`extra:${sec.id}`])
      shortList(form.id, data)
    }
    if (sec.kind === 'observations' && carry.obs && from.obs) data.obs = clone(from.obs)
    if (sec.kind === 'table' && (FOUND.has(sec.id) ? carry.results : schedule)) {
      const rowsIn = linesFor(sec, from, form.id === src.formId)
      if (!rowsIn) continue
      data[tblKey(sec.id)] = carry.results ? rowsIn : rowsIn.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, TABLE_RESULTS.has(k) || sec.columns.find((c) => c.id === k)?.type === 'tick' || sec.columns.find((c) => c.id === k)?.type === 'date' ? without(v) : v])))
    }
    if (sec.kind === 'boards' && schedule && from.boards) {
      data.boards = boards(from).map((b): BoardSched => {
        const f: Row = {}
        for (const fd of BOARD_FIELDS) if (b.f[fd.id] !== undefined) f[fd.id] = carry.results || !BOARD_RESULTS.has(fd.id) ? b.f[fd.id] : without(b.f[fd.id])
        const circuits = b.circuits.map((r) => {
          const row: Row = {}
          if (r.cid) row.cid = r.cid
          if (carry.results && r.tested) row.tested = r.tested
          if (carry.results && r.exp) row.exp = r.exp
          for (const c of CIRCUIT_COLS) row[c.id] = carry.results || !RESULT_COLS.has(c.id) ? (r[c.id] ?? '') : without(r[c.id])
          return row
        })
        return { id: b.id, f, circuits }
      })
    }
    if (sec.kind === 'signatures' && carry.details)
      for (const r of sec.roles) for (const part of WHO_PARTS) if (from[sigKey(r.id, part)] !== undefined) data[sigKey(r.id, part)] = from[sigKey(r.id, part)]
  }
  if (was && carry.obs) itemsAcross(from, was, form, data)
  // what a certificate of completion lists as departing from the standard is what is known to at every test after it
  if (carry.details && asksFor(form, 'deviations') && !form.sections.some((s) => s.kind === 'table' && s.id === 'deviations') && !filled(data.deviations)) {
    const known = rows(from, 'deviations').map((r) => [r.clause, r.detail].map((x) => str(x).trim()).filter(Boolean).join(': ')).filter(Boolean)
    if (known.length) data.deviations = known.join('\n')
  }
  if (carry.results && from.exp) data.exp = from.exp
  if (form.variant) data.variant = form.variant
  return data
}
/** The lines of a list that the other form has as well, with what this one asks of each. The lights of a building are the same ones on whichever list of them it has: nobody types them in twice. */
function linesFor(sec: Extract<SectionDef, { kind: 'table' }>, from: Readonly<Record<string, unknown>>, whole: boolean): Row[] | undefined {
  const had = [sec.id, ...(LIGHTS.includes(sec.id) ? LIGHTS : [])].find((id) => from[tblKey(id)])
  const asked = (k: string) => whole || k === 'rid' || sec.columns.some((c) => c.id === k)
  const list = had && (clone(from[tblKey(had)]) as Row[]).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => asked(k))))
  // two forms may have a table of the same name for different things
  return list && list.some((r) => sec.columns.some((c) => c.id !== sec.numbered && str(r[c.id]))) ? list : undefined
}
const asksFor = (form: FormDef, id: string) => form.sections.some((s) => s.kind === 'fields' && s.fields.some((f) => f.id === id))

const filled = (v: unknown) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)

/**
 * A new draft that starts from an earlier certificate, carrying over only
 * what was asked for. It never carries signatures, the dates beside them, any
 * other date, the issued state or the revision history. For another form,
 * `fresh` is a new one of that form for this job: what comes over goes on it. `was`: the form the earlier one is on.
 */
export function copyCert(src: Certificate, form: FormDef, carry: Carry, p: Project, s: Settings, fresh?: Certificate, was?: FormDef): Certificate {
  const over = comesOver(src, form, carry, was)
  if (fresh) {
    const data = { ...fresh.data, ...Object.fromEntries(Object.entries(over).filter(([, v]) => filled(v))) }
    // the one circuit of a Minor Works is a line of a schedule on another form, with as much of it as was asked for
    if (was && (carry.schedule || carry.results)) circuitAcross(comesOver(src, was, carry), was, form, data, src.covers?.length === 1 ? src.covers[0] : undefined)
    return { ...fresh, data }
  }
  const now = new Date().toISOString()
  // there is one before it now, whatever that one had to say about its own
  const before = inspectedBefore(p)
  if (form.id === 'eicr') Object.assign(over, before)
  // a report by eye asks when it was, and nothing of its records
  else if (form.id === 'visual' && before.lastInspection) over.lastInspection = before.lastInspection
  const cert: Certificate = { id: uid(), formId: form.id, number: nextNumber(form.prefix, p.certificates, s.certSeq).number, status: 'draft', created: now, updated: now, data: over }
  if ((carry.schedule || carry.results) && src.covers && !src.whole) cert.covers = [...src.covers]
  if (src.about) cert.about = src.about
  if (carry.details && src.data.of) cert.data.of = src.data.of
  // readings carried over keep the mark of when they were taken from the project; without them there is nothing to go stale
  if (carry.results && src.pulled) cert.pulled = { ...src.pulled }
  return cert
}

/** Forms about the same installation, visit after visit: what one says of the place is as true for the next. */
const KIN = [
  ['eic', 'eicr', 'visual'],
  ['fire-design', 'fire-install', 'fire-commission', 'fire-accept', 'fire-verify', 'fire-service', 'fire-modify', 'fire-devices'],
  ['fire-domestic', 'fire-domestic-service'],
  ['extinguishers'],
  ['el-completion', 'el-small', 'el-existing', 'el-periodic', 'el-monthly', 'el-devices'],
  ['pat'],
  ['pv', 'pv-array', 'pv-inspect', 'pv-check', 'pv-handover', 'sseg'],
]

/** The certificates of a job that a new one of this form can start from, the likeliest first: none where the job itself has the circuits. */
export function earlierOn(p: Project, formId: string): Certificate[] {
  const kin = KIN.find((k) => k.includes(formId))
  if (!kin || (takesCircuits(formId) && p.circuits.length)) return []
  const day = (c: Certificate) => c.issued ?? c.created.slice(0, 10)
  // the last visit of the same kind says the most: a certificate for one new circuit since then does not list the rest
  const same = (c: Certificate) => Number(formId !== 'eic' && c.formId === formId)
  return p.certificates.filter((c) => kin.includes(c.formId) && !c.file && !c.replacedBy).sort((a, b) => same(b) - same(a) || day(b).localeCompare(day(a)) || b.updated.localeCompare(a.updated))
}

/** What the work was, and what was agreed about it: not so the next time, but on an inspection that follows another. */
const THE_WORK = ['extent', 'workType', 'departures', 'departuresConstruction', 'departuresInspection', 'designShared', 'riskAssessment', 'permittedExceptions', 'reason', 'agreedLimitations', 'agreedWith', 'operationalLimitations']

/** What an earlier certificate says of the place, for the next one there to start from: nothing that was read or found. */
export function samePlace(src: Certificate, form: FormDef): Record<string, unknown> {
  const over = comesOver(src, form, { details: true, schedule: true, results: false, obs: false })
  if (takesCircuits(form.id) && !(form.id === 'eicr' && src.formId === 'eicr')) for (const id of THE_WORK) delete over[id]
  // one that certifies work is about that work: how much of the place it was, and what it departs from, is not what one before
  // it says. The ones for the stages of a fire alarm are for the same work, so only the next of the same stage is for another
  if (asksFor(form, 'workIs') && (src.formId === form.id || form.id.startsWith('el-'))) for (const id of ['extent', 'workIs', 'deviations', tblKey('deviations')]) delete over[id]
  // an installation certificate is for new work: the boards are the same ones, and the circuits already on them are not what it is for
  if (form.id === 'eic' && over.boards) over.boards = boards(over).map((b) => ({ ...b, circuits: [] }))
  return Object.fromEntries(Object.entries(over).filter(([k, v]) => filled(v) && !k.startsWith('sig:')))
}

/** Everything filled in on one form that has a place on another, put onto it. What is there already stays where the first says nothing. */
export function carryAcross(from: Readonly<Record<string, unknown>>, was: FormDef, form: FormDef, onto: Record<string, unknown>): void {
  const filled = (v: unknown) => v !== undefined && v !== '' && v !== null
  const put = (k: string) => filled(from[k]) && void (onto[k] = clone(from[k]))
  for (const sec of form.sections) {
    if (sec.kind === 'fields') for (const f of sec.fields) if (!f.auto && (f.id !== 'ze' || sameZe(was.id, form.id))) put(f.id)
    if (sec.kind === 'boards') put('boards')
    if (sec.kind === 'observations') put('obs')
    if (sec.kind === 'signatures') for (const r of sec.roles) for (const part of WHO_PARTS) put(sigKey(r.id, part))
    // the same form in another cut has the same lists, but for the one that it is another cut for
    if (sec.kind === 'checklist' && was.id === form.id && was.sections.some((x) => x.id === sec.id)) for (const k of Object.keys(from)) if (k === `extra:${sec.id}` || ITEM_KEYS.some((x) => k.startsWith(`${x}:${sec.id}:`))) put(k)
    if (sec.kind === 'table') {
      const old = was.sections.find((x) => x.id === sec.id)
      const same = old?.kind === 'table' && old.columns.map((c) => c.id).join() === sec.columns.map((c) => c.id).join()
      // the strings of a certificate for solar panels are on the report of them as well, which asks for more of each
      const list = same ? undefined : linesFor(sec, from, false)
      if (same) put(tblKey(sec.id))
      else if (list) onto[tblKey(sec.id)] = list
    }
  }
  itemsAcross(from, was, form, onto)
}

/** Started on the wrong form: it becomes the right one, where it is, with whatever has been filled in that the right one asks for too. */
export function changeForm(d: Project, id: ID, fresh: Certificate, was: FormDef, form: FormDef): void {
  const at = d.certificates.findIndex((c) => c.id === id)
  const old = d.certificates[at]
  if (!old || old.status === 'issued') return
  const next = clone(fresh)
  carryAcross(old.data, was, form, next.data)
  circuitAcross(old.data, was, form, next.data, next.covers?.[0])
  workAcross(old.data, was, form, next.data, fresh.data.extent)
  // what the job took from it is still the same box, or the same observation, on the right form
  const on = new Set(sharedOn(form.id))
  const kept = (list: string[] | undefined) => list?.filter((x) => on.has(x) || (x.startsWith('obs:') && !!next.data.obs))
  // and what was looked at, and was right as it is, still is. On the lists of another form the same number is another item
  const lists = was.id === form.id ? [] : was.sections.flatMap((s) => (s.kind === 'checklist' ? [`:${s.id}:`] : []))
  const fine = Object.entries(old.checked ?? {}).filter(([k]) => !lists.some((x) => k.includes(x)))
  d.certificates[at] = { ...next, id: old.id, created: old.created, ...(old.gave ? { gave: kept(old.gave) } : {}), ...(old.apart ? { apart: kept(old.apart) } : {}), ...(fine.length ? { checked: clone(Object.fromEntries(fine)) } : {}) }
}

/**
 * Boxes about one client, one house, somebody who was spoken to there, or a thing or a paper with a number of its own. The
 * readings may be as good for the next place, where somebody says so: these never are. Who and where it is for is in WHOSE.
 */
const OF_THE_FIRST = new Set([
  ...['clientMobile', 'ownerIs', 'ownerName', 'ownerPhone', 'ownerMobile', 'ownerAddress', 'agreedWith', 'resultsTo', 'drawingsTo', 'isoHandedTo', 'dangerTold', 'raHospital'],
  ...['jobComments', 'jobExtra', 'dangerWhyOn', 'raContact'],
  ...['mpan', 'exportMpan', 'evDno', 'evDnoDate', 'evDnoRef', 'dnoRef', 'mcsNo', 'ofgemNo', 'evSerial', 'meterSerial', 'meterReading', 'isoLock', 'isoKey'],
  ...['reportNo', 'reportInspected', 'reportDate', 'reportBy', 'lastInspection', 'related', 'workCert', 'evCert', 'refInspection', 'refTest', 'refArrayInspection', 'refArrayTest', 'belongsTo', 'jobCerts'],
])
/** A draft as it starts on the copy of its job for another place: who and where as that job says, and nothing that was only so of the first. */
function startOver(c: Certificate, p: Project): void {
  for (const on of [c.data, c.pulled?.got]) for (const k of Object.keys(on ?? {})) if (OF_THE_FIRST.has(k) || k.startsWith('sig:customer:')) delete on![k]
  takeFromJob(p, c, sharedOn(c.formId).filter((id) => WHOSE.has(id)))
  // what was found at the first is on it only where that was brought along too
  const there = new Set(p.observations.map((o) => o.id))
  const gone = observations(c.data).filter((o) => o.oid && !there.has(o.oid))
  if (!gone.length) return
  c.data.obs = observations(c.data).filter((o) => !gone.includes(o))
  for (const o of gone) keepCode(c.data, o.item)
}

/**
 * For a job duplicated as the start of another: no issued certificates go with it, and the drafts get numbers of their own and
 * lose their signatures. `to`: the job they are on from now on, where that is for somebody else or at another place. The photos
 * and the notes there that were put with one of them are put with the copy of it.
 */
export function draftsForCopy(certs: readonly Certificate[], seq: number, to?: Project): { certs: Certificate[]; seq: number } {
  const now = new Date().toISOString()
  let next = Number.isFinite(seq) && seq > 0 ? Math.floor(seq) : 1
  const out: Certificate[] = []
  const ids = new Map<ID, ID>()
  // oldest first, so the numbers run in the order the certificates were started
  for (const c of [...certs].reverse()) {
    if (c.status === 'issued') continue
    const data = clone(c.data)
    for (const k of Object.keys(data)) if (k.startsWith('sig:') && (k.endsWith(':signature') || k.endsWith(':date'))) delete data[k]
    const m = /^(.*?)(\d+)\s*$/.exec(c.number.trim())
    const number = m ? `${m[1]}${String(next).padStart(Math.max(4, m[2].length), '0')}` : `${c.number}-${String(next).padStart(4, '0')}`
    next += 1
    const made: Certificate = { id: uid(), formId: c.formId, number, status: 'draft', created: now, updated: now, data, ...(c.covers ? { covers: [...c.covers] } : {}), ...(c.pulled ? { pulled: clone(c.pulled) } : {}) }
    if (to) startOver(made, to)
    ids.set(c.id, made.id)
    out.unshift(made)
  }
  for (const x of to ? [...(to.photos ?? []), ...(to.notebook ?? [])] : []) {
    const id = x.on?.t === 'cert' && x.on.id ? ids.get(x.on.id) : undefined
    if (id) x.on = { ...x.on!, id }
  }
  return { certs: out, seq: next }
}
