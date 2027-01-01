// What a thing looks like, worked out from the few shapes that it is written down as: its form in 3D, its outline on the plan and on a
// wall, how big it is, and a picture of it for the menus. All of it is plain sums, so that the plan, the menus, a test and the AI have
// them without the 3D view being loaded.

import type { Form, Rgb } from '../three/heap'
import type { ID } from './types'

export type V3 = [number, number, number]
export type P2 = [number, number]
/** The same again, `n` of them in all: each so much further on, or spread evenly round the upright through the middle. */
export type Again = { n: number; by: V3 } | { n: number; round: true }
/** One shape. Metres from the middle of the foot of the thing: x along its width, y up, z out of its front. `at` is the middle of the shape, but for a lathe, whose heights are its own. */
export type Shape = {
  at: V3
  /** Degrees about x, then y, then z. */
  turn?: V3
  /** '#rrggbb', or 't1' to 't4' for a colour that can be chosen. */
  tone: string
  /** How far it shines of itself, 0 to 1: a screen, a lamp. */
  glow?: number
  /** Of a wired thing: the part that takes the colour of its circuit, or the part that lights up when it is on. */
  is?: 'mark' | 'lamp'
  /** A finish it is covered with. It is drawn in the one colour that the finish is from a way off, and not in its pattern. */
  skin?: ID
  /** A list of these nests: a row of legs, and that row again. */
  again?: Again[]
} & (
  | { s: 'box'; size: V3; /** Edges taken off, metres: costs no more corners than a plain box. */ r?: number }
  | { s: 'rod'; r: number; /** Radius at the top, where it is not the same. */ top?: number; h: number }
  | { s: 'ball'; size: V3 }
  /** Turned on a lathe: [out from the middle, up]. From the bottom up the outside, over the rim and down the inside. */
  | { s: 'lathe'; pts: P2[] }
  /** Cut out of a board `d` thick: its outline, [across, up], of any shape that does not cross itself. */
  | { s: 'push'; pts: P2[]; d: number }
)
export interface Look3 {
  parts: Shape[]
  /** The colours that can be chosen, with what each is called and what it is until somebody chooses. */
  tints?: { name: string; tone: string }[]
}
/** All of a thing that is of one colour, ready to be put on a heap. */
export interface Baked {
  form: Form
  tone: Rgb
  glow?: Rgb
  is?: 'mark' | 'lamp'
}

export const COLOUR = /^#[0-9a-f]{6}$/i
/** What is of this tone is seen through: a shower screen, a fish bowl, the top of a glass table. It is the shelf's own word for glass (shelf/tones.ts), kept here as well so that a drawing does not have to bring the shelf along for it. */
export const CLEAR = '#b9cdd6'
const DEG = Math.PI / 180
/** To the millimetre, and never less than nothing by a hair: -0 and 0 are not the same to everybody. */
export const mm = (n: number): number => Math.round(n * 1000) / 1000 + 0

// ───────────────────────── Colours ─────────────────────────

const lit = new Map<string, Rgb>()
/** A colour as it is worked with in the light. The sum is the one three.js does for `rgb` in heap.ts, so that a chair is the same colour in its picture and in the view. */
export function inLight(c: string): Rgb {
  let t = lit.get(c)
  if (!t) {
    const one = (i: number) => {
      const x = Number.parseInt(c.slice(i, i + 2), 16) / 255
      return x < 0.04045 ? x * 0.0773993808 : (x * 0.9478672986 + 0.0521327014) ** 2.4
    }
    lit.set(c, (t = [one(1), one(3), one(5)]))
  }
  return t
}
/** And back again, to how it is kept in a picture. */
const inPicture = (x: number) => (x < 0.0031308 ? x * 12.92 : 1.055 * x ** 0.41666 - 0.055)

type Tints = readonly string[] | null
/** The colour of a part: what was chosen for it, or what the thing came with. What was chosen is kept on the job and not with the thing, and has not been read as that has. */
const colourOf = (look: Look3, tone: string, tints: Tints): string => {
  const n = /^t([1-4])$/.exec(tone)?.[1]
  const said = n ? [tints?.[+n - 1], look.tints?.[+n - 1]?.tone] : [tone]
  return said.find((c) => typeof c === 'string' && COLOUR.test(c)) ?? '#b9bfc6'
}

