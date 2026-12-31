// What the families of the shelf are written with, so that a chair is a few short lines and not a page.

import type { LibThing, ModelSpec } from '../library'
import { mm, type Again, type P2, type Shape, type V3 } from '../look3'

/** To the millimetre, for sizes that are worked out from one another. */
const fine = <T extends number[]>(v: T) => v.map(mm) as T

type More = Pick<Shape, 'turn' | 'glow' | 'is' | 'again'>
/** A box: how big it is, where its middle is, its colour. `r`: how much is taken off its edges. Everything soft has it, and it costs nothing. */
export const box = (size: V3, at: V3, tone: string, more?: More & { r?: number }): Shape => ({ s: 'box', size: fine(size), at: fine(at), tone, ...more })
/** A rod standing up: how thick it is from its middle, and how long. `turn` [0, 0, 90] lays it across, and [90, 0, 0] from front to back. */
export const rod = (r: number, h: number, at: V3, tone: string, more?: More & { top?: number }): Shape => ({ s: 'rod', r, h: mm(h), at: fine(at), tone, ...more })
export const ball = (size: V3, at: V3, tone: string, more?: More): Shape => ({ s: 'ball', size: fine(size), at: fine(at), tone, ...more })
/** Turned on a lathe: [out from the middle, up], from the bottom up the outside, over the rim and down the inside. */
export const lathe = (pts: P2[], tone: string, { at = [0, 0, 0], ...more }: More & { at?: V3 } = {}): Shape => ({ s: 'lathe', pts: pts.map(fine), at: fine(at), tone, ...more })
/** An outline, [across, up], cut out of a board so thick. */
export const cut = (pts: P2[], d: number, at: V3, tone: string, more?: More): Shape => ({ s: 'push', pts: pts.map(fine), d: mm(d), at: fine(at), tone, ...more })

/** So many of it, each so much further on. */
export const row = (n: number, x: number, y = 0, z = 0): { again: Again[] } => ({ again: [{ n, by: fine([x, y, z]) }] })
/** One at each corner: so far across from the first, and so far out or in. */
export const four = (x: number, z: number): { again: Again[] } => ({ again: [{ n: 2, by: fine([x, 0, 0]) }, { n: 2, by: fine([0, 0, z]) }] })
/** So many of it in a ring round the middle. */
export const ring = (n: number): { again: Again[] } => ({ again: [{ n, round: true }] })

/** A family: which shelf it is on, what it is filed under there, and the letters of its numbers. Gives what writes one of them: its size is across, deep and high. */
export const family =
  (kind: 'item' | 'asset', group: string, code: string) =>
  (id: string, name: string, words: string, [w, d, ht]: V3, more: Partial<Omit<ModelSpec, 't' | 'w' | 'd' | 'ht' | 'code' | 'parts'>> & { v?: number }, parts: Shape[]): LibThing => {
    const { v = 1, ...rest } = more
    return { id, v, kind, name, words, group, spec: { t: 'model', w, d, ht, stands: 'floor', ...rest, code, parts }, made: 'app' }
  }
