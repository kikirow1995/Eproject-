// The job archive: every job that has been put away, with all that is on it, filed so that it can be found by
// when it was, who it was for, where it was or what it was, or by anything that was ever written on it.

import { STATUS, called, clientOf, howMany, oneLine, placeOf, plain } from './jobs'
import { standingOf } from './charge'
import { balance, owed, pounds, received } from './money'
import type { All, Cert, Client, Day, ID, Job, Payment, Row } from './types'
import { dayOf, full, month } from './when'

export type Paid = 'paid' | 'part' | 'unpaid' | 'none'
export const PAID: Record<Paid, { name: string; look?: 'good' | 'warn' | 'bad' }> = { paid: { name: 'Paid', look: 'good' }, part: { name: 'Part paid', look: 'warn' }, unpaid: { name: 'Unpaid', look: 'bad' }, none: { name: 'Not invoiced' } }

export interface Folder {
  job: Job
  /** Who it was for, as they were when it was filed. */
  client: Client | undefined
  /** The day it goes under: when the work was finished, or when it was called off. */
  on: Day
  address: string
  postcode: string
  certs: Cert[]
  payments: Payment[]
  photos: number
  papers: number
  notes: number
  bills: number
  paid: Paid
  /** What was invoiced, with the VAT, and what is still to come of it. */
  due: number
  left: number
}

type Bits = { [T in 'certs' | 'payments' | 'charges' | 'notes' | 'files' | 'bills' | 'tasks' | 'materials' | 'visits' | 'times' | 'costs' | 'reviews']: Map<ID, All[T][ID][]> }
const TABLES = ['certs', 'payments', 'charges', 'notes', 'files', 'bills', 'tasks', 'materials', 'visits', 'times', 'costs', 'reviews'] as const
let sorted: { all?: All; bits?: Bits } = {}
/** Everything that is on a job, by the job. Done once each time that anything changes. */
export function bitsOf(all: All): Bits {
  if (sorted.all === all) return sorted.bits!
  const bits = {} as Bits
  for (const t of TABLES) {
    const by = new Map<ID, Row[]>()
    for (const r of Object.values(all[t]) as (Row & { job_id: ID | null })[]) if (r.job_id) by.set(r.job_id, [...(by.get(r.job_id) ?? []), r])
    bits[t] = by as never
  }
  sorted = { all, bits }
  return bits
}
export const paidOf = (all: All, job: ID, payments: Payment[]): Paid => {
  const m = all.money[job]
  const got = received(payments)
  return m?.paid_on ? 'paid' : got > 0 ? 'part' : m?.invoiced_on ? 'unpaid' : 'none'
}
export const isPutAway = (j: Pick<Job, 'status'>): boolean => j.status === 'closed' || j.status === 'cancelled'

export function folderOf(all: All, job: Job): Folder {
  const bits = bitsOf(all)
  const client = clientOf(job, all.clients)
  const p = placeOf(job, client)
  const files = bits.files.get(job.id) ?? []
  const payments = bits.payments.get(job.id) ?? []
  const m = all.money[job.id]
  return {
    job, client, payments, on: dayOf(job.finished_at ?? job.closed_at ?? job.updated_at), address: p.address, postcode: p.postcode,
    certs: bits.certs.get(job.id) ?? [], notes: (bits.notes.get(job.id) ?? []).length, bills: (bits.bills.get(job.id) ?? []).length,
    photos: files.filter((f) => ['before', 'during', 'after', 'photo'].includes(f.kind) && f.type.startsWith('image/')).length,
    papers: files.filter((f) => !['signature', 'certificate', 'invoice', 'receipt'].includes(f.kind) && !(['before', 'during', 'after', 'photo'].includes(f.kind) && f.type.startsWith('image/'))).length,
    paid: paidOf(all, job.id, payments), due: owed(m), left: balance(m, payments),
  }
}
let made: { all?: All; are: Folder[] } = { are: [] }
/** Every job in the archive, the latest first. */
export function archive(all: All): Folder[] {
  if (made.all !== all) made = { all, are: Object.values(all.jobs).filter(isPutAway).map((j) => folderOf(all, j)).sort((a, b) => (a.on === b.on ? (a.job.number < b.job.number ? 1 : -1) : a.on < b.on ? 1 : -1)) }
  return made.are
}

// ── filing ──

