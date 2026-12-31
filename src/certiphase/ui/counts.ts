// How many of each thing are waiting for whoever is looking.

import { listOf, useCp } from '../data/store'
import { isFor } from '../model/bonus'
import { dueNow, waitingFor } from '../model/checks'
import { handedOf } from '../model/handed'
import { isPressing, tasksOf, toSignOff } from '../model/todos'
import type { All, Day, ID } from '../model/types'
import { dayOf, monday, today } from '../model/when'
import { useTraining } from './training'

export interface Counts {
  alerts: number
  times: number
  leave: number
  costs: number
  bills: number
  board: number
  papers: number
  kit: number
  jobs: number
  bonus: number
  feedback: number
  tasks: number
  training: number
}
const sentBack = (all: All, me: ID) =>
  listOf(all, 'ticks').filter((t) => !t.passed && t.staff_id === me && all.bonuses[t.bonus_id]?.active && !listOf(all, 'answers').some((a) => a.bonus_id === t.bonus_id && a.check_id === t.check_id && a.staff_id === me && a.from_on === t.from_on && a.said_at > t.ticked_at)).length
/** The ones that they are to do every day, and have said nothing about today. */
const daily = (all: All, me: ID, boss: boolean) => dueNow(all, listOf(all, 'bonuses').filter((b) => b.active && isFor(b, { id: me, boss })), me, today(), today()).filter((x) => x.s.state === 'open').length
let last: { all?: All; who?: ID; day?: Day; are?: Counts } = {}
export function countsIn(all: All, me: ID, boss: boolean): Counts {
  const day = today()
  // some of them go by the day, though nothing has been changed since yesterday
  if (last.all === all && last.who === me && last.day === day) return last.are!
  const seen = new Set(listOf(all, 'seen').filter((s) => s.staff_id === me).map((s) => s.what))
  const times = listOf(all, 'times')
  const are: Counts = {
    alerts: listOf(all, 'alerts').filter((a) => !a.read_at).length,
    // for the creator, one for each week that somebody has sent in; for the rest, each one they have been asked about
    times: boss ? new Set(times.filter((t) => t.state === 'sent').map((t) => t.staff_id + monday(dayOf(t.starts)))).size : times.filter((t) => t.state === 'queried').length,
    leave: boss ? listOf(all, 'leave').filter((l) => l.state === 'asked').length : 0,
    costs: boss ? listOf(all, 'costs').filter((c) => c.state === 'asked').length : 0,
    bills: boss ? listOf(all, 'bills').filter((b) => b.state === 'new').length : 0,
    board: listOf(all, 'posts').filter((p) => p.must_read && p.by_id !== me && !seen.has(p.id)).length,
    papers: boss ? 0 : listOf(all, 'files').filter((f) => f.must_read && !f.job_id && !seen.has(f.id)).length,
    // for the creator, what is broken and what somebody says is wrong with their list; for the rest, a list to sign
    kit: boss ? listOf(all, 'kit').filter((k) => k.fault && !k.retired).length + listOf(all, 'handovers').filter((h) => h.query && !h.signed_at).length : handedOf(all, me).state === 'waiting' ? 1 : 0,
    jobs: boss ? listOf(all, 'jobs').filter((j) => j.status === 'new' || j.status === 'unfinished').length : 0,
    // for the creator, measures to sign off; for the rest, theirs that have been sent back. For both, their own to do today
    bonus: (boss ? waitingFor(all).length : sentBack(all, me)) + daily(all, me, boss),
    // for the creator, what there is to sign off as well as their own
    tasks: (boss ? toSignOff(all).length : 0) + tasksOf(all, me).filter((t) => t.state !== 'said' && isPressing(t)).length,
    feedback: listOf(all, 'alerts').filter((a) => a.kind === 'feedback' && !a.read_at).length,
    // lessons for the creator to approve are kept by the app around the section, and are put in below
    training: 0,
  }
  last = { all, who: me, day, are }
  return are
}
export function useCounts(): Counts {
  const are = useCp((s) => countsIn(s.all, s.me.id, s.me.boss))
  const { waits } = useTraining()
  return waits ? { ...are, training: waits } : are
}
