// Who is where, and when: a day, a week or a month of it, or a list. The creator has everybody's, side by side, and can pick a job up and
// put it down at another time, on another day or on another person. Everybody else has their own. A press on an empty part of a day puts
// something in there.

import { CalendarClock, CalendarPlus, ChevronLeft, ChevronRight, Clock, Download, GripVertical, Inbox, PanelRightClose, Plus, UserRoundX, Users } from 'lucide-react'
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { book, changeVisit, clashes, move, movedTo, unbook, usual } from '../data/acts'
import { handOver } from '../data/files'
import { ics } from '../data/ics'
import { remember, remembered } from '../data/kv'
import { listOf, useChoices, useCp, useMe, useRows } from '../data/store'
import { daysOff } from '../model/holidays'
import { byNewest, goesAhead, nextVisit, placeOf, town, clientOf } from '../model/jobs'
import { LEAVE, offOn } from '../model/leave'
import type { All, Day, ID, Job, Leave, Staff, Visit } from '../model/types'
import { addDays, addMonths, at, brief, dateOf, dayOf, isOn, lastOn, long, minutes, monday, month, monthOf, near, short, timeOf, today, weekday, weekOf } from '../model/when'
import { Tag, useWidth } from '../ui/brand'
import { Btn, Card, cls, colourOf, Empty, Face, firstName, oneOf, Pill, Seg, useNow } from '../ui/kit'
import { useAtNow } from '../ui/atnow'
import { type Dropped, grab } from '../ui/drag'
import { Block, type Column, hint, Hours, timeIn } from '../ui/hours'
import { VisitRow } from '../ui/jobbits'
import { go, open, say, turn, useNav } from '../ui/nav'
import { isAsking, onDates, RequestCard, RequestedEntry, RequestSheet, useRequested } from '../ui/requested'
import { BookIn } from './BookIn'
import { LeaveSheet } from './Leave'

type View = 'day' | 'week' | 'month' | 'list'
const VIEWS: [View, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['list', 'List']]
/** What customers have requested, or have been offered, by the date. */
type Dates = ReturnType<typeof onDates>
const NO_DATES: Dates = new Map()
/** How many days a list has in it, before it is asked for more. */
const LISTED = 28
const weekName = (d: Day) => {
  const [a, z] = [monday(d), addDays(monday(d), 6)]
  return a.slice(0, 7) === z.slice(0, 7) ? `${dateOf(a).getDate()} to ${dateOf(z).getDate()} ${month(z)}` : `${brief(a)} to ${brief(z)} ${z.slice(0, 4)}`
}
const step = (v: View, d: Day, n: 1 | -1): Day => (v === 'day' ? addDays(d, n) : v === 'month' ? addMonths(d, n) : addDays(d, n * 7))
const onDay = (visits: Visit[], d: Day) => visits.filter((v) => isOn(v, d)).sort((a, b) => Number(b.all_day) - Number(a.all_day) || (a.starts < b.starts ? -1 : 1))
/** The same for a month, where there is only room for something that goes past midnight on the day that it starts. */
const inCell = (visits: Visit[], d: Day) => onDay(visits, d).filter((v) => lastOn(v.starts, v.ends) >= d)
/** Nobody has been put on it yet. */
const NOBODY = '*'
const isOf = (v: Visit, who: ID) => (who === NOBODY ? !v.staff.length : v.staff.includes(who))
/** With only one person's to look at, each job has a colour of its own, and the same one on each of its days. */
const jobTint = (v: Visit) => (v.job_id ? `var(--p${[...v.job_id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % 8})` : 'var(--ink-3)')

/** "Boxing Day", without which day it is in place of. */
const brieflyOff = (name: string) => name.split(' (')[0]