export type By = 'date' | 'client' | 'place' | 'kind'
export interface Drawer {
  key: string
  name: string
  under?: string
  /** What it is among: the year of a month, or the first letter of a name. */
  group: string
  jobs: Folder[]
}
const NONE: Record<Exclude<By, 'date'>, string> = { client: 'No client', place: 'No address', kind: 'Type not recorded' }
/** What a name is filed under: Mrs A. Patel under P, and The Old Swan under O. */
export function underName(name: string): string {
  const s = plain(name).trim()
  const person = /^(mr|mrs|ms|miss|mx|dr|rev|prof|sir)\b\.?\s+/.exec(s)
  if (!person) return s.replace(/^the\s+/, '')
  const last = /(\S+)$/.exec(s)![1]
  return `${last} ${s.slice(person[0].length)}`
}
const tight = (s: string) => plain(s).replace(/[^\p{L}\p{N}]+/gu, '')
/** The folders there are when it is filed one way or another. */
export function drawers(list: Folder[], by: By): Drawer[] {
  const out = new Map<string, Drawer>()
  for (const f of list) {
    const j = f.job
    let [key, name, group, under]: (string | undefined)[] = []
    if (by === 'date') [key, name, group] = [f.on.slice(0, 7), month(f.on), f.on.slice(0, 4)]
    else {
      if (by === 'client') [key, name, under] = [j.client_id ?? '', f.client?.name, f.client && oneLine(f.client)]
      if (by === 'place') [key, name, under] = [tight(f.address + f.postcode), f.address.split(/\n+/).map((x) => x.trim().replace(/,$/, '')).filter(Boolean).join(', '), [j.site, f.postcode].filter(Boolean).join(', ')]
      if (by === 'kind') [key, name] = [tight(j.kind), j.kind]
      name = name || (key ? f.postcode || f.address : '') || NONE[by]
      group = key ? (/\p{L}/u.exec(by === 'client' ? underName(name) : plain(name))?.[0] ?? '#').toUpperCase() : ''
    }
    const had = out.get(key!)
    if (had) had.jobs.push(f)
    else out.set(key!, { key: key!, name, group: group!, under, jobs: [f] })
  }
  const first = (d: Drawer) => (by === 'place' ? plain(d.name).replace(/^[\d\s,/-]+\w?\s/, '') : by === 'client' ? underName(d.name) : plain(d.name))
  // what has nothing to go by comes at the end
  return [...out.values()].sort(by === 'date' ? (a, b) => (a.key < b.key ? 1 : -1) : (a, b) => Number(!a.key) - Number(!b.key) || first(a).localeCompare(first(b), 'en', { numeric: true }) || a.name.localeCompare(b.name, 'en', { numeric: true }))
}

// ── finding ──

export interface Hit {
  /** What part of the job it was found on. */
  where: string
  words: string
}
/** Every word there is about a job, by what it is part of. The first two are the ones that anybody would expect. */
export function wordsOf(all: All, f: Folder): Hit[] {
  const { job: j, client: c } = f
  const bits = bitsOf(all)
  const m = all.money[j.id]
  const some = <T extends keyof Bits>(t: T, where: string, words: (r: All[T][ID]) => (string | number | null | undefined)[]): Hit[] =>
    (bits[t].get(j.id) ?? []).map((r) => ({ where, words: words(r as never).filter((x) => x !== '' && x !== null && x !== undefined).join(' ') })).filter((h) => h.words)
  return [
    { where: 'Job', words: [j.number, called(j), j.kind, j.site, j.address, j.postcode, STATUS[j.status].name, full(f.on)].filter(Boolean).join(' ') },
    { where: 'Client', words: [c?.name, c?.contact, c?.phone, c?.phone2, c?.email, c?.address, c?.postcode, j.contact, j.contact_phone].filter(Boolean).join(' ') },
    { where: 'Description', words: [j.about, j.access].filter(Boolean).join(' ') },
    ...some('certs', 'Certificates', (x) => [x.kind, x.number, x.outcome, x.issued_on && full(x.issued_on)]),
    { where: 'Invoice', words: m ? [...(bits.charges.get(j.id) ?? []).flatMap((c) => [c.number, c.other_for]), m.invoice_number, m.po_number && `PO ${m.po_number}`, m.invoice_pence !== null && pounds(owed(m)), m.notes].filter(Boolean).join(' ') : '' },
    ...some('payments', 'Payments', (x) => [pounds(x.pence), x.note]),
    ...some('notes', 'Notes', (x) => [x.text]),
    ...some('tasks', 'Checklist', (x) => [x.text]),
    ...some('materials', 'Materials', (x) => [x.name, x.code, howMany(x)]),
    ...some('bills', 'Supplier invoices', (x) => [x.supplier, x.number, pounds(Number(x.net_pence) + Number(x.vat_pence))]),
    ...some('files', 'Photos and documents', (x) => [x.name.replace(/^(IMG|DSC|PXL)?[\s_-]*[\d_-]+\.\w+$/i, ''), x.caption]),
    ...some('visits', 'Visits', (x) => [x.notes]),
    ...some('costs', 'Expenses', (x) => [x.note]),
    ...some('reviews', 'Review', (x) => [x.who, x.text]),
    { where: 'Employees', words: [...new Set([...j.staff, ...(bits.times.get(j.id) ?? []).map((t) => t.staff_id)])].map((s) => all.staff[s]?.name ?? '').filter(Boolean).join(', ') },
  ].filter((h) => h.words)
}
const said = new WeakMap<Folder, { hits: Hit[]; low: string[]; tight: string[] }>()
/**
 * Whether every word typed is somewhere on a job, and where, if it is not where anybody would expect. A number or a postcode is found with or
 * without its spaces and dashes.
 */
