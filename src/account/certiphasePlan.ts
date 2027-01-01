// What there is to do for the customers and the certificates here and in the Certiphase part to be the same. It is only
// worked out here, from what each side says now and what each said the last time (src/account/certiphaseLink.ts does it).
//
// A customer here is a name that jobs are for; there it is a line of its own. Each pair is kept in cp_links, with what
// either side said when they were last looked at. So a correction made on one side is known for what it is, and is made
// on the other; and somebody who has been deleted there is not put back.

import { LAID_ANEW } from '../certs/oldCopy'
import type { Held } from '../certiphase/host'
import { idFor } from '../certiphase/model/ids'
import { ownName, ownPath } from '../certiphase/model/own'
import type { Cert as TheirCert, Client as TheirClient, Job as TheirJob, Link } from '../certiphase/model/types'
import { FORM_NAME, formShort, OTHER } from '../certs/names'
import { clientsOf, isBusiness, isPutRight, nameKey, noParty, type Client } from '../model/party'
import type { CertLine, ID, Party, ProjectMeta } from '../model/types'

export type Row = Pick<TheirClient, 'id' | 'name' | 'kind' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode'> & { created_at?: string; archived?: boolean }
export type JobRow = Pick<TheirJob, 'id' | 'client_id' | 'eproject' | 'created_at' | 'status'> & Partial<Pick<TheirJob, 'explain' | 'finished_at'>>
export type CertRow = Pick<TheirCert, 'id' | 'job_id' | 'client_id' | 'kind' | 'number' | 'outcome' | 'issued_on' | 'next_on' | 'file_id' | 'eproject' | 'superseded'>
export type LinkRow = Pick<Link, 'id' | 'kind' | 'eproject' | 'client_id' | 'cert_id' | 'said'>

// ───────────────────────── customers ─────────────────────────

/** The address and the postcode go together. */
type Part = 'name' | 'phone' | 'email' | 'place'
const PARTS: Part[] = ['name', 'phone', 'email', 'place']
type Says = Record<Part, string>
interface SaidClient {
  here: Says
  there: Says
  /** Some of the jobs they are on, to know them by when their name is put right on all of them. */
  jobs: ID[]
}
const says = (p: Party): Says => ({ name: p.name.trim(), phone: p.phone.trim(), email: p.email.trim(), place: [p.address.trim(), p.postcode.trim()].filter(Boolean).join('\n') })
const plain: Record<Part, (x: string) => string> = {
  name: nameKey,
  email: (x) => x.trim().toLowerCase(),
  phone: (x) => x.replace(/\D/g, '').replace(/^44/, '0'),
  place: (x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''),
}
/** The same thing, however it was typed. */
const same = (k: Part, a: string, b: string) => a === b || (plain[k](a) === plain[k](b) && !!plain[k](a))
const boxes = (k: Part, p: Party): Partial<Party> => (k === 'place' ? { address: p.address.trim(), postcode: p.postcode.trim() } : { [k]: p[k].trim() })

/** Whether two are the same all through. The account gives things back with what is in them in an order of its own. */
const inOrder = (x: unknown): unknown => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, inOrder(v)])) : x)
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(inOrder(a)) === JSON.stringify(inOrder(b))

/** No longer than there is room for there. */
const ROOM: Record<keyof Party, number> = { name: 200, phone: 60, email: 254, address: 500, postcode: 20 }
const fit = (p: Partial<Party>): Partial<Party> => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v!.slice(0, ROOM[k as keyof Party])]))
const keyOf = (name: string) => nameKey(name).slice(0, 300)

/** A guess, that can be put right there. */
export const kindOf = (name: string): Row['kind'] => (isBusiness(name) ? 'business' : 'home')

