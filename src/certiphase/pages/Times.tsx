// Hours worked: putting them in and sending them, and for the creator, looking them over and paying by them.

import { CheckCheck, ChevronLeft, ChevronRight, CircleAlert, CircleHelp, Clock, Download, Pencil, Plus, Trash2 } from 'lucide-react'
import { Fragment, useMemo, useRef, useState } from 'react'
import { agreeAll, clashes, sendWeek, usual } from '../data/acts'
import { add, change, choicesNow, del, set, useChoices, useCp, useMe, useRow, useRows, useTeam } from '../data/store'
import { TIME_KIND } from '../model/choices'
import { hoursOf, LONGEST, minsTyped, sameDay, timesFor } from '../model/figures'
import { daysOff } from '../model/holidays'
import { breakFor, dayHours, expected, leftOut, lookAt, sentIn, TIME_STATE, total, type Week, weekFor, worked } from '../model/hours'
import { onlyChanged, toPick } from '../model/jobs'
import { covers, LEAVE } from '../model/leave'
import type { Day, ID, Time, TimeKind, TimeState } from '../model/types'
import { addDays, at, between, brief, clock, dayOf, endsAt, long, meets, minutes, monday, near, nextDay, range, short, span, timeOf, today, weekday } from '../model/when'
import { Area, Btn, Card, Chip, Choose, cls, Empty, Face, Field, firstName, Head, Item, Named, Note, Pill, Sheet, Text, useNow, Who } from '../ui/kit'
import { close, go, open, say, turn, useNav } from '../ui/nav'
import { Wages } from './later'

const LOOK: Record<TimeState | 'none', 'good' | 'warn' | 'bad' | 'info' | 'line'> = { open: 'line', sent: 'info', queried: 'bad', agreed: 'good', none: 'line' }
/** A week, as the creator sees it. */
const HOW: Record<TimeState | 'none', string> = { none: 'No time recorded', open: 'Not submitted', sent: 'Submitted', queried: 'Query raised', agreed: 'Approved' }
const weekName = (d: Day) => between(monday(d), addDays(monday(d), 6))
/** Why there may be no hours on a day that somebody usually works: a bank holiday, the company closed, or leave. */
function useOff(day: Day): (who: ID, d: Day) => { short: string; full: string } | undefined {
  const choices = useChoices()
  const leave = useRows('leave')
  return useMemo(() => {
    const shut = daysOff(monday(day), addDays(monday(day), 6), choices)
    return (who, d) => {
      const s = shut.get(d)
      if (s) return { short: s.bank ? 'Bank hol.' : 'Closed', full: s.name }
      const l = leave.find((x) => x.staff_id === who && x.state === 'agreed' && covers(x, d))
      return l && { short: l.kind === 'sick' ? 'Sick' : 'Leave', full: `${LEAVE[l.kind].name}${covers(l, d) === 'half' ? ', half day' : ''}` }
    }
  }, [day, choices, leave])
}

function WeekNav({ day }: { day: Day }) {
  return (
    <div className="cp-row wrap">
      <div className="cp-row tight">
        <Btn small icon="Previous week" onClick={() => turn({ day: addDays(day, -7) })}><ChevronLeft size={17} /></Btn>
        <Btn small onClick={() => turn({ day: today() })}>This week</Btn>
        <Btn small icon="Next week" disabled={monday(day) >= monday(today())} onClick={() => turn({ day: addDays(day, 7) })}><ChevronRight size={17} /></Btn>
      </div>
      <h2 className="cp-h">{weekName(day)}</h2>
    </div>
  )
}

