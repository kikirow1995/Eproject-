// What stays on the device of the photos and papers. All of it is in the account as well, so what goes from here is fetched
// again if it is looked at, but only where there is a signal. So it goes by when each was last opened, and not by its age, and
// what is wanted for a job that is open, or is about to be gone back to, never goes.

import { isLive } from '../model/jobs'
import { ownName } from '../model/own'
import { picturesIn } from '../model/scenes'
import type { All } from '../model/types'

const DAY = 86400000
/** How many days one stays after it was last opened, or was added. A small copy, for a list, takes next to no room. */
const FULL = 30
const SMALL = 200
/** How many days ahead a visit counts. */
const AHEAD = 14
/** The most there is of what is only here because it was opened lately. */
const ROOM = 500 * 1024 * 1024

/** When each was last opened, by its path: the number of the day. */
export type Opened = Record<string, number>
export const dayNumber = (at = Date.now()): number => Math.floor(at / DAY)

/**
 * The paths of those that stay. `waiting`: still to be uploaded, so it is the only copy there is. `short`: there is no room for
 * something new, so what is not wanted for a job goes, however lately it was opened.
 */
export function staying(all: All, waiting: string[], opened: Opened, short = false, now = Date.now()): Set<string> {
  const stay = new Set(waiting)
  for (const s of Object.values(all.staff)) if (s.photo) stay.add(s.photo)
  const soon = new Set(Object.values(all.visits).filter((v) => Date.parse(v.ends) > now - DAY && Date.parse(v.starts) < now + AHEAD * DAY).map((v) => v.job_id))
  const lately: { path: string; last: number; size: number }[] = []
  const put = (on: { job_id: string | null; created_at: string }, path: string, days: number, size: number) => {
    const job = all.jobs[on.job_id ?? '']
    const last = Math.max(Date.parse(on.created_at) || 0, (opened[path] ?? 0) * DAY)
    if (job && (isLive(job) || soon.has(job.id))) stay.add(path)
    else if (!short && now - last < days * DAY) lately.push({ path, last, size })
  }
  for (const f of Object.values(all.files)) {
    put(f, f.path, FULL, f.size)
    // one of the company's own certificates has the PDF that it came from where the rest have their small copy
    if (f.thumb) put(f, f.thumb, ownName(f.path) ? FULL : SMALL, 40000)
  }
  // the pictures of what was made on a build, whose size is not known here
  for (const s of Object.values(all.scenes)) for (const path of picturesIn(s)) put(s, path, FULL, 250000)
  let room = ROOM
  for (const x of lately.sort((a, b) => b.last - a.last)) if ((room -= x.size) >= 0) stay.add(x.path)
  return stay
}