/** Everybody here who should be there: whoever there is work for, whoever a certificate is for where its job names nobody, and the customers with an account of their own. */
export function everybody(index: readonly ProjectMeta[], accounts: readonly { name: string; email: string; phone?: string }[]): Client[] {
  const list = clientsOf(index)
  const keys = new Set(list.map((c) => nameKey(c.name)))
  for (const m of index) {
    if (m.clientName.trim() || m.sharedBy || m.from) continue
    for (const x of m.certs ?? []) {
      const key = nameKey(x.client ?? '')
      if (x.status !== 'issued' || x.old || !key || keys.has(key)) continue
      keys.add(key)
      list.push({ ...noParty(), name: x.client!.trim(), jobs: [] })
    }
  }
  const known = new Set(list.map((c) => c.email.toLowerCase()).filter(Boolean))
  // one who has not said what they are called goes by their email until they have
  for (const a of accounts) {
    const name = a.name.trim() || a.email.trim()
    if (!name || keys.has(nameKey(name)) || known.has(a.email.trim().toLowerCase())) continue
    keys.add(nameKey(name))
    list.push({ ...noParty(), name, email: a.email.trim(), phone: a.phone?.trim() ?? '', jobs: [] })
  }
  return list
}

export interface ClientPlan {
  /** New there. */
  add: Row[]
  /** To be put right there. */
  fix: { id: ID; to: Partial<Party> }[]
  /** To be put right on jobs here. */
  put: { job: ID; to: Partial<Party> }[]
  links: LinkRow[]
  /** Links by a name that is no longer used. */
  drop: ID[]
  /** Which line there each name here is. */
  who: Map<string, ID>
}

/** How likely two are to be the same person. Nothing at all: they are not. */
function likeness(c: Party, r: Row): number {
  const mail = !!c.email.trim() && same('email', c.email, r.email)
  const phone = !!c.phone.trim() && (same('phone', c.phone, r.phone) || same('phone', c.phone, r.phone2))
  const near = !!plain.place(c.postcode) && plain.place(c.postcode) === plain.place(r.postcode)
  const sum = (mail ? 3 : 0) + (phone ? 2 : 0) + (near ? 1 : 0)
  if (keyOf(c.name) === keyOf(r.name)) return 4 + sum
  return (mail || phone) && isPutRight(c.name, r.name) ? 1 + sum : 0
}

