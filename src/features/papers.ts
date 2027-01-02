// What can be done with a quote or an invoice from anywhere in the app: looked at, sent, gone to, changed.
// It may belong to the job that is open, or to one that is not.

import { buildOf } from '../model/backup'
import type { Place } from '../model/address'
import { settingsOn } from '../model/company'
import { withJob } from '../model/job'
import { allClients } from '../account/theirs'
import { atPlace, forClient, noJob } from '../model/jobstart'
import { addPaper, copyPaper, dropInvoice, dropPaper, freeSeq, paperId, paperJob, papersOf, putBack, setInvoiceStep, setQuoteStep, sumsFor, type InvoiceStep, type PaperKind, type QuoteStep } from '../model/papers'
import { BOXES, clientNamed, nameKey, noParty, only } from '../model/party'
import { fmtDate, localToday } from '../model/progress'
import { addDays, goesOn, howToPay, makeInvoice, money, newLine, numberFor, paidTo, saysHow, standsFor, tradeOf } from '../model/quote'
import { addProposal } from '../model/quotefor'
import { migrate, useStore, wayBack } from '../model/store'
import type { ID, Party, Project, Quote, Trade } from '../model/types'
import { twice } from '../ui/lazy'
import { showPdfSoon } from '../ui/pdf'
import { madeCalled } from './called'
import { changeJob, run } from './jobs'
import { openPaper, type PaperAt, sendPaper } from './sending'

export { doneSending, openPaper, sendPaper, useSending, type PaperAt } from './sending'

const st = () => useStore.getState()
const openId = () => (st().own ?? st().project)?.id

export async function readPaper(at: Pick<PaperAt, 'job' | 'paper'>): Promise<{ p: Project; q: Quote } | undefined> {
  const [raw] = await Promise.all([buildOf(at.job), withJob()])
  const p = raw && (openId() === at.job ? raw : migrate(raw))
  const q = p && papersOf(p).find((x) => paperId(x) === at.paper)
  return p && q ? { p, q } : undefined
}

export const paperNo = (q: Quote, kind: PaperKind) => (kind === 'invoice' ? (q.invoice?.number ?? '') : q.number)
export const trade = () => tradeOf(st().settings)
/** What it comes to: as an invoice, less what has been asked for on it already. */
export const sumOf = (p: Project, q: Quote, kind: PaperKind = 'quote') => sumsFor(p, q, kind, trade().prices)

/** The PDF of it, as it would be sent now. */
export async function makePaper(p: Project, q: Quote, kind: PaperKind): Promise<{ blob: Blob; name: string } | undefined> {
  try {
    const m = await twice(() => import('../print/quotePdf'))
    const doc = await m.buildQuotePdf(p, q, settingsOn(p, st().settings), kind)
    return { blob: doc.output('blob'), name: `${madeCalled(p, kind, paperId(q))}.pdf` }
  } catch (e) {
    console.error(e)
    st().toast('The PDF could not be made. Try again.')
    return undefined
  }
}

/** What it is for, in the words sent with it. A job that is only called after whoever it is for is not for them twice. */
const forWhat = (p: Project, q: Quote): string => q.title?.trim() || (nameKey(p.name) === nameKey(p.client.name) ? '' : p.name)
const about = (paper: string, what: string) => (what ? `${paper} — ${what}` : paper)

/** What it is called, and the few words that go with it. */
export function coverOf(p: Project, as: Quote, kind: PaperKind): { title: string; text: string } {
  const q = goesOn(as, kind, localToday())
  const company = settingsOn(p, st().settings).company.name.trim()
  const { total } = sumOf(p, q, kind)
  const what = forWhat(p, q)
  const on = what && ` for ${what}`
  const hello = p.client.name.trim() ? `Hello ${p.client.name.trim()},\n\n` : ''
  const end = company ? `\n\n${company}` : ''
  const inv = kind === 'invoice' ? q.invoice : undefined
  if (inv) {
    const left = Math.round((total - (inv.paid ?? 0)) * 100) / 100
    return { title: about(`Invoice ${inv.number}`, what), text: `${hello}Here is invoice ${inv.number}${on}. ${left > 0 ? `${money(left)} to pay by ${fmtDate(addDays(inv.date, inv.dueDays))}.` : 'It is paid in full, thank you.'}${end}` }
  }
  return { title: about(`Quote ${q.number}`, what), text: `${hello}Here is quote ${q.number}${on}: ${money(total)}. It stands until ${fmtDate(addDays(q.date, q.validDays))}.${end}` }
}

