// What a form saves where that is more than one change: a job with whoever it is for, its price, its checklist and its visit; what is changed
// on one, with its project in EProject put right as well; how it is charged; a receipt with its pages. The pages do it here, and so does the
// AI, so that what is asked for in words comes out the same as it does by hand.

import type { JobSaid } from '../host'
import { bitsOf } from '../model/archive'
import { putAgainst, standingOf, startsKept } from '../model/charge'
import { onlyChanged } from '../model/jobs'
import { vatAt } from '../model/money'
import { isPart } from '../model/scenes'
import type { All, Bill, Client, CostKind, Day, ID, Job, Money } from '../model/types'
import { book, deleteJob } from './acts'
import { addFile, type Ready, type Where } from './files'
import { add, change, del, listOf, set, theHost, useCp } from './store'

// ── who it is for ──

export const BLANK: Pick<Client, 'name' | 'kind' | 'contact' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode' | 'notes'> = { name: '', kind: 'home', contact: '', phone: '', phone2: '', email: '', address: '', postcode: '', notes: '' }
export type ClientDraft = typeof BLANK
const addClient = (draft: ClientDraft): ID => add('clients', { ...draft, name: draft.name.trim() })
/** Taken back, unless something else has been put down for them since. False: they stay for that. */
export function dropClient(id: ID): boolean {
  const { all } = useCp.getState()
  if (listOf(all, 'jobs').some((j) => j.client_id === id) || listOf(all, 'certs').some((c) => c.client_id === id)) return false
  if (all.clients[id]) del('clients', id)
  return true
}

// ── how it is charged ──

export type Priced = Pick<Money, 'basis' | 'quote_pence' | 'rate_pence' | 'markup' | 'vat_rate'>
export const UNPRICED: Priced = { basis: 'price', quote_pence: null, rate_pence: null, markup: null, vat_rate: null }
export type Rates = Pick<Priced, 'rate_pence' | 'markup' | 'vat_rate'>
/** What an hourly rate starts with: the prices in EProject or, without that, whatever the last job that was charged by the hour had. */
export function startWith(all: All): Rates {
  const there = theHost().eproject?.rates?.()
  if (there) return { rate_pence: there.rate_pence, markup: there.markup, vat_rate: there.vat_rate }
  const last = listOf(all, 'money').filter((m) => m.basis === 'hourly').sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]
  return { rate_pence: last?.rate_pence ?? null, markup: last?.markup ?? null, vat_rate: last?.vat_rate ?? null }
}
/** Change how a job is charged. One that has been invoiced already, in one figure, keeps that as the first of its invoices. It gives back the way to undo it or, where it could not be done, why not. */
export function reprice(job: ID, x: Partial<Priced>): (() => void) | string {
  const { all } = useCp.getState()
  const m = all.money[job]
  const sent = listOf(all, 'charges').some((c) => c.job_id === job)
  if (x.basis === 'price' && m?.basis === 'hourly' && sent) return 'This job has invoices for its hourly rate. Delete them before changing it to an agreed price.'
  if (!m) {
    add('money', { id: job, ...x })
    return () => set('money', job, UNPRICED)
  }
  const back = change('money', job, x)
  if (x.basis !== 'hourly' || sent || !m.invoiced_on || !m.invoice_pence) return back
  const due = standingOf(useCp.getState().all, job)!.due
  const first = { on_day: m.invoiced_on, number: m.invoice_number, ...putAgainst(Number(m.invoice_pence), due), vat_pence: Number(m.vat_pence ?? 0) }
  const id = add('charges', { job_id: job, ...first })
  return () => {
    del('charges', id)
    back()
    // taking the invoice away takes what the job says of it as well, and the day that it was paid
    set('money', job, { invoice_number: m.invoice_number, invoiced_on: m.invoiced_on, invoice_pence: m.invoice_pence, vat_pence: m.vat_pence, paid_on: m.paid_on })
  }
}
/** What goes down for a job at an agreed price that has nothing put in for its invoice yet: its own number, the price, and the VAT that has been set in EProject for what is charged there. */
export function firstInvoice(job: Job): { row: Pick<Money, 'invoice_number' | 'invoice_pence'> & Partial<Pick<Money, 'vat_pence'>>; /** The rate of the VAT that was put to it. */ rate?: number } {
  const { all, full } = useCp.getState()
  const m = all.money[job.id]
  const usual = theHost().eproject?.rates?.()
  const pence = m?.invoice_pence ?? m?.quote_pence ?? null
  const rate = full && pence && (m?.vat_pence ?? null) === null && usual?.own && usual.vat_rate ? usual.vat_rate : undefined
  return { row: { invoice_number: m?.invoice_number || job.number, invoice_pence: pence, ...(rate ? { vat_pence: vatAt(Number(pence), rate) } : {}) }, rate }
}
/** Mark one at an agreed price as invoiced. `row`: what goes down for it. */
export function invoiceIt(job: ID, row: Partial<Pick<Money, 'invoice_number' | 'invoice_pence' | 'vat_pence'>> & Pick<Money, 'invoiced_on'>): () => void {
  const m = useCp.getState().all.money[job]
  const was = { invoiced_on: m?.invoiced_on ?? null, invoice_pence: m?.invoice_pence ?? null, invoice_number: m?.invoice_number ?? '', ...('vat_pence' in row ? { vat_pence: m?.vat_pence ?? null } : {}) }
  if (m) set('money', job, row)
  else add('money', { id: job, ...row })
  return () => set('money', job, was)
}