function Bar({ view, day, children }: { view: View; day: Day; children?: ReactNode }) {
  return (
    <div className="cp-cal-head">
      <div className="cp-row tight">
        <Btn small icon="Previous" onClick={() => turn({ day: step(view, day, -1) })}><ChevronLeft size={17} /></Btn>
        <Btn small onClick={() => turn({ day: today() })}>Today</Btn>
        <Btn small icon="Next" onClick={() => turn({ day: step(view, day, 1) })}><ChevronRight size={17} /></Btn>
      </div>
      <h1 className="cp-h" aria-live="polite">{view === 'day' ? long(day) : view === 'week' ? weekName(day) : view === 'month' ? month(day) : day === today() ? 'From today' : `From ${brief(day)}`}</h1>
      <div className="cp-row cp-cal-tools">
        <Seg label="Calendar view" value={view} set={(tab) => turn({ tab })} options={VIEWS} />
        {children}
      </div>
    </div>
  )
}
/** Seven days to press, with a mark under each that has something on. */
function Strip({ day, busy, off }: { day: Day; busy: (d: Day) => number; off: (d: Day) => boolean }) {
  return (
    <div className="cp-strip-days" role="group" aria-label="Day">
      {weekOf(day).map((d) => (
        <button key={d} type="button" aria-pressed={d === day} aria-label={long(d)} className={cls(d === today() && 'now', off(d) && 'off')} onClick={() => turn({ day: d })}>
          <span>{'MTWTFSS'[weekday(d) - 1]}</span>
          <b>{Number(d.slice(8))}</b>
          <i>{Array.from({ length: Math.min(3, busy(d)) }, (_, i) => <u key={i} />)}</i>
        </button>
      ))}
    </div>
  )
}

// ── moving things about ──

/** Put it down on a day, and on somebody. */
function putDown(v: Visit, day: Day, to?: ID, from?: ID, time?: string) {
  const staff = to && !v.staff.includes(to) ? [...v.staff.filter((s) => s !== from), to] : v.staff
  if (day === dayOf(v.starts) && staff === v.staff && (!time || time === timeOf(v.starts))) return
  const then = movedTo(v, day, time)
  const bump = clashes(staff, then.starts, then.ends, v.id)
  const back = move(v, day, time, staff === v.staff ? undefined : staff)
  const who = useCp.getState().all.staff
  say(bump.length ? `Rescheduled. Note: ${firstName(who[bump[0].staff])} is ${bump[0].why}` : `Rescheduled to ${short(day)}${time ? `, ${time}` : ''}`, { name: 'Undo', act: back })
}
function bookOn(j: Job, day: Day, who: ID, time?: string) {
  const u = usual(who)
  const starts = at(day, time ?? u.start)
  // no more than a day of it, however long the job is to take
  const whole = Math.max(60, minutes(u.end) - minutes(u.start))
  const ends = new Date(Date.parse(starts) + Math.min(Number(j.hours) * 60 || whole, whole) * 60000).toISOString()
  const [bump] = clashes([who], starts, ends)
  const id = book({ job_id: j.id, starts, ends, staff: [who] })
  say(`${j.number} scheduled for ${short(day)}${bump ? `. Note: ${firstName(useCp.getState().all.staff[who])} is ${bump.why}` : ''}`, { name: 'Undo', act: () => unbook([id], j) })
}
/** What came down on a day: a visit, or a job that had none. Where the day is drawn by the hour, at the time that it came down at. */
const landed = (what: { v?: Visit; from?: ID; j?: Job }) => ({ to, el, top }: Dropped) => {
  const [who, day, line] = to.split('|')
  const time = line ? timeIn(el, line, top) : undefined
  if (what.v) putDown(what.v, day, who === NOBODY ? undefined : who, what.from, time)
  else if (what.j) {
    if (who === NOBODY) open(<BookIn job={what.j.id} day={day} start={time} />)
    else bookOn(what.j, day, who, time)
  }
}
/** When it ends, put right on the calendar itself. */
function endAt(v: Visit, time: string) {
  const ends = at(dayOf(v.ends), time)
  const bump = clashes(v.staff, v.starts, ends, v.id)
  const back = changeVisit(v, { ends })
  say(bump.length ? `Now until ${time}. Note: ${firstName(useCp.getState().all.staff[bump[0].staff])} is ${bump[0].why}` : `Now until ${time}`, { name: 'Undo', act: back })
}
/** The hours that they usually work on a day, where it is one of theirs. */
function worksOn(who: ID | undefined, d: Day, off: Map<Day, unknown>): [number, number] | undefined {
  const u = usual(who)
  return u.days.includes(weekday(d)) && !off.has(d) ? [minutes(u.start), minutes(u.end)] : undefined
}

// ── the page ──