/** Change one, in the open job or in one that is not. Gives back whether it was there to change. */
export async function changePaper(at: Pick<PaperAt, 'job' | 'paper'>, fn: (q: Quote, job: Project) => void): Promise<boolean> {
  let done = false
  const change = (d: Project) => {
    const q = papersOf(d).find((x) => paperId(x) === at.paper)
    if (!q) return
    fn(q, d)
    done = true
  }
  if (openId() === at.job) st().mutate(change)
  else await st().changeOther(at.job, change)
  return done
}

/** The electrician's usual way of pricing. */
export const setTrade = (fn: (t: Trade) => void) =>
  st().setSettings((s) => {
    s.trade = tradeOf(s)
    fn(s.trade)
  })

/** The same, with the next numbers to give out being ones that nothing here has. `own`: it goes on a job of its own, whatever is open. */
export function tradeNext(own = false): Trade {
  const t = trade()
  const { index, project: p } = st()
  // on an example they follow on from the ones that are on it, and whoever is looking has their own next ones still
  const on = p?.example && !own ? papersOf(p) : []
  const after = (seq: number, had: (string | undefined)[]) => Math.max(seq, ...had.map((no) => Number(no?.replace(/\D/g, '') || 0) + 1))
  return { ...t, quoteSeq: after(freeSeq(index, 'quote', t.quoteSeq), on.map((q) => q.number)), invoiceSeq: after(freeSeq(index, 'invoice', t.invoiceSeq), on.map((q) => q.invoice?.number)) }
}
/** The number of this sort that `t` had next has been used. One on an example is as made up as the rest of it, and the next real one has the number still. */
export const took = (kind: PaperKind, t: Trade) => st().project?.example ? undefined : setTrade((x) => void (kind === 'invoice' ? (x.invoiceSeq = t.invoiceSeq + 1) : (x.quoteSeq = t.quoteSeq + 1)))

export async function lookAtPaper(at: PaperAt): Promise<void> {
  const show = showPdfSoon()
  const got = await readPaper(at)
  if (!got) return st().toast('That one could not be found.')
  const file = await makePaper(got.p, got.q, at.kind)
  // on an example that is only looked at there is nobody to send it to, and nothing to mark as sent
  const send = got.p.example && !st().index.some((m) => m.id === at.job) ? {} : { send: () => sendPaper(at), sendLabel: at.kind === 'invoice' ? 'Send the invoice' : 'Send the quote' }
  if (file) show({ ...file, ...coverOf(got.p, got.q, at.kind), ...send })
}

/**
 * A new quote or invoice, opened to be filled in, with a way straight back to here. On a job where there is one, and
 * otherwise on one of its own for `who`: the work is taken to be where they live, as it is for any new job, unless `at` says
 * where. `title` is what it is for; `details` go on it as what the work is, and `lines` are what is to be priced, one by one.
 * `shown`: it is for these, which are shown on the drawing of the job and priced from that.
 */
export async function startPaper(kind: PaperKind, o: { job?: ID; who?: Party; at?: Place; title?: string; details?: string; lines?: (string | { text: string; qty: number; kind?: string })[]; shown?: readonly ID[] }): Promise<{ job: ID; paper: ID } | undefined> {
  const from = wayBack(st())
  // the job that it is for first: with an example open, the next number would be the next one there
  if (o.job && openId() !== o.job) await st().openProject(o.job)
  if (o.job && openId() !== o.job) return undefined
  const t = tradeNext(!o.job)
  const title = o.title?.trim() ?? ''
  let id: ID | undefined
  const put = (d: Project) => {
    // a job of its own is called what the paper is for, and need not say it twice
    const q = o.shown?.length ? addProposal(d, o.shown, t, title) : addPaper(d, kind, t, o.job ? title : '')
    if (o.details?.trim()) q.intro = o.details.trim()
    for (const l of o.lines ?? []) {
      const line = typeof l === 'string' ? { text: l, qty: 1 } : l
      // one that has a price put against it comes with that, and the time to fit it
      const own = 'kind' in line && line.kind ? t.prices[`item:${line.kind}`] : undefined
      const price = own?.cost === undefined ? 0 : Math.round((own.cost * (1 + q.markup / 100) + ((own.mins ?? 0) / 60) * q.rate) * 100) / 100
      q.lines.push({ ...newLine(), text: line.text, qty: line.qty, price })
    }
    // what is charged for has been said line by line: none of it is worked out from the drawing
    if (o.lines?.length) q.plain = true
    id = paperId(q)
  }
  if (o.job) st().mutate(put)
  else {
    const who = o.who ?? noParty()
    const theirs = forClient(noJob('none'), only(who, BOXES) as Party, clientNamed(allClients(), who.name))
    const own = o.at?.address ? atPlace(theirs, o.at) : theirs
    await st().createProject('', false, undefined, (d) => {
      paperJob(d, own, title)
      put(d)
    })
  }
  const job = openId()
  if (!id || !job) return undefined
  took(kind, t)
  st().setUi({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: kind, paperId: id, from })
  return { job, paper: id }
}

