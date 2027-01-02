// Every document there is, from both halves of the app, each in its own section and all of them found by the number of their job; and making a
// new one. None needs a build in EProject, and a quote needs no job either: it is given the number that its job will have. An invoice or a report
// for work that is not in here yet puts the job in as it goes.

import { BriefcaseBusiness, CheckCheck, ChevronRight, Download, DraftingCompass, Eye, FileCheck, FileText, FolderDown, type LucideIcon, Plus, ReceiptText, Send, Trash2 } from 'lucide-react'
import { type ReactNode, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { billNow } from '../data/doing'
import { fileOf } from '../data/documents'
import { canShare, handOver, PDF } from '../data/files'
import { add, del, listOf, set, theHost, useCp, useHas, useMe, useRow, useRows } from '../data/store'
import { isHourly } from '../model/charge'
import { countOf, type DocKind, docMatches, type Listed, nameOf as docName, sectionOf, SECTIONS, theOne } from '../model/documents'
import { byNewest, called, clientOf, isDone, jobMatches, sameNumber } from '../model/jobs'
import { penceSaid } from '../model/money'
import { quoteSaid, quotesOn, quoteSum } from '../model/quote'
import { nameOf as projectName } from '../model/there'
import type { ID, Job } from '../model/types'
import type { Unpaid } from '../model/unpaid'
import { dated, full } from '../model/when'
import { useWidth } from '../ui/brand'
import { useDocs } from '../ui/docs'
import { Btn, Card, Empty, firstName, Head, Item, Note, oneOf, Pill, Pounds, Search, Seg, Sheet, StatusPill, useDay, useSome } from '../ui/kit'
import { useUnpaid } from '../ui/income'
import { Dotted, JobNo, JobRow } from '../ui/jobbits'
import { useDrawn } from '../ui/linked'
import { close, go, leaveFor, oops, open, say, turn, useNav } from '../ui/nav'
import { canRead } from '../ui/Pdf'
import { readPdf } from '../ui/photos'
import { openThere } from '../ui/ways'
import { CertForm } from './CertForm'
import { InvoiceSheet } from './Charges'
import { DoneJob, InvoicePaper, ReportSheet, SaveDocs } from './later'
import { QuoteForm, QuotePaper } from './Quote'

/** What the creator is called. */
const boss = () => firstName(listOf(useCp.getState().all, 'staff').find((s) => s.boss)) || 'the creator'
const NEEDS = 'Quotes can be made here once your account system has been updated. Press More, then Settings, to see how.'
const LINE: Record<DocKind, string> = {
  quote: 'A quote needs only a client. It is given a job number, which the job keeps once it has been accepted.', invoice: 'An invoice can be for a job that is here, or for work that is not in the app yet.',
  certificate: 'Certificates with a document are listed here as soon as they have been added to a job or issued.', report: 'A job report is kept here each time that one is sent or saved.',
  drawing: 'Drawings that are uploaded to a job are listed here.', other: 'Anything else that is uploaded to a job is listed here.',
}
/** Open one: a quote or an invoice that was made here to be worked on, and anything else to be looked at and sent. */
function see(d: Listed): void {
  if (d.from === 'certiphase' && d.kind === 'quote') open(<QuotePaper id={d.id} />)
  else if (d.from === 'certiphase' && d.kind === 'invoice' && d.job) open(<InvoicePaper job={d.job} charge={d.id === d.job ? undefined : d.id} />)
  else open(<DocSheet d={d} />)
}
/** Which half it was made in, where somebody has both. */
const madeIn = (d: Listed): string => (!theHost().eproject ? '' : d.also ? 'In both apps' : d.from === 'eproject' ? 'Made in EProject' : '')

const TABS = ['all', ...SECTIONS.map((x) => x.kind)] as const
/** What the two that were here before the rest went by, in a link that was kept. */
const WAS: Record<string, DocKind> = { quotes: 'quote', invoices: 'invoice' }
export function DocumentsPage() {
  const at = useNav((s) => s.at)
  const me = useMe()
  const has = useHas('quotes')
  const which = oneOf(WAS[at.tab ?? ''] ?? at.tab, TABS)
  const docs = useDocs()
  useEffect(() => theHost().eproject?.look?.(), [])
  // one of them by itself, where something leads to it
  const one = at.id ? docs.find((d) => d.key === at.id || (d.kind === 'quote' && d.id === at.id) || d.also?.key === at.id) : undefined
  useEffect(() => {
    if (!one) return
    turn({ id: undefined })
    see(one)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each, however often the list is made again
  }, [one?.key])
  const [typed, setTyped] = useState('')
  const find = useDeferredValue(typed)
  const [ref, w] = useWidth<HTMLDivElement>()
  const found = useMemo(() => docs.filter((d) => docMatches(find, d)), [docs, find])
  const list = which === 'all' ? found : found.filter((d) => d.kind === which)
  const n = useMemo(() => countOf(found), [found])
  const section = which === 'all' ? undefined : sectionOf(which)
  return (
    <div className="cp-page" ref={ref}>
      <Head title="Documents">
        {docs.length > 0 && <Btn onClick={() => open(<SaveDocs />)}><FolderDown size={16} /><span className="cp-wide-only">Save to Files</span><span className="cp-phone-only">Save</span></Btn>}
        <Btn as="lead" onClick={() => open(<NewDocument />)}><Plus size={17} />New document</Btn>
      </Head>
      <div style={{ maxWidth: 460 }}><Search value={typed} set={setTyped} placeholder="Job number, document number or client" /></div>
      <Seg full label="Which documents" value={which} set={(tab) => turn({ tab: tab === 'all' ? undefined : tab })} options={[['all', 'All'], ...SECTIONS.map((x): [string, ReactNode] => [x.kind, <>{x.name} <N n={n[x.kind]} /></>])]} />
      {which === 'quote' && !has && me.boss && <Note as="info">{NEEDS}</Note>}
      <JobFound typed={find} />
      <Card className="none">
        {list.length ? <Docs list={list} wide={w > 760} /> : (
          <Empty icon={<FileText />} title={find ? 'Nothing found' : section ? `No ${section.name.toLowerCase()} yet` : 'No documents yet'} more={!find && (!section || section.kind === 'quote' || section.kind === 'invoice' || section.kind === 'report') && <Btn onClick={() => open(<NewDocument />)}>New document</Btn>}>
            {find ? (section && found.length > 0 ? `There ${found.length === 1 ? 'is 1' : `are ${found.length}`} in the other sections. Press All to see ${found.length === 1 ? 'it' : 'them'}.` : undefined) : section ? LINE[section.kind] : 'Quotes, invoices, certificates, reports and drawings are all kept here, each in its own section and under the number of its job.'}
          </Empty>
        )}
      </Card>
      {theHost().eproject && !find && docs.length > 0 && <p className="cp-hint">What is made in EProject is listed here as well, and what is made here is listed there.</p>}
    </div>
  )
}
const N = ({ n }: { n: number }) => (n ? <span className="cp-3 cp-num">{n}</span> : null)

/** The job or the build whose number has been typed, over what has been made for it. */
function JobFound({ typed }: { typed: string }) {
  const jobs = useRows('jobs')
  const clients = useCp((s) => s.all.clients)
  const drawn = useDrawn()
  const job = typed.trim() ? jobs.find((j) => sameNumber(j.number, typed)) : undefined
  const build = typed.trim() ? drawn.find((d) => (job?.eproject ? d.id === job.eproject : sameNumber(d.ref, typed))) : undefined
  if (!job && !build) return null
  const c = job && clientOf(job, clients)
  return (
    <div className="cp-chosen">
      <div className="cp-grow">
        <div className="cp-row tight wrap"><JobNo no={job?.number ?? build!.ref} />{job && <StatusPill status={job.status} />}</div>
        <div className="cp-b cp-cut2" style={{ marginTop: 4 }}>{job ? called(job, c) : projectName(build!)}</div>
        <div className="cp-2 cp-sm">{c?.name ?? build?.client}</div>
      </div>
      <div className="cp-btns">
        {job && <Btn small onClick={() => go('job', { id: job.id })}>Open job</Btn>}
        {build && <Btn small icon="Open in EProject" onClick={() => openThere(build.id)}><DraftingCompass size={16} /></Btn>}
      </div>
    </div>
  )
}

function Docs({ list, wide, most = 40, own }: { list: Listed[]; wide?: boolean; most?: number; /** On the client's own page, where who they are for need not be said. */ own?: boolean }) {
  const [shown, more] = useSome(list, most)
  return (
    <>
      {wide ? (
        <div className="cp-table-wrap">
          <table className="cp-table">
            <thead><tr><th>Document</th><th>Job number</th><th>Client</th><th>What it is for</th><th>Date</th><th>Status</th><th className="n">Total</th></tr></thead>
            <tbody>
              {shown.map((d) => (
                <tr key={d.key} className="press" onClick={() => see(d)}>
                  <th><button type="button" className="cp-num" onClick={(e) => (e.stopPropagation(), see(d))}>{d.number || docName(d)}</button><span className="cp-3 cp-sm cp-plain" style={{ display: 'block' }}>{[d.number && (d.sort || sectionOf(d.kind).one), madeIn(d)].filter(Boolean).join(' · ')}</span></th>
                  <td className="cp-num cp-one">{d.job_no || '–'}</td>
                  <td className="cut"><span className="cp-cut2">{d.who || '–'}</span></td>
                  <td className="cut"><span className="cp-cut2">{d.title}</span></td>
                  <td className="cp-2">{d.on ? dated(d.on) : '–'}</td>
                  <td>{d.is ? <Pill look={d.is.look}>{d.is.name}</Pill> : '–'}</td>
                  <td className="n">{d.pence === undefined ? '' : penceSaid(d.pence)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cp-list">
          {shown.map((d) => (
            <Item key={d.key} press={() => see(d)}>
              <span className="cp-grow">
                <span className="cp-row tight wrap"><span className="cp-2 cp-sm cp-num">{docName(d)}</span>{d.is && <Pill look={d.is.look}>{d.is.name}</Pill>}</span>
                <span className="cp-b cp-cut2">{d.title}</span>
                <span className="cp-2 cp-sm"><Dotted of={[d.job_no && `Job ${d.job_no}`, !own && d.who, d.on && dated(d.on), madeIn(d)]} /></span>
              </span>
              {d.pence !== undefined && <b className="cp-b cp-num">{penceSaid(d.pence)}</b>}
            </Item>
          ))}
        </div>
      )}
      {more}
    </>
  )
}

/** One that was filed here or was made in EProject: what it is, with the PDF ready to be looked at and sent, and the way to where it is kept. */
function DocSheet({ d }: { d: Listed }) {
  const me = useMe()
  const cert = useRow('certs', d.from === 'certiphase' && d.kind === 'certificate' ? d.id : undefined)
  const job = useRow('jobs', d.job)
  const [made, setMade] = useState<{ blob: Blob; name: string } | string>()
  const [turn_, again] = useState(0)
  useEffect(() => {
    let gone = false
    setMade(undefined)
    fileOf(theOne(d)).then(
      (x) => !gone && setMade(x),
      (e: unknown) => !gone && setMade(e instanceof Error ? e.message : String(e)),
    )
    return () => void (gone = true)
  }, [d, turn_])
  const ready = typeof made === 'object' ? made : undefined
  const share = canShare()
  const there = [d, d.also].find((x) => x?.from === 'eproject')
  const pdf = !ready || ready.blob.type === PDF
  return (
    <Sheet
      title={docName(d)}
      more={d.is && <Pill look={d.is.look}>{d.is.name}</Pill>}
      loses={false}
      foot={
        <>
          {canRead() && pdf && <Btn big disabled={!ready} onClick={() => readPdf(ready!.blob, ready!.name, docName(d))}><Eye size={16} />View</Btn>}
          <Btn as="lead" big disabled={!ready} onClick={() => void handOver(ready!.blob, ready!.name, docName(d)).catch(oops)}>{share ? <Send size={16} /> : <Download size={16} />}{share ? 'Send' : 'Download'}</Btn>
        </>
      }
    >
      <div>
        <div className="cp-h">{d.title}</div>
        <div className="cp-2 cp-sm">{[d.who, d.on && full(d.on), madeIn(d)].filter(Boolean).join(' · ')}</div>
        {d.job_no && <div className="cp-row tight wrap" style={{ marginTop: 7 }}><span className="cp-2 cp-sm">Job number</span><JobNo no={d.job_no} /></div>}
      </div>
      {d.pence !== undefined && <dl className="cp-dl cp-sums cp-sum"><dt className="cp-h">Total</dt><dd className="cp-h">{penceSaid(d.pence)}</dd></dl>}
      {typeof made === 'string' && <Note as="bad" more={<Btn small onClick={() => again((x) => x + 1)}>Try again</Btn>}>{made}</Note>}
      {d.draft && there && <Note as="info">This has not been finished in EProject yet.</Note>}
      <div className="cp-btns">
        {job && <Btn onClick={() => go('job', { id: job.id })}>Open job {job.number}</Btn>}
        {cert && <Btn onClick={() => (close(), open(<CertForm was={cert} />))}>Certificate details</Btn>}
        {there && theHost().eproject?.docOpen && <Btn onClick={() => void leaveFor(() => theHost().eproject!.docOpen!(there), true).catch(oops)}><DraftingCompass size={16} />Open in EProject</Btn>}
        {d.kind === 'report' && d.from === 'certiphase' && (me.boss || useCp.getState().all.files[d.id]?.by_id === me.id) && (
          <Btn as="bad" onClick={() => { const f = useCp.getState().all.files[d.id]; if (f) { del('files', f.id); close(); say('Report deleted', { name: 'Undo', act: () => add('files', f) }) } }}><Trash2 size={16} />Delete</Btn>
        )}
      </div>
    </Sheet>
  )
}

/** On a client's page: every document that is for them, and a new one for them. */
export function DocsFor({ client }: { client: ID }) {
  const list = useDocs({ client })
  return (
    <Card className="none" title="Documents" more={<Btn small onClick={() => open(<NewDocument client={client} />)}><Plus size={16} />New</Btn>}>
      {list.length ? <Docs list={list} most={6} own /> : <Empty title="None yet">Quotes, invoices and job reports can be made from here.</Empty>}
    </Card>
  )
}
/** On a job: everything that goes by its number, from both halves of the app. */
export function DocsOn({ job }: { job: Job }) {
  const list = useDocs({ job: job.id })
  if (!list.length) return null
  return (
    <Card className="none" title="Documents" more={<span className="cp-2 cp-sm cp-num">{job.number}</span>}>
      <Docs list={list} most={6} own />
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
/** The invoice of a job: the one that it has, or a new one for all that is still to be charged. One with no price on it is asked for it first. By the hour it is made from the timesheets and what things cost, which only the creator has. */
export function invoiceFor(job: Job): void {
  const { all, me } = useCp.getState()
  const m = all.money[job.id]
  if (isHourly(m)) return me.boss ? open(<InvoiceSheet job={job.id} />) : say(`${job.number} is charged by the hour, so its invoices are made by ${boss()}.`, undefined, true)
  if (m?.invoiced_on) return open(<InvoicePaper job={job.id} />)
  const bill = billNow(job.id)
  if (!bill) return open(<PriceFirst job={job.id} />)
  open(<InvoicePaper job={job.id} />)
  say(`${job.number} marked as invoiced`, { name: 'Undo', act: () => (close(), bill.back()) })
}
export const InvoiceButton = ({ job }: { job: Job }) => <Btn as="lead" onClick={() => invoiceFor(job)}><ReceiptText size={16} />Create invoice</Btn>
function PriceFirst({ job }: { job: ID }) {
  const me = useMe()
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
      <Pounds label="Price" value={pence} set={setPence} autoFocus hint={me.boss ? 'Excluding VAT. To charge by the hour instead, change the pricing under Financials on the job.' : 'Excluding VAT'} />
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
    // those with something to invoice first, and then whatever else has no invoice yet: some are paid for before they are begun
    const at = (j: Job) => (ready.includes(j.id) ? ready.indexOf(j.id) : ready.length)
    return some.filter((j) => ready.includes(j.id) || (!isDone(j) && !all.money[j.id]?.invoiced_on)).sort((a, b) => at(a) - at(b) || byNewest(a, b))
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
            {shown.map((j) => <JobRow key={j.id} job={j} when={false} theirs={!!client} press={() => pick(j)} more={<></>} under={bill && !find && <span className="cp-sm cp-2" style={{ display: 'block' }}>{unpaid.has(j.id) ? toBill(unpaid.get(j.id)) : 'Not started yet'}</span>} />)}
          </div>
          {more}
        </div>
      ) : <Empty icon={<BriefcaseBusiness />} title={find ? 'No jobs found' : bill ? 'No jobs are waiting to be invoiced' : 'No jobs to report on'}>{!find && 'Search to find any other job.'}</Empty>}
    </Sheet>
  )
}
