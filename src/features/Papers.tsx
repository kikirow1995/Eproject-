// Quotes and invoices for every job, in one list: what is out, what is owed, and what is late. A new one
// can be for a job, or go straight to somebody there is no job for.

import { Building2, CalendarClock, ChevronRight, Copy, Eye, Hash, House, ListChecks, MoreHorizontal, Plus, ReceiptText, Send, Trash2, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { monthOf, onlyPaper, underHeadings, type Heading } from '../model/arrange'
import { byName, folderOf, isAway, pathName } from '../model/filing'
import { clientNamed, noParty, underName } from '../model/party'
import { findPapers, owing, paperRows, STATE_WORD, usedTwice, type InvoiceStep, type PaperKind, type PaperRow, type QuoteStep } from '../model/papers'
import { fmtDate } from '../model/progress'
import { money } from '../model/quote'
import { unquoted } from '../model/quotefor'
import { freshPapers, useStore } from '../model/store'
import type { Filing, ID, Party, ProjectMeta } from '../model/types'
import { useKept } from '../platform/kept'
import { Chips, Do, DoPick, FindBox, Heads, Pick, Some, Under } from '../ui/Arrange'
import { CompanyStrip } from '../ui/Company'
import { PaperIcon } from '../ui/Kind'
import { Empty, Modal, Seg, Text, Toggle } from '../ui/kit'
import { jobSheet, openAt, run, showClient, useFiling } from './jobs'
import { anotherMonth, answerIs, deletePaper, invoiceIs, lookAtPaper, makeInvoiceOf, newNumber, openPaper, sameAgain, sendPaper, startPaper, type PaperAt } from './papers'
import { AllForThem, useAllClients, WhoBox } from './Who'
import './work.css'

const TONE: Record<PaperRow['state'], string> = { draft: '', waiting: 'blue', accepted: 'ok', invoiced: '', declined: '', old: 'warn', owed: 'warn', late: 'bad', paid: 'ok' }
/** On a line of the list there is no room for all the words. */
const SHORT: Partial<Record<PaperRow['state'], string>> = { waiting: 'Waiting', declined: 'Said no' }
const at = (r: PaperRow): PaperAt => ({ job: r.job.id, paper: r.line.id, kind: r.kind })
type Show = 'all' | PaperKind | 'draft' | 'waiting' | 'owed' | 'late'
type By = 'when' | 'client' | 'state' | 'job' | 'folder' | 'none'
const BY: { value: By; label: string }[] = [
  { value: 'when', label: 'Month' },
  { value: 'client', label: 'Client' },
  { value: 'state', label: 'Where it has got to' },
  { value: 'job', label: 'Build' },
  { value: 'folder', label: 'Folder' },
  { value: 'none', label: 'One long list' },
]
type Order = 'new' | 'old' | 'big' | 'client' | 'number'
const ORDER: { value: Order; label: string }[] = [
  { value: 'new', label: 'Newest first' },
  { value: 'old', label: 'Oldest first' },
  { value: 'big', label: 'Biggest first' },
  { value: 'client', label: 'Client, A to Z' },
  { value: 'number', label: 'Number' },
]
const values = <T extends string>(x: readonly { value: T }[]) => x.map((o) => o.value)
/** The ones that something has to be done about come first. */
const STATES: PaperRow['state'][] = ['late', 'owed', 'draft', 'waiting', 'old', 'accepted', 'invoiced', 'paid', 'declined']

function headingOf(r: PaperRow, by: Exclude<By, 'none'>, f: Filing): Heading {
  if (by === 'when') return monthOf(r.date)
  if (by === 'client') return r.who.trim() ? { label: r.who } : { label: 'No client yet', at: 1 }
  if (by === 'state') return { label: STATE_WORD[r.state], at: STATES.indexOf(r.state) }
  if (by === 'job') return { label: r.job.name || 'No name', key: r.job.id }
  const at = folderOf(f, r.job.id)
  return at ? { label: pathName(f, at) } : isAway(f, r.job.id) ? { label: 'Builds in the archive', at: 2 } : { label: 'Not in a folder', at: 1 }
}
const sorted = (rows: readonly PaperRow[], order: Order): PaperRow[] => {
  // they come newest first
  const by: Record<Order, (a: PaperRow, b: PaperRow) => number> = {
    new: () => 0,
    old: (a, b) => a.date.localeCompare(b.date) || byName(a.no, b.no),
    big: (a, b) => b.total - a.total,
    client: (a, b) => Number(!a.who.trim()) - Number(!b.who.trim()) || byName(a.who, b.who),
    number: (a, b) => byName(a.no, b.no),
  }
  return [...rows].sort(by[order])
}
const nameOf = (r: PaperRow) => `${r.kind === 'invoice' ? 'Invoice' : 'Quote'} ${r.no}`.trim()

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

/** Everything else that can be done with one from the list. `twice`: another has its number. */
function PaperMenu({ r, twice, onClose }: { r: PaperRow; twice: boolean; onClose: () => void }) {
  const x = at(r)
  const shown = new Set(nextFor(r).map((n) => n.id))
  const and = (fn: () => void) => () => {
    onClose()
    fn()
  }
  return (
    <Modal title={[nameOf(r), r.who.trim()].filter(Boolean).join(' · ')} onClose={onClose}>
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
        <Do icon={<Trash2 size={18} />} bad onClick={and(() => run(deletePaper(x)))}>
          Delete the {r.kind}
        </Do>
      </div>
    </Modal>
  )
}

/** What was invoiced in the ones under a heading. */
const billed = (rows: readonly PaperRow[]) => rows.reduce((a, r) => a + (r.kind === 'invoice' ? r.total : 0), 0)

export function PapersScreen() {
  const index = useStore((s) => s.index)
  const [typed, setTyped] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [making, setMaking] = useState<PaperKind>()
  /** The one whose menu is up. */
  const [more, setMore] = useState<string>()
  const [by, setBy] = useKept<By>('papers-by', 'when', values(BY))
  const [order, setOrder] = useKept<Order>('papers-order', 'new', values(ORDER))
  const f = useFiling()
  useEffect(() => void freshPapers(), [])
  const all = useMemo(() => paperRows(index), [index])
  const sums = useMemo(() => owing(all), [all])
  const twice = useMemo(() => usedTwice(all), [all])
  const menu = all.find((r) => r.key === more)
  const found = findPapers(all, typed)
  const n = (s: Show) => found.filter((r) => in_(r, s)).length
  const chips: { id: Show; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'quote', label: 'Quotes' },
    { id: 'invoice', label: 'Invoices' },
    { id: 'draft', label: 'Not sent' },
    { id: 'waiting', label: 'Waiting' },
    { id: 'owed', label: 'To be paid' },
    { id: 'late', label: 'Overdue' },
  ]
  const on = show === 'all' || n(show) ? show : 'all'
  const rows = sorted(
    found.filter((r) => in_(r, on)),
    order,
  )
  const groups = by === 'none' || typed.trim() ? undefined : underHeadings(rows, (r) => headingOf(r, by, f))
  const line = (r: PaperRow) => {
    const next = nextFor(r)
    return (
      <div key={r.key} className="card tight paper-row" data-paper={r.key}>
        <button className="paper-main" onClick={() => run(openPaper(at(r)))}>
          <PaperIcon kind={r.kind} />
          <span className="paper-words">
            <span className="bold two-lines">{r.title}</span>
            <span className="tiny muted two-lines">{[nameOf(r), r.who, r.line.title ? r.job.name : '', fmtDate(r.date)].filter(Boolean).join(' · ')}</span>
            {twice.has(r.key) && <span className="tiny paper-twice">Number used twice</span>}
          </span>
          <span className="paper-sum">
            <b>{money(r.kind === 'invoice' && r.left ? r.left : r.total)}</b>
            <span className={`chip ${TONE[r.state]}`}>{SHORT[r.state] ?? STATE_WORD[r.state]}</span>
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
        <button className="icon-btn" onClick={() => setMore(r.key)} aria-label={`More for ${nameOf(r)}`} title="See it, send it again, copy, delete and more">
          <MoreHorizontal size={18} />
        </button>
      </div>
    )
  }
  const lines = (list: readonly PaperRow[]) => (
    <Some rows={list} every={`${by}:${order}:${on}:${typed}`}>
      {(some) => <div className="col gap8">{some.map(line)}</div>}
    </Some>
  )
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">
          Quotes<span className="desk-only"> and invoices</span>
        </div>
        <span className="grow" />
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
          {all.length > 0 && (
            <div className="paper-sums">
              <button className="card tight click" onClick={() => setShow('waiting')} disabled={!sums.waiting}>
                <span className="tiny muted">Waiting for an answer</span>
                <b>{money(sums.waiting)}</b>
              </button>
              <button className="card tight click" onClick={() => setShow('owed')} disabled={!sums.owed}>
                <span className="tiny muted">To be paid</span>
                <b>{money(sums.owed)}</b>
              </button>
              <button className="card tight click" onClick={() => setShow('late')} disabled={!sums.late}>
                <span className="tiny muted">Overdue</span>
                <b style={sums.late ? { color: 'var(--bad)' } : undefined}>{money(sums.late)}</b>
              </button>
            </div>
          )}
          {all.length > 3 && <FindBox value={typed} onChange={setTyped} placeholder="A name, a number, a build…" label="Find a quote or an invoice" />}
          {all.length > 1 && <Chips label="Which to show" value={on} onChange={setShow} all={chips.map((c) => ({ ...c, n: n(c.id) }))} />}
          {all.length > 3 && (
            <div className="arr" data-tour="papers-arrange">
              <Pick label="Show by" value={by} onChange={setBy} options={BY} />
              <Pick label="Order" value={order} onChange={setOrder} options={ORDER} />
            </div>
          )}
          {!all.length && <Empty icon={<ReceiptText size={28} />} title="No quotes or invoices yet" text="Make one for a build, priced from its drawing if there is one, or just type in what it is for and send it straight to somebody." />}
          {all.length > 0 && !rows.length && <p className="small muted">Nothing here matches that.</p>}
          {groups ? (
            <Heads groups={groups} every={`${by}:${on}`}>
              {(g, folded) => (
                <Under key={`${by}:${g.key}`} label={g.label} n={g.rows.length} folded={folded} extra={by === 'client' && g.rows[0].who.trim() ? <AllForThem name={g.label} /> : billed(g.rows) > 0 && <span className="small muted nowrap">{money(billed(g.rows))} invoiced</span>}>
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
      {menu && <PaperMenu r={menu} twice={twice.has(menu.key)} onClose={() => setMore(undefined)} />}
    </>
  )
}

function in_(r: PaperRow, s: Show): boolean {
  if (s === 'all') return true
  if (s === 'quote' || s === 'invoice') return r.kind === s
  if (s === 'owed') return r.state === 'owed' || r.state === 'late'
  if (s === 'waiting') return r.state === 'waiting' || r.state === 'old'
  return r.state === s
}

/** A job in a list to pick from. */
const JobWords = ({ m }: { m: ProjectMeta }) => (
  <>
    <span className="paper-words">
      <span className="bold two-lines">{m.name}</span>
      <span className="tiny muted two-lines">{underName(m, true)}</span>
    </span>
    {!!m.papers?.length && <span className="tiny muted nowrap">{m.papers.length === 1 ? 'has 1' : `has ${m.papers.length}`}</span>}
  </>
)

/** What a new one is for: a job, picked from a list, or somebody there is no job for. */
export function NewPaper({ kind: first, job, client, who: given, onClose }: { kind: PaperKind; job?: ID; /** The name of who it is for, where that is known already. */ client?: string; /** The same, for somebody who may be on no job yet. */ who?: Party; onClose: () => void }) {
  const index = useStore((s) => s.index)
  const here = useStore((s) => (s.ui.screen === 'project' && s.project && !s.project.shared ? s.project.id : undefined))
  const list = useAllClients()
  const theirs = useMemo(() => (client || given?.name ? clientNamed(list, client || given!.name) : undefined), [list, client, given])
  const jobs = (theirs?.jobs ?? (given ? [] : index)).filter((m) => !m.sharedBy && (!onlyPaper(m) || m.id === job))
  const [kind, setKind] = useState(first)
  const [way, setWay] = useState<'job' | 'client'>(jobs.length ? 'job' : 'client')
  const [picked, setPicked] = useState<ID | undefined>(() => [job, here].find((id) => id && jobs.some((m) => m.id === id)))
  /** The list of jobs is up. Once one is picked it goes, and the rest of the dialog is no longer below the end of it. */
  const [looking, setLooking] = useState(!picked)
  const [typed, setTyped] = useState('')
  const [title, setTitle] = useState('')
  const [who, setWho] = useState<Party>(() => (theirs ? { name: theirs.name, email: theirs.email, phone: theirs.phone, address: theirs.address, postcode: theirs.postcode } : (given ?? noParty())))
  const [busy, setBusy] = useState(false)
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  const found = jobs.filter((m) => words.every((w) => `${m.name} ${m.siteAddress} ${m.clientName} ${m.ref}`.toLowerCase().includes(w)))
  const the = jobs.find((m) => m.id === picked)
  const what = kind === 'invoice' ? 'invoice' : 'quote'
  // what is shown on the drawing that is open, and on no quote yet
  const project = useStore((s) => s.project)
  const shown = kind === 'quote' && way === 'job' && picked && project?.id === picked ? unquoted(project).map((w) => w.id) : []
  const [forShown, setForShown] = useState(true)
  const ready = way === 'job' ? !!picked : !!(who.name.trim() || who.email.trim() || title.trim())

  const start = async () => {
    setBusy(true)
    try {
      if (await startPaper(kind, way === 'job' ? { job: picked, title, ...(forShown ? { shown } : {}) } : { who, title })) return onClose()
    } catch (e) {
      console.error(e)
      useStore.getState().toast('That did not work. Try again.')
    }
    setBusy(false)
  }
  return (
    <Modal
      title={`New ${what}`}
      onClose={onClose}
      draft={way === 'client'}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!ready || busy} onClick={() => void start()} data-tour="paper-start">
            {busy ? 'Opening…' : `Start the ${what}`}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Seg
          value={kind}
          onChange={setKind}
          options={[
            { value: 'quote', label: 'A quote' },
            { value: 'invoice', label: 'An invoice' },
          ]}
        />
        {jobs.length > 0 && (
          <div className="grid c2 kind-two">
            <button className={`card click kind-card ${way === 'job' ? 'sel' : ''}`} aria-pressed={way === 'job'} onClick={() => setWay('job')}>
              <Building2 size={20} />
              <span className="bold">For a build</span>
              <span className="small muted">Choose one of yours.</span>
            </button>
            <button className={`card click kind-card ${way === 'client' ? 'sel' : ''}`} aria-pressed={way === 'client'} onClick={() => setWay('client')}>
              <UserRound size={20} />
              <span className="bold">Straight to a client</span>
              <span className="small muted">No build and no account needed.</span>
            </button>
          </div>
        )}
        {way === 'job' ? (
          <>
            {the && !looking ? (
              <>
                <div className="pick-jobs">
                  <button className="pick-job on" onClick={() => setLooking(true)} title="Choose another build">
                    <JobWords m={the} />
                    <span className="chip accent">Change</span>
                  </button>
                </div>
                <Text label="What it is for" value={title} placeholder={`Leave empty to use ${shown.length && forShown ? 'what is shown on the drawing' : 'the name of the build'}`} onChange={setTitle} />
                {shown.length > 0 && <Toggle label={`Price the ${shown.length === 1 ? 'thing' : `${shown.length} things`} proposed on the drawing`} checked={forShown} onChange={setForShown} />}
              </>
            ) : (
              <>
                {jobs.length > 5 && <FindBox value={typed} onChange={setTyped} placeholder="Its name, address or client" label="Find a build" />}
                <div className="pick-jobs" aria-label="Which build">
                  <Some rows={found} first={8} every={typed}>
                    {(rows) =>
                      rows.map((m) => (
                        <button
                          key={m.id}
                          className={`pick-job ${picked === m.id ? 'on' : ''}`}
                          onClick={() => {
                            setPicked(m.id)
                            setLooking(false)
                            setTyped('')
                          }}
                        >
                          <JobWords m={m} />
                          <ChevronRight size={17} color="var(--muted)" />
                        </button>
                      ))
                    }
                  </Some>
                  {!found.length && <p className="small muted">No build matches that.</p>}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <Text label="What it is for" value={title} placeholder="Such as: new cooker circuit" onChange={setTitle} />
            <WhoBox label="Client" folded value={who} onChange={setWho} />
            <p className="tiny faint">All of it can be filled in or changed later. If it turns into a proper job, you can draw it from there.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