export function Calendar() {
  const me = useMe()
  const { boss } = me
  const all = useCp((s) => s.all)
  const staff = useRows('staff')
  const choices = useChoices()
  const at_ = useNav((s) => s.at)
  const [ref, w] = useWidth<HTMLDivElement>()
  const small = w > 0 && w < 700
  const day = at_.day ?? today()
  const view = oneOf<View>(at_.tab, VIEWS.map(([v]) => v), small ? 'day' : 'week')
  /** Only these are shown. None of them: everybody is. */
  const [only, setOnly] = useState<ID[]>([])
  const [byHour, setByHour] = useState(() => remembered('cp-cal-hours') === '1')
  const [late, setLate] = useState(false)
  const [listed, setListed] = useState(LISTED)
  const days = weekOf(day)
  const [from, to] = view === 'week' ? [days[0], days[6]] : view === 'list' ? [day, addDays(day, listed - 1)] : [day, day]
  const off = useMemo(() => daysOff(view === 'day' ? days[0] : from, view === 'day' ? days[6] : to, choices), [view, days[0], from, to, choices]) // eslint-disable-line react-hooks/exhaustive-deps -- the week is all there is in `days`
  const every = useMemo(() => listOf(all, 'visits').filter((v) => boss || v.staff.includes(me.id)), [all, boss, me.id])
  // somebody who has left is there, and first, for as long as they are booked for something, or nobody would see that somebody else has to go
  const booked = useMemo(() => new Set(every.filter((v) => v.kind !== 'own' && dayOf(v.starts) <= to && lastOn(v.starts, v.ends) >= from).flatMap((v) => v.staff)), [every, from, to])
  const team = useMemo(() => (boss ? staff.filter((s) => s.active || booked.has(s.id)) : staff.filter((s) => s.id === me.id)).sort((a, b) => Number(a.active) - Number(b.active) || Number(a.boss) - Number(b.boss) || a.name.localeCompare(b.name)), [staff, booked, boss, me.id])
  const picked = only.filter((id) => team.some((s) => s.id === id))
  const shown = picked.length ? team.filter((s) => picked.includes(s.id)) : team
  const visits = useMemo(() => (picked.length ? every.filter((v) => v.staff.some((s) => picked.includes(s))) : every), [every, picked.join()]) // eslint-disable-line react-hooks/exhaustive-deps -- who they are is all there is in `picked`
  const requested = useRequested()
  const dates = useMemo(() => (boss ? onDates(requested) : NO_DATES), [requested, boss])
  const asking = boss ? requested.filter((r) => isAsking(r) && r.dated) : []
  const jobs = useMemo(() => {
    if (!boss) return []
    const now = new Date().toISOString()
    return listOf(all, 'jobs').filter((j) => (j.status === 'new' || j.status === 'unfinished') && !nextVisit(listOf(all, 'visits'), j.id, now)).sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.due_on ?? '9').localeCompare(b.due_on ?? '9') || byNewest(b, a))
  }, [all, boss])
  const waiting = jobs.length + asking.length
  // somebody who came for the jobs that wait is taken to them. Only once, and when the page has been started at its top
  const tray = useRef<HTMLElement>(null)
  const sought = useRef(at_.id === 'waiting')
  const [out, setOut] = useState(sought.current)
  const [aside, setAside] = useState(() => remembered('cp-cal-tray'))
  // on a smaller laptop the days have the room, until they are asked for
  const roomy = w >= 940
  const side = aside ? aside === '1' : w >= 1090 || out
  const setSide = (on: boolean) => (setAside(on ? '1' : '0'), remember('cp-cal-tray', on ? '1' : '0'))
  useEffect(() => {
    if (!w || !sought.current) return
    sought.current = false
    requestAnimationFrame(() => tray.current?.scrollIntoView({ block: 'nearest' }))
  }, [w])
  const beside = roomy && side && waiting > 0
  const alone = shown.length === 1
  const tint = (v: Visit, c?: Column) => (!v.job_id || (!v.staff.length && !alone) ? 'var(--ink-3)' : alone ? jobTint(v) : colourOf(all.staff[c?.who && c.who !== NOBODY ? c.who : v.staff[0]]))
  const press = (v: Visit) => (boss || !v.job_id ? open(<BookIn was={v} />) : go('job', { id: v.job_id }))
  const add = (d: Day, who?: ID, start?: string) => open(<BookIn day={d} start={start} staff={boss ? (who && who !== NOBODY ? [who] : alone ? [shown[0].id] : undefined) : undefined} />)
  const save = () => {
    const ahead = every.filter((v) => dayOf(v.ends) >= today() && goesAhead(v, all.jobs))
    if (!ahead.length) return say('There are no upcoming visits to export.')
    void handOver(ics(all, ahead), 'Certiphase calendar.ics')
  }
  const people = boss && team.length > 1
  const is = { all, day, visits, team: shown, dates, off, tint, press, add, boss, small, alone }
  return (
    <div className="cp-page wide cp-calendar" ref={ref}>
      <Bar view={view} day={day}>
        {!boss && <Btn small icon="Export to phone calendar" onClick={save}><Download size={16} /></Btn>}
        <Btn small as="lead" icon={small ? (boss ? 'Schedule visit' : 'Add calendar entry') : undefined} onClick={() => add(view !== 'month' && day < today() && boss ? today() : day)}>
          {boss && !small ? <CalendarPlus size={16} /> : <Plus size={17} />}
          {!small && (boss ? 'Schedule visit' : 'Add entry')}
        </Btn>
      </Bar>
      {(people || (waiting > 0 && !beside)) && (
        <div className="cp-cal-who">
          {waiting > 0 && !beside && (
            <button type="button" className="cp-chip cp-cal-wait" aria-pressed={out && !roomy} aria-expanded={out && !roomy} onClick={() => (roomy ? setSide(true) : setOut(!out))}>
              <Inbox size={15} />
              {asking.length ? 'To schedule' : 'Unscheduled'} <b className="cp-num">{waiting}</b>
            </button>
          )}
          {people && (
            <div className="cp-chips line" role="group" aria-label="Employees shown">
              <button type="button" className="cp-chip" aria-pressed={!picked.length} onClick={() => setOnly([])}><Users size={15} />Everyone</button>
              {team.map((s) => (
                <button key={s.id} type="button" className="cp-chip person" aria-pressed={picked.includes(s.id)} onClick={() => setOnly(picked.includes(s.id) ? picked.filter((x) => x !== s.id) : [...picked, s.id])}>
                  <Face who={s.id} size="s" />
                  {firstName(s)}
                </button>
              ))}
            </div>
          )}
          {view === 'week' && shown.length > 1 && !small && <WeekBy on={byHour} set={(on) => (setByHour(on), remember('cp-cal-hours', on ? '1' : '0'))} />}
        </div>
      )}
      <div className={cls('cp-cal', beside && 'with-tray')}>
        {waiting > 0 && !roomy && out && <Tray jobs={jobs} requested={asking} small box={tray} />}
        <div className="cp-cal-main">
          {view === 'day' && small && <Strip day={day} busy={(d) => onDay(visits, d).length + (dates.get(d)?.length ?? 0)} off={(d) => (alone ? !worksOn(shown[0].id, d, off) : weekday(d) > 5 || off.has(d))} />}
          {view === 'day' && <DayHours {...is} late={late} />}
          {view === 'week' && (alone || byHour ? <WeekHours {...is} late={late} /> : <WeekPeople {...is} />)}
          {(view === 'day' || (view === 'week' && (alone || byHour))) && <button type="button" className="cp-cal-late" onClick={() => setLate(!late)}><CalendarClock size={14} />{late ? 'Show working hours only' : 'Show all 24 hours'}</button>}
          {view === 'month' && <Month {...is} />}
          {view === 'list' && <Listed {...is} days={listed} more={() => setListed(listed + LISTED)} />}
        </div>
        {beside && <Tray jobs={jobs} requested={asking} box={tray} hide={() => setSide(false)} />}
      </div>
    </div>
  )
}
/** What each of the ways to look at it is given. */
interface Is {
  all: All
  day: Day
  visits: Visit[]
  /** Whose there are to see. */
  team: Staff[]
  dates: Dates
  off: Map<Day, { name: string }>
  tint: (v: Visit, c?: Column) => string
  press: (v: Visit) => void
  add: (d: Day, who?: ID, start?: string) => void
  boss: boolean
  small: boolean
  /** Only one person's. */
  alone: boolean
}
/** A week of several people: a line for each of them, or all of them by the hour. */
const WeekBy = ({ on, set }: { on: boolean; set: (on: boolean) => void }) => (
  <Seg label="Week shown by" value={on ? 'hour' : 'person'} set={(v) => set(v === 'hour')} options={[['person', <><Users size={15} />By person</>], ['hour', <><Clock size={15} />By time</>]]} />
)

