// Notifications: everything somebody has been told, newest first.

import { AlarmClock, Award, Banknote, Bell, CalendarCheck2, CalendarOff, Check, ClipboardCheck, FileText, BriefcaseBusiness, Inbox, ListChecks, ListTodo, Megaphone, MessageSquareText, NotebookPen, ReceiptText, RotateCcw, Star, Truck, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { readAlerts } from '../data/acts'
import { theHost, useCp, useMe, useRows } from '../data/store'
import { spanOf } from '../model/checks'
import { canChange, turnsNow } from '../model/todos'
import type { Alert } from '../model/types'
import { ago, dayOf, today } from '../model/when'
import { Btn, cls, Empty, Sheet, useSome } from '../ui/kit'
import { dropLater, useDropped } from '../ui/dropped'
import { go, leaveFor, open } from '../ui/nav'
import { RequestSheet } from '../ui/requested'
import { CostForm, KitSheet, LeaveSheet } from './later'
import { MeasureSheet } from './Measures'
import { TodoSheet, TurnSheet } from './Tasks'

const ICON: Record<string, typeof Bell> = { feedback: MessageSquareText, finished: Check, unfinished: RotateCcw, job: BriefcaseBusiness, booked: CalendarCheck2, times: AlarmClock, note: NotebookPen, leave: CalendarOff, cost: Wallet, bill: ReceiptText, paper: FileText, post: Megaphone, award: Award, review: Star, kit: Truck, measure: ListChecks, task: ListTodo, handover: ClipboardCheck, request: Inbox, quote: FileText, invoice: ReceiptText }

/** To whatever it is about. */
function follow(a: Alert, boss: boolean): void {
  const { all, me: { id: me } } = useCp.getState()
  const ref = a.ref ?? undefined
  if (a.page === 'job') return ref && all.jobs[ref] ? go('job', { id: ref, ...(a.kind === 'invoice' ? { tab: 'money' } : {}) }) : go('jobs')
  if (a.page === 'documents') return go('documents', ref && all.quotes[ref] ? { id: ref } : {})
  if (a.page === 'calendar') {
    const v = ref ? all.visits[ref] : undefined
    return go('calendar', v ? { day: dayOf(v.starts) } : {})
  }
  if (a.page === 'requests' && theHost().requests && ref) {
    const from = theHost().requests!
    // one that has been settled since is only to be seen there, with what was said about it
    if (!from.now().some((r) => r.id === ref)) return void leaveFor(() => from.open(ref), true)
    go('calendar')
    return open(<RequestSheet id={ref} />)
  }
  if (a.page === 'times') return boss ? go('times', { id: ref, day: dayOf(a.at) }) : go('times', { day: ref && all.times[ref] ? dayOf(all.times[ref].starts) : today() })
  if (a.page === 'papers') return boss ? go('papers') : go('me', { tab: 'papers' })
  if (a.page === 'leave') {
    go('leave')
    if (ref && all.leave[ref]) open(<LeaveSheet id={ref} />)
    return
  }
  if (a.page === 'bonus' && a.kind === 'measure') {
    const m = ref ? (all.answers[ref] ?? all.ticks[ref]) : undefined
    const b = m && all.bonuses[m.bonus_id]
    go('bonus', boss ? { tab: 'now' } : {})
    if (m && b) open(<MeasureSheet bonus={b.id} check={m.check_id} who={m.staff_id} p={spanOf(b, m.check_id, m.from_on)} />)
    return
  }
  if (a.page === 'tasks') {
    go('tasks')
    // about one that somebody has answered or that has been signed off, or about the task itself
    const m = ref ? (all.dones[ref] ?? all.passes[ref]) : undefined
    const t = ref ? all.todos[m?.todo_id ?? ref] : undefined
    const due = t && (m?.due_on ?? turnsNow(all, t, me, today())[0]?.due)
    if (t && !m && !t.private && canChange(all, t, me)) open(<TodoSheet id={t.id} />)
    else if (t && due) open(<TurnSheet todo={t.id} who={m?.staff_id ?? me} due={due} />)
    return
  }
  if (a.kind === 'handover' && boss && ref) return go('person', { id: ref, tab: 'kit' })
  if (a.page === 'kit' && ref && all.kit[ref]) return void (go('kit'), open(<KitSheet id={ref} />))
  if (a.page === 'costs' && ref && all.costs[ref]) return void (go('costs'), open(<CostForm was={all.costs[ref]} />))
  if (a.page === 'costs' || a.page === 'bills' || a.page === 'board' || a.page === 'bonus' || a.page === 'kit' || a.page === 'feedback') return go(a.page)
  go('home')
}

export function Alerts() {
  const me = useMe()
  const dropped = useDropped()
  const alerts = useRows('alerts').filter((a) => !dropped.has(a.id)).sort((a, b) => (a.at < b.at ? 1 : -1))
  // the ones that were new as this was opened stay marked while it is looked at
  const [fresh] = useState(() => new Set(alerts.filter((a) => !a.read_at).map((a) => a.id)))
  useEffect(() => readAlerts(), [])
  const [shown, more] = useSome(alerts, 40)
  return (
    <Sheet title="Notifications" more={alerts.length > 0 && <Btn small as="plain" onClick={() => dropLater('alerts', alerts.map((a) => a.id), 'Notifications cleared')}>Clear all</Btn>}>
      {alerts.length ? (
        <div className="cp-alerts">
          {shown.map((a) => {
            const Icon = ICON[a.kind] ?? Banknote
            return (
              <button key={a.id} type="button" className={cls(fresh.has(a.id) && 'new')} onClick={() => follow(a, me.boss)}>
                <i><Icon size={16} /></i>
                <span className="cp-grow">
                  <b className="cp-b">{a.title}</b>
                  {a.text && <span className="cp-2 cp-sm cp-cut2">{a.text}</span>}
                  <span className="cp-3 cp-xs">{ago(a.at)}</span>
                </span>
              </button>
            )
          })}
          {more}
        </div>
      ) : (
        <Empty icon={<Bell />} title="No notifications">{me.boss ? 'Completed jobs, submitted timesheets and leave requests will be listed here.' : 'New visits, approvals and announcements will be listed here.'}</Empty>
      )}
    </Sheet>
  )
}
