// One job, and everything there is about it.

import { Archive, ArchiveRestore, Ban, BriefcaseBusiness, CalendarPlus, Camera, CheckCheck, ChevronRight, Clock, Copy, DraftingCompass, FileDown, FolderDown, NotebookPen, Pencil, Plus, ReceiptText, RotateCcw, Star, Trash2 } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { clockOn, useOn } from '../data/acts'
import { add, del, set, theHost, useChoices, useCp, useFull, useMe, useRow, useRows } from '../data/store'
import { MATERIAL_STATE, TIME_KIND } from '../model/choices'
import { isPutAway } from '../model/archive'
import { isHourly } from '../model/charge'
import { total, worked } from '../model/hours'
import { byNewest, called, howMany, isDone, isLive, midway, oneLine, placeOf, plainName, STATUS, textTo, whatsappTo } from '../model/jobs'
import { balance, owed, pounds } from '../model/money'
import { NONE, profits } from '../model/profit'
import type { Job, Status } from '../model/types'
import { ago, brief, dayOf, full, long, near, short, span, timeOf, today } from '../model/when'
import { Tag } from '../ui/brand'
import { Btn, Card, Choose, cls, Empty, Face, Faces, Item, LinkBtn, Live, Name, Note, oneOf, Pill, Pounds, Seg, Sheet, StatusPill, sure, Text, Tick } from '../ui/kit'
import { Place, useClientOf, Ways } from '../ui/jobbits'
import { close, go, oops, open, say, turn, useNav } from '../ui/nav'
import { AddPhotos, isPhoto, isPicture, PHOTO_KINDS, SeeFile, Shots } from '../ui/photos'
import { FILE_KIND } from '../model/choices'
import { Stars } from '../ui/bonusbits'
import { openThere } from '../ui/ways'
import { BookIn } from './BookIn'
import { Feed, Figure } from './BossHome'
import { ClientForm, EditJob } from './JobForm'
import { CertForm } from './CertForm'
import { AddMaterial, AddNote, BillRow, inFull, PhotosFor } from './JobSheets'
import { ArchiveSheet, AttachCerts, bringBack, bringCert, InArchive, JobFile, useIssued } from './ArchiveSheet'
import { AddReview } from './Bonus'
import { Invoices, type Priced, Pricing, reprice, Statement, UNPRICED, WhereItStands } from './Charges'
import { PaidCard, TakePayment, usePaid } from './Payments'
import { ReceiptForm } from './Receipt'
import { ReportSheet } from './ReportSheet'
import { openWrap } from './WrapUp'
import { TimeForm } from './Times'

/** What is on a job in the archive can only be changed by the creator. */
const useLocked = (job: Job) => !useMe().boss && isPutAway(job)

const TABS = ['job', 'notes', 'photos', 'materials', 'time', 'certs', 'money', 'history'] as const
type Tab = (typeof TABS)[number]

export function JobPage() {
  const at = useNav((s) => s.at)
  const me = useMe()
  const job = useRow('jobs', at.id)
  const files = useRows('files')
  const photos = useMemo(() => files.filter((f) => f.job_id === at.id && isPhoto(f)).sort(byNewest), [files, at.id])
  const notes = useRows('notes').filter((n) => n.job_id === at.id)
  if (!job) return <div className="cp-page"><Card><Empty icon={<BriefcaseBusiness />} title="Job not found" more={<Btn onClick={() => go('jobs')}>Jobs</Btn>}>The job may have been deleted, or you may no longer be assigned to it.</Empty></Card></div>
  const tab = oneOf(at.tab, me.boss ? TABS : TABS.slice(0, 6), 'job')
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
          ...(me.boss ? ([['money', 'Financials'], ['history', 'Activity']] as [Tab, ReactNode][]) : []),
        ]}
      />
      {tab === 'job' && <Overview job={job} />}
      {tab === 'notes' && <Notes job={job} />}
      {tab === 'photos' && <Photos job={job} photos={photos} />}
      {tab === 'materials' && <Materials job={job} />}
      {tab === 'time' && <Times job={job} />}
      {tab === 'certs' && <Certs job={job} />}
      {tab === 'money' && me.boss && <MoneyFor job={job} />}
      {tab === 'history' && me.boss && <Card><Feed job={job.id} most={200} /></Card>}
    </div>
  )
}

