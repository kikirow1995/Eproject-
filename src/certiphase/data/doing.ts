// What a form saves where that is more than one change: a job with whoever it is for, its price, its checklist and its visit; what is changed
// on one, with its project in EProject put right as well; how it is charged; a receipt with its pages. The pages do it here, and so does the
// AI, so that what is asked for in words comes out the same as it does by hand.

import type { Drawn, JobSaid } from '../host'
import { bitsOf } from '../model/archive'
import { nextFor, nextNumber, putAgainst, standingOf, startsKept, vatOn } from '../model/charge'
import { timesFor } from '../model/figures'
import { daysFor, type Invoice, payOf, usualWords } from '../model/invoice'
import { onlyChanged, sameNumber } from '../model/jobs'
import { vatAt } from '../model/money'
import { holdsTo, quoteFor, quoteSum, quoteTitle, realLines, wordsOf, workOf } from '../model/quote'
import { isPart } from '../model/scenes'
import type { All, Bill, Charge, Client, CostKind, Day, ID, Job, Money, Paying, Quote } from '../model/types'
import { addDays, at, dayOf, daysBetween, today } from '../model/when'
import { book, deleteJob, usual } from './acts'
import { addFile, type Ready, type Where } from './files'
import { add, change, choicesNow, del, listOf, set, theHost, useCp } from './store'
import { payingThere, ratesThere } from './usual'

// ── who it is for ──

export const BLANK: Pick<Client, 'name' | 'kind' | 'contact' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode' | 'notes'> = { name: '', kind: 'home', contact: '', phone: '', phone2: '', email: '', address: '', postcode: '', notes: '' }
export type ClientDraft = typeof BLANK
const addClient = (draft: ClientDraft): ID => add('clients', { ...draft, name: draft.name.trim() })
/** Taken back, unless something else has been put down for them since. False: they stay for that. */
export function dropClient(id: ID): boolean {
  const { all } = useCp.getState()
  // only the creator can take one off the books again
  if (!useCp.getState().me.boss) return false
  if (listOf(all, 'jobs').some((j) => j.client_id === id) || listOf(all, 'certs').some((c) => c.client_id === id) || listOf(all, 'quotes').some((q) => q.client_id === id)) return false
  if (all.clients[id]) del('clients', id)
  return true
}

// ── how it is charged ──

