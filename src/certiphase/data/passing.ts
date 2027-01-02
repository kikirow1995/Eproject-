// What is agreed and invoiced in EProject, written down by itself on the job here that the build is: the price that was accepted, and the number, the
// amount, the VAT and the days of the invoice that was sent. Only where there is no doubt of it, which passes() in model/there.ts says, and only once for
// each: whatever is changed here by hand afterwards stays as it is. It is done on the creator's own devices, whoever it was that made them, as
// nobody else is told there how all of them stand. What is made here needs nothing written down there: it is in the list of documents.

import { papersFor, papersWith, passes, onlyJob, type Told } from '../model/there'
import type { Job } from '../model/types'
import { dueAfter, invoiceIt, moved, usualReverse } from './doing'
import { add, listOf, set, theHost, useCp, wake } from './store'

/** The price that was agreed there is the price here. */
export function recordPrice(job: Job, t: Told): void {
  const m = useCp.getState().all.money[job.id]
  const row = { quote_pence: t.net, papers: papersWith(m, t) }
  if (m) set('money', job.id, row)
  else add('money', { id: job.id, ...row })
}
/** And the invoice there is its invoice here, for a job at an agreed price. What comes back undoes it. */
export function recordInvoice(job: Job, t: Told): () => void {
  const { all, full } = useCp.getState()
  const m = all.money[job.id]
  const number = t.number.slice(0, 60) || job.number
  return invoiceIt(job.id, {
    invoice_number: number, invoiced_on: t.on, invoice_pence: t.net, ...(full ? { vat_pence: t.vat } : {}),
    due_on: t.due ?? moved(m?.invoiced_on, m?.due_on, t.on).due_on ?? dueAfter(job.id, t.on), ...usualReverse(t.vat), ...(t.papers ? { papers: papersWith(m, t, number) } : {}),
  })
}

/** Long enough ago that another device may have said something since. */
const STALE = 60_000
let going = false
let again = false
/** Go through the builds for what has been accepted or sent and is not on the job here. How many were written down; nothing, where the account has to be heard from first. */
export async function passOver(): Promise<number | undefined> {
  const { me, phase, online, heard, has } = useCp.getState()
  const there = theHost()?.eproject
  if (!me.boss || phase !== 'ready' || !online || !has.includes('invoices') || !there?.papers) return 0
  // nothing is written down from what may have been changed since on another device. It is gone through once the account has been heard from
  if (!heard || Date.now() - heard > STALE) {
    wake()
    return undefined
  }
  if (going) {
    again = true
    return 0
  }
  going = true
  let n = 0
  try {
    for (const d of there.jobs()) {
      if (d.sample || !d.has?.paper) continue
      const look = () => {
        const { all, me: now } = useCp.getState()
        return now.id === me.id ? onlyJob(d.id, listOf(all, 'jobs')) : undefined
      }
      const job = look()
      const m = job && useCp.getState().all.money[job.id]
      if (!job || m?.basis === 'hourly' || m?.paid_on) continue
      const papers = await there.papers(d.id)
      // the price first: what there is to say of the invoice may be different with it there
      for (const key of ['agreed', 'invoiced']) {
        const is = look()
        const { all, full } = useCp.getState()
        const t = is && papersFor(full ? papers : papers.map((x) => ({ ...x, vat: 0 })), is, all).find((x) => x.key === key && passes(x, all.money[is.id]))
        if (!is || !t) continue
        if (key === 'agreed') recordPrice(is, t)
        else recordInvoice(is, t)
        n++
      }
    }
  } finally {
    going = false
  }
  if (again) {
    again = false
    return n + ((await passOver()) ?? 0)
  }
  return n
}
