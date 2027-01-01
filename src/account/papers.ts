// Quotes and invoices in the account: put in front of a customer who has one of their own, what they have
// said to them, and the same list as the customer has it.

import { create } from 'zustand'
import { paperId, papersOf, quoteStep, setQuoteStep, type PaperKind } from '../model/papers'
import { settingsOn } from '../model/company'
import { sharedBy } from '../model/share'
import { putIn, useStore } from '../model/store'
import type { ID, Project, Quote } from '../model/types'
import { addDays } from '../model/quote'
import { showPdfSoon } from '../ui/pdf'
import { db } from './api'
import type { PaperAt } from '../features/papers'
import { tidy } from './contacts'
import { stampOf } from './decide'
import { allUp, placeOf } from './share'
import { useAccount } from './state'
import { FILES } from './sync'

export interface PaperSent {
  id: ID
  firm_id: ID
  job_id: ID
  paper_id: ID
  kind: PaperKind
  number: string
  title: string
  /** The whole of it. */
  total_pence: number
  /** Of an invoice, so far. */
  paid_pence?: number
  until: string | null
  paid: boolean
  customer_email: string
  by_name: string
  ready: boolean
  sent_at: string
  seen_at: string | null
  answer: 'yes' | 'no' | null
  answered_at: string | null
}

const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
/** The ones known of, whichever side of them is signed in: for a firm those it has sent, for a customer those sent to them. */
export const usePapers = create<{ list?: PaperSent[] }>(() => ({}))

/** What the account keeps of one: `total` is what it comes to in pounds. */
export function paperRow(job: Project, q: Quote, kind: PaperKind, total: number, by: string) {
  const inv = kind === 'invoice' ? q.invoice : undefined
  return {
    number: (kind === 'invoice' ? (inv?.number ?? '') : q.number).slice(0, 60),
    title: (q.title?.trim() || job.name).slice(0, 300),
    total_pence: Math.round(total * 100),
    paid_pence: Math.max(0, Math.round((inv?.paid ?? 0) * 100)),
    until: inv ? addDays(inv.date, inv.dueDays) : addDays(q.date, q.validDays),
    paid: inv?.paid !== undefined && inv.paid >= total - 0.004,
    by_name: by.slice(0, 200),
  }
}
export const fileOf = (x: Pick<PaperSent, 'id' | 'kind'>) => `papers/${x.id}/${x.kind}.pdf`

/** Put it in a customer's account, or bring the one that is there up to date. */
export async function putPaper(job: Project, q: Quote, kind: PaperKind, total: number, email: string, pdf: Blob): Promise<void> {
  await allUp([job.id])
  const at = placeOf(job.id)
  const to = tidy(email)
  const row = paperRow(job, q, kind, total, sharedBy(settingsOn(job, useStore.getState().settings)).name || useAccount.getState().me?.name || '')
  const had = fine(await db.from('papers').select('id').eq('firm_id', at.firm).eq('job_id', at.id).eq('paper_id', paperId(q)).eq('kind', kind).eq('customer_email', to).maybeSingle()) as { id: ID } | null
  const id = had?.id ?? (fine(await db.from('papers').insert({ ...row, firm_id: at.firm, job_id: at.id, paper_id: paperId(q), kind, customer_email: to }).select('id').single()) as { id: ID }).id
  // out of their sight while it is changed over, so that the figure and the PDF are never of two different ones
  if (had) fine(await db.from('papers').update({ ready: false }).eq('id', id))
  const { error } = await db.storage.from(FILES).upload(fileOf({ id, kind }), pdf, { upsert: true, contentType: 'application/pdf' })
  if (error) throw new Error(error.message)
  fine(await db.from('papers').update({ ...row, ready: true }).eq('id', id))
  await lookForPapers()
}

export async function takeBackPaper(x: PaperSent): Promise<void> {
  await db.storage.from(FILES).remove([fileOf(x)])
  fine(await db.from('papers').delete().eq('id', x.id))
  await lookForPapers()
}

export async function paperPdf(x: Pick<PaperSent, 'id' | 'kind'>): Promise<Blob> {
  const { data, error } = await db.storage.from(FILES).download(fileOf(x))
  if (error || !data) throw new Error('It could not be fetched just now. Try again when you have a better signal.')
  return new Blob([data], { type: 'application/pdf' })
}

/** Open one in the app to be read, by whoever it was sent to. */
export async function lookAt(x: PaperSent): Promise<void> {
  const show = showPdfSoon()
  const name = `${x.kind === 'invoice' ? 'Invoice' : 'Quote'} ${x.number}`.trim()
  show({ blob: await paperPdf(x), name: `${name.replace(/[^\w-]+/g, '-')}.pdf`, title: `${name} — ${x.title}` })
  await seePaper(x)
}
/** The quote that something on their build is on. */
export async function openPaper(o: { paper: ID; no: string }): Promise<void> {
  const it = () => usePapers.getState().list?.find((x) => x.kind === 'quote' && x.paper_id === o.paper && x.number === o.no)
  if (!it()) await lookForPapers()
  const x = it()
  if (!x) return useStore.getState().toast(`Quote ${o.no} is not in your account. Whoever sent it can put it there.`, 6000)
  await lookAt(x).catch((e: unknown) => useStore.getState().toast(e instanceof Error ? e.message : 'It could not be opened just now.', 6000))
}