/** The time now, to the five minutes that have gone. */
const nowAt = () => clock(Math.floor(minutes(timeOf(new Date())) / 5) * 5)
/** Today, unless it has hardly begun: then the last day that they were due at work. */
const lastWorked = (who: ID): Day => {
  const { days, start } = usual(who)
  if (minutes(nowAt()) > minutes(start) + 30) return today()
  const off = daysOff(addDays(today(), -30), today(), choicesNow())
  return range(addDays(today(), -30), addDays(today(), -1)).findLast((d) => days.includes(weekday(d)) && !off.has(d)) ?? today()
}
/** The breaks that are not paid for, to press. Whatever is usual for them is one of them, however long it is. */
export function Breaks({ value, set, usually, disabled }: { value: number; set: (v: number) => void; usually: number; disabled?: boolean }) {
  return (
    <div className="cp-chips" role="group" aria-label="Breaks">
      {[...new Set([0, 15, 30, 45, 60, usually, value])].sort((a, b) => a - b).map((m) => <Chip key={m} on={value === m} press={() => !disabled && set(m)}>{m ? `${m} min` : 'None'}</Chip>)}
    </div>
  )
}
/** Hours worked, typed in any of the ways that people write them. Given in minutes, and as nothing where it cannot be read. */
export function HoursBox({ id, label, mins, set, disabled, bad }: { id?: string; label?: string; mins: number | undefined; set: (mins: number | undefined) => void; disabled?: boolean; bad?: boolean }) {
  const [text, setText] = useState(mins ? hoursOf(mins) : '')
  const last = useRef(mins)
  if (mins !== last.current) {
    // changed from outside, such as by the times beside it, and not by typing here
    last.current = mins
    if (minsTyped(text) !== mins && (mins !== undefined || text.trim() === '')) setText(mins ? hoursOf(mins) : '')
  }
  return (
    <div className="cp-with cp-hours">
      <input
        id={id}
        className="cp-input cp-num"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={bad || undefined}
        value={text}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          setText(e.target.value)
          const n = minsTyped(e.target.value)
          last.current = n
          set(n)
        }}
      />
      <span className="cp-after">hours</span>
    </div>
  )
}
/** Put hours in, or put them right. */
export function TimeForm({ was, job, day, staff }: { was?: Time; job?: ID; day?: Day; staff?: ID }) {
  const me = useMe()
  const live = useRow('times', was?.id) ?? was
  const people = useTeam(was ? [was.staff_id] : [])
  const jobs = useRows('jobs')
  const [who, setWho] = useState<ID>(was?.staff_id ?? staff ?? me.id)
  const u = usual(who)
  const [on, setOn] = useState<Day>(() => (was ? dayOf(was.starts) : (day ?? lastWorked(who))))
  const [from, setFrom] = useState(was ? timeOf(was.starts) : u.start)
  const endOf = (d: Day) => (d === today() && nowAt() < u.end && nowAt() > u.start ? nowAt() : u.end)
  const [to, setTo] = useState(() => (was ? (was.ends ? timeOf(was.ends) : '') : endOf(on)))
  const [rested, setRest] = useState<number | undefined>(was?.ends ? was.break_mins : undefined)
  const [what, setWhat] = useState<string>(was ? (was.job_id ?? was.kind) : (job ?? ''))
  const [note, setNote] = useState(was?.note ?? '')
  const [ask, setAsk] = useState<string>()
  const running = !!was && !was.ends
  const soon = useNow() + 60000
  // the boxes are to the minute: one that has not been changed is still the moment that it was
  const same = !!was && on === dayOf(was.starts) && from === timeOf(was.starts)
  const starts = same ? was.starts : at(on, from || '00:00')
  const ends = !to ? null : same && was.ends && to === timeOf(was.ends) ? was.ends : endsAt(starts, to, soon)
  const ahead = Date.parse(starts) > soon
  const over = !!ends && Date.parse(ends) <= Date.parse(starts)
  const late = !!ends && Date.parse(ends) > soon
  const mine = who === me.id
  const locked = !me.boss && live?.state === 'agreed'
  const length = ends && from && !over ? (Date.parse(ends) - Date.parse(starts)) / 3600000 : 0
  const rest = rested ?? breakFor(length, u.break_mins)
  const hours = length ? worked({ starts, ends, break_mins: rest }) : 0
  const allBreak = length > 0 && hours <= 0
  const choose: [string, string][] = [
    ['', 'Select'],
    ...toPick(jobs, what, (j) => (me.boss || j.staff.includes(who)) && j.status !== 'cancelled'),
    ...(['travel', 'yard', 'training', 'other'] as TimeKind[]).map((k): [string, string] => [k, TIME_KIND[k]]),
  ]
  const every = useRows('times')
  const other = every.find((t) => t.id !== was?.id && t.staff_id === who && length > 0 && meets(t, { starts, ends }))
  // somebody who has this job down already that day may mean to put that right, and not to add to it
  const had = was || what in TIME_KIND || !what ? [] : sameDay(every, who, what, on)
  /** What has been typed for the hours, while it is not what the times come to. */
  const [typed, setTyped] = useState<number>()
  const tooLong = typed !== undefined && (typed <= 0 || typed > LONGEST)
  const putHours = (mins: number | undefined) => {
    setTyped(mins === undefined || mins <= 0 || mins > LONGEST ? (mins ?? 0) : undefined)
    if (!mins || mins <= 0 || mins > LONGEST || !from || ahead) return
    // a break that goes by how long they were there is not asked about again once the hours have been said
    const pause = rested ?? breakFor((mins + u.break_mins) / 60, u.break_mins)
    const is = timesFor({ starts, ends: null, break_mins: pause }, mins, soon)
    setRest(pause)
    setFrom(timeOf(is.starts))
    setTo(timeOf(is.ends))
  }
  // half a day off is half a day worked, so there is nothing to ask about that
  const off = clashes([who], starts, ends ?? starts).find((c) => c.off === 'whole')
  const ready = !!what && !!from && !ahead && !over && !late && !allBreak && !tooLong && (running || !!ends) && !locked
  const isJob = !(what in TIME_KIND)
  const row = { staff_id: who, job_id: isJob ? what : null, kind: (isJob ? 'job' : what) as TimeKind, starts, ends, break_mins: rest, note: note.trim() }
  const save = () => {
    if (!ready) return
    // what the creator puts in for somebody needs nobody's approval but theirs, and they have given it
    const id = was?.id ?? add('times', { ...row, ...(me.boss ? { state: 'agreed' as const } : {}) })
    // only what was changed here: somebody who has clocked out in the meantime stays clocked out
    const back = was ? change('times', was.id, onlyChanged(row, was, running ? [] : ['starts', 'ends', 'break_mins'])) : () => del('times', id)
    // put right after a question: it goes back to be looked at
    if (was && live?.state === 'queried' && mine && !me.boss) set('times', was.id, { state: 'sent' })
    close()
    say(was ? 'Time entry updated' : `${span(hours)} added${me.boss ? ' and approved' : ''}${had.length ? `, making ${span(total(had) + hours)} on this job that day` : ''}`, { name: 'Undo', act: back })
  }
  // what is in the boxes is what is approved, and what it was is what Undo brings back
  const approve = () => {
    if (!ready || !was) return
    const { id, created_at: _c, updated_at: _u, ...had } = live ?? was
    set('times', id, { ...row, state: 'agreed' })
    close()
    say(`${span(hours)} approved`, { name: 'Undo', act: () => set('times', id, had) })
  }
  return (
    <Sheet
      title={was ? (running ? 'Current time entry' : 'Edit time entry') : 'Add time'}
      more={live && <Pill look={LOOK[live.state]}>{TIME_STATE[live.state]}</Pill>}
      foot={!locked && <Btn as="lead" big disabled={!ready} onClick={save}>{live?.state === 'queried' && !me.boss ? 'Save and resubmit' : was ? 'Save' : hours > 0 ? `Add ${span(hours)}` : 'Add time'}</Btn>}
    >
      {live?.state === 'queried' && <Note><b className="cp-b">{me.boss ? 'Your query' : 'Query from your manager'}</b><div>{live.query}</div></Note>}
      {locked && <Note as="good">This entry has been approved. Contact your manager if it needs to be changed.</Note>}
      {me.boss && !was && <Named label="Employee"><Who one value={[who]} set={([w]) => setWho(w)} among={people} /></Named>}
      {locked ? <Named label="Job or activity"><div>{choose.find(([v]) => v === what)?.[1]}</div></Named> : <Choose label="Job or activity" value={what} set={setWhat} options={choose} hint={what ? undefined : 'Select a job or an activity.'} />}
      {had.length > 0 && (
        <Note>
          {mine ? 'You already have' : 'This employee already has'} {span(total(had))} on this job {on === today() ? 'today' : `on ${brief(on)}`}. What you add here is as well as that.
          <div className="cp-btns" style={{ marginTop: 8 }}><Btn small onClick={() => (close(), open(<TimeForm was={had[0]} />))}><Pencil size={15} />Correct that entry instead</Btn></div>
        </Note>
      )}
      <div className="cp-two half">
        <Text label="Date" type="date" value={on} max={today()} set={(v) => v && (setOn(v), !was && from === u.start && to === endOf(on) && setTo(endOf(v)))} disabled={locked} />
        {(!running || !!ends) && <Field label="Hours worked" bad={tooLong && 'Enter the hours, for example 7.5.'}>{(id) => <HoursBox id={id} mins={typed === undefined ? Math.round(hours * 60) : typed} set={putHours} disabled={locked || !from || ahead} bad={tooLong} />}</Field>}
      </div>
      <div className="cp-two half">
        <Field label="Start" bad={!from ? 'Enter a start time.' : ahead && 'The start cannot be in the future.'}>{(id) => <input id={id} type="time" className="cp-input" value={from} disabled={locked} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="End" hint={ends && nextDay(starts, ends)} bad={!from || ahead ? undefined : !to ? !running && 'Enter an end time.' : over ? 'The end must be after the start.' : late && 'The end cannot be in the future.'}>{(id) => <input id={id} type="time" className="cp-input" value={to} disabled={locked} onChange={(e) => setTo(e.target.value)} />}</Field>
      </div>
      <Named label="Unpaid break">
        <Breaks value={rest} set={setRest} usually={u.break_mins} disabled={locked} />
        {allBreak && <div className="cp-hint bad" role="alert">The break is as long as the time worked.</div>}
      </Named>
      {other && <Note>This overlaps an existing entry: {timeOf(other.starts)} to {other.ends ? timeOf(other.ends) : 'now'}.</Note>}
      {off && <Note as="info">{mine ? 'You were' : 'This employee was'} {off.why} on this date.</Note>}
      <Area label="Note" optional rows={2} value={note} set={setNote} disabled={locked} />
      {me.boss && was && !running && was.staff_id !== me.id && live?.state !== 'agreed' && (
        ask === undefined ? (
          <div className="cp-btns">
            <Btn disabled={!ready} onClick={approve}><CheckCheck size={16} />Approve{hours > 0 && ` ${span(hours)}`}</Btn>
            <Btn onClick={() => setAsk('')}><CircleHelp size={16} />Raise query</Btn>
          </div>
        ) : (
          <div className="cp-col">
            <Text label="Query" value={ask} set={setAsk} autoFocus />
            <Btn as="lead" disabled={!ask.trim()} onClick={() => (set('times', was.id, { state: 'queried', query: ask.trim() }), close(), say('Query sent', { name: 'Undo', act: () => set('times', was.id, { state: live!.state, query: live!.query }) }))}>Send query</Btn>
          </div>
        )
      )}
      {me.boss && live?.state === 'agreed' && <Btn as="soft" onClick={() => (set('times', was!.id, { state: 'sent' }), say('Approval withdrawn', { name: 'Undo', act: () => set('times', was!.id, { state: 'agreed' }) }))}>Withdraw approval</Btn>}
      {was && !locked && <Btn as="bad" onClick={() => (del('times', was.id), close(), say('Time entry deleted', { name: 'Undo', act: () => add('times', live ?? was) }))}><Trash2 size={16} />Delete time entry</Btn>}
    </Sheet>
  )
}

export function TimesPage() {
  const me = useMe()
  const at_ = useNav((s) => s.at)
  if (!me.boss) return <MyHours />
  return at_.id ? <TheirWeek id={at_.id} /> : <Everybody />
}

/** The days of one person's week, with what they did in each. */
function Days({ w, who }: { w: Week; who: ID }) {
  const jobs = useCp((s) => s.all.jobs)
  const p = useRow('people', who)
  const now = useNow()
  const off = useOff(w.days[0].day)
  const most = Math.max(p ? dayHours(p) : 8, ...w.days.map((d) => d.hours))
  return (
    <Card className="none">
      {w.days.map((d) => {
        if (d.day > today()) return null
        const why = off(who, d.day)
        const usually = p?.days.includes(weekday(d.day))
        if (!d.times.length && !usually) return null
        return (
          <section key={d.day} className="cp-worked">
            <div className="cp-row far">
              <h3 className="cp-b">{near(d.day) === 'Today' ? 'Today' : long(d.day)}</h3>
              <span className="cp-row tight">
                <b className="cp-b cp-num">{d.hours ? span(d.hours) : ''}</b>
                <Btn small as="plain" icon={`Add time for ${long(d.day)}`} onClick={() => open(<TimeForm day={d.day} staff={who} />)}><Plus size={16} /></Btn>
              </span>
            </div>
            <div className="cp-meter"><i style={{ width: `${(d.hours / most) * 100}%` }} /></div>
            {d.times.map((t) => (
              <button key={t.id} type="button" className="cp-worked-one" onClick={() => open(<TimeForm was={t} />)}>
                <span className="cp-num cp-2 cp-sm" style={{ width: 104 }}>{timeOf(t.starts)} to {t.ends ? timeOf(t.ends) : 'now'}</span>
                <span className="cp-grow cp-row wrap" style={{ gap: '0 6px' }}>
                  <span className="cp-cut2">{t.job_id ? `${jobs[t.job_id]?.number ?? ''} ${jobs[t.job_id]?.title ?? 'Job'}` : TIME_KIND[t.kind]}</span>
                  {t.break_mins > 0 && <span className="cp-3 cp-sm">less {t.break_mins} min</span>}
                </span>
                {t.state === 'queried' && <CircleAlert size={16} style={{ color: 'var(--bad)' }} />}
                {t.state === 'agreed' && <CheckCheck size={16} style={{ color: 'var(--good)' }} />}
                <span className="cp-num">{span(worked(t, now))}</span>
              </button>
            ))}
            {(why || !d.times.length) && <p className="cp-3 cp-sm" style={{ marginTop: 6 }}>{why?.full ?? 'No time recorded'}</p>}
          </section>
        )
      })}
    </Card>
  )
}

function MyHours() {
  const me = useMe()
  const day = useNav((s) => s.at.day) ?? today()
  const times = useRows('times')
  const p = useRow('people', me.id)
  const now = useNow()
  const w = weekFor(times, me.id, day, now)
  const want = p ? expected(p) : 40
  const looks = lookAt(w, p)
  const toSend = w.times.filter((t) => t.ends && (t.state === 'open' || t.state === 'queried'))
  const thisWeek = monday(day) === monday(today())
  const past = useMemo(() => Array.from({ length: 8 }, (_, i) => addDays(monday(today()), -7 * i)).map((d) => ({ d, w: weekFor(times, me.id, d) })).filter((x) => x.w.times.length), [times, me.id])
  return (
    <div className="cp-page">
      <Head title="Timesheet">
        <Btn onClick={() => open(<TimeForm day={thisWeek ? undefined : monday(day)} />)}><Plus size={16} />Add time</Btn>
      </Head>
      <WeekNav day={day} />
      <div className="cp-cols">
        <div className="cp-col">
          {w.times.some((t) => t.state === 'queried') && <Note>Your manager has raised a query. Select the marked entry to respond.</Note>}
          <Days w={w} who={me.id} />
        </div>
        <div className="cp-col">
          <Card title={thisWeek ? 'This week' : 'Selected week'} more={<Pill look={LOOK[w.state]}>{w.state === 'none' ? 'No time recorded' : TIME_STATE[w.state]}</Pill>}>
            <div className="cp-big">{span(w.hours)}</div>
            {want > 0 && <p className="cp-2" style={{ margin: '2px 0 10px' }}>{w.hours > want + 0.01 ? `${span(w.hours - want)} over contracted ${span(want)}` : `of ${span(want)} contracted`}</p>}
            {want > 0 && <div className="cp-meter"><i style={{ width: `${Math.min(100, (w.hours / Math.max(1, want)) * 100)}%` }} /></div>}
            {looks.length > 0 && <p className="cp-2 cp-sm" style={{ marginTop: 12 }}>{looks.join('. ')}. Check before submitting.</p>}
            <Btn as="lead" full style={{ marginTop: 14 }} disabled={!toSend.length} onClick={() => say('Timesheet submitted', { name: 'Undo', act: sendWeek(day) })}>
              {toSend.length ? (thisWeek ? 'Submit week to date' : 'Submit timesheet') : w.times.length ? 'Submitted' : 'Nothing to submit'}
            </Btn>
          </Card>
          {past.length > 0 && (
            <Card className="none" title="Recent timesheets">
              <div className="cp-list">
                {past.map((x) => (
                  <Item key={x.d} press={() => turn({ day: x.d })} className={monday(day) === x.d ? 'sel' : ''}>
                    <span className="cp-grow">{weekName(x.d)}</span>
                    {x.w.state !== 'agreed' && <Pill look={LOOK[x.w.state]}>{x.w.state === 'open' ? 'Not submitted' : x.w.state === 'sent' ? 'Submitted' : 'Query raised'}</Pill>}
                    <b className="cp-b cp-num">{span(x.w.hours)}</b>
                  </Item>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

/** Everybody's week, for the creator. */
function Everybody() {
  const day = useNav((s) => s.at.day) ?? today()
  const staff = useRows('staff')
  const times = useRows('times')
  const people = useCp((s) => s.all.people)
  const now = useNow()
  const rows = useMemo(
    () => staff.filter((s) => s.active || times.some((t) => t.staff_id === s.id && monday(dayOf(t.starts)) === monday(day))).sort((a, b) => Number(a.boss) - Number(b.boss) || a.name.localeCompare(b.name)).map((s) => ({ s, w: weekFor(times, s.id, day, now) })).filter((r) => !r.s.boss || r.w.times.length),
    [staff, times, day, now],
  )
  const waiting = rows.filter((r) => sentIn(r.w).length)
  const approve = (times: Time[], words: string) => say(words, { name: 'Undo', act: agreeAll(times) })
  const sum = rows.reduce((n, r) => n + r.w.hours, 0)
  const off = useOff(day)
  // weeks before this one that are still waiting, so that none is forgotten
  const earlier = useMemo(() => [...new Set(times.filter((t) => t.state === 'sent').map((t) => monday(dayOf(t.starts))))].filter((d) => d !== monday(day)).sort(), [times, day])
  return (
    <div className="cp-page">
      <Head title="Timesheets">
        <Btn onClick={() => open(<Wages />)}><Download size={16} />Payroll export</Btn>
        <Btn onClick={() => open(<TimeForm day={day < today() ? day : undefined} staff={rows[0]?.s.id} />)}><Plus size={16} />Add time</Btn>
      </Head>
      <div className="cp-row far wrap">
        <WeekNav day={day} />
        {waiting.length > 0 && <Btn as="lead" onClick={() => approve(waiting.flatMap((r) => sentIn(r.w)), `${waiting.length} ${waiting.length === 1 ? 'timesheet' : 'timesheets'} approved`)}><CheckCheck size={16} />Approve all submitted</Btn>}
      </div>
      {earlier.length > 0 && (
        <div className="cp-chips">
          <span className="cp-2" style={{ alignSelf: 'center' }}>Also awaiting approval:</span>
          {earlier.map((d) => <Chip key={d} press={() => turn({ day: d })}>{weekName(d)}</Chip>)}
        </div>
      )}
      <Card className="none">
        {rows.length > 0 && <div className="cp-table-wrap">
          <table className="cp-table cp-hours">
            <thead>
              <tr>
                <th>Name</th>
                {rows[0]?.w.days.map((d) => <th key={d.day} className={cls('n each', d.day === today() && 'now')}>{short(d.day).slice(0, 3)} {Number(d.day.slice(8))}</th>)}
                <th className="n">Week</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ s, w }) => {
                const p = people[s.id]
                const looks = lookAt(w, p)
                const sent = sentIn(w)
                const words = [...looks, ...leftOut(w)]
                const show = () => go('times', { id: s.id, day })
                return (
                  <Fragment key={s.id}>
                  <tr className="press" onClick={show}>
                    <th>
                      <button type="button" className="cp-row"><Face who={s.id} size="s" />{firstName(s)}</button>
                    </th>
                    {w.days.map((d) => {
                      const why = !d.hours && p?.days.includes(weekday(d.day)) ? off(s.id, d.day) : undefined
                      return <td key={d.day} className={cls('n each', d.day === today() && 'now', !d.hours && 'cp-3', why && 'cp-xs')} title={why?.full}>{d.hours ? span(d.hours) : (why?.short ?? (d.day < today() && p?.days.includes(weekday(d.day)) ? '–' : ''))}</td>
                    })}
                    <td className="n"><b>{span(w.hours)}</b>{looks.length > 0 && <CircleAlert size={15} className="cp-look-at" aria-hidden="true" />}</td>
                    <td className="n" onClick={(e) => sent.length && e.stopPropagation()}>
                      {sent.length ? <Btn small as="lead" onClick={() => approve(sent, `Timesheet approved for ${firstName(s)}`)}>Approve</Btn> : <Pill look={LOOK[w.state]}>{HOW[w.state]}</Pill>}
                    </td>
                  </tr>
                  {words.length > 0 && <tr className="press cp-also" onClick={show}><td colSpan={10}>{words.join('. ')}.</td></tr>}
                  </Fragment>
                )
              })}
            </tbody>
            <tfoot><tr><th>Total</th><td colSpan={7} className="each" /><td className="n"><b>{span(sum)}</b></td><td /></tr></tfoot>
          </table>
        </div>}
        {!rows.length && <Empty icon={<Clock />} title="No time recorded this week" />}
      </Card>
    </div>
  )
}

function TheirWeek({ id }: { id: ID }) {
  const own = useMe().id === id
  const day = useNav((s) => s.at.day) ?? today()
  const s = useRow('staff', id)
  const p = useRow('people', id)
  const times = useRows('times')
  const now = useNow()
  const w = weekFor(times, id, day, now)
  const looks = [...lookAt(w, p), ...leftOut(w, own)]
  const sent = sentIn(w, own)
  if (!s) return null
  return (
    <div className="cp-page">
      <div className="cp-row">
        <Face who={id} size="l" />
        <div className="cp-grow">
          <h1 className="cp-title">{s.name}</h1>
          <div className="cp-2" style={{ marginTop: 2 }}>{span(w.hours)}{!!p && expected(p) > 0 && ` of ${span(expected(p))} contracted`}</div>
        </div>
        <Pill look={LOOK[w.state]}>{HOW[w.state]}</Pill>
      </div>
      <div className="cp-row far wrap">
        <WeekNav day={day} />
        <div className="cp-btns">
          {sent.length > 0 && <Btn as="lead" onClick={() => say(`Timesheet approved for ${firstName(s)}`, { name: 'Undo', act: agreeAll(sent) })}><CheckCheck size={16} />Approve {span(total(sent))}</Btn>}
        </div>
      </div>
      {looks.length > 0 && <Note>{looks.join('. ')}.</Note>}
      <Days w={w} who={id} />
    </div>
  )
}
