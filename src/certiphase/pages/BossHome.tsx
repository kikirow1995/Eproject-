// The creator's dashboard: how the month is going, where everybody is today, what needs a decision, and what has happened.

import { Award, CalendarClock, CalendarOff, CalendarPlus, Camera, CheckCheck, ChevronRight, CircleCheck, ClipboardCheck, Clock, FilePlus, FileText, FileWarning, GraduationCap, Inbox, ListChecks, ListTodo, type LucideIcon, MessageSquareText, NotebookPen, Package, Plus, PoundSterling, ReceiptText, RotateCcw, TrendingDown, TrendingUp, Truck, UserPlus, Wallet, Zap } from 'lucide-react'
import { type CSSProperties, type ReactNode, Suspense, useMemo } from 'react'
import { decideLeave, wayOf } from '../data/acts'
import { listOf, theHost, useChoices, useCp, useFull, useHas, useHourly, useLatest, useMe, useNewest, useRows, useTeam } from '../data/store'
import { isOwn } from '../model/bonus'
import { spanOf, waitingFor } from '../model/checks'
import { handedOf } from '../model/handed'
import { called, clientOf, isLive } from '../model/jobs'
import { nextWork, shortFor } from '../model/buying'
import { isToInvoice, standingOf, toInvoice } from '../model/charge'
import { lateSaid } from '../model/invoice'
import { toRenew } from '../model/renewals'
import { measure } from '../model/measure'
import { owedBonuses } from '../model/owed'
import { pounds, poundsShort } from '../model/money'
import { overdue, toSignOff } from '../model/todos'
import type { Day, ID, Staff, Visit } from '../model/types'
import { addMonths, ago, between, brief, dayOf, daysBetween, firstOf, long, minutes, monday, month, monthShort, saying, timeOf, today } from '../model/when'
import { comingUp, dayFor, happened, nobodyAt, whereIs } from '../model/whereabouts'
import { Tag } from '../ui/brand'
import { useDoing, BonusTrack, scoreOf, toGo } from '../ui/bonusbits'
import { Btn, Card, cls, colourOf, Empty, Face, firstName, Head, Name, Note, useDay, useNow, useSome } from '../ui/kit'
import { Income } from '../ui/income'
import { useLinked } from '../ui/linked'
import { go, open, say } from '../ui/nav'
import { useOverdue } from '../ui/owing'
import { RenewalRow, useRenewals } from '../ui/renewals'
import { accept, isAsking, RequestSheet, suitName, useRequested } from '../ui/requested'
import { useTraining } from '../ui/training'
import { AddPerson, BookIn, KitSheet, LeaveSheet, MessageSheet, NewDocument, NewJob, StuckSheet } from './later'
import { DailyMeasures, MeasureSheet } from './Measures'
import { BonusCard } from './Today'
import { MyTasks, TodoSheet, TurnSheet } from './Tasks'

export function BossHome() {
  const staff = useRows('staff')
  const team = useMemo(() => staff.filter((s) => s.active).sort((a, b) => Number(a.boss) - Number(b.boss) || a.name.localeCompare(b.name)), [staff])
  const hands = team.filter((s) => !s.boss)
  const Cost = theHost().ai?.Spent
  const [full, newest, hourly, latest] = [useFull(), useNewest(), useHourly(), useLatest()]
  const [tasks, quotes] = [useHas('own_tasks'), useHas('quotes')]
  // how far it has been brought up to date is known once it has answered
  const heard = useCp((s) => !!s.heard)
  const wants = !heard ? '' : !full ? 'The job archive, customer payments, linked clients and bonus measures need' : !newest ? 'Tasks and signed equipment lists need' : !hourly ? 'Jobs charged at an hourly rate plus materials need' : !latest ? 'Pay rates that start on a chosen day, private client notes and VAT on expenses need' : !tasks || !quotes ? 'Private tasks, who reports to whom, and quotes made here need' : ''
  return (
    <div className="cp-page">
      <Head title="Dashboard" under={long(today())}>
        <Btn onClick={() => open(<BookIn />)}>
          <CalendarPlus size={16} />
          Schedule
        </Btn>
        <Btn onClick={() => open(<NewDocument />)}>
          <FileText size={16} />
          <span className="cp-wide-only">New document</span><span className="cp-phone-only">Document</span>
        </Btn>
        <Btn onClick={() => open(<NewJob />)} as="lead">
          <Plus size={16} />
          New job
        </Btn>
      </Head>
      {wants && <Note as="info"><b className="cp-b">Account update required</b><div>{wants} one update to your account system. In GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and select “Run workflow”. Existing data is not changed.</div></Note>}
      <Month />
      {!hands.length && (
        <Card>
          <Empty icon={<UserPlus />} title="Add your employees" more={<Btn as="lead" onClick={() => open(<AddPerson />)}>Add employee</Btn>}>
            Each employee has their own sign-in, with access to their jobs, calendar, timesheets, leave and bonus. There is no charge for employee accounts.
          </Empty>
        </Card>
      )}
      <div className="cp-cols">
        <div className="cp-col">
          <MyTasks always />
          <DailyMeasures />
          <TodayBoard team={team} />
          <Waiting />
          <Renewals />
        </div>
        <div className="cp-col">
          <BonusCard />
          <TeamBonus />
          {Cost && (
            <Suspense fallback={null}>
              <Cost />
            </Suspense>
          )}
          <Card title="Recent activity">
            <Feed />
          </Card>
        </div>
      </div>
    </div>
  )
}