/** What customers have requested, and the jobs nobody is booked in for. */
function Tray({ jobs, requested, small, box, hide }: { jobs: Job[]; requested: ReturnType<typeof useRequested>; small?: boolean; box?: RefObject<HTMLElement | null>; hide?: () => void }) {
  const clients = useCp((s) => s.all.clients)
  if (!jobs.length && !requested.length) return null
  const name = requested.length ? 'To schedule' : 'Unscheduled'
  return (
    <aside ref={box} className={cls('cp-tray', small && 'mini')} aria-label={requested.length ? 'Requests and unscheduled jobs' : 'Unscheduled jobs'}>
      {!small && (
        <h2 className="cp-h sm">
          <span className="cp-grow">{name} <span className="cp-3 cp-num">{jobs.length + requested.length}</span></span>
          {hide && <Btn small as="plain" icon="Hide" onClick={hide}><PanelRightClose size={17} /></Btn>}
        </h2>
      )}
      {!small && <p className="cp-2 cp-sm">{requested.length ? 'Select a request to answer it. ' : ''}{jobs.length ? 'Drag a job onto the calendar, or select it to schedule.' : ''}</p>}
      <div>
        {requested.map((r) => <RequestCard key={r.id} r={r} press={() => open(<RequestSheet id={r.id} />)} />)}
        {jobs.map((j) => {
          const c = clientOf(j, clients)
          const card = (
            <>
              <span className="cp-row far">
                <Tag>{j.number}</Tag>
                {j.urgent ? <Pill look="bad">Urgent</Pill> : <GripVertical size={15} className="cp-3" />}
              </span>
              <b className="cp-cut2">{j.title}</b>
              <span className="cp-2 cp-sm cp-cut">{[c?.name, town(placeOf(j, c))].filter(Boolean).join(', ')}</span>
              {(j.due_on || j.status === 'unfinished') && <span className={cls('cp-sm', j.due_on && j.due_on <= addDays(today(), 3) ? 'cp-late' : 'cp-3')}>{j.due_on ? `Due ${short(j.due_on)}` : 'Return visit required'}</span>}
            </>
          )
          return (
            <button key={j.id} type="button" className="cp-tray-job" onClick={() => open(<BookIn job={j.id} />)} onPointerDown={(e) => grab(e, { ghost: <div className="cp-tray-job">{card}</div>, drop: landed({ j }), over: hint })}>
              {card}
            </button>
          )
        })}
      </div>
    </aside>
  )
}

