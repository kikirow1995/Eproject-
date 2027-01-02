// What is said of a thing that is to be changed: boxes by their names, each with what is to go in it. They are read one by one, and what
// is left over at the end was not understood, and is said to be.

import { num } from './plan'

export type Told = Record<string, unknown>
export const yes = (x: unknown): boolean | undefined => (typeof x === 'boolean' ? x : /^(yes|true|y|1|on)$/i.test(String(x ?? '')) ? true : /^(no|false|n|0|off)$/i.test(String(x ?? '')) ? false : undefined)
export const obj = (x: unknown): Told | undefined => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Told) : undefined)
export const day = (x: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x)) ? String(x) : undefined)

/** A thing as it is just now, to be held against what it is afterwards: it is only said to be changed where it was. */
export const asNow = (x: unknown): string => JSON.stringify(x)

/** Takes from what was said the boxes that are known, and says which were not. */
export class Boxes {
  private left: Set<string>
  /** How many of them went in. */
  n = 0
  constructor(private of: Told) {
    this.left = new Set(Object.keys(of))
  }
  has(k: string) {
    return this.of[k] !== undefined && this.of[k] !== null
  }
  take(k: string): unknown {
    this.left.delete(k)
    return this.of[k]
  }
  text(k: string, put: (x: string) => void) {
    if (!this.has(k)) return
    put(String(this.take(k)).trim())
    this.n++
  }
  num(k: string, put: (x: number) => void, least = 0, most = Infinity) {
    if (!this.has(k)) return
    const n = num(this.take(k))
    if (n !== undefined && n >= least && n <= most) {
      put(n)
      this.n++
    } else this.left.add(k)
  }
  /** One that cannot be read is said to be left over, and not lost without a word. */
  date(k: string, put: (x: string) => void) {
    if (!this.has(k)) return
    const d = day(this.take(k))
    if (d) put(d)
    else this.left.add(k)
  }
  one<T extends string>(k: string, of: readonly T[], put: (x: T) => void) {
    if (!this.has(k)) return
    const said = String(this.take(k)).toLowerCase().replace(/[^a-z0-9]/g, '')
    const hit = of.find((x) => x.toLowerCase().replace(/[^a-z0-9]/g, '') === said)
    if (hit) {
      put(hit)
      this.n++
    } else this.left.add(k)
  }
  bool(k: string, put: (x: boolean) => void) {
    if (!this.has(k)) return
    const b = yes(this.take(k))
    if (b !== undefined) {
      put(b)
      this.n++
    } else this.left.add(k)
  }
  get unknown() {
    return [...this.left]
  }
}
