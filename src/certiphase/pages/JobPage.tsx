// One job, and everything there is about it.

import { Archive, ArchiveRestore, Ban, BriefcaseBusiness, CalendarPlus, Camera, CheckCheck, ChevronRight, Clock, Copy, FileDown, FolderDown, MessageSquare, NotebookPen, Pencil, Plus, ReceiptText, RotateCcw, Send, Star, Trash2 } from 'lucide-react'
import { Fragment, type ReactNode, useMemo, useState } from 'react'
import { clockOn, deleteJob, useOn } from '../data/acts'
import { firstInvoice, invoiceIt, invoiceOn, type Priced, UNPRICED } from '../data/doing'
import { add, change, del, set, useChoices, useCp, useFull, useHas, useMakes, useMe, useRow, useRows } from '../data/store'
import { MATERIAL_STATE, TIME_KIND } from '../model/choices'
import { isPaper, isPutAway, isSnap } from '../model/archive'
import { boughtFor, costOf, isBought, isHourly, type Piece, termsOf, withMarkup } from '../model/charge'
import { total, worked } from '../model/hours'
import { asItStood, byNewest, called, howMany, inOneLine, isDone, isLive, midway, placeOf, STATUS } from '../model/jobs'
import { lateSaid } from '../model/invoice'
import { balance, owed, pounds, rateOf, VAT_RATES, vatAt } from '../model/money'
import { NONE, profits } from '../model/profit'
import type { Filed, ID, Job, Status } from '../model/types'
import { isFree } from '../model/unpaid'
import { ago, dated, dayOf, daysBetween, full, long, near, short, span, timeOf, timesSaid, today } from '../model/when'
import { Btn, Card, Choose, cls, Empty, Face, Faces, Field, Item, Live, Name, Note, oneOf, Pill, Pounds, Seg, Sheet, StatusPill, sure, Tick, useDay, useNow, useSome } from '../ui/kit'
import { useDropped } from '../ui/dropped'
import { Dotted, JobNo, Place, useClientOf, Ways } from '../ui/jobbits'
import { LiveDay } from '../ui/liveday'
import { close, go, oops, open, say, turn, useNav } from '../ui/nav'
import { LateFor, useInvoices } from '../ui/owing'
import { PHOTO_KINDS, SeeFile, Shots } from '../ui/photos'
import { Scenes } from '../ui/scenes'
import { SendBy } from '../ui/send'
import { FILE_KIND } from '../model/choices'
import { Stars } from '../ui/bonusbits'
import { BookIn, putJob } from './BookIn'
import { Feed, Figure } from './BossHome'
import { AssignClient, EditJob } from './JobForm'
import { CertForm } from './CertForm'
import { AddMaterial, AddNote, AddPapers, BillRow, inFull, PhotosFor, useSees } from './JobSheets'
import { ArchiveSheet, AttachCerts, bringBack, bringCert, InArchive, JobFile, useIssued } from './ArchiveSheet'
import { FromEProject, Invoices, percent, Pricing, reprice, Statement, WhereItStands } from './Charges'
import { InEProject } from './Linked'
import { CostRow } from './Money'
import { PaidCard, TakePayment, usePaid } from './Payments'
import { ReceiptForm } from './Receipt'
import { AddReview, DocsOn, InvoiceButton, InvoicePaper, JobFigures, leftOver, MessageSheet, openWrap, QuotesFor, ReportSheet } from './later'
import { TimeForm } from './Times'

/** The photos and the documents on a job, the newest first. */
const useFiled = (job: ID | undefined): { photos: Filed[]; papers: Filed[] } => {
  const files = useRows('files')
  return useMemo(() => {
    const on = files.filter((f) => f.job_id === job).sort(byNewest)
    return { photos: on.filter(isSnap), papers: on.filter(isPaper) }
  }, [files, job])
}
/**
 * Clocked in to it from here, with the way back to whatever they were on before. The job goes back to how it stood with that. In an account that has not
 * been brought up to date it stays as it is, and only the creator can put it back.
 */
function clockIn(job: Job, boss: boolean): void {
  if (leftOver()) return
  const undo = clockOn(job.id)
  say('Clocked in', { name: 'Undo', act: () => (undo(), boss && !useCp.getState().latest && set('jobs', job.id, asItStood(job))) })
}
/** What is on a job in the archive can only be changed by the creator. */
const useLocked = (job: Job) => !useMe().boss && isPutAway(job)

const TABS = ['job', 'notes', 'photos', 'materials', 'time', 'certs', 'money', 'history'] as const
type Tab = (typeof TABS)[number]

export function JobPage() {
  const at = useNav((s) => s.at)
  const me = useMe()
  const job = useRow('jobs', at.id)
  const { photos, papers } = useFiled(at.id)
  const notes = useRows('notes').filter((n) => n.job_id === at.id)
  const makes = useMakes()
  if (!job) return <div className="cp-page"><Card><Empty icon={<BriefcaseBusiness />} title="Job not found" more={<Btn onClick={() => go('jobs')}>Jobs</Btn>}>The job may have been deleted, or you may no longer be assigned to it.</Empty></Card></div>
  const tab = oneOf(at.tab, me.boss ? TABS : TABS.slice(0, makes ? 7 : 6), 'job')
  const n = (x: number) => (x ? <span className="cp-3 cp-num">{x}</span> : null)
  return (
    <div className="cp-page">
      <Top job={job} />
      {isPutAway(job) && <InArchive job={job} />}
      <Seg
        full
        label="Job sections"
        value={tab}
        set={(t) => turn({ tab: t })}
        options={[
          ['job', 'Overview'],
          ['notes', <>Notes {n(notes.length)}</>],
          ['photos', <>Photos {n(photos.length)}</>],
          ['materials', 'Materials'],
          ['time', 'Labour'],
          ['certs', 'Certificates'],
          ...(makes ? ([['money', 'Financials']] as [Tab, ReactNode][]) : []),
          ...(me.boss ? ([['history', 'Activity']] as [Tab, ReactNode][]) : []),
        ]}
      />
      {tab === 'job' && <Overview job={job} />}
      {tab === 'notes' && <Notes job={job} />}
      {tab === 'photos' && <Photos job={job} photos={photos} papers={papers} />}
      {tab === 'materials' && <Materials job={job} />}
      {tab === 'time' && <Times job={job} />}
      {tab === 'certs' && <Certs job={job} />}
      {tab === 'money' && (me.boss ? <MoneyFor job={job} /> : <MoneyMine job={job} />)}
      {tab === 'history' && me.boss && <Card><Feed job={job.id} most={200} /></Card>}
    </div>
  )
}

