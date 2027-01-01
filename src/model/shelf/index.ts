// The app's own shelf, as it is fetched: the first time that a job which uses one of its things is opened, or that there is something to
// choose from, so that nobody waits for a hundred sofas before they see their jobs. What is on it is in families.ts. Each thing is read when
// somebody asks for that one, and with the shelf comes what reads those that people have made themselves.
//
// Nothing brings this file in with a plain `import`, or the first page would wait for all of it. It is had through library.ts: `loadShelf`
// fetches it, and `shelfNow` and `libOf` look on it.

import type { LibThing } from '../library'
import type { ID } from '../types'
import { LINES } from './lines'

export { readThing } from '../readthing'

/** As it is for good: what is worked out from a thing is kept for as long as the thing is. */
const still = <T>(x: T): T => {
  if (typeof x !== 'object' || !x) return x
  for (const y of Object.values(x)) still(y)
  return Object.freeze(x)
}

/** Things by their ids. It is a map like any other to whoever has it, and the same thing comes back every time; to go through all of them is to read all of them. */
class Shelf implements ReadonlyMap<ID, LibThing> {
  readonly #all: Map<ID, string | LibThing>
  constructor(lines: string) {
    const start = '{"id":"'.length
    this.#all = new Map(lines.split('\n').map((x) => [x.slice(start, x.indexOf('"', start)), x]))
  }
  get size() {
    return this.#all.size
  }
  has(id: ID) {
    return this.#all.has(id)
  }
  get(id: ID): LibThing | undefined {
    const x = this.#all.get(id)
    if (typeof x !== 'string') return x
    const t = still(JSON.parse(x) as LibThing)
    this.#all.set(id, t)
    return t
  }
  keys() {
    return this.#all.keys()
  }
  *entries(): Generator<[ID, LibThing], undefined> {
    for (const id of this.#all.keys()) yield [id, this.get(id)!]
    return undefined
  }
  *values(): Generator<LibThing, undefined> {
    for (const id of this.#all.keys()) yield this.get(id)!
    return undefined
  }
  [Symbol.iterator]() {
    return this.entries()
  }
  forEach(tell: (t: LibThing, id: ID, all: ReadonlyMap<ID, LibThing>) => void) {
    for (const [id, t] of this) tell(t, id, this)
  }
}

export const SHELF: ReadonlyMap<ID, LibThing> = new Shelf(LINES)
