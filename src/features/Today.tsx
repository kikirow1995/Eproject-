// What there is to do today, for every job at once: each thing on a line of its own, with one button that does what
// comes next. A line that is not wanted is put away, and does not come back.

import { CalendarCheck, CalendarClock, CalendarPlus, CalendarX, ChevronRight, ClipboardCheck, ClipboardList, FileText, ListTodo, Package, PoundSterling, ReceiptText, ThumbsUp, X, type LucideIcon } from 'lucide-react'
import { lazy, Suspense, useMemo, type ComponentType, type ReactNode } from 'react'
import { create } from 'zustand'
import { kindOfForm } from '../certs/kinds'
import { pounds } from '../model/basics'
import { bookedDates } from '../model/dates'
import { owing, paperRows } from '../model/paperrows'
import { localToday } from '../model/progress'
import { useStore } from '../model/store'
import { putAwayToo, toDo, type DayLine, type Next } from '../model/today'
import type { ProjectMeta } from '../model/types'
import { calendarFile } from '../platform/calendar'
import { Some } from '../ui/Arrange'
import { KindMark } from '../ui/Kind'
import { useIsPhone } from '../ui/kit'
import { fetched, twice } from '../ui/lazy'
import '../ui/arrange.css'
import { archive, jobSheet, logToday, noteDone, openAt, openCert, run, useFiling } from './jobs'
import { openPaper, sendPaper } from './sending'

/** Do the next thing on a job. `line`: where it was asked for from the list of what there is to do. */
export function doNext(m: ProjectMeta, x: Next, line?: string): void {
  const at = x.paper && { job: m.id, paper: x.paper.id, kind: x.paper.kind }
  if (x.does === 'open') return run(openAt(m.id))
  if (x.does === 'materials') return run(openAt(m.id, { tab: 'more', moreView: 'prices', pricePage: 'materials' }))
  if (x.does === 'book') return jobSheet({ does: 'book', job: m.id })
  if (x.does === 'tell') return jobSheet({ does: 'tell', job: m.id, cert: x.cert, line })
  if (x.does === 'log') return run(logToday(m.id))
  if (x.does === 'cert') return run(openCert(m.id, x.cert!))
  if (x.does === 'certs') return run(openAt(m.id, { tab: 'certs', certId: undefined }))
  if (x.does === 'bill') return run(openAt(m.id, { tab: 'more', moreView: 'prices', pricePage: 'invoice', paperId: undefined }))
  if (x.does === 'send') return sendPaper(at!)
  if (x.does === 'ask' || x.does === 'remind') return sendPaper({ ...at!, again: true })
  if (x.does === 'done') return run(noteDone(m, x.note!))
  if (x.does === 'job') return run(openAt(m.id, { tab: 'jobs', explainId: x.job, explainAt: undefined }))
  if (x.does === 'assets') return run(openAt(m.id, { tab: 'assets' }))
  return archive([m], true)
}

/** To what a line is about. */
function goTo({ m, about, next }: DayLine): void {
  if (next.paper) return run(openPaper({ job: m.id, paper: next.paper.id, kind: next.paper.kind }))
  if (next.cert) return run(openCert(m.id, next.cert))
  if (next.note) return run(openAt(m.id, { tab: 'notes', noteId: `n:${next.note}` }))
  if (next.job) return doNext(m, next)
  return run(openAt(m.id, about === 'kit' ? { tab: 'assets' } : {}))
}

const ICON: Record<DayLine['about'], LucideIcon> = { booked: CalendarCheck, week: CalendarClock, missed: CalendarX, yes: ThumbsUp, late: PoundSterling, bill: PoundSterling, job: ClipboardCheck, note: ListTodo, draft: FileText, quote: ReceiptText, unsent: ReceiptText, test: ClipboardList, kit: Package }

export function putLineAway(key: string): void {
  useStore.getState().changeSettings('Put away', (s) => void (s.putBy = putAwayToo(s.putBy, key)))
}

/** How many lines there are that only the account knows of: they are drawn by its own code, before the rest of the list. */
export const useToSee = create<{ account: number }>(() => ({ account: 0 }))
// (asked for by its name in a list, so that the rest works before it is there)
const theirs = __ACCOUNTS__ ? Object.values(import.meta.glob<{ default: ComponentType<{ rest: readonly ReactNode[] }> }>('../account/ToSee.tsx'))[0] : undefined
const FromAccount = theirs && lazy(() => twice(theirs))

let last: { from: Parameters<typeof toDo>; lines: DayLine[] } | undefined
/** What came of it the last time, where nothing that it goes by has changed since: whoever comes back to Home has it at once. */
function asLast(...from: Parameters<typeof toDo>): DayLine[] {
  if (!last || last.from.some((x, i) => x !== from[i])) last = { from, lines: toDo(...from) }
  return last.lines
}
/** Everything there is to do, apart from what has been put away. */
export function useToDo(): DayLine[] {
  const index = useStore((s) => s.index)
  const putBy = useStore((s) => s.settings.putBy)
  const f = useFiling()
  const today = localToday()
  return useMemo(() => asLast(index, f, today, putBy), [index, f, today, putBy])
}

