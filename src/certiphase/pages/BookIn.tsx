// Putting something in the calendar: a job with whoever is going, or anything else.

import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { book, changeVisit, clashes, removeVisit, setStatus, soonest, unbook, usual } from '../data/acts'
import { choicesNow, listOf, set, useCp, useMe, useRow, useRows, useTeam } from '../data/store'
import { VISIT_KIND } from '../model/choices'
import { daysOfWork } from '../model/holidays'
import { byNewest, isDone, isLive, jobMatches, clientOf, nextVisit, onlyChanged, STATUS, goesAhead } from '../model/jobs'
import type { Day, ID, Job, Status, Visit, VisitKind } from '../model/types'
import { addDays, at, clock, dayOf, daysBetween, endsAt, long, minutes, nextDay, overnight, short, timeOf } from '../model/when'
import { Tag } from '../ui/brand'
import { Area, Btn, Chip, Field, firstName, Group, Item, Note, Search, Seg, Sheet, StatusPill, Stepper, Text, Toggle, Who } from '../ui/kit'
import { JobLine, useClientOf } from '../ui/jobbits'
import { DayBox } from '../ui/liveday'
import { close, go, open, say } from '../ui/nav'
import { NewJob } from './JobForm'

const OTHER: VisitKind[] = ['quote', 'meeting', 'training', 'other']

/**
 * Give a job another status, and say so. To be scheduled it has to have a visit that is still to come, so one without is asked for
 * it; one that is not scheduled any more, or will not go ahead, has none.
 */
export function putJob(j: Job, to: Status): void {
  if (to === j.status) return
  const has = j.status !== 'new' && j.status !== 'unfinished' && !!nextVisit(listOf(useCp.getState().all, 'visits'), j.id)
  if (to === 'booked' && !has) return open(<BookIn job={j.id} scheduled />)
  const { gone, back } = setStatus(j, to)
  say(`${j.number}: ${STATUS[to].name.toLowerCase()}${gone ? `. ${gone} ${gone === 1 ? 'visit' : 'visits'} removed from the calendar` : ''}`, { name: 'Undo', act: back })
}

