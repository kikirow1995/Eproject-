// Who is where, and when. The creator has everybody's, and can pick a job up and put it down on another day or
// another person. Everybody else has their own.

import { Ban, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock, Download, GripVertical, Plus, RotateCcw } from 'lucide-react'
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { book, clashes, move, movedTo, unbook, usual } from '../data/acts'
import { handOver } from '../data/files'
import { ics } from '../data/ics'
import { choicesNow, listOf, useChoices, useCp, useMe, useRow, useRows } from '../data/store'
import { daysOff } from '../model/holidays'
import { byNewest, goesAhead, isDone, isLive, nextVisit, placeOf, town, clientOf } from '../model/jobs'
import { LEAVE, offOn } from '../model/leave'
import type { All, Day, ID, Job, Staff, Visit } from '../model/types'
import { addDays, addMonths, at, brief, clock, dateOf, dayOf, isOn, lastOn, long, minutes, monday, month, monthOf, near, short, timeOf, timesOn, timesSaid, today, weekday, weekOf } from '../model/when'
import { Tag, useWidth } from '../ui/brand'
import { Btn, Card, cls, colourOf, Empty, Face, firstName, oneOf, Pill, Seg, useNow } from '../ui/kit'
import { useAtNow } from '../ui/atnow'
import { grab } from '../ui/drag'
import { VisitRow } from '../ui/jobbits'
import { go, open, say, turn, useNav } from '../ui/nav'
import { isAsking, onDates, RequestCard, RequestedEntry, RequestSheet, useRequested } from '../ui/requested'
import { BookIn } from './BookIn'
import { LeaveSheet } from './Leave'

type View = 'day' | 'week' | 'month'
/** What customers have requested, or have been offered, by the date. */
type Dates = ReturnType<typeof onDates>
const NO_DATES: Dates = new Map()
const weekName = (d: Day) => {
  const [a, z] = [monday(d), addDays(monday(d), 6)]
  return a.slice(0, 7) === z.slice(0, 7) ? `${dateOf(a).getDate()} to ${dateOf(z).getDate()} ${month(z)}` : `${brief(a)} to ${brief(z)} ${z.slice(0, 4)}`
}
const step = (v: View, d: Day, n: 1 | -1): Day => (v === 'day' ? addDays(d, n) : v === 'week' ? addDays(d, n * 7) : addMonths(d, n))
const onDay = (visits: Visit[], d: Day) => visits.filter((v) => isOn(v, d)).sort((a, b) => Number(b.all_day) - Number(a.all_day) || (a.starts < b.starts ? -1 : 1))
/** The same for a month, where there is only room for something that goes past midnight on the day that it starts. */
const inCell = (visits: Visit[], d: Day) => onDay(visits, d).filter((v) => lastOn(v.starts, v.ends) >= d)

/** "Boxing Day", without which day it is in place of. */
const brieflyOff = (name: string) => name.split(' (')[0]

