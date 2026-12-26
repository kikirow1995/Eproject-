// Putting something in the calendar: a job with whoever is going, or anything else.

import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { book, clashes, usual } from '../data/acts'
import { add, choicesNow, del, set, useCp, useMe, useRow, useRows, useTeam } from '../data/store'
import { VISIT_KIND } from '../model/choices'
import { daysOff } from '../model/holidays'
import { byNewest, isLive, jobMatches, clientOf } from '../model/jobs'
import type { Day, ID, Visit, VisitKind } from '../model/types'
import { addDays, at, clock, dayOf, long, minutes, short, timeOf, today, weekday } from '../model/when'
import { Tag } from '../ui/brand'
import { Area, Btn, Chip, Field, firstName, Group, Item, Note, Search, Seg, Sheet, StatusPill, Stepper, Text, Toggle, Who } from '../ui/kit'
import { JobLine, useClientOf } from '../ui/jobbits'
import { close, go, open, say } from '../ui/nav'
import { NewJob } from './JobForm'

const OTHER: VisitKind[] = ['quote', 'meeting', 'training', 'other']

export function BookIn({ was, job, day, staff, start }: { was?: Visit; job?: ID; day?: Day; staff?: ID[]; start?: string }) {
  const me = useMe()
  const people = useTeam()
  const jobs = useRows('jobs')
  const [what, setWhat] = useState<'job' | 'other'>(was ? (was.job_id ? 'job' : 'other') : me.boss ? 'job' : 'other')
  const [on, setOn] = useState<ID | null>(was?.job_id ?? job ?? null)
  const j = useRow('jobs', on)
  const [kind, setKind] = useState<VisitKind>(was && was.kind !== 'job' ? was.kind : me.boss ? 'quote' : 'own')
  const [title, setTitle] = useState(was?.title ?? '')
  const [who, setWho] = useState<ID[]>(was?.staff ?? staff ?? (me.boss ? (j?.staff ?? []) : [me.id]))
  const hours = usual(who[0] ?? me.id)
  const [d, setD] = useState<Day>(was ? dayOf(was.starts) : (day ?? today()))
  const [last, setLast] = useState<Day>(was ? dayOf(was.ends) : (day ?? today()))
  const [from, setFrom] = useState(was ? timeOf(was.starts) : (start ?? hours.start))
  const [to, setTo] = useState(was ? timeOf(was.ends) : start ? clock(Math.min(minutes(start) + 120, 1439)) : hours.end)
  const [whole, setWhole] = useState(was?.all_day ?? false)
  const [many, setMany] = useState(1)
  const [notes, setNotes] = useState(was?.notes ?? '')
  const span = !!was && dayOf(was.starts) !== dayOf(was.ends)
  const own = !me.boss
  // something that was put in for them is only theirs to look at
  const fixed = own && !!was && was.by_id !== me.id
  const days = useMemo(() => {
    if (was || many === 1) return [d]
    // as many working days in a row, stepping over the weekend and bank holidays
    const off = daysOff(d, addDays(d, 60), choicesNow())
    const out: Day[] = [d]
    for (let x = addDays(d, 1); out.length < many && out.length < 30; x = addDays(x, 1)) if (hours.days.includes(weekday(x)) && !off.has(x)) out.push(x)
    return out
  }, [d, many, was, hours.days])
  const times = (x: Day) => ({ starts: at(x, whole ? '00:00' : from), ends: at(span ? last : x, whole ? '23:59' : to) })
  const wrong = !whole && !span && from >= to
  const bump = !wrong && who.length ? days.flatMap((x) => clashes(who, times(x).starts, times(x).ends, was?.id).map((c) => ({ ...c, day: x }))) : []
  const ready = !wrong && who.length > 0 && (what === 'job' ? !!on : !!title.trim() || kind !== 'own')
  const save = () => {
    if (!ready) return
    const row = { job_id: what === 'job' ? on : null, kind: what === 'job' ? ('job' as const) : kind, title: what === 'job' ? '' : title.trim(), all_day: whole, staff: who, notes: notes.trim() }
    if (was) {
      const { id, created_at: _c, updated_at: _u, by_id: _b, ...had } = was
      set('visits', was.id, { ...row, ...times(d) })
      close()
      return say('Visit updated', { name: 'Undo', act: () => set('visits', id, had) })
    }
    const made = days.map((x) => book({ ...row, ...times(x) }))
    close()
    say(what === 'job' ? `Scheduled for ${short(days[0])}${days.length > 1 ? ` and ${days.length - 1} more ${days.length === 2 ? 'day' : 'days'}` : ''}` : 'Added to calendar', { name: 'Undo', act: () => made.forEach((id) => del('visits', id)) })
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
      {me.boss && !was && !job && <Seg full label="Title" value={what} set={setWhat} options={[['job', 'Job'], ['other', 'Other']]} />}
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
      {me.boss && (
        <div className="cp-field">
          <span className="cp-label">Employees</span>
          <Who value={who} set={setWho} among={people} />
        </div>
      )}
      <div className="cp-two half">
        <Field label={span ? 'First day' : 'Date'}>{(id) => <input id={id} type="date" className="cp-input" value={d} disabled={fixed} onChange={(e) => e.target.value && setD(e.target.value)} />}</Field>
        {span ? (
          <Field label="Last day">{(id) => <input id={id} type="date" className="cp-input" value={last} min={d} onChange={(e) => e.target.value && setLast(e.target.value)} />}</Field>
        ) : !was && me.boss ? (
          <Field label="Number of days">{() => <Stepper label="Days" value={many} min={1} max={20} set={setMany} />}</Field>
        ) : (
          <div className="cp-row cp-2" style={{ alignSelf: 'end', minHeight: 'var(--tall)' }}>{long(d)}</div>
        )}
      </div>
      {!whole && (
        <div className="cp-two half">
          <Field label="Start">{(id) => <input id={id} type="time" className="cp-input" value={from} disabled={fixed} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="End" bad={wrong && 'The end must be after the start.'}>{(id) => <input id={id} type="time" className="cp-input" value={to} disabled={fixed} onChange={(e) => setTo(e.target.value)} />}</Field>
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
          <Toggle on={whole} set={setWhole}>All day</Toggle>
        </>
      )}
      {days.length > 1 && <p className="cp-hint">{days.map(short).join(', ')}</p>}
      {bump.slice(0, 4).map((c) => (
        <Note key={c.staff + c.day + c.why}>{firstName(people.find((p) => p.id === c.staff))} is {c.why}{days.length > 1 ? `, on ${short(c.day)}` : ''}.</Note>
      ))}
      {(!fixed || notes) && <Area label="Note" optional rows={2} value={notes} set={setNotes} />}
      {was && !fixed && (
        <Btn as="bad" onClick={() => (del('visits', was.id), close(), say('Removed from calendar', { name: 'Undo', act: () => add('visits', was) }))}>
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
      <Search value={find} set={setFind} placeholder="Search by job number, client or address" />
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