function Top({ job }: { job: Job }) {
  const me = useMe()
  const makes = useMakes()
  const c = useClientOf(job)
  const on = useOn()
  const here = on?.job_id === job.id
  const day = useDay()
  const late = Math.max(0, ...useInvoices(me.boss ? job.id : undefined).map((x) => (x.left > 0 ? daysBetween(x.due, day) : 0)))
  return (
    <header className="cp-job-top">
      <div className="cp-grow">
        <div className="cp-row wrap" style={{ marginBottom: 6 }}>
          <JobNo big no={job.number} />
          <StatusPill status={job.status} />
          {job.urgent && <Pill look="bad">Urgent</Pill>}
          {late > 0 && <Pill look="bad">Payment {lateSaid(late)}</Pill>}
          {job.returns > 0 && isLive(job) && <Pill look="line">{job.returns} {job.returns === 1 ? 'return visit' : 'return visits'}</Pill>}
        </div>
        <h1 className="cp-title">{called(job, c)}</h1>
        <p className="cp-2" style={{ marginTop: 3 }}>{[c?.name, job.site, inOneLine(placeOf(job, c))].filter(Boolean).join(' · ') || 'No client assigned'}</p>
      </div>
      <div className="cp-btns">
        {me.boss ? <BossDoes job={job} /> : here ? (
          <Btn as="lead" onClick={() => openWrap(job)}><CheckCheck size={17} />Update status</Btn>
        ) : isLive(job) ? (
          <>
            <Btn as="lead" onClick={() => clockIn(job, false)}><Clock size={17} />Clock in to job</Btn>
            <Btn onClick={() => openWrap(job)}>Update status</Btn>
          </>
        ) : (
          job.status === 'finished' && <Btn onClick={() => openWrap(job, 'unfinished')}><RotateCcw size={16} />Reopen job</Btn>
        )}
        {!me.boss && !isPutAway(job) && (
          <>
            <Btn onClick={() => open(<PhotosFor job={job} />)}><Camera size={16} />Add photos</Btn>
            <Btn onClick={() => open(<ReceiptForm job={job.id} />)}><ReceiptText size={16} />Add receipt</Btn>
          </>
        )}
        {!me.boss && makes && <Btn onClick={() => open(<ReportSheet job={job} />)}><FileDown size={16} /><span className="cp-wide-only">Job report</span><span className="cp-phone-only">Report</span></Btn>}
      </div>
    </header>
  )
}

/** What the creator is likely to want next, which goes by how the job stands. */
function BossDoes({ job }: { job: Job }) {
  const on = useOn()
  const been = useRows('times').some((t) => t.job_id === job.id)
  return (
    <>
      {(job.status === 'new' || job.status === 'unfinished') && <Btn as="lead" onClick={() => open(<BookIn job={job.id} />)}><CalendarPlus size={16} />Schedule visit</Btn>}
      {/* somebody has been there with nothing scheduled: whether it is finished is still to be said */}
      {been && (job.status === 'new' || job.status === 'unfinished') && <Btn onClick={() => openWrap(job)}>Update status</Btn>}
      {job.status === 'finished' && <Btn as="lead" onClick={() => open(<ArchiveSheet job={job.id} />)}><Archive size={16} />Archive job</Btn>}
      {(job.status === 'booked' || job.status === 'going') && (on?.job_id === job.id ? <Btn as="lead" onClick={() => openWrap(job)}>Update status</Btn> : <Btn as="lead" onClick={() => openWrap(job, 'finished')}><CheckCheck size={16} />Mark as completed</Btn>)}
      {job.status !== 'closed' && <Btn onClick={() => open(<EditJob job={job} />)}><Pencil size={16} />Edit</Btn>}
      {/* once it is done, what is most often still to be put right */}
      {(job.status === 'finished' || job.status === 'closed') && <Btn onClick={() => open(<JobFigures job={job} />)}><Clock size={16} />Edit hours and costs</Btn>}
      <Btn onClick={() => open(<ReportSheet job={job} />)}><FileDown size={16} /><span className="cp-wide-only">Job report</span><span className="cp-phone-only">Report</span></Btn>
      <Btn onClick={() => open(<MoreFor job={job} />)}>More</Btn>
    </>
  )
}
function MoreFor({ job }: { job: Job }) {
  const on = useOn()
  const gone = job.status === 'closed'
  const m = useRow('money', job.id)
  const tasks = useRows('tasks').filter((t) => t.job_id === job.id).sort((a, b) => a.sort - b.sort)
  const put = (status: Status) => {
    close()
    if (status === 'closed') return open(<ArchiveSheet job={job.id} />)
    putJob(job, status)
  }
  /** Another like it: what it is, how it is charged and what there is to do, and nothing that has been done, invoiced or paid. */
  const twice = () => {
    const { id: _i, created_at: _c, updated_at: _u, number: _n, status: _s, finished_at: _f, finished_by: _fb, closed_at: _cl, filed: _fi, returns: _r, eproject: _e, explain: _x, by_id: _b, due_on: _d, ...rest } = job
    const id = add('jobs', rest)
    if (isHourly(m)) add('money', { id, basis: 'hourly', rate_pence: m!.rate_pence, markup: m!.markup, vat_rate: m!.vat_rate })
    else if (m && m.quote_pence !== null) add('money', { id, quote_pence: m.quote_pence })
    tasks.forEach((t, sort) => add('tasks', { job_id: id, text: t.text, sort }))
    close()
    go('job', { id })
    say('Job duplicated with a new job number', { name: 'Undo', act: () => (go('job', { id: job.id }), del('jobs', id)) })
  }
  return (
    <Sheet mid title={job.number}>
      {gone ? <p className="cp-2">This job is in the archive. Restore it to change its status or delete it.</p> : <Choose label="Status" value={job.status} set={put} options={(Object.keys(STATUS) as Status[]).map((s) => [s, STATUS[s].name])} />}
      <div className="cp-col tight">
        {isLive(job) && on?.job_id !== job.id && <Btn full onClick={() => (close(), clockIn(job, true))}><Clock size={16} />Clock in to this job</Btn>}
        {gone && <Btn full onClick={() => (close(), bringBack(job))}><ArchiveRestore size={16} />Restore from archive</Btn>}
        {!isPutAway(job) && <Btn full onClick={() => (close(), open(<BookIn job={job.id} />))}><CalendarPlus size={16} />Schedule another visit</Btn>}
        <Btn full onClick={() => (close(), open(<JobFile job={job} />))}><FolderDown size={16} />Download complete job file</Btn>
        <Btn full onClick={() => (close(), open(<AddReview job={job.id} />))}><Star size={16} />Add customer review</Btn>
        <Btn full onClick={twice}><Copy size={16} />Duplicate job</Btn>
        {!isPutAway(job) && <Btn full onClick={() => put('cancelled')}><Ban size={16} />Cancel job</Btn>}
        {!gone && <Btn full as="bad" onClick={() => sure({ title: `Delete ${job.number}?`, children: `Its visits, notes, photos, materials, certificates, invoices and payments will be permanently deleted. Recorded hours, expenses and supplier invoices are kept${job.eproject ? ', and so is its EProject project' : ''}. To keep a record of the job, cancel it instead.`, yes: 'Delete job', as: 'stop', act: () => (deleteJob(job.id), go('jobs'), say(`${job.number} deleted`)) })}><Trash2 size={16} />Delete job</Btn>}
      </div>
    </Sheet>
  )
}

