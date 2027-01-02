// What EProject has for a job here: in a few words what there is on it, and what of its quotes and invoices is not written
// down here yet. The price that was accepted and the invoice that was sent are written down by themselves, once, where the
// job has neither (data/passing.ts). Anything else is offered, for the creator to press.

import type { Drawn, OnIt, Paper } from '../host'
import { sumOf } from './charge'
import { shortKind } from './choices'
import { byNewest, clientOf, placeOf, plainCode, plainName } from './jobs'
import { balance, owed, pounds, received } from './money'
import type { All, Charge, Client, Day, ID, Job, Money, Payment } from './types'
import { dated, today } from './when'

const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const NAME: Record<Paper['kind'], string> = { quote: 'Quote', invoice: 'Invoice' }
const called = (x: Pick<Paper, 'kind' | 'number' | 'step'>) => `${NAME[x.kind]} ${x.number}`.trim() + ` ${x.step}`

/** What there is on the project of a job: "EICR issued 3 Dec. Quote Q0031 accepted. 4 notes and observations to deal with." */
export function onItSaid(has: OnIt | undefined, now = today()): string {
  const [last, ...more] = has?.certs ?? []
  return [
    last && `${shortKind(last.kind)} issued${last.on ? ` ${dated(last.on, now)}` : ''}${more.length ? `, with ${some(more.length, 'more certificate')}` : ''}`,
    has?.drafts && `${some(has.drafts, 'certificate')} not issued yet`,
    has?.paper && called(has.paper),
    has?.progress && `Work ${has.progress}% complete`,
    has?.open && `${has.open} ${has.open === 1 ? 'note or observation' : 'notes and observations'} to deal with`,
  ].filter((x) => !!x).map((x) => `${x}.`).join(' ')
}

/** Whether a job says something else now that its project says as well. Not its number, which goes over by itself, and not what is only for whoever works here: how to get in, and who to ask for. */
export const saysMore = (was: Job, is: Job): boolean =>
  (['title', 'site', 'address', 'postcode', 'about'] as const).some((k) => was[k].trim() !== is[k].trim()) || (was.client_id !== is.client_id && !!is.client_id) || (!is.title.trim() && was.kind !== is.kind)

/** What a project is called. EProject lets somebody take the name off one. */
export const nameOf = (d: Pick<Drawn, 'name'>): string => d.name.trim() || 'Untitled project'
/** The projects that a job here may well be: for the same client, or at the same place where it has no client, and on no job here yet but for the jobs that were made on one. The ones at the same place come first. */
export function couldBe(job: Job, client: Client | undefined, jobs: readonly (Pick<Job, 'eproject'> & Partial<Pick<Job, 'explain'>>)[], drawn: readonly Drawn[]): Drawn[] {
  const code = plainCode(placeOf(job, client).postcode)
  const name = plainName(client?.name ?? '')
  const taken = new Set(jobs.map((j) => (j.explain ? null : j.eproject)))
  const near = (d: Drawn) => Number(!!code && plainCode(d.postcode) === code)
  return drawn.filter((d) => !d.sample && !taken.has(d.id) && (name ? plainName(d.client) === name : near(d) > 0)).sort((a, b) => near(b) - near(a) || b.updated - a.updated)
}
/** The other way about: the job here that a project may well be already, though nobody has said so. For the same client and at the same place, and the last of them that was made. */
export function jobOf(d: Drawn, jobs: readonly Job[], clients: Readonly<Record<ID, Client>>): Job | undefined {
  const [code, name] = [plainCode(d.postcode), plainName(d.client)]
  if (!code || !name) return undefined
  const same = jobs.filter((j) => {
    const c = clientOf(j, clients)
    return !j.eproject && plainName(c?.name ?? '') === name && plainCode(placeOf(j, c).postcode) === code
  })
  return same.sort(byNewest)[0]
}
/** The longest number that the account takes for a job. */
const LONGEST = 40
const ROOM = { name: 200, title: 200, phone: 60, email: 254, address: 500, postcode: 20 }
/** As much of each as the account takes: one that is longer would be refused, and everything that goes with it. */
export const cutTo = <T extends Partial<Record<keyof typeof ROOM, string>>>(x: T): T => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.slice(0, ROOM[k as keyof typeof ROOM])])) as T
/**
 * Projects in the order they are to be brought in, each with the number it is to have here: its own reference, where no job has that yet.
 * Those go first, so that none of the numbers given to the others can be one of them. The oldest come before the rest, so that the numbers go
 * up in the order the work came in.
 */