export type Priced = Pick<Money, 'basis' | 'quote_pence' | 'rate_pence' | 'markup' | 'vat_rate'>
export const UNPRICED: Priced = { basis: 'price', quote_pence: null, rate_pence: null, markup: null, vat_rate: null }
export type Rates = Pick<Priced, 'rate_pence' | 'markup' | 'vat_rate'>
/** What an hourly rate starts with: the prices in EProject or, without that, whatever the last job that was charged by the hour had. */
export function startWith(all: All): Rates {
  const there = ratesThere()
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
  const first = { on_day: m.invoiced_on, number: m.invoice_number, ...putAgainst(Number(m.invoice_pence), due), vat_pence: Number(m.vat_pence ?? 0), due_on: m.due_on, words: m.invoice_words, reverse_rate: m.reverse_rate, reminded_on: m.reminded_on }
  const id = add('charges', { job_id: job, ...first })
  return () => {
    del('charges', id)
    back()
    // taking the invoice away takes what the job says of it as well, and the day that it was paid
    set('money', job, { invoice_number: m.invoice_number, invoiced_on: m.invoiced_on, invoice_pence: m.invoice_pence, vat_pence: m.vat_pence, paid_on: m.paid_on })
  }
}
/** How an invoice is to be paid, as it has been put in here or, without that, in EProject. */
export const payNow = (): Paying => payOf(choicesNow(), payingThere())
/** The day that an invoice of that day is to be paid by: as long after it as this client had the last time, or as is usual. It is written down with the invoice, so that it stays as it was sent. */
export function dueAfter(job: ID, on: Day): Day {
  const { all } = useCp.getState()
  return addDays(on, daysFor(all, all.jobs[job]?.client_id ?? null, payNow().days))
}
/** VAT that the customer accounts for themselves, where that is how it is done in EProject and there is none on the invoice. */
export const usualReverse = (vat: number | null | undefined): Pick<Money, 'reverse_rate'> | object => {
  const usual = ratesThere()
  return !vat && usual?.own && usual.reverse ? { reverse_rate: usual.reverse } : {}
}
/** What goes down for a job at an agreed price that has nothing put in for its invoice yet: its own number, the price, the VAT that has been set in EProject for what is charged there, and when it is to be paid by. */
export function firstInvoice(job: Job, on: Day = today()): { row: Pick<Money, 'invoice_number' | 'invoice_pence' | 'due_on'> & Partial<Pick<Money, 'vat_pence' | 'reverse_rate'>>; /** The rate of the VAT that was put to it. */ rate?: number } {
  const { all, full } = useCp.getState()
  const m = all.money[job.id]
  const usual = ratesThere()
  // one with a quote that was accepted has the VAT that the customer was told of
  const q = quoteFor(all, job.id)
  const at_ = q ? q.vat_rate : usual?.own ? usual.vat_rate : null
  const pence = m?.invoice_pence ?? m?.quote_pence ?? null
  const rate = full && pence && (m?.vat_pence ?? null) === null && at_ ? Number(at_) : undefined
  return { row: { invoice_number: m?.invoice_number || job.number, invoice_pence: pence, ...(rate ? { vat_pence: vatAt(Number(pence), rate) } : {}), due_on: dueAfter(job.id, on), ...(q ? { reverse_rate: rate ? null : q.reverse_rate } : usualReverse(rate ?? m?.vat_pence)) }, rate }
}
/** All that is put down for an invoice at an agreed price. */
type Billed = Partial<Pick<Money, 'invoice_number' | 'invoice_pence' | 'vat_pence' | 'due_on' | 'invoice_words' | 'reverse_rate' | 'reminded_on' | 'papers'>> & Pick<Money, 'invoiced_on'>
/** Mark one at an agreed price as invoiced. `row`: what goes down for it. */
export function invoiceIt(job: ID, row: Billed): () => void {
  const m = useCp.getState().all.money[job]
  const was = {
    invoiced_on: m?.invoiced_on ?? null, invoice_pence: m?.invoice_pence ?? null, invoice_number: m?.invoice_number ?? '',
    ...('vat_pence' in row ? { vat_pence: m?.vat_pence ?? null } : {}), ...('due_on' in row ? { due_on: m?.due_on ?? null } : {}), ...('reverse_rate' in row ? { reverse_rate: m?.reverse_rate ?? null } : {}),
    ...('invoice_words' in row ? { invoice_words: m?.invoice_words ?? '' } : {}), ...(row.papers ? { papers: m?.papers ?? [] } : {}),
  }
  if (m) set('money', job, row)
  else add('money', { id: job, ...row })
  return () => set('money', job, was)
}
/** The day that an invoice is to be paid by goes with the day on it: as long after it as it was. */
export const moved = (was: Day | null | undefined, due: Day | null | undefined, on: Day): { due_on?: Day } => (was && due ? { due_on: addDays(due, daysBetween(was, on)) } : {})
/** Put another date on the invoice of a job at an agreed price. With none it is not invoiced, and one that was not is now. */
export function invoiceOn(job: Job, on: Day | null): void {
  const m = useCp.getState().all.money[job.id]
  const row = !on ? { due_on: null, reminded_on: null } : m?.invoiced_on ? moved(m.invoiced_on, m.due_on, on) : firstInvoice(job, on).row
  if (m) set('money', job.id, { invoiced_on: on, ...row })
  else add('money', { id: job.id, invoiced_on: on, ...row })
}
/** Note that whoever an invoice is for has been reminded of it today. Nothing, where that is down already. */
export function remindedOf(x: Pick<Invoice, 'job' | 'charge' | 'reminded'>): (() => void) | undefined {
  const reminded_on = today()
  if (x.reminded === reminded_on) return undefined
  return x.charge ? change('charges', x.charge, { reminded_on }) : change('money', x.job, { reminded_on })
}
/** One invoice of a job by the hour, with the day that it is to be paid by where none has been put. */
export const addCharge = (row: Partial<Charge> & Pick<Charge, 'job_id' | 'on_day'>): ID => add('charges', { due_on: dueAfter(row.job_id, row.on_day), ...usualReverse(row.vat_pence), ...row })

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
/** Put in a job. The way back takes all of it out again, unless something else has been put on it since: it is not for an Undo to lose that. `own`: what it was made with, for whoever puts more on it straight away. */
export function makeJob({ job, client, price, checklist, visits }: NewJobSaid): { id: ID; client: ID | null; own: Set<ID>; back: () => void } {
  const made = client && typeof client === 'object' ? addClient(client) : undefined
  const client_id = made ?? (client as ID | null)
  const { me } = useCp.getState()
  // one that an engineer puts in is their own: who else goes to it is for the creator to say
  const id = add('jobs', { ...job, client_id, ...(me.boss ? {} : { staff: [me.id] }) })
  if (price.basis === 'hourly') add('money', { id, ...price, quote_pence: null })
  else if (price.quote_pence !== null) add('money', { id, quote_pence: price.quote_pence })
  const own = new Set([...checklist.map((text, sort) => add('tasks', { job_id: id, text, sort })), ...visits.flatMap((v) => (v.staff.length ? [book({ job_id: id, ...v })] : []))])
  return {
    id,
    client: client_id,
    own,
    back: () => {
      const j = useCp.getState().all.jobs[id]
      const since = j ? putOnSince(id, own) : []
      if (since.length) throw new Error(`${j.number} has been left as it is, as there ${/^(an?|more) /.test(since[0]) ? 'is' : 'are'} ${since.join(', ')} on it now that would be lost with it. It can be cancelled, or deleted on its own page.`)
      if (j) deleteJob(id)
      if (made) dropClient(made)
    },
  }
}