// ───────────────────────── Outlines ─────────────────────────

/** Which way it bends at `b` on the way from `a` to `c`: more than nothing to the left. */
const bend = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
/** Twice what an outline goes round: less than nothing where it goes to the right. */
const round2 = (r: readonly P2[]) => r.reduce((s, q, i) => s + r[(i || r.length) - 1][0] * q[1] - q[0] * r[(i || r.length) - 1][1], 0)

/** An outline without the corners that make no difference to it, going round to the left. */
export function tidyLine(ps: readonly P2[]): P2[] {
  const out = [...ps]
  // each is asked again once one beside it has gone, until all of them have been found to matter one after another
  for (let i = 0, good = 0; out.length > 2 && good < out.length; ) {
    i %= out.length
    if (Math.abs(bend(out[(i || out.length) - 1], out[i], out[(i + 1) % out.length])) > 1e-9) {
      i++
      good++
    } else {
      out.splice(i, 1)
      good = 0
      i += out.length - 1
    }
  }
  return round2(out) < 0 ? out.reverse() : out
}

const between = (a: P2, b: P2, p: P2) => Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1])
/** Whether two lines cross. `touch`: or so much as touch. */
function cross(a: P2, b: P2, c: P2, d: P2, touch: boolean): boolean {
  const [p, q, r, s] = [bend(c, d, a), bend(c, d, b), bend(a, b, c), bend(a, b, d)].map((x) => (Math.abs(x) < 1e-9 ? 0 : x))
  if (p * q < 0 && r * s < 0) return true
  return touch && ((!p && between(c, d, a)) || (!q && between(c, d, b)) || (!r && between(a, b, c)) || (!s && between(a, b, d)))
}
/** Whether an outline crosses or touches itself anywhere, so that there is no saying what is inside it. */
export const crossed = (ps: readonly P2[]): boolean => ps.some((a, i) => ps.some((c, j) => j > i + 1 && !(i === 0 && j === ps.length - 1) && cross(a, ps[i + 1], c, ps[(j + 1) % ps.length], true)))

/** An outline cut up into triangles, three of its corners to each by number: one that stands out is cut off, and then the next, until there are three left. It has to go round to the left. */
export function cutUp(ps: readonly P2[]): number[] {
  const left = ps.map((_, i) => i)
  const out: number[] = []
  while (left.length > 2) {
    const n = left.length
    const three = (k: number) => [left[(k || n) - 1], left[k], left[(k + 1) % n]]
    const free = left.findIndex((_, k) => {
      const [i, j, l] = three(k)
      const [a, b, c] = [ps[i], ps[j], ps[l]]
      return bend(a, b, c) > 1e-12 && !left.some((q) => q !== i && q !== j && q !== l && bend(a, b, ps[q]) >= 0 && bend(b, c, ps[q]) >= 0 && bend(c, a, ps[q]) >= 0)
    })
    if (free >= 0) out.push(...three(free))
    // none that can be cut off: what is left is a straight line, or it crossed itself, and the corner is only left out
    left.splice(Math.max(0, free), 1)
  }
  return out
}

/** The line round the outside of some points. */
function hull(ps: readonly P2[]): P2[] {
  const s = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (l: P2[]) => {
    const o: P2[] = []
    for (const q of l) {
      while (o.length > 1 && bend(o[o.length - 2], o[o.length - 1], q) <= 1e-9) o.pop()
      o.push(q)
    }
    return o.slice(0, -1)
  }
  return [...half(s), ...half(s.reverse())]
}

const holds = (r: readonly P2[], p: P2): boolean => {
  let inside = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = [r[j], r[i]]
    if (Math.abs(bend(a, b, p)) < 1e-9 && between(a, b, p)) return true
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}
/** Whether one outline lies wholly within another. */
const covered = (r: readonly P2[], by: readonly P2[]) => r.every((p) => holds(by, p)) && !r.some((a, i) => by.some((c, j) => cross(a, r[(i + 1) % r.length], c, by[(j + 1) % by.length], false)))

