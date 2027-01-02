// Doors and windows as they are built: the frame in its hole, what hangs in it, the glass, and the way it opens.
//
// `joinery(into, o, hole)` makes any one of them, whatever its style, in an ordinary wall or in a wall of glass, and is all that whoever has
// a hole in a wall need call. Of one that somebody has opened or shut it makes only what stays where it is: `leaves(into, o, hole, open)`
// makes the rest, as far open as it is told, and `Doors` keeps that by itself and draws it again while it goes. `fitted` does all of it for a
// storey. A door or a window of which nothing is said is the same to the last corner as it has always been.
//
// How deep something is in the wall is measured in from the face that is out of doors, or that a door indoors swings to: `k.in(0)` is that
// face, and `k.in(thick)` the one inside.

import * as THREE from 'three'
import { headLine, riseOf, underArch } from '../geom/arch'
import { hungOn, roomBehind } from '../geom/doors'
import { GLASS_WALL, throughWall, v, type WallSeg } from '../geom/geom'
import { colour } from '../model/fields'
import { barsIn, FOLDED, howOpen, isGarageDoor, JAMB, lightsOf, roundOf, slides, STYLE, styleOf } from '../model/openstyles'
import type { Building, ID, Level, Opening, OpeningStyle, Vec2 } from '../model/types'
import { facedSide, glassAt, glassTop } from './glass'
import { formOf, Heap, rgb, type Rgb } from './heap'
import { leavesOf } from './inside'
import { mergedMesh } from './mesh'
import type { Paint } from './paint'
import { mapped, placed, plate, prism, toShape } from './solid'

/** What one is put down into: what is seen from out of doors, what is lost sight of from a way off, the glass, and the glass that nothing is seen through. */
export interface Into {
  outer: Heap
  small: Heap
  clear: THREE.BufferGeometry[]
  frosted: THREE.BufferGeometry[]
  /** What is faced as the walls of the house are: under a bay. Not given, and it is boarded. */
  facing?: THREE.BufferGeometry[]
}

/** The hole that one goes in. */
export interface Hole {
  /** How thick the wall is. */
  thick: number
  /** Which side of it is out of doors: 1 is to the right of the way that the opening was drawn, as the plan is looked at, and 0 is neither. */
  so: -1 | 0 | 1
  /** The ceiling, over the floor that it stands on, and that floor over the ground. */
  high: number
  lift: number
  /** The walls that a door standing open might meet. */
  walls: WallSeg[]
  /** It is the front door. */
  front?: boolean
  /** The wall is faced on the outside, and with what goes with a lintel of stone. */
  faced?: boolean
  brick?: boolean
  /** It is let into a wall of glass, the frame of which is this colour. There is no plaster to finish off round it. */
  glass?: { colour?: string }
  /** There is an arch over it. */
  arched?: boolean
}

const WHITE = rgb(0xfaf8f4)
const OFF_WHITE = rgb(0xe9e7e1)
const OAK = rgb(0xc79f6e)
const OAK_DEEP = rgb(0xb98f5e)
const STEEL = rgb(0xaeb4bb)
const PAINT = rgb(0x35586e)
const PAINT_DEEP = rgb(0x2d4c60)
const SHEET = rgb(0x6a7582)
const SHEET_DEEP = rgb(0x5b6572)
const CILL = rgb(0xd2cbbd)
const PALE_GLASS = rgb(0xb7d2e0)
const DARK = rgb(0x2b2f34)
const ZINC = rgb(0x9da4aa)
const LEAD = rgb(0x767e85)
const CONCRETE = rgb(0xb3aea4)

/** The width of the wood round a doorway. */
export const CASING = 0.06
/** How thick a door is. */
const LEAF = 0.042
/** Where a stable door is cut across. */
export const CUT = 1.05

/** What each is painted until somebody chooses, where that is not white: a colour that it is often seen in. */
const USUAL: Partial<Record<OpeningStyle, number>> = { stable: 0x6b7f74, bifold: 0x383e42, shopdoor: 0x3b4247, shopfront: 0x3b4247, roller: 0xb9bec2, sectional: 0x4a5157, sidehung: 0x35586e }
/** Those that are of one colour all over, the frame as well. The rest are a door of that colour in a white frame. */
const ALL_OVER: ReadonlySet<OpeningStyle> = new Set<OpeningStyle>(['glazed', 'french', 'bifold', 'sliding', 'shopdoor', 'casement', 'sash', 'fixed', 'tilt', 'louvre', 'shopfront', 'bay', 'bow'])

/** A colour, and the one that its grooves are seen in: darker, and more so where it is dark itself. */
function shades(c: string | number): [Rgb, Rgb] {
  const [r, g, b] = rgb(c)
  return [rgb(c), rgb(c, 0.21 * r + 0.72 * g + 0.07 * b > 0.4 ? 0.84 : 0.7)]
}

type Turned = THREE.Matrix4
type Bench = NonNullable<ReturnType<typeof bench>>

/** All that is needed to make one: its measurements, its colours, and the ways that its pieces are put down. Nothing, where there is no room for one. */
function bench(into: Into, o: Opening, hole: Hole) {
  const { thick, so, high } = hole
  const half = thick / 2
  const d = v(Math.cos(o.angle), Math.sin(o.angle))
  const at = placed(o, d)
  const [hw, y0, y1] = [o.width / 2, o.sill, Math.min(high, o.sill + o.height)]
  if (y1 - y0 < 0.1 || hw < 0.1) return undefined
  const style = styleOf(o, { outside: so !== 0, front: hole.front, high })!
  const said = style === o.style
  const heap = so ? into.outer : into.small
  const hung = o.swing === 'other' ? -1 : 1
  const face = so || hung
  const own = colour(o.colour)
  const round = colour(hole.glass?.colour)
  // in a white conservatory the doors are white like the rest of it, though they are mostly grey in brick
  const usual = said && !hole.glass ? USUAL[style] : undefined
  /** The frame, and what is in it: what was chosen, or else what goes with the glass that it is let into, or what is usual for one. */
  const rim = shades((ALL_OVER.has(style) ? (own ?? round ?? usual) : round) ?? 0xfaf8f4)[0]
  const tone = shades(own ?? (ALL_OVER.has(style) || style === 'half' ? round : undefined) ?? usual ?? 0xfaf8f4)

  const put = (m: Turned, x0: number, a0: number, z0: number, x1: number, a1: number, z1: number, c: Rgb, to = heap) =>
    to.block(m, Math.min(x0, x1), Math.min(a0, a1), Math.min(z0, z1), Math.max(x0, x1), Math.max(a0, a1), Math.max(z0, z1), c)
  /** Two uprights and a head between them, and a rail along the bottom where there is one. */
  const frame = (m: Turned, x0: number, x1: number, a0: number, a1: number, z0: number, z1: number, wide: number, foot: number, c = rim, head = wide) => {
    put(m, x0, a0, z0, x0 + wide, a1, z1, c)
    put(m, x1 - wide, a0, z0, x1, a1, z1, c)
    put(m, x0 + wide, a1 - head, z0, x1 - wide, a1, z1, c)
    if (foot) put(m, x0 + wide, a0, z0, x1 - wide, a0 + foot, z1, c)
  }
  const pane = (m: Turned, x0: number, x1: number, a0: number, a1: number, z: number) => {
    const flat = (from: number, to: number) => (o.frosted ? into.frosted : into.clear).push(plate([[from, a0], [to, a0], [to, a1], [from, a1]].map(([x, y]) => new THREE.Vector3(x, y, z)), 0).applyMatrix4(m))
    flat(x0, x1)
    // a sheet of it is seen from one side only, and a plain one never has been from the other
    if (said || o.frosted) flat(x1, x0)
  }
  /** The glass in a frame, and whatever bars there are across it. */
  const light = (m: Turned, x0: number, x1: number, a0: number, a1: number, z: number, c = rim, deep = 0.012) => {
    pane(m, x0 - 0.01, x1 + 0.01, a0 - 0.01, a1 + 0.01, z)
    const [up, across] = barsIn(o.bars, x1 - x0, a1 - a0)
    for (let i = 1; i <= up; i++) put(m, x0 + ((x1 - x0) * i) / (up + 1) - 0.011, a0, z - deep, x0 + ((x1 - x0) * i) / (up + 1) + 0.011, a1, z + deep, c)
    for (let i = 1; i <= across; i++) put(m, x0, a0 + ((a1 - a0) * i) / (across + 1) - 0.011, z - deep, x1, a0 + ((a1 - a0) * i) / (across + 1) + 0.011, z + deep, c)
  }
  /** A frame with glass in it. */
  const glazed = (m: Turned, x0: number, x1: number, a0: number, a1: number, z0: number, z1: number, wide: number, foot = wide, c = rim, head = wide) => {
    frame(m, x0, x1, a0, a1, z0, z1, wide, foot, c, head)
    light(m, x0 + wide, x1 - wide, a0 + foot, a1 - head, (z0 + z1) / 2, c)
  }
  /** Something flat whatever its outline: along the wall and in from its face, between two heights. */
  const slab = (pts: Vec2[], a0: number, a1: number, c: Rgb, to = heap) => {
    const g = prism(pts.map((q) => v(o.x + d.x * q.x - d.y * face * (half - q.y), o.y + d.y * q.x + d.x * face * (half - q.y))), a0, a1)
    if (g) to.add(formOf(g), { x: 0, y: 0, z: 0, turn: 0 }, c)
  }
  /** What stands in the wall, seen from the end: from one place to another, each so deep in and so high up. x is along the wall, y from the one to the other, and z out from what is its outer face when it is upright. */
  const tilted = (from: [deep: number, up: number], to: [deep: number, up: number]): Turned => {
    const [k, y] = [to[0] - from[0], to[1] - from[1]]
    const L = Math.hypot(k, y) || 1
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(face, 0, 0), new THREE.Vector3(0, y / L, (-face * k) / L), new THREE.Vector3(0, k / L, (face * y) / L))
    return at.clone().multiply(m.setPosition(0, from[1], face * (half - from[0])))
  }
  /** What stands upright, turned on plan: from one place to another, each so far along and so deep in. x is along it, and z to its left. */
  const turned = (from: Vec2, to: Vec2): Turned => {
    const [x, z] = [to.x - from.x, -face * (to.y - from.y)]
    const L = Math.hypot(x, z) || 1
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(x / L, 0, z / L), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-z / L, 0, x / L))
    return at.clone().multiply(m.setPosition(from.x, 0, face * (half - from.y)))
  }
  return { into, o, hole, style, said, heap, thick, half, so, high, hw, y0, y1, hung, face, at, rim, tone, own, put, frame, pane, light, glazed, slab, tilted, turned, in: (deep: number) => face * (half - deep) }
}