// ── a job that has been done already ──

export interface DoneSaid {
  /** What it is, and where. */
  job: Partial<Job>
  client: ClientDraft | ID | null
  price: Priced
  po_number?: string
  /** The day that it was finished. */
  on: Day
  /** Who was there, and for how long. */
  hours: readonly { staff: ID; on: Day; mins: number }[]
  materials: readonly { name: string; qty: number; unit?: string; /** What one of them cost. */ pence: number | null }[]
  photos?: readonly (Blob | Ready)[]
}
/** When somebody was there for so many minutes, where only that is known: from when they usually start or, where they have something down for that day already, after it. */
function whenFor(staff: ID, on: Day, mins: number, all: All): { starts: string; ends: string } {
  const start = at(on, usual(staff).start)
  const last = listOf(all, 'times').reduce((most, t) => (t.staff_id === staff && t.ends && dayOf(t.starts) === on && t.ends > most ? t.ends : most), start)
  const from = dayOf(new Date(Date.parse(last) + mins * 60000).toISOString()) === on ? last : start
  return timesFor({ starts: from, ends: null, break_mins: 0 }, mins)
}
/**
 * Put in a job that was done before it was in here. It gets its number like any other and is completed from the start, with nothing scheduled. What was
 * done is its description, which is what the invoice and the report say. The way back takes all of it out again.
 */
export async function makeDone(x: DoneSaid, failed: (e: unknown) => void): Promise<{ id: ID; client: ID | null; back: () => void }> {
  const { me } = useCp.getState()
  const staff = [...new Set(x.hours.map((h) => h.staff))]
  const finished_at = new Date(Math.min(Date.now(), Date.parse(at(x.on, usual(staff[0]).end)))).toISOString()
  // somebody who is not the creator puts down their own hours, which are agreed like any others
  const made = makeJob({ job: { ...x.job, staff, status: 'finished', finished_at, finished_by: staff[0] ?? me.id }, client: x.client, price: x.price, checklist: [], visits: [] })
  if (x.po_number?.trim()) putMoney(made.id, { po_number: x.po_number.trim() })
  const times = x.hours.map((h) => add('times', { staff_id: h.staff, job_id: made.id, kind: 'job', ...whenFor(h.staff, h.on, h.mins, useCp.getState().all), break_mins: 0, state: me.boss ? 'agreed' : 'sent' }))
  for (const t of times) made.own.add(t)
  for (const m of x.materials) made.own.add(add('materials', { job_id: made.id, name: m.name.trim(), qty: m.qty, unit: m.unit?.trim() ?? '', pence: m.pence, state: 'used' }))
  for (const p of x.photos ?? [])
    try {
      made.own.add(await addFile(p, { job_id: made.id }, 'after'))
    } catch (e) {
      failed(e)
    }
  // hours outlast the job that they are on, so they are taken out by themselves
  const back = () => {
    made.back()
    for (const t of times) if (useCp.getState().all.times[t]) del('times', t)
  }
  return { id: made.id, client: made.client, back }
}
const putMoney = (job: ID, x: Partial<Money>) => void (useCp.getState().all.money[job] ? set('money', job, x) : add('money', { id: job, ...x }))

/** What an invoice says that it is for: what the job is, and under that what was done. */
export const invoiceWords = (j: Pick<Job, 'title' | 'kind' | 'about'>): string => [usualWords(j), j.about.trim()].filter((s, i, all) => s && all.indexOf(s) === i).join('\n').slice(0, 2000)
/**
 * Make the invoice for all that is still to be charged for a job, there and then. Nothing, where nothing is: with no price on it, or with all of it
 * invoiced already. `charge`: which one it is, on a job that is charged by the hour.
 */