// ───────────────────────── The five shapes ─────────────────────────

/** Corners, the way each of them looks, and the triangles between them. */
interface Solid {
  at: number[]
  way: number[]
  ix: number[]
}

/** Few sides to what is thin, more to what is big enough for them to show. */
const sides = (r: number) => (r > 0.15 ? 20 : r > 0.04 ? 12 : 8)
const rings = new Map<number, P2[]>()
/** Places evenly round a circle, [across, forward]. */
const ringOf = (n: number): P2[] => {
  let r = rings.get(n)
  if (!r) rings.set(n, (r = Array.from({ length: n }, (_, i): P2 => [Math.sin((i * 2 * Math.PI) / n), Math.cos((i * 2 * Math.PI) / n)])))
  return r
}

const ENDS = [1, -1]
/** The 24 corners of any block, four to each side of it: towards which end of it each of them is, across, up and out. Two of every three things are made of nothing else. */
const END = [0, 1, 2].flatMap(() => ENDS.flatMap((x) => ENDS.flatMap((y) => ENDS.flatMap((z) => [x, y, z]))))
/** And which way it looks, which is the way that its side does. */
const LOOKS = END.map((e, i) => (i % 3 === Math.floor(i / 24) ? e : 0))
/** The corners of a block. With its edges taken off each side stops short of the next one. */
function corners([w, h, d]: V3, off: number): Pick<Solid, 'at' | 'way'> {
  const half = [w / 2, h / 2, d / 2]
  const c = Math.min(off, half[0] * 0.98, half[1] * 0.98, half[2] * 0.98)
  const at = new Array<number>(72)
  for (let i = 0; i < 72; i++) at[i] = END[i] * (half[i % 3] - (LOOKS[i] ? 0 : c))
  return { at, way: LOOKS }
}
/** The triangles of a block, which are the same for every one: its six sides, and where its edges are off the strips and the corners between them, which cost no corners of their own and are as good as round, since the light runs from one side to the next across them. */
function faces(soft: boolean): number[] {
  const { at } = corners([2, 2, 2], soft ? 0.5 : 0)
  const ix: number[] = []
  const no = (a: number, s: number[]) => a * 8 + (s[0] > 0 ? 0 : 4) + (s[1] > 0 ? 0 : 2) + (s[2] > 0 ? 0 : 1)
  // whichever way round has it looking out from the middle
  const tri = (i: number, j: number, k: number) => {
    const [p, q, r] = [i, j, k].map((n) => at.slice(n * 3, n * 3 + 3))
    const [u, v] = [q, r].map((x) => x.map((e, n) => e - p[n]))
    const out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].reduce((s, e, n) => s + e * (p[n] + q[n] + r[n]), 0)
    ix.push(i, ...(out >= 0 ? [j, k] : [k, j]))
  }
  for (let a = 0; a < 3; a++) {
    const [b, c] = [(a + 1) % 3, (a + 2) % 3]
    const sign = (s: number, u: number, v: number) => {
      const x = [0, 0, 0]
      ;[x[a], x[b], x[c]] = [s, u, v]
      return x
    }
    for (const s of ENDS) {
      const q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => no(a, sign(s, u, v)))
      tri(q[0], q[1], q[2])
      tri(q[0], q[2], q[3])
      if (!soft) continue
      // the edge between this side and the next one round
      for (const u of ENDS) {
        const [p0, p1] = ENDS.map((v) => no(a, sign(s, u, v)))
        const [q0, q1] = ENDS.map((v) => no(b, sign(s, u, v)))
        tri(p0, p1, q1)
        tri(p0, q1, q0)
      }
    }
  }
  if (soft) for (const x of ENDS) for (const y of ENDS) for (const z of ENDS) tri(no(0, [x, y, z]), no(1, [x, y, z]), no(2, [x, y, z]))
  return ix
}
const block: { square?: number[]; soft?: number[] } = {}
const box = (size: V3, r?: number): Solid => ({ ...corners(size, r ?? 0), ix: r ? (block.soft ??= faces(true)) : (block.square ??= faces(false)) })

