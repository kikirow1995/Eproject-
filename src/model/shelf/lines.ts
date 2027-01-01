// All that is on the shelf, written down with a line to each thing. A furnished house has sixty of the two thousand, and to make every one
// of them out of its shapes takes a phone more than a second. So the app is built with only what `LINES` comes to in place of this file
// (`shelfLines` in vite.config.ts), without any of the families, and no more of it is read than is asked for (index.ts). Run as it is written
// here, in a test or while it is being worked on, it is the same lines, made there and then.

import type { LibThing } from '../library'
import * as families from './families'
import written from './families.ts?raw'

const lists: Record<string, unknown> = families

/** In the order that families.ts has them in, wherever this is run: of two that answer to a word as well as one another, the first is found first. The id comes first on a line. */
export const LINES: string = [...written.matchAll(/^export \{ (\w+) \}/gm)]
  .flatMap(([, name]) => lists[name] as LibThing[])
  .map(({ id, ...t }) => JSON.stringify({ id, ...t }))
  .join('\n')