function Bar({ view, day, views, children }: { view: View; day: Day; views: [View, ReactNode][]; children?: ReactNode }) {
  return (
    <div className="cp-cal-head">
      <div className="cp-row tight">
        <Btn small icon="Previous" onClick={() => turn({ day: step(view, day, -1) })}><ChevronLeft size={17} /></Btn>
        <Btn small className={cls('cp-to-now', day === today() && 'here')} onClick={() => turn({ day: today() })}>Today</Btn>
        <Btn small icon="Next" onClick={() => turn({ day: step(view, day, 1) })}><ChevronRight size={17} /></Btn>
      </div>
      <h1 className="cp-h" aria-live="polite">{view === 'day' ? long(day) : view === 'week' ? weekName(day) : month(day)}</h1>
      <div className="cp-row cp-cal-tools">
        <Seg label="Calendar view" value={view} set={(tab) => turn({ tab })} options={views} />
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

export function Calendar() {
  const me = useMe()
  return me.boss ? <Everybody /> : <Own />
}

// ── the creator's ──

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
/** What came down on a cell: "visit <id> <from>" or "job <id>". */
const landed = (what: { v?: Visit; from?: ID; j?: Job }) => ({ to, el, left }: { to: string; el: HTMLElement; left: number }) => {
  const [who, day, line] = to.split('|')
  let time: string | undefined
  if (line) {
    const [a, z] = line.split('-').map(Number)
    const r = el.getBoundingClientRect()
    time = clock(Math.min(z - 15, Math.max(a, Math.round((a + ((left - r.left) / r.width) * (z - a)) / 15) * 15)))
  }
  if (what.v) putDown(what.v, day, who === '*' ? undefined : who, what.from, time)
  else if (what.j) {
    if (who === '*') open(<BookIn job={what.j.id} day={day} />)
    else bookOn(what.j, day, who, time)
  }
}

function Everybody() {
  const all = useCp((s) => s.all)
  const staff = useRows('staff')
  const at_ = useNav((s) => s.at)
  const [ref, w] = useWidth<HTMLDivElement>()
  const small = w > 0 && w < 700
  const day = at_.day ?? today()
  const view = oneOf<View>(at_.tab, ['day', 'week', 'month'], small ? 'day' : 'week')
  const [hide, setHide] = useState<ID[]>([])
  // somebody who has left is there, and first, for as long as they are booked for something, or nobody would see that somebody else has to go
  const booked = useMemo(() => {
    const [from, to] = view === 'week' ? [monday(day), addDays(monday(day), 6)] : [day, day]
    return new Set(listOf(all, 'visits').filter((v) => v.kind !== 'own' && dayOf(v.starts) <= to && lastOn(v.starts, v.ends) >= from).flatMap((v) => v.staff))
  }, [all, view, day])
  const team = useMemo(() => staff.filter((s) => s.active || booked.has(s.id)).sort((a, b) => Number(a.active) - Number(b.active) || Number(a.boss) - Number(b.boss) || a.name.localeCompare(b.name)), [staff, booked])
  const shown = team.filter((s) => !hide.includes(s.id))
  const requested = useRequested()
  const dates = useMemo(() => onDates(requested), [requested])
  const asking = requested.filter((r) => isAsking(r) && r.dated)
  const visits = useMemo(() => listOf(all, 'visits').filter((v) => v.staff.some((s) => !hide.includes(s))), [all, hide])
  const tray = useMemo(() => {
    const now = new Date().toISOString()
    return listOf(all, 'jobs').filter((j) => (j.status === 'new' || j.status === 'unfinished') && !nextVisit(listOf(all, 'visits'), j.id, now)).sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.due_on ?? '9').localeCompare(b.due_on ?? '9') || byNewest(b, a))
  }, [all])
  // somebody who came for the jobs that wait: a small screen may have the days first, and is taken to them. Only once, and when the page has been started at its top
  const waiting = useRef<HTMLElement>(null)
  const sought = useRef(at_.id === 'waiting')
  useEffect(() => {
    if (!small || !sought.current) return
    sought.current = false
    requestAnimationFrame(() => waiting.current?.scrollIntoView({ block: 'center' }))
  }, [small])
  return (
    <div className="cp-page wide" ref={ref}>
      <Bar view={view} day={day} views={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]}>
        <Btn small as="lead" onClick={() => open(<BookIn day={day < today() ? today() : day} />)}>
          <CalendarPlus size={16} />
          Schedule visit
        </Btn>
      </Bar>
      {team.length > 1 && (
        <div className="cp-chips line" role="group" aria-label="Employees shown">
          {team.map((s) => {
            const on = !hide.includes(s.id)
            return (
              <button key={s.id} type="button" className="cp-chip person cp-whose" aria-pressed={on} onClick={() => setHide(on ? [...hide, s.id] : hide.filter((x) => x !== s.id))}>
                <Face who={s.id} size="s" />
                {firstName(s)}
              </button>
            )
          })}
        </div>
      )}
      <div className={cls('cp-cal', !small && tray.length + asking.length > 0 && 'with-tray')}>
        {small && <Tray jobs={tray} requested={asking} small box={waiting} />}
        {view === 'week' && <Week all={all} team={shown} day={day} visits={visits} dates={dates} />}
        {view === 'day' && (small ? <DayList all={all} team={shown} day={day} visits={visits} dates={dates} /> : <DayLines all={all} team={shown} day={day} dates={dates} />)}
        {view === 'month' && <Month all={all} day={day} visits={visits} small={small} dates={dates} />}
        {!small && tray.length + asking.length > 0 && <Tray jobs={tray} requested={asking} />}
      </div>
    </div>
  )
}

