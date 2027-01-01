// The lessons that come with the app, each in a file of its own: src/model/lessons/<sort>/<name>.ts. What there is of them is known by the names
// of the files, and the words are only fetched once somebody is to read them.

import { type Lesson, readLesson, type Sort, SORTS, type Written } from '../model/lessons'
import { twice } from '../ui/lazy'

const FILES = import.meta.glob<{ default: Written }>('../model/lessons/*/*.ts')
/** What each goes by, and its sort. */
const READY = Object.entries(FILES).flatMap(([path, load]) => {
  const [, sort, id] = /\/([a-z]+)\/([a-z0-9-]+)\.ts$/.exec(path) ?? []
  return SORTS.includes(sort as Sort) ? [{ id, sort: sort as Sort, load }] : []
})
export const readyIds = READY.map((x) => x.id)

let got: Promise<Lesson[]> | undefined
/** All of them, by sort and then from the easiest. One that cannot be read is left out: src/model/lessons.test.ts says which, and why. */
export function readyLessons(): Promise<Lesson[]> {
  got ??= Promise.all(READY.map(async ({ id, sort, load }) => readLesson({ ...(await twice(load)).default, id, sort }).lesson)).then((all) => inOrder(all.filter((x) => x !== undefined)))
  got.catch(() => (got = undefined))
  return got
}
/** Have their words put on the device, and nothing made of them yet. They are all in one file (vite.config.ts), so that any one of them brings the rest. */
export const bringWords = async (): Promise<void> => void (READY[0] && (await twice(READY[0].load)))
/** What is wrong with one of them on the build that it is shown on, slide by slide. */
export async function wrongWith(id: string): Promise<string[]> {
  const x = READY.find((y) => y.id === id)
  if (!x) return ['There is no such lesson.']
  const { default: w } = await x.load()
  const { buildOf } = await import('./build')
  return readLesson({ ...w, id, sort: x.sort }, await buildOf(w.build)).wrong
}

/** By sort, in the order that a trade is learned in, and within that from the easiest. */
export const inOrder = <T extends Pick<Lesson, 'sort' | 'level' | 'title'>>(all: readonly T[]): T[] => [...all].sort((a, b) => SORTS.indexOf(a.sort) - SORTS.indexOf(b.sort) || a.level - b.level || a.title.localeCompare(b.title, 'en-GB'))