function rod(r: number, top: number, h: number): Solid {
  const n = sides(Math.max(r, top))
  const s: Solid = { at: [], way: [], ix: [] }
  const slope = (r - top) / h
  const lean = Math.hypot(1, slope)
  // round the side of it, and then over the top and the bottom, each with a flat look of its own
  for (const [rad, y, way] of [[top, h / 2, 0], [r, -h / 2, 0], [top, h / 2, 1], [r, -h / 2, -1]])
    for (const [x, z] of way && !rad ? [] : ringOf(n)) {
      s.at.push(x * rad, y, z * rad)
      s.way.push(...(way ? [0, way, 0] : [x / lean, slope / lean, z / lean]))
    }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    if (top) s.ix.push(i, n + i, j)
    if (r) s.ix.push(n + i, n + j, j)
  }
  for (let i = 1; i + 1 < n; i++) {
    if (top) s.ix.push(n * 2, n * 2 + i, n * 2 + i + 1)
    if (r) s.ix.push(n * (top ? 3 : 2), n * (top ? 3 : 2) + i + 1, n * (top ? 3 : 2) + i)
  }
  return s
}

function ball(size: V3): Solid {
  const n = Math.max(...size) > 0.2 ? 14 : 8
  const rows = Math.round(n * 0.7)
  const s: Solid = { at: [], way: [], ix: [] }
  const put = (...p: number[]) => {
    s.at.push(...p.map((v, i) => (v * size[i]) / 2))
    // stretched one way, it looks the other way the more
    const q = p.map((v, i) => v / size[i])
    const long = Math.hypot(...q)
    s.way.push(...q.map((v) => v / long))
  }
  put(0, 1, 0)
  for (let j = 1; j < rows; j++) for (const [a, b] of ringOf(n)) put(-b * Math.sin((j * Math.PI) / rows), Math.cos((j * Math.PI) / rows), a * Math.sin((j * Math.PI) / rows))
  put(0, -1, 0)
  const last = s.at.length / 3 - 1
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n
    s.ix.push(0, 1 + i, 1 + k, last, last - n + k, last - n + i)
    for (let j = 1; j + 1 < rows; j++) {
      const [a, b] = [1 + (j - 1) * n, 1 + j * n]
      s.ix.push(a + i, b + i, a + k, b + i, b + k, a + k)
    }
  }
  return s
}

/** From the bottom up, whichever way it was written: what goes up the outside of it holds more than what comes down the inside. The other way round it would be drawn inside out. */
const upwards = (pts: P2[]): P2[] => (pts.reduce((s, [x, y], i) => (i ? s + (y - pts[i - 1][1]) * (x * x + x * pts[i - 1][0] + pts[i - 1][0] ** 2) : 0), 0) < 0 ? [...pts].reverse() : pts)

function lathe(given: P2[]): Solid {
  const pts = upwards(given).filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-6)
  const n = sides(Math.max(...pts.map((p) => p[0])))
  const s: Solid = { at: [], way: [], ix: [] }
  /** The way each length of the outline looks, [out, up]: the longer the more it counts at the corner between two. */
  const looks = pts.slice(1).map(([x, y], i): P2 => [y - pts[i][1], pts[i][0] - x])
  /** Where the corners of each point begin: one is enough for a point on the middle line that looks straight up or down. */
  const from = pts.map(([x, y], i) => {
    const [a, b] = [looks[i - 1] ?? [0, 0], looks[i] ?? [0, 0]]
    const both = [a[0] + b[0], a[1] + b[1]]
    // where the outline turns straight back on itself the two come to nothing, and either will do: what looks nowhere has no light on it
    const way = Math.hypot(...both) > 1e-9 ? both : a
    const long = Math.hypot(...way) || 1
    const [out, up] = [way[0] / long, way[1] / long]
    const first = s.at.length / 3
    for (const [c, d] of x || Math.abs(out) > 1e-6 ? ringOf(n) : [[0, 0]]) {
      s.at.push(x * c, y, x * d)
      s.way.push(out * c, up, out * d)
    }
    return { first, one: s.at.length / 3 - first === 1, x }
  })
  for (let j = 1; j < pts.length; j++)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      const [p, q] = [from[j - 1], from[j]]
      const [a, b, c, d] = [p.first + (p.one ? 0 : i), p.first + (p.one ? 0 : k), q.first + (q.one ? 0 : k), q.first + (q.one ? 0 : i)]
      if (p.x) s.ix.push(a, b, d)
      if (q.x) s.ix.push(c, d, b)
    }
  return s
}

