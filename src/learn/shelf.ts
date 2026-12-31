// Which lessons there are for whoever is signed in, and which shelf each is on. A copy that the creator has said yes to is what is learned from.
// One that comes with the app waits for him to say so, and waits again once its words are not the ones he said it to: what is learned from
// meanwhile is as it was.

import type { LessonRow } from '../account/lessons'
import { type Lesson, readLesson } from '../model/lessons'
import type { ID } from '../model/types'
import { inOrder } from './ready'

export interface One {
  /** What it is opened by: the number of its row, or its own name where it comes with the app. */
  id: string
  lesson: Lesson
  row?: LessonRow
  /** Its own name, where it comes with the app and is waiting. */
  ready?: string
  /** It has been answered before, and its words have been changed since. What was said then stands until it is answered again. */
  changed?: boolean
}
export interface Shelves {
  /** For the creator to say yes or no to. */
  wait: One[]
  /** What is learned from. */
  used: One[]
  /** The creator has said no to these, or has taken them away. */
  away: One[]
  /** What whoever is signed in has written. */
  yours: One[]
  /** How many are of a sort that this copy of the app cannot show: it is an older one. */
  not: number
}

const had = new WeakMap<object, Lesson | null>()
/** One out of the account, read as if nobody had looked at it: it may have been written by anybody, or by a newer app than this. */
export function lessonOf(row: Pick<LessonRow, 'id' | 'v' | 'data'>): Lesson | undefined {
  if (!row.data || typeof row.data !== 'object') return undefined
  const was = had.get(row.data)
  if (was !== undefined) return was ?? undefined
  const now = readLesson({ ...row.data, id: row.id, v: row.v }).lesson
  had.set(row.data, now ?? null)
  return now
}

/** All that is in something, in one order whichever it was written in: an account gives things back in an order of its own. */
const inFull = (x: unknown): unknown => (Array.isArray(x) ? x.map(inFull) : x && typeof x === 'object' ? Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, y]) => [k, inFull(y)]) : x)
const said = new WeakMap<Lesson, string>()
const wordsIn = (l: Lesson): string => {
  const now = said.get(l) ?? JSON.stringify(inFull({ ...l, id: '', v: 0 }))
  said.set(l, now)
  return now
}

/** `ready`: those that come with the app, which only the creator is told of. `who`: whoever is signed in. `answered`: what the creator has said yes or no to since the rows were as they are here. */
export function shelves(rows: readonly LessonRow[] | undefined, ready: readonly Lesson[] | undefined, who: ID | undefined, answered: readonly string[] = []): Shelves {
  const out: Shelves = { wait: [], used: [], away: [], yours: [], not: 0 }
  const copies = new Map<string, Lesson | undefined>()
  const used = new Set(rows?.flatMap((x) => (x.state === 'used' && x.from_id ? [x.from_id] : [])))
  for (const row of rows ?? []) {
    const lesson = lessonOf(row)
    if (row.ready) copies.set(row.ready, lesson)
    if (!lesson) {
      out.not++
      continue
    }
    const one: One = { id: row.id, lesson, row }
    if (row.state === 'used' || row.state === 'away') out[row.state].push(one)
    else {
      if (row.by_id === who) out.yours.push(one)
      if (row.state === 'sent' && ready) out.wait.push(used.has(row.id) ? { ...one, changed: true } : one)
    }
  }
  // until it is known what he has answered already, every one of them would seem to be waiting
  for (const lesson of (rows && ready) ?? []) {
    const copy = copies.get(lesson.id)
    if (!copies.has(lesson.id) || !copy || wordsIn(copy) !== wordsIn(lesson)) out.wait.push({ id: lesson.id, lesson, ready: lesson.id, ...(copies.has(lesson.id) ? { changed: true } : {}) })
  }
  const order = (all: One[]) => {
    const at = new Map(inOrder(all.map((x) => x.lesson)).map((l, i) => [l, i]))
    return all.sort((a, b) => at.get(a.lesson)! - at.get(b.lesson)!)
  }
  return { ...out, wait: order(out.wait.filter((x) => !answered.includes(x.id))), used: order(out.used), away: order(out.away), yours: order(out.yours) }
}
