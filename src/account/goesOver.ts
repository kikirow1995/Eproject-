// A job that is made on a build is a job in Certiphase as well, for whoever has the company's jobs on both sides. The build says so with a mark on the job, and the
// account makes the one there as the build is saved with it (20270119120000_certiphase_jobs_in_scenes.sql). The mark is put on once the job has been made, and not
// while it is being made: nothing half said goes over, and no number there is used up by one that is thrown away. What has still to be marked is kept on the device
// that it was made on, in case the app is closed first, or the account has not been brought up to date with any of this yet.

import { isExample } from '../model/demoid'
import { barely, isAside, putIn, useStore } from '../model/store'
import type { Explain, ID, Project } from '../model/types'
import { keep, kept } from '../platform/kept'
import { storage } from '../platform/storage'
import { both, jobFor, useTheirs } from './theirs'

/** One that is to go over, and is not known to be there yet. `over`: what the job there is to go by. */
interface Going {
  who: ID
  build: ID
  job: ID
  over: string
  at: number
}
const KEY = 'goes-over'
const list = (): Going[] => kept<Going[]>(KEY) ?? []
/** Given up on after this long: there is a button for it on the sheet of the job. */
const WEEK = 7 * 86_400_000
/** One that comes back with Undo was made before, and is where it was. */
const FRESH = 12 * 3_600_000

/** Nothing has been said yet of where it is to be there. What a customer asked for has its job there already. */
const unsaid = (e: Explain): boolean => e.over === undefined && !e.within && !e.ask

/** Whether it is to go over from here, and has still to be marked. */
export const isGoing = (build: ID, job: ID): boolean => list().some((g) => g.build === build && g.job === job && g.who === both())

/** It has been made here, by whoever is signed in. */
export function goesOver(build: ID, job: ID): void {
  const who = both()
  if (!who || isAside() || list().some((g) => g.build === build && g.job === job)) return
  keep(KEY, [...list(), { who, build, job, over: crypto.randomUUID(), at: Date.now() }])
  soon()
}

let wait: ReturnType<typeof setTimeout> | undefined
function soon(): void {
  clearTimeout(wait)
  wait = setTimeout(() => void markThem().catch((e) => console.warn('A job could not be marked for Certiphase:', e)), 1500)
}
const beingMade = ({ build, job }: Going): boolean => {
  const { ui, project } = useStore.getState()
  return project?.id === build && ((ui.through?.id === job && !!ui.through.edit) || ui.explaining?.id === job)
}
async function asItIs(id: ID): Promise<Project | undefined> {
  const { own, project } = useStore.getState()
  const open = own ?? project
  return open?.id === id ? open : (await storage()).get<Project>(`project:${id}`).catch(() => undefined)
}

let last: Promise<void> = Promise.resolve()
/** Each one that has been made by now is marked. It is no work of anybody's, so that it never makes a second version of a build that somebody else has changed; and where the build comes back without it, it is put on again. */
export const markThem = (): Promise<void> => (last = last.catch(() => {}).then(each))
async function each(): Promise<void> {
  const who = both()
  if (!who || isAside() || !useTheirs.getState().takes) return
  for (const g of list()) {
    if (g.who !== who || beingMade(g)) continue
    const p = await asItIs(g.build)
    // it could not be read just now
    if (!p && useStore.getState().index.some((m) => m.id === g.build) && Date.now() - g.at < WEEK) continue
    const e = p?.explains?.find((x) => x.id === g.job)
    // thrown away since, or somebody has said themselves where it is to be; or it is there
    if (!e || !(unsaid(e) || e.over === g.over) || Date.now() - g.at > WEEK || jobFor(g.build, g.job)) keep(KEY, list().filter((x) => x.over !== g.over))
    else if (e.over === undefined)
      await putIn(
        g.build,
        (d) => {
          const x = d.explains?.find((y) => y.id === g.job)
          if (x && unsaid(x)) x.over = g.over
        },
        barely,
        true,
      )
  }
}

useStore.subscribe((s, was) => {
  // what was being made may have been put down
  if ((s.ui.through !== was.ui.through || s.ui.explaining !== was.ui.explaining || s.project?.id !== was.project?.id) && both() && list().length) soon()
  const [p, q] = [s.project, was.project]
  if (!p || !q || p.explains === q.explains || p.id !== q.id || !s.dirty || p.shared || p.from || isExample(p) || isAside() || !both()) return
  for (const e of p.explains ?? []) if (unsaid(e) && Date.now() - Date.parse(e.created) < FRESH && !q.explains?.some((x) => x.id === e.id)) goesOver(p.id, e.id)
})