function push(given: P2[], d: number): Solid {
  const pts = tidyLine(given)
  const s: Solid = { at: [], way: [], ix: [] }
  const n = pts.length
  if (n < 3) return s
  for (const z of ENDS)
    for (const [x, y] of pts) {
      s.at.push(x, y, (z * d) / 2)
      s.way.push(0, 0, z)
    }
  const cut = cutUp(pts)
  s.ix.push(...cut, ...cut.map((_, i) => n + cut[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]))
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % n]
    const long = Math.hypot(q[0] - p[0], q[1] - p[1])
    const at = s.at.length / 3
    for (const [[x, y], z] of [[p, -1], [q, -1], [q, 1], [p, 1]] as const) {
      s.at.push(x, y, (z * d) / 2)
      s.way.push((q[1] - p[1]) / long, (p[0] - q[0]) / long, 0)
    }
    s.ix.push(at, at + 1, at + 2, at, at + 2, at + 3)
  })
  return s
}

const solid = (x: Shape): Solid => {
  switch (x.s) {
    case 'box':
      return box(x.size, x.r)
    case 'rod':
      return rod(x.r, x.top ?? x.r, x.h)
    case 'ball':
      return ball(x.size)
    case 'lathe':
      return lathe(x.pts)
    case 'push':
      return push(x.pts, x.d)
  }
}

/** Which way round a shape stands, a row of three to each of x, y and z, and where. */
export type Stand = [...V3, ...V3, ...V3, ...V3]
/** Where each one of a shape stands: the first of them, and the rest of its rows and rings. */
export function stands(x: Shape): Stand[] {
  const [sa, sb, sc] = (x.turn ?? [0, 0, 0]).map((q) => Math.sin(q * DEG))
  const [ca, cb, cc] = (x.turn ?? [0, 0, 0]).map((q) => Math.cos(q * DEG))
  let out: Stand[] = [[cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca, ...x.at]]
  for (const g of x.again ?? [])
    out = out.flatMap((m) =>
      Array.from({ length: g.n }, (_, i): Stand => {
        if ('by' in g) return [m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9] + g.by[0] * i, m[10] + g.by[1] * i, m[11] + g.by[2] * i]
        const [s, c] = [Math.sin((i * 2 * Math.PI) / g.n), Math.cos((i * 2 * Math.PI) / g.n)]
        const [across, forward] = [(k: number) => c * m[k] + s * m[k + 6], (k: number) => c * m[k + 6] - s * m[k]]
        return [across(0), across(1), across(2), m[3], m[4], m[5], forward(0), forward(1), forward(2), c * m[9] + s * m[11], m[10], c * m[11] - s * m[9]]
      }),
    )
  return out
}

// ───────────────────────── In 3D ─────────────────────────

