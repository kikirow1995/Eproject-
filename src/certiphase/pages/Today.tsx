// The dashboard for somebody who works here: clocking in and out, what is on today, and how they are doing.

import { CalendarDays, CalendarOff, Camera, CheckCheck, ChevronRight, CircleAlert, ClipboardCheck, Clock, FileText, Gauge, IdCard, ListTodo, LogOut, NotebookPen, Package, ReceiptText, Replace, Stethoscope } from 'lucide-react'
import { useMemo } from 'react'
import { balanceOf, clockOn, useOn, usual } from '../data/acts'
import { listOf, useChoices, useCp, useMe, useRow, useRows } from '../data/store'
import { shortFor } from '../model/buying'
import { handedOf } from '../model/handed'
import { dayHours, expected, weekFor } from '../model/hours'
import { called, goesAhead, inOneLine, inTurn, isLive, placeOf } from '../model/jobs'
import { days as inDays, holidayLeft, needsFitNote } from '../model/leave'
import { pounds } from '../model/money'
import { TIME_KIND } from '../model/choices'
import type { Job, Post, Visit } from '../model/types'
import { addDays, between, brief, dayOf, daysBetween, isOn, long, monday, near, running, saying, span, timeOf, timesSaid, today, weekOf } from '../model/when'
import { toSignOff } from '../model/todos'
import { dueOf } from '../model/whereabouts'
import { BonusTrack, iconOf, scoreOf, Stars, toGo, useDoing } from '../ui/bonusbits'
import { Btn, Card, cls, Empty, firstName, Head, Item, Name, Pill, useNow, useSome } from '../ui/kit'
import { useClientOf, VisitRow, Ways } from '../ui/jobbits'
import { go, open } from '../ui/nav'
import { OnPhoneOnce } from '../ui/OnPhone'
import { haveRead } from '../ui/reading'
import { AddNote, AskLeave, ClockOff, ClockOnTo, KitSheet, leftOver, openWrap, PhotosFor, ReceiptForm } from './later'
import { DailyMeasures, Marks } from './Measures'
import { FeedbackCard } from './Feedback'
import { MyTasks, Needed, TurnSheet } from './Tasks'

export function Today() {
  const me = useMe()
  const visits = useRows('visits')
  const jobs = useCp((s) => s.all.jobs)
  const now = useNow()
  const on = useOn()
  const day = today()
  const mine = useMemo(() => visits.filter((v) => v.staff.includes(me.id)).sort((a, b) => (a.starts < b.starts ? -1 : 1)), [visits, me.id])
  const onDay = (d: string) => mine.filter((v) => isOn(v, d))
  const todays = onDay(day)
  const next = mine.find((v) => dayOf(v.starts) > day && goesAhead(v, jobs))
  const nowISO = new Date(now).toISOString()
  return (
    <div className="cp-page">
      <Head title="Dashboard" under={long(day)}>
        <Btn onClick={() => open(<AskLeave />)}>
          <CalendarOff size={16} />
          Request leave
        </Btn>
      </Head>
      <Clocking />
      {!on && (
        <div className="cp-quick">
          <Btn onClick={() => open(<PhotosFor />)}><Camera size={16} />Add photos</Btn>
          <Btn onClick={() => open(<ReceiptForm />)}><ReceiptText size={16} />Add receipt</Btn>
        </div>
      )}
      <div className="cp-cols">
        <div className="cp-col">
          <Reminders />
          <DailyMeasures />
          <MyTasks always />
          <Card className="none" title="Today’s schedule" more={<Btn small as="plain" onClick={() => go('calendar')}>Open calendar<ChevronRight size={15} /></Btn>}>
            {todays.length ? (
              <div className="cp-list">
                {todays.map((v) => (
                  <VisitRow key={v.id} v={v} day={day} now={nowISO} press={() => go(v.job_id ? 'job' : 'calendar', v.job_id ? { id: v.job_id } : { day })} />
                ))}
              </div>
            ) : (
              <Empty icon={<CalendarDays />} title="No visits scheduled today">
                {next ? `Your next visit is ${saying(dayOf(next.starts))}.` : 'Visits scheduled for you will be shown here.'}
              </Empty>
            )}
          </Card>
          {next && (
            <Card className="none" title={daysBetween(day, dayOf(next.starts)) === 1 ? 'Tomorrow' : `Next: ${near(dayOf(next.starts))}`} more={<span className="cp-3 cp-sm">{long(dayOf(next.starts))}</span>}>
              <div className="cp-list">
                {onDay(dayOf(next.starts)).filter((v) => goesAhead(v, jobs)).map((v) => (
                  <VisitRow key={v.id} v={v} day={dayOf(next.starts)} press={() => go(v.job_id ? 'job' : 'calendar', v.job_id ? { id: v.job_id } : { day: dayOf(v.starts) })} />
                ))}
              </div>
            </Card>
          )}
        </div>
        <div className="cp-col">
          <BonusCard />
          <Notices />
          <WeekCard />
          <FeedbackCard />
          <OnPhoneOnce />
        </div>
      </div>
    </div>
  )
}