/** What customers have requested, and the jobs nobody is booked in for. */
function Tray({ jobs, requested, small, box }: { jobs: Job[]; requested: ReturnType<typeof useRequested>; small?: boolean; box?: RefObject<HTMLElement | null> }) {
  const clients = useCp((s) => s.all.clients)
  if (!jobs.length && !requested.length) return null
  const name = requested.length ? 'To schedule' : 'Unscheduled'
  return (
    <aside ref={box} className={cls('cp-tray', small && 'mini')} aria-label={requested.length ? 'Requests and unscheduled jobs' : 'Unscheduled jobs'}>
      <h2 className="cp-h sm">
        {name} <span className="cp-3 cp-num">{jobs.length + requested.length}</span>
      </h2>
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
            <button key={j.id} type="button" className="cp-tray-job" onClick={() => open(<BookIn job={j.id} />)} onPointerDown={(e) => grab(e, { ghost: <div className="cp-tray-job">{card}</div>, drop: landed({ j }) })}>
              {card}
            </button>
          )
        })}
      </div>
    </aside>
  )
}

/** Something in a cell. */
function Entry({ v, all, from, who, day }: { v: Visit; all: All; from?: ID; who?: boolean; day: Day }) {
  const [starts, ends] = timesOn(v, day)
  const late = starts === 'Until'
  const j = v.job_id ? all.jobs[v.job_id] : undefined
  const c = clientOf(j, all.clients)
  const s = all.staff[from ?? v.staff[0]]
  const Icon = !goesAhead(v, all.jobs) ? Ban : j && isDone(j) ? Check : j?.status === 'going' ? Clock : j?.status === 'unfinished' ? RotateCcw : undefined
  const words = (
    <>
      <span className="cp-ev-time cp-num">
        <span>{v.all_day ? 'All day' : <>{starts}{late ? ` ${ends}` : <span className="cp-ev-to"> to {ends}</span>}</>}</span>
        {Icon && <Icon size={14} />}
      </span>
      <b className="cp-cut2">{j ? j.title : v.title || 'Other'}</b>
      {j && <span className="cp-cut2 cp-ev-who">{[c?.name, town(placeOf(j, c))].filter(Boolean).join(', ')}</span>}
      {who && v.staff.length > 0 && <span className="cp-cut cp-ev-who">{v.staff.map((x) => firstName(all.staff[x])).join(', ')}</span>}
    </>
  )
  const look = cls('cp-ev', j && !isLive(j) && 'done', j?.status === 'going' && 'going', !j && 'other')
  const style = { '--who': colourOf(s) } as CSSProperties
  return (
    <button type="button" className={look} style={style} onClick={() => open(<BookIn was={v} />)} onPointerDown={(e) => grab(e, { ghost: <div className={look} style={style}>{words}</div>, drop: landed({ v, from }) })}>
      {words}
    </button>
  )
}

