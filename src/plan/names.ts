// Where the name of each room is written on a plan, on the screen and on paper alike. It looks for somewhere inside the
// room that is clear of the items, the boards, the stairs, the lights and the cables, the nearer the middle the better;
// takes two lines, or a shorter name, where the room is narrow; and is left out where it could not be read.

import { hungOn } from '../geom/doors'
import { clearMiddle, levelBelow, levelWalls, pointInPoly, spotsIn, stairCount, stairLayout, stairRise } from '../geom/geom'
import { wellOf } from '../geom/stairs'
import { roomsIn } from '../geom/regions'
import { marksOver, sideOut } from '../model/doormarks'
import type { Asset, Board, Building, ID, Level, Point, Room, Vec2 } from '../model/types'
import { NAMED_FROM, boardOff, boardWords, equipAt, faceOut, letterAt, nameAt, offWall, sidesOf, spanOf, wordsOut, type WordsAt } from './marks'

/** Something a name is not to be written over: a spot, a line or an outline, and how far out from that it reaches. In metres, the way of the storey. */
export interface Blot {
  /** What it is there for, and which side of that it is. While a room has the same ones in it and no others, its name stays where it is. */
  of: object
  side?: number
  pts: Vec2[]
  r: number
  /** An outline, all of which counts. */
  closed?: boolean
  /** How much it matters: 1 for a line that can still be read across, 10 for something that must not be hidden. */
  cost: number
}

/** The size of the letters in metres, for the scale it is drawn at, and how wide some words come out. */
export interface Lettering {
  size: number
  /** Of the line under the name. */
  sub: number
  wide: (words: string, size: number) => number
}

export interface NameAt {
  /** The middle of it all. */
  x: number
  y: number
  lines: string[]
  sub?: string
  /** The letters it was placed in, of those there were to choose from. */
  t: Lettering
}

const LEAD = 1.12
const tall = (lines: number, sub: boolean, t: Lettering) => lines * LEAD * t.size + (sub ? LEAD * t.sub : 0)
/** The lines of a name with how far down each is written, for letters of any size: the place is kept while the plan is zoomed a little. */
export function rowsOf(n: Pick<NameAt, 'x' | 'y' | 'lines' | 'sub'>, size: number, sub: number): { text: string; y: number; size: number; sub: boolean }[] {
  const top = n.y - tall(n.lines.length, !!n.sub, { size, sub, wide: () => 0 }) / 2
  const rows = n.lines.map((text, i) => ({ text, y: top + size * (LEAD * i + 0.92), size, sub: false }))
  return n.sub ? [...rows, { text: n.sub, y: top + size * LEAD * n.lines.length + sub * 0.92, size: sub, sub: true }] : rows
}

