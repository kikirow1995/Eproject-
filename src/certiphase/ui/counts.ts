// How many of each thing are waiting for whoever is looking.

import { listOf, useCp } from '../data/store'
import type { All, ID } from '../model/types'
import { dayOf, monday } from '../model/when'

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
}
let last: { all?: All; who?: ID; are?: Counts } = {}
export function countsIn(all: All, me: ID, boss: boolean): Counts {
  if (last.all === all && last.who === me) return last.are!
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
    kit: boss ? listOf(all, 'kit').filter((k) => k.fault && !k.retired).length : 0,
    jobs: boss ? listOf(all, 'jobs').filter((j) => j.status === 'new' || j.status === 'unfinished').length : 0,
  }
  last = { all, who: me, are }
  return are
}
export const useCounts = (): Counts => useCp((s) => countsIn(s.all, s.me.id, s.me.boss))