function Top({ job }: { job: Job }) {
  const me = useMe()
  const c = useClientOf(job)
  const on = useOn()
  const here = on?.job_id === job.id
  return (
    <header className="cp-job-top">
      <div className="cp-grow">
        <div className="cp-row wrap" style={{ marginBottom: 6 }}>
          <button type="button" title="Copy job number" onClick={() => void navigator.clipboard?.writeText(job.number).then(() => say(`${job.number} copied`), () => {})}>
            <Tag big>{job.number}</Tag>
          </button>
          <StatusPill status={job.status} />
          {job.urgent && <Pill look="bad">Urgent</Pill>}
          {job.returns > 0 && isLive(job) && <Pill look="line">{job.returns} {job.returns === 1 ? 'return visit' : 'return visits'}</Pill>}
        </div>
        <h1 className="cp-title">{called(job, c)}</h1>
        <p className="cp-2" style={{ marginTop: 3 }}>{[c?.name, job.site, oneLine(placeOf(job, c))].filter(Boolean).join(' · ') || 'No client assigned'}</p>
      </div>
      <div className="cp-btns">
        {me.boss ? <BossDoes job={job} /> : here ? (
          <Btn as="lead" onClick={() => openWrap(job)}><CheckCheck size={17} />Update status</Btn>
        ) : isLive(job) ? (
          <>
            <Btn as="lead" onClick={() => (clockOn(job.id), say('Clocked in'))}><Clock size={17} />Clock in to job</Btn>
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
      <Btn onClick={() => open(<ReportSheet job={job} />)}><FileDown size={16} /><span className="cp-wide-only">Job report</span><span className="cp-phone-only">Report</span></Btn>
      <Btn onClick={() => open(<MoreFor job={job} />)}>More</Btn>
    </>
  )
}
function MoreFor({ job }: { job: Job }) {
  const on = useOn()
  const gone = job.status === 'closed'
  const put = (status: Status) => {
    close()
    if (status === 'closed') return open(<ArchiveSheet job={job.id} />)
    set('jobs', job.id, { status })
    say(`${job.number}: ${STATUS[status].name.toLowerCase()}`)
  }
  return (
    <Sheet mid title={job.number}>
      {gone ? <p className="cp-2">This job is in the archive. Restore it to change its status or delete it.</p> : <Choose label="Status" value={job.status} set={put} options={(Object.keys(STATUS) as Status[]).map((s) => [s, STATUS[s].name])} />}
      <div className="cp-col tight">
        {isLive(job) && on?.job_id !== job.id && <Btn full onClick={() => (close(), clockOn(job.id), say('Clocked in'))}><Clock size={16} />Clock in to this job</Btn>}
        {gone && <Btn full onClick={() => (close(), bringBack(job))}><ArchiveRestore size={16} />Restore from archive</Btn>}
        {!isPutAway(job) && <Btn full onClick={() => (close(), open(<BookIn job={job.id} />))}><CalendarPlus size={16} />Schedule another visit</Btn>}
        <Btn full onClick={() => (close(), open(<JobFile job={job} />))}><FolderDown size={16} />Download complete job file</Btn>
        <Btn full onClick={() => (close(), open(<AddReview job={job.id} />))}><Star size={16} />Add customer review</Btn>
        <Btn
          full
          onClick={() => {
            const { id: _i, created_at: _c, updated_at: _u, number: _n, status: _s, finished_at: _f, finished_by: _fb, closed_at: _cl, filed: _fi, returns: _r, eproject: _e, by_id: _b, due_on: _d, ...rest } = job
            const id = add('jobs', rest)
            close()
            go('job', { id })
            say('Job duplicated with a new job number')
          }}
        >
          <Copy size={16} />Duplicate job
        </Btn>
        {!isPutAway(job) && <Btn full onClick={() => put('cancelled')}><Ban size={16} />Cancel job</Btn>}
        {!gone && <Btn full as="bad" onClick={() => sure({ title: `Delete ${job.number}?`, children: 'All notes, photos, materials and certificates for this job will be permanently deleted. Recorded hours are kept.', yes: 'Delete job', as: 'stop', act: () => (del('jobs', job.id), go('jobs'), say(`${job.number} deleted`)) })}><Trash2 size={16} />Delete job</Btn>}
      </div>
    </Sheet>
  )
}

function Overview({ job }: { job: Job }) {
  const me = useMe()
  const c = useClientOf(job)
  const p = placeOf(job, c)
  const visits = useRows('visits').filter((v) => v.job_id === job.id).sort((a, b) => (a.starts < b.starts ? -1 : 1))
  const nowISO = new Date().toISOString()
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
            {me.boss && !c && <Btn small onClick={() => open(<ClientForm done={(client_id) => set('jobs', job.id, { client_id })} />)}><Plus size={16} />Assign a client</Btn>}
          </div>
        </Card>
        <Card className="none" title="Visits" more={me.boss && !isPutAway(job) && <Btn small onClick={() => open(<BookIn job={job.id} />)}><CalendarPlus size={16} />Schedule</Btn>}>
          {job.due_on && <p className={cls('cp-sm', job.due_on < today() && isLive(job) ? 'cp-late' : 'cp-2')} style={{ padding: '10px 16px', borderBottom: '1px solid var(--line)' }}>Due by {long(job.due_on)}</p>}
          {visits.length ? (
            <div className="cp-list">
              {visits.map((v) => (
                <Item key={v.id} press={me.boss ? () => open(<BookIn was={v} />) : undefined}>
                  <span className={cls('cp-grow', v.ends < nowISO && 'cp-2')}>
                    <span className="cp-b">{near(dayOf(v.starts))}</span>
                    <span className="cp-sm" style={{ display: 'block' }}>{v.all_day ? 'All day' : `${timeOf(v.starts)} to ${timeOf(v.ends)}`}{v.notes && ` · ${v.notes}`}</span>
                  </span>
                  <Faces who={v.staff} />
                </Item>
              ))}
            </div>
          ) : <Empty title="No visits scheduled" />}
        </Card>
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

/** The same job in the rest of the app, for drawing, testing and certifying. */
function InEProject({ job }: { job: Job }) {
  const host = theHost()
  const c = useClientOf(job)
  const me = useMe()
  const jobs = useRows('jobs')
  const [busy, setBusy] = useState(false)
  if (!host.eproject) return null
  const there = job.eproject ? host.eproject.jobs().find((d) => d.id === job.eproject) : undefined
  // only the creator can write down that the two are the same job
  if (!there && !me.boss) return null
  // any for the same client that are on no job here yet: this may well be one of them
  const name = plainName(c?.name ?? '')
  const taken = new Set(jobs.map((j) => j.eproject))
  const maybe = there || !name ? [] : host.eproject.jobs().filter((d) => !d.sample && !taken.has(d.id) && plainName(d.client) === name).sort((a, b) => b.updated - a.updated).slice(0, 5)
  const link = async (id: string, had: string) => {
    set('jobs', job.id, { eproject: id })
    say('Linked to EProject', { name: 'Undo', act: () => set('jobs', job.id, { eproject: null }) })
    if (!had) await host.eproject!.number(id, job.number).catch(oops)
  }
  const make = async () => {
    setBusy(true)
    try {
      set('jobs', job.id, { eproject: await host.eproject!.make(job, c) })
      say('Project created in EProject')
    } catch (e) {
      oops(e)
    }
    setBusy(false)
  }
  return (
    <Card title="Design and testing">
      <p className="cp-2 cp-sm" style={{ marginBottom: 12 }}>{there ? 'Drawings, test results and certificates for this job are held in EProject.' : maybe.length ? 'Link this job to one already in EProject for the same client, or create a new one.' : 'Create a linked EProject project for drawings, testing and certification.'}</p>
      {maybe.length > 0 && (
        <ul className="cp-offer">
          {maybe.map((d) => (
            <li key={d.id}>
              <span className="cp-grow">
                <span className="cp-b cp-cut" style={{ display: 'block' }}>{d.name}</span>
                <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[d.ref, oneLine(d)].filter(Boolean).join(' · ') || 'No address'}</span>
              </span>
              <Btn small onClick={() => void link(d.id, d.ref)} aria-label={`Link to ${d.name}`}>Link</Btn>
            </li>
          ))}
        </ul>
      )}
      {there ? <Btn onClick={() => openThere(there.id)}><DraftingCompass size={16} />Open in EProject</Btn> : <Btn busy={busy} onClick={() => void make()}><DraftingCompass size={16} />Create EProject project</Btn>}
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
  const phone = placeOf(job, c).phone
  return (
    <Card title="Request a review">
      <p className="cp-2 cp-sm" style={{ marginBottom: 12 }}>{choices.review ? 'Send the customer a link to your review page. Reviews you record here count towards employee bonuses.' : 'Add your review page link in Settings to send it to customers from here.'}</p>
      <div className="cp-btns">
        {choices.review && phone && <LinkBtn small href={`${textTo(phone)}?&body=${encodeURIComponent(words)}`}>Send text</LinkBtn>}
        {choices.review && phone && <LinkBtn small href={`${whatsappTo(phone)}?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer">WhatsApp</LinkBtn>}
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
  const list = few ? all.slice(0, 2) : all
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
                  {!locked && (me.boss || n.by_id === me.id) && <button type="button" className="cp-3 cp-sm cp-link cp-end" onClick={() => (del('notes', n.id), say('Note deleted', { name: 'Undo', act: () => add('notes', n) }))}>Delete</button>}
                </div>
                <p className="cp-words" style={{ marginTop: 3 }}>{n.text}</p>
              </div>
            </article>
          ))}
          {few && all.length > 2 && <Btn small as="plain" onClick={() => turn({ tab: 'notes' })}>View all {all.length} notes</Btn>}
        </div>
      ) : (
        <p className="cp-3">No notes recorded.</p>
      )}
    </Card>
  )
}

/** The newest few, on the first page of the job. */
function Pictures({ job }: { job: Job }) {
  const all = useRows('files').filter((f) => f.job_id === job.id && isPhoto(f)).sort(byNewest)
  const locked = useLocked(job)
  return (
    <Card title="Recent photos" more={!locked && <Btn small onClick={() => open(<PhotosFor job={job} />)}><Camera size={16} />Add photos</Btn>}>
      {all.length ? <Shots files={all.slice(0, 4)} /> : <p className="cp-3">No photos uploaded.</p>}
      {all.length > 4 && <Btn small as="plain" onClick={() => turn({ tab: 'photos' })}>View all {all.length} photos</Btn>}
    </Card>
  )
}
function Photos({ job, photos }: { job: Job; photos: ReturnType<typeof useRows<'files'>> }) {
  const papers = useRows('files').filter((f) => f.job_id === job.id && !isPicture(f)).sort(byNewest)
  const groups = PHOTO_KINDS.map((k) => ({ k, some: photos.filter((f) => (k === 'photo' ? !['before', 'during', 'after'].includes(f.kind) : f.kind === k)) })).filter((g) => g.some.length)
  const locked = useLocked(job)
  return (
    <>
      {!locked && <div className="cp-btns">
        <Btn as="lead" onClick={() => open(<PhotosFor job={job} />)}><Camera size={16} />Add photos</Btn>
        <AddPhotos where={{ job_id: job.id }} kind="drawing" any><Plus size={16} />Upload document</AddPhotos>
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
  const list = useRows('materials').filter((m) => m.job_id === job.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const bills = useRows('bills').filter((b) => b.job_id === job.id).sort(byNewest)
  const order = ['needed', 'ordered', 'got', 'used', 'spare'] as const
  const sum = bills.reduce((n, b) => n + inFull(b), 0)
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
                        {m.pence !== null && <span className="cp-2 cp-sm" style={{ display: 'block' }}>{pounds(Number(m.pence) * Number(m.qty))}</span>}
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
      <Card className="none" title="Invoices and receipts" more={!locked && <Btn small onClick={() => open(<ReceiptForm job={job.id} />)}><ReceiptText size={16} />Add receipt or invoice</Btn>}>
        {bills.length ? (
          <>
            <div className="cp-list">{bills.map((b) => <BillRow key={b.id} bill={b} />)}</div>
            <div className="cp-row far" style={{ padding: '12px 16px 16px', borderTop: '1px solid var(--line)' }}><span className="cp-2">{me.boss ? 'Total including VAT' : 'Total'}</span><b className="cp-b cp-num">{pounds(sum)}</b></div>
          </>
        ) : (
          <Empty icon={<ReceiptText />} title="No invoices or receipts">Photograph a supplier invoice or receipt to record it against this job.</Empty>
        )}
      </Card>
    </div>
  )
}

function Times({ job }: { job: Job }) {
  const me = useMe()
  const times = useRows('times').filter((t) => t.job_id === job.id).sort((a, b) => (a.starts < b.starts ? 1 : -1))
  const people = [...new Set(times.map((t) => t.staff_id))]
  const all = total(times)
  const most = Math.max(...people.map((p) => total(times.filter((t) => t.staff_id === p))), 0.01)
  return (
    <div className="cp-cols">
      <Card className="none" title={me.boss ? 'Recorded labour' : 'My recorded time'} more={!useLocked(job) && <Btn small onClick={() => open(<TimeForm job={job.id} />)}><Clock size={16} />Add time</Btn>}>
        {times.length ? (
          <div className="cp-list">
            {times.map((t) => (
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
  const list = useRows('certs').filter((x) => x.job_id === job.id).sort(byNewest)
  const files = useRows('files').filter((f) => f.job_id === job.id && f.kind === 'certificate')
  const fresh = useIssued(job)
  const locked = useLocked(job)
  const [busy, setBusy] = useState('')
  const bring = async (id: string) => {
    setBusy(id)
    await bringCert(job, fresh.find((x) => x.id === id)!).then(() => say('Certificate imported'), oops)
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
                  <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[x.number, x.issued_on && `issued ${brief(x.issued_on)}`, x.next_on && `next due ${full(x.next_on)}`].filter(Boolean).join(' · ')}</span>
                </span>
                {x.superseded ? <Pill>Superseded</Pill> : x.outcome && <Pill look={x.outcome === 'satisfactory' ? 'good' : 'bad'}>{x.outcome === 'satisfactory' ? 'Satisfactory' : 'Unsatisfactory'}</Pill>}
              </Item>
            ))}
          </div>
        ) : (
          <Empty title="No certificates">{me.boss ? 'Add a certificate here, or import one from EProject once it has been issued.' : 'Add the certificate issued for this job.'}</Empty>
        )}
      </Card>
      {files.length > 0 && <Card title="Certificate files"><Shots files={files} /></Card>}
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
          <Invoices job={job} />
          <PaidCard job={job.id} />
          <Card title="Pricing">
            <div className="cp-col">
              <Pricing value={priced} set={(x) => reprice(job.id, x)} />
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
/** For one at an agreed price. */
function Fixed({ job }: { job: Job }) {
  const m = useRow('money', job.id)
  const had = usePaid(job.id)
  const full_ = useFull()
  // the VAT goes with the amount for as long as it is a fifth of it
  const at20 = !!m?.invoice_pence && m.vat_pence === Math.round(m.invoice_pence / 5)
  const put = (x: Parameters<typeof set<'money'>>[2]) => (m ? set('money', job.id, x) : add('money', { id: job.id, ...x }))
  return (
    <div className="cp-cols even">
      <div className="cp-col">
      <Card title="Price and invoice">
        <div className="cp-col">
          <Pricing value={{ ...UNPRICED, ...m }} set={(x) => reprice(job.id, x)} beside={<Saved label="Customer PO number" value={m?.po_number ?? ''} save={(po_number) => put({ po_number })} />} />
          <div className="cp-two half">
            <Saved label="Invoice number" value={m?.invoice_number ?? ''} save={(invoice_number) => put({ invoice_number })} />
            <Text label="Invoice date" type="date" value={m?.invoiced_on ?? ''} set={(v) => put({ invoiced_on: v || null, ...(v && !m?.invoice_pence && m?.quote_pence ? { invoice_pence: m.quote_pence } : {}) })} />
          </div>
          <div className="cp-two half">
            <Pounds label="Invoice amount" value={m?.invoice_pence ?? null} set={(invoice_pence) => put({ invoice_pence, ...(at20 ? { vat_pence: Math.round((invoice_pence ?? 0) / 5) } : {}) })} hint="Excluding VAT" />
            {full_ ? <Pounds label="VAT" value={m?.vat_pence ?? null} set={(vat_pence) => put({ vat_pence })} hint={m?.invoice_pence && !at20 ? <button type="button" className="cp-link" onClick={() => put({ vat_pence: Math.round(m.invoice_pence! / 5) })}>Add 20% ({pounds(m.invoice_pence / 5)})</button> : undefined} /> : <Text label="Date paid" type="date" value={m?.paid_on ?? ''} set={(v) => put({ paid_on: v || null })} />}
          </div>
          {full_ && owed(m) > 0 && <div className="cp-row far cp-sum"><span className="cp-2">Invoice total</span><b className="cp-b cp-num">{pounds(owed(m))}</b></div>}
          <div className="cp-btns">
            {!m?.invoiced_on && <Btn as="lead" onClick={() => put({ invoiced_on: today(), invoice_pence: m?.invoice_pence ?? m?.quote_pence ?? null, invoice_number: m?.invoice_number || job.number })}>Mark as invoiced</Btn>}
            {m?.invoiced_on && !m.paid_on && <Btn as="lead" onClick={() => open(<TakePayment job={job.id} />)}>{had.length ? `Record payment of ${pounds(balance(m, had))}` : 'Mark as paid'}</Btn>}
            {m?.paid_on && <Pill look="good">Paid {full(m.paid_on)}</Pill>}
            {m?.paid_on && !had.length && <Btn small as="plain" onClick={() => put({ paid_on: null })}>Not paid</Btn>}
          </div>
          <Saved area label="Financial notes" value={m?.notes ?? ''} save={(notes) => put({ notes })} />
        </div>
      </Card>
      <PaidCard job={job.id} />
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
      <Card title="Job profitability">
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