export function inOrder<T extends Pick<Drawn, 'ref' | 'updated'>>(some: readonly T[], jobs: readonly Pick<Job, 'number'>[], fresh = false): { d: T; number?: string }[] {
  const taken = new Set(jobs.map((j) => plain(j.number)))
  const all = [...some].sort((a, b) => a.updated - b.updated).map((d) => {
    const ref = plain(d.ref)
    if (fresh || !ref || ref.length > LONGEST || taken.has(ref)) return { d }
    taken.add(ref)
    return { d, number: d.ref.trim() }
  })
  return [...all.filter((x) => x.number), ...all.filter((x) => !x.number)]
}
/** The projects that are for a client: the ones their jobs are linked to, and the rest in their name. Where another client has the same name, those go by where they are. */
export function drawnFor(client: Client, theirs: readonly Pick<Job, 'eproject' | 'postcode'>[], clients: readonly Client[], drawn: readonly Drawn[]): Drawn[] {
  const name = plainName(client.name)
  const ids = new Set(theirs.map((j) => j.eproject))
  const codes = new Set(['', client.postcode, ...theirs.map((j) => j.postcode)].map(plainCode))
  const twin = clients.some((c) => c.id !== client.id && plainName(c.name) === name)
  return drawn.filter((d) => !d.sample && (ids.has(d.id) || (plainName(d.client) === name && (!twin || codes.has(plainCode(d.postcode)))))).sort((a, b) => b.updated - a.updated)
}

/** One line of what has been quoted or invoiced there. */
export interface Told {
  key: string
  words: string
  /** What it is for, or which ones they are. */
  more: string
  net: number
  vat: number
  /**
   * What it can be used for here: the agreed price, an invoice, the right figures for one that is here already, or a payment; to be one of this
   * job's as well as what is, or in place of the job that it is on. Nothing: it is written down here, or is not to be yet.
   */
  does?: 'price' | 'invoice' | 'correct' | 'payment' | 'add' | 'move'
  /** It is here already. */
  same?: true
  /** What there is to know about it first. */
  hint?: string
  number: string
  on: Day
  /** The day that an invoice is to be paid by. */
  due?: Day
  /** The invoice here that it is, on a job that is charged by the hour. */
  charge?: ID
  /** What is down as this job's once it has been used (Money.papers). */
  papers?: string[]
  /** It was agreed to, so what it comes to is some of the price. */
  agreed?: true
  /** The job here that it is on already, with what would be left there without it. */
  other?: { job: Job; papers: string[]; price: number | null }
}
interface Here {
  money: Money | undefined
  charges: Charge[]
  payments: Payment[]
}
const sum = (list: Paper[], of: 'net' | 'vat') => list.reduce((n, x) => n + x[of], 0)
const numbers = (list: Paper[]) => list.map((x) => x.number).filter(Boolean).join(', ')
const plain = (number: string) => number.trim().toUpperCase()
/** The piece of work that one is for, by the id of its quote: a quote goes with all that has been asked for on it, and an invoice that was never quoted for is one by itself. */
const pieceOf = (x: Paper): string => (x.kind === 'quote' ? x.id : (x.of ?? x.id.replace(/:invoice$/, '')))
const piecesOf = (list: readonly Paper[]) => [...new Set(list.map(pieceOf))]

