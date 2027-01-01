// The jobs on a build. Each is told scene by scene on the drawing, for whoever is to do it to be taken through. They are in
// whatever folders they have been put in, with what there is still to do first.

import { CalendarDays, Check, ChevronDown, ClipboardPlus, Clock, Folder, Pencil, Play, Plus, Search, Send, UserRound, X } from 'lucide-react'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { useRole } from '../account/state'
import { today, uid } from '../model/basics'
import { dayWord } from '../model/dates'
import { explainName, foldersOf, isDone, renameFolder, stepsOf } from '../model/explain'
import { jobCalled, whereIs } from '../model/shown'
import { readOnly, useProject, useStore } from '../model/store'
import type { Explain } from '../model/types'
import { CompanyStrip } from '../ui/Company'
import { Empty, Modal, Seg, Text, fmtDate } from '../ui/kit'
import { UndoRedo } from '../ui/Undo'
import { change, goThrough, inTurn, mayMake, newJob, onDrawing, sendExplain, shootFile } from './explaining'
import { PhotoStep } from './Frames'
import { StepPicture } from './Marks'
import { SharedWith } from './SharedWith'
import './explain.css'

/** The number that a job has in Certiphase, for whoever has both. */
const NumberThere = __ACCOUNTS__ ? lazy(() => import('../account/InCertiphase').then((m) => ({ default: m.NumberThere }))) : undefined

type Show = 'open' | 'done' | 'all'

/** Folders that have been folded away, for as long as the app is open. */
const shut = new Set<string>()

/** The way to begin one: on the drawing, or with a photo where there is no drawing. */
export function NewJobButton({ folder, className = 'btn primary', children }: { folder?: string; className?: string; children?: ReactNode }) {
  const p = useProject()
  const { setUi } = useStore.getState()
  if (p.only)
    return (
      <PhotoStep
        label="New job, from a photo"
        className={className}
        onFiles={([f]) => {
          setUi({ explaining: { id: uid(), ...(folder ? { folder } : {}) }, explainId: undefined })
          void shootFile(f)
        }}
      />
    )
  return (
    <button className={className} onClick={() => void newJob({ folder })} title={`A new job on ${jobCalled(p)}`} data-tour={folder ? undefined : 'job-new'}>
      {children ?? (
        <>
          <ClipboardPlus size={17} /> New job
        </>
      )}
    </button>
  )
}