/** How far in from the outside of a wall the frame in an opening is set. `out` is which side of the opening, as it was drawn, is out of doors. */
export function revealOf(o: Opening, thick: number, out: number): number {
  if (o.kind === 'gap') return thick
  // a bay is outside of the wall altogether, and what is seen through it is the plaster of the room
  if (o.kind === 'window') return roundOf(o).length ? 0.002 : 0.045
  if (o.style === 'roller' || o.style === 'sectional') return thick
  if (o.style === 'upover' || o.style === 'bifold' || o.style === 'sliding') return DEEP
  // a door is at the side of the wall it swings to
  return (o.swing === 'other' ? -1 : 1) === out ? 0.002 : Math.max(0.002, thick - 0.1)
}
/** How deep in the wall the frames are that are neither at the one side of it nor at the other. */
const DEEP = 0.045

// ───────────────────────── One of them ─────────────────────────

/** Whether somebody has opened or shut it: it can be worked, and what of it moves is kept apart from what does not. */
export const isWorked = (o: Opening): boolean => o.kind === 'door' && typeof o.open === 'number'

/** A door or a window in its hole, whole, or all of it but what moves. */
export function joinery(into: Into, o: Opening, hole: Hole) {
  const k = o.kind === 'gap' ? undefined : bench(into, o, hole)
  if (!k) return
  // no higher than the wall that it is in: over glass that goes right up there is nothing for one to carry
  const over = Math.min(k.y1 + 0.15, hole.high)
  if (k.so && !hole.arched && hole.faced && hole.brick && !roundOf(o).length && k.style !== 'shopfront' && over - k.y1 > 0.04) k.put(k.at, -k.hw - 0.11, k.y1, k.so * (k.half + 0.01), k.hw + 0.11, over, k.so * (k.half + 0.022), CILL)
  if (o.kind === 'window') return void (WINDOWS[k.style] ?? casement)(k)
  ;(FRAMES[k.style] ?? doorFrame)(k)
  if (!isWorked(o)) hang(k)
}

/** What of a door moves, as far open as it is told: 0 is shut, and 1 as far as it goes. */
export function leaves(into: Into, o: Opening, hole: Hole, open: number) {
  const k = o.kind === 'door' ? bench(into, o, hole) : undefined
  if (k) hang(k, open)
}

const hang = (k: Bench, open?: number) => (LEAVES[k.style] ?? swung)(k, open)
const share = (open: number | undefined): number => howOpen({ open })

// ───────────────────────── Doors that are hung ─────────────────────────

/** The frame of a door that is hung, the casing round it indoors, and what is stepped over on the way out. */
function doorFrame(k: Bench) {
  const { at, hw, y1, half, hung, so, o } = k
  k.frame(at, -hw, hw, 0, y1, so ? hung * (half - 0.1) : -half - 0.002, hung * (half + 0.002), 0.035, 0)
  // what it shuts against: without it there is daylight all the way round
  if (isWorked(o)) k.frame(at, -hw + 0.03, hw - 0.03, 0, y1 - 0.03, hung * (half - 0.062), hung * (half - LEAF - 0.003), 0.02, 0)
  if (!isGarageDoor(o)) casing(k)
  if (so) k.put(at, -hw, 0, hung * (half - 0.11), hw, 0.022, hung * (half + 0.03), STEEL)
  if (isGarageDoor(o)) drive(k)
}

/** The wood round a doorway, on whichever sides of it are indoors. */
function casing({ at, hw, y1, half, so, high, hole, put, into }: Bench) {
  if (hole.glass) return
  for (const side of [-1, 1]) {
    if (side === so) continue
    const [z0, z1] = [side * half, side * (half + 0.014)]
    const top = Math.min(high - 0.01, y1 + CASING - 0.01)
    for (const x of [-1, 1]) put(at, x * (hw - 0.012), 0, z0, x * (hw + CASING), top, z1, WHITE, into.small)
    put(at, -hw + 0.012, y1 - 0.012, z0, hw - 0.012, top, z1, WHITE, into.small)
  }
}

/** The floor of a garage goes on through its doorway. */
const drive = (k: Bench) => k.put(k.at, -k.hw, 0, k.in(-0.02), k.hw, 0.011, k.in(k.thick), CONCRETE)

/** A leaf of a door, or a part of one: from where it is hung to its other edge, between two heights. */
interface Board {
  m: Turned
  /** Which way it is thick from the line that it is hung on, and how far it is to its other edge. */
  side: number
  L: number
  a0: number
  top: number
  /** It is the one of a pair with the handle on, or the only one. */
  first: boolean
}

/** Doors that are hung at one side, each on its own or as a pair. */
function swung(k: Bench, open?: number) {
  const { o, thick, hung, y1, style } = k
  const top = y1 - 0.045
  // the upper half of a stable door goes first, and the lower one only once that is open
  const parts: [number, number, number | undefined][] =
    style === 'stable' && top > CUT + 0.3
      ? [[0.01, CUT - 0.004, open === undefined ? undefined : Math.max(0, open - 0.5) * 2], [CUT + 0.004, top, open === undefined ? undefined : Math.min(1, open * 2)]]
      : [[0.01, top, open]]
  const ends = hungOn(o)
  for (const [a0, a1, far] of parts)
    leavesOf(o, thick, k.hole.walls, far).forEach((leaf, i) => {
      const board: Board = { m: placed(leaf.hinge, leaf.dir), side: ends[i].end * hung, L: leaf.long, a0, top: a1, first: i === 0 }
      ;(FACES[style] ?? panelled)(k, board)
    })
}