/** What has been quoted and invoiced there, where all of it is for the one job here. */
export function toldOf(papers: Paper[], here: Here, now = today()): Told[] {
  const m = here.money
  const hourly = m?.basis === 'hourly'
  const out: Told[] = []

  // ── what was agreed ──
  const quotes = papers.filter((x) => x.kind === 'quote')
  const yes = quotes.filter((x) => x.step === 'accepted')
  const last = quotes.filter((x) => x.step !== 'draft').at(-1)
  if (yes.length) {
    const [net, vat] = [sum(yes, 'net'), sum(yes, 'vat')]
    const same = !hourly && Number(m?.quote_pence ?? NaN) === net
    const locked = hourly && here.charges.length > 0
    out.push({
      key: 'agreed', net, vat, number: numbers(yes), on: yes.at(-1)!.on ?? now, papers: piecesOf(yes),
      words: yes.length === 1 ? called(yes[0]) : `${yes.length} quotes accepted`,
      more: yes.length === 1 ? [yes[0].title, yes[0].on && dated(yes[0].on, now)].filter(Boolean).join(' · ') : numbers(yes),
      ...(same ? { same } : locked ? { hint: 'This job is charged by the hour and has been invoiced, so its price stays as it is.' } : { does: 'price' }),
    })
  } else if (last) out.push({ key: 'quoted', net: last.net, vat: last.vat, number: last.number, on: last.on ?? now, words: called(last), more: [last.title, last.on && dated(last.on, now)].filter(Boolean).join(' · ') })

  // ── what has been asked for ──
  const bills = papers.filter((x) => x.kind === 'invoice' && x.step !== 'draft')
  if (!bills.length) return out
  const paid = bills.reduce((n, x) => n + (x.paid ?? 0), 0)
  const due = Math.min(paid - received(here.payments), balance(m, here.payments))
  const day = (x: Paper) => x.on ?? now
  if (hourly) {
    // each is an invoice of its own here as well. One with no number of its own to know it by is known by what it comes to
    const left = [...here.charges]
    const take = (fits: (c: Charge) => boolean) => {
      const i = left.findIndex(fits)
      return i < 0 ? undefined : left.splice(i, 1)[0]
    }
    const comes = (x: Paper) => x.net + x.vat
    const by = new Map(bills.map((x) => [x, plain(x.number) ? take((c) => plain(c.number) === plain(x.number)) : undefined]))
    for (const x of bills) if (!by.get(x)) by.set(x, take((c) => sumOf(c).total === comes(x)))
    for (const x of bills) {
      const c = by.get(x)
      const same = !!c && sumOf(c).net === x.net && sumOf(c).vat === x.vat
      out.push({ key: x.id, words: called(x), more: [x.title, dated(day(x), now)].filter(Boolean).join(' · '), net: x.net, vat: x.vat, number: x.number, on: day(x), papers: [pieceOf(x)], ...(x.due ? { due: x.due } : {}), ...(same ? { same } : { does: c ? 'correct' : 'invoice' }), ...(c ? { charge: c.id } : {}) })
    }
  } else {
    const [net, vat] = [sum(bills, 'net'), sum(bills, 'vat')]
    const same = !!m?.invoiced_on && Number(m.invoice_pence ?? 0) === net && Number(m.vat_pence ?? 0) === vat
    // a deposit is not what the job comes to: a job at an agreed price has the one invoice here, for all of it
    const short = bills.some((x) => x.of && !bills.some((b) => b.id === `${x.of}:invoice`))
    // quote by quote: an invoice for something that was never quoted for takes nothing off what is still to come
    const newest = bills.reduce((a, b) => (day(b) >= day(a) ? b : a))
    const rest = yes.reduce((n, q) => n + Math.max(0, q.net - sum(bills.filter((b) => b.id === `${q.id}:invoice` || b.of === q.id), 'net')), 0)
    out.push({
      key: 'invoiced', net, vat, number: numbers(bills), on: day(newest), papers: piecesOf(bills), ...(newest.due ? { due: newest.due } : {}),
      words: bills.length === 1 ? called(bills[0]) : `${bills.length} invoices ${bills.every((x) => x.step === 'paid') ? 'paid' : 'sent'}`,
      more: bills.length === 1 ? [bills[0].title, dated(day(bills[0]), now)].filter(Boolean).join(' · ') : numbers(bills),
      ...(same ? { same } : short ? { hint: 'This is for part of the price. It can be recorded here once the final invoice has been sent.' } : { does: m?.invoiced_on ? 'correct' : 'invoice' }),
      ...(!same && !short && rest > 0 ? { hint: `${pounds(rest)} more has been accepted and is not invoiced yet.` } : {}),
    })
  }
  // only once the invoice itself is here: a payment on its own would be more than anybody was asked for
  if (due > 0 && owed(m) > 0 && !out.some((x) => x.does === 'invoice' || x.does === 'correct')) out.push({ key: 'paid', words: 'Payment received in EProject', more: numbers(bills.filter((x) => x.paid)), net: due, vat: 0, number: '', on: now, does: 'payment' })
  return out
}