export function billNow(job: ID, words?: string): { charge?: ID; back: () => void } | undefined {
  const { all, has } = useCp.getState()
  const [j, m, is] = [all.jobs[job], all.money[job], standingOf(all, job)]
  const said = has.includes('invoices') ? (words ?? invoiceWords(j)) : undefined
  if (!is) {
    if (!m || m.invoiced_on || !(m.invoice_pence ?? m.quote_pence)) return undefined
    return { back: invoiceIt(job, { invoiced_on: today(), ...firstInvoice(j).row, ...(said && !m.invoice_words ? { invoice_words: said } : {}) }) }
  }
  const { labour, materials } = nextFor(is.due)
  if (labour + materials <= 0) return undefined
  const charge = addCharge({
    job_id: job, on_day: today(), number: nextNumber(j.number, listOf(all, 'charges').filter((c) => c.job_id === job)),
    labour_pence: labour, material_pence: materials, vat_pence: vatOn(labour + materials, is.terms), ...(said ? { words: said } : {}),
  })
  return { charge, back: () => del('charges', charge) }
}

// ── a quote ──

/** The build in EProject that a quote is for, by its number: one that has no job here yet. */
export const buildOf = (q: Pick<Quote, 'job_no' | 'job_id'>, all: All): Drawn | undefined =>
  q.job_id || !q.job_no ? undefined : theHost().eproject?.jobs().find((d) => !d.sample && sameNumber(d.ref, q.job_no) && !listOf(all, 'jobs').some((j) => j.eproject === d.id))

/** What a new one starts with: the VAT that is usual, how long the price holds, and the terms that were on the last one. */
export function freshQuote(): Pick<Quote, 'vat_rate' | 'reverse_rate' | 'made_on' | 'until_on' | 'terms'> {
  const { all } = useCp.getState()
  const usual = ratesThere()
  const last = listOf(all, 'quotes').sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]
  const vat_rate = usual?.own ? usual.vat_rate : last ? last.vat_rate : startWith(all).vat_rate
  return { vat_rate, reverse_rate: !vat_rate && usual?.own && usual.reverse ? usual.reverse : null, made_on: today(), until_on: holdsTo(today()), terms: last?.terms ?? '' }
}
/** Put in a quote, or change one, with whoever it is for where they are new. What comes back undoes it; nothing, where nothing was different. */
export function saveQuote(row: Partial<Quote>, client: ClientDraft | ID | null, was?: Quote): { id: ID; back: () => void } | undefined {
  const made = client && typeof client === 'object' ? addClient(client) : undefined
  const to = { ...row, ...(row.lines ? { lines: realLines(row.lines) } : {}), client_id: made ?? (client as ID | null) }
  const gone = () => void (made && dropClient(made))
  if (!was) {
    const id = add('quotes', to)
    return { id, back: () => (del('quotes', id), gone()) }
  }
  const changed = onlyChanged<Partial<Quote>>(to, was)
  if (!Object.keys(changed).length) return undefined
  const undo = change('quotes', was.id, changed)
  return { id: was.id, back: () => (undo(), gone()) }
}
/**
 * The customer has said yes to it. It becomes a job, at the price that it came to and with what there is to do written on it, or is the price of the job
 * that it was made for. The invoice then says what the quote did. The way back takes the job out again.
 */
export function acceptQuote(id: ID): { job: ID; made: boolean; back: () => void } {
  const { all } = useCp.getState()
  const q = all.quotes[id]
  const was = { state: q.state, decided_on: q.decided_on, job_id: q.job_id }
  const quote_pence = Math.max(0, quoteSum(q).net)
  const words = { invoice_words: wordsOf(q) }
  const there = all.jobs[q.job_id ?? '']
  let [job, undo] = ['', () => {}]
  if (there) {
    job = there.id
    const had = all.money[job]
    const back = reprice(job, { basis: 'price', quote_pence })
    if (typeof back === 'string') throw new Error(back)
    if (!had?.invoiced_on) set('money', job, words)
    undo = () => (back(), set('money', job, { invoice_words: had?.invoice_words ?? '' }))
  } else {
    // it has the number that the quote went out with, unless another job has been given that since. Where a build has it, that is what it is for
    const taken = listOf(all, 'jobs').some((j) => sameNumber(j.number, q.job_no))
    const build = buildOf(q, all)
    const made = makeJob({
      job: { ...(q.job_no && !taken ? { number: q.job_no } : {}), ...(build ? { eproject: build.id } : {}), title: quoteTitle(q).slice(0, 200), about: workOf(q), ...(q.address.trim() || q.postcode.trim() ? { address: q.address, postcode: q.postcode } : {}) },
      client: q.client_id, price: { ...UNPRICED, quote_pence }, checklist: choicesNow().tasks, visits: [],
    })
    set('money', made.id, words)
    job = made.id
    undo = made.back
  }
  set('quotes', id, { state: 'accepted', decided_on: today(), job_id: job })
  return { job, made: !there, back: () => (undo(), set('quotes', id, was)) }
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
