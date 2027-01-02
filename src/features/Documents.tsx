// Every document there is, in one place: quotes, invoices, certificates, reports and drawings, each in a section of its own and all of them found by
// the number of their job. What is out, what is owed and what is late is at the top. What was made in Certiphase is listed here beside what was made
// here, for whoever has both (docList.ts). A new quote or invoice can be for a job, or go straight to somebody there is no job for.

import { CalendarClock, Copy, Eye, FileChartColumn, FileText, FolderDown, Hash, House, ListChecks, MoreHorizontal, Plus, PenTool, ReceiptText, Send, SquareArrowOutUpRight, Trash2, UserRound } from 'lucide-react'
import { lazy, type ReactNode, Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { openDocThere, openJobThere } from '../account/Sides'
import { type Doc, type DocKind, docMatches, type Listed, nameOf, SECTIONS } from '../certiphase/model/doc'
import { sameNumber } from '../certiphase/model/jobs'
import { monthOf, onlyPaper, underHeadings, type Heading } from '../model/arrange'
import { isOwn } from '../model/docs'
import { byName, folderOf, isAway, pathName } from '../model/filing'
import { paperRows, STATE_WORD, usedTwice, type InvoiceStep, type PaperKind, type PaperRow, type QuoteStep } from '../model/papers'
import { fmtDate } from '../model/progress'
import { money } from '../model/quote'
import { freshPapers, useStore } from '../model/store'
import type { Filing, ProjectMeta } from '../model/types'
import { useKept } from '../platform/kept'
import { sendFile } from '../platform/send'
import { Chips, Do, DoPick, FindBox, Heads, Pick, Some, Under } from '../ui/Arrange'
import { CompanyStrip } from '../ui/Company'
import { copyWords } from '../ui/copy'
import { CertIcon, PaperIcon } from '../ui/Kind'
import { Empty, Modal } from '../ui/kit'
import { twice } from '../ui/lazy'
import { showPdfSoon } from '../ui/pdf'
import { useDocuments } from './docList'
import { jobSheet, openAt, run, showClient, useFiling } from './jobs'
import { NewPaper } from './Papers'
import { anotherMonth, answerIs, deletePaper, invoiceIs, lookAtPaper, makeInvoiceOf, newNumber, openPaper, sameAgain, sendPaper, type PaperAt } from './papers'
import { AllForThem } from './Who'
import './work.css'

const SaveDocs = lazy(() => twice(() => import('./SaveDocs')))

const at = (r: PaperRow): PaperAt => ({ job: r.job.id, paper: r.line.id, kind: r.kind })
/** One line of the list. `r`: what more there is to one of the quotes and invoices here, which all that can be done with one goes by. */
interface Row {
  d: Listed
  r?: PaperRow
}
type Section = 'all' | DocKind
type Show = 'all' | NonNullable<Doc['step']>
type By = 'when' | 'client' | 'state' | 'job' | 'folder' | 'none'
const BY: { value: By; label: string }[] = [
  { value: 'when', label: 'Month' },
  { value: 'client', label: 'Client' },
  { value: 'state', label: 'Where it has got to' },
  { value: 'job', label: 'Job' },
  { value: 'folder', label: 'Folder' },
  { value: 'none', label: 'One long list' },
]
type Order = 'new' | 'old' | 'big' | 'client' | 'number'
const ORDER: { value: Order; label: string }[] = [
  { value: 'new', label: 'Newest first' },
  { value: 'old', label: 'Oldest first' },
  { value: 'big', label: 'Biggest first' },
  { value: 'client', label: 'Client, A to Z' },
  { value: 'number', label: 'Job number' },
]
/** On a line of the list there is no room for all the words. */
const SHORT: Partial<Record<PaperRow['state'], string>> = { waiting: 'Waiting', declined: 'Said no' }
const values = <T extends string>(x: readonly { value: T }[]) => x.map((o) => o.value)
/** The ones that something has to be done about come first. */
const STEPS: (Doc['step'] | undefined)[] = ['late', 'owed', 'draft', 'waiting', undefined]
const CHIP: Record<NonNullable<NonNullable<Doc['is']>['look']>, string> = { good: 'ok', warn: 'warn', bad: 'bad', info: 'blue', line: '' }
const pounds = (pence: number) => money(pence / 100)

function headingOf({ d }: Row, by: Exclude<By, 'none'>, f: Filing): Heading {
  if (by === 'when') return monthOf(d.on)
  if (by === 'client') return d.who.trim() ? { label: d.who } : { label: 'No client yet', at: 1 }
  if (by === 'state') return { label: d.is?.name ?? 'Nothing to do', at: STEPS.indexOf(d.step) * 2 + Number(!d.is) }
  if (by === 'job') return d.job_no ? { label: `Job ${d.job_no}` } : { label: 'No job number', at: 1 }
  const into = d.build && folderOf(f, d.build)
  return into ? { label: pathName(f, into) } : d.build && isAway(f, d.build) ? { label: 'Builds in the archive', at: 2 } : { label: 'Not in a folder', at: 1 }
}
function sorted(rows: readonly Row[], order: Order): Row[] {
  // they come newest first
  const by: Record<Order, (a: Listed, b: Listed) => number> = {
    new: () => 0,
    old: (a, b) => a.on.localeCompare(b.on) || byName(a.number, b.number),
    big: (a, b) => (b.pence ?? -1) - (a.pence ?? -1),
    client: (a, b) => Number(!a.who.trim()) - Number(!b.who.trim()) || byName(a.who, b.who),
    number: (a, b) => Number(!a.job_no) - Number(!b.job_no) || byName(a.job_no, b.job_no) || byName(a.number, b.number),
  }
  return [...rows].sort((a, b) => by[order](a.d, b.d))
}
const does = (d: Doc, s: Show): boolean => s === 'all' || d.step === s || (s === 'owed' && d.step === 'late')
/** One thing after another with a dot between. A number or a date is never broken in two at the end of a line, and no line begins with the dot. */
const Said = ({ of }: { of: (string | false | undefined)[] }) => {
  const some = of.filter((x): x is string => !!x)
  return some.map((x, i) => (
    <span key={i}>
      {i > 0 && ' '}
      <span className={x.length < 30 ? 'nowrap' : undefined}>
        {x}
        {i < some.length - 1 && ' ·'}
      </span>
    </span>
  ))
}
/** Which half it was made in, where somebody has both. */
const madeIn = (d: Listed): string => (d.also ? 'In both apps' : d.from === 'certiphase' ? 'Made in Certiphase' : '')
const papersName = (r: PaperRow) => `${r.kind === 'invoice' ? 'Invoice' : 'Quote'} ${r.no}`.trim()

/** What there is to do with one that is not a quote or an invoice from here: seen, sent, and gone to. */
async function withPdf(d: Listed, then: (x: { blob: Blob; name: string }, title: string) => unknown): Promise<void> {
  try {
    await then(await (await twice(() => import('./docs'))).fileFor(d), [nameOf(d), d.title].filter((x, i, all) => x && all.indexOf(x) === i).join(' — '))
  } catch (e) {
    console.error(e)
    useStore.getState().toast(e instanceof Error && e.message ? e.message : 'The PDF could not be made. Try again.', 6000)
  }
}
const sendDoc = (d: Listed) => withPdf(d, (x, title) => sendFile(x.blob, x.name, title))
export function seeDoc(d: Listed): Promise<void> {
  const show = showPdfSoon()
  // a photo of one, or a file that is no PDF, is for whatever opens it on this device
  return withPdf(d, (x, title) => (x.blob.type === 'application/pdf' ? show({ ...x, title }) : sendFile(x.blob, x.name, title)))
}
/** Open one from a list: where it is written for what was made here, and to be looked at for what was not. */
export const openListed = (d: Listed): Promise<unknown> => (d.from === 'eproject' ? twice(() => import('./docs')).then((m) => m.openDoc(d)) : seeDoc(d))

/** The form that one from Certiphase would be on here, by what it is called there. */
const FORM: Record<string, string> = { EICR: 'eicr', EIC: 'eic', MEIWC: 'meiwc' }
export function DocIcon({ d }: { d: Listed }) {
  if (d.kind === 'quote' || d.kind === 'invoice') return <PaperIcon kind={d.kind} />
  if (d.kind === 'certificate') return <CertIcon formId={d.form ?? FORM[d.sort ?? ''] ?? 'other'} />
  const Icon = d.kind === 'report' ? FileChartColumn : d.kind === 'drawing' ? PenTool : FileText
  return (
    <span className="proj-ico">
      <Icon size={18} />
    </span>
  )
}

const ToCertiphase = ({ d, and }: { d: Doc; and: (fn: () => void) => () => void }) => (
  <Do icon={<SquareArrowOutUpRight size={18} />} onClick={and(() => void openDocThere(d.key))}>
    Open in Certiphase
  </Do>
)

/** The next thing or two to do with one, by where it has got to. What else there is to do is behind the dots. */
function nextFor(r: PaperRow): { id: 'send' | 'yes' | 'ask' | 'longer' | 'book' | 'bill' | 'paid'; label: string; go: () => void }[] {
  const x = at(r)
  const ask = { id: 'ask' as const, label: r.kind === 'invoice' ? 'Remind them' : 'Ask them', go: () => sendPaper({ ...x, again: true }) }
  const paid = { id: 'paid' as const, label: 'They have paid', go: () => run(invoiceIs(x, r.no, 'paid')) }
  if (r.state === 'draft') return [{ id: 'send', label: 'Send it', go: () => sendPaper(x) }]
  if (r.state === 'waiting') return [{ id: 'yes', label: 'They said yes', go: () => run(answerIs(x, r.no, 'accepted')) }, ask]
  if (r.state === 'old') return [ask, { id: 'longer', label: 'Another 30 days', go: () => run(anotherMonth(x, r.no)) }]
  if (r.state === 'accepted') {
    const book = !r.job.booked && (!r.job.status || r.job.status === 'quoted' || r.job.status === 'booked')
    return [...(book ? [{ id: 'book' as const, label: 'Book it in', go: () => jobSheet({ does: 'book', job: r.job.id }) }] : []), { id: 'bill', label: 'Make the invoice', go: () => run(makeInvoiceOf(x)) }]
  }
  if (r.state === 'owed') return [paid]
  return r.state === 'late' ? [ask, paid] : []
}

const ANSWERS: { value: QuoteStep; label: string }[] = [
  { value: 'draft', label: 'Not sent' },
  { value: 'sent', label: 'Sent' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'declined', label: 'They said no' },
]
const PAID: { value: InvoiceStep; label: string }[] = [
  { value: 'draft', label: 'Not sent' },
  { value: 'sent', label: 'To be paid' },
  { value: 'paid', label: 'Paid' },
]

/** Everything else that can be done with a quote or an invoice from the list. `twice`: another has its number. `there`: the one that it is in Certiphase as well. */
function PaperMenu({ r, twice, there, onClose }: { r: PaperRow; twice: boolean; there?: Doc; onClose: () => void }) {
  const x = at(r)
  const shown = new Set(nextFor(r).map((n) => n.id))
  const and = (fn: () => void) => () => {
    onClose()
    fn()
  }
  return (
    <Modal title={[papersName(r), r.who.trim()].filter(Boolean).join(' · ')} onClose={onClose}>
      <div className="do-list">
        <Do icon={<Eye size={18} />} onClick={and(() => run(lookAtPaper(x)))}>
          See the PDF
        </Do>
        {!shown.has('send') && (
          <Do icon={<Send size={18} />} onClick={and(() => sendPaper(x))}>
            Send it again
          </Do>
        )}
        {r.kind === 'invoice' ? (
          <DoPick icon={<ListChecks size={18} />} label="Where it has got to" value={r.line.invoice!.step} onChange={(to) => and(() => run(invoiceIs(x, r.no, to)))()} options={PAID} />
        ) : (
          <DoPick icon={<ListChecks size={18} />} label="Where it has got to" value={r.line.step} onChange={(to) => and(() => run(answerIs(x, r.no, to)))()} options={ANSWERS} />
        )}
        {r.kind === 'quote' && r.line.step === 'sent' && !r.line.invoice && !shown.has('longer') && (
          <Do icon={<CalendarClock size={18} />} small={`It stands until ${fmtDate(r.line.until)}`} onClick={and(() => run(anotherMonth(x, r.no)))}>
            Let it stand for 30 days from today
          </Do>
        )}
        {r.kind === 'quote' && !r.line.invoice && !shown.has('bill') && (
          <Do icon={<ReceiptText size={18} />} onClick={and(() => run(makeInvoiceOf(x)))}>
            Make the invoice
          </Do>
        )}
        {twice && (
          <Do icon={<Hash size={18} />} small={`Another ${r.kind} is number ${r.no} too`} onClick={and(() => run(newNumber(x, r.no)))}>
            Give it a new number
          </Do>
        )}
        {(r.kind === 'quote' || r.line.direct) && !r.line.of && (
          <Do icon={<Copy size={18} />} small="To be changed for the same build" onClick={and(() => run(sameAgain(x)))}>
            Make another like it
          </Do>
        )}
        {r.who.trim() && (
          <Do icon={<UserRound size={18} />} onClick={and(() => showClient(r.who))}>
            Everything for {r.who}
          </Do>
        )}
        {!onlyPaper(r.job) && (
          <Do icon={<House size={18} />} onClick={and(() => run(openAt(r.job.id)))}>
            Go to the build
          </Do>
        )}
        {there && <ToCertiphase d={there} and={and} />}
        <Do icon={<Trash2 size={18} />} bad onClick={and(() => run(deletePaper(x)))}>
          Delete the {r.kind}
        </Do>
      </div>
    </Modal>
  )
}

/** What can be done with any other one from the list. */
function DocMenu({ d, onClose }: { d: Listed; onClose: () => void }) {
  const there = d.from === 'certiphase' ? d : d.also
  const build = useStore((s) => s.index.find((m) => m.id === d.build))
  const and = (fn: () => void) => () => {
    onClose()
    fn()
  }
  return (
    <Modal title={[nameOf(d), d.who.trim()].filter(Boolean).join(' · ')} onClose={onClose}>
      <div className="do-list">
        <Do icon={<Eye size={18} />} onClick={and(() => run(seeDoc(d)))}>
          See the PDF
        </Do>
        <Do icon={<Send size={18} />} onClick={and(() => run(sendDoc(d)))}>
          Send it
        </Do>
        {d.job_no && (
          <Do icon={<Hash size={18} />} small={d.job_no} onClick={and(() => void copyWords(d.job_no, 'Job number copied'))}>
            Copy the job number
          </Do>
        )}
        {d.who.trim() && (
          <Do icon={<UserRound size={18} />} onClick={and(() => showClient(d.who))}>
            Everything for {d.who}
          </Do>
        )}
        {build && (
          <Do icon={<House size={18} />} onClick={and(() => run(openAt(build.id)))}>
            Go to the build
          </Do>
        )}
        {there && <ToCertiphase d={there} and={and} />}
      </div>
    </Modal>
  )
}

/** What was invoiced in the ones under a heading. */
const billed = (rows: readonly Row[]) => rows.reduce((a, { d }) => a + (d.kind === 'invoice' ? (d.pence ?? 0) : 0), 0)
const WHAT: Record<DocKind, string> = {
  quote: 'Make one for a build, priced from its drawing if there is one, or send one straight to somebody.', invoice: 'Make one from a quote, for a build, or straight to somebody.', certificate: 'The certificates on every build are listed here.',
  report: 'A build is listed here once its progress is being kept.', drawing: 'A build is listed here once there is something drawn on it.', other: 'What is uploaded to a job in Certiphase is listed here.',
}

export function DocumentsScreen() {
  const index = useStore((s) => s.index)
  const docs = useDocuments()
  const [typed, setTyped] = useState('')
  const find = useDeferredValue(typed)
  const [part, setPart] = useState<Section>('all')
  const [show, setShow] = useState<Show>('all')
  const [making, setMaking] = useState<PaperKind>()
  const [saving, setSaving] = useState(false)
  /** The one whose menu is up. */
  const [more, setMore] = useState<string>()
  const [by, setBy] = useKept<By>('papers-by', 'when', values(BY))
  const [order, setOrder] = useKept<Order>('papers-order', 'new', values(ORDER))
  const f = useFiling()
  useEffect(() => void freshPapers(), [])
  const papers = useMemo(() => paperRows(index), [index])
  const twiceOver = useMemo(() => usedTwice(papers), [papers])
  const all = useMemo(() => {
    const more = new Map(papers.map((r) => [`p:${r.key}`, r]))
    return docs.map((d): Row => ({ d, r: more.get(d.key) }))
  }, [docs, papers])
  const sums = useMemo(() => {
    const sum = (s: Show, of: 'pence' | 'left') => docs.reduce((n, d) => n + (does(d, s) ? (d[of] ?? 0) : 0), 0)
    return { waiting: sum('waiting', 'pence'), owed: sum('owed', 'left'), late: sum('late', 'left') }
  }, [docs])
  const menu = all.find((x) => x.d.key === more)
  const found = useMemo(() => all.filter(({ d, r }) => docMatches(find, r ? { ...d, says: `${d.says} ${STATE_WORD[r.state]}` } : d)), [all, find])
  const inPart = found.filter(({ d }) => part === 'all' || d.kind === part)
  const n = (s: Show) => inPart.filter(({ d }) => does(d, s)).length
  const on = show === 'all' || n(show) ? show : 'all'
  const rows = sorted(inPart.filter(({ d }) => does(d, on)), order)
  const groups = by === 'none' || find.trim() ? undefined : underHeadings(rows, (r) => headingOf(r, by, f))
  const go = (s: Section, to: Show = 'all') => {
    setPart(s)
    setShow(to)
  }
  const steps: { id: Show; label: string }[] = [
    { id: 'all', label: 'Any' },
    { id: 'draft', label: 'Not sent' },
    { id: 'waiting', label: 'Waiting' },
    { id: 'owed', label: 'To be paid' },
    { id: 'late', label: 'Overdue' },
  ]
  const line = ({ d, r }: Row) => {
    const next = r ? nextFor(r) : []
    return (
      <div key={d.key} className="card tight paper-row" data-paper={r?.key ?? d.key}>
        <button className="paper-main" onClick={() => run(r ? openPaper(at(r)) : openListed(d))}>
          <DocIcon d={d} />
          <span className="paper-words">
            <span className="bold two-lines">{d.title}</span>
            <span className="tiny muted two-lines"><Said of={[nameOf(d), d.job_no && `Job ${d.job_no}`, d.who, d.on && fmtDate(d.on), madeIn(d)]} /></span>
            {r && twiceOver.has(r.key) && <span className="tiny paper-twice">Number used twice</span>}
          </span>
          <span className="paper-sum">
            {d.pence !== undefined && <b>{pounds(d.left || d.pence)}</b>}
            {d.is && <span className={`chip ${CHIP[d.is.look ?? 'line']}`}>{(r && SHORT[r.state]) ?? d.is.name}</span>}
          </span>
        </button>
        {next.length > 0 && (
          <span className="paper-acts">
            {next.map((n) => (
              <button key={n.id} className="btn sm" onClick={n.go}>
                {n.label}
              </button>
            ))}
          </span>
        )}
        <button className="icon-btn" onClick={() => setMore(d.key)} aria-label={`More for ${nameOf(d)}`} title={r ? 'See it, send it again, copy, delete and more' : 'See it, send it and more'}>
          <MoreHorizontal size={18} />
        </button>
      </div>
    )
  }
  const lines = (list: readonly Row[]) => (
    <Some rows={list} every={`${by}:${order}:${part}:${on}:${find}`}>
      {(some) => <div className="col gap8">{some.map(line)}</div>}
    </Some>
  )
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Documents</div>
        <span className="grow" />
        {all.length > 0 && (
          <button className="btn" onClick={() => setSaving(true)} aria-label="Save to Files" title="Save to Files" data-tour="save-docs">
            <FolderDown size={16} /> <span className="desk-only">Save to Files</span>
          </button>
        )}
        <button className="btn primary" onClick={() => setMaking('quote')} aria-label="New quote" data-tour="new-quote">
          <Plus size={16} /> Quote
        </button>
        <button className="btn" onClick={() => setMaking('invoice')} aria-label="New invoice" data-tour="new-invoice">
          <Plus size={16} /> Invoice
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }}>
          <CompanyStrip phone ask />
          {docs.some((d) => d.kind === 'quote' || d.kind === 'invoice') && (
            <div className="paper-sums">
              <button className="card tight click" onClick={() => go('quote', 'waiting')} disabled={!sums.waiting}>
                <span className="tiny muted">Waiting for an answer</span>
                <b>{pounds(sums.waiting)}</b>
              </button>
              <button className="card tight click" onClick={() => go('invoice', 'owed')} disabled={!sums.owed}>
                <span className="tiny muted">To be paid</span>
                <b>{pounds(sums.owed)}</b>
              </button>
              <button className="card tight click" onClick={() => go('invoice', 'late')} disabled={!sums.late}>
                <span className="tiny muted">Overdue</span>
                <b style={sums.late ? { color: 'var(--bad)' } : undefined}>{pounds(sums.late)}</b>
              </button>
            </div>
          )}
          {all.length > 0 && <FindBox value={typed} onChange={setTyped} placeholder="Job number, document number or client" label="Find a document" mark="find-doc" />}
          {all.length > 0 && <Sections value={part} onChange={go} n={(s) => found.filter(({ d }) => s === 'all' || d.kind === s).length} />}
          {(part === 'quote' || part === 'invoice' || on !== 'all') && inPart.length > 1 && <Chips label="Where they have got to" value={on} onChange={setShow} all={steps.map((c) => ({ ...c, n: n(c.id) }))} />}
          <JobFound typed={find} docs={docs} />
          {all.length > 3 && (
            <div className="arr" data-tour="papers-arrange">
              <Pick label="Show by" value={by} onChange={setBy} options={BY} />
              <Pick label="Order" value={order} onChange={setOrder} options={ORDER} />
            </div>
          )}
          {!all.length && <Empty icon={<FileText size={28} />} title="No documents yet" text="Quotes, invoices, certificates, reports and drawings are all kept here, each in its own section and under the number of its job." />}
          {all.length > 0 && !rows.length && (find.trim() ? <p className="small muted">{found.length ? 'Nothing in this section matches that. Press All to see the rest.' : 'Nothing here matches that.'}</p> : part !== 'all' && <Empty icon={<FileText size={28} />} title={`No ${SECTIONS.find((s) => s.kind === part)!.name.toLowerCase()} yet`} text={WHAT[part]} />)}
          {groups ? (
            <Heads groups={groups} every={`${by}:${part}:${on}`}>
              {(g, folded) => (
                <Under key={`${by}:${g.key}`} label={g.label} n={g.rows.length} folded={folded} extra={by === 'client' && g.rows[0].d.who.trim() ? <AllForThem name={g.label} /> : billed(g.rows) > 0 && <span className="small muted nowrap">{pounds(billed(g.rows))} invoiced</span>}>
                  {lines(g.rows)}
                </Under>
              )}
            </Heads>
          ) : (
            lines(rows)
          )}
        </div>
      </div>
      {making && <NewPaper kind={making} onClose={() => setMaking(undefined)} />}
      {saving && (
        <Suspense fallback={null}>
          <SaveDocs docs={docs} onClose={() => setSaving(false)} />
        </Suspense>
      )}
      {menu && (menu.r ? <PaperMenu r={menu.r} twice={twiceOver.has(menu.r.key)} there={menu.d.also} onClose={() => setMore(undefined)} /> : <DocMenu d={menu.d} onClose={() => setMore(undefined)} />)}
    </>
  )
}

