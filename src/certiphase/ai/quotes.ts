// Quotes: writing one from what was said, putting it right, and how the customer answered. Once one has been accepted it is a job.

import { acceptQuote, freshQuote, saveQuote } from '../data/doing'
import { add, change, choicesNow, del, listOf, useCp } from '../data/store'
import { pounds, VAT_RATES } from '../model/money'
import { matches } from '../model/jobs'
import { QUOTE, quoteSum, quoteTitle } from '../model/quote'
import type { All, Quote, QuoteLine, QuoteState } from '../model/types'
import { addDays, daysBetween, today } from '../model/when'
import type { Did, Doing } from './doing'
import { mayBe, whoFor } from './jobs'
import { bits, flat, jobLine, many, quoteLine, quoteLines } from './lines'
import { shows } from './made'
import { client, found, job as jobOf } from './refs'
import { type Bag, bagOf, box, day, listOf as listSaid, named, need, no, number, oneOf, pence, text, yes } from './said'
import { SAME, unless } from './time'

/** The one that is meant: by its reference, by its number, or by who or what it is for where only one fits. */
export function quoteMeant(all: All, v: unknown): Quote {
  const said = text(v) ?? no('Say which quote, by its number.')
  const got = found(all, said, ['quotes'])
  if (got) return all.quotes[got.id]
  const list = listOf(all, 'quotes')
  const key = said.toUpperCase().replace(/^(?:QUOTE\s*)?#?/, '')
  const exact = list.filter((q) => q.number.toUpperCase() === key || (/^\d{1,4}$/.test(key) && Number(q.number.slice(-4)) === Number(key)))
  const fits = exact.length ? exact : list.filter((q) => matches(said, q.number, q.title, q.about, all.clients[q.client_id ?? '']?.name ?? ''))
  if (fits.length > 1) no(`More than one quote fits "${said}": ${fits.slice(0, 8).map((q) => quoteLine(all, q)).join('; ')}. Say which by its number.`)
  return fits[0] ?? no(`No quote fits "${said}". Look with cp_read quotes.`)
}
/** All there is on one. */
export const quoteWhole = (all: All, q: Quote): string => [
  quoteLine(all, q), q.about.trim() && `About: ${flat(q.about, 1500)}`, [q.address, q.postcode].some((s) => s.trim()) && `The work is at: ${flat([q.address, q.postcode].filter(Boolean).join(', '))}`, ...quoteLines(q).map((l) => `- ${l}`), q.terms.trim() && `Terms: ${flat(q.terms, 1500)}`,
].filter(Boolean).join('\n')

function linesSaid(v: unknown): QuoteLine[] {
  return listSaid(v).map(bagOf).map((l, i) => {
    const words = text(l.words) ?? ''
    const qty = number(l.qty, 'qty') ?? 1
    if (qty < 0) no('qty is how many, and not less than nothing. A discount is a line with pounds less than nothing.')
    const each = pence(l.pounds, 'pounds')
    if (!words && !each) no(`Line ${i + 1} says nothing. Each needs words, and pounds for one of it.`)
    return { id: `l${Date.now().toString(36)}${i}`, words: words.slice(0, 2000), qty, pence: each ?? 0 }
  })
}
function vatSaid(x: Bag): Partial<Pick<Quote, 'vat_rate' | 'reverse_rate'>> {
  const rate = number(x.vat_rate, 'vat_rate')
  if (rate !== undefined && !(VAT_RATES as readonly number[]).includes(rate)) no('vat_rate is 20, 5 or 0.')
  if (yes(x.reverse_charge)) return { vat_rate: null, reverse_rate: rate || 20 }
  return rate === undefined ? (yes(x.reverse_charge) === false ? { reverse_rate: null } : {}) : { vat_rate: rate || null, reverse_rate: null }
}
const asIs = (all: All, id: string) => quoteLine(all, all.quotes[id])
/** What has been left open. */
function blanks(all: All, q: Quote): string {
  const c = all.clients[q.client_id ?? '']
  const some = [!c && 'who it is for', c && !c.address.trim() && !q.address.trim() && 'an address', !quoteSum(q).net && 'any price', !choicesNow().company.name.trim() && 'the name of their own company, under Settings'].filter(Boolean)
  return some.length ? ` Not put in yet: ${some.join(', ')}.` : ''
}
const SEND = ' Nothing has been sent: the button under your answer opens it, and Send there sends the PDF.'

export function quote(x: Bag, d: Doing): Did {
  const all = d.all()
  if (!useCp.getState().has.includes('quotes')) no('Quotes can be made here once their account system has been updated, which the creator does with Set up accounts. Until then none can be kept. An invoice or a job report can be.')
  const todo = need(oneOf(x.do, ['new', 'change', 'sent', 'accepted', 'declined', 'waiting', 'remove'] as const, 'do'), 'Say what to do.')
  const at = (id: string) => shows('documents', { id })
  if (todo === 'new' || todo === 'change') {
    const was = todo === 'change' ? quoteMeant(all, x.id) : undefined
    unless(x, [...mayBe(all, x), was?.state === 'accepted' && `${was.number} has been accepted, and its job keeps the price that it was accepted at`])
    const like = !was && text(x.like) ? quoteMeant(all, x.like) : undefined
    const job = !was && text(x.job) ? jobOf(all, x.job) : undefined
    const { client: who, said } = whoFor(x, d)
    const fresh = freshQuote()
    const to: Partial<Quote> = was ? {} : { ...fresh, title: like?.title ?? job?.title ?? '', about: like?.about ?? job?.about ?? '', address: like?.address ?? job?.address ?? '', postcode: like?.postcode ?? job?.postcode ?? '', lines: like?.lines ?? [], ...(like ? { terms: like.terms, vat_rate: like.vat_rate, reverse_rate: like.reverse_rate } : {}), ...(job ? { job_id: job.id } : {}) }
    for (const k of ['title', 'about', 'address', 'postcode', 'terms'] as const) {
      const v = box(x, k)
      if (v !== undefined) to[k] = k === 'postcode' ? v.toUpperCase() : v
    }
    if (named(x, 'lines')) to.lines = linesSaid(x.lines)
    Object.assign(to, vatSaid(x))
    const made_on = day(x.day, 'day')
    if (made_on) Object.assign(to, { made_on, ...(was?.until_on ? { until_on: addDays(was.until_on, daysBetween(was.made_on, made_on)) } : was ? {} : { until_on: addDays(made_on, 30) }) })
    if (named(x, 'until')) to.until_on = day(x.until, 'until') ?? null
    const is = { ...was, ...to } as Quote
    if (is.until_on && is.until_on < is.made_on) no('It would run out before the day that it is made.')
    if (!is.title.trim() && !is.lines.length) no('Say what the quote is for, with title, or with lines.')
    const done = saveQuote(to, who ?? (was ? was.client_id : (like?.client_id ?? job?.client_id ?? null)), was)
    if (!done) return { text: SAME }
    d.back(done.back)
    if (was) return { text: () => `Changed. It was: ${quoteLine(all, was)}\nIt is now: ${quoteWhole(d.all(), d.all().quotes[was.id])}\n${said}${blanks(d.all(), d.all().quotes[was.id])}`.trim(), did: `Changed quote ${was.number}`, made: at(was.id) }
    return {
      text: () => `Made, as a draft: ${quoteWhole(d.all(), d.all().quotes[done.id])}\n${said}${blanks(d.all(), d.all().quotes[done.id])}${SEND}`,
      did: () => bits(`Quote ${d.all().quotes[done.id].number}`, d.all().clients[d.all().quotes[done.id].client_id ?? '']?.name, pounds(quoteSum(d.all().quotes[done.id]).total)),
      made: at(done.id),
    }
  }
  const q = quoteMeant(all, x.id)
  if (todo === 'remove') {
    del('quotes', q.id)
    d.back(() => void add('quotes', q))
    return { text: `Taken out: ${quoteLine(all, q)}.${q.job_id && all.jobs[q.job_id] ? ` Job ${all.jobs[q.job_id].number} is kept.` : ''}`, did: `Took out quote ${q.number}`, made: shows('documents') }
  }
  const state: QuoteState = todo === 'waiting' ? 'sent' : todo
  if (q.state === state) return { text: `${q.number} is ${QUOTE[state].name} already.` }
  if (todo === 'accepted') {
    if (!quoteSum(q).net) unless(x, [`nothing is priced on ${q.number} yet`])
    const { job, made, back } = acceptQuote(q.id)
    d.back(back)
    return {
      text: () => `Accepted. ${made ? 'It is now a job, which is not in the calendar yet' : 'It is now the price of its job'}: ${jobLine(d.all(), d.all().jobs[job])}.`,
      did: () => `Quote ${q.number} accepted: ${made ? 'now job' : 'the price of'} ${d.all().jobs[job].number}`, made: shows('job', { id: job }),
    }
  }
  const job = q.state === 'accepted' ? all.jobs[q.job_id ?? ''] : undefined
  d.back(change('quotes', q.id, { state, ...(todo === 'sent' ? { sent_on: q.sent_on ?? today() } : todo === 'declined' ? { decided_on: today() } : { decided_on: null }) }))
  return { text: `${asIs(d.all(), q.id)}.${job ? ` Its job ${job.number} is still there.` : ''}`, did: `Quote ${q.number}, ${quoteTitle(q)}: ${QUOTE[state].name.toLowerCase()}`, made: at(q.id) }
}
/** Those that there are, the newest first, for a list. */
export const quotesSaid = (all: All, list: readonly Quote[], own = false): string[] => list.map((q) => quoteLine(all, q, own))
export const quotesIn = (list: readonly Quote[]): string => `${many(list.length, 'quote')}, ${pounds(list.reduce((n, q) => n + quoteSum(q).net, 0))} before VAT`