/** The ways that a leaf is put together: a block somewhere in the thickness of it, one that shows on both of its faces, and one on the face that is indoors or on the other. */
function onLeaf({ put, so, hung }: Bench, { m, side, L, top }: Board) {
  const slab = (x0: number, a0: number, x1: number, a1: number, z0: number, z1: number, c: Rgb) => put(m, x0, a0, side * z0, x1, a1, side * z1, c)
  const both = (x0: number, a0: number, x1: number, a1: number, c: Rgb, proud = 0.002) => slab(x0, a0, x1, a1, -proud, LEAF + proud, c)
  const stiles = (w: number, c: Rgb, a0 = 0.01) => {
    slab(0, a0, w, top, 0, LEAF, c)
    slab(L - w, a0, L, top, 0, LEAF, c)
    slab(w, top - w, L - w, top, 0, LEAF, c)
  }
  // shut, it is let into the wall from the face of it that it swings to: that face of the leaf is the outer one if it opens outwards
  const outward = hung === (so || hung)
  const on = (outside: boolean, x0: number, a0: number, x1: number, a1: number, c: Rgb, proud: number) => (outside === outward ? slab(x0, a0, x1, a1, -proud, 0.001, c) : slab(x0, a0, x1, a1, LEAF - 0.001, LEAF + proud, c))
  return { slab, both, stiles, on }
}

/** A handle on each face, on a plate. `behind`: what the bar between the two of them goes through. */
function lever(k: Bench, q: Board, behind: Rgb) {
  const { slab, both } = onLeaf(k, q)
  const { L } = q
  both(L - 0.085, 0.95, L - 0.045, 1.12, STEEL, 0.006)
  both(L - 0.17, 1.02, L - 0.055, 1.04, STEEL, 0.045)
  slab(L - 0.17, 1.02, L - 0.075, 1.04, -0.032, 0.074, behind)
}

/** What a door that is not white is painted: what was chosen, or blue outside and oak indoors. */
const wood = ({ own, so, tone }: Bench): [Rgb, Rgb] => (own ? tone : so ? [PAINT, PAINT_DEEP] : [OAK, OAK_DEEP])

function panelled(k: Bench, q: Board) {
  const { slab, both } = onLeaf(k, q)
  const { L, top } = q
  const [main, deep] = wood(k)
  slab(0, 0.01, L, top, 0, LEAF, main)
  if (k.said && L > 0.3) {
    // three rows of panels, two to a row where there is the width for it, each with a field that stands up from its edges
    const sides = L > 0.5 ? [[0.11, L / 2 - 0.05], [L / 2 + 0.05, L - 0.11]] : [[0.1, L - 0.1]]
    const rows = top > 1.7 ? [[0.2, 0.84], [1.02, top - 0.5], [top - 0.39, top - 0.11]] : [[0.2, top * 0.46], [top * 0.54, top - 0.11]]
    rows.forEach(([a0, a1], i) => {
      for (const [x0, x1] of sides) {
        const lit = k.so !== 0 && i === rows.length - 1
        both(x0, a0, x1, a1, lit ? PALE_GLASS : deep)
        if (!lit) both(x0 + 0.03, a0 + 0.03, x1 - 0.03, a1 - 0.03, main, 0.005)
      }
    })
    if (k.hole.front && k.so && q.first) both(L / 2 - 0.13, 0.9, L / 2 + 0.13, 0.96, STEEL, 0.007)
  } else {
    const [from, rows] = k.so ? [0.13, [[0.18, 0.62], [0.76, 1.2], [1.34, top - 0.16]]] : [0.12, [[0.2, 0.86], [1, top - 0.13]]]
    for (const [a0, a1] of rows) if (a1 - a0 > 0.1) both(from, a0, L - from, a1, a0 > 1.3 ? PALE_GLASS : deep)
  }
  lever(k, q, main)
}

function flush(k: Bench, q: Board) {
  const { slab } = onLeaf(k, q)
  const [main] = wood(k)
  slab(0, 0.01, q.L, q.top, 0, LEAF, main)
  lever(k, q, main)
}

function halfGlazed(k: Bench, q: Board) {
  const { slab, both, stiles } = onLeaf(k, q)
  const { m, side, L, top } = q
  const [main, deep] = k.own ? k.tone : [WHITE, OFF_WHITE]
  stiles(0.1, main)
  slab(0.1, 0.01, L - 0.1, 1.02, 0, LEAF, main)
  both(0.17, 0.16, L - 0.17, 0.86, deep)
  k.light(m, 0.1, L - 0.1, 1.01, top - 0.1, side * 0.02, main, 0.02)
  lever(k, q, main)
}

function allGlass(k: Bench, q: Board) {
  const { slab, stiles } = onLeaf(k, q)
  const { m, side, L, top } = q
  const main = k.own || k.so || !k.said ? k.rim : OAK
  stiles(0.09, main)
  slab(0.09, 0.01, L - 0.09, 0.2, 0, LEAF, main)
  k.light(m, 0.09, L - 0.09, 0.19, top - 0.09, side * 0.02, main, 0.02)
  lever(k, q, !k.said && k.hole.front && k.so ? PAINT : main)
}

/** Boards side by side, on three ledges at the back of them. */
function boarded(k: Bench, q: Board, main: Rgb, deep: Rgb, ledges: number[]) {
  const { slab, both, on } = onLeaf(k, q)
  const { L, a0, top } = q
  slab(0, a0, L, top, 0, LEAF, main)
  const n = Math.max(2, Math.round(L / 0.12))
  for (let i = 1; i < n; i++) both((L * i) / n - 0.0035, a0 + 0.004, (L * i) / n + 0.0035, top - 0.004, deep, 0.0015)
  for (const a of ledges) on(false, 0.03, a, L - 0.03, a + 0.11, main, 0.024)
}

function stable(k: Bench, q: Board) {
  const { both, on } = onLeaf(k, q)
  const { L, a0, top } = q
  const lower = a0 < 0.5
  boarded(k, q, ...k.tone, lower ? [0.14, top - 0.2] : [a0 + 0.05, top - 0.17])
  if (lower) {
    both(0, top - 0.03, L, top - 0.001, k.tone[1], 0.012)
    return lever(k, q, k.tone[0])
  }
  // a bolt, to hold the two halves together
  on(false, L - 0.16, a0 + 0.02, L - 0.13, a0 + 0.2, STEEL, 0.034)
}

function steel(k: Bench, q: Board) {
  const { slab, both, on } = onLeaf(k, q)
  const { L, top } = q
  const [main, deep] = k.own ? k.tone : [SHEET, SHEET_DEEP]
  slab(0, 0.01, L, top, 0, LEAF, main)
  if (k.said && L < 1.6 && top < 2.6) {
    for (const [x0, a0, x1, a1] of [[0.07, 0.3, 0.078, top - 0.08], [L - 0.078, 0.3, L - 0.07, top - 0.08], [0.07, top - 0.088, L - 0.07, top - 0.08]]) both(x0, a0, x1, a1, deep)
    both(0.02, 0.03, L - 0.02, 0.26, ZINC, 0.003)
    lever(k, q, main)
    // the bar that it is pushed open by, on the way out
    if (k.so) on(false, 0.12, 1, L - 0.2, 1.05, ZINC, 0.05)
    return
  }
  const n = Math.max(2, Math.round(L / 0.3))
  for (let i = 0; i < n; i++) both((L * (i + 0.3)) / n, 0.05, (L * (i + 0.42)) / n, top - 0.04, deep, 0.004)
}

function shopDoor(k: Bench, q: Board) {
  const { slab, both, stiles } = onLeaf(k, q)
  const { m, side, L, top } = q
  stiles(0.06, k.rim)
  slab(0.06, 0.01, L - 0.06, 0.24, 0, LEAF, k.rim)
  k.light(m, 0.06, L - 0.06, 0.24, top - 0.06, side * 0.02, k.rim, 0.02)
  // a long handle to pull it by, held off it at both ends
  for (const a of [0.86, 1.4]) both(L - 0.05, a, L - 0.025, a + 0.025, STEEL, 0.05)
  slab(L - 0.052, 0.8, L - 0.022, 1.48, -0.066, -0.04, STEEL)
  slab(L - 0.052, 0.8, L - 0.022, 1.48, LEAF + 0.04, LEAF + 0.066, STEEL)
}

