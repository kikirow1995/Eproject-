// A job in a list of them: as one line, or as a card.

import { Archive, CalendarDays, Check, ClipboardCheck, Clock, Ellipsis, Eye, Folder, NotebookText, Pin, Send, TriangleAlert } from 'lucide-react'
import type { DragEvent } from 'react'
import { accountsOn } from '../account/config'
import { kindsOn, sideOf } from '../certs/kinds'
import { lateOn } from '../model/arrange'
import { bookedWord, dayShort, daysOf, dayTitle } from '../model/dates'
import { folderOf, isAway, isPinned, pathName } from '../model/filing'
import { today } from '../model/basics'
import { underName } from '../model/party'
import { JOB_STATUS } from '../model/progress'
import { useStore } from '../model/store'
import { nextStep } from '../model/today'
import type { Filing, ProjectMeta } from '../model/types'
import { JobIcon, KindTag } from '../ui/Kind'
import { fmtDate } from '../ui/kit'
import { ProgressBar } from '../ui/ProgressBar'
import { jobMenu, run, sendJob } from './jobs'
import { NextButton } from './Today'
import '../ui/arrange.css'

export interface LineProps {
  m: ProjectMeta
  f: Filing
  /** Say which folder it is in: wanted wherever the list is not the folder itself. */
  where?: boolean
  /** Several are being chosen: a tap ticks it rather than opening it. */
  picking?: boolean
  on?: boolean
  onPick?: () => void
  /** The next thing to do is said somewhere else on the page. */
  said?: boolean
  /** Being carried to a folder with the mouse. */
  onDrag?: (e: DragEvent) => void
  dragging?: boolean
  onDragEnd?: () => void
}

const open = (m: ProjectMeta) => run(useStore.getState().openProject(m.id))

/** Which kinds of certificate there are on one that is nothing else. */
const kindsShown = (m: ProjectMeta) => (sideOf(m) === 'certs' ? kindsOn(m) : [])

/** The day it is booked in for, while that is still to come or is on now. */
const dayOn = (m: ProjectMeta, now: string): string => {
  if (m.sharedBy || !m.booked || m.status === 'finished' || m.status === 'invoiced' || m.status === 'paid') return ''
  const days = daysOf(m.booked)
  return days[days.length - 1] < now ? '' : days.includes(now) ? 'Today' : dayTitle(m.booked.day, now)
}

/** Where it has got to, what is late on it, and where it is kept. */
function Marks({ m, f, where, notes = true }: { m: ProjectMeta; f: Filing; where?: boolean; notes?: boolean }) {
  const now = today()
  const late = m.sharedBy ? 0 : lateOn(m, now)
  const day = dayOn(m, now)
  const folder = where ? pathName(f, folderOf(f, m.id)) : ''
  const away = where && isAway(f, m.id)
  const kinds = kindsShown(m)
  return (
    <>
      {kinds.slice(0, kinds.length > 4 ? 3 : 4).map((k) => (
        <KindTag key={k} kind={k} />
      ))}
      {kinds.length > 4 && <span className="chip">{kinds.length - 3} more</span>}
      {m.sharedBy && (
        <span className="chip blue" title="A read-only copy that was shared with you">
          <Eye size={12} /> {m.sharedBy}
        </span>
      )}
      {!m.sharedBy && m.status && !(day && m.status === 'booked') && <span className={`chip ${JOB_STATUS[m.status]?.tone ?? ''}`}>{JOB_STATUS[m.status]?.label ?? m.status}</span>}
      {day && (
        <span className="chip blue" title={`Booked in for ${bookedWord(m.booked!, now)}`}>
          <CalendarDays size={12} /> {day}
        </span>
      )}
      {late > 0 && (
        <span className="chip bad" title={`${late} note${late === 1 ? '' : 's'} past the day ${late === 1 ? 'it was' : 'they were'} to be done by`}>
          <Clock size={12} /> {late} late
        </span>
      )}
      {notes && !m.sharedBy && !!m.jobs?.length && (
        <span className="chip accent" title={`${m.jobs.length} job${m.jobs.length === 1 ? '' : 's'} still to do here`}>
          <ClipboardCheck size={12} /> {m.jobs.length}
        </span>
      )}
      {notes && !m.sharedBy && !!m.open && (
        <span className="chip warn" title={`${m.open} note${m.open === 1 ? '' : 's'} still to deal with`}>
          <NotebookText size={12} /> {m.open}
        </span>
      )}
      {notes && !m.sharedBy && !!m.look && (
        <span className="chip warn" title={`${m.look} ${m.look === 1 ? 'thing looks' : 'things look'} wrong`}>
          <TriangleAlert size={12} /> {m.look}
        </span>
      )}
      {away && (
        <span className="chip">
          <Archive size={12} /> In the archive
        </span>
      )}
      {folder && (
        <span className="chip job-in">
          <Folder size={12} /> <span className="ellipsis">{folder}</span>
        </span>
      )}
    </>
  )
}