export function JobsTab() {
  const p = useProject()
  const ro = useStore(readOnly)
  const role = useRole()
  const [show, setShow] = useState<Show>('open')
  const [q, setQ] = useState('')
  const all = inTurn(p)
  const may = mayMake(p, ro, role)
  const nDone = all.filter(isDone).length
  const nOpen = all.length - nDone
  // with none to do, what has been done is what there is to see
  const at: Show = show === 'open' && !nOpen ? 'all' : show
  const find = q.trim().toLowerCase()
  const list = useMemo(
    () =>
      all.filter((e) =>
        find ? [explainName(e), e.who, e.by, e.folder, ...e.steps.flatMap((s) => [s.name, s.words])].filter(Boolean).join('\n').toLowerCase().includes(find) : at === 'all' || isDone(e) === (at === 'done'),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.explains, at, find],
  )
  const folders = foldersOf({ explains: list })
  const loose = list.filter((e) => !e.folder?.trim())
  const where = whereIs(p)
  const name = jobCalled(p)
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Jobs</div>
        <span className="grow" />
        <UndoRedo />
        {nDone > 0 && nOpen > 0 && (
          <Seg<Show>
            value={at}
            onChange={setShow}
            options={[
              { value: 'open', label: `To do ${nOpen}` },
              { value: 'done', label: `Done ${nDone}` },
              { value: 'all', label: 'All' },
            ]}
          />
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }} data-tour="explain-list">
          <CompanyStrip phone />
          <div className="row jobs-at">
            <div className="grow" style={{ minWidth: 0 }}>
              <h1 className="two-lines">{name}</h1>
              {where && <div className="small muted two-lines">{where}</div>}
            </div>
            {may && all.length > 0 && <NewJobButton />}
          </div>
          {all.length > 5 && (
            <div className="find-box">
              <Search size={15} className="find-glass" />
              <input className="input" placeholder="Search these jobs" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the jobs on this build" data-free />
              {q && (
                <button className="icon-btn sm find-clear" onClick={() => setQ('')} aria-label="Clear">
                  <X size={14} />
                </button>
              )}
            </div>
          )}
          {!all.length ? (
            <Empty
              icon={<ClipboardPlus size={26} />}
              title={`No jobs on ${name} yet`}
              text={
                p.only
                  ? 'Take a photo of each thing that needs doing, point at it, and say what it is. Whoever the job is for goes through them one at a time.'
                  : role === 'customer'
                    ? 'Show your electrician what you would like done. Tap the place on the plan, in 3D or on foot, and say what it is. Add as many scenes as you like, and then send it.'
                    : 'Show what needs doing on the plan, on a wall, in 3D or on foot, and say what it is. Each place is a scene, and there can be as many as it takes. Whoever the job is for is taken from one to the next.'
              }
            >
              {may && <NewJobButton />}
            </Empty>
          ) : !list.length ? (
            <div className="card muted">{find ? `No job here says “${q.trim()}”.` : 'None of them is done yet.'}</div>
          ) : (
            <>
              {folders.map((f) => (
                <InFolder key={f} name={f} jobs={list.filter((e) => e.folder?.trim() === f)} may={may && !ro} open={!!find} />
              ))}
              {loose.length > 0 && (
                <div className="col gap8">
                  {folders.length > 0 && <h2 className="section-title jobs-loose">Not in a folder</h2>}
                  <Cards jobs={loose} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** One folder of them: pressed, it is folded away or opened out. */
function InFolder({ name, jobs, may, open }: { name: string; jobs: readonly Explain[]; may: boolean; /** Something is being looked for, and it may be in here. */ open: boolean }) {
  const p = useProject()
  const key = `${p.id}:${name}`
  const [away, setAway] = useState(() => shut.has(key))
  const [naming, setNaming] = useState(false)
  const fold = () => {
    if (away) shut.delete(key)
    else shut.add(key)
    setAway(!away)
  }
  const up = open || !away
  return (
    <section className="col gap8">
      <div className="row jobs-folder">
        <button className="jobs-folder-name" onClick={fold} aria-expanded={up}>
          <ChevronDown size={16} className={up ? '' : 'away'} />
          <Folder size={17} />
          <b className="ellipsis">{name}</b>
          <span className="muted">{jobs.length}</span>
        </button>
        {may && (
          <>
            <button className="icon-btn sm" onClick={() => setNaming(true)} aria-label={`Rename the folder ${name}`} title="Call it something else, or take the jobs out of it">
              <Pencil size={15} />
            </button>
            <NewJobButton folder={name} className="icon-btn sm">
              <Plus size={17} aria-label={`A new job in ${name}`} />
            </NewJobButton>
          </>
        )}
      </div>
      {up && <Cards jobs={jobs} />}
      {naming && <NameFolder name={name} n={jobs.length} onClose={() => setNaming(false)} />}
    </section>
  )
}

function NameFolder({ name, n, onClose }: { name: string; n: number; onClose: () => void }) {
  const [to, setTo] = useState(name)
  const { toastUndo } = useStore.getState()
  const put = (x: string) => {
    onClose()
    if (x.trim() === name) return
    change((d) => renameFolder(d, name, x))
    toastUndo(x.trim() ? `The folder is called ${x.trim()} now` : `Taken out of ${name}`)
  }
  return (
    <Modal
      title="Folder"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => put('')}>
            {n === 1 ? 'Take the job out of it' : 'Take the jobs out of it'}
          </button>
          <span className="grow" />
          <button className="btn primary" disabled={!to.trim()} onClick={() => put(to)}>
            Save
          </button>
        </>
      }
    >
      <Text label="Call it" value={to} onChange={setTo} />
    </Modal>
  )
}

const Cards = ({ jobs }: { jobs: readonly Explain[] }) => (
  <div className="explain-list">
    {jobs.map((e) => (
      <Card key={e.id} e={e} />
    ))}
  </div>
)

/** One job: pressed it comes up by itself, and its arrow goes straight through it on the drawing. */
function Card({ e }: { e: Explain }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const role = useRole()
  const { setUi } = useStore.getState()
  const now = today()
  const done = isDone(e)
  const ticked = e.steps.filter((s) => s.done).length
  const late = !done && !!e.due && e.due < now
  const theirs = role === 'customer' && !!e.own
  return (
    <div className={`explain-card ${done ? 'done' : ''}`}>
      <button className="explain-main" onClick={() => setUi({ explainId: e.id, explainAt: undefined })}>
        <StepPicture s={e.steps[0]} small />
        <span className="explain-say">
          <b className="two-lines">{explainName(e)}</b>
          <span className="tiny muted">
            {[stepsOf(e), !ro && ticked && !done ? `${ticked} done` : '', e.by, fmtDate(e.updated ?? e.created)].filter(Boolean).join(' · ')}
            {!ro && <SharedWith id={e.id} />}
          </span>
          <span className="row wrap explain-chips">
            {done && (
              <span className="chip ok">
                <Check size={12} /> Done
              </span>
            )}
            {e.urgent && !done && <span className="chip bad">Urgent</span>}
            {e.who && (
              <span className="chip">
                <UserRound size={12} /> {e.who}
              </span>
            )}
            {e.due && !done && (
              <span className={`chip ${late ? 'bad' : 'blue'}`}>
                {late ? <Clock size={12} /> : <CalendarDays size={12} />} {late ? `Was wanted ${dayWord(e.due, now)}` : `Wanted ${dayWord(e.due, now)}`}
              </span>
            )}
            {theirs && e.sent && <span className="chip ok">Sent</span>}
            {NumberThere && !ro && (
              <Suspense fallback={null}>
                <NumberThere build={p.id} job={e.id} />
              </Suspense>
            )}
          </span>
        </span>
      </button>
      {e.steps.some((s) => onDrawing(p, s)) && (
        <button className="icon-btn explain-play-it" onClick={() => goThrough(e.id, Math.max(0, e.steps.findIndex((s) => !s.done)))} aria-label={`Go through ${explainName(e)} on the drawing`} title="Go through it on the drawing">
          <Play size={18} />
        </button>
      )}
      {theirs && !e.sent && (
        <div className="row explain-unsent">
          <span className="small muted grow">Not sent yet</span>
          <button className="btn sm primary" onClick={() => void sendExplain(e.id)}>
            <Send size={14} /> Send
          </button>
        </div>
      )}
    </div>
  )
}