/** One that is stretched to nothing one way is flat, and faces that way. */
const FLAT = 1e-6
/** The forms of a thing, one for each colour of it. `by`: stretched so many times across, up and out, where one has been given a size of its own. `finish`: the colour of a finish that a part of it is covered with, where that is to be had. */
export function bake(look: Look3, tints: Tints = [], by: V3 = [1, 1, 1], finish?: (id: ID) => string | undefined): Baked[] {
  const of = new Map<string, { x: Shape; tone: string; list: [Solid, Stand[]][] }>()
  for (const x of look.parts) {
    const cover = x.skin && finish?.(x.skin)
    const tone = cover && COLOUR.test(cover) ? cover : colourOf(look, x.tone, tints)
    const key = `${tone}|${x.glow ?? 0}|${x.is ?? ''}`
    let k = of.get(key)
    if (!k) of.set(key, (k = { x, tone, list: [] }))
    k.list.push([solid(x), stands(x)])
  }
  return [...of.values()].map(({ x, tone, list }) => {
    const form: Form = {
      at: new Float32Array(list.reduce((n, [s, m]) => n + s.at.length * m.length, 0)),
      way: new Float32Array(list.reduce((n, [s, m]) => n + s.at.length * m.length, 0)),
      ix: new Uint32Array(list.reduce((n, [s, m]) => n + s.ix.length * m.length, 0)),
    }
    let [v, i] = [0, 0]
    for (const [s, all] of list)
      for (const m of all) {
        for (const q of s.ix) form.ix[i++] = v / 3 + q
        for (let k = 0; k < s.at.length; k += 3, v += 3) {
          let long = 0
          for (let r = 0; r < 3; r++) {
            form.at[v + r] = (m[r * 3] * s.at[k] + m[r * 3 + 1] * s.at[k + 1] + m[r * 3 + 2] * s.at[k + 2] + m[9 + r]) * by[r]
            const w = (m[r * 3] * s.way[k] + m[r * 3 + 1] * s.way[k + 1] + m[r * 3 + 2] * s.way[k + 2]) / (by[r] || FLAT)
            form.way[v + r] = w
            long += w * w
          }
          long = Math.sqrt(long) || 1
          for (let r = 0; r < 3; r++) form.way[v + r] /= long
        }
      }
    const c = inLight(tone)
    return { form, tone: c, ...(x.glow ? { glow: [c[0] * x.glow, c[1] * x.glow, c[2] * x.glow] } : {}), ...(x.is ? { is: x.is } : {}) }
  })
}

/** How big it is: across, deep and how high it goes, and where the middle and the foot of it are, which ought to be at nothing. */
export function measure(forms: readonly Pick<Baked, 'form'>[]): { w: number; d: number; ht: number; x: number; z: number; foot: number } {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const { form } of forms)
    for (let i = 0; i < form.at.length; i++) {
      const [k, v] = [i % 3, form.at[i]]
      if (v < lo[k]) lo[k] = v
      if (v > hi[k]) hi[k] = v
    }
  if (lo[0] === Infinity) return { w: 0, d: 0, ht: 0, x: 0, z: 0, foot: 0 }
  return { w: mm(hi[0] - lo[0]), d: mm(hi[2] - lo[2]), ht: mm(hi[1]), x: mm((lo[0] + hi[0]) / 2), z: mm((lo[2] + hi[2]) / 2), foot: mm(lo[1]) }
}

// ───────────────────────── Drawn flat ─────────────────────────

/** How far out something turned on a lathe reaches at each height, from the bottom up: what there is to see of it from the side. */
function outside(pts: readonly P2[]): P2[] {
  const ys = [...new Set(pts.map((p) => p[1]))].sort((a, b) => a - b)
  return ys.slice(1).flatMap((hi, i) => {
    const lo = ys[i]
    let [r0, r1] = [0, 0]
    for (let j = 1; j < pts.length; j++) {
      const [p, q] = pts[j - 1][1] < pts[j][1] ? [pts[j - 1], pts[j]] : [pts[j], pts[j - 1]]
      if (p[1] > lo || q[1] < hi) continue
      const at = (y: number) => p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])
      if (at(lo) + at(hi) > r0 + r1) [r0, r1] = [at(lo), at(hi)]
    }
    return [[r0, lo], [r1, hi]] as P2[]
  })
}

/** What is too small to be made out on a drawing, square metres. */
const SPECK = 0.0006
/** What is no odds on a drawing, metres. */
const SLIGHT = 0.04