// ── a day and a week, by the hour ──

/** Somebody who is off, or has asked to be. */
const Away = ({ l, who }: { l: Leave; who?: Staff }) => (
  <button type="button" className={cls('cp-away', l.kind === 'sick' && 'sick', l.state === 'asked' && 'asked')} onClick={() => open(<LeaveSheet id={l.id} />)}>
    {who && `${firstName(who)}: `}{l.state === 'asked' ? 'Leave requested' : LEAVE[l.kind].name}
  </button>
)
const Asked = ({ dates, day }: { dates: Dates; day: Day }) => dates.get(day)?.map((x) => <RequestedEntry key={x.r.id + x.s.half} small {...x} press={() => open(<RequestSheet id={x.r.id} />)} />)
/** What anybody has asked to have off as well, which is not agreed yet. */
const awayOn = (all: All, day: Day, who: (id: ID) => boolean) => {
  const some = listOf(all, 'leave').filter((l) => who(l.staff_id))
  return [...offOn(some, day), ...some.filter((l) => l.state === 'asked' && l.from_on <= day && l.to_on >= day)]
}
const drops = (boss: boolean) => (boss ? { drop: (v: Visit, c: Column) => landed({ v, from: c.who === NOBODY ? undefined : c.who }), longer: endAt } : {})

