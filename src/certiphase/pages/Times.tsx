// Hours worked: putting them in and sending them, and for the creator, looking them over and paying by them.

import { CheckCheck, ChevronLeft, ChevronRight, CircleAlert, CircleHelp, Clock, Download, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { agreeAll, clashes, sendWeek, usual } from '../data/acts'
import { csv } from '../data/csv'
import { add, choicesNow, del, set, useCp, useMe, useRow, useRows, useTeam } from '../data/store'
import { TIME_KIND } from '../model/choices'
import { daysOff } from '../model/holidays'
import { dayHours, expected, lookAt, TIME_STATE, total, type Week, weekFor, worked } from '../model/hours'
import { toPick } from '../model/jobs'
import { pounds } from '../model/money'
import type { Day, ID, Staff, Time, TimeKind, TimeState } from '../model/types'
import { addDays, addMonths, at, between, clock, dayOf, firstOf, lastOf, long, minutes, monday, near, range, short, span, timeOf, today, weekday } from '../model/when'
import { Btn, Card, Chip, Choose, cls, Empty, Face, Field, firstName, Head, Item, Named, Note, Pill, Seg, Sheet, Text, useNow, Who } from '../ui/kit'
import { close, go, open, say, turn, useNav } from '../ui/nav'

const LOOK: Record<TimeState | 'none', 'good' | 'warn' | 'bad' | 'info' | 'line'> = { open: 'line', sent: 'info', queried: 'bad', agreed: 'good', none: 'line' }
const weekName = (d: Day) => between(monday(d), addDays(monday(d), 6))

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

/** Time put in by hand, or put right. */
/** The time now, to the five minutes that have gone. */
const nowAt = () => clock(Math.floor(minutes(timeOf(new Date())) / 5) * 5)
/** Today, unless it has hardly begun: then the last day that they were due at work. */
const lastWorked = (who: ID): Day => {
  const { days, start } = usual(who)
  if (minutes(nowAt()) > minutes(start) + 30) return today()
  const off = daysOff(addDays(today(), -30), today(), choicesNow())
  return range(addDays(today(), -30), addDays(today(), -1)).findLast((d) => days.includes(weekday(d)) && !off.has(d)) ?? today()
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
  const [to, setTo] = useState(() => (was ? (was.ends ? timeOf(was.ends) : '') : on === today() && nowAt() < u.end && nowAt() > u.start ? nowAt() : u.end))
  const [rest, setRest] = useState(was?.break_mins ?? (job ? 0 : u.break_mins))
  const [what, setWhat] = useState<string>(was ? (was.job_id ?? was.kind) : (job ?? ''))
  const [note, setNote] = useState(was?.note ?? '')
  const [ask, setAsk] = useState<string>()
  const running = !!was && !was.ends
  const starts = at(on, from)
  const ends = to ? at(on, to) : null
  const over = !!ends && ends <= starts
  const late = !!ends && Date.parse(ends) > Date.now() + 60000 && !running
  const mine = who === me.id
  const locked = !me.boss && live?.state === 'agreed'
  const hours = ends && !over ? worked({ starts, ends, break_mins: rest }) : 0
  const choose: [string, string][] = [
    ['', 'Select'],
    ...toPick(jobs, what, (j) => (me.boss || j.staff.includes(who)) && j.status !== 'cancelled'),
    ...(['travel', 'yard', 'training', 'other'] as TimeKind[]).map((k): [string, string] => [k, TIME_KIND[k]]),
  ]
  const other = useRows('times').find((t) => t.id !== was?.id && t.staff_id === who && ends && t.starts < ends && (t.ends ?? new Date().toISOString()) > starts)
  const off = clashes([who], starts, ends ?? starts).find((c) => c.why.startsWith('off') || c.why.startsWith('on holiday'))
  const ready = !!what && !over && !late && (running || !!ends) && !locked
  const save = () => {
    if (!ready) return
    const isJob = !(what in TIME_KIND)
    const row = { staff_id: who, job_id: isJob ? what : null, kind: (isJob ? 'job' : what) as TimeKind, starts, ends, break_mins: rest, note: note.trim() }
    // put right after a question: it goes back to be looked at
    if (was) set('times', was.id, { ...row, ...(live?.state === 'queried' && mine && !me.boss ? { state: 'sent' as const } : {}) })
    else add('times', row)
    close()
    say(was ? 'Time entry updated' : `${span(hours)} added`)
  }
  return (
    <Sheet
      title={was ? (running ? 'Current time entry' : 'Edit time entry') : 'Add time'}
      more={live && <Pill look={LOOK[live.state]}>{TIME_STATE[live.state]}</Pill>}
      foot={!locked && <Btn as="lead" big disabled={!ready} onClick={save}>{live?.state === 'queried' && !me.boss ? 'Save and resubmit' : 'Save'}</Btn>}
    >
      {live?.state === 'queried' && <Note><b className="cp-b">{me.boss ? 'Your query' : 'Query from your manager'}</b><div>{live.query}</div></Note>}
      {locked && <Note as="good">This entry has been approved. Contact your manager if it needs to be changed.</Note>}
      {me.boss && !was && <Named label="Employee"><Who one value={[who]} set={([w]) => setWho(w)} among={people} /></Named>}
      <Choose label="Job or activity" value={what} set={setWhat} options={choose} />
      <Text label="Date" type="date" value={on} max={today()} set={setOn} disabled={locked} />
      <div className="cp-two half">
        <Field label="Start">{(id) => <input id={id} type="time" className="cp-input" value={from} disabled={locked} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="End" bad={over ? 'The end must be after the start.' : late && 'The end cannot be in the future.'}>{(id) => <input id={id} type="time" className="cp-input" value={to} disabled={locked} onChange={(e) => setTo(e.target.value)} />}</Field>
      </div>
      <div className="cp-field">
        <span className="cp-label">Unpaid break</span>
        <div className="cp-chips" role="group" aria-label="Breaks">
          {[0, 15, 30, 45, 60].map((m) => <Chip key={m} on={rest === m} press={() => !locked && setRest(m)}>{m ? `${m} min` : 'None'}</Chip>)}
        </div>
      </div>
      {hours > 0 && <p className="cp-row far cp-total"><span className="cp-2">Total</span><b className="cp-b cp-num">{span(hours)}</b></p>}
      {other && <Note>This overlaps an existing entry: {timeOf(other.starts)} to {other.ends ? timeOf(other.ends) : 'now'}.</Note>}
      {off && <Note as="info">{mine ? 'You were' : 'This employee was'} {off.why} on this date.</Note>}
      <Text label="Note" optional value={note} set={setNote} disabled={locked} />
      {me.boss && was && !running && was.staff_id !== me.id && live?.state !== 'agreed' && (
        ask === undefined ? (
          <div className="cp-btns">
            <Btn onClick={() => (set('times', was.id, { state: 'agreed' }), close(), say('Approved'))}><CheckCheck size={16} />Approve</Btn>
            <Btn onClick={() => setAsk('')}><CircleHelp size={16} />Raise query</Btn>
          </div>
        ) : (
          <div className="cp-col">
            <Text label="Query" value={ask} set={setAsk} autoFocus />
            <Btn as="lead" disabled={!ask.trim()} onClick={() => (set('times', was.id, { state: 'queried', query: ask.trim() }), close(), say('Query sent'))}>Send query</Btn>
          </div>
        )
      )}
      {me.boss && live?.state === 'agreed' && <Btn as="soft" onClick={() => (set('times', was!.id, { state: 'sent' }), say('Approval withdrawn'))}>Withdraw approval</Btn>}
      {was && !locked && <Btn as="bad" onClick={() => (del('times', was.id), close(), say('Time entry deleted', { name: 'Undo', act: () => add('times', was) }))}><Trash2 size={16} />Delete time entry</Btn>}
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
  const most = Math.max(p ? dayHours(p) : 8, ...w.days.map((d) => d.hours))
  return (
    <Card className="none">
      {w.days.map((d) => {
        if (d.day > today()) return null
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
                <span className="cp-grow cp-cut">
                  {t.job_id ? `${jobs[t.job_id]?.number ?? ''} ${jobs[t.job_id]?.title ?? 'Job'}` : TIME_KIND[t.kind]}
                  {t.break_mins > 0 && <span className="cp-3 cp-sm"> less {t.break_mins} min</span>}
                </span>
                {t.state === 'queried' && <CircleAlert size={16} style={{ color: 'var(--bad)' }} />}
                {t.state === 'agreed' && <CheckCheck size={16} style={{ color: 'var(--good)' }} />}
                <span className="cp-num">{span(worked(t, now))}</span>
              </button>
            ))}
            {!d.times.length && <p className="cp-3 cp-sm" style={{ marginTop: 6 }}>No time recorded</p>}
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
            <p className="cp-2" style={{ margin: '2px 0 10px' }}>{w.hours > want + 0.01 ? `${span(w.hours - want)} over contracted ${span(want)}` : `of ${span(want)} contracted`}</p>
            <div className="cp-meter"><i style={{ width: `${Math.min(100, (w.hours / Math.max(1, want)) * 100)}%` }} /></div>
            {looks.length > 0 && <p className="cp-2 cp-sm" style={{ marginTop: 12 }}>{looks.join('. ')}. Please check before submitting.</p>}
            <Btn as="lead" full style={{ marginTop: 14 }} disabled={!toSend.length} onClick={() => (sendWeek(day), say('Timesheet submitted'))}>
              {toSend.length ? (thisWeek ? 'Submit week to date' : 'Submit timesheet') : w.times.length ? 'Submitted' : 'Nothing to submit'}
            </Btn>
          </Card>
          {past.length > 0 && (
            <Card className="none" title="Previous timesheets">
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
  const waiting = rows.filter((r) => r.w.state === 'sent')
  const sum = rows.reduce((n, r) => n + r.w.hours, 0)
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
        {waiting.length > 0 && <Btn as="lead" onClick={() => (agreeAll(waiting.flatMap((r) => r.w.times)), say(`${waiting.length} ${waiting.length === 1 ? 'timesheet' : 'timesheets'} approved`))}><CheckCheck size={16} />Approve all submitted</Btn>}
      </div>
      {earlier.length > 0 && (
        <div className="cp-chips">
          <span className="cp-2" style={{ alignSelf: 'center' }}>Also awaiting approval:</span>
          {earlier.map((d) => <Chip key={d} press={() => turn({ day: d })}>{weekName(d)}</Chip>)}
        </div>
      )}
      <Card className="none">
        <div className="cp-table-wrap">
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
                return (
                  <tr key={s.id} className="press" onClick={() => go('times', { id: s.id, day })}>
                    <th>
                      <button type="button" className="cp-row"><Face who={s.id} size="s" />{firstName(s)}</button>
                    </th>
                    {w.days.map((d) => <td key={d.day} className={cls('n each', d.day === today() && 'now', !d.hours && 'cp-3')}>{d.hours ? span(d.hours) : d.day < today() && p?.days.includes(weekday(d.day)) ? '–' : ''}</td>)}
                    <td className="n"><b>{span(w.hours)}</b>{looks.length > 0 && <CircleAlert size={15} className="cp-look-at" aria-label={looks.join('. ')} />}</td>
                    <td className="n" onClick={(e) => w.state === 'sent' && e.stopPropagation()}>
                      {w.state === 'sent' ? <Btn small as="lead" onClick={() => (agreeAll(w.times), say(`Timesheet approved for ${firstName(s)}`))}>Approve</Btn> : <Pill look={LOOK[w.state]}>{w.state === 'none' ? 'No time recorded' : w.state === 'open' ? 'Not submitted' : w.state === 'queried' ? 'Query raised' : 'Approved'}</Pill>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot><tr><th>Total</th><td colSpan={7} className="each" /><td className="n"><b>{span(sum)}</b></td><td /></tr></tfoot>
          </table>
        </div>
        {!rows.length && <Empty icon={<Clock />} title="No time recorded this week" />}
      </Card>
    </div>
  )
}
/** 7.5 for 7 h 30: a column of figures is quicker to read, and is what goes in a wages sheet. */
const tidy = (h: number) => (Math.round(h * 100) / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 })

function TheirWeek({ id }: { id: ID }) {
  const day = useNav((s) => s.at.day) ?? today()
  const s = useRow('staff', id)
  const p = useRow('people', id)
  const times = useRows('times')
  const now = useNow()
  const w = weekFor(times, id, day, now)
  const looks = lookAt(w, p)
  const open_ = w.times.filter((t) => t.ends && t.state !== 'agreed')
  if (!s) return null
  return (
    <div className="cp-page">
      <div className="cp-row">
        <Face who={id} size="l" />
        <div className="cp-grow">
          <h1 className="cp-title">{s.name}</h1>
          <div className="cp-2" style={{ marginTop: 2 }}>{span(w.hours)}{p && ` of ${span(expected(p))} contracted`}</div>
        </div>
      </div>
      <div className="cp-row far wrap">
        <WeekNav day={day} />
        <div className="cp-btns">
          {open_.length > 0 && <Btn as="lead" onClick={() => (agreeAll(open_), say('Approved'))}><CheckCheck size={16} />Approve timesheet</Btn>}
        </div>
      </div>
      {looks.length > 0 && <Note>{looks.join('. ')}.</Note>}
      <Days w={w} who={id} />
    </div>
  )
}

/** What everybody is due for a stretch of time, to pay them by or to send to whoever does it. */
function Wages() {
  const [which, setWhich] = useState<'last-week' | 'week' | 'last-month' | 'month' | 'own'>('last-week')
  const [own, setOwn] = useState({ from: firstOf(today()), to: today() })
  const t = today()
  const [from, to] = which === 'week' ? [monday(t), t] : which === 'last-week' ? [addDays(monday(t), -7), addDays(monday(t), -1)] : which === 'month' ? [firstOf(t), t] : which === 'last-month' ? [firstOf(addMonths(t, -1)), lastOf(addMonths(t, -1))] : [own.from, own.to]
  const all = useCp((s) => s.all)
  const inside = (d: Day | null) => !!d && d >= from && d <= to
  const times = Object.values(all.times).filter((x) => x.ends && inside(dayOf(x.starts)))
  const rows = Object.values(all.staff)
    .map((s: Staff) => {
      const theirs = times.filter((x) => x.staff_id === s.id)
      const hours = total(theirs)
      const agreed = total(theirs.filter((x) => x.state === 'agreed'))
      const rate = Number(all.pay[s.id]?.hour_pence ?? 0)
      const due = Object.values(all.awards).filter((a) => a.staff_id === s.id && !a.paid_on && dayOf(a.created_at) <= to)
      const bonus = due.filter((a) => a.paid_by === 'wages').reduce((n, a) => n + Number(a.pence), 0)
      // by bank transfer, in cash or as a voucher: owed to them, but no part of what goes in their wages
      const apart = due.filter((a) => a.paid_by !== 'wages').reduce((n, a) => n + Number(a.pence), 0)
      const costs = Object.values(all.costs).filter((c) => c.staff_id === s.id && c.state === 'agreed').reduce((n, c) => n + Number(c.pence), 0)
      return { s, hours, agreed, rate, pay: Math.round(hours * rate), bonus, apart, costs }
    })
    .filter((r) => r.hours || r.bonus || r.apart || r.costs)
    .sort((a, b) => a.s.name.localeCompare(b.s.name))
  const each = () =>
    csv(`Timesheet entries ${from} to ${to}`, ['Name', 'Date', 'Start', 'End', 'Break (minutes)', 'Hours', 'Activity', 'Job', 'Status', 'Note'], times.sort((a, b) => a.staff_id.localeCompare(b.staff_id) || (a.starts < b.starts ? -1 : 1)).map((x) => [all.staff[x.staff_id]?.name, dayOf(x.starts), timeOf(x.starts), timeOf(x.ends!), x.break_mins, Math.round(worked(x) * 100) / 100, TIME_KIND[x.kind], x.job_id ? `${all.jobs[x.job_id]?.number} ${all.jobs[x.job_id]?.title}` : '', TIME_STATE[x.state], x.note]))
  const sums = () => csv(`Payroll summary ${from} to ${to}`, ['Name', 'Hours', 'Approved hours', 'Rate', 'Pay', 'Bonuses with wages', 'Unpaid expenses', 'Total', 'Bonuses paid separately'], rows.map((r) => [r.s.name, Math.round(r.hours * 100) / 100, Math.round(r.agreed * 100) / 100, r.rate / 100, r.pay / 100, r.bonus / 100, r.costs / 100, (r.pay + r.bonus + r.costs) / 100, r.apart / 100]))
  return (
    <Sheet
      wide
      loses={false}
      title="Payroll export"
      foot={
        <>
          <Btn disabled={!times.length} onClick={each}>Export all entries</Btn>
          <Btn as="lead" disabled={!rows.length} onClick={sums}><Download size={16} />Export summary</Btn>
        </>
      }
    >
      <Seg label="Period" value={which} set={setWhich} options={[['last-week', 'Last week'], ['week', 'This week'], ['last-month', 'Last month'], ['month', 'This month'], ['own', 'Custom']]} />
      {which === 'own' && (
        <div className="cp-two half">
          <Text label="From" type="date" value={own.from} set={(v) => v && setOwn({ ...own, from: v })} />
          <Text label="To" type="date" value={own.to} set={(v) => v && setOwn({ ...own, to: v })} />
        </div>
      )}
      <p className="cp-2">{between(from, to)}</p>
      <Card className="none">
        <div className="cp-table-wrap">
          <table className="cp-table">
            <thead><tr><th>Name</th><th className="n">Hours</th><th className="n">Pay</th><th className="n">Bonuses</th><th className="n">Expenses</th><th className="n">Total</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.s.id}>
                  <th>{r.s.name}</th>
                  <td className="n">{tidy(r.hours)}{r.agreed < r.hours - 0.001 && <span className="cp-3 cp-sm"> ({tidy(r.hours - r.agreed)} not approved)</span>}</td>
                  <td className="n">{r.rate ? pounds(r.pay) : <span className="cp-3">No rate set</span>}</td>
                  <td className="n">{r.bonus ? pounds(r.bonus) : ''}{r.apart > 0 && <span className="cp-3 cp-sm" style={{ display: 'block' }}>{pounds(r.apart)} separately</span>}</td>
                  <td className="n">{r.costs ? pounds(r.costs) : ''}</td>
                  <td className="n"><b>{pounds(r.pay + r.bonus + r.costs)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty title="No time recorded in this period" />}
      </Card>
      <p className="cp-hint">Gross pay is recorded hours multiplied by the hourly rate on each employee’s profile. {rows.some((r) => r.apart) && 'Bonuses marked “separately” are paid by bank transfer, cash or voucher and are not in the total. '}This summary is for reference and is not a payslip.</p>
    </Sheet>
  )
}