// ── where one there is several jobs here ──

type Held = Pick<All, 'jobs' | 'money' | 'charges' | 'payments'>
const given = (x: Paper) => (x.kind === 'quote' ? x.step === 'accepted' : x.step !== 'draft')

/** Whose each piece of work is: the job that has it down as its own or, for what was written down before that was kept, the first of them with figures that come to the same. */
function whose(papers: readonly Paper[], jobs: readonly Job[], { money, charges }: Held): Map<string, ID> {
  const out = new Map<string, ID>()
  for (const j of jobs) for (const p of money[j.id]?.papers ?? []) if (!out.has(p)) out.set(p, j.id)
  const left = (kind: Paper['kind']) => papers.filter((x) => x.kind === kind && given(x) && !out.has(pieceOf(x)))
  for (const j of jobs) {
    const m = money[j.id]
    if (!m || m.papers.length) continue
    const take = (...list: (Paper | undefined)[]) => list.forEach((x) => x && out.set(pieceOf(x), j.id))
    const bill = (number: string, net: number, vat: number) => left('invoice').find((x) => !!plain(x.number) && plain(x.number) === plain(number)) ?? left('invoice').find((x) => x.net === net && x.vat === vat)
    if (m.basis === 'hourly') {
      for (const c of Object.values(charges)) if (c.job_id === j.id) take(bill(c.number, sumOf(c).net, sumOf(c).vat))
      continue
    }
    const price = Number(m.quote_pence ?? 0)
    const quotes = left('quote')
    const one = quotes.find((x) => x.net === price)
    if (price > 0 && one) take(one)
    else if (price > 0 && sum(quotes, 'net') === price) take(...quotes)
    if (m.invoiced_on) take(bill(m.invoice_number, Number(m.invoice_pence ?? 0), Number(m.vat_pence ?? 0)))
  }
  return out
}

/**
 * What of a project's quotes and invoices there is for one job here, and what can be done with each. Where the project is several jobs here,
 * each piece of work is for one of them: what is on another is said to be, as the same price on both would be counted twice.
 */
export function papersFor(papers: Paper[], job: Job, all: Held, now = today()): Told[] {
  const its = <T extends { job_id: ID }>(list: Record<ID, T>) => Object.values(list).filter((x) => x.job_id === job.id)
  const here: Here = { money: all.money[job.id], charges: its(all.charges), payments: its(all.payments) }
  const jobs = Object.values(all.jobs).filter((j) => j.id === job.id || (!!job.eproject && j.eproject === job.eproject && j.status !== 'cancelled')).sort((a, b) => byNewest(b, a))
  if (jobs.length < 2) return toldOf(papers, here, now)
  const has = whose(papers, jobs, all)
  const own = papers.filter((x) => has.get(pieceOf(x)) === job.id)
  const mine = piecesOf(own)
  const rest = piecesOf(papers).filter((p) => !mine.includes(p)).map((p) => papers.filter((x) => pieceOf(x) === p))
  const lines = toldOf(own, here, now)
  for (const piece of rest) {
    const id = pieceOf(piece[0])
    const other = all.jobs[has.get(id) ?? '']
    const quote = piece.find((x) => x.kind === 'quote' && given(x))
    const bills = piece.filter((x) => x.kind === 'invoice' && given(x))
    const x = quote ?? bills.at(-1)
    // nothing of it is anybody's yet: the first that is taken, or one more invoice for a job by the hour, is as it is where there is only the one job
    if (!other && (!x || !mine.length || here.money?.basis === 'hourly')) lines.push(...toldOf(piece, here, now).map((t) => ({ ...t, key: `${id} ${t.key}` })))
    else if (x) {
      const from = quote ? [quote] : bills
      const [net, vat] = [sum(from, 'net'), sum(from, 'vat')]
      const m = other && all.money[other.id]
      // once it has been invoiced there, its figures are not for changing from here
      const shut = !!m?.invoiced_on || (!!other && Object.values(all.charges).some((c) => c.job_id === other.id))
      const price = m?.quote_pence ?? null
      lines.push({
        key: id, words: called(x), more: [x.title, x.on && dated(x.on, now)].filter(Boolean).join(' · '), net, vat, number: x.number, on: x.on ?? now, papers: [id], ...(quote ? { agreed: true as const } : {}),
        ...(other ? { other: { job: other, papers: [...has].filter(([p, j]) => j === other.id && p !== id).map(([p]) => p), price: quote && m?.basis !== 'hourly' && price !== null ? Math.max(0, Number(price) - net) || null : price } } : {}),
        ...(!other ? { does: 'add' as const } : shut ? {} : { does: 'move' as const }),
      })
    }
  }
  return lines.map((t) => (t.papers ? { ...t, papers: [...new Set([...mine, ...t.papers])] } : t))
}