function sideHung(k: Bench, q: Board) {
  const { both, on } = onLeaf(k, q)
  const { L, top } = q
  boarded(k, q, ...k.tone, [0.18, 1.02, top - 0.24])
  for (const a of [0.2, 1.04, top - 0.22]) on(true, 0.005, a, Math.min(L * 0.62, 0.6), a + 0.045, DARK, 0.009)
  panes(k.o, 0.1, L - 0.1, (x0, x1) => both(x0, top - 0.56, x1, top - 0.32, PALE_GLASS, 0.004))
  if (q.first) on(true, L - 0.09, 1, L - 0.05, 1.16, DARK, 0.03)
}

/** The small windows in a row across a garage door: as many as there are bars asked for. */
function panes(o: Opening, x0: number, x1: number, each: (x0: number, x1: number) => void) {
  const n = typeof o.bars === 'number' && o.bars >= 1 ? Math.min(6, Math.round(o.bars)) : 0
  const w = (x1 - x0) / Math.max(1, n)
  for (let i = 0; i < n; i++) each(x0 + w * i + Math.min(0.05, w * 0.12), x0 + w * (i + 1) - Math.min(0.05, w * 0.12))
}

const FACES: Partial<Record<OpeningStyle, (k: Bench, q: Board) => void>> = { panel: panelled, flush, half: halfGlazed, glazed: allGlass, french: allGlass, stable, steel, shopdoor: shopDoor, sidehung: sideHung }

// ───────────────────────── Doors that fold and slide ─────────────────────────

/** How deep the frame of one is, from a little way in from the outside. */
const TRACK = 0.12

/** The frame that leaves run in, with a track at the top and one that is stepped over. */
function trackFrame(k: Bench) {
  const { at, hw, y1, thick } = k
  const from = Math.min(DEEP, Math.max(0, thick - TRACK) / 2)
  k.frame(at, -hw, hw, 0, y1, k.in(from), k.in(Math.min(thick, from + TRACK)), JAMB, 0)
  k.put(at, -hw, 0, k.in(from - 0.03), hw, 0.022, k.in(Math.min(thick, from + TRACK)), STEEL)
  casing(k)
}
/** The middle of the frame, so deep in. */
const track = (k: Bench): number => Math.min(DEEP, Math.max(0, k.thick - TRACK) / 2) + TRACK / 2

/** Leaves that fold against one another, two and two, along to the side that they are hung on. */
function folding(k: Bench, open?: number) {
  const { o, hw, y1, face, hung } = k
  const n = lightsOf(o)
  const end = o.hinge ? 1 : -1
  const each = (2 * (hw - JAMB)) / n
  const shut = share(open)
  const turn = Math.acos(1 - shut)
  const [along, out] = [each * Math.cos(turn), each * Math.sin(turn)]
  // out of the wall on the side that it swings to: less of `in` is further out
  const way = hung === face ? -1 : 1
  for (let i = 0; i < n; i++) {
    // folded up they stand side by side, each as thick as it is
    const x = end * (hw - JAMB) - end * (i * along + (i + 0.5) * FOLDED * Math.sin(turn))
    const [near, far] = i % 2 ? [out, 0] : [0, out]
    const m = k.turned(v(x, track(k) + way * near), v(x - end * along, track(k) + way * far))
    k.glazed(m, 0.003, each - 0.003, 0.028, y1 - JAMB - 0.004, -0.024, 0.024, 0.065, 0.09)
    // the one at the end is the one that is pulled
    if (i === n - 1) for (const z of [-1, 1]) k.put(m, each - 0.045, 0.95, z * 0.024, each - 0.022, 1.13, z * 0.05, STEEL)
  }
}

/** Leaves on two tracks: some of them stay, and the others go behind those. */
function sliding(k: Bench, open?: number) {
  const { o, hw, y1 } = k
  const n = lightsOf(o)
  const goes = slides(n)
  const end = o.hinge ? 1 : -1
  const each = (2 * (hw - JAMB)) / n
  const far = share(open) * goes * each
  for (let i = 0; i < n; i++) {
    const moves = i >= n - goes
    const from = end * (hw - JAMB) - end * i * each + (moves ? end * far : 0)
    const [x0, x1] = [from, from - end * each].sort((a, b) => a - b)
    const z = k.in(track(k) + (moves ? 0.026 : -0.026))
    // they lap one another where they meet
    k.glazed(k.at, x0 - (x0 > -hw + JAMB + 0.01 ? 0.025 : 0), x1 + (x1 < hw - JAMB - 0.01 ? 0.025 : 0), 0.026, y1 - JAMB + 0.004, z - 0.022, z + 0.022, 0.06, 0.09)
    if (i === n - 1) for (const s of [-1, 1]) k.put(k.at, from - end * (each - 0.02), 0.92, z + s * 0.022, from - end * (each - 0.045), 1.16, z + s * 0.045, STEEL)
  }
}

// ───────────────────────── Garage doors that go up ─────────────────────────

/** The groove between one slat of a shutter and the next, and how far they are apart. */
const SLAT = 0.075
const SLATS = 40

/** The box that a shutter is rolled up in: over the opening on the inside, or in the top of it where there is no room for one there. Its lower edge, its upper one, and how deep in the wall it starts. */
function drum({ y1, high, thick }: Bench): [number, number, number] {
  if (high - y1 > 0.1) return [Math.min(y1 - 0.03, high - 0.3), Math.min(high - 0.015, y1 + 0.27), thick + 0.002]
  return [y1 - 0.24, y1 - 0.004, thick - 0.24]
}

function rollerFrame(k: Bench) {
  const { at, hw, y1, thick, put } = k
  const [b0, b1, deep] = drum(k)
  for (const x of [-1, 1]) put(at, x * hw, 0, k.in(thick - 0.062), x * (hw - 0.06), y1, k.in(thick + 0.004), ZINC)
  put(at, -hw - (deep > thick ? 0.05 : 0), b0, k.in(deep), hw + (deep > thick ? 0.05 : 0), b1, k.in(deep + 0.25), k.own ? k.tone[0] : STEEL)
  if (deep > thick) for (const x of [-1, 1]) put(at, x * (hw + 0.05), b0 - 0.02, k.in(deep), x * (hw + 0.062), b1 + 0.005, k.in(deep + 0.262), ZINC)
  drive(k)
}

function rolling(k: Bench, open?: number) {
  const { at, hw, y1, thick, put, tone } = k
  const top = Math.min(y1, drum(k)[0] + 0.05)
  const foot = share(open) * Math.max(0, top - 0.15)
  const [z0, z1] = [k.in(thick - 0.045), k.in(thick - 0.022)]
  const w = hw - 0.03
  // from a way off the slats are only made out by the dark between them
  const groove = tone[0].map((c) => c * 0.62) as unknown as Rgb
  put(at, -w, foot + 0.05, z0, w, top, z1, tone[0])
  const n = Math.min(SLATS, Math.floor((top - foot - 0.1) / SLAT))
  const gap = n === SLATS ? (top - foot - 0.1) / SLATS : SLAT
  for (let i = 1; i <= n; i++) put(at, -w, foot + 0.05 + i * gap, z0 + k.face * 0.0015, w, foot + 0.057 + i * gap, z1 - k.face * 0.0015, groove)
  // a heavier piece along the bottom, with a handle on it
  put(at, -w, foot + 0.012, z0 + k.face * 0.004, w, foot + 0.058, z1 - k.face * 0.004, tone[1])
  put(at, -0.09, foot + 0.03, z0 + k.face * 0.03, 0.09, foot + 0.046, z1 - k.face * 0.03, DARK)
}

/** How far an up-and-over door still stands out in front of the house when it is up. */
const CANOPY = 0.3
/** How deep in the wall it hangs. */
const HANGS = 0.075