/** The customer has it open. */
export async function seePaper(x: PaperSent): Promise<void> {
  if (x.seen_at) return
  await db.rpc('see_paper', { paper: x.id })
  await lookForPapers()
}
export async function answerPaper(x: PaperSent, said: 'yes' | 'no' | null): Promise<void> {
  fine(await db.rpc('answer_paper', { paper: x.id, said }))
  await lookForPapers()
}

/**
 * A customer has answered a quote in their own account. It is taken in once: what is said here after that stands.
 * Each of the firm's devices takes it in for itself, all in the same way, so that they are the same afterwards.
 */
async function answered(at: PaperAt, said: 'yes' | 'no' | null, when: string, by: string): Promise<void> {
  const { readPaper, sumOf, trade } = await import('../features/papers')
  const { toast } = useStore.getState()
  const got = await readPaper(at)
  if (!got || (said && (got.q.answered ?? '') >= when)) return
  const who = got.p.client.name.trim() || by
  const now = sumOf(got.p, got.q)
  const put = (fn: (q: Quote, job: Project) => void) =>
    putIn(
      at.job,
      (d) => {
        const q = papersOf(d).find((x) => paperId(x) === at.paper)
        if (q) fn(q, d)
      },
      (was) => stampOf(was, when),
      true,
    )
  if (!said) {
    const mine = got.q.answered && ['accepted', 'declined'].includes(quoteStep(got.q))
    await put((q, job) => {
      delete q.answered
      if (mine) setQuoteStep(job, q, 'sent', now, trade())
    })
    if (mine) toast(`${who} has taken back their answer to quote ${got.q.number}.`, 8000)
    return
  }
  const to = said === 'yes' ? 'accepted' : 'declined'
  const already = quoteStep(got.q) === to
  await put((q, job) => {
    q.answered = when
    if (!already) setQuoteStep(job, q, to, now, trade(), when.slice(0, 10))
  })
  if (!already) toast(`${who} ${said === 'yes' ? 'has accepted' : 'has said no to'} quote ${got.q.number}.`, 8000)
}

/**
 * Look again. For an electrician, an answer that has come in is put on the quote it is to — once: if they
 * then say otherwise themselves, that stands. And what has been paid since is said on the customer's.
 */
export async function lookForPapers(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  if (me.role !== 'customer' && !me.firm) return
  const q = db.from('papers').select('*').order('sent_at', { ascending: false }).limit(1000)
  const { data, error } = await (me.role === 'customer' ? q.eq('customer_email', tidy(me.email)) : q.eq('firm_id', me.firm!.id))
  if (error) return console.warn('Quotes and invoices could not be looked for:', error.message)
  const list = data as PaperSent[]
  usePapers.setState({ list })
  // with no membership running nothing here can be changed, by this or by anybody
  if (me.role === 'customer' || !me.may) return
  for (const x of list) {
    const m = useStore.getState().index.find((y) => (y.from?.id ?? y.id) === x.job_id)
    const line = m?.papers?.find((y) => y.id === x.paper_id)
    if (!m || !line) continue
    const at = { job: m.id, paper: x.paper_id, kind: x.kind }
    if (x.kind === 'quote' && x.answer && x.answered_at && (line.answered ?? '') < x.answered_at) await answered(at, x.answer, x.answered_at, x.customer_email)
    // they took it back, and nobody else they were sent it has answered
    else if (x.kind === 'quote' && !x.answer && line.answered && !list.some((y) => y.job_id === x.job_id && y.paper_id === x.paper_id && y.answer)) await answered(at, null, '', x.customer_email)
    const inv = x.kind === 'invoice' ? line.invoice : undefined
    if (!inv) continue
    const got = Math.round((inv.paid ?? 0) * 100)
    const all = Math.round((inv.total ?? line.total) * 100)
    // one from when only what was left to pay was sent: the whole of it is said now, with what has been paid
    const left = !x.paid_pence && got > 0 && x.total_pence === all - got
    if ((inv.step === 'paid') !== x.paid || got !== (x.paid_pence ?? 0)) await db.from('papers').update({ paid: inv.step === 'paid', paid_pence: got, ...(left ? { total_pence: all } : {}) }).eq('id', x.id)
  }
}

/** What of this one is in anybody's account. */
export const sentFor = (list: PaperSent[] | undefined, job: Project, paper: ID, kind: PaperKind): PaperSent[] => (list ?? []).filter((x) => x.job_id === (job.from?.id ?? job.id) && x.paper_id === paper && x.kind === kind)