/** The list itself. `quiet`: with no jobs here yet, it is only there if the account has something for it. */
export function TodayList({ lines, quiet }: { lines: DayLine[]; quiet?: boolean }) {
  const index = useStore((s) => s.index)
  const account = useToSee((s) => s.account)
  const { setUi } = useStore.getState()
  const today = localToday()
  const sums = useMemo(() => owing(paperRows(index, today)), [index, today])
  const rows = lines.map((x) => <Line key={x.key} x={x} />)
  // for the calendar of the phone or the computer, so that the days are there with everything else that is on
  const days = index.filter((m) => !m.sharedBy && !m.from).flatMap((m) => bookedDates(m)).filter((e) => e.date >= today)
  return (
    <section className="today" data-tour="today" hidden={quiet && !account && !lines.length}>
      <div className="today-head">
        <h2>Today</h2>
        <span className="small muted grow">{new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        {days.length > 0 && (
          <button className="icon-btn" onClick={() => run(fetched(() => import('../model/actions')).then((m) => m.downloadText(calendarFile(days), 'jobs-booked-in.ics', 'text/calendar')))} title="Put the days that are booked in your calendar" aria-label="Put the days that are booked in your calendar">
            <CalendarPlus size={18} />
          </button>
        )}
      </div>
      {!lines.length && !account && <p className="small muted">Nothing is booked in, late or left to finish.</p>}
      <div className="today-list">
        {FromAccount ? (
          <Suspense fallback={<SomeLines rows={rows} />}>
            <FromAccount rest={rows} />
          </Suspense>
        ) : (
          <SomeLines rows={rows} />
        )}
      </div>
      {(sums.owed > 0 || sums.waiting > 0) && (
        <button className="today-money" onClick={() => setUi({ screen: 'papers' })}>
          <span>{[sums.owed > 0 && `${pounds(sums.owed)} to be paid`, sums.waiting > 0 && `${pounds(sums.waiting)} waiting for an answer`].filter(Boolean).join(' · ')}</span>
          <ChevronRight size={16} />
        </button>
      )}
    </section>
  )
}

/** One list, however many places what is in it comes from, with one way to see the rest of it. */
export function SomeLines({ rows }: { rows: readonly ReactNode[] }) {
  const phone = useIsPhone()
  return (
    <Some rows={rows} first={phone ? 4 : 7}>
      {(some) => some}
    </Some>
  )
}

/**
 * One thing to see to: what it is, a few words about it, and the button that does what comes next. `onClick` goes to
 * what it is about, and `onAway` puts the line away for good.
 */
export function SeeLine({ icon, name, say, tone, look, side, acts, onClick, onAway, kind }: { icon: ReactNode; name: string; say?: string; tone?: 'bad' | 'warn' | 'ok'; /** Its square in a colour of its own, where nothing is pressing. */ look?: string; side?: ReactNode; acts?: ReactNode; onClick: () => void; onAway?: () => void; kind?: string }) {
  return (
    <div className="today-row" data-line={kind}>
      <button className="today-main" onClick={onClick}>
        <span className={`today-ico ${tone ?? look ?? ''}`}>{icon}</span>
        <span className="today-words">
          <b>{name}</b>
          {say && <span className="tiny muted two-lines">{say}</span>}
        </span>
        {side}
      </button>
      {acts}
      {onAway && (
        <button className="icon-btn sm" onClick={onAway} aria-label={`Put away: ${name}`} title="Put this away">
          <X size={15} />
        </button>
      )}
    </div>
  )
}

function Line({ x }: { x: DayLine }) {
  const Icon = ICON[x.about]
  // one that is being written looks like what it is
  const form = x.about === 'draft' ? x.m.certs?.find((c) => c.id === x.next.cert)?.formId : undefined
  return (
    <SeeLine
      kind={x.about}
      icon={form ? <KindMark kind={kindOfForm(form)} size={17} /> : <Icon size={17} />}
      look={form && `fk fk-${kindOfForm(form)}`}
      name={x.title}
      say={x.say}
      tone={x.tone}
      onClick={() => goTo(x)}
      onAway={() => putLineAway(x.key)}
      acts={
        <button className="btn sm" onClick={() => doNext(x.m, x.next, x.key)}>
          {x.next.label}
        </button>
      }
    />
  )
}

/** The next thing to do on a job, on its line in a list. */
export function NextButton({ m, next }: { m: ProjectMeta; next: Next }) {
  return (
    <button
      className="btn sm job-next"
      onClick={(e) => {
        e.stopPropagation()
        doNext(m, next)
      }}
    >
      {next.label}
    </button>
  )
}