function upOverFrame(k: Bench) {
  const { at, hw, y1, high, thick, put } = k
  k.frame(at, -hw, hw, 0, y1, k.in(DEEP + 0.015), k.in(DEEP + 0.095), 0.055, 0)
  // the two tracks that it runs back on, held up at the far end of them, and the arms that lift it
  const long = Math.max(0.6, y1 - CANOPY - 0.05)
  for (const x of [-1, 1]) {
    const [x0, x1] = [x * (hw - 0.05), x * (hw - 0.022)]
    put(at, x0, y1 - 0.105, k.in(DEEP + 0.095), x1, y1 - 0.065, k.in(HANGS + long), ZINC)
    if (high - y1 > 0.02) put(at, x0, y1 - 0.065, k.in(HANGS + long - 0.06), x * (hw - 0.03), high - 0.008, k.in(HANGS + long - 0.03), ZINC)
    put(at, x0, 0.35, k.in(DEEP + 0.095), x * (hw - 0.03), y1 - 0.12, k.in(DEEP + 0.115), ZINC)
  }
  if (thick < DEEP + 0.095) put(at, -hw, y1 - 0.055, k.in(thick), hw, y1, k.in(DEEP + 0.095), WHITE)
  drive(k)
}

/** One panel, that lifts at the foot and goes back under the ceiling, its top first. */
function upOver(k: Bench, open?: number) {
  const { hw, y1, put, tone } = k
  const turn = (share(open) * Math.PI) / 2
  const [top, tall] = [y1 - 0.06, y1 - 0.075]
  const foot = HANGS - (CANOPY + HANGS) * Math.sin(turn)
  const m = k.tilted([foot, top - tall * Math.cos(turn)], [foot + tall * Math.sin(turn), top])
  const w = hw - 0.06
  put(m, -w, 0, -0.018, w, tall, 0, tone[0])
  // pressed ribs on the face, and the bracing at the back of it
  const n = Math.max(5, Math.min(14, Math.round((2 * w) / 0.24)))
  const glassed = typeof k.o.bars === 'number' && k.o.bars >= 1
  const upto = glassed ? tall - 0.5 : tall - 0.07
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-w + (2 * w * (i + 0.2)) / n, -w + (2 * w * (i + 0.8)) / n]
    put(m, x0, 0.07, -0.002, x1, upto, 0.007, tone[0])
    put(m, x0 + 0.012, 0.085, 0.004, x1 - 0.012, upto - 0.015, 0.0085, tone[1])
  }
  panes(k.o, -w + 0.06, w - 0.06, (x0, x1) => put(m, x0, tall - 0.4, -0.022, x1, tall - 0.14, 0.005, PALE_GLASS))
  for (const [x0, a0, x1, a1] of [[-w, 0, -w + 0.05, tall], [w - 0.05, 0, w, tall], [-w + 0.05, 0, w - 0.05, 0.05], [-w + 0.05, tall - 0.05, w - 0.05, tall], [-w + 0.05, tall * 0.5, w - 0.05, tall * 0.5 + 0.04]]) put(m, x0, a0, -0.045, x1, a1, -0.018, ZINC)
  // the handle, a T on a plate
  const up = Math.min(0.92, tall * 0.5)
  put(m, -0.045, up - 0.05, 0, 0.045, up + 0.05, 0.012, DARK)
  put(m, -0.01, up - 0.01, 0.012, 0.01, up + 0.01, 0.045, DARK)
  put(m, -0.055, up - 0.011, 0.04, 0.055, up + 0.011, 0.058, DARK)
}

/** The way that the sections of a door go: up the back of the wall, round a corner, and in under the ceiling. From how far along it, to how deep in and how high up that is. */
function rails({ thick, y1, high, o, face, hole }: Bench) {
  const deep = thick + 0.05
  const up = Math.max(0.6, Math.min(high - 0.09, y1 + 0.24))
  // no wider a corner than there is the height for over the door: it hangs straight when it is shut
  const r = Math.max(0.12, Math.min(0.3, up - y1))
  const a = up - r
  const at = (s: number): [number, number] => {
    if (s <= a) return [deep, s]
    const t = (s - a) / r
    if (t < Math.PI / 2) return [deep + r - r * Math.cos(t), a + r * Math.sin(t)]
    return [deep + r + (s - a - (r * Math.PI) / 2), up]
  }
  // they stop at the wall across from it, and in a room shorter than that the door is not to be got all the way up
  const back = Math.max(deep + r + 0.05, Math.min(deep + r + y1, thick + roomBehind(hole.walls, o, thick, face > 0 ? -1 : 1) - 0.02))
  const long = a + (r * Math.PI) / 2 + back - deep - r
  // how far it has to go for the foot of it to be out of the way
  const clear = y1 - 0.02 <= a ? y1 - 0.02 : a + r * Math.asin(Math.min(1, (y1 - 0.02 - a) / r))
  return { deep, up, r, a, at, back, clear: Math.max(0, Math.min(clear, long - y1 - 0.02)) }
}

function sectionalFrame(k: Bench) {
  const { at, hw, y1, high, thick, put } = k
  const { deep, up, r, a, back, at: along } = rails(k)
  for (const x of [-1, 1]) {
    const [x0, x1] = [x * (hw + 0.035), x * (hw + 0.075)]
    // a board against the wall, and the track on it
    put(at, x * (hw - 0.002), 0, k.in(thick), x * (hw + 0.1), Math.min(high - 0.01, y1 + 0.1), k.in(thick + 0.018), WHITE)
    put(at, x0, 0.01, k.in(thick + 0.018), x1, a, k.in(deep + 0.05), ZINC)
    for (let i = 0; i < 4; i++) {
      const [p, q] = [along(a + (r * Math.PI * i) / 8), along(a + (r * Math.PI * (i + 1)) / 8)]
      put(k.tilted(p, q), k.face * x0, -0.008, -0.05, k.face * x1, Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.008, 0.03, ZINC)
    }
    put(at, x0, up - 0.05, k.in(deep + r), x1, up + 0.03, k.in(back), ZINC)
    if (high - up > 0.05) for (const d of [Math.min(deep + r + 0.3, back - 0.08), back - 0.08]) put(at, x * (hw + 0.05), up + 0.03, k.in(d), x * (hw + 0.062), high - 0.008, k.in(d + 0.03), ZINC)
  }
  put(at, -hw - 0.1, y1, k.in(thick), hw + 0.1, Math.min(high - 0.01, y1 + 0.1), k.in(thick + 0.018), WHITE)
  // the springs on their shaft over it, where there is the height for them
  if (high - y1 > 0.33) {
    put(at, -hw - 0.08, high - 0.115, k.in(thick + 0.055), hw + 0.08, high - 0.09, k.in(thick + 0.08), ZINC)
    put(at, -hw * 0.75, high - 0.135, k.in(thick + 0.035), hw * 0.75, high - 0.07, k.in(thick + 0.1), DARK)
  }
  drive(k)
}

/** Sections hinged to one another, that go up one after the other. */
function sectional(k: Bench, open?: number) {
  const { hw, y1, put, tone } = k
  const { at, clear } = rails(k)
  const tall = y1 + 0.02
  const n = Math.max(3, Math.min(8, Math.round(tall / 0.5)))
  const each = tall / n
  const from = share(open) * clear
  const w = hw + 0.03
  for (let i = 0; i < n; i++) {
    const m = k.tilted(at(from + i * each), at(from + (i + 1) * each))
    put(m, -w, 0.003, -0.036, w, each - 0.003, 0, tone[0])
    // the hinges between them, at the back, and a rib pressed along the front
    put(m, -w, each - 0.006, -0.03, w, each + 0.004, -0.006, tone[1])
    const row = i === n - 2 && typeof k.o.bars === 'number' && k.o.bars >= 1
    if (row) panes(k.o, -hw + 0.08, hw - 0.08, (x0, x1) => put(m, x0, 0.1, -0.04, x1, each - 0.1, 0.005, PALE_GLASS))
    else for (const a of [0.36, 0.64]) put(m, -w, each * a - 0.004, -0.01, w, each * a + 0.004, 0.0015, tone[1])
    for (const x of [-w + 0.12, 0, w - 0.12]) put(m, x - 0.03, 0.02, -0.042, x + 0.03, each - 0.02, -0.036, ZINC)
    if (i === 0) put(m, -0.1, 0.16, 0, 0.1, 0.185, 0.03, DARK)
  }
}