export function findIn(all: All, f: Folder, typed: string): Hit[] | undefined {
  let had = said.get(f)
  if (!had) {
    const hits = wordsOf(all, f)
    const low = hits.map((h) => plain(h.words))
    said.set(f, (had = { hits, low, tight: low.map((x) => x.replace(/[\s/-]+/g, '')) }))
  }
  const { hits, low, tight } = had
  const words = plain(typed).split(/\s+/).filter(Boolean)
  const at = new Set<number>()
  const found = words.map((w) => {
    const bare = w.replace(/[/-]+/g, '')
    return low.flatMap((x, i) => (x.includes(w) || (w.length > 2 && !!bare && tight[i].includes(bare)) ? [i] : []))
  })
  // two words that are in one note together are more likely to be what is meant than one in each of two places
  const most = (i: number) => found.filter((on) => on.includes(i)).length
  for (const on of found) {
    if (!on.length) return undefined
    // on the job or the client it needs no saying
    if (!on.some((i) => i < 2 && hits[i].where !== 'Description')) at.add(on.reduce((a, b) => (most(b) > most(a) ? b : a)))
  }
  return [...at].map((i) => ({ where: hits[i].where, words: near(hits[i].words, words) }))
}
/** The words round what was typed. */
function near(s: string, words: string[]): string {
  const one = s.replace(/\s+/g, ' ')
  const i = Math.max(0, Math.min(...words.map((w) => plain(one).indexOf(w)).filter((x) => x >= 0), one.length))
  const from = i > 40 && i < one.length ? one.lastIndexOf(' ', i - 25) + 1 : 0
  const cut = one.slice(from, from + 90)
  return `${from ? '…' : ''}${from + 90 < one.length ? `${cut.slice(0, cut.lastIndexOf(' '))}…` : cut}`
}

// ── before it is put away ──

export interface Short {
  key: 'certs' | 'pdf' | 'invoice' | 'paid' | 'bills' | 'times' | 'tasks'
  words: string
}
/** What somebody might want to see to first. None of it stops a job being put away. */
export function missing(all: All, job: Job): Short[] {
  const bits = bitsOf(all)
  const f = folderOf(all, job)
  const m = all.money[job.id]
  // charged by the hour, with some of it not charged for yet
  const left = standingOf(all, job.id)?.due.total ?? 0
  const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`
  const bare = f.certs.filter((x) => !x.superseded && !(x.file_id && all.files[x.file_id])).length
  const bills = (bits.bills.get(job.id) ?? []).filter((b) => b.state === 'new').length
  const times = (bits.times.get(job.id) ?? []).filter((t) => t.state !== 'agreed').length
  const tasks = (bits.tasks.get(job.id) ?? []).filter((t) => !t.done_at).length
  const out: (Short | false)[] = [
    !f.certs.length && { key: 'certs', words: 'No certificate attached' },
    bare > 0 && { key: 'pdf', words: n(bare, 'certificate without a file', 'certificates without a file') },
    !m?.invoiced_on ? { key: 'invoice', words: left > 0 ? `${pounds(left)} not invoiced` : 'Not invoiced' } : left > 0 && { key: 'invoice', words: `${pounds(left)} still to invoice` },
    !!m?.invoiced_on && !m.paid_on && { key: 'paid', words: f.left > 0 ? `${pounds(f.left)} unpaid` : 'Payment not recorded' },
    bills > 0 && { key: 'bills', words: n(bills, 'supplier invoice to check', 'supplier invoices to check') },
    times > 0 && { key: 'times', words: n(times, 'time entry not approved', 'time entries not approved') },
    tasks > 0 && { key: 'tasks', words: n(tasks, 'checklist item outstanding', 'checklist items outstanding') },
  ]
  return out.filter((x) => !!x)
}