// ── what goes over by itself ──

/** Kept with the pieces of work that are down as a job's (Money.papers): what was last written down here from there. A figure that is still the same has not been touched by anybody since, and goes on being put right by itself. */
const PRICE = '=price '
const BILL = '=invoice '
const billed = (net: number | null | undefined, vat: number | null | undefined, number: string) => `${BILL}${Number(net ?? 0)} ${Number(vat ?? 0)} ${number}`
const isMark = (p: string) => p.startsWith(PRICE) || p.startsWith(BILL)
/** What is down as a job's once one of these has been used. `number`: what its invoice has gone down under. */
export const papersWith = (m: Pick<Money, 'papers'> | undefined, t: Told, number?: string): string[] => {
  const mark = number !== undefined ? billed(t.net, t.vat, number) : t.agreed || t.key.endsWith('agreed') ? `${PRICE}${t.net}` : undefined
  const marks = (m?.papers ?? []).filter((p) => isMark(p) && !(mark && p.startsWith(mark.startsWith(BILL) ? BILL : PRICE)))
  return [...new Set([...(t.papers ?? []).filter((p) => !isMark(p)), ...marks, ...(mark ? [mark] : [])])]
}
/**
 * Whether one of them can be written down with nobody asked: the price, where the job has none and has not had this one before, and the invoice,
 * where the job has not been invoiced; and either of them again, where it has been changed there and not here. Not where there is anything to be
 * said about it first, nor on a job that is charged by the hour, nor once it has been paid.
 */
export const passes = (t: Told, m: Money | undefined): boolean => {
  if (t.hint || !t.papers?.length || m?.basis === 'hourly' || m?.paid_on) return false
  const was = (start: string) => m?.papers.find((p) => p.startsWith(start))
  if (t.key === 'agreed') {
    if (t.does !== 'price' || m?.invoiced_on) return false
    const last = was(PRICE)
    return last ? last === `${PRICE}${Number(m?.quote_pence ?? NaN)}` : (m?.quote_pence ?? null) === null && !t.papers.every((p) => m?.papers.includes(p))
  }
  if (t.key !== 'invoiced') return false
  const last = was(BILL)
  if (!m?.invoiced_on) return t.does === 'invoice' && !last && (m?.invoice_pence ?? null) === null
  return !!last && last === billed(m.invoice_pence, m.vat_pence, m.invoice_number) && last !== billed(t.net, t.vat, t.number.slice(0, 60) || m.invoice_number)
}
/** The one job here that a build is, where that is plain: with several, or with one that is only for a part of it, which of them a price is for is for the creator to say. */
export const onlyJob = (build: string, jobs: readonly Job[]): Job | undefined => {
  const its = jobs.filter((j) => j.eproject === build && j.status !== 'cancelled')
  return its.length === 1 && !its[0].explain ? its[0] : undefined
}
