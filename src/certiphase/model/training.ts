// Training: lessons on the trade, which the app around the section has, and shows. What is here is what is said of each of them in a
// list, who has completed which of them, and when.

import type { ReactNode } from 'react'
import type { ID, Moment } from './types'

export interface Lesson {
  id: ID
  title: string
  /** What somebody can do once they have completed it, in a line. */
  about: string
  /** What it comes under. */
  topic: string
  slides: number
  minutes: number
  /** When whoever is signed in completed it. */
  done?: Moment
  /** It has been changed since then. */
  changed?: boolean
}
export interface Course {
  /** Those that have been approved, a topic at a time and the easiest first. */
  list: Lesson[]
  /** `wait`: they are still being fetched. `none`: they could not be, and there are none on the device. */
  state: 'here' | 'wait' | 'none'
  /** For the creator: how many are waiting for their approval. */
  waits: number
}
/** One lesson, completed by one person. */
export interface Completed {
  who: ID
  /** What the app around the section calls them, for somebody who is not an employee here. */
  name: string
  lesson: ID
  at: Moment
}

/** What the app around the section does for it. */
export interface Training {
  /** As it is now: the same one until something in it changes. */
  now(): Course
  watch(told: () => void): () => void
  /** Somebody is looking at the list: see whether there is anything new. */
  look(): Promise<void>
  /** One of the lessons, over the whole of the page. `shut` closes it, and `done` is for when somebody has got to the end of it. */
  show(id: ID, shut: () => void, done: () => void): ReactNode
  /** They have completed it. What it gives back undoes that. */
  complete(id: ID): Promise<() => Promise<void>>
  /** For the creator: to where a lesson is approved. */
  approve?(): void
  /** For the creator: all that anybody has completed. */
  completed?(): Promise<Completed[]>
}

/** A topic at a time, in the order that they come in. */
export function byTopic(list: Lesson[]): [topic: string, Lesson[]][] {
  const out = new Map<string, Lesson[]>()
  for (const x of list) out.set(x.topic, [...(out.get(x.topic) ?? []), x])
  return [...out]
}

export interface Trained {
  id: ID
  name: string
  /** When each was completed, of those that there are now, the last of them first. */
  did: Map<ID, Moment>
  /** When they last completed one. */
  last?: Moment
}
/**
 * What everybody has completed. All who work here now are on it, those who have completed nothing as well, and so is somebody who only has the
 * app around the section. Whoever has left is not, nor is a lesson that is no longer used.
 */
export function trainedOf(list: Lesson[], all: Completed[], staff: { id: ID; name: string; active: boolean; boss: boolean }[]): Trained[] {
  const known = new Set(staff.map((s) => s.id))
  const people = new Map(staff.filter((s) => s.active && !s.boss).map((s) => [s.id, s.name]))
  for (const x of all) if (!known.has(x.who) && x.name) people.set(x.who, x.name)
  const now = new Set(list.map((x) => x.id))
  return [...people]
    .map(([id, name]) => {
      const did = new Map(all.filter((x) => x.who === id && now.has(x.lesson)).sort((a, b) => b.at.localeCompare(a.at)).map((x) => [x.lesson, x.at]))
      return { id, name, did, last: [...did.values()][0] }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'))
}
