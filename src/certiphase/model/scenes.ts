// A job that was made on a build in EProject, as it is shown there: scene by scene, with a picture of each, what is to be done there, the photos that go with it,
// and a tick. It is made and changed on the build. Ticked off on this side, a scene is ticked off on that one, and the other way about.

import type { ID, Job, Scene } from './types'

/** In front of where a file is, for one that is among EProject's own: the two keep theirs in places that look alike. */
const THERE = 'eproject:'
export const thereAt = (path: string): string => THERE + path
/** Where it is there. Nothing, for one of the files here. */
export const isThere = (path: string): string | undefined => (path.startsWith(THERE) ? path.slice(THERE.length) : undefined)

/** One of the jobs on a build: all that is to be done for it, in turn. */
export interface Work {
  key: string
  eproject: string
  explain: string
  called: string
  /** What else there is to know about it. */
  say: string
  scenes: Scene[]
  /** How many of them are done. */
  done: number
  /** Finished with, whatever has been ticked. */
  closed: boolean
}

/** What a job here is made of, by the jobs on the build: the one that it was made for, or as many as have been put with it. The first that came is the first. */
export function worksOf(scenes: Iterable<Scene>, job: ID): Work[] {
  const by = new Map<string, Scene[]>()
  for (const s of scenes) {
    if (s.job_id !== job) continue
    const key = `${s.eproject} ${s.explain}`
    const had = by.get(key)
    if (had) had.push(s)
    else by.set(key, [s])
  }
  const began = (w: Work) => w.scenes.map((s) => s.created_at).sort()[0]
  return [...by]
    .map(([key, list]): Work => {
      const [first, ...rest] = list.sort((a, b) => a.sort - b.sort || (a.created_at < b.created_at ? -1 : 1))
      return { key, eproject: first.eproject, explain: first.explain, called: first.called, say: [first, ...rest].find((s) => s.say)?.say ?? '', scenes: [first, ...rest], done: [first, ...rest].filter((s) => s.done_at).length, closed: !!first.closed_at }
    })
    .sort((a, b) => began(a).localeCompare(began(b)) || a.key.localeCompare(b.key))
}

/** The scenes of a job that are still to be done. None of them are, once the job on the build has been finished with. */
export const toDo = (scenes: Iterable<Scene>, job: ID): Scene[] => worksOf(scenes, job).flatMap((w) => (w.closed ? [] : w.scenes.filter((s) => !s.done_at)))

/** The ones that nobody has ticked off. Once all of it has been said to be done on the build they are done; finished here, they are still not ticked. */
export const notTicked = (scenes: Iterable<Scene>, job: ID): Scene[] => worksOf(scenes, job).flatMap((w) => w.scenes.filter((s) => !s.done_at && (!s.closed_at || !!s.shut_at)))

/**
 * Whether a job here is only one of the jobs on the build that it goes with, and not the build itself: it was made for one, or is what a customer asked for
 * there. The build has a name and a number of its own, which are not to be changed along with those of this.
 */
export const isPart = (job: Pick<Job, 'id' | 'eproject'> & Partial<Pick<Job, 'explain'>>, scenes: Iterable<Pick<Scene, 'job_id' | 'eproject'>>): boolean => {
  if (!job.eproject) return false
  if (job.explain) return true
  for (const s of scenes) if (s.job_id === job.id && s.eproject === job.eproject) return true
  return false
}

/** One in a few words, for a list: what it is about, or else the first thing that is said of it. `n`: which of them it is, the first being 1. */
export function sceneCalled(s: Pick<Scene, 'name' | 'words'>, n: number): string {
  const first = s.words.split(/\n|(?<=[.!?])\s/)[0].trim().replace(/[.,;:]$/, '')
  const all = s.name && first ? `${s.name}: ${first}` : s.name || first || `Scene ${n}`
  return all.length > 110 ? `${all.slice(0, 107).trimEnd()}…` : all
}
/** Where it was looked at from, where there is nothing else to call it. */
export const VIEW: Record<string, string> = { plan: 'On the plan', wall: 'On the wall', '3d': 'In 3D', walk: 'On foot', photo: 'Photo' }

/** The files of a scene, as they are asked for here: its picture, and the photos that go with it. */
export const picturesIn = (s: Pick<Scene, 'pic' | 'photos'>): string[] => [...(s.pic ? [s.pic] : []), ...s.photos.map((f) => f.path)].map(thereAt)