function Overview({ job }: { job: Job }) {
  const me = useMe()
  const makes = useMakes()
  const c = useClientOf(job)
  const p = placeOf(job, c)
  const signed = useRows('files').filter((f) => f.job_id === job.id && f.kind === 'signature')
  return (
    <>
    {me.boss && <WhereItStands job={job} />}
    <div className="cp-cols">
      <div className="cp-col">
        <Card title="Description of work" more={job.kind && <Pill>{job.kind}</Pill>}>
          {job.about ? <p className="cp-words">{job.about}</p> : <p className="cp-3">No description added.</p>}
          {job.access && <div style={{ marginTop: 14 }}><Note as="info"><b className="cp-b">Access notes</b><div className="cp-words">{job.access}</div></Note></div>}
        </Card>
        <Scenes job={job} />
        <Tasks job={job} />
        <Pictures job={job} />
        <Notes job={job} few />
        {signed.length > 0 && <Card title="Customer acceptance"><Shots files={signed} /><p className="cp-2 cp-sm" style={{ marginTop: 8 }}>{signed[0].caption}, {full(dayOf(signed[0].created_at))}</p></Card>}
      </div>
      <div className="cp-col">
        <Card title="Site" more={me.boss && c && <Btn small as="plain" onClick={() => go('client', { id: c.id })}>{c.name}<ChevronRight size={16} /></Btn>}>
          <div className="cp-col">
            <Place job={job} />
            {(p.contact || p.phone) && (
              <dl className="cp-dl">
                {p.contact && (<><dt>Contact</dt><dd>{p.contact}</dd></>)}
                {p.phone && (<><dt>Phone</dt><dd>{p.phone}</dd></>)}
                {me.boss && c?.email && (<><dt>Email</dt><dd>{c.email}</dd></>)}
              </dl>
            )}
            {c?.notes && <p className="cp-2 cp-sm cp-words">{c.notes}</p>}
            <div className="cp-btns"><Ways job={job} small /></div>
            {me.boss && !c && <Btn small onClick={() => open(<AssignClient job={job} />)}><Plus size={16} />Assign a client</Btn>}
          </div>
        </Card>
        <Visits job={job} />
        {makes && <DocsOn job={job} />}
        {job.staff.length > 0 && (
          <Card title="Assigned employees">
            <div className="cp-col tight">{job.staff.map((s) => <div key={s} className="cp-row"><Face who={s} size="s" /><Name who={s} /></div>)}</div>
          </Card>
        )}
        <InEProject job={job} />
        {me.boss && isDone(job) && <AskReview job={job} />}
      </div>
    </div>
    </>
  )
}

/** Every visit, in the order they come. A job that goes on for months begins at the last two that have been, with the rest a press away. */
function Visits({ job }: { job: Job }) {
  const me = useMe()
  const now = new Date(useNow()).toISOString()
  const visits = useRows('visits').filter((v) => v.job_id === job.id).sort((a, b) => (a.starts < b.starts ? -1 : 1))
  const [every, setEvery] = useState(false)
  const past = every || visits.length <= 8 ? 0 : Math.max(0, visits.filter((v) => v.ends < now).length - 2)
  const [shown, more] = useSome(visits.slice(past), 12)
  return (
    <Card className="none" title="Visits" more={me.boss && !isPutAway(job) && <Btn small onClick={() => open(<BookIn job={job.id} />)}><CalendarPlus size={16} />Schedule</Btn>}>
      {job.due_on && job.status !== 'cancelled' && <p className={cls('cp-sm', job.due_on < today() && isLive(job) ? 'cp-late' : 'cp-2')} style={{ padding: '10px 16px', borderBottom: '1px solid var(--line)' }}>Due by {long(job.due_on)}</p>}
      {past > 0 && <button type="button" className="cp-show-more" style={{ borderTop: 0, borderBottom: '1px solid var(--line)', borderRadius: 0 }} onClick={() => setEvery(true)}>Show {past} earlier {past === 1 ? 'visit' : 'visits'}</button>}
      {shown.length ? (
        <div className="cp-list">
          {shown.map((v) => (
            <Item key={v.id} press={me.boss ? () => open(<BookIn was={v} />) : undefined}>
              <span className={cls('cp-grow', v.ends < now && 'cp-2')}>
                <span className="cp-b">{near(dayOf(v.starts))}</span>
                <span className="cp-sm" style={{ display: 'block' }}>{v.all_day ? 'All day' : timesSaid(v)}{v.notes && ` · ${v.notes}`}</span>
              </span>
              <Faces who={v.staff} />
            </Item>
          ))}
        </div>
      ) : <Empty title="No visits scheduled" />}
      {more}
    </Card>
  )
}