/** Clocking in and out, and what there is to do with the job they are on. */
function Clocking() {
  const me = useMe()
  const on = useOn()
  const now = useNow(1000)
  const job = useRow('jobs', on?.job_id)
  const all = useCp((s) => s.all)
  const day = today()
  const minute = Math.floor(now / 60000)
  const visits = useMemo(() => {
    const been = new Set(listOf(all, 'times').filter((t) => t.staff_id === me.id && t.ends && dayOf(t.ends) === day).map((t) => t.job_id))
    // one that they have been to and whose time is up comes after what there still is to do today
    const over = (v: Visit) => Number(been.has(v.job_id) && Date.parse(v.ends) < minute * 60000)
    return listOf(all, 'visits').filter((x) => x.staff.includes(me.id) && x.job_id && isOn(x, day)).sort((a, b) => over(a) - over(b) || (a.starts < b.starts ? -1 : 1))
  }, [all, day, minute, me.id])
  const jobs = [...new Set(visits.map((v) => all.jobs[v.job_id!]))].filter((j): j is Job => !!j && isLive(j))
  const next = jobs[0]
  const shown = on ? job : next
  const c = useClientOf(shown)
  const first = visits.find((v) => v.job_id === next?.id)
  const others = (other = false) => {
    if (leftOver()) return
    const today_ = jobs.filter((j) => j.id !== on?.job_id)
    const rest = listOf(all, 'jobs').filter((j) => isLive(j) && j.staff.includes(me.id) && j.id !== on?.job_id && !jobs.includes(j)).sort(inTurn(listOf(all, 'visits')))
    open(<ClockOnTo jobs={today_} rest={rest} instead={!!on} other={other} />)
  }
  const under = shown && [c?.name, inOneLine(placeOf(shown, c))].filter(Boolean).join(' · ')
  return (
    <section className={cls('cp-card cp-clock', on && 'on')} aria-label="Time clock">
      <div style={{ minWidth: 0 }}>
        <div className="cp-clock-state">
          {on ? <><span className="cp-live" />Clocked in at {timeOf(on.starts)}{dayOf(on.starts) !== day && `, ${saying(dayOf(on.starts))}`}</> : <><Clock size={16} />Not clocked in</>}
        </div>
        {on && <div className="cp-clock-time" role="timer">{running(now - Date.parse(on.starts))}</div>}
        {shown ? (
          <>
            <button type="button" className="cp-clock-job" onClick={() => go('job', { id: shown.id })}>{called(shown, c)}</button>
            <p className="cp-2">
              {!on && first && !first.all_day && <span className="cp-b cp-num">{timesSaid(first, day)} · </span>}
              {under}
            </p>
          </>
        ) : (
          <div className="cp-clock-job">{on ? TIME_KIND[on.kind] : 'No jobs scheduled for the rest of today'}</div>
        )}
      </div>
      <div className="cp-clock-acts">
        {on ? (
          <>
            {job && <Btn as="lead" big className="full" onClick={() => openWrap(job, 'finished')}><CheckCheck size={16} />Complete job</Btn>}
            {job && <Btn onClick={() => open(<PhotosFor job={job} />)}><Camera size={16} />Add photos</Btn>}
            {job && <Btn onClick={() => open(<ReceiptForm job={job.id} />)}><ReceiptText size={16} />Add receipt</Btn>}
            {job && <Btn onClick={() => open(<AddNote job={job.id} />)}><NotebookPen size={16} />Add note</Btn>}
            {!job && <Btn as="lead" big className="full" onClick={() => open(<ClockOff />)}><LogOut size={16} />Clock out</Btn>}
            <Btn onClick={() => others()}><Replace size={16} />Switch job</Btn>
            {job ? <Btn className="full" onClick={() => open(<ClockOff />)}><LogOut size={16} />Clock out</Btn> : <Btn onClick={() => open(<ReceiptForm />)}><ReceiptText size={16} />Add receipt</Btn>}
          </>
        ) : (
          <>
            <Btn as="lead" big className="full" onClick={() => (next ? clockOn(next.id) : others())}><Clock size={16} />Clock in</Btn>
            {next && <Ways job={next} />}
            <Btn onClick={() => others(true)} className={next ? undefined : 'full'}><Replace size={16} />Other activity</Btn>
          </>
        )}
      </div>
    </section>
  )
}

