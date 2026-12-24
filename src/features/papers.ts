// What can be done with a quote or an invoice from anywhere in the app: looked at, sent, gone to, changed.
// It may belong to the job that is open, or to one that is not.

import { create } from 'zustand'
import { buildOf } from '../model/backup'
import { settingsOn } from '../model/company'
import { dropPaper, paperId, papersOf, quoteStep, setQuoteStep, type PaperKind } from '../model/papers'
import { fmtDate } from '../model/progress'
import { addDays, money, priceUp, tradeOf } from '../model/quote'
import { migrate, useStore, wayBack } from '../model/store'
import type { ID, Project, Quote, Trade } from '../model/types'
import { twice } from '../ui/lazy'
import { showPdf } from '../ui/pdf'

export interface PaperAt {
  job: ID
  paper: ID
  kind: PaperKind
}
const st = () => useStore.getState()
const openId = () => (st().own ?? st().project)?.id

export async function readPaper(at: Pick<PaperAt, 'job' | 'paper'>): Promise<{ p: Project; q: Quote } | undefined> {
  const raw = await buildOf(at.job)
  const p = raw && (openId() === at.job ? raw : migrate(raw))
  const q = p && papersOf(p).find((x) => paperId(x) === at.paper)
  return p && q ? { p, q } : undefined
}

export const paperNo = (q: Quote, kind: PaperKind) => (kind === 'invoice' ? (q.invoice?.number ?? '') : q.number)
export const totalOf = (p: Project, q: Quote) => priceUp(p, q, tradeOf(st().settings).prices).total

/** The PDF of it, as it would be sent now. */
export async function makePaper(p: Project, q: Quote, kind: PaperKind): Promise<{ blob: Blob; name: string } | undefined> {
  try {
    const m = await twice(() => import('../print/quotePdf'))
    const doc = await m.buildQuotePdf(p, q, settingsOn(p, st().settings), kind)
    return { blob: doc.output('blob'), name: m.quoteFile(p, q, kind) }
  } catch (e) {
    console.error(e)
    st().toast('The PDF could not be made. Please try again.')
    return undefined
  }
}

/** What it is called, and the few words that go with it. */
export function coverOf(p: Project, q: Quote, kind: PaperKind): { title: string; text: string } {
  const company = settingsOn(p, st().settings).company.name.trim()
  const total = totalOf(p, q)
  const what = q.title?.trim() || p.name
  const hello = p.client.name.trim() ? `Hello ${p.client.name.trim()},\n\n` : ''
  const end = company ? `\n\n${company}` : ''
  const inv = kind === 'invoice' ? q.invoice : undefined
  if (inv) {
    const left = Math.round((total - (inv.paid ?? 0)) * 100) / 100
    return { title: `Invoice ${inv.number} — ${what}`, text: `${hello}Here is invoice ${inv.number} for ${what}. ${left > 0 ? `${money(left)} to pay by ${fmtDate(addDays(inv.date, inv.dueDays))}.` : 'It is paid in full, thank you.'}${end}` }
  }
  return { title: `Quote ${q.number} — ${what}`, text: `${hello}Here is quote ${q.number} for ${what}: ${money(total)}. It stands until ${fmtDate(addDays(q.date, q.validDays))}.${end}` }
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

export async function lookAtPaper(at: PaperAt): Promise<void> {
  const got = await readPaper(at)
  if (!got) return st().toast('That one could not be found.')
  const file = await makePaper(got.p, got.q, at.kind)
  if (file) showPdf({ ...file, ...coverOf(got.p, got.q, at.kind), send: () => sendPaper(at), sendLabel: at.kind === 'invoice' ? 'Send the invoice' : 'Send the quote' })
}

/** Go to where it is written, with a way straight back to here. */
export async function openPaper(at: PaperAt): Promise<void> {
  const from = wayBack(st())
  if (openId() !== at.job) await st().openProject(at.job)
  if (openId() === at.job) st().setUi({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: at.kind, paperId: at.paper, from })
}

/** Delete one, with a way to have it back. */
export async function deletePaper(at: PaperAt): Promise<void> {
  const got = await readPaper(at)
  if (!got) return
  const whole = at.kind === 'quote' || got.q.direct
  const what = `${at.kind === 'invoice' ? 'Invoice' : 'Quote'} ${paperNo(got.q, at.kind)}`.trim()
  const was = JSON.stringify(got.q)
  const drop = (q: Quote, d: Project) => {
    if (whole) dropPaper(d, at.paper)
    else delete q.invoice
  }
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
  st().toastWith(`${what} deleted`, {
    label: 'Undo',
    run: () =>
      void (async () => {
        const back = JSON.parse(was) as Quote
        const put = (d: Project) => {
          if (d.quote && paperId(d.quote) === at.paper) d.quote = back
          else if (d.quotes?.some((q) => paperId(q) === at.paper)) d.quotes = d.quotes.map((q) => (paperId(q) === at.paper ? back : q))
          else if (d.quote) (d.quotes ??= []).push(back)
          else d.quote = back
        }
        if (openId() === at.job) st().mutate(put)
        else await st().changeOther(at.job, put)
      })(),
  })
}

/** A customer has answered a quote in their own account. It is taken in once: what is said here after that stands. */
export async function answered(at: PaperAt, said: 'yes' | 'no' | null, when: string, by: string): Promise<void> {
  const got = await readPaper(at)
  if (!got) return
  const who = got.p.client.name.trim() || by
  if (!said) {
    const mine = got.q.answered && ['accepted', 'declined'].includes(quoteStep(got.q))
    await changePaper(at, (q, job) => {
      delete q.answered
      if (mine) setQuoteStep(job, q, 'sent', totalOf(got.p, got.q))
    })
    if (mine) st().toast(`${who} has taken back their answer to quote ${got.q.number}.`, 8000)
    return
  }
  if ((got.q.answered ?? '') >= when) return
  const day = when.slice(0, 10)
  const total = totalOf(got.p, got.q)
  const to = said === 'yes' ? 'accepted' : 'declined'
  const already = quoteStep(got.q) === to
  if (!(await changePaper(at, (q, job) => {
    q.answered = when
    if (!already) setQuoteStep(job, q, to, total, day)
  }))) return
  if (!already) st().toast(`${who} ${said === 'yes' ? 'has accepted' : 'has said no to'} quote ${got.q.number}.`, 8000)
}

/** The one being sent: its sheet opens over whatever is on the screen. */
export const useSending = create<{ at?: PaperAt }>(() => ({}))
export const sendPaper = (at: PaperAt): void => useSending.setState({ at })
export const doneSending = (): void => useSending.setState({ at: undefined })