// ── a job ──

export interface NewJobSaid {
  /** Without a number it gets the next one. */
  job: Partial<Job>
  /** Somebody new, or whoever it is for. */
  client: ClientDraft | ID | null
  price: Priced
  checklist: readonly string[]
  visits: readonly { starts: string; ends: string; staff: ID[] }[]
}
const ON_IT = { times: 'hours', notes: 'notes', files: 'photos or documents', materials: 'materials', bills: 'receipts', costs: 'expenses', certs: 'certificates', charges: 'an invoice', payments: 'a payment', visits: 'another visit', tasks: 'more on its checklist' } as const
/** What has been put on a job since it was made, and would be lost with it. `own`: what it was made with. */
function putOnSince(id: ID, own: ReadonlySet<ID>): string[] {
  const on = bitsOf(useCp.getState().all)
  return (Object.keys(ON_IT) as (keyof typeof ON_IT)[]).flatMap((t) => ((on[t].get(id) as { id: ID }[] | undefined)?.some((x) => !own.has(x.id)) ? [ON_IT[t]] : []))
}
/** Put in a job. The way back takes all of it out again, unless something else has been put on it since: it is not for an Undo to lose that. */
export function makeJob({ job, client, price, checklist, visits }: NewJobSaid): { id: ID; client: ID | null; back: () => void } {
  const made = client && typeof client === 'object' ? addClient(client) : undefined
  const client_id = made ?? (client as ID | null)
  const id = add('jobs', { ...job, client_id })
  if (price.basis === 'hourly') add('money', { id, ...price, quote_pence: null })
  else if (price.quote_pence !== null) add('money', { id, quote_pence: price.quote_pence })
  const own = new Set([...checklist.map((text, sort) => add('tasks', { job_id: id, text, sort })), ...visits.flatMap((v) => (v.staff.length ? [book({ job_id: id, ...v })] : []))])
  return {
    id,
    client: client_id,
    back: () => {
      const j = useCp.getState().all.jobs[id]
      const since = j ? putOnSince(id, own) : []
      if (since.length) throw new Error(`${j.number} has been left as it is, as there ${/^(an?|more) /.test(since[0]) ? 'is' : 'are'} ${since.join(', ')} on it now that would be lost with it. It can be cancelled, or deleted on its own page.`)
      if (j) deleteJob(id)
      if (made) dropClient(made)
    },
  }
}

/** Its number always goes over to its project in EProject, and whatever else it says where that is wanted. What comes back undoes it. */
async function passOn(there: string, was: JobSaid, is: JobSaid, also: boolean): Promise<(() => Promise<void>) | undefined> {
  const ep = theHost().eproject!
  if (also && ep.change) return ep.change(there, was, is)
  if (was.job.number === is.job.number) return undefined
  await ep.number(there, is.job.number)
  return () => ep.number(there, was.job.number)
}
/**
 * Save what has been changed on a job, and nothing else of it. `draft`: whoever it is for is new. `also`: its project in EProject is to say the
 * same. `failed`: told where that could not be put right. What comes back undoes it; nothing, where nothing was different after all.
 */
