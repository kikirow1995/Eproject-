// Quotes and invoices for every job, in one list: what is out, what is owed, and what is late. A new one
// can be for a job, or go straight to somebody there is no job for.

import { Building2, ChevronRight, Eye, FileText, Pencil, Plus, ReceiptText, Search, Send, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { accountsOn } from '../account/config'
import { monthOf, underHeadings, type Heading } from '../model/arrange'
import { byName, folderOf, isAway, pathName } from '../model/filing'
import { addPaper, findPapers, owing, paperId, paperJob, paperRows, STATE_WORD, type PaperKind, type PaperRow } from '../model/papers'
import { fmtDate } from '../model/progress'
import { money, tradeOf } from '../model/quote'
import { freshPapers, useStore, wayBack } from '../model/store'
import type { Filing, ID, Project, ProjectMeta } from '../model/types'
import { useKept } from '../platform/kept'
import { Chips, FindBox, Pick, Some, Under } from '../ui/Arrange'
import { buildOf } from '../model/backup'
import { CompanyStrip } from '../ui/Company'
import { Empty, Field, Modal, Seg, Text } from '../ui/kit'
import { useFiling } from './jobs'
import { lookAtPaper, openPaper, sendPaper, setTrade, type PaperAt } from './papers'
import './work.css'

const TONE: Record<PaperRow['state'], string> = { draft: '', waiting: 'blue', accepted: 'ok', invoiced: '', declined: '', old: 'warn', owed: 'warn', late: 'bad', paid: 'ok' }
const at = (r: PaperRow): PaperAt => ({ job: r.job.id, paper: r.line.id, kind: r.kind })
type Show = 'all' | PaperKind | 'draft' | 'waiting' | 'owed' | 'late'
type By = 'when' | 'client' | 'state' | 'job' | 'folder' | 'none'
const BY: { value: By; label: string }[] = [
  { value: 'when', label: 'Month' },
  { value: 'client', label: 'Customer' },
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
  { value: 'client', label: 'Customer, A to Z' },
  { value: 'number', label: 'Number' },
]
const values = <T extends string>(x: readonly { value: T }[]) => x.map((o) => o.value)
/** The ones that something has to be done about come first. */
const STATES: PaperRow['state'][] = ['late', 'owed', 'draft', 'waiting', 'old', 'accepted', 'invoiced', 'paid', 'declined']

function headingOf(r: PaperRow, by: Exclude<By, 'none'>, f: Filing): Heading {
  if (by === 'when') return monthOf(r.date)
  if (by === 'client') return r.who.trim() ? { label: r.who } : { label: 'No customer yet', at: 1 }
  if (by === 'state') return { label: STATE_WORD[r.state], at: STATES.indexOf(r.state) }
  if (by === 'job') return { label: r.job.name || 'No name', key: r.job.id }
  const at = folderOf(f, r.job.id)
  return at ? { label: pathName(f, at) } : isAway(f, r.job.id) ? { label: 'Jobs in the archive', at: 2 } : { label: 'Not in a folder', at: 1 }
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
/** What was invoiced in the ones under a heading. */
const billed = (rows: readonly PaperRow[]) => rows.reduce((a, r) => a + (r.kind === 'invoice' ? r.total : 0), 0)

export function PapersScreen() {
  const index = useStore((s) => s.index)
  const [typed, setTyped] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [making, setMaking] = useState<PaperKind>()
  const [busy, setBusy] = useState('')
  const [by, setBy] = useKept<By>('papers-by', 'when', values(BY))
  const [order, setOrder] = useKept<Order>('papers-order', 'new', values(ORDER))
  const f = useFiling()
  useEffect(() => void freshPapers(), [])
  const all = useMemo(() => paperRows(index), [index])
  const sums = useMemo(() => owing(all), [all])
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
  const doing = (key: string, work: Promise<unknown>) => {
    setBusy(key)
    void work.finally(() => setBusy(''))
  }
  const line = (r: PaperRow) => (
    <div key={r.key} className="card tight paper-row" data-paper={r.key}>
      <button className="paper-main" onClick={() => void openPaper(at(r))}>
        <span className="proj-ico">{r.kind === 'invoice' ? <ReceiptText size={18} /> : <FileText size={18} />}</span>
        <span className="paper-words">
          <span className="bold ellipsis">{r.title}</span>
          <span className="tiny muted ellipsis">{[`${r.kind === 'invoice' ? 'Invoice' : 'Quote'} ${r.no}`.trim(), r.who, r.line.title ? r.job.name : '', fmtDate(r.date)].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="paper-sum">
          <b>{money(r.kind === 'invoice' && r.left ? r.left : r.total)}</b>
          <span className={`chip ${TONE[r.state]}`}>{STATE_WORD[r.state]}</span>
        </span>
      </button>
      <span className="paper-acts">
        <button className="btn sm" disabled={busy === r.key} onClick={() => doing(r.key, lookAtPaper(at(r)))}>
          <Eye size={15} /> {busy === r.key ? 'Opening…' : 'See the PDF'}
        </button>
        <button className="btn sm" onClick={() => sendPaper(at(r))}>
          <Send size={15} /> Send
        </button>
        <button className="btn sm" onClick={() => void openPaper(at(r))}>
          <Pencil size={15} /> Change
        </button>
      </span>
    </div>
  )
  const lines = (list: readonly PaperRow[]) => (
    <Some rows={list} every={`${by}:${order}:${on}:${typed}`}>
      {(some) => <div className="col gap8">{some.map(line)}</div>}
    </Some>
  )
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Quotes and invoices</div>
        <span className="grow" />
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }}>
          <CompanyStrip ask />
          <div className="paper-new">
            <button className="btn primary lg" onClick={() => setMaking('quote')} data-tour="new-quote">
              <Plus size={18} /> New quote
            </button>
            <button className="btn lg" onClick={() => setMaking('invoice')} data-tour="new-invoice">
              <Plus size={18} /> New invoice
            </button>
          </div>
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
          {all.length > 3 && <FindBox value={typed} onChange={setTyped} placeholder="A name, a number, a job…" label="Find a quote or an invoice" />}
          {all.length > 1 && <Chips label="Which to show" value={on} onChange={setShow} all={chips.map((c) => ({ ...c, n: n(c.id) }))} />}
          {all.length > 3 && (
            <div className="arr" data-tour="papers-arrange">
              <Pick label="Show by" value={by} onChange={setBy} options={BY} />
              <Pick label="Order" value={order} onChange={setOrder} options={ORDER} />
            </div>
          )}
          {!all.length && <Empty icon={<ReceiptText size={28} />} title="No quotes or invoices yet" text="Make one for a job, priced from its drawing if there is one, or just type in what it is for and send it straight to somebody." />}
          {all.length > 0 && !rows.length && <p className="small muted">Nothing here matches that.</p>}
          {groups
            ? groups.map((g) => (
                <Under key={`${by}:${g.key}`} label={g.label} n={g.rows.length} extra={billed(g.rows) > 0 && <span className="small muted nowrap">{money(billed(g.rows))} invoiced</span>}>
                  {lines(g.rows)}
                </Under>
              ))
            : lines(rows)}
        </div>
      </div>
      {making && <NewPaper kind={making} onClose={() => setMaking(undefined)} />}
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

interface Known {
  key: string
  name: string
  sub: string
  /** Where the rest of their details are. */
  job?: ID
  email?: string
}

/** A job in a list to pick from. */
const JobWords = ({ m }: { m: ProjectMeta }) => (
  <>
    <span className="paper-words">
      <span className="bold ellipsis">{m.name}</span>
      <span className="tiny muted ellipsis">{[m.clientName, m.siteAddress.replace(/\s*\n\s*/g, ', ')].filter(Boolean).join(' · ') || 'No client or address yet'}</span>
    </span>
    {!!m.papers?.length && <span className="tiny muted nowrap">{m.papers.length === 1 ? 'has 1' : `has ${m.papers.length}`}</span>}
  </>
)

/** What a new one is for: a job, picked from a list, or somebody there is no job for. */
export function NewPaper({ kind: first, job, onClose }: { kind: PaperKind; job?: ID; onClose: () => void }) {
  const index = useStore((s) => s.index)
  const here = useStore((s) => (s.ui.screen === 'project' && s.project && !s.project.shared && s.project.only !== 'paper' ? s.project.id : undefined))
  const jobs = index.filter((m) => !m.sharedBy && m.only !== 'paper')
  const [kind, setKind] = useState(first)
  const [way, setWay] = useState<'job' | 'client'>(jobs.length ? 'job' : 'client')
  const [picked, setPicked] = useState<ID | undefined>(job ?? here)
  /** The list of jobs is up. Once one is picked it goes, and the rest of the dialog is no longer below the end of it. */
  const [looking, setLooking] = useState(!(job ?? here))
  const [typed, setTyped] = useState('')
  const [title, setTitle] = useState('')
  const [who, setWho] = useState({ name: '', email: '', phone: '', address: '', postcode: '' })
  const [chosen, setChosen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [people, setPeople] = useState<{ name: string; email: string }[]>([])
  useEffect(() => {
    if (!accountsOn) return
    let live = true
    void import('../account/share')
      .then((m) => m.contacts())
      .then((x) => live && setPeople(x.filter((c) => c.kind === 'customer')))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  const found = jobs.filter((m) => words.every((w) => `${m.name} ${m.siteAddress} ${m.clientName} ${m.ref}`.toLowerCase().includes(w)))
  const the = jobs.find((m) => m.id === picked)
  // people there has been work for before, as their name is typed
  const like = who.name.trim().toLowerCase()
  const known: Known[] = []
  if (like.length > 1 && !chosen) {
    for (const x of people) if (`${x.name} ${x.email}`.toLowerCase().includes(like)) known.push({ key: x.email, name: x.name || x.email, sub: x.email, email: x.email })
    for (const m of index) if (!m.sharedBy && m.clientName.toLowerCase().includes(like) && !known.some((k) => k.name.toLowerCase() === m.clientName.trim().toLowerCase())) known.push({ key: m.id, name: m.clientName.trim(), sub: m.siteAddress.split('\n')[0], job: m.id })
  }
  const take = async (k: Known) => {
    setChosen(true)
    const c = k.job ? (await buildOf(k.job))?.client : undefined
    setWho((w) => (c ? { name: c.name, email: c.email, phone: c.phone, address: c.address, postcode: c.postcode } : { ...w, name: k.name === k.email ? '' : k.name, email: k.email ?? w.email }))
  }
  const what = kind === 'invoice' ? 'invoice' : 'quote'
  const ready = way === 'job' ? !!picked : !!(who.name.trim() || who.email.trim() || title.trim())

  const start = async () => {
    const st = useStore.getState()
    setBusy(true)
    try {
      const from = wayBack(st)
      const t = tradeOf(st.settings)
      let id: ID | undefined
      const put = (d: Project) => void (id = paperId(addPaper(d, kind, t, way === 'job' ? title : '')))
      if (way === 'job') {
        if ((st.own ?? st.project)?.id !== picked) await st.openProject(picked!)
        if (useStore.getState().project?.id !== picked) return setBusy(false)
        st.mutate(put)
      } else {
        await st.createProject('', false, undefined, (d) => {
          paperJob(d, { name: who.name.trim(), email: who.email.trim(), phone: who.phone.trim(), address: who.address.trim(), postcode: who.postcode.trim() }, title)
          put(d)
        })
      }
      if (!id) return setBusy(false)
      setTrade((x) => void (kind === 'invoice' ? x.invoiceSeq++ : x.quoteSeq++))
      st.setUi({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: kind, paperId: id, from })
      onClose()
    } catch (e) {
      console.error(e)
      setBusy(false)
      st.toast('That did not work. Please try again.')
    }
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
        <div className="grid c2 kind-two">
          <button className={`card click kind-card ${way === 'job' ? 'sel' : ''}`} aria-pressed={way === 'job'} onClick={() => setWay('job')} disabled={!jobs.length}>
            <Building2 size={20} />
            <span className="bold">For a job</span>
            <span className="small muted">{jobs.length ? 'Pick one of yours.' : 'You have no jobs yet.'}</span>
          </button>
          <button className={`card click kind-card ${way === 'client' ? 'sel' : ''}`} aria-pressed={way === 'client'} onClick={() => setWay('client')}>
            <UserRound size={20} />
            <span className="bold">Straight to a client</span>
            <span className="small muted">No job and no account needed.</span>
          </button>
        </div>
        {way === 'job' ? (
          <>
            {the && !looking ? (
              <>
                <div className="pick-jobs">
                  <button className="pick-job on" onClick={() => setLooking(true)} title="Pick another job">
                    <JobWords m={the} />
                    <span className="chip accent">Change</span>
                  </button>
                </div>
                <Text label="What it is for" value={title} placeholder="Leave empty to use the name of the job" onChange={setTitle} />
              </>
            ) : (
              <>
                {jobs.length > 5 && (
                  <label className="paper-find">
                    <Search size={16} />
                    <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find a job: its name, address or client" aria-label="Find a job" />
                  </label>
                )}
                <div className="pick-jobs" aria-label="Which job">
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
                  {!found.length && <p className="small muted">No job matches that.</p>}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <Text label="What it is for" value={title} placeholder="Such as: new cooker circuit" onChange={setTitle} />
            <Field label="Their name">
              <input
                value={who.name}
                autoComplete="off"
                onChange={(e) => {
                  setChosen(false)
                  setWho({ ...who, name: e.target.value })
                }}
              />
            </Field>
            {known.length > 0 && (
              <div className="pick-jobs">
                {known.slice(0, 6).map((k) => (
                  <button key={k.key} className="pick-job" onClick={() => void take(k)}>
                    <UserRound size={16} />
                    <span className="paper-words">
                      <span className="bold ellipsis">{k.name}</span>
                      {k.sub && <span className="tiny muted ellipsis">{k.sub}</span>}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="grid c2">
              <Text label="Email" type="email" value={who.email} onChange={(v) => setWho({ ...who, email: v })} />
              <Text label="Phone" type="tel" value={who.phone} onChange={(v) => setWho({ ...who, phone: v })} />
              <Text label="Address" className="span2" area rows={2} value={who.address} onChange={(v) => setWho({ ...who, address: v })} />
              <Text label="Postcode" value={who.postcode} onChange={(v) => setWho({ ...who, postcode: v })} />
            </div>
            <p className="tiny faint">All of it can be filled in or changed later. If it turns into a proper job, you can draw it from there.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
