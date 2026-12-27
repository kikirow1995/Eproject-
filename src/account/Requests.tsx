// What customers have asked for. A customer sees what became of theirs. The electrician answers them, and carries each on
// from here: a day to come, a quote, a job, and bringing the customer's copy up to date, with nothing typed twice.

import { Box, CalendarDays, CalendarPlus, Check, ClipboardCheck, ExternalLink, FileText, Gift, HandHelping, Inbox, Pencil, Plus, ReceiptText, TriangleAlert, Wrench } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { startImport } from '../certs/importing'
import { splitAddress } from '../model/address'
import { bookIn, changeJob, run } from '../features/jobs'
import { NewJob } from '../features/NewJob'
import { startPaper } from '../features/papers'
import { takeIn } from '../features/Photos'
import { Reach } from '../features/Who'
import { WishIcon } from '../features/Wishes'
import { downloadText } from '../model/actions'
import { dayWord } from '../model/dates'
import { addNote, setDone } from '../model/notes'
import { today } from '../model/ops'
import { readOnly, useStore, wayBack } from '../model/store'
import type { ID } from '../model/types'
import { bringWants, OTHER, readWants, sayLine, wantLines, wishesOf } from '../model/wishes'
import { calendarFile } from '../platform/calendar'
import { Some } from '../ui/Arrange'
import { confirmDialog, Empty, Field, fmtDate, Fold, Modal, Num, Text, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { ask, db } from './api'
import { propose } from './proposing'
import { answerIt, askFor, type Asker, type AskKind, inOrder, jobOf, KIND, lookForRequests, moveIt, putOnJob, type Request, seenThem, type SentFile, stands, useElectricians, useRequests } from './requests'
import { give } from './share'
import { pounds, useAccount } from './state'
import { FILES, openTheirs } from './sync'

const ICON: Record<AskKind, ReactNode> = { add: <Wrench size={17} />, work: <Plus size={17} />, fault: <TriangleAlert size={17} />, test: <ClipboardCheck size={17} /> }

/** Open something that was sent in. The page is opened first: a phone will only do that straight after a press. */
async function openFile(f: SentFile) {
  const page = window.open('', '_blank')
  const { data, error } = await db.storage.from(FILES).createSignedUrl(f.path, 300)
  if (error || !data) {
    page?.close()
    useStore.getState().toast('That file could not be opened just now.')
  } else if (page) page.location.href = data.signedUrl
  else location.assign(data.signedUrl)
}

const isPicture = (f: SentFile) => !/\.pdf$/i.test(f.path)
async function fetchFiles(list: readonly SentFile[]): Promise<File[]> {
  const files: File[] = []
  for (const f of list) {
    const { data, error } = await db.storage.from(FILES).download(f.path)
    if (error || !data) throw new Error(`${f.name} could not be fetched just now.`)
    files.push(new File([data], f.name, { type: data.type || (isPicture(f) ? 'image/jpeg' : 'application/pdf') }))
  }
  return files
}

const noteOf = (r: Request): ID => `ask-${r.id}`

/** What they asked for goes on the job that is open, as something to do, with their photos on it: once, however often the job is gone to from here. */
async function onTheJob(r: Request): Promise<void> {
  const s = useStore.getState()
  const p = s.project
  if (!p || readOnly(s) || p.asked?.includes(r.id)) return
  const id = noteOf(r)
  s.mutate((d) => {
    ;(d.asked ??= []).push(r.id)
    addNote(d, {
      id,
      kind: 'todo',
      ...(r.day ? { due: r.day } : {}),
      text: [r.title, r.place && `Where: ${r.place}`, r.done_by && `Done by ${r.done_by}${r.done_on ? `, ${fmtDate(r.done_on)}` : ''}`, r.visited_on && `Checked ${fmtDate(r.visited_on)}`, ...wantLines(readWants(r.wants)).map(sayLine), r.details].filter(Boolean).join('\n'),
    })
  })
  s.toastUndo('What they asked for is on the job’s Notes')
  // the certificate of somebody else's work is brought in as a certificate (see below)
  const pictures = r.kind === 'add' ? [] : r.files.filter(isPicture)
  if (pictures.length) await takeIn(await fetchFiles(pictures), { t: 'note', id })
}

export default function RequestsScreen() {
  const me = useAccount((s) => s.me)
  const { list, people, firms, wrong } = useRequests()
  useEffect(() => void lookForRequests(), [])
  const customer = me?.role === 'customer'
  useEffect(() => {
    if (customer && list) seenThem()
  }, [customer, list])
  if (!me) return null
  // somebody else's company is the creator's to help with, not to answer: they are kept to one side
  const mine = customer ? list : list?.filter((r) => r.firm_id === me.firm?.id)
  const others = customer ? [] : (list?.filter((r) => r.firm_id !== me.firm?.id) ?? [])
  return (
    <>
      <div className="topbar">
        <div className="title">Requests</div>
        <div className="grow" />
        {customer && (
          <button className="btn primary sm" onClick={() => askFor()} data-tour="ask-add-on">
            <Plus size={16} /> Ask for something
          </button>
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 760 }}>
          {wrong && <div className="issue warn">There is no connection just now, so this page may not be up to date.</div>}
          {!list && !wrong && <div className="muted">Loading…</div>}
          {customer ? <Asked list={mine} /> : mine && <ToSee list={mine} people={people} />}
          {others.length > 0 && (
            <Fold title="Sent to other companies" say={`${others.length}. For you to see, and to answer if they ask you to.`} mark="other-requests">
              <ToSee list={others} people={people} firms={firms} />
            </Fold>
          )}
        </div>
      </div>
    </>
  )
}

/** A customer's own. */
export function Asked({ list }: { list?: Request[] }) {
  if (!list) return null
  if (!list.length)
    return (
      <Empty icon={<Inbox size={28} />} title="You have not asked for anything yet" text="New work, something that has gone wrong, a test that is due: ask here, and your electrician sees it in their app.">
        <button className="btn primary" onClick={() => askFor()}>
          <HandHelping size={16} /> Ask for something
        </button>
      </Empty>
    )
  const { answer, coming, over } = inOrder(list)
  // one not sent yet is theirs to finish, so it comes first
  const drafts = over.filter((r) => r.status === 'draft')
  const past = over.filter((r) => r.status !== 'draft')
  return (
    <>
      {[...drafts, ...answer, ...coming].map((r) => (
        <Mine key={r.id} r={r} />
      ))}
      {past.length > 0 && (
        <Some rows={past} first={8}>
          {(rows) => rows.map((r) => <Mine key={r.id} r={r} />)}
        </Some>
      )}
    </>
  )
}

/** What there is to answer, what has been promised, and what is over with. */
function ToSee({ list, people, firms }: { list: Request[]; people: Record<ID, Asker>; firms?: Record<ID, string> }) {
  const { answer, coming, over } = inOrder(list)
  const card = (r: Request) => <Theirs key={r.id} r={r} who={people[r.customer_id]} firm={firms?.[r.firm_id]} />
  if (!list.length) return <Empty icon={<Inbox size={28} />} title="Nothing to answer" text="When a customer asks you for work, a test or a repair in the app, it comes here." />
  return (
    <>
      {answer.map(card)}
      {!answer.length && !firms && <p className="small muted">Everything has been answered.</p>}
      {coming.length > 0 && (
        <>
          <div className="section-title">Said yes to, still to do</div>
          {coming.map(card)}
        </>
      )}
      {over.length > 0 && (
        <Fold title="Finished with" say={`${over.length}`} mark="requests-over">
          <Some rows={over} first={10}>
            {(rows) => rows.map(card)}
          </Some>
        </Fold>
      )}
    </>
  )
}

function Head({ r, ours, more }: { r: Request; ours?: boolean; more?: string }) {
  const [tone, says] = stands(r, !!ours, today())
  const sent = r.paid_at ?? r.created_at
  return (
    <>
      <div className="who-line ask-head">
        <span className="proj-ico">{ICON[r.kind]}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold">{r.title}</div>
          <div className="tiny muted">
            {[KIND[r.kind], more, r.job_name, fmtDate(sent), r.changed_at && fmtDate(r.changed_at) !== fmtDate(sent) && `changed ${fmtDate(r.changed_at)}`].filter(Boolean).join(' · ')}
          </div>
        </div>
        <span className={`chip ${tone}`}>{says}</span>
      </div>
      {(r.place || r.done_by || r.done_on) && (
        <div className="small">
          {[r.place && `Where: ${r.place}`, r.done_by && `Done by ${r.done_by}`, r.done_on && fmtDate(r.done_on)].filter(Boolean).join(' · ')}
        </div>
      )}
      <Shown r={r} />
      {r.details && (
        <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
          {r.details}
        </p>
      )}
      {r.files.length > 0 && (
        <div className="acts">
          {r.files.map((f) => (
            <button key={f.path} className="btn sm" onClick={() => void openFile(f)}>
              <FileText size={15} /> <span className="ellipsis" style={{ maxWidth: 220 }}>{f.name}</span> <ExternalLink size={13} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/** What they have shown on the build: how many of what, and where. */
function Shown({ r }: { r: Request }) {
  const lines = wantLines(readWants(r.wants))
  if (!lines.length) return null
  return (
    <div className="wants">
      {lines.map((l, i) => (
        <div key={i} className="small">
          <WishIcon kind={l.kind} size={20} />
          {/* one thing by itself is what the request is called */}
          <span>{lines.length === 1 && r.title.endsWith(l.name) ? [l.where, l.words].filter(Boolean).join(': ') : sayLine(l)}</span>
        </div>
      ))}
    </div>
  )
}

/** The day somebody is coming, in the calendar on this phone or computer. */
function InCalendar({ r, by }: { r: Request; by: string }) {
  if (!r.day || r.day < today()) return null
  return (
    <button className="btn sm" onClick={() => void downloadText(calendarFile([{ uid: `request-${r.id}@eproject`, date: r.day!, title: `${by}: ${r.title}`, ...(r.answer ? { note: r.answer } : {}) }]), 'electrician.ics', 'text/calendar')}>
      <CalendarPlus size={15} /> Put it in my calendar
    </button>
  )
}

function Mine({ r }: { r: Request }) {
  const build = useStore((s) => s.index.find((m) => m.id === r.copy_id))
  const asked = useElectricians((s) => s.list?.find((x) => x.id === r.firm_id)?.name)
  const by = asked || build?.sharedBy || 'your electrician'
  const shown = !!build && readWants(r.wants).length > 0 && r.status !== 'declined' && !r.done_at
  const others = r.kind === 'add'
  const drop = async (title: string, text: string, ok: string) => {
    if (!(await confirmDialog(title, text, ok))) return
    await tryTo(async () => {
      if (r.files.length) await db.storage.from(FILES).remove(r.files.map((f) => f.path))
      const { error } = await db.from('requests').delete().eq('id', r.id)
      if (error) throw new Error(error.message)
    })
    await lookForRequests()
  }
  return (
    <div className="card who" data-request={r.id}>
      <Head r={r} />
      {r.status === 'visit' && (
        <div className="issue warn">
          <div>
            An electrician needs to come and check this before it can go on your build{r.visit_pence ? `. It is ${pounds(r.visit_pence)}, paid to ${by} direct` : ''}.{r.day ? '' : ' Get in touch with them to arrange it.'}
          </div>
        </div>
      )}
      {r.visited_on && <div className="small muted">Checked on {fmtDate(r.visited_on)}.</div>}
      {r.answer && (
        <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
          <b>{by[0].toUpperCase() + by.slice(1)}:</b> {r.answer}
        </p>
      )}
      {others && r.status === 'accepted' && !r.done_at && !r.answer && <div className="small muted">It will show on your build when {by} next brings it up to date.</div>}
      {(shown || r.status === 'draft' || r.status === 'sent' || r.status === 'visit' || (r.day && !r.done_at)) && (
        <div className="acts">
          {shown && r.status !== 'draft' && (
            <button className="btn sm" onClick={() => void tryTo(() => propose(build.id, { was: r }))}>
              <Box size={15} /> Show it in 3D
            </button>
          )}
          {r.status === 'draft' && (
            <button className="btn sm primary" onClick={() => askFor({ was: r })}>
              Finish and send
            </button>
          )}
          {(r.status === 'sent' || r.status === 'visit') && (
            <button className="btn sm" onClick={() => askFor({ was: r })}>
              <Pencil size={15} /> {others && !r.files.length ? 'Change it, or add the certificate' : 'Change it'}
            </button>
          )}
          {!r.done_at && <InCalendar r={r} by={by[0].toUpperCase() + by.slice(1)} />}
          {r.status === 'draft' && (
            <button className="btn sm ghost danger" onClick={() => void drop('Throw this away?', 'It has not been sent, and nothing has been paid for it.', 'Throw away')}>
              Throw away
            </button>
          )}
          {r.status === 'sent' && !others && (
            <button className="btn sm ghost danger" onClick={() => void drop('Take it back?', 'Your electrician will no longer see it.', 'Take it back')}>
              Take it back
            </button>
          )}
        </div>
      )}
    </div>
  )
}

type Doing = 'accepted' | 'visit' | 'declined' | 'day' | 'job'

/** One to be answered, and then to be got on with. */
function Theirs({ r, who, firm }: { r: Request; who?: Asker; /** Whose it is, where that is another company. */ firm?: string }) {
  const may = useAccount((s) => s.me?.may)
  const mine = useAccount((s) => s.me?.firm?.id)
  const job = useStore((s) => jobOf(r, s.index, mine))
  const [doing, setDoing] = useState<Doing>()
  const [busy, setBusy] = useState(false)
  const others = r.kind === 'add'
  const name = who?.name || who?.email || 'The customer'
  // with no build that it is about, where it is to be done is an address
  const at = r.copy_id ? '' : r.place
  const party = { name: who?.name ?? '', email: who?.email ?? '', phone: who?.phone ?? '', address: '', postcode: '' }
  const about = [r.details, r.place && `Where: ${r.place}`].filter(Boolean).join('\n')
  const { toastWith } = useStore.getState()
  const work = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    const ok = await tryTo(fn, done)
    setBusy(false)
    return ok
  }
  const back = () => work(() => answerIt(r, 'sent'), 'Your answer has been taken back. It is waiting to be answered again.')
  /** Said here, it is ticked off on the job as well. */
  const isDone = async (done: boolean) => {
    await moveIt(r, { done })
    if (job && !job.from) await changeJob(job.id, (d) => setDone(d, noteOf(r), done))
  }
  const finished = async (done: boolean) => {
    if (await work(() => isDone(done))) toastWith(done ? `Done. ${name} will see that.` : 'Still to do', { label: 'Undo', run: () => void tryTo(() => isDone(!done)) })
  }

  const open = async (): Promise<boolean> => {
    if (!r.job_id) return false
    let from: { id: ID; name: string } = useAccount.getState().me!.firm!
    if (r.job_firm) from = { id: r.job_firm, name: useRequests.getState().firms[r.job_firm] ?? 'Another company' }
    else if (firm) from = { id: r.firm_id, name: firm }
    // there is more to do for them on this page, so the way back to it stays in sight
    const back = wayBack(useStore.getState())
    await openTheirs(from, r.job_id)
    const p = useStore.getState().project
    if (!p || (p.from?.id ?? p.id) !== r.job_id) throw new Error('That job could not be opened.')
    useStore.getState().setUi({ from: back })
    return true
  }
  /** To the job, with what there is to do on it once it has been said yes to. */
  const toJob = () =>
    work(async () => {
      if (!(await open())) return
      const { project: p, ui, setUi } = useStore.getState()
      setUi({ tab: p!.only ? 'certs' : 'model', from: ui.from })
      if (r.status === 'accepted' && !r.done_at) await onTheJob(r)
    })
  /** What they would like, in its place on the job, for as much of it as has not been put on the drawing yet. */
  const wants = readWants(r.wants)
  const inPlace = () =>
    work(async () => {
      if (!(await open())) return
      const s = useStore.getState()
      let there = 0
      s.mutate((d) => {
        there = bringWants(d, r.id, wants)
        // gone through once already: what was left out is there to be thought about again
        const mine = (d.wishes ?? []).filter((w) => w.ask === r.id)
        if (!wishesOf(d).some((w) => w.ask === r.id)) for (const w of mine) delete w.out
      })
      const { project: p, ui, setUi, goTo, toast } = useStore.getState()
      if (!p || readOnly(useStore.getState())) return
      if (!there) return toast('That part of the drawing is not there any more, so there is nowhere to show it.', 6000)
      setUi({ tab: 'model', mode: '3d', tool: 'select', from: ui.from })
      const next = wishesOf(p).find((w) => w.ask === r.id)
      const got = p.wishes?.find((w) => w.ask === r.id && w.got)
      if (next) goTo({ t: 'wish', id: next.id })
      else if (got) goTo({ t: got.kind === OTHER ? 'note' : 'point', id: got.got! })
    })
  /** What they sent in goes on the job, with the rest of its certificates. */
  const toCerts = () =>
    work(async () => {
      const files = await fetchFiles(r.files)
      if (!(await open())) return
      const p = useStore.getState().project!
      startImport({ files, own: [], job: p.id, known: { by: r.done_by, issued: r.done_on ?? undefined, client: p.client.name } })
    })
  const price = (kind: 'quote' | 'invoice') =>
    work(async () => {
      // shown on a drawing that is here: it is counted there, with its cable and the time, like anything an electrician shows
      if (kind === 'quote' && wants.length && r.job_id && job) {
        if (!(await open())) return
        const { from } = useStore.getState().ui
        let ids: ID[] = []
        useStore.getState().mutate((d) => {
          bringWants(d, r.id, wants)
          ids = (d.wishes ?? []).filter((w) => w.ask === r.id && !w.out).map((w) => w.id)
        })
        if (ids.length) {
          await startPaper(kind, { job: job.id, title: r.title, details: about, shown: ids })
          return useStore.getState().setUi({ from })
        }
      }
      const made = await startPaper(kind, { ...(job ? { job: job.id } : { who: party, at: splitAddress(at) }), title: r.title, details: about, lines: wantLines(wants).map((l) => ({ text: sayLine({ ...l, n: 1 }), qty: l.n, kind: l.kind })) })
      if (made && !job && !r.job_id) putOnJob(r, made.job, r.title)
    })
  const upToDate = () =>
    work(async () => {
      if (!job || !who) throw new Error('Open the job first, then bring their copy up to date from Share.')
      await give([job.id], who.email)
      await moveIt(r, { done: true })
    }, `${name} has it as it is now, with this on it.`)

  const open_ = r.job_id && (
    <button className="btn sm" disabled={busy} onClick={() => void toJob()}>
      {others && r.status === 'accepted' ? 'Open the job to add it' : 'Open the job'}
    </button>
  )
  const dayButton = (first?: boolean) => (
    <button className={`btn sm ${first ? 'primary' : ''}`} disabled={busy} onClick={() => setDoing('day')} data-tour="set-day">
      <CalendarDays size={15} /> {r.day ? 'Change the day' : 'Set a day'}
    </button>
  )
  const quote = (
    <button className="btn sm" disabled={busy} onClick={() => void price('quote')} data-tour="request-quote">
      <ReceiptText size={15} /> Make a quote
    </button>
  )
  const see = wants.length > 0 && r.job_id && (
    <button className="btn sm primary" disabled={busy} onClick={() => void inPlace()} data-tour="request-3d">
      <Box size={15} /> Show it in 3D
    </button>
  )
  const startJob = !r.job_id && !firm && (
    <button className="btn sm" disabled={busy} onClick={() => setDoing('job')}>
      <Plus size={15} /> Start a job for it
    </button>
  )
  return (
    <div className="card who" data-request={r.id}>
      <Head r={r} ours more={[name !== 'The customer' && name, firm && `to ${firm}`].filter(Boolean).join(', ')} />
      {r.status === 'draft' && (
        <div className="acts">
          <button
            className="btn sm"
            disabled={busy}
            onClick={async () => {
              if (!(await confirmDialog('Send this one free?', `It has not been paid for. Letting them off the ${pounds(r.fee_pence)} sends it to the electrician now.`, 'Send it free'))) return
              await work(() => ask('people', { do: 'waive', request: r.id }), 'Sent, with nothing to pay.')
              await lookForRequests()
            }}
          >
            <Gift size={15} /> Let them off the {pounds(r.fee_pence)}
          </button>
        </div>
      )}
      {others && !r.files.length && (r.status === 'sent' || r.status === 'visit') && <div className="issue warn">No certificate was sent with this, so an electrician has to check the work before it is accepted.</div>}
      {r.status === 'visit' && r.visit_pence !== null && <div className="small">You said {pounds(r.visit_pence)} to go and check it, which they pay you direct.</div>}
      {r.answer && (
        <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
          <b>You said:</b> {r.answer}
        </p>
      )}
      {who && r.status !== 'draft' && !r.done_at && <Reach phone={who.phone} email={who.email} />}
      {may && r.status !== 'draft' && (
        <div className="acts">
          {/* somebody else's work: on the strength of its certificate, or of a visit */}
          {others && (r.status === 'sent' || r.status === 'visit') && (
            <>
              <button className="btn sm primary" disabled={busy} onClick={() => setDoing('accepted')}>
                Accept
              </button>
              <button className="btn sm" disabled={busy} onClick={() => setDoing('visit')}>
                {r.status === 'visit' ? 'Change the visit' : 'Needs a visit'}
              </button>
              {open_}
              <button className="btn sm ghost danger" disabled={busy} onClick={() => setDoing('declined')}>
                Do not accept
              </button>
            </>
          )}
          {others && r.status === 'accepted' && (
            <>
              {open_}
              {r.files.length > 0 && (
                <button className="btn sm" disabled={busy} onClick={() => void toCerts()}>
                  <FileText size={15} /> Put the certificate on the job
                </button>
              )}
              {!r.done_at && job && who && (
                <button className="btn sm primary" disabled={busy} onClick={() => void upToDate()}>
                  <Check size={15} /> Bring their copy up to date
                </button>
              )}
            </>
          )}
          {!others && r.status === 'sent' && (
            <>
              {see}
              {dayButton(!see)}
              {quote}
              {open_ || startJob}
              <button className="btn sm ghost danger" disabled={busy} onClick={() => setDoing('declined')}>
                Say no
              </button>
            </>
          )}
          {!others && r.status === 'accepted' && !r.done_at && (
            <>
              <button className={`btn sm ${r.day && r.day <= today() ? 'primary' : ''}`} disabled={busy} onClick={() => void finished(true)}>
                <Check size={15} /> It is done
              </button>
              {see}
              {dayButton()}
              {quote}
              {open_ || startJob}
            </>
          )}
          {!others && r.done_at && (
            <>
              <button className="btn sm" disabled={busy} onClick={() => void price('invoice')}>
                <ReceiptText size={15} /> Make an invoice
              </button>
              {open_}
            </>
          )}
          {r.done_at ? (
            <button className="btn sm ghost" disabled={busy} onClick={() => void finished(false)}>
              Not done after all
            </button>
          ) : (
            r.status !== 'sent' && (
              <button className="btn sm ghost" disabled={busy} onClick={() => void back()}>
                Take my answer back
              </button>
            )
          )}
        </div>
      )}
      {doing === 'job' && (
        <NewJob
          who={party}
          at={at}
          onClose={() => setDoing(undefined)}
          onMade={(id, called) => {
            void tryTo(() => onTheJob(r))
            putOnJob(r, id, called)
          }}
        />
      )}
      {doing === 'day' && <Day r={r} name={name} onClose={() => setDoing(undefined)} />}
      {doing && doing !== 'job' && doing !== 'day' && <Answer r={r} doing={doing} onClose={() => setDoing(undefined)} />}
    </div>
  )
}

/** When somebody is coming, and a word to go with it. */
function Day({ r, name, onClose }: { r: Request; name: string; onClose: () => void }) {
  const mine = useAccount((s) => s.me?.firm?.id)
  const job = useStore((s) => jobOf(r, s.index, mine))
  const [day, setDay] = useState(r.day ?? '')
  const [words, setWords] = useState(r.answer)
  const [book, setBook] = useState(true)
  const [busy, setBusy] = useState(false)
  const send = async (to: string | null) => {
    setBusy(true)
    const ok = await tryTo(() => moveIt(r, { day: to, words: words.trim() }), to ? `${name} will see that you are coming ${/^t/.test(dayWord(to, today())) ? dayWord(to, today()) : `on ${dayWord(to, today())}`}.` : 'The day is taken off.')
    setBusy(false)
    if (!ok) return
    onClose()
    if (to && job && book) run(bookIn(job, { day: to }))
  }
  return (
    <Modal
      title={r.day ? 'Change the day' : 'Set a day'}
      onClose={onClose}
      footer={
        <>
          {r.day && (
            <button className="btn ghost" disabled={busy} onClick={() => void send(null)}>
              No day yet
            </button>
          )}
          <button className="btn primary" disabled={busy || !day} onClick={() => void send(day)}>
            {busy ? 'Sending…' : 'Tell them'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Field label="The day you are coming">
          <input type="date" value={day} min={today()} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Text label="Anything to tell them (optional)" area rows={3} placeholder="e.g. Between 8 and 10 in the morning" value={words} onChange={setWords} />
        {job && <Toggle label={`Book ${job.name || 'the job'} in for that day as well`} checked={book} onChange={setBook} />}
      </div>
    </Modal>
  )
}

function Answer({ r, doing, onClose }: { r: Request; doing: 'accepted' | 'visit' | 'declined'; onClose: () => void }) {
  const [words, setWords] = useState(r.answer)
  const [price, setPrice] = useState<number | undefined>(r.visit_pence === null ? undefined : r.visit_pence / 100)
  const [day, setDay] = useState(r.day ?? '')
  const [checked, setChecked] = useState(r.visited_on ?? today())
  const [busy, setBusy] = useState(false)
  const others = r.kind === 'add'
  // taken on the strength of a certificate, or of a visit
  const seen = others && (!r.files.length || r.status === 'visit' || !!r.visited_on)
  const send = async () => {
    setBusy(true)
    const ok = await tryTo(async () => {
      await answerIt(r, doing, { words, visit: doing === 'visit' && price !== undefined ? Math.round(price * 100) : undefined, visited: doing === 'accepted' && seen ? checked : undefined })
      if (doing === 'visit' && day !== (r.day ?? '')) await moveIt(r, { day: day || null })
    }, 'Answered.')
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Modal
      title={doing === 'accepted' ? 'Accept it' : doing === 'visit' ? 'An electrician has to check it' : others ? 'Do not accept it' : 'Say no'}
      onClose={onClose}
      footer={
        <button className="btn primary" disabled={busy || (doing === 'declined' && !words.trim())} onClick={() => void send()}>
          {busy ? 'Sending…' : 'Send the answer'}
        </button>
      }
    >
      <div className="col gap12">
        {doing === 'visit' && (
          <div className="grid c2">
            <Num label="What you charge to go and check it" unit="£" min={0} value={price} onChange={setPrice} hint="They pay you direct, not through the app." />
            <Field label="The day you are coming, if you know it">
              <input type="date" value={day} min={today()} onChange={(e) => setDay(e.target.value)} />
            </Field>
          </div>
        )}
        {doing === 'accepted' && seen && (
          <Field label="The day it was checked">
            <input type="date" value={checked} max={today()} onChange={(e) => setChecked(e.target.value)} />
          </Field>
        )}
        <Text label={doing === 'declined' ? 'Why not' : 'Anything to tell them (optional)'} area rows={3} value={words} onChange={setWords} />
        {doing === 'accepted' && <p className="small muted">Then open the job to draw it on, and bring the customer’s copy up to date from here.</p>}
      </div>
    </Modal>
  )
}