/** One day, with everybody side by side. */
function DayHours({ all, day, visits, team, dates, off, tint, press, add, boss, small, alone, late }: Is & { late: boolean }) {
  const here = onDay(visits, day)
  const nobody = boss && here.some((v) => !v.staff.length)
  const columns = [...team.map((s): ID => s.id), ...(nobody ? [NOBODY] : [])].map((who): Column => {
    const s = all.staff[who]
    const theirs = here.filter((v) => isOf(v, who))
    const whole = [...awayOn(all, day, (id) => id === who).map((l) => <Away key={l.id} l={l} />), ...theirs.filter((v) => v.all_day).map((v) => <Block key={v.id} v={v} day={day} tint={tint(v)} press={press} line />)]
    return {
      key: who, day, who, visits: theirs, shut: !!s && !s.active, works: worksOn(s && who, day, off), top: whole.length ? whole : undefined,
      head: alone ? undefined : s ? (
        <button type="button" className={cls('cp-hrs-person', !s.active && 'former')} onClick={() => go('person', { id: who })}>
          <Face who={who} size="s" /><span className="cp-cut">{firstName(s)}</span>{!s.active && <small>Former</small>}
        </button>
      ) : <span className="cp-hrs-person"><UserRoundX size={18} className="cp-3" /><span className="cp-cut">Nobody yet</span></span>,
    }
  })
  return (
    <>
      {(dates.has(day) || off.has(day)) && (
        <div className="cp-cal-notes">
          {off.has(day) && <Pill look="line">{off.get(day)!.name}</Pill>}
          <Asked dates={dates} day={day} />
        </div>
      )}
      <Hours columns={columns} show={`day ${day}`} all={late} least={small ? 104 : 118} tint={tint} who press={press} add={(c, time) => add(day, c.who, time)} {...drops(boss)} />
    </>
  )
}
/** A week by the hour: of one person, or of everybody at once. */
function WeekHours({ all, day, visits, team, dates, off, tint, press, add, boss, small, alone, late }: Is & { late: boolean }) {
  const columns = weekOf(day).map((d): Column => {
    const here = onDay(visits, d)
    const works = alone ? worksOn(team[0].id, d, off) : weekday(d) > 5 || off.has(d) ? undefined : worksOn(undefined, d, off)
    const away = awayOn(all, d, (id) => team.some((s) => s.id === id))
    const whole = [
      ...(off.has(d) ? [<span key="off" className="cp-hrs-off cp-cut" title={off.get(d)!.name}>{brieflyOff(off.get(d)!.name)}</span>] : []),
      ...away.map((l) => <Away key={l.id} l={l} who={alone ? undefined : all.staff[l.staff_id]} />),
      ...here.filter((v) => v.all_day).map((v) => <Block key={v.id} v={v} day={d} tint={tint(v)} press={press} line />),
      ...(dates.has(d) ? [<Asked key="asked" dates={dates} day={d} />] : []),
    ]
    return {
      key: d, day: d, visits: here, works, top: whole.length ? whole : undefined, thin: !works && !here.length && !whole.length,
      head: (
        <button type="button" className="cp-hrs-day" aria-label={long(d)} onClick={() => turn({ tab: 'day', day: d })}>
          <span>{short(d).slice(0, 3)}</span><b>{Number(d.slice(8))}</b>
        </button>
      ),
    }
  })
  return <Hours columns={columns} show={`week ${columns[0].day}`} all={late} least={small ? 78 : 92} tint={tint} who={!alone || !boss} press={press} add={(c, time) => add(c.day, undefined, time)} {...drops(boss)} />
}