interface Thing {
  key: string
  icon: LucideIcon
  words: ReactNode
  under?: ReactNode
  act: () => void
  more?: ReactNode
  look?: string
}
function Waiting() {
  const me = useMe().id
  const all = useCp((s) => s.all)
  const choices = useChoices()
  const day = today()
  const requested = useRequested()
  const stuck = useLinked()?.stuck
  const lessons = useTraining().waits
  const unpaid = useOverdue()
  const list = useMemo(() => {
    const out: Thing[] = []
    const jobs = listOf(all, 'jobs')
    const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`
    for (const r of requested.filter(isAsking)) {
      const days = r.days.filter((s) => s.day >= day)
      out.push({
        key: r.id, icon: Inbox, look: r.priority ? 'var(--bad)' : undefined, words: `${r.moving ? 'Reschedule request' : 'Customer request'}: ${r.title}`, under: [r.priority && 'Priority', r.who, days.slice(0, 2).map(suitName).join(' or ') + (days.length > 2 ? ` and ${days.length - 2} more` : '')].filter(Boolean).join(' · '), act: () => open(<RequestSheet id={r.id} />),
        more: days.length > 0 && <Btn small onClick={() => void accept(r, days[0])}>Accept {brief(days[0].day)}</Btn>,
      })
    }
    for (const k of listOf(all, 'kit')) if (k.fault && !k.retired) out.push({ key: k.id, icon: Truck, look: 'var(--bad)', words: `${k.name}: ${k.fault}`, under: k.fault_by ? `Fault reported by ${firstName(all.staff[k.fault_by])}` : 'Fault reported', act: () => open(<KitSheet id={k.id} />) })
    for (const l of listOf(all, 'leave').filter((x) => x.state === 'asked')) {
      // approved from here only where nothing has to be weighed up first
      const { visits, off, over } = wayOf(l)
      const way = [visits.length && n(visits.length, 'visit booked', 'visits booked'), off.length && `${off.length} already on leave`, over && 'exceeds allowance'].filter(Boolean).join(', ')
      const see = () => open(<LeaveSheet id={l.id} />)
      out.push({
        key: l.id, icon: CalendarOff, words: `Leave request: ${all.staff[l.staff_id]?.name ?? 'Former employee'}`, under: [between(l.from_on, l.to_on), way, l.note].filter(Boolean).join(' · '), act: see,
        more: way ? <Btn small onClick={see}>Review</Btn> : <Btn small onClick={() => say('Leave approved. The employee has been notified.', { name: 'Undo', act: decideLeave(l, true) })}>Approve</Btn>,
      })
    }
    // somebody has left, and is still booked for something: a customer would wait in for nobody
    const alone = nobodyAt(all, new Date().toISOString())
    if (alone.length) {
      const gone = [...new Set(alone.flatMap((v) => v.staff))].map((s) => (all.staff[s] ? firstName(all.staff[s]) : 'Former employee'))
      out.push({ key: 'alone', icon: CalendarOff, look: 'var(--bad)', words: `${n(alone.length, 'scheduled visit has', 'scheduled visits have')} nobody to attend`, under: `Booked for ${gone.join(', ')}, who no longer ${gone.length === 1 ? 'has' : 'have'} access`, act: () => go('calendar', { tab: 'day', day: dayOf(alone[0].starts) < day ? day : dayOf(alone[0].starts) }) })
    }
    if (unpaid.length) {
      const x = unpaid[0]
      const [who, one] = [clientOf(all.jobs[x.job], all.clients)?.name, unpaid.length === 1]
      out.push({
        key: 'unpaid', icon: PoundSterling, look: 'var(--bad)', words: one ? `Invoice ${x.number} is ${lateSaid(x.late)}` : `${unpaid.length} invoices are overdue`,
        under: [pounds(unpaid.reduce((s, i) => s + i.left, 0)), one ? who : `${who ?? x.number}, ${x.late} ${x.late === 1 ? 'day' : 'days'}`, one && x.reminded && `Reminded ${saying(x.reminded)}`].filter(Boolean).join(' · '),
        act: () => (one ? go('job', { id: x.job, tab: 'money' }) : go('jobs', { tab: 'owed' })),
        more: one && x.reminded !== day && <Btn small onClick={() => open(<MessageSheet job={x.job} as="remind" charge={x.charge} />)}>Remind</Btn>,
      })
    }
    // somebody is there by the next day of work, and there is still something to get for it
    const short_ = shortFor(all, new Date().toISOString(), choices)
    if (short_.length) {
      const [x, count] = [short_[0], short_.reduce((s, j) => s + j.list.length, 0)]
      out.push({ key: 'buy', icon: Package, look: x.by! <= day ? 'var(--bad)' : undefined, words: `${n(count, 'material is', 'materials are')} still required for ${short_.length === 1 ? `${saying(x.by!)}’s visit` : `${short_.length} visits by ${saying(nextWork(day, choices))}`}`, under: short_.slice(0, 2).map((j) => `${j.job.number} ${called(j.job, clientOf(j.job, all.clients))}`).join(', '), act: () => go('materials') })
    }
    const fresh = jobs.filter((j) => j.status === 'new')
    if (fresh.length) out.push({ key: 'new', icon: CalendarPlus, words: `${n(fresh.length, 'unscheduled job', 'unscheduled jobs')}`, under: fresh.some((j) => j.urgent) ? `Urgent: ${fresh.find((j) => j.urgent)!.title}` : fresh.slice(0, 2).map((j) => j.title).join(', '), look: fresh.some((j) => j.urgent) ? 'var(--bad)' : undefined, act: () => go('calendar', { id: 'waiting' }) })
    const back = jobs.filter((j) => j.status === 'unfinished')
    if (back.length) out.push({ key: 'back', icon: RotateCcw, look: 'var(--bad)', words: `${n(back.length, 'job needs', 'jobs need')} a return visit`, under: back.map((j) => j.number).slice(0, 3).join(', '), act: () => go('jobs', { tab: 'unfinished' }) })
    const sent = new Map<string, ID>()
    for (const t of listOf(all, 'times')) if (t.state === 'sent') sent.set(`${t.staff_id} ${monday(dayOf(t.starts))}`, t.staff_id)
    if (sent.size) out.push({ key: 'times', icon: Clock, words: `${n(sent.size, 'timesheet', 'timesheets')} awaiting approval`, under: [...new Set(sent.values())].map((id) => firstName(all.staff[id])).join(', '), act: () => go('times', { day: [...sent.keys()][0].split(' ')[1] }) })
    const marks = waitingFor(all)
    if (marks.length)
      out.push({
        key: 'marks', icon: ListChecks, words: `${n(marks.length, 'measure', 'measures')} to sign off`, under: `${marks[0].s.check.name}${marks.length === 1 ? `, ${firstName(all.staff[marks[0].who])}` : ` and ${marks.length - 1} more`}`,
        act: () => (marks.length === 1 ? open(<MeasureSheet bonus={marks[0].b.id} check={marks[0].s.check.id} who={marks[0].who} p={spanOf(marks[0].b, marks[0].s.check.id, marks[0].from)} />) : go('bonus', { tab: 'now' })),
      })
    const tasks = toSignOff(all, me, day)
    if (tasks.length) out.push({ key: 'tasks', icon: ListTodo, words: `${n(tasks.length, 'task', 'tasks')} to sign off`, under: `${tasks[0].todo.title}${tasks.length === 1 ? `, ${firstName(all.staff[tasks[0].who])}` : ` and ${tasks.length - 1} more`}`, act: () => (tasks.length === 1 ? open(<TurnSheet todo={tasks[0].todo.id} who={tasks[0].who} due={tasks[0].due} />) : go('tasks')) })
    // the creator's own are in a list of their own
    const late = overdue(all, me, day).filter((t) => t.who !== me)
    if (late.length) out.push({ key: 'late', icon: ListTodo, look: 'var(--bad)', words: `${n(late.length, 'task is', 'tasks are')} overdue`, under: `${late[0].todo.title}, ${firstName(all.staff[late[0].who])}${late.length > 1 ? ` and ${late.length - 1} more` : ''}`, act: () => (late.length === 1 ? open(<TodoSheet id={late[0].todo.id} />) : go('tasks')) })
    const lists = listOf(all, 'staff').filter((s) => s.active).map((s) => ({ s, is: handedOf(all, s.id) }))
    for (const { s, is } of lists) if (is.state === 'query') out.push({ key: is.now!.id, icon: ClipboardCheck, look: 'var(--bad)', words: `${firstName(s)} has a query about their equipment list`, under: is.now!.query, act: () => go('person', { id: s.id, tab: 'kit' }) })
    const unsigned = lists.filter((x) => x.is.state === 'waiting')
    if (unsigned.length) out.push({ key: 'unsigned', icon: ClipboardCheck, words: `${n(unsigned.length, 'equipment list', 'equipment lists')} awaiting signature`, under: unsigned.map((x) => firstName(x.s)).join(', '), act: () => (unsigned.length === 1 ? go('person', { id: unsigned[0].s.id, tab: 'kit' }) : go('kit', { tab: 'lists' })) })
    const said = listOf(all, 'alerts').filter((a) => a.kind === 'feedback' && !a.read_at).sort((a, b) => (a.at < b.at ? 1 : -1))
    if (said.length) out.push({ key: 'feedback', icon: MessageSquareText, words: `${n(said.length, 'new item', 'new items')} of app feedback`, under: said[0].title, act: () => go('feedback') })
    // every period that was earned and not awarded, and not only the last: one that was missed is not gone
    const due = owedBonuses(all, day).filter((x) => x.r.pence)
    const periods = [...new Set(due.map((x) => x.p.name))]
    if (due.length) out.push({ key: 'bonus', icon: Award, words: `Bonus payouts for ${periods.length === 1 ? periods[0] : `${periods.length} periods`} to approve`, under: `${pounds(due.reduce((s, x) => s + x.r.pence, 0))} in total`, act: () => go('bonus', { tab: 'give' }) })
    const done = jobs.filter((j) => j.status === 'finished')
    if (done.length) {
      const worth = done.reduce((s, j) => s + toInvoice(all, j.id), 0)
      out.push({ key: 'done', icon: CheckCheck, words: `${n(done.length, 'completed job', 'completed jobs')} to review${done.some((j) => isToInvoice(all, j.id)) ? ' and invoice' : ''}`, under: worth ? `${pounds(worth)} to invoice` : undefined, act: () => go('jobs', { tab: 'finished' }) })
    }
    // charged by the hour and going on: what has been done on it so far can be invoiced once nobody is there
    for (const j of jobs) {
      const is = isLive(j) ? standingOf(all, j.id) : undefined
      if (is && is.due.net > 0 && !is.running.length) out.push({ key: `charge ${j.id}`, icon: ReceiptText, words: `${pounds(is.due.total)} to charge on ${j.number}`, under: [called(j, clientOf(j, all.clients)), clientOf(j, all.clients)?.name].filter(Boolean).join(', '), act: () => go('job', { id: j.id, tab: 'money' }) })
    }
    // one with no document to it is only listed with the rest: there may be any number of those from before, and nothing is wrong with them
    const apart = stuck?.filter((x) => x.why !== 'bare') ?? []
    if (apart.length) out.push({ key: 'apart', icon: FileWarning, words: `${n(apart.length, 'certificate', 'certificates')} could not be copied ${apart.every((x) => x.there) ? 'from EProject' : apart.some((x) => x.there) ? 'between the two apps' : 'to EProject'}`, under: apart.slice(0, 2).map((x) => x.name).join(' · ') + (apart.length > 2 ? ` and ${apart.length - 2} more` : ''), act: () => open(<StuckSheet />) })
    const costs = listOf(all, 'costs').filter((c) => c.state === 'asked')
    if (costs.length) out.push({ key: 'costs', icon: Wallet, words: `${n(costs.length, 'expense claim', 'expense claims')} awaiting approval`, under: pounds(costs.reduce((s, c) => s + Number(c.pence), 0)), act: () => go('costs') })
    const bills = listOf(all, 'bills').filter((b) => b.state === 'new')
    if (bills.length) out.push({ key: 'bills', icon: ReceiptText, words: `${n(bills.length, 'supplier invoice', 'supplier invoices')} to check`, under: pounds(bills.reduce((s, b) => s + Number(b.net_pence) + Number(b.vat_pence), 0)), act: () => go('bills') })
    for (const c of comingUp(all, day, 30)) {
      const d = daysBetween(day, c.on)
      out.push({ key: c.key, icon: CalendarClock, look: d < 0 ? 'var(--bad)' : undefined, words: d < 0 ? `${c.what} expired` : `${c.what} due ${d < 2 ? saying(c.on) : `in ${d} days`}`, under: c.whose, act: () => (c.page === 'kit' ? open(<KitSheet id={c.id!} />) : go(c.page, { id: c.page === 'person' ? c.id : undefined, tab: c.page === 'person' ? 'cards' : undefined })) })
    }
    if (lessons) out.push({ key: 'training', icon: GraduationCap, words: `${n(lessons, 'training lesson', 'training lessons')} awaiting approval`, under: 'Employees can see a lesson once it has been approved', act: () => go('training') })
    return out
  }, [all, choices, day, me, requested, stuck, lessons, unpaid])
  const [shown, more] = useSome(list, 7)
  return (
    <Card className="none" title="Requires attention" more={list.length > 0 && <span className="cp-count">{list.length}</span>}>
      {list.length ? (
        <div className="cp-list">
          {shown.map((x) => (
            <div key={x.key} className="cp-item press">
              <x.icon size={16} style={{ color: x.look }} />
              <button type="button" className="cp-grow cp-stretch" onClick={x.act}>
                <span className="cp-b">{x.words}</span>
                {x.under && <span className="cp-2 cp-sm" style={{ display: 'block' }}>{x.under}</span>}
              </button>
              {x.more || <ChevronRight size={16} className="cp-go" />}
            </div>
          ))}
          {more}
        </div>
      ) : (
        <Empty icon={<CircleCheck />} title="Nothing requires your attention">
          Unscheduled jobs, timesheets, leave requests and invoices that need a decision are listed here.
        </Empty>
      )}
    </Card>
  )
}

/** What is due again before long and has no job yet: work that is waiting to be asked for. */
function Renewals() {
  const list = toRenew(useRenewals(), useDay())
  if (!list.length) return null
  return (
    <Card className="none" title="Certificates due for renewal" more={list.length > 3 ? <Btn small as="plain" onClick={() => go('certs', { tab: 'due' })}>View all {list.length}<ChevronRight size={15} /></Btn> : <span className="cp-count">{list.length}</span>}>
      <div className="cp-list">{list.slice(0, 3).map((x) => <RenewalRow key={x.c.id} of={x} />)}</div>
    </Card>
  )
}

/** Everybody's day, side by side, on one line of hours, with whether each of them is clocked in. */
export function TodayBoard({ team, day = today() }: { team: Staff[]; day?: Day }) {
  const all = useCp((s) => s.all)
  const now = useNow()
  const rows = useMemo(() => team.map((s) => ({ s, visits: dayFor(all, s.id, day), w: whereIs(all, s.id, new Date(now).toISOString()) })).filter((r) => !r.s.boss || r.visits.length || r.w.on), [all, team, day, now])
  const working = rows.filter((r) => r.w.on).length
  const mins = (v: Visit): [number, number] => [v.all_day || dayOf(v.starts) < day ? 0 : minutes(timeOf(v.starts)), v.all_day || dayOf(v.ends) > day ? 1440 : minutes(timeOf(v.ends))]
  const each = rows.flatMap((r) => r.visits.filter((v) => !v.all_day).map(mins))
  const from = Math.min(7 * 60, ...each.map((x) => Math.floor(x[0] / 60) * 60))
  const to = Math.max(17 * 60, ...each.map((x) => Math.ceil(x[1] / 60) * 60))
  const pc = (m: number) => `${((Math.min(to, Math.max(from, m)) - from) / (to - from)) * 100}%`
  const at = day === today() ? minutes(timeOf(new Date(now))) : -1
  const marks = Array.from({ length: Math.floor((to - from) / 180) + 1 }, (_, i) => from + i * 180)
  return (
    <Card title={<>Today’s schedule <span className="cp-3 cp-sm" style={{ display: 'inline-block', fontWeight: 400, marginLeft: 6 }}>{working ? `${working} clocked in` : 'No one clocked in'}</span></>} more={<Btn small as="plain" onClick={() => go('calendar')}>Open calendar<ChevronRight size={15} /></Btn>}>
      <div className="cp-lines">
        <div className="cp-lines-hours" aria-hidden="true">
          {marks.map((m) => (
            <span key={m} style={{ '--at': pc(m) } as CSSProperties}>{String(Math.floor(m / 60)).padStart(2, '0')}:00</span>
          ))}
        </div>
        {rows.map(({ s, visits, w }) => (
          <div className="cp-line" key={s.id}>
            <button type="button" className="cp-line-who" onClick={() => go('person', { id: s.id })}>
              <Face who={s.id} />
              <span>
                <span className="cp-b cp-cut">{s.name}</span>
                <span className={cls('cp-line-state', w.on && 'on')}><i />{w.on ? `Clocked in ${timeOf(w.on.starts)}` : w.words}</span>
              </span>
            </button>
            <div className="cp-line-track">
              {marks.map((m) => (
                <i key={m} style={{ left: pc(m) }} />
              ))}
              {visits.map((v) => {
                const j = v.job_id ? all.jobs[v.job_id] : undefined
                const [a, z] = mins(v)
                return (
                  <button
                    type="button"
                    key={v.id}
                    className={cls('cp-block', j && !isLive(j) && 'done', j?.status === 'going' && 'going')}
                    style={{ left: pc(a), width: `calc(${pc(z)} - ${pc(a)} - 2px)`, '--who': colourOf(s) } as CSSProperties}
                    title={`${v.all_day ? 'All day' : `${timeOf(v.starts)} to ${timeOf(v.ends)}`} ${j ? `${j.number} ${j.title}${j.status === 'cancelled' ? ', cancelled' : ''}` : v.title}`}
                    onClick={() => (j ? go('job', { id: j.id }) : go('calendar', { day }))}
                  >
                    <b>{j ? j.title || j.number : v.title || 'Other'}</b>
                  </button>
                )
              })}
              {!visits.length && <span className="cp-line-none">{w.off ? `On leave: ${w.words.toLowerCase()}` : 'No visits scheduled'}</span>}
              {at >= from && at <= to && <u style={{ left: pc(at) }} />}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

const LOOKS = { made: FilePlus, booked: CalendarPlus, status: Zap, note: NotebookPen, photo: Camera, leave: CalendarOff }
export function Feed({ job, most = 8 }: { job?: ID; most?: number }) {
  const all = useCp((s) => s.all)
  useNow()
  const list = useMemo(() => happened(all, job, most), [all, job, most])
  if (!list.length) return <Empty title="No activity recorded" />
  return (
    <ol className="cp-feed">
      {list.map((h) => {
        const Icon = h.status === 'finished' && h.look === 'status' ? CheckCheck : h.status === 'unfinished' && h.look === 'status' ? RotateCcw : LOOKS[h.look]
        const j = all.jobs[h.job ?? '']
        const body = (
          <>
            <span className={cls('cp-feed-dot', h.look === 'status' && h.status)}>
              <Icon size={14} />
            </span>
            <span className="cp-grow">
              <span>
                <b className="cp-b"><Name who={h.who} first /></b> {h.words}
              </span>
              {h.text && <span className="cp-2 cp-sm cp-cut2">{h.text}</span>}
              {!job && j && (
                <span className="cp-row tight top" style={{ marginTop: 4 }}>
                  <Tag>{j.number}</Tag>
                  <span className="cp-2 cp-sm cp-cut2">{j.title}</span>
                </span>
              )}
            </span>
            <span className="cp-3 cp-xs" style={{ whiteSpace: 'nowrap' }}>{ago(h.at)}</span>
          </>
        )
        return <li key={h.key}>{job ? <div>{body}</div> : <button type="button" onClick={() => j && go('job', { id: j.id })}>{body}</button>}</li>
      })}
    </ol>
  )
}
/** A figure, what it is, and how it compares. */
export const Figure = ({ name, value, than, press }: { name: string; value: ReactNode; than?: { up: boolean; words: string } | ReactNode; press?: () => void }) => {
  const x = than && typeof than === 'object' && 'words' in than ? than : undefined
  const inside = (
    <>
      <span className="cp-label">{name}</span>
      <span className="cp-big cp-num">{value}</span>
      {x ? (
        <span className="cp-row tight cp-sm cp-2">
          {x.up ? <TrendingUp size={14} className="cp-up" /> : <TrendingDown size={14} className="cp-3" />}
          {x.words}
        </span>
      ) : (
        than && <span className="cp-sm cp-2">{than as ReactNode}</span>
      )}
    </>
  )
  return press ? (
    <button type="button" className="cp-figure" onClick={press}>
      {inside}
    </button>
  ) : (
    <div className="cp-figure">{inside}</div>
  )
}

/** The figures along the top: this month against as far into the last one, and what is still to come in. */
function Month() {
  const all = useCp((s) => s.all)
  const day = today()
  const f = useMemo(() => {
    const a = measure(all, firstOf(day), day)
    // as far into last month as we are into this one, so that it is like for like
    const b = measure(all, firstOf(addMonths(day, -1)), addMonths(day, -1))
    const of = (m: typeof a, k: string) => m.find((x) => !x.staff_id && x.metric === k)?.value ?? 0
    return { jobs: of(a, 'jobs'), was: of(b, 'jobs'), worth: of(a, 'value') * 100, before: of(b, 'value') * 100 }
  }, [all, day])
  const last = monthShort(addMonths(day, -1))
  const cmp = (now: number, then: number, words: (n: number) => string) => (now === then ? `Level with ${last} to date` : { up: now > then, words: `${words(Math.abs(now - then))} ${now > then ? 'up' : 'down'} on ${last} to date` })
  return (
    <section className="cp-kpis" aria-label={month(day)}>
      <Figure name={`Jobs completed in ${month(day).split(' ')[0]}`} value={f.jobs} than={cmp(f.jobs, f.was, String)} press={() => go('reports')} />
      <Figure name="Value of completed work" value={poundsShort(f.worth)} than={cmp(Math.round(f.worth / 100), Math.round(f.before / 100), (n) => `£${n.toLocaleString('en-GB')}`)} press={() => go('reports')} />
      <Income />
    </section>
  )
}

/** How each of them is doing at the first bonus, and everybody at the shared one. */
function TeamBonus() {
  const me = useMe()
  const staff = useTeam().filter((s) => !s.boss)
  const every = useRows('bonuses').filter((b) => b.active)
  const bonuses = every.filter((b) => !isOwn(b, me))
  // theirs is above, and with nobody taken on there is nobody else's to show
  if (every.length && !bonuses.length && !staff.length) return null
  if (!bonuses.length)
    return (
      <Card>
        <Empty icon={<Award />} title="No bonus scheme set up" more={<Btn onClick={() => go('bonus')}>Set up a bonus</Btn>}>
          Set targets and payments for your employees, or for yourself. Progress is calculated automatically and targets can be changed at any time.
        </Empty>
      </Card>
    )
  return (
    <Card title="Bonus progress" more={<Btn small as="plain" onClick={() => go('bonus')}>View all<ChevronRight size={15} /></Btn>}>
      <div className="cp-col">
        {staff.map((s) => (
          <PersonBonus key={s.id} s={s} />
        ))}
      </div>
    </Card>
  )
}
function PersonBonus({ s }: { s: Staff }) {
  const doing = useDoing(s.id)
  const d = doing.find((x) => x.bonus.who === 'each')
  if (!d) return null
  return (
    <div>
      <button type="button" className="cp-row far" style={{ width: '100%', marginBottom: 9 }} onClick={() => go('bonus', { id: s.id })}>
        <span className="cp-row">
          <Face who={s.id} size="s" />
          <span className="cp-b">{firstName(s)}</span>
          <span className="cp-2 cp-sm">{scoreOf(d.bonus, d.result)}</span>
        </span>
        <span className="cp-3 cp-sm">{toGo(d)}</span>
      </button>
      <BonusTrack b={d.bonus} steps={d.steps} value={d.result.value} all={d.all} />
    </div>
  )
}
