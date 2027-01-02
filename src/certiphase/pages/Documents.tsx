// What goes to a customer on paper: the quotes and the invoices there are, and making a new one. None of them needs a build in
// EProject, and a quote needs no job either. An invoice or a report for work that is not in here yet puts the job in as it goes.

import { BriefcaseBusiness, CheckCheck, ChevronRight, FileCheck, FileText, type LucideIcon, Plus, ReceiptText } from 'lucide-react'
import { type ReactNode, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { billNow } from '../data/doing'
import { add, set, theHost, useCp, useHas, useRow, useRows } from '../data/store'
import { bitsOf } from '../model/archive'
import { isHourly } from '../model/charge'
import { invoicesAt, lateSaid } from '../model/invoice'
import { byNewest, called, clientOf, isDone, jobMatches, matches } from '../model/jobs'
import { penceSaid } from '../model/money'
import { quoteSaid, quotesOf, quotesOn, quoteSum, quoteTitle } from '../model/quote'
import type { Day, ID, Job } from '../model/types'
import type { Unpaid } from '../model/unpaid'
import { daysBetween, dated } from '../model/when'
import { useWidth } from '../ui/brand'
import { Btn, Card, Empty, Head, Item, Note, oneOf, Pill, Pounds, Search, Seg, Sheet, useDay, useSome } from '../ui/kit'
import { useUnpaid } from '../ui/income'
import { JobRow } from '../ui/jobbits'
import { close, open, say, turn, useNav } from '../ui/nav'
import { usePaying } from '../ui/owing'
import { InvoiceSheet } from './Charges'
import { DoneJob, InvoicePaper, ReportSheet } from './later'
import { QuoteForm, QuotePaper } from './Quote'

interface Doc {
  key: string
  kind: 'quote' | 'invoice'
  number: string
  on: Day
  who: string
  what: string
  pence: number
  is: { name: string; look?: 'good' | 'warn' | 'bad' | 'info' | 'line' }
  /** What it is found by. */
  says: string
  press: () => void
}
const KIND = { quote: 'Quote', invoice: 'Invoice' }
const NEEDS = 'Quotes can be made here once your account system has been updated. Press More, then Settings, to see how.'

/** All the quotes and the invoices there are, the newest first. `client`: only theirs. */
function useDocs(client?: ID): Doc[] {
  const all = useCp((s) => s.all)
  const { days } = usePaying()
  const day = useDay()
  return useMemo(() => {
    const quotes = quotesOf(all, client).map((q): Doc => {
      const who = all.clients[q.client_id ?? '']?.name ?? ''
      return { key: q.id, kind: 'quote', number: q.number, on: q.made_on, who, what: quoteTitle(q), pence: quoteSum(q).total, is: quoteSaid(q, day), says: `${q.number} ${who} ${q.title} ${q.about}`, press: () => open(<QuotePaper id={q.id} />) }
    })
    const jobs = Object.values(all.jobs).filter((j) => (!client || j.client_id === client) && (all.money[j.id]?.invoiced_on || bitsOf(all).charges.has(j.id)))
    const invoices = jobs.flatMap((j) => invoicesAt(all, j.id, days).map((x): Doc => {
      const c = clientOf(j, all.clients)
      const late = daysBetween(x.due, day)
      return {
        key: x.charge ?? j.id, kind: 'invoice', number: x.number, on: x.on, who: c?.name ?? '', what: called(j, c), pence: x.total,
        is: x.settled ? { name: 'Paid', look: 'good' } : x.paid > 0 ? { name: 'Part paid', look: late > 0 ? 'bad' : 'warn' } : { name: lateSaid(late), look: late > 0 ? 'bad' : 'info' },
        says: `${x.number} ${j.number} ${c?.name ?? ''} ${called(j, c)}`, press: () => open(<InvoicePaper job={j.id} charge={x.charge} />),
      }
    }))
    return [...quotes, ...invoices].sort((a, b) => (a.on === b.on ? (a.number < b.number ? 1 : -1) : a.on < b.on ? 1 : -1))
  }, [all, client, days, day])
}

const TABS = ['all', 'quotes', 'invoices'] as const
export function DocumentsPage() {
  const at = useNav((s) => s.at)
  const has = useHas('quotes')
  const which = oneOf(at.tab, TABS)
  const docs = useDocs()
  // one of them by itself, where something leads to it
  const one = useCp((s) => (at.id ? s.all.quotes[at.id]?.id : undefined))
  useEffect(() => {
    if (!one) return
    turn({ id: undefined })
    open(<QuotePaper id={one} />)
  }, [one])
  const [typed, setTyped] = useState('')
  const find = useDeferredValue(typed)
  const [ref, w] = useWidth<HTMLDivElement>()
  const list = docs.filter((d) => (which === 'all' || (which === 'quotes' ? d.kind === 'quote' : d.kind === 'invoice')) && matches(find, d.says))
  const n = (kind: Doc['kind']) => docs.filter((d) => d.kind === kind).length
  return (
    <div className="cp-page" ref={ref}>
      <Head title="Quotes and invoices">
        <Btn as="lead" onClick={() => open(<NewDocument />)}><Plus size={17} />New document</Btn>
      </Head>
      <Seg full label="Which" value={which} set={(tab) => turn({ tab: tab === 'all' ? undefined : tab })} options={[['all', 'All'], ['quotes', <>Quotes <N n={n('quote')} /></>], ['invoices', <>Invoices <N n={n('invoice')} /></>]]} />
      <div style={{ maxWidth: 460 }}><Search value={typed} set={setTyped} placeholder="Search by number, client or job" /></div>
      {which === 'quotes' && !has && <Note as="info">{NEEDS}</Note>}
      <Card className="none">
        {list.length ? <Docs list={list} wide={w > 760} /> : (
          <Empty icon={<FileText />} title={find ? 'Nothing found' : which === 'quotes' ? 'No quotes yet' : which === 'invoices' ? 'No invoices yet' : 'No quotes or invoices yet'} more={!find && <Btn onClick={() => open(<NewDocument />)}>New document</Btn>}>
            {!find && 'A quote needs only a client. An invoice can be for a job that is here, or for work that is not in the app yet.'}
          </Empty>
        )}
      </Card>
    </div>
  )
}
const N = ({ n }: { n: number }) => (n ? <span className="cp-3 cp-num">{n}</span> : null)

function Docs({ list, wide, most = 40, own }: { list: Doc[]; wide?: boolean; most?: number; /** On the client's own page, where who they are for need not be said. */ own?: boolean }) {
  const [shown, more] = useSome(list, most)
  return (
    <>
      {wide ? (
        <div className="cp-table-wrap">
          <table className="cp-table">
            <thead><tr><th>Number</th><th>Client</th><th>What it is for</th><th>Date</th><th>Status</th><th className="n">Total</th></tr></thead>
            <tbody>
              {shown.map((d) => (
                <tr key={d.key} className="press" onClick={d.press}>
                  <th><button type="button" className="cp-num" onClick={(e) => (e.stopPropagation(), d.press())}>{d.number || '…'}</button><span className="cp-3 cp-sm cp-plain" style={{ display: 'block' }}>{KIND[d.kind]}</span></th>
                  <td className="cut"><span className="cp-cut2">{d.who || '–'}</span></td>
                  <td className="cut"><span className="cp-cut2">{d.what}</span></td>
                  <td className="cp-2">{dated(d.on)}</td>
                  <td><Pill look={d.is.look}>{d.is.name}</Pill></td>
                  <td className="n">{penceSaid(d.pence)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cp-list">
          {shown.map((d) => (
            <Item key={d.key} press={d.press}>
              <span className="cp-grow">
                <span className="cp-row tight wrap"><span className="cp-2 cp-sm cp-num">{KIND[d.kind]} {d.number}</span><Pill look={d.is.look}>{d.is.name}</Pill></span>
                <span className="cp-b cp-cut2">{d.what}</span>
                <span className="cp-2 cp-sm">{[!own && d.who, dated(d.on)].filter(Boolean).join(' · ')}</span>
              </span>
              <b className="cp-b cp-num">{penceSaid(d.pence)}</b>
            </Item>
          ))}
        </div>
      )}
      {more}
    </>
  )
}
/** On a client's page: what has been quoted and invoiced to them, and a new one for them. */
export function DocsFor({ client }: { client: ID }) {
  const list = useDocs(client)
  return (
    <Card className="none" title="Quotes and invoices" more={<Btn small onClick={() => open(<NewDocument client={client} />)}><Plus size={16} />New</Btn>}>
      {list.length ? <Docs list={list} most={6} own /> : <Empty title="None yet">Quotes, invoices and job reports can be made from here.</Empty>}
    </Card>
  )
}
/** On a job: the prices that have been given for it. */
export function QuotesFor({ job }: { job: Job }) {
  const has = useHas('quotes')
  const all = useCp((s) => s.all)
  const day = useDay()
  const list = quotesOn(all, job.id)
  if (!has || (!list.length && isDone(job))) return null
  return (
    <Card className={list.length ? 'none' : undefined} title="Quotes" more={<Btn small onClick={() => open(<QuoteForm job={job} />)}><Plus size={16} />New quote</Btn>}>
      {list.length ? (
        <div className="cp-list">
          {list.map((q) => (
            <Item key={q.id} press={() => open(<QuotePaper id={q.id} />)}>
              <span className="cp-grow"><span className="cp-row tight wrap"><span className="cp-b cp-num">{q.number}</span><Pill look={quoteSaid(q, day).look}>{quoteSaid(q, day).name}</Pill></span><span className="cp-2 cp-sm">{dated(q.made_on)}</span></span>
              <b className="cp-b cp-num">{penceSaid(quoteSum(q).total)}</b>
            </Item>
          ))}
        </div>
      ) : <p className="cp-3">No quotes have been made for this job.</p>}
    </Card>
  )
}

// ── a new one ──

/** What is to be made. */
export function NewDocument({ client }: { client?: ID }) {
  const has = useHas('quotes')
  const to = (node: ReactNode) => (close(), open(node))
  const things: [string, string, LucideIcon, () => void, boolean?][] = [
    ['Quote', 'A price for a customer. Once they accept it, it becomes a job.', FileText, () => to(<QuoteForm client={client} />), !has],
    ['Invoice', 'For a job that is here, or for work that is not in the app yet.', ReceiptText, () => to(<DocumentFor what="invoice" client={client} />)],
    ['Job report', 'What was done, with the photos and certificates, as a PDF for the customer.', FileCheck, () => to(<DocumentFor what="report" client={client} />)],
  ]
  return (
    <Sheet mid title="New document">
      <div className="cp-list cp-menu" style={{ margin: '-8px -18px' }}>
        {things.map(([name, about, Icon, act, off]) => (
          <Item key={name} press={off ? undefined : act}>
            <Icon size={18} strokeWidth={1.8} />
            <span className={off ? 'cp-grow cp-3' : 'cp-grow'}>
              <span className="cp-b">{name}</span>
              <span className="cp-2 cp-sm" style={{ display: 'block' }}>{off ? NEEDS : about}</span>
            </span>
          </Item>
        ))}
      </div>
    </Sheet>
  )
}
/** The invoice of a job: the one that it has, or a new one for all that is still to be charged. One with no price on it is asked for it first. */
function invoiceFor(job: Job): void {
  const m = useCp.getState().all.money[job.id]
  if (isHourly(m)) return open(<InvoiceSheet job={job.id} />)
  if (m?.invoiced_on) return open(<InvoicePaper job={job.id} />)
  const bill = billNow(job.id)
  if (!bill) return open(<PriceFirst job={job.id} />)
  open(<InvoicePaper job={job.id} />)
  say(`${job.number} marked as invoiced`, { name: 'Undo', act: () => (close(), bill.back()) })
}
function PriceFirst({ job }: { job: ID }) {
  const j = useRow('jobs', job)
  const [pence, setPence] = useState<number | null>(null)
  const save = () => {
    const { all } = useCp.getState()
    if (!pence || !j) return
    const had = all.money[job]
    if (had) set('money', job, { quote_pence: pence })
    else add('money', { id: job, quote_pence: pence })
    const bill = billNow(job)
    close()
    if (!bill) return
    open(<InvoicePaper job={job} />)
    say(`${j.number} marked as invoiced`, { name: 'Undo', act: () => (close(), bill.back(), set('money', job, { quote_pence: had?.quote_pence ?? null })) })
  }
  return (
    <Sheet mid title={`Invoice for ${j?.number ?? 'this job'}`} form={save} foot={<Btn as="lead" big disabled={!pence} onClick={save}>Create invoice</Btn>}>
      <p className="cp-2">No price has been entered for this job yet.</p>
      <Pounds label="Price" value={pence} set={setPence} autoFocus hint="Excluding VAT. To charge by the hour instead, change the pricing under Financials on the job." />
    </Sheet>
  )
}
/** What there is on a job to invoice now, leaving out what has been already. */
const toBill = (x?: Unpaid) => {
  const pence = (x?.in.ready ?? 0) + (x?.in.going ?? 0)
  return [x?.in.going !== undefined && x.in.ready === undefined ? 'Not finished yet' : 'Completed', pence ? `${penceSaid(pence)} to invoice` : 'no price yet'].join(', ')
}
/** Which job an invoice or a report is for, or that it is for one that is not in here. */
function DocumentFor({ what, client }: { what: 'invoice' | 'report'; client?: ID }) {
  const all = useCp((s) => s.all)
  const jobs = useRows('jobs')
  const unpaid = useUnpaid()
  const [typed, setTyped] = useState('')
  const find = useDeferredValue(typed)
  const bill = what === 'invoice'
  const list = useMemo(() => {
    const some = jobs.filter((j) => j.status !== 'cancelled' && (!client || j.client_id === client) && jobMatches(find, j, clientOf(j, all.clients)))
    if (find) return some.sort(byNewest)
    if (!bill) return some.filter((j) => isDone(j) || j.status === 'unfinished' || j.status === 'going').sort((a, b) => ((a.finished_at ?? a.created_at) < (b.finished_at ?? b.created_at) ? 1 : -1))
    const ready = [...unpaid.values()].filter((x) => x.in.ready !== undefined || x.in.going !== undefined).map((x) => x.job)
    return some.filter((j) => ready.includes(j.id)).sort((a, b) => ready.indexOf(a.id) - ready.indexOf(b.id))
  }, [all, jobs, client, find, bill, unpaid])
  const [shown, more] = useSome(list, 12)
  const pick = (j: Job) => {
    close()
    if (bill) invoiceFor(j)
    else open(<ReportSheet job={j} />)
  }
  return (
    <Sheet title={bill ? 'New invoice' : 'New job report'}>
      <button type="button" className="cp-chosen cp-pickone" onClick={() => (close(), open(<DoneJob client={client} then={what} />))}>
        <CheckCheck size={20} />
        <span className="cp-grow">
          <span className="cp-b">Work that is not in the app yet</span>
          <span className="cp-2 cp-sm" style={{ display: 'block' }}>Say what was done and who for. It gets a job number and is filed as completed.</span>
        </span>
        <ChevronRight size={18} className="cp-3" />
      </button>
      <div>
        <h3 className="cp-part" style={{ marginBottom: 10 }}>Or a job that is here</h3>
        <Search value={typed} set={setTyped} placeholder="Search by job number, client or address" />
      </div>
      {list.length ? (
        <div className="cp-card none">
          <div className="cp-list">
            {shown.map((j) => <JobRow key={j.id} job={j} when={false} theirs={!!client} press={() => pick(j)} more={<></>} under={bill && !find && <span className="cp-sm cp-2" style={{ display: 'block' }}>{toBill(unpaid.get(j.id))}</span>} />)}
          </div>
          {more}
        </div>
      ) : <Empty icon={<BriefcaseBusiness />} title={find ? 'No jobs found' : bill ? 'No jobs are waiting to be invoiced' : 'No jobs to report on'}>{!find && 'Search to find any other job.'}</Empty>}
      {theHost().eproject && !find && <p className="cp-hint">What has been quoted or invoiced in EProject is on the Financials of its job.</p>}
    </Sheet>
  )
}