function AskReview({ job }: { job: Job }) {
  const c = useClientOf(job)
  const choices = useChoices()
  const reviews = useRows('reviews').filter((r) => r.job_id === job.id)
  if (reviews.length)
    return (
      <Card title="Customer review">
        {reviews.map((r) => (
          <blockquote key={r.id} className="cp-quote" style={{ marginTop: 0 }}>
            <Stars n={r.stars} />
            {r.text && <p>{r.text}</p>}
            <cite>{r.who}</cite>
          </blockquote>
        ))}
      </Card>
    )
  const words = `Hello, thank you for choosing ${choices.company.name}${job.title ? ` for your ${midway(job.title)}` : ''}. If you were happy with our work, we would be grateful for a short review: ${choices.review}`
  return (
    <Card title="Request a review">
      <p className="cp-2 cp-sm" style={{ marginBottom: 12 }}>{choices.review ? 'Send the customer a link to your review page. Reviews you record here count towards employee bonuses.' : 'Add your review page link in Settings to send it to customers from here.'}</p>
      <div className="cp-btns">
        {!choices.review && <Btn small onClick={() => go('settings', { tab: 'company' })}>Add link</Btn>}
        {choices.review && <SendBy small to={{ phone: placeOf(job, c).phone, email: c?.email ?? '' }} subject={`Thank you from ${choices.company.name}`} words={words} />}
        <Btn small onClick={() => open(<AddReview job={job.id} />)}><Star size={16} />Record review</Btn>
      </div>
    </Card>
  )
}

function Tasks({ job }: { job: Job }) {
  const me = useMe()
  const list = useRows('tasks').filter((t) => t.job_id === job.id).sort((a, b) => a.sort - b.sort || (a.created_at < b.created_at ? -1 : 1))
  const [text, setText] = useState('')
  const put = () => {
    if (!text.trim()) return
    add('tasks', { job_id: job.id, text: text.trim(), sort: (list.at(-1)?.sort ?? 0) + 1 })
    setText('')
  }
  const done = list.filter((t) => t.done_at).length
  const locked = useLocked(job)
  if (isPutAway(job) && !list.length) return null
  return (
    <Card title="Checklist" more={list.length > 0 && <span className="cp-2 cp-sm cp-num">{done} of {list.length}</span>}>
      {list.map((t) => (
        <div className="cp-row" key={t.id}>
          <Tick on={!!t.done_at} set={(on) => !locked && set('tasks', t.id, { done_at: on ? new Date().toISOString() : null })}>
            <span className="cp-strike">{t.text}</span>
          </Tick>
          {!locked && (me.boss || t.by_id === me.id) && <Btn small as="plain" icon="Remove item" onClick={() => (del('tasks', t.id), say('Item removed', { name: 'Undo', act: () => add('tasks', t) }))}><Trash2 size={16} /></Btn>}
        </div>
      ))}
      {!locked && <form className="cp-row" style={{ marginTop: list.length ? 8 : 0 }} onSubmit={(e) => (e.preventDefault(), put())}>
        <input className="cp-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add checklist item" aria-label="Add checklist item" enterKeyHint="done" />
        <Btn icon="Add" onClick={put} disabled={!text.trim()}><Plus size={17} /></Btn>
      </form>}
    </Card>
  )
}

function Notes({ job, few }: { job: Job; few?: boolean }) {
  const me = useMe()
  const all = useRows('notes').filter((n) => n.job_id === job.id).sort(byNewest)
  const [most, more] = useSome(all, 30)
  const list = few ? all.slice(0, 2) : most
  const locked = useLocked(job)
  return (
    <Card title={few ? 'Recent notes' : 'Notes'} more={!locked && <Btn small onClick={() => open(<AddNote job={job.id} />)}><NotebookPen size={16} />Add note</Btn>}>
      {list.length ? (
        <div className="cp-col">
          {list.map((n) => (
            <article key={n.id} className="cp-row top" style={{ gap: 12 }}>
              <Face who={n.by_id} />
              <div className="cp-grow">
                <div className="cp-row wrap" style={{ gap: '2px 8px' }}>
                  <b className="cp-b"><Name who={n.by_id} first /></b>
                  <span className="cp-3 cp-sm">{ago(n.created_at)}</span>
                  {n.outcome && <Pill look={n.outcome === 'finished' ? 'good' : 'bad'}>{n.outcome === 'finished' ? 'Completed' : 'Incomplete'}</Pill>}
                  {n.hidden && <Pill look="line">Private</Pill>}
                  {!locked && (me.boss || n.by_id === me.id) && (
                    <span className="cp-row cp-end" style={{ gap: 14 }}>
                      {n.by_id === me.id && <button type="button" className="cp-3 cp-sm cp-link" onClick={() => open(<AddNote job={job.id} was={n} />)}>Edit</button>}
                      <button type="button" className="cp-3 cp-sm cp-link" onClick={() => (del('notes', n.id), say('Note deleted', { name: 'Undo', act: () => add('notes', n) }))}>Delete</button>
                    </span>
                  )}
                </div>
                <p className="cp-words" style={{ marginTop: 3 }}>{n.text}</p>
              </div>
            </article>
          ))}
          {few ? all.length > 2 && <Btn small as="plain" onClick={() => turn({ tab: 'notes' })}>View all {all.length} notes</Btn> : more}
        </div>
      ) : (
        <p className="cp-3">No notes recorded.</p>
      )}
    </Card>
  )
}