/** Things that want doing, that only they can do. */
function Reminders() {
  const me = useMe()
  const all = useCp((s) => s.all)
  const choices = useChoices()
  const day = today()
  const list: { key: string; icon: typeof FileText; words: string; under: string; act: () => void }[] = []
  const times = listOf(all, 'times')
  const last = addDays(monday(day), -7)
  const unsent = [...new Set(times.filter((t) => t.staff_id === me.id && t.ends && t.state === 'open' && dayOf(t.starts) < monday(day)).map((t) => monday(dayOf(t.starts))))].sort()
  if (unsent.includes(last)) list.push({ key: 'week', icon: ClipboardCheck, words: 'Submit last week’s timesheet', under: `${span(weekFor(times, me.id, last).hours)} recorded`, act: () => go('times', { day: last }) })
  const older = unsent.filter((d) => d < last)
  if (older.length) list.push({ key: 'weeks', icon: ClipboardCheck, words: older.length === 1 ? 'An earlier timesheet has not been submitted' : `${older.length} earlier timesheets have not been submitted`, under: `${older.length > 1 ? 'The first is for ' : ''}${between(older[0], addDays(older[0], 6))}`, act: () => go('times', { day: older[0] }) })
  for (const t of times) if (t.state === 'queried') list.push({ key: t.id, icon: CircleAlert, words: `Query on your timesheet for ${saying(dayOf(t.starts))}`, under: t.query, act: () => go('times', { day: dayOf(t.starts) }) })
  for (const l of listOf(all, 'leave')) if (l.staff_id === me.id && needsFitNote(l) && daysBetween(l.to_on, day) < 28) list.push({ key: l.id, icon: Stethoscope, words: 'Fit note required', under: `Sickness of more than seven days from ${brief(l.from_on)}`, act: () => go('leave') })
  for (const q of listOf(all, 'quals')) if (q.staff_id === me.id && q.until_on && daysBetween(day, q.until_on) <= 42) list.push({ key: q.id, icon: IdCard, words: `${q.name} ${q.until_on < day ? 'has expired' : 'expires soon'}`, under: q.until_on < day ? `Expired on ${brief(q.until_on)}` : q.until_on === day ? 'Expires today' : `${inDays(daysBetween(day, q.until_on))} remaining`, act: () => go('me', { tab: 'cards' }) })
  for (const { kit: k, name, on } of dueOf(listOf(all, 'kit'), me.id, day)) list.push({ key: k.id + name, icon: Gauge, words: `${name} ${on < day ? 'overdue' : 'due'}: ${k.name}`, under: [k.ident, `${on < day ? 'Was due' : 'Due'} ${saying(on)}${on < day && k.kind === 'tester' ? '. Have it calibrated before you test with it.' : ''}`].filter(Boolean).join(' · '), act: () => (go('kit'), open(<KitSheet id={k.id} />)) })
  for (const x of shortFor(all, new Date().toISOString(), choices, me.id)) {
    list.push({ key: `buy ${x.job.id}`, icon: Package, words: `${x.list.length === 1 ? '1 material' : `${x.list.length} materials`} still required for ${saying(x.by!)}’s visit`, under: [x.job.number, x.list.slice(0, 2).map((m) => m.name).join(', ') + (x.list.length > 2 ? ` and ${x.list.length - 2} more` : '')].join(' · '), act: () => go('materials') })
  }
  const seen = new Set(listOf(all, 'seen').filter((s) => s.staff_id === me.id).map((s) => s.what))
  for (const f of listOf(all, 'files')) if (f.must_read && !f.job_id && !seen.has(f.id)) list.push({ key: f.id, icon: FileText, words: `Read and acknowledge: ${f.name.replace(/\.\w+$/, '')}`, under: 'Company document', act: () => go('me', { tab: 'papers' }) })
  // from those below them, and whoever they have shared a task with
  const tasks = toSignOff(all, me.id, day)
  if (tasks.length) list.unshift({ key: 'tasks', icon: ListTodo, words: `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} to sign off`, under: `${tasks[0].todo.title}${tasks.length === 1 ? `, ${firstName(all.staff[tasks[0].who])}` : ` and ${tasks.length - 1} more`}`, act: () => (tasks.length === 1 ? open(<TurnSheet todo={tasks[0].todo.id} who={tasks[0].who} due={tasks[0].due} />) : go('tasks')) })
  if (handedOf(all, me.id).state === 'waiting') list.unshift({ key: 'handed', icon: ClipboardCheck, words: 'Check and sign your equipment list', under: 'Everything that you have been given', act: () => go('kit') })
  const [shown, more] = useSome(list, 5)
  if (!list.length) return null
  return (
    <Card className="none" title="Requires attention" more={<span className="cp-count">{list.length}</span>}>
      <div className="cp-list">
        {shown.map((x) => (
          <Item key={x.key} press={x.act}>
            <x.icon size={16} />
            <span className="cp-grow">
              <span className="cp-b">{x.words}</span>
              <span className="cp-2 cp-sm" style={{ display: 'block' }}>{x.under}</span>
            </span>
          </Item>
        ))}
      </div>
      {more}
    </Card>
  )
}