export function saveJob(job: Job, to: Partial<Job>, draft: ClientDraft | undefined, also: boolean, failed: (e: unknown) => void): (() => void) | undefined {
  const made = draft?.name.trim() ? addClient(draft) : undefined
  const row = onlyChanged<Partial<Job>>({ ...to, ...(made ? { client_id: made } : {}) }, job)
  if (!Object.keys(row).length) return undefined
  const had = Object.fromEntries(Object.keys(row).map((k) => [k, job[k as keyof Job]])) as Partial<Job>
  set('jobs', job.id, row)
  const { clients } = useCp.getState().all
  const is = { ...job, ...row }
  // one of several jobs on a build has a name and a number of its own: of what is changed on it, only who it is for is the same for the build
  const part = isPart(job, Object.values(useCp.getState().all.scenes))
  const there = theHost().eproject && job.eproject ? passOn(job.eproject, { job, client: clients[job.client_id ?? ''] }, { job: part ? job : is, client: clients[is.client_id ?? ''] }, also) : undefined
  there?.catch(failed)
  return () => {
    set('jobs', job.id, had)
    if (made) del('clients', made)
    // where it could not be put right there, that has been said already
    void there?.then((back) => back?.(), () => {}).catch(failed)
  }
}

// ── a receipt or a supplier's invoice ──

/** Who paid: on the company's account with them it is still to be paid, on its card it has been, and out of somebody's own pocket it is an expense to give back to them. */
export type Paid = 'account' | 'card' | 'own'
/** The VAT that is in an amount at 20%. */
export const vatIn = (total: number): number => Math.round(total / 6)
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** One with this number from this supplier that has been put in already. */
export const sameBill = (bills: readonly Bill[], supplier: string, number: string): Bill | undefined => (bare(number) ? bills.find((b) => bare(b.number) === bare(number) && bare(b.supplier) === bare(supplier)) : undefined)
/** Whether it can be kept with the job as a record only. What the job has cost is not added up from what somebody paid to park. */
export const mayKeep = (job: ID | '' | null, paid: Paid, kind: CostKind): boolean => {
  const { me, has } = useCp.getState()
  return me.boss && has.includes('record_only') && !!job && (paid !== 'own' || kind === 'materials')
}
/** What it starts as: as the others on the job are. */
export const keptAtFirst = (job: ID): boolean => startsKept(useCp.getState().all, job)

export interface ReceiptSaid {
  pages: readonly (Blob | Ready)[]
  paid: Paid
  supplier: string
  number: string
  day: Day
  /** With the VAT in it. */
  total: number | null
  /** What is put down as the VAT in it. For somebody's own money it is not worked out, a good deal of which has none in it: only what was said. */
  vat: number | null
  kind: Exclude<CostKind, 'mileage'>
  job: ID | null
  note: string
  /** Kept as a record only. */
  kept: boolean
}
export async function saveReceipt(r: ReceiptSaid): Promise<{ t: 'costs' | 'bills'; id: ID; back: () => void }> {
  const { me } = useCp.getState()
  const own = r.paid === 'own'
  // somebody's own expenses are between them and the creator, so the receipt goes with them and not on the job
  const where: Where = own ? { staff_id: me.id } : r.job ? { job_id: r.job } : me.boss ? { boss: true } : { staff_id: me.id }
  const ids: ID[] = []
  for (const p of r.pages) ids.push(await addFile(p, where, own ? 'receipt' : 'invoice'))
  const shared = { job_id: r.job, file_id: ids[0] ?? null, pages: ids.slice(1), ...(r.kept ? { record_only: true } : {}) }
  if (own) {
    const id = add('costs', { ...shared, staff_id: me.id, kind: r.kind, on_day: r.day, pence: r.total ?? 0, vat_pence: r.vat, note: [r.supplier.trim(), r.note.trim()].filter(Boolean).join(', '), ...(me.boss ? { state: 'agreed' as const } : {}) })
    return { t: 'costs', id, back: () => del('costs', id) }
  }
  const id = add('bills', {
    ...shared, supplier: r.supplier.trim(), number: r.number.trim(), dated: r.day, card: r.paid === 'card', note: r.note.trim(),
    net_pence: r.total === null ? null : r.total - (r.vat ?? 0), vat_pence: r.total === null ? null : (r.vat ?? 0),
    // what the creator puts in with an amount has been looked at already
    ...(me.boss && r.total !== null ? { state: 'checked' as const } : {}),
  })
  return { t: 'bills', id, back: () => del('bills', id) }
}