/**
 * The outlines of the shapes as they are seen from one side, the furthest off first. Each is filled as it is drawn, and so hides what
 * is behind it: no sums are needed to find out what shows. One with nothing left to see of it is left out.
 */
function seen(look: Look3, top: boolean): P2[][] {
  const all: { ring: P2[]; near: number }[] = []
  /** Which way is towards whoever looks, and which goes up or down the drawing. */
  const [near, page] = top ? [1, 2] : [2, 1]
  for (const x of look.parts) {
    const s = solid(x)
    for (const m of stands(x)) {
      const at = (r: number, a: number, b: number, c: number) => m[r * 3] * a + m[r * 3 + 1] * b + m[r * 3 + 2] * c + m[9 + r]
      const flat = (a: number, b: number, c: number): P2 => [mm(at(0, a, b, c)), mm(at(page, a, b, c))]
      const ps: P2[] = []
      let close = -Infinity
      for (let k = 0; k < s.at.length; k += 3) {
        ps.push(flat(s.at[k], s.at[k + 1], s.at[k + 2]))
        close = Math.max(close, at(near, s.at[k], s.at[k + 1], s.at[k + 2]))
      }
      const put = (ring: P2[], over = 0) => void all.push({ ring: tidyLine(ring), near: close + over })
      const upright = Math.abs(m[4]) > 0.999
      // looked at square on, a thing cut out of a board has its own outline, with whatever goes in as well as what stands out, and so it has from anywhere else but its edge where the board is thin
      const facing = Math.abs(m[near * 3 + 2])
      if (x.s === 'push' && (facing > 0.999 || (facing > 0.3 && x.d * Math.sqrt(1 - facing ** 2) < SLIGHT))) put(x.pts.map(([a, b]) => flat(a, b, 0)))
      else if (x.s === 'lathe' && !top && upright) {
        const side = outside(x.pts)
        // its middle line stays where it is whichever way round it has been turned
        const on = ([r, y]: P2, k: number): P2 => [mm(m[9] + r * k), mm(m[10] + y * m[4])]
        put([...side.map((p) => on(p, 1)), ...side.reverse().map((p) => on(p, -1))])
      } else put(hull(ps))
      if (x.s !== 'lathe' || !top || m[4] < 0.5) continue
      // a bowl is seen into: the inside of its rim is drawn as well
      const pts = upwards(x.pts)
      const crest = pts.findIndex((q) => q[1] === Math.max(...pts.map((r) => r[1])))
      const lip = pts.slice(crest + 1).find((q) => q[0] > 0.02 && q[0] < pts[crest][0])
      if (lip) put(hull(ringOf(sides(Math.max(...pts.map((q) => q[0])))).map(([a, c]) => flat(a * lip[0], lip[1], c * lip[0]))), 1e-4)
    }
  }
  const big = all.map((q) => ({ ...q, area: q.ring.length > 2 ? Math.abs(round2(q.ring)) / 2 : 0 })).filter((q) => q.area > 0)
  const fair = big.filter((q) => q.area > SPECK)
  // a thing may be so small that all of it is: then the most of it is what is drawn
  const list = (fair.length ? fair : big.sort((a, b) => b.area - a.area).slice(0, 1)).sort((a, b) => a.near - b.near)
  return list.filter((q, i) => !list.some((o, j) => j > i && o.area >= q.area && covered(q.ring, o.ring))).map((q) => q.ring)
}

/** The thing as it is seen from right above, for the plan, [across, down the page]: its front is at the foot of the page. Where it has been given a symbol of its own, that. */
export const above = (look: Look3 & { above?: P2[][] }): P2[][] => look.above ?? seen(look, true)
/** The thing as it is seen from its front, for the drawing of a wall, [across, up from its foot]. */
export const front = (look: Look3): P2[][] => seen(look, false)

// ───────────────────────── A picture ─────────────────────────

/** As bright as it is, to how it is kept: looked up, since working it out for every dot is most of the work. */
let shades: Uint8ClampedArray | undefined

/**
 * A picture of a thing without a 3D view, four numbers to a dot and nothing where there is nothing: every point of it goes down where it
 * is nearest. `from`: which way whoever looks at it is standing, from the middle of it.
 */