/** How they are doing at their bonus. The creator has one as well, for any that they have set themselves. */
export function BonusCard() {
  const me = useMe()
  const doing = useDoing(me.id)
  const reviews = useRows('reviews')
  const best = doing[0]
  const praise = useMemo(() => [...reviews].filter((r) => r.stars === 5 && r.text).sort((a, b) => (a.on_day < b.on_day ? 1 : -1))[0], [reviews])
  if (!best) return null
  // the ones for every day have a card of their own
  const once = best.all.filter((s) => !s.days)
  const sum = doing.reduce((n, d) => n + d.result.pence, 0)
  return (
    <Card title={me.boss ? 'Your bonus targets' : 'Bonus'} more={<Btn small as="plain" onClick={() => go('bonus')}>View details<ChevronRight size={15} /></Btn>}>
      <div className="cp-row far" style={{ alignItems: 'flex-end', marginBottom: 16 }}>
        <div>
          <div className="cp-big">{pounds(sum)}</div>
          <div className="cp-2 cp-sm" style={{ marginTop: 2 }}>earned to date</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="cp-b">{scoreOf(best.bonus, best.result)}</div>
          <div className="cp-2 cp-sm">{toGo(best)}</div>
        </div>
      </div>
      <BonusTrack b={best.bonus} steps={best.steps} value={best.result.value} all={best.all} />
      {once.length > 0 && <Marks b={best.bonus} who={me.id} p={best.period} all={once} />}
      <Needed tasks={best.result.held?.tasks} />
      {doing.length > 1 && (
        <div className="cp-list" style={{ marginTop: 16 }}>
          {doing.slice(1).map((d) => {
            const Icon = iconOf(d.bonus)
            return (
              <Item key={d.bonus.id} press={() => go('bonus')} go={false}>
                <Icon size={16} />
                <span className="cp-grow">
                  <span className="cp-b">{d.bonus.name}</span>
                  <span className="cp-2 cp-sm" style={{ display: 'block' }}>{toGo(d)}</span>
                </span>
                <span className="cp-b cp-num">{pounds(d.result.pence)}</span>
              </Item>
            )
          })}
        </div>
      )}
      {praise && (
        <blockquote className="cp-quote">
          <Stars n={praise.stars} size={14} />
          <p>{praise.text}</p>
          <cite>{praise.who}</cite>
        </blockquote>
      )}
    </Card>
  )
}