const FRAMES: Partial<Record<OpeningStyle, (k: Bench) => void>> = { bifold: trackFrame, sliding: trackFrame, roller: rollerFrame, upover: upOverFrame, sectional: sectionalFrame }
const LEAVES: Partial<Record<OpeningStyle, (k: Bench, open?: number) => void>> = { bifold: folding, sliding, roller: rolling, upover: upOver, sectional }

// ───────────────────────── Windows ─────────────────────────

/** How deep in the wall a window is: the middle of its frame. */
const SET = 0.07

/** The board along the bottom of a window on the inside, and the cill on the outside of it. */
function cills(k: Bench) {
  const { at, hw, y0, half, so, into, put } = k
  if (y0 <= 0.15) return
  const zc = so * (half - SET)
  const skinned = so && k.hole.faced
  if (so) {
    put(at, -hw - 0.035, y0, zc - so * 0.03, hw + 0.035, y0 + 0.022, -so * (half + 0.04), WHITE, into.small)
    put(at, -hw - (skinned ? 0.05 : 0), y0 - 0.05, zc, hw + (skinned ? 0.05 : 0), y0 + 0.006, so * (half + 0.055), k.own ? k.rim : CILL)
  } else put(at, -hw, y0, -half - 0.01, hw, y0 + 0.018, half + 0.01, WHITE)
}

/** The posts between one light and the next, and the lights themselves. */
function lights(k: Bench, zc: number, n: number, each: (x0: number, x1: number) => void, wide = 0.045, post = 0.05) {
  const { at, hw, y0, y1, put, rim } = k
  const w = (2 * hw) / n
  for (let i = 1; i < n; i++) put(at, -hw + w * i - post / 2, y0 + wide, zc - 0.03, -hw + w * i + post / 2, y1 - wide, zc + 0.03, rim)
  for (let i = 0; i < n; i++) each(-hw + w * i + (i ? post / 2 : wide), -hw + w * (i + 1) - (i < n - 1 ? post / 2 : wide))
}

function casement(k: Bench) {
  const { at, hw, y0, y1, so, half, put, frame, pane, rim, o } = k
  const zc = so * (half - SET)
  frame(at, -hw, hw, y0, y1, zc - 0.03, zc + 0.03, 0.045, 0.045)
  const cut = y1 - y0 > 1.55 ? y0 + (y1 - y0) * 0.68 : undefined
  lights(k, zc, lightsOf(o), (x0, x1) => {
    frame(at, x0, x1, y0 + 0.045, y1 - 0.045, zc - 0.022, zc + 0.036, 0.028, 0.028)
    if (!o.bars) return
    for (const [a0, a1] of cut ? [[y0 + 0.073, cut], [cut + 0.05, y1 - 0.073]] : [[y0 + 0.073, y1 - 0.073]]) crossed(k, at, x0 + 0.028, x1 - 0.028, a0, a1, zc)
  })
  if (cut) put(at, -hw + 0.045, cut, zc - 0.03, hw - 0.045, cut + 0.05, zc + 0.03, rim)
  pane(at, -hw + 0.03, hw - 0.03, y0 + 0.03, y1 - 0.03, zc)
  cills(k)
}

/** Bars across glass that is there already. */
function crossed({ o, put, rim }: Bench, m: Turned, x0: number, x1: number, a0: number, a1: number, z: number) {
  const [up, across] = barsIn(o.bars, x1 - x0, a1 - a0)
  for (let i = 1; i <= up; i++) put(m, x0 + ((x1 - x0) * i) / (up + 1) - 0.011, a0, z - 0.014, x0 + ((x1 - x0) * i) / (up + 1) + 0.011, a1, z + 0.014, rim)
  for (let i = 1; i <= across; i++) put(m, x0, a0 + ((a1 - a0) * i) / (across + 1) - 0.011, z - 0.014, x1, a0 + ((a1 - a0) * i) / (across + 1) + 0.011, z + 0.014, rim)
}

/** The side of a window that is towards the room: away from out of doors, or either where it is indoors on both sides. */
const inward = (k: Bench): number => -(k.so || 1)

function sash(k: Bench) {
  const { at, y0, y1, so, half, put, frame, glazed, rim, o } = k
  const zc = so * (half - SET)
  const back = inward(k)
  frame(at, -k.hw, k.hw, y0, y1, zc - 0.05, zc + 0.05, 0.05, 0.05)
  const mid = (y0 + y1) / 2
  lights(k, zc, lightsOf(o), (x0, x1) => {
    // the upper one is in front, out of the way of the rain, and the lower one goes up behind it
    glazed(at, x0, x1, mid - 0.02, y1 - 0.05, zc - back * 0.045, zc - back * 0.004, 0.045, 0.04)
    glazed(at, x0, x1, y0 + 0.05, mid + 0.02, zc + back * 0.004, zc + back * 0.045, 0.045, 0.07, rim, 0.04)
    const x = (x0 + x1) / 2
    put(at, x - 0.03, mid + 0.02, zc + back * 0.01, x + 0.03, mid + 0.035, zc + back * 0.04, STEEL)
  }, 0.05, 0.09)
  cills(k)
}

function fixed(k: Bench) {
  const { at, hw, y0, y1, so, half, frame, light, o } = k
  const zc = so * (half - SET)
  frame(at, -hw, hw, y0, y1, zc - 0.035, zc + 0.035, 0.05, 0.05)
  lights(k, zc, lightsOf(o), (x0, x1) => light(at, x0, x1, y0 + 0.05, y1 - 0.05, zc), 0.05)
  cills(k)
}

function tiltTurn(k: Bench) {
  const { at, hw, y0, y1, so, half, put, frame, glazed, o } = k
  const zc = so * (half - SET)
  const back = inward(k)
  frame(at, -hw, hw, y0, y1, zc - 0.035, zc + 0.035, 0.045, 0.045)
  lights(k, zc, lightsOf(o), (x0, x1) => {
    glazed(at, x0 + 0.002, x1 - 0.002, y0 + 0.047, y1 - 0.047, zc - 0.028, zc + 0.028 + (back > 0 ? 0.02 : 0), 0.06)
    // one handle at the side, half way up: down is shut, across is turned in, and up is tilted
    const a = (y0 + y1) / 2
    const [z0, z1] = back > 0 ? [zc + 0.048, zc + 0.072] : [zc - 0.052, zc - 0.028]
    put(at, x1 - 0.045, a - 0.03, z0, x1 - 0.02, a + 0.03, z1, STEEL)
    put(at, x1 - 0.04, a - 0.13, back > 0 ? z1 : z0 - 0.018, x1 - 0.022, a + 0.01, back > 0 ? z1 + 0.018 : z0, STEEL)
  })
  cills(k)
}

function louvre(k: Bench) {
  const { at, hw, y0, y1, so, half, frame, put, o } = k
  const zc = so * (half - SET)
  frame(at, -hw, hw, y0, y1, zc - 0.045, zc + 0.045, 0.04, 0.04)
  const n = Math.max(2, Math.min(24, Math.round((y1 - y0 - 0.08) / 0.1)))
  const each = (y1 - y0 - 0.08) / n
  // blades that lie one over the next, their lower edges out in the weather
  const out = so || 1
  lights(k, zc, lightsOf(o), (x0, x1) => {
    for (let i = 0; i < n; i++) {
      const a = y0 + 0.04 + each * i
      const m = at.clone().multiply(new THREE.Matrix4().makeRotationX(out * 0.5).setPosition(0, a + each / 2, zc))
      k.pane(m, x0 + 0.012, x1 - 0.012, -each * 0.6, each * 0.6, 0)
      for (const [p, q] of [[x0, x0 + 0.014], [x1 - 0.014, x1]]) put(m, p, -each * 0.4, -0.008, q, each * 0.4, 0.008, STEEL)
    }
  }, 0.04, 0.045)
  cills(k)
}