/** The sections, all of them always there to be seen, with how many there are in each. */
const Sections = ({ value, onChange, n }: { value: Section; onChange: (s: Section) => void; n: (s: Section) => number }) => (
  <div className="chip-row doc-parts" role="group" aria-label="Sections" data-tour="doc-parts">
    {[{ kind: 'all' as const, name: 'All' }, ...SECTIONS].map((s) => (
      <button key={s.kind} className={`find-chip ${value === s.kind ? 'on' : ''}`} aria-pressed={value === s.kind} onClick={() => onChange(s.kind)}>
        {s.name} <b>{n(s.kind)}</b>
      </button>
    ))}
  </div>
)

/** The job whose number has been typed, over what has been made for it. */
function JobFound({ typed, docs }: { typed: string; docs: readonly Listed[] }) {
  const index = useStore((s) => s.index)
  if (!typed.trim()) return null
  const build: ProjectMeta | undefined = index.find((m) => isOwn(m) && sameNumber(m.ref, typed))
  const its = docs.filter((d) => sameNumber(d.job_no, typed))
  if (!build && !its.length) return null
  const no = build?.ref.trim() || its[0].job_no
  const job = its.flatMap((d) => [d, d.also]).find((d) => d?.job)?.job
  const Part = ({ children }: { children: ReactNode }) => <div className="row wrap" style={{ gap: 8 }}>{children}</div>
  return (
    <div className="card tight col gap8 doc-job">
      <div>
        <span className="tiny muted">Job number</span>
        <div className="bold">{no}</div>
        <div className="small muted two-lines">{[build?.name ?? its.find((d) => d.kind !== 'certificate' && d.kind !== 'other')?.title, build?.clientName || its[0]?.who].filter(Boolean).join(' · ')}</div>
      </div>
      <Part>
        <button className="btn sm" onClick={() => void copyWords(no, 'Job number copied')}>
          <Copy size={15} /> Copy
        </button>
        {build && (
          <button className="btn sm" onClick={() => run(openAt(build.id))}>
            <House size={15} /> Open the build
          </button>
        )}
        {job && (
          <button className="btn sm" onClick={() => void openJobThere(job)}>
            <SquareArrowOutUpRight size={15} /> Open in Certiphase
          </button>
        )}
      </Part>
    </div>
  )
}