function Week({ all, team, day, visits, dates }: { all: All; team: Staff[]; day: Day; visits: Visit[]; dates: Dates }) {
  const choices = useChoices()
  const me = useMe()
  const days = weekOf(day)
  const off = daysOff(days[0], days[6], choices)
  const leave = listOf(all, 'leave')
  // the weekend is only given room when something is on
  const thin = (d: Day) => weekday(d) > 5 && !onDay(visits, d).length && !dates.has(d)
  const box = useAtNow(days[0])
  return (
    <div className="cp-cal-wrap" data-sideways ref={box}>
      <div className="cp-grid" style={{ gridTemplateColumns: `var(--side) ${days.map((d) => (thin(d) ? 'minmax(54px, 0.4fr)' : 'minmax(var(--day), 1fr)')).join(' ')}` }}>
        <div className="cp-corner" data-names />
        {days.map((d) => (
          <button key={d} type="button" className={cls('cp-day-head', d === today() && 'now', off.has(d) && 'shut')} onClick={() => turn({ tab: 'day', day: d })}>
            <span>{short(d).slice(0, 3)}</span>
            <b>{Number(d.slice(8))}</b>
            {off.has(d) && <em className="cp-cut" title={off.get(d)!.name}>{brieflyOff(off.get(d)!.name)}</em>}
          </button>
        ))}
        {team.map((s) => (
          <Row key={s.id} s={s} all={all} days={days} visits={visits} off={off} away={leave.filter((l) => l.staff_id === s.id)} dates={s.id === me.id ? dates : NO_DATES} />
        ))}
      </div>
    </div>
  )
}
/** Whose row it is. */
const Whose = ({ s }: { s: Staff }) => (
  <button type="button" className={cls('cp-side', !s.active && 'former')} onClick={() => go('person', { id: s.id })}>
    <Face who={s.id} />
    <span className="cp-cut">{firstName(s)}</span>
    {!s.active && <small>Former</small>}
  </button>
)
function Row({ s, all, days, visits, off, away, dates }: { s: Staff; all: All; days: Day[]; visits: Visit[]; off: Map<Day, unknown>; away: ReturnType<typeof offOn>; dates: Dates }) {
  const theirs = visits.filter((v) => v.staff.includes(s.id))
  const usually = all.people[s.id]?.days ?? [1, 2, 3, 4, 5]
  return (
    <>
      <Whose s={s} />
      {days.map((d) => {
        const here = onDay(theirs, d)
        const l = offOn(away, d)[0] ?? away.find((x) => x.state === 'asked' && x.from_on <= d && x.to_on >= d)
        return (
          <div key={d} className={cls('cp-cell', d === today() && 'now', (!usually.includes(weekday(d)) || off.has(d)) && 'off')} data-drop={s.active ? `${s.id}|${d}` : undefined}>
            {l && (
              <button type="button" className={cls('cp-away', l.kind === 'sick' && 'sick', l.state === 'asked' && 'asked')} onClick={() => open(<LeaveSheet id={l.id} />)}>
                {l.state === 'asked' ? 'Leave requested' : LEAVE[l.kind].name}
              </button>
            )}
            {here.map((v) => <Entry key={v.id} v={v} all={all} from={s.id} day={d} />)}
            {dates.get(d)?.map((x) => <RequestedEntry key={x.r.id + x.s.half} {...x} press={() => open(<RequestSheet id={x.r.id} />)} />)}
            {s.active && (
              <button type="button" className="cp-cell-add" aria-label={`Schedule a visit for ${firstName(s)} on ${long(d)}`} onClick={() => open(<BookIn day={d} staff={[s.id]} />)}>
                <Plus size={16} />
              </button>
            )}
          </div>
        )
      })}
    </>
  )
}