function Notices() {
  const posts = useRows('posts')
  const seen = useRows('seen')
  const me = useMe()
  // whatever they have been asked to read is here until they have, however many there have been since
  const list = useMemo(() => {
    const read = new Set(seen.filter((s) => s.staff_id === me.id).map((s) => s.what))
    const wanted = (p: Post) => Number(p.must_read && !read.has(p.id))
    return [...posts].sort((a, b) => wanted(b) - wanted(a) || Number(b.pinned) - Number(a.pinned) || (a.created_at < b.created_at ? 1 : -1)).slice(0, Math.max(2, posts.filter(wanted).length))
  }, [posts, seen, me.id])
  if (!list.length) return null
  return (
    <Card title="Announcements" more={<Btn small as="plain" onClick={() => go('board')}>View all<ChevronRight size={15} /></Btn>}>
      <div className="cp-col">
        {list.map((p) => {
          const read = seen.some((s) => s.what === p.id && s.staff_id === me.id)
          return (
            <div key={p.id}>
              <div className="cp-row far">
                <span className="cp-b">{p.title}</span>
                {p.pinned && <Pill>Pinned</Pill>}
              </div>
              <p className="cp-2 cp-sm" style={{ marginTop: 2 }}>{p.text}</p>
              <div className="cp-3 cp-xs" style={{ marginTop: 4 }}>
                <Name who={p.by_id} />, {saying(dayOf(p.created_at))}
              </div>
              {p.must_read && !read && (
                <Btn small style={{ marginTop: 10 }} onClick={() => haveRead(p.id)}>
                  Mark as read
                </Btn>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/** The week so far, a day at a time, and what is left of the holidays. */
function WeekCard() {
  const me = useMe()
  const times = useRows('times')
  const p = useRow('people', me.id)
  const now = useNow()
  const w = weekFor(times, me.id, today(), now)
  const u = usual()
  const full = p ? dayHours(p) : 8
  useCp((s) => s.all.leave)
  const b = balanceOf(me.id)
  const most = Math.max(full, ...w.days.map((d) => d.hours))
  return (
    <Card title="Hours this week" more={<Btn small as="plain" onClick={() => go('times')}>Open timesheet<ChevronRight size={15} /></Btn>}>
      <div className="cp-row far" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="cp-big">{span(w.hours)}</div>
          {!!(p ? expected(p) : 40) && <div className="cp-2 cp-sm" style={{ marginTop: 2 }}>of {span(p ? expected(p) : 40)}</div>}
        </div>
        <div className="cp-week" aria-hidden="true">
          {weekOf(today()).map((d, i) => (
            <span key={d} className={cls(d === today() && 'now', !u.days.includes(i + 1) && !w.days[i].hours && 'off')} title={`${near(d)}: ${span(w.days[i].hours)}`}>
              <i style={{ height: `${(w.days[i].hours / most) * 100}%` }} />
              <b>{'MTWTFSS'[i]}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="cp-row far" style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
        <div className="cp-row">
          <CalendarOff size={16} className="cp-3" />
          <div>
            <div className="cp-b">{holidayLeft(b.left)}</div>
            {b.asked > 0 && <div className="cp-2 cp-sm">{inDays(b.asked)} awaiting approval</div>}
          </div>
        </div>
        <Btn small as="plain" onClick={() => go('leave')}>View leave<ChevronRight size={15} /></Btn>
      </div>
    </Card>
  )
}