/** Delete one, with a way to have it back. */
export async function deletePaper(at: PaperAt): Promise<void> {
  const got = await readPaper(at)
  if (!got) return
  const whole = at.kind === 'quote' || got.q.direct
  const what = `${at.kind === 'invoice' ? 'Invoice' : 'Quote'} ${paperNo(got.q, at.kind)}`.trim()
  const was = JSON.stringify(got.q)
  const { status } = got.p
  const drop = (q: Quote, d: Project) => (whole ? dropPaper(d, at.paper) : dropInvoice(d, q))
  if (openId() === at.job) {
    await changePaper(at, drop)
    return st().toastUndo(`${what} deleted`)
  }
  // nothing else is on it: the job goes with it, to the ones deleted lately
  if (got.p.only === 'paper' && papersOf(got.p).length === 1 && whole && !got.p.certificates.length) {
    await st().binProject(at.job)
    const key = st().bin.find((b) => b.meta.id === at.job)?.key
    return key ? st().toastWith(`${what} deleted`, { label: 'Undo', run: () => void st().unbin(key) }) : st().toast(`${what} deleted`)
  }
  await changePaper(at, drop)
  st().toastWith(`${what} deleted`, { label: 'Undo', run: () => run(asItWas(at.job, was, status)) })
}

/** A quote or an invoice put back in a job that may not be open, with how far the job had got. */
const asItWas = (job: ID, was: string, status: Project['status']) =>
  changeJob(job, (d) => {
    putBack(d, JSON.parse(was) as Quote)
    if (status) d.status = status
    else delete d.status
  })

// ───────────────────────── what is said of one from a list of them ─────────────────────────

/** Change one, and say what was done with a way back. */
async function did(at: Pick<PaperAt, 'job' | 'paper'>, words: string, fn: (q: Quote, job: Project) => void): Promise<void> {
  const got = await readPaper(at)
  if (!got) return st().toast('That one could not be found.')
  const was = JSON.stringify(got.q)
  const { status } = got.p
  if (!(await changePaper(at, fn))) return
  if (openId() === at.job) return st().toastUndo(words)
  st().toastWith(words, { label: 'Undo', run: () => run(asItWas(at.job, was, status)) })
}
const named = (at: PaperAt, no: string) => `${at.kind === 'invoice' ? 'Invoice' : 'Quote'} ${no}`.trim()

/** Where a quote has got to: they said yes, or no, or have not answered after all. */
export function answerIs(at: PaperAt, no: string, to: QuoteStep): Promise<void> {
  const words: Record<QuoteStep, string> = { accepted: `They said yes to quote ${no}`, declined: `They said no to quote ${no}`, sent: `Quote ${no} is waiting for an answer`, draft: `Quote ${no} is not sent` }
  return did(at, words[to], (q, job) => setQuoteStep(job, q, to, sumOf(job, q), trade()))
}

/** Where an invoice has got to. */
export const invoiceIs = (at: PaperAt, no: string, to: InvoiceStep): Promise<void> =>
  did(at, `${named(at, no)} is ${to === 'paid' ? 'paid' : to === 'sent' ? 'still to be paid' : 'not sent'}`, (q, job) => setInvoiceStep(job, q, to, sumOf(job, q, 'invoice'), trade()))