/** One day, with a line of hours for each of them. */
function DayLines({ all, team, day, dates }: { all: All; team: Staff[]; day: Day; dates: Dates }) {
  const now = useNow()
  const rows = team.map((s) => ({ s, here: onDay(listOf(all, 'visits').filter((v) => v.staff.includes(s.id)), day), l: offOn(listOf(all, 'leave'), day).find((l) => l.staff_id === s.id) }))
  const mins = (v: Visit): [number, number] => [v.all_day || dayOf(v.starts) < day ? 0 : minutes(timeOf(v.starts)), v.all_day || dayOf(v.ends) > day ? 1440 : minutes(timeOf(v.ends))]
  const each = rows.flatMap((r) => r.here.filter((v) => !v.all_day).map(mins))
  const from = Math.min(7 * 60, ...each.map((x) => Math.floor(x[0] / 60) * 60))
  const to = Math.max(18 * 60, ...each.map((x) => Math.ceil(x[1] / 60) * 60))
  const pc = (m: number) => `${((Math.min(to, Math.max(from, m)) - from) / (to - from)) * 100}%`
  const at_ = day === today() ? minutes(timeOf(new Date(now))) : -1
  const marks = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60)
  // a night in it makes for a long day, and every hour would run into the next
  const each_ = Math.ceil((marks.length - 1) / 11)
  return (
    <div className="cp-cal-wrap" data-sideways>
      {dates.has(day) && <div className="cp-day-asked">{dates.get(day)!.map((x) => <RequestedEntry key={x.r.id + x.s.half} {...x} press={() => open(<RequestSheet id={x.r.id} />)} />)}</div>}
      <div className="cp-day">
        <div className="cp-day-hours" aria-hidden="true">
          {marks.slice(0, -1).filter((_, i) => i % each_ === 0).map((m) => <span key={m} style={{ left: pc(m) }}>{clock(m)}</span>)}
        </div>
        {rows.map(({ s, here, l }) => {
          // two at once go one under the other
          const lanes: number[] = []
          const at = here.map((v) => {
            const [a, z] = mins(v)
            let k = lanes.findIndex((end) => end <= a)
            if (k < 0) k = lanes.push(0) - 1
            lanes[k] = z
            return k
          })
          return (
            <div className="cp-day-row" key={s.id}>
              <Whose s={s} />
              <div className="cp-day-track" data-drop={s.active ? `${s.id}|${day}|${from}-${to}` : undefined} style={{ minHeight: Math.max(1, lanes.length) * 90 + 8 }} onDoubleClick={(e) => {
                if (e.target !== e.currentTarget || !s.active) return
                const r = e.currentTarget.getBoundingClientRect()
                open(<BookIn day={day} staff={[s.id]} start={clock(Math.min(1410, Math.round((from + ((e.clientX - r.left) / r.width) * (to - from)) / 30) * 30))} />)
              }}>
                {marks.map((m) => <i key={m} style={{ left: pc(m) }} />)}
                {here.map((v, i) => {
                  const [a, z] = mins(v)
                  // a short one has not the room for all of its words
                  const full = `${v.all_day ? 'All day' : timesSaid(v)}, ${(v.job_id && all.jobs[v.job_id]?.title) || v.title || 'Other'}`
                  return (
                    <div key={v.id} title={full} className="cp-day-ev" style={{ left: pc(a), width: `calc(${pc(z)} - ${pc(a)} - 3px)`, top: at[i] * 90 + 4 }}>
                      <Entry v={v} all={all} from={s.id} day={day} />
                    </div>
                  )
                })}
                {l && <button type="button" className={cls('cp-away', l.kind === 'sick' && 'sick')} onClick={() => open(<LeaveSheet id={l.id} />)}>{LEAVE[l.kind].name}</button>}
                {!here.length && !l && s.active && <button type="button" className="cp-day-none" onClick={() => open(<BookIn day={day} staff={[s.id]} />)}><Plus size={15} />Schedule visit</button>}
                {at_ >= from && at_ <= to && <u style={{ left: pc(at_) }} />}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
/** The same on a phone: everybody, one under the other. */
function DayList({ all, team, day, visits, dates }: { all: All; team: Staff[]; day: Day; visits: Visit[]; dates: Dates }) {
  const off = daysOff(monday(day), addDays(monday(day), 6), choicesNow())
  const nowISO = new Date(useNow()).toISOString()
  return (
    <>
      <Strip day={day} busy={(d) => onDay(visits, d).length + (dates.get(d)?.length ?? 0)} off={(d) => weekday(d) > 5 || off.has(d)} />
      {dates.has(day) && <div className="cp-day-asked">{dates.get(day)!.map((x) => <RequestedEntry key={x.r.id + x.s.half} {...x} press={() => open(<RequestSheet id={x.r.id} />)} />)}</div>}
      {off.has(day) && <div><Pill look="line">{off.get(day)!.name}</Pill></div>}
      {team.map((s) => {
        const here = onDay(visits.filter((v) => v.staff.includes(s.id)), day)
        const l = offOn(listOf(all, 'leave'), day).find((x) => x.staff_id === s.id)
        return (
          <Card key={s.id} className="none">
            <div className="cp-row" style={{ padding: '12px 10px 10px 16px' }}>
              <Face who={s.id} />
              <span className="cp-b cp-grow">{firstName(s)}</span>
              {l && <button type="button" onClick={() => open(<LeaveSheet id={l.id} />)}><Pill look={l.kind === 'sick' ? 'bad' : 'on'}>{LEAVE[l.kind].name}</Pill></button>}
              {s.active ? <Btn small as="plain" icon={`Schedule a visit for ${firstName(s)}`} onClick={() => open(<BookIn day={day} staff={[s.id]} />)}><Plus size={17} /></Btn> : <Pill look="bad">Former employee</Pill>}
            </div>
            {here.length > 0 && <div className="cp-list" style={{ borderTop: '1px solid var(--line)' }}>{here.map((v) => <VisitRow key={v.id} v={v} day={day} now={nowISO} press={() => open(<BookIn was={v} />)} />)}</div>}
          </Card>
        )
      })}
    </>
  )
}

function Month({ all, day, visits, small, dates = NO_DATES }: { all: All; day: Day; visits: Visit[]; small: boolean; dates?: Dates }) {
  const me = useMe()
  const choices = useChoices()
  const weeks = monthOf(day)
  const off = daysOff(weeks[0][0], weeks.at(-1)![6], choices)
  const leave = listOf(all, 'leave').filter((l) => l.state === 'agreed')
  const nowISO = new Date().toISOString()
  return (
    <>
      <div className={cls('cp-month-grid', small && 'mini')}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="cp-month-name">{small ? d[0] : d}</span>)}
        {weeks.flat().map((d) => {
          const here = inCell(visits, d)
          const away = offOn(leave, d)
          const press = () => turn(small ? { day: d } : { tab: me.boss ? 'day' : 'week', day: d })
          return (
            <div key={d} data-drop={me.boss ? `*|${d}` : undefined} className={cls('cp-month-cell', d.slice(0, 7) !== day.slice(0, 7) && 'out', d === today() && 'now', (weekday(d) > 5 || off.has(d)) && 'off', small && d === day && 'sel')} onClick={small ? press : undefined}>
              <button type="button" className="cp-month-day" onClick={press} aria-label={`${long(d)}: ${here.length} ${here.length === 1 ? 'visit' : 'visits'}`}>
                <b>{Number(d.slice(8))}</b>
                {!small && off.has(d) && <span className="cp-cut" title={off.get(d)!.name}>{brieflyOff(off.get(d)!.name)}</span>}
              </button>
              {small ? (
                <span className="cp-month-dots">
                  {here.slice(0, 4).map((v) => <u key={v.id} style={{ '--who': colourOf(all.staff[v.staff[0]]) } as CSSProperties} />)}
                  {dates.has(d) && <u className="asked" />}
                </span>
              ) : (
                <>
                  {away.length > 0 && <span className="cp-month-away cp-cut">{me.boss ? away.map((l) => firstName(all.staff[l.staff_id])).join(', ') : LEAVE[away[0].kind].name}{me.boss && ' on leave'}</span>}
                  {here.slice(0, 4).map((v) => <Small key={v.id} v={v} all={all} />)}
                  {dates.get(d)?.map((x) => <RequestedEntry key={x.r.id + x.s.half} small {...x} press={() => open(<RequestSheet id={x.r.id} />)} />)}
                  {here.length > 4 && <button type="button" className="cp-month-more" onClick={press}>{here.length - 4} more</button>}
                </>
              )}
            </div>
          )
        })}
      </div>
      {small && (
        <Card className="none" title={near(day)} more={<span className="cp-3 cp-sm">{brief(day)}</span>}>
          {dates.has(day) && <div className="cp-day-asked" style={{ padding: '0 16px 12px' }}>{dates.get(day)!.map((x) => <RequestedEntry key={x.r.id + x.s.half} {...x} press={() => open(<RequestSheet id={x.r.id} />)} />)}</div>}
          {onDay(visits, day).length ? <div className="cp-list">{onDay(visits, day).map((v) => <VisitRow key={v.id} v={v} day={day} who={me.boss} now={nowISO} press={() => (me.boss ? open(<BookIn was={v} />) : v.job_id ? go('job', { id: v.job_id }) : open(<BookIn was={v} />))} />)}</div> : <Empty title={off.get(day)?.name ?? 'No visits scheduled'} />}
        </Card>
      )}
    </>
  )
}
/** Why nobody has to go, where that is so. */
const notGoing = (v: Visit, all: All): string | undefined => (goesAhead(v, all.jobs) ? undefined : all.jobs[v.job_id!].status === 'cancelled' ? 'Cancelled' : 'Job completed before this visit')
function Small({ v, all }: { v: Visit; all: All }) {
  const me = useMe()
  const j = v.job_id ? all.jobs[v.job_id] : undefined
  const not = notGoing(v, all)
  const words = (
    <>
      {!v.all_day && <span className="cp-num">{timeOf(v.starts)}</span>}
      <b className="cp-cut">{j ? j.title : v.title}</b>
    </>
  )
  const style = { '--who': colourOf(all.staff[v.staff[0]]) } as CSSProperties
  return (
    <button type="button" className={cls('cp-month-ev', j && !isLive(j) && 'done')} style={style} title={`${v.staff.map((s) => firstName(all.staff[s])).join(', ')}: ${j ? `${j.number} ${j.title}${not ? `, ${not.toLowerCase()}` : ''}` : v.title}`} onClick={() => (me.boss || !j ? open(<BookIn was={v} />) : go('job', { id: j.id }))} onPointerDown={me.boss ? (e) => grab(e, { ghost: <div className="cp-month-ev" style={style}>{words}</div>, drop: landed({ v }) }) : undefined}>
      {words}
    </button>
  )
}

// ── everybody else's: their own ──

function Own() {
  const me = useMe()
  const all = useCp((s) => s.all)
  const at_ = useNav((s) => s.at)
  const choices = useChoices()
  const p = useRow('people', me.id)
  const [ref, w] = useWidth<HTMLDivElement>()
  const small = w > 0 && w < 860
  const day = at_.day ?? today()
  const view = at_.tab === 'month' ? 'month' : 'week'
  const visits = useMemo(() => listOf(all, 'visits').filter((v) => v.staff.includes(me.id)), [all, me.id])
  const days = weekOf(day)
  const off = daysOff(days[0], days[6], choices)
  const leave = listOf(all, 'leave').filter((l) => l.staff_id === me.id)
  const nowISO = new Date(useNow()).toISOString()
  const usually = p?.days ?? [1, 2, 3, 4, 5]
  const save = () => {
    const ahead = visits.filter((v) => dayOf(v.ends) >= today() && goesAhead(v, all.jobs))
    if (!ahead.length) return say('There are no upcoming visits to export.')
    void handOver(ics(all, ahead), 'Certiphase calendar.ics')
  }
  const press = (v: Visit) => (v.job_id ? go('job', { id: v.job_id }) : open(<BookIn was={v} />))
  const list = small ? [day, ...days.filter((d) => d > day)] : days
  return (
    <div className="cp-page wide" ref={ref}>
      <Bar view={view} day={day} views={[['week', 'Week'], ['month', 'Month']]}>
        <Btn small icon="Export to phone calendar" onClick={save}><Download size={16} /></Btn>
        <Btn small as="lead" icon={small ? 'Add calendar entry' : undefined} onClick={() => open(<BookIn day={day} />)}><Plus size={16} />{!small && 'Add entry'}</Btn>
      </Bar>
      {view === 'month' ? (
        <Month all={all} day={day} visits={visits} small={small} />
      ) : (
        <>
          {small && <Strip day={day} busy={(d) => onDay(visits, d).length} off={(d) => !usually.includes(weekday(d)) || off.has(d)} />}
          <div className={small ? 'cp-col' : 'cp-own-week'}>
            {list.map((d) => {
              const here = onDay(visits, d)
              const l = offOn(leave, d)[0]
              const shut = off.get(d)
              if (small && d !== day && !here.length && !l && !shut) return null
              return (
                <Card key={d} className={cls('none', d === today() && 'cp-is-today', !here.length && (!usually.includes(weekday(d)) || !!shut) && 'cp-faint')}>
                  <div className="cp-row far" style={{ padding: '12px 16px 10px' }}>
                    <h2 className="cp-h sm">{small ? near(d) : short(d)}</h2>
                    {small && <span className="cp-3 cp-sm">{brief(d)}</span>}
                  </div>
                  {(l || shut) && <div style={{ padding: '0 16px 12px' }}><Pill look={l?.kind === 'sick' ? 'bad' : l ? 'on' : 'line'}>{l ? LEAVE[l.kind].name : small ? shut!.name : brieflyOff(shut!.name)}</Pill></div>}
                  {here.length > 0 ? (
                    small ? (
                      <div className="cp-list" style={{ borderTop: '1px solid var(--line)' }}>{here.map((v) => <VisitRow key={v.id} v={v} day={d} now={nowISO} press={() => press(v)} />)}</div>
                    ) : (
                      <div className="cp-col tight" style={{ padding: '0 10px 12px' }}>{here.map((v) => <OwnEntry key={v.id} v={v} all={all} day={d} press={() => press(v)} />)}</div>
                    )
                  ) : (
                    !l && !shut && <p className="cp-3 cp-sm" style={{ padding: '0 16px 16px' }}>{usually.includes(weekday(d)) ? 'No visits scheduled' : 'Non-working day'}</p>
                  )}
                </Card>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
function OwnEntry({ v, all, day, press }: { v: Visit; all: All; day: Day; press: () => void }) {
  const j = v.job_id ? all.jobs[v.job_id] : undefined
  const c = clientOf(j, all.clients)
  const mate = v.staff.filter((s) => s !== useCp.getState().me.id)
  const not = notGoing(v, all)
  return (
    <button type="button" className={cls('cp-ev', j && !isLive(j) && 'done', j?.status === 'going' && 'going', !j && 'other')} style={{ '--who': j ? colourOf(all.staff[useCp.getState().me.id]) : 'var(--line-2)' } as CSSProperties} onClick={press}>
      <span className="cp-ev-time cp-num">{v.all_day ? 'All day' : timesSaid(v, day)}</span>
      <b>{j ? j.title : v.title}</b>
      {not && <span className="cp-ev-who">{not}</span>}
      {j && <span className="cp-ev-who">{[c?.name, town(placeOf(j, c))].filter(Boolean).join(', ')}</span>}
      {mate.length > 0 && <span className="cp-ev-who">With {mate.map((s) => firstName(all.staff[s])).join(' and ')}</span>}
    </button>
  )
}