export function BookIn({ was, job, day, staff, start, end, scheduled }: { was?: Visit; job?: ID; day?: Day; staff?: ID[]; start?: string; end?: string; /** The job is "Scheduled" with it, however far it had got. */ scheduled?: boolean }) {
  const me = useMe()
  const people = useTeam(was?.staff)
  const jobs = useRows('jobs')
  const [what, setWhat] = useState<'job' | 'other'>(was ? (was.job_id ? 'job' : 'other') : me.boss ? 'job' : 'other')
  const [on, setOn] = useState<ID | null>(was?.job_id ?? job ?? null)
  const j = useRow('jobs', on)
  const [kind, setKind] = useState<VisitKind>(was && was.kind !== 'job' ? was.kind : me.boss ? 'quote' : 'own')
  const [title, setTitle] = useState(was?.title ?? '')
  const [who, setWho] = useState<ID[]>(was?.staff ?? staff ?? (me.boss ? (j?.staff ?? []) : [me.id]))
  const hours = usual(who[0] ?? me.id)
  const [d, setD] = useState<Day>(() => (was ? dayOf(was.starts) : (day ?? soonest(who[0]))))
  const [last, setLast] = useState<Day>(was ? dayOf(was.ends) : d)
  const [from, setFrom] = useState(was ? timeOf(was.starts) : (start ?? hours.start))
  const [to, setTo] = useState(was ? timeOf(was.ends) : (end ?? (start ? clock(minutes(start) + 120) : hours.end)))
  const [whole, setWhole] = useState(was?.all_day ?? false)
  const [many, setMany] = useState(1)
  const [notes, setNotes] = useState(was?.notes ?? '')
  // somebody has to go back to a job that is completed: whether it is open again with that is for the creator to say, as it counts for the month that it was completed in
  const [again, setAgain] = useState(false)
  // on for more than a day. One that only goes past midnight has the one date, like any other
  const span = !!was && dayOf(was.starts) !== dayOf(was.ends) && !overnight(was.starts, was.ends)
  // the times of a whole day are midnight to midnight, and nobody means those once it is not
  const setAll = (all: boolean) => {
    setWhole(all)
    if (!all && from === '00:00' && to === '23:59') {
      setFrom(hours.start)
      setTo(hours.end)
    }
  }
  const own = !me.boss
  // something that was put in for them is only theirs to look at
  const fixed = own && !!was && was.by_id !== me.id
  const days = useMemo(() => (was ? [d] : daysOfWork(d, many, hours.days, choicesNow())), [d, many, was, hours.days])
  const times = (x: Day) => {
    const starts = at(x, whole ? '00:00' : from || '00:00')
    return { starts, ends: whole ? at(span ? last : x, '23:59') : span ? at(last, to || '00:00') : endsAt(starts, to || '00:00') }
  }
  const back = span && last < d
  // no longer than the account takes it
  const far = span && daysBetween(d, last) > 91
  const wrong = back || far || (!whole && (!from || !to || Date.parse(times(d).ends) <= Date.parse(times(d).starts)))
  const next = !whole && !wrong && nextDay(times(d).starts, times(d).ends)
  const bump = !wrong && who.length ? days.flatMap((x) => clashes(who, times(x).starts, times(x).ends, was?.id).map((c) => ({ ...c, day: x }))) : []
  const ready = !wrong && who.length > 0 && (what === 'job' ? !!on : !!title.trim() || kind !== 'own')
  const save = () => {
    if (!ready) return
    const row = { job_id: what === 'job' ? on : null, kind: what === 'job' ? ('job' as const) : kind, title: what === 'job' ? '' : title.trim(), all_day: whole, staff: who, notes: notes.trim() }
    if (was) {
      close()
      return say('Visit updated', { name: 'Undo', act: changeVisit(was, onlyChanged({ ...row, ...times(d) }, was, ['starts', 'ends', 'all_day'])) })
    }
    const made = days.map((x) => book({ ...row, ...times(x) }))
    if (on && (scheduled || (again && j && isDone(j))) && useCp.getState().all.jobs[on]?.status !== 'booked') set('jobs', on, { status: 'booked' })
    close()
    say(what === 'job' ? `Scheduled for ${short(days[0])}${days.length > 1 ? ` and ${days.length - 1} more ${days.length === 2 ? 'day' : 'days'}` : ''}` : 'Added to calendar', { name: 'Undo', act: () => unbook(made, what === 'job' ? j : undefined) })
  }
  return (
    <Sheet
      title={was ? (own ? 'Calendar entry' : 'Edit visit') : own ? 'Add calendar entry' : 'Schedule visit'}
      foot={
        !fixed && (
          <Btn as="lead" big disabled={!ready} onClick={save}>
            {was ? 'Save' : what === 'job' ? (days.length > 1 ? `Schedule ${days.length} days` : 'Schedule') : 'Add'}
          </Btn>
        )
      }
    >
      {me.boss && !was && !job && <Seg full label="What to schedule" value={what} set={setWhat} options={[['job', 'Job'], ['other', 'Other']]} />}
      {what === 'job' ? (
        j ? (
          <Chosen id={j.id} change={was || job ? undefined : () => setOn(null)} />
        ) : (
          <PickJob pick={(id) => (setOn(id), setWho(jobs.find((x) => x.id === id)?.staff.length ? jobs.find((x) => x.id === id)!.staff : who))} fresh={() => (close(), open(<NewJob day={d} staff={who} start={start} />))} />
        )
      ) : (
        <>
          {me.boss && (
            <Group label="Type">
              {OTHER.map((k) => <Chip key={k} on={k === kind} press={() => setKind(k)}>{VISIT_KIND[k]}</Chip>)}
            </Group>
          )}
          <Text label="Title" value={title} set={setTitle} disabled={fixed} placeholder={own ? 'For example, dental appointment' : VISIT_KIND[kind]} />
        </>
      )}
      {was && j && isDone(j) && !goesAhead(was, { [j.id]: j }) && <Note>The job was completed before this visit. Remove it if nobody needs to go.</Note>}
      {what === 'job' && j && isDone(j) && !was && !scheduled && (
        <Toggle on={again} set={setAgain} hint={again ? 'It will count as completed on the day that it is completed again.' : 'The job is completed. Employees cannot clock in to it unless it is reopened.'}>Reopen the job</Toggle>
      )}
      {me.boss && (
        <div className="cp-field">
          <span className="cp-label">Employees</span>
          <Who value={who} set={setWho} among={people} />
          {!who.length && <div className="cp-hint">Select at least one employee.</div>}
        </div>
      )}
      <div className="cp-two half">
        <Field label={span ? 'First day' : 'Date'}>{(id) => <DayBox id={id} value={d} disabled={fixed} set={(v) => v && (setD(v), setLast(addDays(last, daysBetween(d, v))))} />}</Field>
        {span ? (
          <Field label="Last day" bad={back ? 'The last day must not be before the first.' : far && 'A visit can be up to 92 days long.'}>{(id) => <DayBox id={id} value={last} min={d} disabled={fixed} set={(v) => v && setLast(v)} />}</Field>
        ) : !was && me.boss ? (
          <Field label="Number of days">{() => <Stepper label="Days" value={many} min={1} max={20} set={setMany} />}</Field>
        ) : (
          <div className="cp-row cp-2" style={{ alignSelf: 'end', minHeight: 'var(--tall)' }}>{long(d)}</div>
        )}
      </div>
      {!whole && (
        <div className="cp-two half">
          <Field label="Start">{(id) => <input id={id} type="time" className="cp-input" value={from} disabled={fixed} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="End" hint={next} bad={wrong && !back && !far && (from && to ? 'The end must be after the start.' : 'Enter a start and an end time.')}>{(id) => <input id={id} type="time" className="cp-input" value={to} disabled={fixed} onChange={(e) => setTo(e.target.value)} />}</Field>
        </div>
      )}
      {!fixed && (
        <>
          {me.boss && !whole && (
            <div className="cp-chips" role="group" aria-label="Times">
              <Chip on={from === hours.start && to === '12:00'} press={() => (setFrom(hours.start), setTo('12:00'))}>Morning</Chip>
              <Chip on={from === '12:30' && to === hours.end} press={() => (setFrom('12:30'), setTo(hours.end))}>Afternoon</Chip>
              <Chip on={from === hours.start && to === hours.end} press={() => (setFrom(hours.start), setTo(hours.end))}>Full day</Chip>
            </div>
          )}
          <Toggle on={whole} set={setAll}>All day</Toggle>
        </>
      )}
      {days.length > 1 && <p className="cp-hint">{days.map(short).join(', ')}</p>}
      {bump.slice(0, 4).map((c) => (
        <Note key={c.staff + c.day + c.why}>{c.staff === me.id ? 'You are' : `${firstName(people.find((p) => p.id === c.staff))} is`} {c.why}{days.length > 1 ? `, on ${short(c.day)}` : ''}.</Note>
      ))}
      {(!fixed || notes) && <Area label="Note" optional rows={2} value={notes} set={setNotes} />}
      {was && !fixed && (
        <Btn as="bad" onClick={() => (close(), say('Removed from calendar', { name: 'Undo', act: removeVisit(was) }))}>
          <Trash2 size={16} />
          Remove from calendar
        </Btn>
      )}
    </Sheet>
  )
}

function Chosen({ id, change }: { id: ID; change?: () => void }) {
  const j = useRow('jobs', id)
  const c = useClientOf(j)
  if (!j) return null
  return (
    <div className="cp-card" style={{ padding: 14 }}>
      <div className="cp-row far" style={{ marginBottom: 6 }}>
        <Tag>{j.number}</Tag>
        <StatusPill status={j.status} />
      </div>
      <div className="cp-b">{j.title}</div>
      <div className="cp-2 cp-sm">{c?.name}</div>
      <div className="cp-btns" style={{ marginTop: 12 }}>
        <Btn small onClick={() => go('job', { id })}>Open job<ChevronRight size={16} /></Btn>
        {change && <Btn small onClick={change}>Change job</Btn>}
      </div>
    </div>
  )
}
/** Find a job: the ones waiting to be booked in come first. */
function PickJob({ pick, fresh }: { pick: (id: ID) => void; fresh: () => void }) {
  const jobs = useRows('jobs')
  const clients = useCp((s) => s.all.clients)
  const [find, setFind] = useState('')
  const list = useMemo(() => {
    const order = { new: 0, unfinished: 1, going: 2, booked: 3 } as Record<string, number>
    return jobs.filter((j) => (find ? j.status !== 'cancelled' : isLive(j)) && jobMatches(find, j, clientOf(j, clients))).sort((a, b) => Number(b.urgent) - Number(a.urgent) || (order[a.status] ?? 9) - (order[b.status] ?? 9) || byNewest(a, b)).slice(0, 7)
  }, [jobs, clients, find])
  return (
    <div className="cp-col" style={{ gap: 10 }}>
      <Search value={find} set={setFind} placeholder="Search by number, client or address" />
      <div className="cp-card none">
        <div className="cp-list">
          {list.map((j) => (
            <JobLine key={j.id} job={j} press={() => pick(j.id)} />
          ))}
          <Item press={fresh}>
            <Plus size={17} />
            <span className="cp-b cp-grow">Create new job</span>
          </Item>
        </div>
      </div>
    </div>
  )
}