/** The newest few, on the first page of the job. */
function Pictures({ job }: { job: Job }) {
  const all = useFiled(job.id).photos
  const locked = useLocked(job)
  return (
    <Card title="Recent photos" more={!locked && <Btn small onClick={() => open(<PhotosFor job={job} />)}><Camera size={16} />Add photos</Btn>}>
      {all.length ? <Shots files={all.slice(0, 4)} /> : <p className="cp-3">No photos uploaded.</p>}
      {all.length > 4 && <Btn small as="plain" onClick={() => turn({ tab: 'photos' })}>View all {all.length} photos</Btn>}
    </Card>
  )
}
function Photos({ job, photos, papers }: { job: Job; photos: Filed[]; papers: Filed[] }) {
  const groups = PHOTO_KINDS.map((k) => ({ k, some: photos.filter((f) => f.kind === k) })).filter((g) => g.some.length)
  const locked = useLocked(job)
  return (
    <>
      {!locked && <div className="cp-btns">
        <Btn as="lead" onClick={() => open(<PhotosFor job={job} />)}><Camera size={16} />Add photos</Btn>
        <Btn onClick={() => open(<AddPapers job={job} />)}><Plus size={16} />Upload document</Btn>
      </div>}
      {groups.map((g) => (
        <Card key={g.k} title={g.k === 'photo' ? 'Other photos' : FILE_KIND[g.k]}><Shots files={g.some} /></Card>
      ))}
      {papers.length > 0 && <Card title="Documents"><Shots files={papers} /></Card>}
      {!photos.length && !papers.length && <Card><Empty icon={<Camera />} title="No photos uploaded">Before and after photos provide a record of the work carried out.</Empty></Card>}
    </>
  )
}