/** About how wide words are in the letters of the screen, for a size of 1. */
export const roughWidth = (words: string, size: number): number =>
  size * [...words].reduce((a, c) => a + (/[iljtfrI.,:;'’ /|-]/.test(c) ? 0.34 : /[mwMW]/.test(c) ? 0.9 : /[A-Z0-9²…]/.test(c) ? 0.68 : 0.59), 0)

/** Broken in two as evenly as its words allow. */
function broken(name: string): string[] | undefined {
  let best: string[] | undefined
  for (const m of name.matchAll(/[ /-]+/g)) {
    // a stroke or a hyphen stays at the end of the first line
    const pair = [name.slice(0, m.index + m[0].trimEnd().length), name.slice(m.index + m[0].length)]
    if (pair[0] && pair[1] && (!best || Math.max(pair[0].length, pair[1].length) < Math.max(best[0].length, best[1].length))) best = pair
  }
  return best
}

const SHORT: [RegExp, string][] = [
  [/\bbedroom\b/i, 'Bed'],
  [/\bbathroom\b/i, 'Bath'],
  [/\bcupboard\b/i, 'Cpd'],
  [/\bcloakroom\b/i, 'Cloaks'],
  [/\bconservatory\b/i, 'Cons'],
  [/(\S+) (room|area)\b/i, '$1'],
  [/ ?[/&+].*$/, ''],
  [/\bkitchen\b/i, 'Kit'],
  [/\butility\b/i, 'Util'],
]
/** A name that would hide more than this of what is drawn is better left out. */
const HIDES = 7
/** How much worse the next smaller letters are: sooner those than a shorter name, or one written over something. */
const SMALLER = 0.45
/** The name as it is shortened on drawings, a bit more each time: Bedroom 1 is Bed 1, and the living room is Living. */
export function shorter(name: string): string[] {
  const out: string[] = []
  let now = name
  for (const [what, by] of SHORT) {
    const next = now.replace(what, by).trim()
    if (next && next !== now) out.push((now = next))
  }
  return out
}

interface Way {
  lines: string[]
  sub?: string
  /** How much worse this is than the name in full with its size under it. */
  worse: number
}
/** Every way of writing a name, the best first. */
function* ways(name: string, sub: string | undefined): Generator<Way> {
  const two = broken(name)
  yield { lines: [name], sub, worse: 0 }
  if (two) yield { lines: two, sub, worse: 0.3 }
  if (sub) yield { lines: [name], worse: 1.2 }
  if (sub && two) yield { lines: two, worse: 1.4 }
  for (const s of shorter(name)) yield { lines: [s], worse: 4.5 }
  const last = shorter(name).pop() ?? name
  for (let n = Math.min(last.length - 2, 12); n > 3; n--) yield { lines: [`${last.slice(0, n).trimEnd()}…`], worse: 6 + (12 - n) * 0.1 }
}

/** How much of the way from a to b is inside a box about c, metres. Asked tens of thousands of times as a plan is zoomed, so nothing is made on the way. */
function inBox(a: Vec2, b: Vec2, c: Vec2, hw: number, hh: number): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  let t0 = 0
  let t1 = 1
  for (let side = 0; side < 4; side++) {
    const p = side === 0 ? -dx : side === 1 ? dx : side === 2 ? -dy : dy
    const q = side === 0 ? a.x - (c.x - hw) : side === 1 ? c.x + hw - a.x : side === 2 ? a.y - (c.y - hh) : c.y + hh - a.y
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return 0
    } else if (p < 0) t0 = Math.max(t0, q / p)
    else t1 = Math.min(t1, q / p)
    if (t0 >= t1) return 0
  }
  return (t1 - t0) * Math.hypot(dx, dy)
}

/** What it costs to write over something: next to nothing at its edge, and all of it in the middle. */
function over(b: Blot, c: Vec2, hw: number, hh: number): number {
  if (b.pts.length === 1) {
    const d = Math.hypot(Math.max(0, Math.abs(b.pts[0].x - c.x) - hw), Math.max(0, Math.abs(b.pts[0].y - c.y) - hh))
    return d < b.r ? b.cost * Math.min(1, 0.3 + (b.r - d) / b.r) : 0
  }
  if (b.closed) {
    let n = 0
    for (let u = -1; u < 2; u++) for (let w = -1; w < 2; w++) if (pointInPoly({ x: c.x + u * hw, y: c.y + w * hh }, b.pts)) n++
    // something small, such as a letter, is missed by those and may be under the words all the same
    let under = 0
    let [x, y] = [0, 0]
    for (const q of b.pts) {
      x += q.x / b.pts.length
      y += q.y / b.pts.length
      if (Math.abs(q.x - c.x) < hw && Math.abs(q.y - c.y) < hh) under++
    }
    if (Math.abs(x - c.x) < hw && Math.abs(y - c.y) < hh) under++
    return b.cost * Math.max(n / 9, under / (b.pts.length + 1))
  }
  let run = 0
  for (let i = 1; i < b.pts.length; i++) run += inBox(b.pts[i - 1], b.pts[i], c, hw + b.r, hh + b.r)
  return run ? b.cost * Math.min(1.5, 0.5 + run / (2 * hw)) : 0
}

const clearOf = (poly: Vec2[], c: Vec2, hw: number, hh: number) => poly.every((a, i) => !inBox(a, poly[(i + 1) % poly.length], c, hw, hh))
const boxFits = (poly: Vec2[], c: Vec2, hw: number, hh: number) => clearOf(poly, c, hw, hh) && pointInPoly(c, poly)

/**
 * The best place in a room for its name, in the first of these letters or, where there is more than one to choose from,
 * a smaller one. `last` is where it was: it stays there unless somewhere else has become clearly better, so that it does
 * not hop about while something is moved through the room. `inner` are the rooms there are inside it: they have names of
 * their own, and this one is written outside them.
 */
export function placeName(poly: Vec2[], name: string, sub: string | undefined, sizes: Lettering[], blots: Blot[], last?: NameAt | null, inner: Vec2[][] = []): NameAt | null {
  if (!name.trim() || poly.length < 3) return null
  const mid = clearMiddle(poly, inner)
  const near = (q: Vec2) => Math.hypot(q.x - mid.x, q.y - mid.y)
  const spots = inner.length ? [mid, ...spotsIn(poly, 14).filter((q) => !inner.some((o) => pointInPoly(q, o))).sort((p, q) => near(p) - near(q))] : spotsIn(poly, 9)
  const span = Math.max(...spots.map(near), 0.1)
  const reach = blots.map((b) => bounds(b.pts, b.r))
  let best: { cost: number; at: NameAt } | undefined
  for (const [i, t] of sizes.entries())
    for (const w of ways(name.trim(), sub)) {
      const worse = w.worse + i * SMALLER
      if (best && best.cost <= worse) break
      // room round it for the edge that is kept clear behind the letters, and for the thickness of the walls
      const hw = Math.max(...w.lines.map((x) => t.wide(x, t.size)), w.sub ? t.wide(w.sub, t.sub) : 0) / 2 + t.size * 0.25
      const hh = tall(w.lines.length, !!w.sub, t) / 2 + t.size * 0.1
      const stay = last && last.lines.join() === w.lines.join() && last.sub === w.sub ? last : undefined
      for (const c of stay ? [stay, ...spots] : spots) {
        const least = worse + (c === stay ? 0 : 0.35) + (near(c) / span) * 0.6
        if (best && least >= best.cost) continue
        if (!boxFits(poly, c, hw + 0.05, hh + 0.05) || inner.some((o) => pointInPoly(c, o) || !clearOf(o, c, hw + 0.05, hh + 0.05))) continue
        const most = Math.min(HIDES, best ? best.cost - least : Infinity)
        let hides = 0
        for (let n = 0; n < blots.length; n++) {
          // what does not come as near as this is under none of it
          const r = reach[n]
          if (r[0] > c.x + hw + HAIR || r[2] < c.x - hw - HAIR || r[1] > c.y + hh + HAIR || r[3] < c.y - hh - HAIR) continue
          if ((hides += over(blots[n], c, hw, hh)) >= most) break
        }
        const cost = least + hides
        if (hides < most) best = { cost, at: { x: c.x, y: c.y, lines: w.lines, ...(w.sub ? { sub: w.sub } : {}), t } }
      }
    }
  return best?.at ?? null
}

const bounds = (pts: Vec2[], r = 0) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const q of pts) {
    x0 = Math.min(x0, q.x)
    y0 = Math.min(y0, q.y)
    x1 = Math.max(x1, q.x)
    y1 = Math.max(y1, q.y)
  }
  return [x0 - r, y0 - r, x1 + r, y1 + r]
}
/** Nothing that can be seen, in metres: more than two sums of the same thing can differ by. */
const HAIR = 1e-9
const meets = (a: number[], b: number[]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

const loose = (r: Room) => !!r.open || r.source === 'zone'
const kept = new WeakMap<Room, { of: unknown[]; at: NameAt | null }>()

/**
 * The names of all the rooms of a storey. Worked out once for a room and kept until something in that room changes, or
 * the plan is zoomed far enough (`band`) for it to come out differently. On paper, with no `band`, nothing is kept.
 * A space inside a room keeps clear of its name too, and the name of a room is not written in a smaller room inside it.
 */
export function roomNames(rooms: Room[], sub: (r: Room) => string | undefined, sizes: Lettering[], blots: Blot[], band?: number): Map<ID, NameAt | null> {
  const out = new Map<ID, NameAt | null>()
  const all = blots.map((b) => ({ b, box: bounds(b.pts, b.r) }))
  const spaces = rooms.filter(loose)
  for (const r of [...rooms.filter((x) => !loose(x)), ...spaces]) {
    const box = bounds(r.poly)
    const near = all.filter((x) => meets(x.box, box)).map((x) => x.b)
    const under = sub(r)
    const inner = roomsIn(rooms, r)
    const of = [band, under, ...inner, ...near.flatMap((b) => [b.of, b.side])]
    const was = band === undefined ? undefined : kept.get(r)
    const same = was && was.of.length === of.length && was.of.every((x, i) => x === of[i])
    const at = same ? was.at : placeName(r.poly, r.name, under, sizes, near, was?.at, inner.map((x) => x.poly))
    if (!same && band !== undefined) kept.set(r, { of, at })
    out.set(r.id, at)
    if (at && spaces.length) {
      const pts = around(at, Math.max(...at.lines.map((x) => at.t.wide(x, at.t.size))) / 2, tall(at.lines.length, !!at.sub, at.t) / 2)
      all.push({ b: { of: at, pts, r: 0, closed: true, cost: 12 }, box: bounds(pts) })
    }
  }
  return out
}

/** A box about its middle, as an outline. */
export const around = (c: Vec2, hw: number, hh: number): Vec2[] => [{ x: c.x - hw, y: c.y - hh }, { x: c.x + hw, y: c.y - hh }, { x: c.x + hw, y: c.y + hh }, { x: c.x - hw, y: c.y + hh }]
/** The words beside something, as an outline: `at` is where they are written, from the middle of its symbol. */
const wordsBox = (c: Vec2, at: WordsAt, w: number, h: number): Vec2[] =>
  around({ x: c.x + at.x + (at.textAnchor === 'start' ? w / 2 : at.textAnchor === 'end' ? -w / 2 : 0), y: c.y + at.y + (at.dominantBaseline === 'hanging' ? h / 2 : at.dominantBaseline === 'auto' ? -h / 2 : 0) }, w / 2, h / 2)

/** The size of the words by an item or a board: undefined where it has none. */
export interface Beside {
  letter?: (it: Point) => { w: number; h: number } | undefined
  name?: (it: Point | Board) => { w: number; h: number } | undefined
  /** From `letterSides`. */
  sides?: Map<ID, number>
}

/** How many times it is looked at again where things are written on the screen, while the plan is made twice the size. */
const BANDS = 4
export const bandOf = (k: number): number => Math.floor(Math.log2(k) * BANDS)
/** The smallest scale of a band, where the letters are the biggest beside what is drawn, and the largest. */
export const scalesOf = (band: number): [number, number] => [2 ** (band / BANDS), 2 ** ((band + 1) / BANDS)]

/** The names by the equipment as the screen has them, for the scales of a band: none where it is too small for them. */
export const KIT_NAMED_FROM = 55
export function kitOnScreen(band: number): ((name: string) => { w: number; h: number }) | undefined {
  const [k0, k1] = scalesOf(band)
  return k1 > KIT_NAMED_FROM ? (name) => ({ w: roughWidth(name, 10 / k0), h: 11 / k0 }) : undefined
}

/** The words by the items and the boards as the screen has them, for the scales of a band. */
export function onScreen(band: number, letters?: Map<ID, string>): Beside {
  const [k0, k1] = scalesOf(band)
  return {
    letter: (it) => (k1 > 24 && letters?.has(it.id) ? { w: roughWidth(letters.get(it.id)!, 11.5 / k0), h: 11.5 / k0 } : undefined),
    name: (it) => {
      const said = 'ways' in it ? k1 > 40 && it.name : k1 > NAMED_FROM && it.label
      return said ? { w: roughWidth(said, 10 / k0), h: 11 / k0 } : undefined
    },
  }
}

type Full = { b: Blot; box: number[] }
const full = (b: Blot): Full => ({ b, box: bounds(b.pts, b.r) })
const inWall = (l: Level): Full[] => levelWalls(l).map((w) => full({ of: w, pts: [w.a, w.b], r: w.thickness / 2, cost: 4 }))
/** Which of the places there are for some words hides the least: the first of them, unless another is clearly better. */
function bestSide(c: Vec2, size: { w: number; h: number }, places: number, at: (side: number) => WordsAt, near: Full[]): { side: number; pts: Vec2[]; cost: number } {
  let best: { cost: number; side: number; pts: Vec2[] } | undefined
  for (let side = 0; side < places && !(best && best.cost <= side * 0.4); side++) {
    const pts = wordsBox(c, at(side), size.w, size.h)
    const box = bounds(pts)
    const mid = { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 }
    const cost = near.reduce((a, x) => (meets(x.box, box) ? a + over(x.b, mid, size.w / 2, size.h / 2) : a), side * 0.4)
    if (!best || cost < best.cost) best = { cost, side, pts }
  }
  return best!
}

/**
 * The side of each item that its letter goes, for `letterAt`: the usual one, unless it would hide another item there, a
 * board or other words, or be lost in a wall. Only those that go somewhere else are in what comes back.
 */
export function letterSides(l: Level, items: Point[], boards: Board[], sym: number, beside: Beside): Map<ID, number> {
  const out = new Map<ID, number>()
  const there = inWall(l)
  const keep = (of: object, pts: Vec2[], r: number, cost: number, closed = false) => there.push(full({ of, pts, r, cost, closed }))
  const middle = (it: Point | Board): Vec2 => {
    const off = 'ways' in it ? boardOff(it, sym, faceOut(l, it)) : offWall(it.kind, it.angle, sym, faceOut(l, it))
    return { x: it.x + off.x, y: it.y + off.y }
  }
  for (const it of [...items, ...boards]) {
    const span = 'ways' in it ? undefined : spanOf(it.kind)
    if (span) keep(it, around(middle(it), span[0] * sym, span[1] * sym), 0, 10, true)
    else keep(it, [middle(it)], sym, 10)
  }
  for (const bd of boards) {
    const name = beside.name?.(bd)
    if (name) keep(bd, wordsBox(middle(bd), boardWords(bd, sym), name.w, name.h), 0, 8, true)
  }
  for (const pt of items) {
    const size = beside.letter?.(pt)
    if (!size) continue
    const mid = middle(pt)
    const about = bounds([mid], sym * 2 + Math.max(size.w, size.h))
    const near = there.filter((x) => meets(x.box, about) && x.b.of !== pt)
    const { side, pts } = bestSide(mid, size, sidesOf(pt.kind), (n) => letterAt(pt.kind, pt.angle, sym, n), near)
    keep(pt, pts, 0, 6, true)
    if (side) out.set(pt.id, side)
  }
  return out
}

type Kit = Pick<Asset, 'id' | 'x' | 'y' | 'w' | 'd' | 'name'>
/** What the equipment of a storey hides, with its names where `named` gives a size for them, on the `sides` they go. */
export const kitBlots = (kit: Kit[], sym: number, named?: (name: string) => { w: number; h: number }, sides?: Map<ID, number>): Blot[] =>
  kit.flatMap((a) => {
    const size = named?.(a.name)
    const side = sides?.get(a.id)
    return [
      { of: a, pts: [{ x: a.x, y: a.y }], r: Math.max(sym * 1.2, Math.min(a.w, a.d) / 2), cost: 10 },
      ...(size ? [{ of: a, side, pts: wordsBox(a, equipAt(sym, side), size.w, size.h), r: 0, closed: true, cost: 6 }] : []),
    ]
  })
/** The same as `letterSides` for the names of the equipment, for `equipAt`. `there` is what else is drawn, from `blotsOf`. */
export function kitSides(l: Level, kit: Kit[], there: Blot[], sym: number, named: (name: string) => { w: number; h: number }): Map<ID, number> {
  const out = new Map<ID, number>()
  const all = [...inWall(l), ...[...there, ...kitBlots(kit, sym)].map(full)]
  for (const a of kit) {
    const size = named(a.name)
    // as far as its name comes from it on any side
    const about = bounds([a], sym * 2 + Math.max(size.w, size.h))
    const { side, pts } = bestSide(a, size, 4, (n) => equipAt(sym, n), all.filter((x) => meets(x.box, about) && x.b.of !== a))
    all.push(full({ of: a, pts, r: 0, closed: true, cost: 6 }))
    if (side) out.set(a.id, side)
  }
  return out
}
/**
 * Where the name of a thing goes that is drawn as big as it is, as on paper: on it, where it goes in, or else under it, beside it or over it,
 * wherever it hides the least. Nowhere, where it would hide too much. `span`: how far across and down it goes, and `gap` how far out from that.
 */
export function onOrBy(l: Level, a: Vec2, span: [number, number], size: { w: number; h: number }, gap: number, there: Blot[]): { at: WordsAt; pts: Vec2[] } | undefined {
  const [across, down] = [span[0] / 2 + gap, span[1] / 2 + gap]
  const places = [wordsOut(Math.PI / 2, down), wordsOut(0, across), wordsOut(Math.PI, across), wordsOut(-Math.PI / 2, down)]
  if (size.w < span[0] && size.h < span[1]) places.unshift({ x: 0, y: 0, textAnchor: 'middle', dominantBaseline: 'middle' })
  const about = bounds([a], Math.max(across, down) + Math.max(size.w, size.h))
  const { side, pts, cost } = bestSide(a, size, places.length, (n) => places[n], [...inWall(l), ...there.map(full)].filter((x) => meets(x.box, about) && x.b.of !== a))
  return cost - side * 0.4 > HIDES ? undefined : { at: places[side], pts }
}

/**
 * What is drawn on a storey that its names keep clear of, for symbols of this size: the items and boards with the words
 * by them, the stairs up from here and down to the storey below, and where the doors open.
 */
export function blotsOf(b: Building, l: Level, items: Point[], boards: Board[], sym: number, beside: Beside = {}): Blot[] {
  const out: Blot[] = []
  const symbol = (it: Point | Board, off: Vec2): Vec2 => {
    const c = { x: it.x + off.x, y: it.y + off.y }
    out.push({ of: it, pts: [c], r: sym * 1.25, cost: 10 })
    return c
  }
  const words = (it: Point | Board, c: Vec2, at: WordsAt, size: { w: number; h: number }, cost: number, side?: number) => out.push({ of: it, side, pts: wordsBox(c, at, size.w, size.h), r: 0, closed: true, cost })
  for (const pt of items) {
    const c = symbol(pt, offWall(pt.kind, pt.angle, sym, faceOut(l, pt)))
    const letter = beside.letter?.(pt)
    const name = beside.name?.(pt)
    const side = beside.sides?.get(pt.id)
    if (letter) words(pt, c, letterAt(pt.kind, pt.angle, sym, side), letter, 5, side)
    if (name) words(pt, c, nameAt(pt.kind, pt.angle, sym, letter?.h), name, 8)
  }
  for (const bd of boards) {
    const c = symbol(bd, boardOff(bd, sym, faceOut(l, bd)))
    const name = beside.name?.(bd)
    if (name) words(bd, c, boardWords(bd, sym), name, 8)
  }
  for (const st of l.stairs ?? []) out.push({ of: st, pts: stairLayout(st, stairCount(st, stairRise(b, l, st))).outline, r: 0, closed: true, cost: 8 })
  const under = levelBelow(b, l)
  for (const st of under?.stairs ?? []) {
    const well = wellOf(b, under!, st)
    if (well) out.push({ of: st, pts: well, r: 0, closed: true, cost: 5 })
  }
  for (const o of l.openings) {
    const over = marksOver(o, 0.13, sideOut(levelWalls(l), o))
    if (over) out.push({ of: o, pts: over, r: 0, closed: true, cost: 1.5 })
    else if (o.kind === 'door') {
      const [ux, uy] = [Math.cos(o.angle), Math.sin(o.angle)]
      const [nx, ny] = [-Math.sin(o.angle) * (o.swing ? -1 : 1), Math.cos(o.angle) * (o.swing ? -1 : 1)]
      for (const { end, long } of hungOn(o)) {
        // from its hinges along the doorway, and out into the room
        const at = (u: number, n: number) => {
          const s = end * (o.width / 2 - u * long)
          return { x: o.x + ux * s + nx * n * long, y: o.y + uy * s + ny * n * long }
        }
        out.push({ of: o, pts: [at(0, 0), at(0, 1), at(0.71, 0.71), at(1, 0)], r: 0, closed: true, cost: 1.5 })
      }
    }
  }
  return out
}