export function planClients(mine: readonly Client[], theirs: readonly Row[], all: readonly LinkRow[]): ClientPlan {
  const out: ClientPlan = { add: [], fix: [], put: [], links: [], drop: [], who: new Map() }
  const links = all.filter((l) => l.kind === 'client')
  const byKey = new Map(links.map((l) => [l.eproject, l]))
  const rows = new Map(theirs.map((r) => [r.id, r]))
  const keys = new Set(mine.map((c) => keyOf(c.name)))
  /** How many names here go by the one line there. Then the names are left as they are. */
  const names = new Map<ID, number>()
  for (const l of links) if (l.client_id && keys.has(l.eproject)) names.set(l.client_id, (names.get(l.client_id) ?? 0) + 1)

  for (const c of mine) {
    const key = keyOf(c.name)
    if (!key) continue
    const ids = c.jobs.map((j) => j.id)
    let link = byKey.get(key)
    let first: 'whole' | 'loose' | undefined
    if (!link) {
      // the same customer with their name put right: the old one is on no job any more, and this one is on theirs
      const was = links.find((l) => {
        const said = l.said as Partial<SaidClient>
        if (!l.client_id || keys.has(l.eproject) || out.drop.includes(l.id) || !said.here) return false
        const alike = isPutRight(said.here.name, c.name) || (['email', 'phone'] as const).some((k) => !!c[k].trim() && same(k, c[k], said.here![k]))
        return alike && (said.jobs?.some((id) => ids.includes(id)) || (!ids.length && !!c.email && same('email', c.email, said.here.email)))
      })
      if (was) {
        out.drop.push(was.id)
        link = { ...was, id: idFor('link', 'client', key), eproject: key }
        names.set(was.client_id!, (names.get(was.client_id!) ?? 0) + 1)
      } else {
        const found = [...rows.values()].map((r) => ({ r, n: likeness(c, r) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || (a.r.created_at ?? '').localeCompare(b.r.created_at ?? ''))
        let row = found[0]?.r
        // several of the same name, and nothing to say which of them it is: nothing of one is given to another
        first = found[1] && found[1].n === found[0].n ? 'loose' : 'whole'
        if (!row) {
          row = { id: idFor('client', key), kind: kindOf(c.name), phone2: '', ...(fit({ name: c.name.trim().replace(/\s+/g, ' '), phone: c.phone.trim(), email: c.email.trim(), address: c.address.trim(), postcode: c.postcode.trim() }) as Party) }
          const had = rows.get(row.id)
          if (had) row = had
          else out.add.push(row)
          rows.set(row.id, row)
        }
        link = { id: idFor('link', 'client', key), kind: 'client', eproject: key, client_id: row.id, cert_id: null, said: {} }
        names.set(row.id, (names.get(row.id) ?? 0) + 1)
      }
    }
    // deleted there: it stays so
    if (!link.client_id) continue
    const r = rows.get(link.client_id)
    if (!r) continue
    out.who.set(key, r.id)
    const said = (link.said as Partial<SaidClient>).here ? (link.said as unknown as SaidClient) : undefined
    const [H, T] = [says(c), says(r)]
    const [here, there] = [{ ...H }, { ...T }]
    const to: Partial<Party> = {}
    const fix: Partial<Party> = {}
    let now = key
    for (const k of PARTS) {
      if (same(k, H[k], T[k]) || (k === 'phone' && !!H[k] && same(k, H[k], r.phone2))) continue
      if (k === 'name' && names.get(r.id)! > 1) continue
      const moved = { here: !said || !same(k, H[k], said.here[k]), there: !said || !same(k, T[k], said.there[k]) }
      let wins: 'here' | 'there' | undefined
      // the first time, only what one of them does not say is filled in from the other
      if (first) wins = first === 'loose' ? undefined : !H[k] ? 'there' : !T[k] ? 'here' : undefined
      // both changed: what is there is the customer's own line. One that has been emptied is no reason to empty the other
      else if (moved.there && T[k]) wins = 'there'
      else if (moved.here && H[k]) wins = 'here'
      if (wins === 'there' && k === 'name') {
        // another customer here has that name already
        if (keys.has(keyOf(r.name))) continue
        now = keyOf(r.name)
      }
      if (wins === 'there') {
        Object.assign(to, boxes(k, r))
        here[k] = T[k]
      } else if (wins === 'here') {
        const box = fit(boxes(k, c))
        Object.assign(fix, box)
        there[k] = k === 'place' ? says({ ...c, ...box } as Party).place : (box[k] ?? '')
      }
    }
    if (Object.keys(to).length)
      for (const m of c.jobs) {
        const p = m.client ?? { name: m.clientName, phone: '', email: '', address: '', postcode: '' }
        const at = says(p)
        // a job that says something else of its own is left with it
        const mine = Object.fromEntries(PARTS.filter((k) => (k === 'place' ? 'address' in to : k in to) && !same(k, at[k], here[k]) && (k === 'name' || !at[k] || same(k, at[k], H[k]))).flatMap((k) => Object.entries(boxes(k, { ...c, ...to } as Party))))
        if (Object.keys(mine).length) out.put.push({ job: m.id, to: mine })
      }
    if (Object.keys(fix).length) {
      out.fix.push({ id: r.id, to: fix })
      rows.set(r.id, { ...r, ...fix })
    }
    if (now !== key) {
      if (byKey.has(key)) out.drop.push(link.id)
      link = { ...link, id: idFor('link', 'client', now), eproject: now }
      keys.add(now)
      out.who.set(now, r.id)
    }
    const next: LinkRow = { ...link, said: { here, there, jobs: ids.slice(0, 40) } }
    if (!alike(next, byKey.get(now))) out.links.push(next)
  }
  return out
}

// ───────────────────────── certificates ─────────────────────────

/** What each goes by there: by the name that it has here, but for these. */
export const KIND: Record<string, string> = {
  ...Object.fromEntries(Object.keys(FORM_NAME).map((id) => [id, formShort(id)])),
  eic: 'Electrical Installation Certificate (EIC)',
  meiwc: 'Minor Works Certificate (MEIWC)',
  eicr: 'Condition Report (EICR)',
  ev: 'EV charger certificate',
  pv: 'Solar PV certificate',
  pat: 'PAT test report',
}
/** What several of them went by there before each had a name of its own. It is still what one is filed as by somebody who does not say which of them it is. */
export const ONE_OF_SEVERAL = ['Fire alarm certificate', 'Emergency lighting certificate']
const WENT_BY: Record<string, string> = {
  ...Object.fromEntries(['fire-install', 'fire-commission', 'fire-service', 'fire-domestic'].map((id) => [id, ONE_OF_SEVERAL[0]])),
  ...Object.fromEntries(['el-completion', 'el-periodic'].map((id) => [id, ONE_OF_SEVERAL[1]])),
}
/** The form that one from there is, where there is only the one it can be. */
export const formFor = (kind: string): string => {
  const all = Object.keys(KIND).filter((id) => KIND[id] === kind)
  return all.length === 1 ? all[0] : OTHER
}
const DAY = (s: string | undefined) => (s && /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : null)
export const kindSaid = (x: Pick<CertLine, 'formId' | 'file'>): string => (KIND[x.formId] ?? (x.formId === OTHER && typeof x.file === 'string' ? x.file : x.formId === OTHER ? 'Certificate' : formShort(x.formId))).slice(0, 120)

/** What is written down about one there, from its line here. */
export const factsOf = (x: CertLine): Pick<CertRow, 'kind' | 'number' | 'outcome' | 'issued_on' | 'next_on'> & { superseded: boolean } => ({
  kind: kindSaid(x),
  number: x.no.slice(0, 100),
  outcome: x.result === 'bad' ? 'unsatisfactory' : x.result === 'ok' ? 'satisfactory' : null,
  issued_on: DAY(x.issued),
  next_on: DAY(x.due),
  superseded: !!x.old,
})
const wordsOf = (r: Omit<ReturnType<typeof factsOf>, never>): string => JSON.stringify([r.kind, r.number, r.outcome, r.issued_on, r.next_on, r.superseded])

/** Whether one is of a form like that, and was made here. */
const laidAnew = (x: CertLine): boolean => x.status === 'issued' && !x.file && LAID_ANEW.has(x.formId)
/** The PDF of one from here, as it is kept there. One that was laid out the old way has a name of its own, and so is known for what it is. */
export const pdfOf = (cert: ID, formId: string): ID => (LAID_ANEW.has(formId) ? idFor('pdf', cert, '2') : idFor('pdf', cert))
/** Where a PDF is kept once it has been drawn again, whatever it was put there as. It is not where it was, so that no device goes on showing the one it has. */
export const againAt = (file: ID): string => `boss/certs/${idFor('pdf', file, '2')}.pdf`

/** A file there. */
export interface FileRow {
  id: ID
  path: string
  name: string
  type: string
  /** The small copy of a photo. A PDF that has been drawn again has the one it was here. */
  thumb?: string | null
}
/** One that may be laid out the old way. `of`: the certificate here that it is known to be of. Without, that has to be read off it. */
export interface OldPdf {
  file: FileRow
  of?: { project: ID; cert: ID }
}

/**
 * The PDFs there to have drawn again. Those that were sent from here go by a name that says what they are of. One that was
 * saved out of the app and put there by hand is like any other file, and may be all that there is of it, so each that a
 * certificate goes by, or that has the number of one or what it is in its name, is looked into: once, and `looked` has the
 * ones that were not.
 */
export function oldPdfs(index: readonly ProjectMeta[], files: readonly FileRow[], certs: readonly Pick<CertRow, 'file_id'>[], looked: ReadonlySet<ID>): OldPdf[] {
  const mine = index.flatMap((m) => (m.certs ?? []).filter(laidAnew).map((x) => ({ project: m.id, cert: x.id, formId: x.formId })))
  const old = new Map(mine.map(({ project, cert }) => [idFor('pdf', cert), { project, cert }]))
  // one that was copied from another app is seen to by itself (ownPdfs)
  const copied = new Set(index.flatMap((m) => (m.certs ?? []).filter((x) => x.from).map((x) => idFor('pdf', x.id))))
  const drawn = new Set(mine.map((x) => pdfOf(x.cert, x.formId)))
  const used = new Set(certs.map((c) => c.file_id))
  const numbers = index.flatMap((m) => (m.certs ?? []).filter((x) => LAID_ANEW.has(x.formId)).map((x) => x.no.trim().toLowerCase())).filter((no) => no.length > 3)
  return files.flatMap((file) => {
    if (file.type !== 'application/pdf' || drawn.has(file.id) || copied.has(file.id) || file.path === againAt(file.id) || ownName(file.path)) return []
    const of = old.get(file.id)
    if (of) return [{ file, of }]
    const name = file.name.toLowerCase()
    return !looked.has(file.id) && (used.has(file.id) || /(^|[^a-z])eicr?([^a-z]|$)/.test(name) || numbers.some((no) => name.includes(no))) ? [{ file }] : []
  })
}
/** The same for the ones that were brought in here as a file. */
export const oldFiles = (index: readonly ProjectMeta[], looked: ReadonlySet<ID>): { project: ID; cert: ID }[] =>
  index.flatMap((m) => (m.certs ?? []).filter((x) => x.file && LAID_ANEW.has(x.formId) && !looked.has(x.id)).map((x) => ({ project: m.id, cert: x.id })))
/** Where the certificates are that one with this along its foot could be of. */
export const couldBe = (index: readonly ProjectMeta[], foot: string): { project: ID; cert: ID }[] =>
  index.flatMap((m) => (m.certs ?? []).filter((x) => laidAnew(x) && foot.toLowerCase().includes(x.no.trim().toLowerCase())).map((x) => ({ project: m.id, cert: x.id })))

/** Where the PDF of one that was copied from another app is kept there, once it is the company's own. It says which state of the certificate it is of, and when the job had last been changed. */
export const ownAt = (file: ID, updated: string, job: string): string => ownPath(`${idFor('own', file, updated)}-${(Date.parse(job) || 0).toString(36)}`)
/** A PDF there that is not as its certificate is here. */
export interface OwnPdf {
  file: FileRow
  project: ID
  cert: ID
  /** What it is now: the one it was copied from, one that was drawn here, one that somebody put there and could be anything, or an earlier one of these. */
  had: 'original' | 'made here' | 'by hand' | 'own'
  /** It is only the PDF again, and so that is what is to be there. */
  back?: true
}
/**
 * The PDFs there of certificates that were copied from another app (src/certs/convert.ts), where what is there is not what
 * the certificate says now: it has been made into one of the company's own since it went there, or been put right, or is
 * only the PDF again. `left`: the ones that are to stay as they are.
 */
export function ownPdfs(index: readonly ProjectMeta[], files: readonly FileRow[], certs: readonly Pick<CertRow, 'id' | 'file_id' | 'eproject'>[], links: readonly Pick<LinkRow, 'kind' | 'eproject' | 'cert_id'>[], left: ReadonlySet<ID>): OwnPdf[] {
  const file = new Map(files.map((f) => [f.id, f]))
  const row = new Map(certs.map((r) => [r.id, r]))
  const of = new Map(certs.flatMap((r) => (r.eproject ? [[r.eproject, r] as const] : [])))
  for (const l of links) {
    const r = l.kind === 'cert' && row.get(l.cert_id ?? '')
    if (r) of.set(l.eproject, r)
  }
  return index.flatMap((m) =>
    (m.certs ?? []).flatMap((x): OwnPdf[] => {
      const r = of.get(x.id)
      const f = file.get(r?.file_id ?? '')
      if (!r || !f || f.type !== 'application/pdf' || x.status !== 'issued') return []
      const own = ownName(f.path)
      // another device has changed the job since this one last heard of it, and knows better
      if (own && parseInt(own.slice(own.lastIndexOf('-') + 1), 36) > Date.parse(m.updated)) return []
      const one = { file: f, project: m.id, cert: x.id }
      if (!x.from) return own && x.file ? [{ ...one, had: 'own', back: true }] : []
      if (own) return own.startsWith(`${idFor('own', f.id, x.updated)}-`) ? [] : [{ ...one, had: 'own' }]
      if (left.has(f.id)) return []
      // one that came from there is here by a name made out of the one it has there
      return [{ ...one, had: x.id === idFor('from', r.id) ? 'original' : r.eproject === x.id ? 'made here' : 'by hand' }]
    }),
  )
}

/**
 * Which of the ones there are only a PDF, by their ids there. It does not matter whether they are on a job here, what they
 * were filed as or what has been tried with them: any of them can be chosen to be made the company's own. One that was made
 * here is that already.
 */
export function onlyPdfs(index: readonly ProjectMeta[], all: readonly Pick<Held, 'id' | 'path' | 'there'>[]): ID[] {
  const lines = new Map(index.flatMap((m) => (m.certs ?? []).map((x) => [x.id, x] as const)))
  return all
    .filter((c) => {
      if (ownName(c.path)) return false
      const x = lines.get(c.there ?? '')
      return !x || (x.status === 'issued' && !!(x.file || x.from))
    })
    .map((c) => c.id)
}

interface SaidCert {
  /** Where it is here. */
  project: ID
  /** Each as it was last seen. */
  line: string
  row: string
}

export interface CertPlan {
  /** To be made into a PDF and put there: on a job, or under a customer. */
  send: { project: ID; cert: ID; facts: ReturnType<typeof factsOf>; job_id: ID | null; client_id: ID | null }[]
  /** To be put on a job here: the one it belongs to if there is one, or one made for it. */
  bring: { row: CertRow; client: Row; job?: JobRow; project?: ID }[]
  /** The same one is in both already. */
  pair: LinkRow[]
  /** What is written down about one there, put right. */
  fix: { id: ID; to: Partial<CertRow> }[]
  /** The same here. */
  put: { project: ID; cert: ID; row: CertRow }[]
  links: LinkRow[]
  /** One that was taken off here and has been put in again: the one there is this one from now on. `was`: what it went by. */
  anew: { project: ID; cert: ID; facts: ReturnType<typeof factsOf>; row: CertRow; was: LinkRow[] }[]
  /** With nobody named on them, or with nothing to look at. */
  unnamed: number
  bare: number
}

/** What one went by here before it was put in again. It is kept, so that one that turns up after all is not taken for another. */
export const movedOn = (l: LinkRow): LinkRow => ({ id: l.id, kind: l.kind, eproject: l.eproject, client_id: null, cert_id: null, said: { moved: true } })
export const certLink = (cert: ID, cert_id: ID, project: ID, line: ReturnType<typeof factsOf>, row: ReturnType<typeof factsOf>): LinkRow => ({ id: idFor('link', 'cert', cert), kind: 'cert', eproject: cert, client_id: null, cert_id, said: { project, line: wordsOf(line), row: wordsOf(row) } satisfies SaidCert })

/**
 * The job there that goes with one here: the last one that was made by the day it was issued, where there are several. One that was made for only one of the
 * jobs on the build comes after the one that is the build itself, unless that had been finished with before then.
 */
export function jobOf(project: ID, issued: string | null, jobs: readonly JobRow[]): JobRow | undefined {
  const all = jobs.filter((j) => j.eproject === project && j.status !== 'cancelled').sort((a, b) => b.created_at.localeCompare(a.created_at))
  const by = issued ? all.filter((j) => j.created_at.slice(0, 10) <= issued) : []
  const own = by.find((j) => !j.explain)
  return (own && !(issued && own.finished_at && own.finished_at.slice(0, 10) < issued) ? own : by[0]) ?? all.filter((j) => !j.explain).at(-1) ?? all.at(-1)
}

export function planCerts(index: readonly ProjectMeta[], who: ReadonlyMap<string, ID>, there: { clients: readonly Row[]; jobs: readonly JobRow[]; certs: readonly CertRow[]; links: readonly LinkRow[] }): CertPlan {
  const out: CertPlan = { send: [], bring: [], pair: [], fix: [], put: [], links: [], anew: [], unnamed: 0, bare: 0 }
  const links = there.links.filter((l) => l.kind === 'cert')
  const byLine = new Map(links.map((l) => [l.eproject, l]))
  const linked = new Set(links.map((l) => l.cert_id))
  const rows = new Map(there.certs.map((r) => [r.id, r]))
  const taken = new Map(there.certs.filter((r) => r.eproject).map((r) => [r.eproject!, r]))
  const clients = new Map(there.clients.map((c) => [c.id, c]))
  const jobs = new Map(there.jobs.map((j) => [j.id, j]))
  /** The ones there that were copied from here or to here, and are not here any more. */
  const lines = new Set(index.flatMap((m) => (m.certs ?? []).map((x) => x.id)))
  const gone = there.certs.filter((r) => {
    if (r.superseded || !r.file_id || !r.number.trim()) return false
    const was = [r.eproject, ...links.filter((l) => l.cert_id === r.id).map((l) => l.eproject)].filter((id): id is string => !!id)
    return was.length > 0 && !was.some((id) => lines.has(id))
  })
  /** Every line of a customer's, to find one that is in both. */
  const seen: { x: CertLine; m: ProjectMeta; client?: ID }[] = []

  for (const m of index)
    for (const x of m.certs ?? []) {
      if (x.status !== 'issued') continue
      const facts = factsOf(x)
      const name = keyOf(x.client || m.clientName)
      const client = who.get(name) ?? (x.client && [...clients.values()].find((c) => keyOf(c.name) === name)?.id) ?? who.get(keyOf(m.clientName))
      const job = jobOf(m.id, facts.issued_on, there.jobs)
      seen.push({ x, m, ...(client ? { client } : {}) })
      const link = byLine.get(x.id)
      const row = link ? rows.get(link.cert_id ?? '') : taken.get(x.id)
      if (link && !row) continue
      if (row) {
        const now = { ...row, superseded: !!row.superseded }
        // put on a job there by hand, before there were links
        if (!link) {
          out.pair.push(certLink(x.id, row.id, m.id, facts, now))
          continue
        }
        const said = link.said as Partial<SaidCert>
        const fix: Partial<CertRow> = {}
        let [line, theirs] = [facts, now as ReturnType<typeof factsOf>]
        // one that came in as a file can be put right on either side. One made here is only ever put right here
        if (x.file && said.row !== wordsOf(now)) {
          if (wordsOf(now) !== wordsOf(facts)) out.put.push({ project: m.id, cert: x.id, row })
          line = { ...now, superseded: facts.superseded }
        } else if (said.line !== wordsOf(facts)) {
          Object.assign(fix, facts, { superseded: facts.superseded || now.superseded })
          theirs = { ...facts, superseded: facts.superseded || now.superseded }
        }
        // it was only under the customer, and there is a job for it now
        if (!row.job_id && job && (!client || job.client_id === row.client_id || !job.client_id)) Object.assign(fix, { job_id: job.id, client_id: null })
        if (Object.keys(fix).length) out.fix.push({ id: row.id, to: fix })
        const next = certLink(x.id, row.id, m.id, line, theirs)
        if (!alike(next.said, link.said)) out.links.push({ ...next, id: link.id })
        continue
      }
      // replaced already: only the one that stands is wanted
      if (x.old) continue
      // only one that came in as a PDF: one that is made here says something else each time it is made
      const again = x.file || x.from ? gone.findIndex((r) => (r.kind === facts.kind || r.kind === WENT_BY[x.formId]) && r.number.trim().toLowerCase() === facts.number.trim().toLowerCase() && (r.job_id ? r.job_id === job?.id || (!!client && jobs.get(r.job_id)?.client_id === client) : !!client && r.client_id === client)) : -1
      if (again >= 0) {
        const [r] = gone.splice(again, 1)
        out.anew.push({ project: m.id, cert: x.id, facts, row: r, was: links.filter((l) => l.cert_id === r.id) })
        continue
      }
      if (job) out.send.push({ project: m.id, cert: x.id, facts, job_id: job.id, client_id: null })
      else if (client) out.send.push({ project: m.id, cert: x.id, facts, job_id: null, client_id: client })
      // where it has a name, they were deleted there
      else if (!name) out.unnamed++
    }

  for (const row of there.certs) {
    if (row.eproject || row.superseded || linked.has(row.id)) continue
    const job = jobs.get(row.job_id ?? '')
    const client = clients.get(row.client_id ?? job?.client_id ?? '')
    if (!client) continue
    // the PDF of one from here, put there by hand
    const twin = row.number.trim() && seen.find((s) => !byLine.has(s.x.id) && !taken.has(s.x.id) && s.x.no.trim().toLowerCase() === row.number.trim().toLowerCase() && (s.client === client.id || s.m.id === job?.eproject))
    if (twin) {
      out.pair.push(certLink(twin.x.id, row.id, twin.m.id, factsOf(twin.x), { ...row, superseded: false }))
      out.send = out.send.filter((x) => x.cert !== twin.x.id)
      byLine.set(twin.x.id, out.pair.at(-1)!)
      continue
    }
    if (!row.file_id) {
      out.bare++
      continue
    }
    const project = job?.eproject && index.some((m) => m.id === job.eproject) ? job.eproject : undefined
    out.bring.push({ row, client, ...(job ? { job } : {}), ...(project ? { project } : {}) })
  }
  return out
}