/** What was used on it, and the suppliers' invoices it came on. */
function Materials({ job }: { job: Job }) {
  const me = useMe()
  const sees = useSees()
  const list = useRows('materials').filter((m) => m.job_id === job.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const bills = useRows('bills').filter((b) => b.job_id === job.id).sort(byNewest)
  // what somebody bought for it with their own money is a receipt like any other. Nobody is sent those of anybody else but the creator
  const own = useRows('costs').filter((c) => c.job_id === job.id && isBought(c)).sort(byNewest)
  const order = ['needed', 'ordered', 'got', 'used', 'spare'] as const
  const sum = bills.reduce((n, b) => n + inFull(b), 0) + own.reduce((n, c) => n + Number(c.pence), 0)
  const locked = useLocked(job)
  return (
    <div className="cp-cols even">
      <Card className="none" title="Materials" more={!locked && <Btn small onClick={() => open(<AddMaterial job={job.id} />)}><Plus size={16} />Add material</Btn>}>
        {list.length ? (
          order.filter((s) => list.some((m) => m.state === s)).map((s) => (
            <div key={s}>
              <h3 className="cp-label" style={{ padding: '10px 16px 0' }}>{MATERIAL_STATE[s]}</h3>
              <div className="cp-list">
                {list.filter((m) => m.state === s).map((m) => {
                  const b = bills.find((x) => x.id === m.bill_id)
                  return (
                    <Item key={m.id} press={() => open(<AddMaterial job={job.id} was={m} />)}>
                      <span className="cp-grow">
                        <span className="cp-b">{m.name}</span>
                        <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[m.code, b ? `${b.supplier} ${b.number}` : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="cp-num" style={{ textAlign: 'right' }}>
                        <b className="cp-b">{howMany(m)}</b>
                        {m.pence !== null && sees(m.by_id) && <span className="cp-2 cp-sm" style={{ display: 'block' }}>{pounds(costOf(m))}</span>}
                      </span>
                    </Item>
                  )
                })}
              </div>
            </div>
          ))
        ) : (
          <Empty title="No materials recorded">Record materials used, on order and still required.</Empty>
        )}
      </Card>
      <div className="cp-col">
      {me.boss && <MaterialCost job={job} />}
      <Card className="none" title="Invoices and receipts" more={!locked && <Btn small onClick={() => open(<ReceiptForm job={job.id} />)}><ReceiptText size={16} />Add receipt or invoice</Btn>}>
        {bills.length + own.length ? (
          <>
            <div className="cp-list">{bills.map((b) => <BillRow key={b.id} bill={b} />)}{own.map((c) => <CostRow key={c.id} c={c} who={me.boss} here />)}</div>
            {me.boss && <div className="cp-row far" style={{ padding: '12px 16px 16px', borderTop: '1px solid var(--line)' }}><span className="cp-2">Total including VAT</span><b className="cp-b cp-num">{pounds(sum)}</b></div>}
          </>
        ) : (
          <Empty icon={<ReceiptText />} title="No invoices or receipts">Photograph a supplier invoice or receipt to record it against this job.</Empty>
        )}
      </Card>
      </div>
    </div>
  )
}
/** What the materials have cost, and where that comes from: the prices put to them here, and the receipts. Both are added up, unless the creator has said that the receipts are only kept with the job. */
function MaterialCost({ job }: { job: Job }) {
  const all = useCp((s) => s.all)
  const can = useHas('record_only')
  const m = useRow('money', job.id)
  const terms = termsOf(m)
  const own = isHourly(m) && terms.vat === null
  const { counted, kept, listed } = boughtFor(all, job.id, own)
  const sum = (some: Piece[]) => some.reduce((n, p) => n + p.cost, 0)
  const priced = counted.filter((p) => p.t === 'materials')
  const receipts = counted.filter((p) => p.t !== 'materials')
  if (!counted.length && !kept.length) return null
  const many = (n: number) => `${n} ${n === 1 ? 'receipt' : 'receipts'}`
  /** All of them one way, with the way back. */
  const put = (some: Piece[], record_only: boolean) => {
    const back = some.map((p) => (p.t === 'bills' ? change('bills', p.id, { record_only }) : change('costs', p.id, { record_only })))
    say(record_only ? `${many(some.length)} kept as a record only` : `${many(some.length)} added to the job’s cost`, { name: 'Undo', act: () => back.forEach((undo) => undo()) })
  }
  return (
    <Card title="Cost of materials">
      <dl className="cp-dl cp-sums">
        {(priced.length > 0 || !receipts.length) && <><dt>Prices entered for materials</dt><dd>{pounds(sum(priced))}</dd></>}
        {receipts.length > 0 && <><dt>Receipts and supplier invoices</dt><dd>{pounds(sum(receipts))}</dd></>}
        {listed.length > 0 && <><dt className="cp-3">Prices of materials on them, not added again</dt><dd className="cp-3">{pounds(sum(listed))}</dd></>}
        {kept.length > 0 && <><dt className="cp-3">Kept as a record only, not added</dt><dd className="cp-3">{pounds(sum(kept))}</dd></>}
        <dt className="cp-sumrow cp-b">{own ? 'Total cost' : 'Total cost, before VAT'}</dt><dd className="cp-sumrow">{pounds(sum(counted))}</dd>
        {isHourly(m) && terms.markup > 0 && counted.length > 0 && <><dt>Charged at cost plus {percent(terms.markup)}</dt><dd>{pounds(counted.reduce((n, p) => n + withMarkup(p.cost, terms.markup), 0))}</dd></>}
      </dl>
      {can && priced.length + listed.length > 0 && receipts.length > 0 && (
        <div className="cp-col tight" style={{ marginTop: 14 }}>
          <p className="cp-2 cp-sm">{priced.length ? 'The prices and the receipts are both added to the cost of this job. If they are for the same materials, keep the receipts as a record only.' : 'The cost is what is on the receipts. To go by the prices entered for the materials instead, keep the receipts as a record only.'}</p>
          <div className="cp-btns"><Btn small onClick={() => put(receipts, true)}>Keep receipts as a record only</Btn></div>
        </div>
      )}
      {can && kept.length > 0 && !(priced.length && receipts.length) && (
        <div className="cp-col tight" style={{ marginTop: 14 }}>
          {!priced.length && <p className="cp-2 cp-sm">No price has been entered for any of the materials, so what is on these receipts is not in the cost of this job.</p>}
          <div className="cp-btns"><Btn small onClick={() => put(kept, false)}>Add receipts to the cost</Btn></div>
        </div>
      )}
    </Card>
  )
}

function Times({ job }: { job: Job }) {
  const me = useMe()
  const times = useRows('times').filter((t) => t.job_id === job.id).sort((a, b) => (a.starts < b.starts ? 1 : -1))
  const [shown, more] = useSome(times, 30)
  const people = [...new Set(times.map((t) => t.staff_id))]
  const all = total(times)
  const most = Math.max(...people.map((p) => total(times.filter((t) => t.staff_id === p))), 0.01)
  const locked = useLocked(job)
  return (
    <div className="cp-cols">
      <Card className="none" title={me.boss ? 'Recorded labour' : 'My recorded time'} more={<>{me.boss && times.some((t) => t.ends) && <Btn small onClick={() => open(<JobFigures job={job} />)}><Pencil size={15} />Edit hours</Btn>}{!locked && <Btn small onClick={() => open(<TimeForm job={job.id} />)}><Clock size={16} />Add time</Btn>}</>}>
        {times.length ? (
          <div className="cp-list">
            {shown.map((t) => (
              <Item key={t.id} press={() => open(<TimeForm was={t} />)}>
                {me.boss && <Face who={t.staff_id} size="s" />}
                <span className="cp-grow">
                  <span className="cp-b">{short(dayOf(t.starts))}</span>
                  <span className="cp-2 cp-sm" style={{ display: 'block' }}>{timeOf(t.starts)} to {t.ends ? timeOf(t.ends) : 'now'}{t.break_mins > 0 && `, ${t.break_mins} min break`}{t.kind !== 'job' && ` · ${TIME_KIND[t.kind]}`}</span>
                </span>
                {t.outcome && <Pill look={t.outcome === 'finished' ? 'good' : 'bad'}>{t.outcome === 'finished' ? 'Completed' : 'Incomplete'}</Pill>}
                <b className="cp-b cp-num">{span(worked(t))}</b>
              </Item>
            ))}
          </div>
        ) : (
          <Empty icon={<Clock />} title="No time recorded">Time is recorded automatically when employees clock in to this job.</Empty>
        )}
        {more}
      </Card>
      <Card title="Total">
        <div className="cp-big">{span(all)}</div>
        {job.hours !== null && <p className={cls('cp-sm', all > Number(job.hours) ? 'cp-late' : 'cp-2')} style={{ marginTop: 2 }}>of {span(Number(job.hours))} estimated</p>}
        {me.boss && people.length > 1 && (
          <div className="cp-col" style={{ marginTop: 16, gap: 10 }}>
            {people.map((p) => {
              const h = total(times.filter((t) => t.staff_id === p))
              return (
                <div key={p}>
                  <div className="cp-row far cp-sm"><span className="cp-b"><Name who={p} first /></span><span className="cp-num">{span(h)}</span></div>
                  <div className="cp-meter"><i style={{ width: `${(h / most) * 100}%` }} /></div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}

function Certs({ job }: { job: Job }) {
  const me = useMe()
  const gone = useDropped()
  const list = useRows('certs').filter((x) => x.job_id === job.id && !gone.has(x.id)).sort(byNewest)
  const fresh = useIssued(job)
  const locked = useLocked(job)
  const [busy, setBusy] = useState('')
  const bring = async (id: string) => {
    setBusy(id)
    await bringCert(job, fresh.find((x) => x.id === id)!).then((undo) => say('Certificate imported', { name: 'Undo', act: undo }), oops)
    setBusy('')
  }
  return (
    <>
      {fresh.map((g) => (
        <Note key={g.id} as="info" more={<Btn small as="lead" busy={busy === g.id} onClick={() => void bring(g.id)}>Import</Btn>}>
          <b className="cp-b">{g.kind} {g.number}</b>
          <div className="cp-2 cp-sm">Issued in EProject{g.issued ? ` on ${full(g.issued)}` : ''}</div>
        </Note>
      ))}
      <Card className="none" title="Certificates" more={!locked && <Btn small onClick={() => open(me.boss ? <AttachCerts job={job.id} /> : <CertForm job={job.id} />)}><Plus size={16} />{me.boss ? 'Attach certificates' : 'Add certificate'}</Btn>}>
        {list.length ? (
          <div className="cp-list">
            {list.map((x) => (
              <Item key={x.id} press={() => open(<CertForm was={x} />)} act={<SeeFile id={x.file_id} name={`certificate ${x.number}`} />}>
                <span className="cp-grow">
                  <span className="cp-b">{x.kind}</span>
                  <span className="cp-2 cp-sm" style={{ display: 'block' }}><Dotted of={[x.number, x.issued_on && `issued ${dated(x.issued_on)}`, x.next_on && `next due ${full(x.next_on)}`]} /></span>
                </span>
                {x.superseded ? <Pill>Superseded</Pill> : x.outcome && <Pill look={x.outcome === 'satisfactory' ? 'good' : 'bad'}>{x.outcome === 'satisfactory' ? 'Satisfactory' : 'Unsatisfactory'}</Pill>}
              </Item>
            ))}
          </div>
        ) : (
          <Empty title="No certificates">{me.boss ? 'Add a certificate here, or import one from EProject once it has been issued.' : 'Add the certificate issued for this job.'}</Empty>
        )}
      </Card>
    </>
  )
}

/** How it is charged, what has been charged and paid, and what is left of it. Only the creator has this. */
function MoneyFor({ job }: { job: Job }) {
  const m = useRow('money', job.id)
  const priced: Priced = { ...UNPRICED, ...m }
  const put = (x: Parameters<typeof set<'money'>>[2]) => (m ? set('money', job.id, x) : add('money', { id: job.id, ...x }))
  if (!isHourly(m)) return <Fixed job={job} />
  return (
    <>
      <WhereItStands job={job} whole />
      <div className="cp-cols even">
        <div className="cp-col"><Statement job={job} /></div>
        <div className="cp-col">
          <FromEProject job={job} />
          <QuotesFor job={job} />
          <Invoices job={job} />
          <PaidCard job={job.id} />
          <Card title="Pricing">
            <div className="cp-col">
              <Pricing headed value={priced} set={(x) => reprice(job.id, x)} />
              <div><NoCharge job={job.id} /></div>
              <Saved label="Customer PO number" value={m?.po_number ?? ''} save={(po_number) => put({ po_number })} />
              <Saved area label="Financial notes" value={m?.notes ?? ''} save={(notes) => put({ notes })} />
            </div>
          </Card>
          <Profitability job={job} />
        </div>
      </div>
    </>
  )
}
/** For somebody who makes quotes and invoices and is not the creator: the price, the quotes, the invoices and what has been paid. What it has cost and what it makes are not theirs to see. */
function MoneyMine({ job }: { job: Job }) {
  const me = useMe()
  const m = useRow('money', job.id)
  const had = usePaid(job.id)
  const list = useInvoices(job.id)
  const hourly = isHourly(m)
  const boss = useRows('staff').find((s) => s.boss)
  const put = (x: Parameters<typeof set<'money'>>[2]) => (m ? set('money', job.id, x) : add('money', { id: job.id, ...x }))
  const mine = !hourly && (!m?.invoiced_on || m.billed_by === me.id)
  return (
    <div className="cp-cols even">
      <div className="cp-col">
        <Card title="Price and invoice">
          <div className="cp-col">
            {hourly ? <p className="cp-2">This job is charged by the hour. {boss ? <Name who={boss.id} first /> : 'The creator'} makes its invoices.</p> : mine ? (
              <div className="cp-two half">
                <Pounds label="Agreed price" value={m?.quote_pence ?? null} set={(quote_pence) => put({ quote_pence })} hint="Excluding VAT" />
                <Saved label="Customer PO number" value={m?.po_number ?? ''} save={(po_number) => put({ po_number })} />
              </div>
            ) : <p className="cp-2">Agreed price {m?.quote_pence ? `${pounds(m.quote_pence)}, excluding VAT` : 'not set'}</p>}
            {!list.length && !hourly && <div className="cp-btns"><InvoiceButton job={job} /></div>}
          </div>
        </Card>
        {list.length > 0 && (
          <Card className="none" title="Invoices">
            <div className="cp-list">
              {list.map((x) => (
                <Item key={x.charge ?? x.job} press={() => open(<InvoicePaper job={job.id} charge={x.charge} />)}>
                  <span className="cp-grow"><span className="cp-b">{x.number || job.number}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{full(x.on)}{x.paid > 0 && !x.settled && ` · ${pounds(x.left)} outstanding`}</span></span>
                  {x.settled ? <Pill look="good">Paid</Pill> : <LateFor invoice={x} />}
                  <b className="cp-b cp-num">{pounds(x.total)}</b>
                </Item>
              ))}
            </div>
          </Card>
        )}
        {had.length > 0 && (
          <Card className="none" title="Customer payments">
            <div className="cp-list">{had.map((p) => <div key={p.id} className="cp-item"><span className="cp-grow">{full(p.on_day)}{p.pence < 0 && ', refund'}</span><b className="cp-b cp-num">{pounds(p.pence)}</b></div>)}</div>
          </Card>
        )}
      </div>
      <div className="cp-col"><QuotesFor job={job} /><DocsOn job={job} /></div>
    </div>
  )
}
/** Nobody is to pay for it, as for work under a guarantee. It is then not among those that are awaiting payment. */
function NoCharge({ job }: { job: ID }) {
  const all = useCp((s) => s.all)
  if (all.money[job]?.invoiced_on || all.money[job]?.paid_on) return null
  if (isFree(all, job)) return <Pill>No charge</Pill>
  const put = () => {
    const undo = reprice(job, { basis: 'price', quote_pence: 0 })
    if (undo) say('Marked as no charge', { name: 'Undo', act: undo })
  }
  return <Btn onClick={put}>No charge</Btn>
}
/** For one at an agreed price. */
function Fixed({ job }: { job: Job }) {
  const m = useRow('money', job.id)
  const had = usePaid(job.id)
  const full_ = useFull()
  // the VAT goes with the amount for as long as it is at one of the rates there are
  const rate = rateOf(m)
  // the amount can be cleared to put in another, and the rate is still the same
  const [last, setLast] = useState(rate)
  if (rate !== undefined && rate !== last) setLast(rate)
  const by = rate ?? ((m?.vat_pence ?? null) === null ? last : undefined)
  const net = Number(m?.invoice_pence ?? 0)
  const has = useHas('invoices')
  const bill = useInvoices(job.id)[0]
  const free = useCp((s) => isFree(s.all, job.id))
  const put = (x: Parameters<typeof set<'money'>>[2]) => (m ? set('money', job.id, x) : add('money', { id: job.id, ...x }))
  const invoice = () => {
    const { row, rate: vat } = firstInvoice(job)
    const undo = invoiceIt(job.id, { invoiced_on: today(), ...row })
    say(vat ? `Marked as invoiced, with VAT at ${vat}%` : 'Marked as invoiced', { name: 'Undo', act: undo })
  }
  const others = VAT_RATES.filter((r) => r !== rate)
  return (
    <div className="cp-cols even">
      <div className="cp-col">
      <FromEProject job={job} />
      <Card title="Price and invoice">
        <div className="cp-col">
          <Pricing value={{ ...UNPRICED, ...m }} set={(x) => reprice(job.id, x)} beside={<Saved label="Customer PO number" value={m?.po_number ?? ''} save={(po_number) => put({ po_number })} />} />
          <div className="cp-two half">
            <Saved label="Invoice number" value={m?.invoice_number ?? ''} save={(invoice_number) => put({ invoice_number })} />
            <Field label="Invoice date">{(id) => <LiveDay id={id} value={m?.invoiced_on ?? null} save={(d) => invoiceOn(job, d)} />}</Field>
            {has && bill && <Field label="Payment due" hint={bill.settled ? undefined : <LateFor invoice={bill} />}>{(id) => <LiveDay id={id} must value={bill.due} save={(due_on) => put({ due_on })} />}</Field>}
          </div>
          <div className="cp-two half">
            <Pounds label="Invoice amount" value={m?.invoice_pence ?? null} set={(invoice_pence) => put({ invoice_pence, ...(by === undefined ? {} : { vat_pence: invoice_pence ? vatAt(invoice_pence, by) : null }) })} hint="Excluding VAT" />
            {full_ ? <Pounds label="VAT" value={m?.vat_pence ?? null} set={(vat_pence) => put({ vat_pence })} hint={net > 0 && <>{rate === undefined ? 'Set to ' : rate ? `At ${rate}%. Change to ` : 'No VAT. Change to '}{others.map((r, i) => <Fragment key={r}>{i > 0 && (i < others.length - 1 ? ', ' : ' or ')}<button type="button" className="cp-link" onClick={() => put({ vat_pence: vatAt(net, r) })}>{r ? `${r}%` : 'none'}</button></Fragment>)}</>} /> : <Field label="Date paid">{(id) => <LiveDay id={id} value={m?.paid_on ?? null} save={(paid_on) => put({ paid_on })} />}</Field>}
          </div>
          {full_ && owed(m) > 0 && <div className="cp-row far cp-sum"><span className="cp-2">Invoice total</span><b className="cp-b cp-num">{pounds(owed(m))}</b></div>}
          <div className="cp-btns">
            {!m?.invoiced_on && !free && <Btn as="lead" onClick={invoice}>Mark as invoiced</Btn>}
            <NoCharge job={job.id} />
            {m?.invoiced_on && !m.paid_on && <Btn as="lead" onClick={() => open(<TakePayment job={job.id} />)}>{!had.length ? 'Mark as paid' : balance(m, had) ? `Record payment of ${pounds(balance(m, had))}` : 'Record payment'}</Btn>}
            {m?.paid_on && <Pill look="good">Paid {full(m.paid_on)}</Pill>}
            {m?.paid_on && !had.length && <Btn small as="plain" onClick={() => put({ paid_on: null })}>Not paid</Btn>}
            {bill && <Btn onClick={() => open(<InvoicePaper job={job.id} />)}><Send size={16} />Send invoice</Btn>}
            {bill && bill.left > 0 && <Btn onClick={() => open(<MessageSheet job={job.id} as="remind" />)}><MessageSquare size={16} />Remind</Btn>}
          </div>
          {bill?.reminded && !bill.settled && <p className="cp-hint">Reminder sent {full(bill.reminded)}.</p>}
          <Saved area label="Financial notes" value={m?.notes ?? ''} save={(notes) => put({ notes })} />
        </div>
      </Card>
      <PaidCard job={job.id} />
      <QuotesFor job={job} />
      </div>
      <Profitability job={job} />
    </div>
  )
}
/** What it is worth, what it has cost, and what is left. */
function Profitability({ job }: { job: Job }) {
  const { worth, labour, parts, costs, left, short: noRate } = useCp((s) => profits(s.all).get(job.id)) ?? NONE
  const hourly = isHourly(useRow('money', job.id))
  const spent = worth - left
  const piece = (name: string, pence: number, look: string) => ({ name, pence, look, share: Math.max(0, pence) / Math.max(worth, spent, 1) })
  const pieces = [piece('Labour', labour, 'a'), piece('Materials', parts, 'b'), piece('Expenses', costs, 'c')].filter((x) => x.pence > 0)
  return (
      <Card title="Job profitability" more={!hourly && <Btn small onClick={() => open(<JobFigures job={job} />)}><Pencil size={15} />Edit hours and costs</Btn>}>
        <div className="cp-figures" style={{ marginBottom: 18 }}>
          <Figure name={hourly ? 'Value to date' : 'Value'} value={pounds(worth)} than={hourly ? 'Before VAT' : undefined} />
          <Figure name="Costs" value={pounds(spent)} />
          <Figure name="Margin" value={<span style={{ color: left < 0 ? 'var(--bad)' : undefined }}>{pounds(left)}</span>} than={worth > 0 ? `${Math.round((left / worth) * 100)}% of value` : undefined} />
        </div>
        <div className="cp-split" role="img" aria-label={[...pieces, { name: 'Margin', pence: left }].map((x) => `${x.name} ${pounds(x.pence)}`).join(', ')}>
          {pieces.map((x) => <i key={x.name} className={x.look} style={{ flexGrow: x.share }} title={`${x.name}: ${pounds(x.pence)}`} />)}
          {left > 0 && <i className="left" style={{ flexGrow: left / Math.max(worth, 1) }} title={`Margin: ${pounds(left)}`} />}
        </div>
        <dl className="cp-split-key">
          {pieces.map((x) => <div key={x.name}><i className={x.look} /><dt>{x.name}</dt><dd>{pounds(x.pence)}</dd></div>)}
          <div><i className="left" /><dt>Margin</dt><dd>{pounds(left)}</dd></div>
        </dl>
        {noRate && <div style={{ marginTop: 14 }}><Note as="info">Set an hourly cost for each employee on their Details page to include labour here.</Note></div>}
        {!worth && <div style={{ marginTop: 14 }}><Note as="info">{hourly ? 'Add time or materials to calculate the margin.' : 'Enter the agreed price to calculate the margin.'}</Note></div>}
      </Card>
  )
}
const Saved = ({ label, value, save, area }: { label: string; value: string; save: (v: string) => void; area?: boolean }) => (
  <label className="cp-field">
    <span className="cp-label">{label}</span>
    <Live value={value} save={save} area={area} />
  </label>
)