/** A week of several people, with a line for each. */
function WeekPeople({ all, team, day, visits, dates, off, tint, press, add, small }: Is) {
  const me = useMe()
  const days = weekOf(day)
  const nobody = visits.some((v) => !v.staff.length && days.some((d) => isOn(v, d)))
  // the weekend is only given room when something is on
  const thin = (d: Day) => weekday(d) > 5 && !onDay(visits, d).length && !dates.has(d)
  const box = useAtNow(days[0])
  const rows = [...team.map((s): ID => s.id), ...(nobody ? [NOBODY] : [])]
  return (
    <div className="cp-cal-wrap" data-sideways ref={box}>
      <div className="cp-grid" style={{ gridTemplateColumns: `var(--side) ${days.map((d) => (thin(d) ? 'minmax(46px, 0.4fr)' : 'minmax(var(--day), 1fr)')).join(' ')}`, minWidth: `calc(var(--side) + ${days.map((d) => (thin(d) ? '46px' : 'var(--day)')).join(' + ')})` }}>
        <div className="cp-corner" data-names />
        {days.map((d) => (
          <button key={d} type="button" className={cls('cp-hrs-day', d === today() && 'now')} aria-label={long(d)} onClick={() => turn({ tab: 'day', day: d })}>
            <span>{short(d).slice(0, 3)}</span>
            <b>{Number(d.slice(8))}</b>
            {off.has(d) && <em className="cp-cut" title={off.get(d)!.name}>{brieflyOff(off.get(d)!.name)}</em>}
          </button>
        ))}
        {rows.map((who) => {
          const s = all.staff[who]
          const theirs = visits.filter((v) => isOf(v, who))
          return [
            <Whose key={who} s={s} />,
            ...days.map((d) => {
              const open_ = !s || s.active
              return (
                <div key={who + d} className={cls('cp-cell', d === today() && 'now', s && !worksOn(who, d, off) && 'off')} data-drop={open_ ? `${who}|${d}` : undefined} onClick={(e) => e.target === e.currentTarget && open_ && add(d, who)}>
                  {awayOn(all, d, (id) => id === who).map((l) => <Away key={l.id} l={l} />)}
                  {onDay(theirs, d).map((v) => <Block key={v.id} v={v} day={d} tint={tint(v, { who } as Column)} mine={who} who press={press} flow drop={landed({ v, from: s && who })} />)}
                  {who === me.id && dates.get(d)?.map((x) => <RequestedEntry key={x.r.id + x.s.half} {...x} press={() => open(<RequestSheet id={x.r.id} />)} />)}
                  {open_ && !thin(d) && (
                    <button type="button" className="cp-cell-add" aria-label={`Schedule a visit${s ? ` for ${firstName(s)}` : ''} on ${long(d)}`} onClick={() => add(d, who)}>
                      <Plus size={small ? 15 : 16} />
                    </button>
                  )}
                </div>
              )
            }),
          ]
        })}
      </div>
    </div>
  )
}
/** Whose row it is. */
const Whose = ({ s }: { s?: Staff }) => s ? (
  <button type="button" className={cls('cp-side', !s.active && 'former')} onClick={() => go('person', { id: s.id })}>
    <Face who={s.id} />
    <span className="cp-cut">{firstName(s)}</span>
    {!s.active && <small>Former</small>}
  </button>
) : <div className="cp-side"><UserRoundX size={20} className="cp-3" /><span>Nobody yet</span></div>

// ── a month ──