/** Asked for an answer, or reminded of what is owed, today. `longer`: a quote then stands for another month. */
export const askedToday = (at: PaperAt, no: string, longer = false): Promise<void> =>
  did(at, at.kind === 'invoice' ? `${named(at, no)}: reminded today` : `${named(at, no)}: asked today`, (q) => {
    if (at.kind === 'invoice') q.invoice!.asked = localToday()
    else q.asked = localToday()
    if (longer) standsFor(q, MONTH, localToday())
  })

const MONTH = 30
export const anotherMonth = (at: PaperAt, no: string): Promise<void> => did(at, `${named(at, no)} stands until ${fmtDate(addDays(localToday(), MONTH))}`, (q) => standsFor(q, MONTH, localToday()))

/** The whole of a quote on an invoice, or what is left of it, opened to be looked over and sent. */
export async function makeInvoiceOf(at: Pick<PaperAt, 'job' | 'paper'>): Promise<void> {
  // from the quote's own page it is only the other half of the same thing, and the way back is still to where they came from
  if (openId() === at.job && st().ui.screen === 'project') st().setUi({ tab: 'more', moreView: 'prices', pricePage: 'invoice', paperId: at.paper })
  else if (!(await openPaper({ ...at, kind: 'invoice' }))) return
  const t = tradeNext()
  if (!(await changePaper(at, (q) => makeInvoice(q, t)))) return
  took('invoice', t)
  st().toastUndo('Invoice made from the quote')
}

/** A number of its own, where another has the one it was given. */
export async function newNumber(at: PaperAt, no: string): Promise<void> {
  const t = tradeNext(openId() !== at.job)
  const next = numberFor(at.kind, at.kind === 'invoice' ? t.invoiceSeq : t.quoteSeq)
  await did(at, `${named(at, no)} is now ${next}`, (q) => {
    if (at.kind === 'invoice') q.invoice!.number = next
    else q.number = next
  })
  took(at.kind, t)
}

/** The same again under a new number, opened. */
export async function sameAgain(at: PaperAt): Promise<void> {
  const from = wayBack(st())
  if (openId() !== at.job) await st().openProject(at.job)
  if (openId() !== at.job) return
  const t = tradeNext()
  let id: ID | undefined
  let direct = false
  st().mutate((d) => {
    const q = copyPaper(d, at.paper, t)
    id = q && paperId(q)
    direct = !!q?.direct
  })
  if (!id) return
  const kind: PaperKind = direct ? 'invoice' : 'quote'
  took(kind, t)
  st().setUi({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: kind, paperId: id, from })
  st().toastUndo(`The same again, as ${numberFor(kind, kind === 'invoice' ? t.invoiceSeq : t.quoteSeq)}`)
}

/** Polite words to go with asking for an answer, or for the money. */
export function askingOf(p: Project, q: Quote, kind: PaperKind, longer = false): { title: string; text: string } {
  const { company } = settingsOn(p, st().settings)
  const what = forWhat(p, q)
  const on = what && ` for ${what}`
  const { total } = sumOf(p, q, kind)
  const today = localToday()
  const inv = kind === 'invoice' ? q.invoice : undefined
  const until = longer ? addDays(today, MONTH) : addDays(q.date, q.validDays)
  const said = inv
    ? [
        `This is a reminder that invoice ${inv.number}${on} ${addDays(inv.date, inv.dueDays) < today ? 'was' : 'is'} due by ${fmtDate(addDays(inv.date, inv.dueDays))}, and ${money(Math.round((total - (inv.paid ?? 0)) * 100) / 100)} is still to pay. If you have paid it in the last day or two, thank you, and please ignore this.`,
        saysHow(paidTo(p, q, trade())) && `How to pay:\n${howToPay(paidTo(p, q, trade()), inv.number)}`,
      ]
    : [`Have you had a chance to look at quote ${q.number}${on}, ${money(total)}? ${until < today ? `It stood until ${fmtDate(until)}.` : `It stands until ${fmtDate(until)}.`} If you would like to go ahead, or want anything changed, just let me know.`]
  return {
    title: about(inv ? `Invoice ${inv.number}` : `Quote ${q.number}`, what),
    text: [p.client.name.trim() ? `Hello ${p.client.name.trim()},` : 'Hello,', ...said, [company.name, company.phone].map((x) => x.trim()).filter(Boolean).join('\n')].filter(Boolean).join('\n\n'),
  }
}
