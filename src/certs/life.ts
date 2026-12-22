// The life of a certificate: issued and locked, amended as a new revision,
// copied as the start of another. These work on a project inside a store
// change, and are kept free of screen code so they can be tested.

import { today as localToday, uid } from '../model/ops'
import type { Certificate, CertSnapshot, ID, Project, Settings } from '../model/types'
import { settleCovers } from './covers'
import { nextNumber } from './numbering'
import { BOARD_FIELDS, BOARD_RESULTS, boards, CIRCUIT_COLS, RESULT_COLS, sigKey, str, tblKey, type BoardSched, type FormDef, type Row } from './schema'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

const NO_COMPANY: Settings['company'] = { name: '', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' }

/**
 * Whose name and logo head a certificate: the company as it stood when the
 * certificate was issued; in a copy handed to a client, whoever handed it
 * over; otherwise Settings as they stand now.
 */
export function issuer(cert: Pick<Certificate, 'snapshot'>, p: Pick<Project, 'shared'>, s: Settings): Settings['company'] {
  if (cert.snapshot) return { ...NO_COMPANY, ...cert.snapshot.company }
  if (p.shared) return { ...NO_COMPANY, ...p.shared.by }
  return s.company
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
 * Issue a certificate: it becomes a locked document, dated today, carrying
 * the company details as they are now and the circuits it covers as listed.
 * Where it is an amendment, the certificate it replaces is marked as replaced.
 */
export function issueCert(d: Project, id: ID, s: Settings, form: FormDef, accepted: string[] = [], today = localToday()): void {
  const c = d.certificates.find((x) => x.id === id)
  if (!c || c.status === 'issued') return
  c.status = 'issued'
  c.issued = today
  c.firstIssued ??= today
  c.snapshot = snapshotOf(s, c, form, new Date().toISOString())
  const covers = settleCovers(d, c)
  if (covers) c.covers = covers
  if (accepted.length) c.accepted = accepted
  else delete c.accepted
  c.updated = new Date().toISOString()
  const old = c.replaces ? d.certificates.find((x) => x.id === c.replaces) : undefined
  if (old) old.replacedBy = c.id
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
  if (old.covers) copy.covers = [...old.covers]
  if (old.pulled) copy.pulled = { ...old.pulled }
  d.certificates.splice(Math.max(0, d.certificates.indexOf(old)), 0, copy)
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
const DETAIL_SECTIONS = new Set(['client', 'installation', 'system', 'charger', 'job', 'what', 'work', 'works', 'design', 'supply', 'particulars', 'earthing', 'instruments', 'extent', 'reason'])
/** Boxes that are findings wherever they sit. */
const FOUND = new Set(['ze', 'ipf', 'zeHow', 'polaritySupply', 'electrodeRa', 'mainTime', 'earthVerified', 'bondVerified', 'earthingAdequate', 'earthPresent', 'existingComments', 'wiringAge', 'alterations', 'alterationsAge', 'recordsAvailable', 'lastInspection'])
/** On a Minor Works certificate the one circuit sits in a section of its own: these of its boxes are the readings. */
const MW_RESULTS = new Set(['r1r2', 'r2', 'ringR1', 'ringRn', 'ringR2', 'irV', 'irLL', 'irLE', 'polarity', 'zs', 'rcdMs', 'rcdBtn', 'afddBtn', 'spdOk', 'instMft'])
/** Columns of the other tables that are results. */
const TABLE_RESULTS = new Set(['ir', 'cont', 'earth', 'result', 'visual', 'voc', 'isc', 'irr', 'irV', 'irPos', 'irNeg', 'tested', 'linked', 'func', 'duration', 'notes', 'fuse'])

/**
 * A new draft that starts from an earlier certificate, carrying over only
 * what was asked for. It never carries signatures, the dates beside them, any
 * other date, the issued state or the revision history.
 */
export function copyCert(src: Certificate, form: FormDef, carry: Carry, p: Project, s: Settings): Certificate {
  const now = new Date().toISOString()
  const from = src.data
  const data: Record<string, unknown> = {}
  const schedule = carry.schedule || carry.results
  for (const sec of form.sections) {
    if (sec.kind === 'fields') {
      for (const f of sec.fields) {
        if (f.type === 'date' || from[f.id] === undefined) continue
        const result = sec.id === 'circuit' ? MW_RESULTS.has(f.id) : FOUND.has(f.id) || !DETAIL_SECTIONS.has(sec.id)
        const keep = sec.id === 'circuit' ? (result ? carry.results : schedule) : result ? carry.results : carry.details
        if (keep) data[f.id] = from[f.id]
      }
    }
    if (sec.kind === 'checklist' && carry.obs) {
      for (const [k, v] of Object.entries(from)) if (k.startsWith(`chk:${sec.id}:`)) data[k] = v
      if (from[`extra:${sec.id}`]) data[`extra:${sec.id}`] = clone(from[`extra:${sec.id}`])
    }
    if (sec.kind === 'observations' && carry.obs && from.obs) data.obs = clone(from.obs)
    if (sec.kind === 'table' && schedule && from[tblKey(sec.id)]) {
      const rowsIn = clone(from[tblKey(sec.id)]) as Row[]
      data[tblKey(sec.id)] = carry.results ? rowsIn : rowsIn.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, TABLE_RESULTS.has(k) || sec.columns.find((c) => c.id === k)?.type === 'tick' ? '' : v])))
    }
    if (sec.kind === 'boards' && schedule) {
      data.boards = boards(from).map((b): BoardSched => {
        const f: Row = {}
        for (const fd of BOARD_FIELDS) if (b.f[fd.id] !== undefined && (carry.results || !BOARD_RESULTS.has(fd.id))) f[fd.id] = b.f[fd.id]
        const circuits = b.circuits.map((r) => {
          const row: Row = {}
          if (r.cid) row.cid = r.cid
          for (const c of CIRCUIT_COLS) row[c.id] = carry.results || !RESULT_COLS.has(c.id) ? (r[c.id] ?? '') : ''
          return row
        })
        return { id: b.id, f, circuits }
      })
    }
    if (sec.kind === 'signatures' && carry.details)
      for (const r of sec.roles) for (const part of ['name', 'position', 'company']) if (from[sigKey(r.id, part)] !== undefined) data[sigKey(r.id, part)] = from[sigKey(r.id, part)]
  }
  const cert: Certificate = { id: uid(), formId: src.formId, number: nextNumber(form.prefix, p.certificates, s.certSeq).number, status: 'draft', created: now, updated: now, data }
  if (schedule && src.covers) cert.covers = [...src.covers]
  // readings carried over keep the mark of when they were taken from the project; without them there is nothing to go stale
  if (carry.results && src.pulled) cert.pulled = { ...src.pulled }
  return cert
}

/** For a job duplicated as the start of another: no issued certificates go with it, and the drafts get numbers of their own and lose their signatures. */
export function draftsForCopy(certs: readonly Certificate[], seq: number): { certs: Certificate[]; seq: number } {
  const now = new Date().toISOString()
  let next = Number.isFinite(seq) && seq > 0 ? Math.floor(seq) : 1
  const out: Certificate[] = []
  // oldest first, so the numbers run in the order the certificates were started
  for (const c of [...certs].reverse()) {
    if (c.status === 'issued') continue
    const data = clone(c.data)
    for (const k of Object.keys(data)) if (k.startsWith('sig:') && (k.endsWith(':signature') || k.endsWith(':date'))) delete data[k]
    const m = /^(.*?)(\d+)\s*$/.exec(c.number.trim())
    const number = m ? `${m[1]}${String(next).padStart(Math.max(4, m[2].length), '0')}` : `${c.number}-${String(next).padStart(4, '0')}`
    next += 1
    out.unshift({ id: uid(), formId: c.formId, number, status: 'draft', created: now, updated: now, data, ...(c.covers ? { covers: [...c.covers] } : {}), ...(c.pulled ? { pulled: { ...c.pulled } } : {}) })
  }
  return { certs: out, seq: next }
}