/** A shop window: wide panes on a panelled base, and a board across the top of it for the name. */
function shopFront(k: Bench) {
  const { at, hw, y0, y1, so, face, half, frame, light, put, rim, tone, o } = k
  const zc = so ? so * (half - SET) : 0
  const board = y1 - y0 > 1.3 ? Math.min(0.45, (y1 - y0) * 0.25) : 0
  const top = y1 - board
  frame(at, -hw, hw, y0, top, zc - 0.045, zc + 0.045, 0.055, 0.07)
  // where it is taller than a door there is a rail across at the height of one
  const rail = top > 2.45 ? 2.1 : undefined
  const n = lightsOf(o)
  const w = (2 * hw) / n
  for (let i = 1; i < n; i++) put(at, -hw + w * i - 0.025, y0 + 0.07, zc - 0.045, -hw + w * i + 0.025, top - 0.055, zc + 0.045, rim)
  if (rail) put(at, -hw + 0.055, rail, zc - 0.045, hw - 0.055, rail + 0.05, zc + 0.045, rim)
  for (let i = 0; i < n; i++)
    for (const [a0, a1] of rail ? [[y0 + 0.07, rail], [rail + 0.05, top - 0.055]] : [[y0 + 0.07, top - 0.055]]) light(at, -hw + w * i + (i ? 0.025 : 0.055), -hw + w * (i + 1) - (i < n - 1 ? 0.025 : 0.055), a0, a1, zc)
  if (board) {
    put(at, -hw, top, zc - 0.045, hw, y1, zc + 0.045, rim)
    if (so) {
      put(at, -hw - 0.09, top - 0.01, face * (half - 0.02), hw + 0.09, y1 + 0.02, face * (half + 0.07), tone[0])
      put(at, -hw - 0.03, top + 0.05, face * (half + 0.07), hw + 0.03, y1 - 0.05, face * (half + 0.078), tone[1])
      put(at, -hw - 0.12, y1 + 0.02, face * (half - 0.02), hw + 0.12, y1 + 0.06, face * (half + 0.13), tone[0])
      for (const x of [-1, 1]) put(at, x * hw, 0, face * (half - 0.01), x * (hw + 0.09), top - 0.01, face * (half + 0.045), tone[0])
    }
  }
  if (so && y0 > 0.2) {
    // the wall under it is boarded over, in panels as wide as the panes
    put(at, -hw, 0.02, face * (half + 0.012), hw, y0, face * (half + 0.03), tone[0])
    for (let i = 0; i < n; i++) if (y0 > 0.34) put(at, -hw + w * i + 0.08, 0.12, face * (half + 0.03), -hw + w * (i + 1) - 0.08, y0 - 0.09, face * (half + 0.036), tone[1])
    put(at, -hw - 0.03, y0 - 0.035, face * (half - 0.03), hw + 0.03, y0 + 0.012, face * (half + 0.07), tone[0])
    put(at, -hw, y0, zc, hw, y0 + 0.022, -face * (half + 0.12), WHITE, k.into.small)
  } else cills(k)
}

/** A bay or a bow: the window goes round outside of the wall, on a base of its own and under a small roof. */
function standing(k: Bench) {
  const { at, hw, y0, y1, thick, hole, into, slab, turned, put, rim, o } = k
  const way = roundOf(o)
  // out of doors is the only place that there is for one to stand
  if (!way.length || !k.so) return casement(k)
  // in from the face of the wall is the way that all of this is measured
  const pts = way.map((q) => v(q.x, -q.y))
  const n = pts.length - 1
  const grounded = hole.lift < 0.3 && hole.lift > -0.3
  const foot = grounded ? -0.05 : y0 - 0.32
  const posts = 0.035
  for (let i = 0; i < n; i++) {
    const [p, q] = [pts[i], pts[i + 1]]
    const m = turned(p, q)
    const L = Math.hypot(q.x - p.x, q.y - p.y)
    const z = k.face * -0.03
    k.frame(m, 0, L, y0, y1, z - 0.03, z + 0.03, 0.05, 0.05)
    // the front of a bay is divided up as any window is, and its sides are one light each
    const across = o.style === 'bay' && i === 1 ? lightsOf({ ...o, style: 'casement', width: L }) : 1
    for (let j = 0; j < across; j++) {
      const [x0, x1] = [(L * j) / across, (L * (j + 1)) / across]
      if (j) put(m, x0 - 0.025, y0 + 0.05, z - 0.03, x0 + 0.025, y1 - 0.05, z + 0.03, rim)
      k.glazed(m, x0 + (j ? 0.025 : 0.05), x1 - (j < across - 1 ? 0.025 : 0.05), y0 + 0.05, y1 - 0.05, z - 0.034, z + 0.028, 0.03)
    }
    if (i) put(m, -posts, y0, z - posts, posts, y1, z + posts, rim)
    // its base, faced as the house is where it stands on the ground
    if (grounded && into.facing) {
      const wall = plate([[0, foot], [L, foot], [L, y0], [0, y0]].map(([x, y]) => new THREE.Vector3(k.face > 0 ? x : L - x, y, 0)), 0)
      into.facing.push(mapped(wall.applyMatrix4(m), hole.lift))
    } else put(m, 0, foot, z - 0.02, L, y0, z + 0.03, rim)
  }
  // where it meets the wall there is a post square to that, which its slanting sides close up against
  for (const x of [-1, 1]) put(at, x * hw, y0, k.in(0.03), x * (hw - 0.05), y1, k.in(-0.055), rim)
  const ring = (by: number) => pts.map((q, i) => v(q.x + (i === 0 ? -by : i === n ? by : (Math.sign(q.x) * by) / 2), i === 0 || i === n ? 0 : q.y - by))
  // the cill all the way round, the board inside, and the ceiling of it
  slab([...ring(0.05), v(hw + 0.05, 0.02), v(-hw - 0.05, 0.02)], y0 - 0.045, y0 + 0.004, k.own ? rim : CILL)
  slab([...pts, v(hw, thick + 0.03), v(-hw, thick + 0.03)], y0, y0 + 0.022, WHITE, into.small)
  slab([...ring(0.01), v(hw, 0.01), v(-hw, 0.01)], y1 - 0.012, y1 + 0.03, WHITE)
  if (!grounded) slab([...pts, v(hw, 0.01), v(-hw, 0.01)], foot - 0.015, foot + 0.002, WHITE)
  roofed(k, ring(0.07), n)
}

/** The lead over a bay: a flat edge round it, and a slope from that up to the wall. */
function roofed({ o, y1, high, face, half, heap, slab }: Bench, edge: Vec2[], n: number) {
  const d = v(Math.cos(o.angle), Math.sin(o.angle))
  slab(edge, y1 + 0.03, y1 + 0.075, LEAD)
  const rise = Math.min(0.26, Math.max(0.06, high + 0.2 - y1))
  const deep = Math.max(...edge.map((q) => -q.y))
  const ends = Math.max(0.05, Math.abs(edge[1].x) - deep * 0.15)
  const at = (q: Vec2, y: number) => new THREE.Vector3(o.x + d.x * q.x - d.y * face * (half - q.y), y, o.y + d.y * q.x + d.x * face * (half - q.y))
  const top = (q: Vec2) => at(v(Math.max(-ends, Math.min(ends, q.x)), 0), y1 + 0.075 + rise)
  for (let i = 0; i < n; i++) {
    const [p, q] = [edge[i], edge[i + 1]]
    const g = plate(face > 0 ? [at(q, y1 + 0.075), top(q), top(p), at(p, y1 + 0.075)] : [at(p, y1 + 0.075), top(p), top(q), at(q, y1 + 0.075)], 0)
    heap.add(formOf(g), { x: 0, y: 0, z: 0, turn: 0 }, LEAD)
  }
}

const WINDOWS: Partial<Record<OpeningStyle, (k: Bench) => void>> = { casement, sash, fixed, tilt: tiltTurn, louvre, shopfront: shopFront, bay: standing, bow: standing }

// ───────────────────────── A storey of them ─────────────────────────

/** Somewhere for one to be put down. */
const empty = (): Into => ({ outer: new Heap(), small: new Heap(), clear: [], frosted: [] })

