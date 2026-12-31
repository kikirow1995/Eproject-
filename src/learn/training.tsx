// The lessons as the pages of the creator's own company have them (Training there): listed in the words of those, and shown by the app's own
// player over its page, with nothing in it that goes any further into the app. Where they come from is told to it: the account
// (src/account/training.ts), or what stands in for one while the app is tried out (src/try/team/training.ts).

import { lazy } from 'react'
import { create } from 'zustand'
import type { Done, LessonRow } from '../account/lessons'
import type { Course, Training } from '../certiphase/model/training'
import type { ID, Settings } from '../model/types'
import { twice } from '../ui/lazy'
import type { One } from './shelf'

const Over = lazy(() => twice(() => import('./Over')))
/** What reads them. It is a good deal to fetch, and is wanted by nobody until they look at one. */
const reading = create<{ by?: typeof import('./course'); wrong?: boolean }>(() => ({}))
const getReading = () =>
  twice(() => import('./course')).then(
    (by) => reading.setState({ by, wrong: false }),
    () => reading.setState({ wrong: true }),
  )

/** Where the lessons are, and what whoever is looking has completed. */
export interface Shelf {
  /** As it is now. Each part of it is the same one until something in it changes. */
  now(): { rows?: LessonRow[]; done: Record<ID, Done>; waits: number; wrong?: boolean }
  watch(told: () => void): () => void
  /** See whether there is anything new. */
  look(): Promise<void>
  /** One has been gone through to the end. What it gives back undoes that. */
  tick(id: ID, v: number): Promise<() => Promise<void>>
  /** The colours that the page is in. */
  theme(): Settings['theme']
}
export function trainingFrom(shelf: Shelf): Training {
  let last: { of: unknown[]; used: One[]; course: Course } | undefined
  /** Worked out again only once something in it has changed. */
  const state = () => {
    const { rows, done, waits, wrong } = shelf.now()
    const { by, wrong: lost } = reading.getState()
    const of = [rows, done, waits, wrong, by, lost]
    if (last && last.of.every((x, i) => x === of[i])) return last
    const used = by?.shelves(rows, undefined, undefined).used ?? []
    return (last = { of, used, course: { list: by?.courseOf(used, done) ?? [], state: rows && by ? 'here' : wrong || lost ? 'none' : 'wait', waits } })
  }
  const one = (id: ID) => state().used.find((x) => x.id === id)?.lesson
  return {
    now: () => state().course,
    watch(told) {
      const stop = [shelf.watch(told), reading.subscribe(told)]
      return () => stop.forEach((f) => f())
    },
    look: async () => void (await Promise.all([reading.getState().by ? undefined : getReading(), shelf.look()])),
    show(id, shut, done) {
      const lesson = one(id)
      return lesson && <Over lesson={lesson} theme={shelf.theme()} shut={shut} done={done} />
    },
    complete: (id) => shelf.tick(id, one(id)?.v ?? 1),
  }
}