export function picture(parts: readonly Baked[], W: number, H: number, from: V3 = [0.75, 0.62, 1]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4)
  const long = Math.hypot(...from)
  const eye = from.map((v) => v / long)
  const level = Math.hypot(eye[0], eye[2])
  // from right above, the top of the picture is the back of it
  const right = level ? [eye[2] / level, 0, -eye[0] / level] : [1, 0, 0]
  const up = [eye[1] * right[2] - eye[2] * right[1], eye[2] * right[0] - eye[0] * right[2], eye[0] * right[1] - eye[1] * right[0]]
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
  const put = parts.map(({ form: { at } }) => {
    const q = new Float32Array(at.length)
    for (let i = 0; i < at.length; i += 3) {
      const [a, b, c] = [at[i], at[i + 1], at[i + 2]]
      q[i] = a * right[0] + b * right[1] + c * right[2]
      q[i + 1] = -(a * up[0] + b * up[1] + c * up[2])
      q[i + 2] = a * eye[0] + b * eye[1] + c * eye[2]
      x0 = Math.min(x0, q[i])
      x1 = Math.max(x1, q[i])
      y0 = Math.min(y0, q[i + 1])
      y1 = Math.max(y1, q[i + 1])
    }
    return q
  })
  if (x0 === Infinity) return out
  const k = Math.min((W * 0.92) / (x1 - x0 || 1), (H * 0.92) / (y1 - y0 || 1))
  const [ox, oy] = [W / 2 - ((x0 + x1) / 2) * k, H / 2 - ((y0 + y1) / 2) * k]
  const deep = new Float32Array(W * H).fill(-Infinity)
  const bright = (shades ??= Uint8ClampedArray.from({ length: 1025 }, (_, i) => 255 * inPicture(i / 1024)))
  // what is seen through goes on last, over what is behind it
  const clear = parts.map((x) => x.tone === inLight(CLEAR))
  for (const n of [...parts.keys()].sort((a, b) => +clear[a] - +clear[b])) {
    const { form: f, tone, glow } = parts[n]
    const q = put[n]
    const share = clear[n] ? 0.36 : 1
    for (let t = 0; t < f.ix.length; t += 3) {
      const [i, j, l] = [f.ix[t] * 3, f.ix[t + 1] * 3, f.ix[t + 2] * 3]
      const [ax, ay] = [q[i] * k + ox, q[i + 1] * k + oy]
      const [bx, by] = [q[j] * k + ox, q[j + 1] * k + oy]
      const [cx, cy] = [q[l] * k + ox, q[l + 1] * k + oy]
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      // turned away
      if (area >= -1e-6) continue
      const yEnd = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
      const xFrom = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5))
      const xEnd = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); y <= yEnd; y++)
        for (let x = xFrom; x <= xEnd; x++) {
          const [px, py] = [x + 0.5, y + 0.5]
          const u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area
          const v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area
          const w = 1 - u - v
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
          const z = u * q[i + 2] + v * q[j + 2] + w * q[l + 2]
          const at = y * W + x
          if (z <= deep[at]) continue
          if (!clear[n]) deep[at] = z
          const nx = u * f.way[i] + v * f.way[j] + w * f.way[l]
          const ny = u * f.way[i + 1] + v * f.way[j + 1] + w * f.way[l + 1]
          const nz = u * f.way[i + 2] + v * f.way[j + 2] + w * f.way[l + 2]
          const s = 0.42 + 0.58 * Math.max(0, (nx * 0.23 + ny * 0.83 + nz * 0.51) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1))
          const had = out[at * 4 + 3] * (1 - share)
          for (let c = 0; c < 3; c++) out[at * 4 + c] = (bright[Math.min(1024, ((tone[c] * s + (glow?.[c] ?? 0)) * 1024) | 0)] * 255 * share + out[at * 4 + c] * had) / (255 * share + had)
          out[at * 4 + 3] = 255 * share + had
        }
    }
  }
  return out
}