export function JobLine({ m, f, where, said, picking, on, onPick, onDrag, dragging, onDragEnd }: LineProps) {
  const now = today()
  const next = picking || said ? undefined : nextStep(m, now)
  const under = underName(m)
  const marks = kindsShown(m).length > 0 || !!m.sharedBy || !!m.status || !!dayOn(m, now) || lateOn(m, now) > 0 || !!m.jobs?.length || !!m.open || !!m.look || (where && (!!folderOf(f, m.id) || isAway(f, m.id)))
  return (
    <div className={`job-line ${on ? 'on' : ''} ${picking ? 'picking' : ''} ${dragging ? 'drag' : ''}`} data-job={m.id} draggable={!!onDrag} onDragStart={onDrag} onDragEnd={onDragEnd}>
      <button className="job-main" onClick={() => (picking ? onPick?.() : open(m))} role={picking ? 'checkbox' : undefined} aria-checked={picking ? !!on : undefined}>
        {picking ? (
          <span className={`job-tick ${on ? 'on' : ''}`}>
            <Check size={16} />
          </span>
        ) : (
          <JobIcon m={m} />
        )}
        <span className="job-words">
          <span className="bold job-name">
            {isPinned(f, m.id) && <Pin size={13} className="job-pin" aria-label="Pinned" />}
            <span className="two-lines">{m.name || 'No name'}</span>
          </span>
          {under && <span className="tiny muted two-lines">{under}</span>}
        </span>
        {marks && (
          <span className="job-chips">
            <Marks m={m} f={f} where={where} />
          </span>
        )}
        <span className="job-side tiny faint nowrap" title={`Last worked on ${fmtDate(m.updated)}`}>
          {m.progress !== undefined && <b className="desk-only">{m.progress}%</b>}
          {dayShort(m.updated, now)}
        </span>
      </button>
      {next && <NextButton m={m} next={next} />}
      {!picking && (
        <button className="icon-btn" onClick={() => jobMenu([m.id])} aria-label={`What to do with ${m.name}`} title="Move it, pin it, rename it, copy it, delete it" aria-haspopup="dialog">
          <Ellipsis size={18} />
        </button>
      )}
    </div>
  )
}

export function JobCard({ m, f, where, picking, on, onPick, onDrag, dragging, onDragEnd }: LineProps) {
  const next = picking ? undefined : nextStep(m, today())
  const go = () => (picking ? onPick?.() : open(m))
  return (
    <div
      className={`card click col ${on ? 'sel' : ''} ${dragging ? 'drag' : ''}`}
      data-job={m.id}
      onClick={go}
      role={picking ? 'checkbox' : 'button'}
      aria-checked={picking ? !!on : undefined}
      tabIndex={0}
      onKeyDown={(e) => e.target === e.currentTarget && (e.key === 'Enter' || (picking && e.key === ' ')) && (e.preventDefault(), go())}
      draggable={!!onDrag}
      onDragStart={onDrag}
      onDragEnd={onDragEnd}
    >
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {picking ? (
          <span className={`job-tick ${on ? 'on' : ''}`} style={{ margin: 6 }}>
            <Check size={16} />
          </span>
        ) : (
          <JobIcon m={m} />
        )}
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold two-lines" style={{ fontSize: 15 }}>
            {m.name || 'No name'}
          </div>
          <div className="small muted two-lines">{underName(m)}</div>
        </div>
        {isPinned(f, m.id) && <Pin size={16} className="job-pin" aria-label="Pinned" />}
      </div>
      <div className="row" style={{ gap: 14, marginTop: 4 }}>
        {m.kind === 'site' && !m.only && <Stat n={m.counts.buildings} word="buildings" />}
        {!m.only && (
          <>
            <Stat n={m.counts.circuits} word="circuits" />
            <Stat n={m.counts.points} word="points" />
          </>
        )}
        <Stat n={m.counts.certificates} word={`certificate${m.counts.certificates === 1 ? '' : 's'}`} />
        <span className="grow" />
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <Marks m={m} f={f} where={where} />
      </div>
      {m.progress !== undefined && (
        <div className="proj-bar" title="Progress on the build">
          <ProgressBar value={m.progress} label={`${m.name}: progress on the build`} />
          <span className="tiny muted nowrap">
            <b style={{ color: 'var(--text)' }}>{m.progress}%</b> done
          </span>
        </div>
      )}
      <span className="grow" />
      <div className="row" style={{ marginTop: 2 }}>
        <span className="tiny faint grow" title={`Last worked on ${fmtDate(m.updated)}`}>
          {dayShort(m.updated, today())}
        </span>
        {next && <NextButton m={m} next={next} />}
        {!picking && accountsOn && !m.sharedBy && (
          <button
            className="icon-btn sm"
            title="Send it to a customer or an engineer"
            aria-label={`Send ${m.name} to somebody`}
            onClick={(e) => {
              e.stopPropagation()
              sendJob(m)
            }}
          >
            <Send size={15} />
          </button>
        )}
        {!picking && (
          <button
            className="icon-btn sm"
            title="Move it, pin it, rename it, copy it, delete it"
            aria-label={`What to do with ${m.name}`}
            aria-haspopup="dialog"
            onClick={(e) => {
              e.stopPropagation()
              jobMenu([m.id])
            }}
          >
            <Ellipsis size={17} />
          </button>
        )}
      </div>
    </div>
  )
}

const Stat = ({ n, word }: { n: number; word: string }) => (
  <div className="stat">
    <b>{n}</b>
    <span className="tiny muted">{word}</span>
  </div>
)