function Month({ all, day, visits, small, team, dates, tint, press, add, boss, alone }: Is) {
  const choices = useChoices()
  const weeks = monthOf(day)
  const off = daysOff(weeks[0][0], weeks.at(-1)![6], choices)
  const leave = listOf(all, 'leave').filter((l) => l.state === 'agreed' && team.some((s) => s.id === l.staff_id))
  const nowISO = new Date().toISOString()
  const most = small ? 3 : 4
  return (
    <>
      <div className={cls('cp-month-grid', small && 'mini')}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="cp-month-name">{small ? d[0] : d}</span>)}
        {weeks.flat().map((d) => {
          const here = inCell(visits, d)
          const away = offOn(leave, d)
          const see = () => turn(small ? { day: d } : { tab: 'day', day: d })
          return (
            <div key={d} data-drop={boss ? `${NOBODY}|${d}` : undefined} className={cls('cp-month-cell', d.slice(0, 7) !== day.slice(0, 7) && 'out', d === today() && 'now', (weekday(d) > 5 || off.has(d)) && 'off', small && d === day && 'sel')} onClick={small ? see : (e) => e.target === e.currentTarget && add(d)}>
              <button type="button" className="cp-month-day" onClick={see} aria-label={`${long(d)}: ${here.length} ${here.length === 1 ? 'visit' : 'visits'}`}>
                <b>{Number(d.slice(8))}</b>
                {!small && off.has(d) && <span className="cp-cut" title={off.get(d)!.name}>{brieflyOff(off.get(d)!.name)}</span>}
              </button>
              {small ? (
                <span className="cp-month-bars">
                  {away.length > 0 && <u className="away" />}
                  {here.slice(0, most).map((v) => <u key={v.id} style={{ '--who': tint(v) } as CSSProperties} />)}
                  {dates.has(d) && <u className="asked" />}
                  {here.length > most && <i>+{here.length - most}</i>}
                </span>
              ) : (
                <>
                  {away.length > 0 && <span className="cp-month-away cp-cut" title={away.map((l) => `${firstName(all.staff[l.staff_id])}: ${LEAVE[l.kind].name}`).join('\n')}>{alone ? LEAVE[away[0].kind].name : `${away.map((l) => firstName(all.staff[l.staff_id])).join(', ')} off`}</span>}
                  {here.slice(0, most).map((v) => <Block key={v.id} v={v} day={d} tint={tint(v)} press={press} line drop={boss ? landed({ v }) : undefined} />)}
                  <Asked dates={dates} day={d} />
                  {here.length > most && <button type="button" className="cp-month-more" onClick={see}>{here.length - most} more</button>}
                </>
              )}
            </div>
          )
        })}
      </div>
      {small && (
        <Card className="none" title={<>{near(day)} <span className="cp-3 cp-sm" style={{ fontWeight: 400 }}>{brief(day)}</span></>} more={<Btn small onClick={() => add(day)}><Plus size={16} />Add</Btn>}>
          <OfDay all={all} day={day} visits={visits} team={team} dates={dates} off={off} tint={tint} press={press} alone={alone} now={nowISO} />
        </Card>
      )}
    </>
  )
}
/** All that is on for a day, one under the other. */
function OfDay({ all, day, visits, team, dates, off, tint, press, alone, now }: Pick<Is, 'all' | 'day' | 'visits' | 'team' | 'dates' | 'off' | 'tint' | 'press' | 'alone'> & { now: string }) {
  const here = onDay(visits, day)
  const away = awayOn(all, day, (id) => team.some((s) => s.id === id))
  if (!here.length && !away.length && !dates.has(day)) return <Empty title={off.get(day)?.name ?? 'Nothing scheduled'} />
  return (
    <>
      {(away.length > 0 || dates.has(day)) && <div className="cp-cal-notes in">{away.map((l) => <Away key={l.id} l={l} who={alone ? undefined : all.staff[l.staff_id]} />)}<Asked dates={dates} day={day} /></div>}
      {here.length > 0 && <div className="cp-list">{here.map((v) => <VisitRow key={v.id} v={v} day={day} who={!alone} now={now} tint={tint(v)} press={() => press(v)} />)}</div>}
    </>
  )
}

// ── a list ──

/** What is to come, by the day, with nothing said of a day that has nothing. */
function Listed({ days, more, ...is }: Is & { days: number; more: () => void }) {
  const { all, day, visits, team, dates, off, add } = is
  const nowISO = new Date(useNow()).toISOString()
  const some = Array.from({ length: days }, (_, i) => addDays(day, i)).filter((d) => d === today() || dates.has(d) || off.has(d) || onDay(visits, d).length || awayOn(all, d, (id) => team.some((s) => s.id === id)).length)
  return (
    <div className="cp-cal-list">
      {some.map((d) => (
        <section key={d} className={cls(d === today() && 'now')}>
          <div className="cp-row">
            <h2 className="cp-grow"><button type="button" onClick={() => turn({ tab: 'day', day: d })}><b>{near(d)}</b> <span className="cp-3">{near(d) === short(d) ? '' : brief(d)}</span></button></h2>
            {off.has(d) && <Pill look="line">{brieflyOff(off.get(d)!.name)}</Pill>}
            <Btn small as="plain" icon={`Add to ${long(d)}`} onClick={() => add(d)}><Plus size={17} /></Btn>
          </div>
          {(!off.has(d) || onDay(visits, d).length > 0) && <div className="cp-card none"><OfDay {...is} day={d} now={nowISO} /></div>}
        </section>
      ))}
      {some.length < 2 && !visits.some((v) => isOn(v, day)) && <p className="cp-2">Nothing else is scheduled before {brief(addDays(day, days))}.</p>}
      <div><Btn onClick={more}>Show four more weeks</Btn></div>
    </div>
  )
}