/** The doors of a storey that somebody has opened or shut, kept apart from the rest of it, so that only they are drawn again while one of them goes. */
export class Doors {
  readonly group = new THREE.Group()
  /** Those between two rooms, which are lost sight of from a way off. */
  readonly close = new THREE.Group()
  private at: number[] = []

  constructor(
    private held: { o: Opening; hole: Hole }[],
    private paint: Paint,
  ) {
    this.group.add(this.close)
    this.show(howOpen)
  }

  /** Each as far open as it is said to be. Nothing is drawn again where they all are already. */
  show(open: (o: Opening) => number) {
    const at = this.held.map((x) => open(x.o))
    if (at.every((x, i) => x === this.at[i])) return
    this.at = at
    this.dispose()
    const into = empty()
    this.held.forEach(({ o, hole }, i) => leaves(into, o, hole, at[i]))
    const { joinery: wood, glass, frosted } = this.paint
    const outside = [into.outer.made(wood, { t: 'joinery' }), mergedMesh(into.clear, glass, { t: 'glass' }), mergedMesh(into.frosted, frosted, { t: 'glass' })]
    for (const mesh of outside) if (mesh) this.group.add(mesh)
    const inside = into.small.made(wood, { t: 'joinery' })
    if (inside) this.close.add(inside)
  }

  /** What is drawn of them is let go of. */
  dispose() {
    for (const g of [this.group, this.close])
      for (const x of [...g.children])
        if (x instanceof THREE.Mesh) {
          x.geometry.dispose()
          g.remove(x)
        }
  }
}

/** How far open every door of a building is said to be: when this has changed one has been worked, and nothing need be put up again for that. */
export const ajar = (b: Building): string => b.levels.map((l) => l.openings.map((o) => (isWorked(o) ? o.open : '')).join()).join('|')

/** How long each takes to go all the way, seconds. */
const TAKES = { swing: 0.7, slide: 1, fold: 1.3, up: 1.8, none: 0 }

/** Every door there is, as far open as it is just now, and those that are on their way from there to how they are now said to be. */
export class Moving {
  private now = new Map<ID, number>()
  private off = new Map<ID, { from: number; to: number; t: number; takes: number }>()
  private sets: Doors[] = []

  /** What is up, with the buildings as they are now said to be. One that has only just been seen is at once as it is said to be, and one that cannot be worked stands as it always has. */
  set(sets: Doors[], buildings: Building[]) {
    const [was, going] = [this.now, this.off]
    this.now = new Map()
    this.off = new Map()
    const still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    for (const b of buildings)
      for (const l of b.levels)
        for (const o of l.openings) {
          if (o.kind !== 'door') continue
          const to = howOpen(o)
          const from = isWorked(o) ? (was.get(o.id) ?? to) : to
          this.now.set(o.id, still ? to : from)
          if (still || from === to) continue
          const had = going.get(o.id)
          this.off.set(o.id, had?.to === to ? had : { from, to, t: 0, takes: Math.max(0.25, Math.abs(to - from) * TAKES[(o.style && STYLE[o.style]?.moves) || 'swing']) })
        }
    this.sets = sets
    this.draw()
  }

  /** Move them on by so many seconds. Says whether there were any to move. */
  step(dt: number): boolean {
    if (!this.off.size) return false
    for (const [id, m] of [...this.off]) {
      m.t = Math.min(1, m.t + dt / m.takes)
      this.now.set(id, m.from + (m.to - m.from) * m.t * m.t * (3 - 2 * m.t))
      if (m.t === 1) this.off.delete(id)
    }
    this.draw()
    return true
  }

  private draw() {
    for (const d of this.sets) d.show((o) => this.now.get(o.id) ?? 1)
  }
}

/** What there is to know about a storey to put its doors and windows in. */
export interface Fitting {
  l: Level
  walls: WallSeg[]
  /** Its front door. */
  front?: ID
  /** Whether a place is indoors. */
  inside: (q: Vec2) => boolean
  /** Whether the wall that one is in is of brick, and what is faced with whatever that wall is. */
  brick: (o: Opening) => boolean
  facing: (o: Opening) => THREE.BufferGeometry[]
}

/** The glass over a door or a window that goes up into an arch, and the frame that goes round it. */
function fanlight(into: Into, o: Opening, hole: Hole) {
  const k = bench(into, o, hole)
  if (!k) return
  const spring = o.sill + o.height - riseOf(o)
  const rise = riseOf(o)
  const reveal = revealOf(o, k.thick, k.so || k.face)
  const [z0, z1] = [k.in(reveal), k.in(reveal + (o.kind === 'window' ? 0.07 : 0.1))].sort((a, b) => a - b)
  const wide = Math.min(0.05, rise / 3, o.width / 6)
  const line = (t: number) => headLine({ width: o.width - t * 2, height: rise - t + 1, arch: { as: o.arch!.as, rise: rise - t } }).map((q) => v(q.x, spring + q.y - 1))
  const flat = (pts: Vec2[]) => toShape([pts])
  const stood = (g: THREE.BufferGeometry) => {
    const own = g.index ? g.toNonIndexed() : g
    own.deleteAttribute('uv')
    return own.applyMatrix4(k.at)
  }
  /** What goes round it, from so far in to so far in. */
  const strip = (from: number, to: number, a: number, b: number, c: Rgb) =>
    k.heap.add(formOf(stood(new THREE.ExtrudeGeometry(flat([...line(from), ...line(to).reverse()]), { depth: b - a, bevelEnabled: false }).translate(0, 0, a))), { x: 0, y: 0, z: 0, turn: 0 }, c)
  strip(0, wide, z0, z1, k.rim)
  const glass = flat(line(wide * 0.8))
  for (const way of [1, -1]) {
    const g = new THREE.ShapeGeometry(glass)
    if (way < 0) {
      const i = g.index!
      for (let n = 0; n < i.count; n += 3) {
        const a = i.getX(n)
        i.setX(n, i.getX(n + 1))
        i.setX(n + 1, a)
      }
      g.computeVertexNormals()
    }
    ;(o.frosted ? into.frosted : into.clear).push(stood(g.translate(0, 0, (z0 + z1) / 2)))
  }
  // the wood round a doorway indoors goes on round the arch of it
  if (o.kind === 'door')
    for (const side of [-1, 1]) {
      if (side === k.so) continue
      const [a, b] = [side * k.half, side * (k.half + 0.014)].sort((x, y) => x - y)
      strip(-Math.min(CASING, k.high - o.sill - o.height - 0.01), 0.012, a, b, WHITE)
    }
}

/** All the doors and windows of a storey, each in its hole. Those that can be worked are given back by themselves. */
export function fitted(into: Into, { l, walls, front, inside, brick, facing }: Fitting, paint: Paint): Doors | undefined {
  const held: { o: Opening; hole: Hole }[] = []
  for (const o of l.openings) {
    if (o.kind === 'gap') continue
    // in glass one is as deep as the frame of that, and no taller, whatever the glass stands on
    const glass = glassAt(walls, o)
    const thick = glass ? GLASS_WALL : throughWall(walls, o)
    if (!thick) continue
    const off = thick / 2 + 0.12
    const probe = (k: number) => inside(v(o.x - Math.sin(o.angle) * k * off, o.y + Math.cos(o.angle) * k * off))
    const [there, here] = [probe(1), probe(-1)]
    const so = facedSide(walls, o) ?? (there === here ? 0 : there ? -1 : 1)
    const hole: Hole = { thick, so, high: glass && !l.attic ? glassTop(glass, l.height) : l.height, lift: l.elevation, walls, front: o.id === front, faced: !l.attic && !glass, brick: brick(o), glass, ...(o.arch && { arched: true }) }
    // what is under an arch has a square top, with a light over it that goes up into that
    const low = underArch(o)
    if (o.arch) fanlight({ ...into, facing: facing(o) }, o, hole)
    joinery({ ...into, facing: facing(o) }, low, hole)
    if (isWorked(o)) held.push({ o: low, hole })
  }
  return held.length ? new Doors(held, paint) : undefined
}
