// What was done here and has not reached the account yet, counted as somebody would count it. A photo is one thing, though its
// full copy, its small one and the line about it each go up by themselves, and so is a job marked as completed, though that is a
// change to three records.

import type { Moment } from '../model/types'
import type { Doing } from './store'

export interface ToGo {
  photos: number
  papers: number
  changes: number
  /** All of them. */
  n: number
  /** When the first of them was done. */
  since?: Moment
}

/** What one press does is all put on the list within this many milliseconds. */
const PRESS = 150

export function toGo(queue: Doing[]): ToGo {
  const out: ToGo = { photos: 0, papers: 0, changes: 0, n: 0 }
  let last: number | undefined
  for (const o of queue) {
    // with many photos to go, it is to be seen going down. What the app marks as read by itself is nothing that anybody did
    if (o.sent || o.do === 'up' || o.t === 'alerts') continue
    out.since ??= o.at
    if (o.t === 'files' && o.do === 'add') {
      if (/^image\//.test(String(o.row.type))) out.photos++
      else out.papers++
      continue
    }
    const at = Date.parse(o.at ?? '')
    if (last === undefined || !(at - last <= PRESS)) out.changes++
    last = at
  }
  out.n = out.photos + out.papers + out.changes
  return out
}

const some = (n: number, one: string) => (n ? [`${n} ${one}${n > 1 ? 's' : ''}`] : [])
/** 2 photos, 1 document and 3 changes. */
export function naming(w: Pick<ToGo, 'photos' | 'papers' | 'changes'>): string {
  const all = [...some(w.photos, 'photo'), ...some(w.papers, 'document'), ...some(w.changes, 'change')]
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : (all[0] ?? '')
}
