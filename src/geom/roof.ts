// The shape of a building's roof, worked out from the storey it sits on.

import type { Building, ID, Level, Roof, RoofKind, Room, Vec2 } from '../model/types'
import { bbox, clearMiddle, dist, levelAbove, levelWalls, pointInPoly, polyArea, v } from './geom'
import { clearRoof, faceted, lanternIn, plainly, roofed, roofedRooms, sideOf, spanning, tallSides } from './oneroof'
import { builtArea, cutOut, enclosedRooms, inRegions, levelFootprint, overlap, regionArea, subtract, uncovered, type Region } from './regions'
import { planeOf, roofHole, type RoofHole } from './roofwindows'
import { kept } from './still'

export const ROOF_KINDS: { id: RoofKind; label: string; sub: string }[] = [
  { id: 'gable', label: 'Gable', sub: 'Two slopes meeting at a ridge' },
  { id: 'hip', label: 'Hip', sub: 'Slopes on all four sides' },
  { id: 'mono', label: 'Lean-to', sub: 'One slope' },
  { id: 'flat', label: 'Flat', sub: 'Follows the outline' },
]

/** How steep a roof is built, in degrees, and how far out over its walls it goes at the most, in metres. */
export const PITCH = { least: 5, most: 75 } as const
export const OVERHANG = 5
export const pitchAsBuilt = (degrees: number): number => Math.max(PITCH.least, Math.min(PITCH.most, degrees))
export const overhangAsBuilt = (metres: number): number => Math.max(0, Math.min(OVERHANG, metres))
/** How much it rises for each metre across. */
const steepness = (r: Roof): number => Math.tan((pitchAsBuilt(r.pitch ?? 35) * Math.PI) / 180)

export const defaultRoof = (kind: RoofKind): Roof => ({ kind, pitch: kind === 'mono' ? 15 : 35, overhang: kind === 'flat' ? 0.15 : 0.3 })

/** A corner of the roof: where it is on plan (building coordinates) and how high above the site. */
export interface RoofPt {
  x: number
  y: number
  h: number
}
export interface RoofFace {
  pts: RoofPt[]
  /** 'slope' is roof covering; 'wall' is the triangle of wall that fills in under it. */
  kind: 'slope' | 'wall'
  /** The storey it is the roof of. */
  levelId: string
  /** Which of the building's roofs it belongs to, as its place in the list of them. */
  part: number
  /** What that roof is over: its own walls, and as far as it runs on into the roof next door. Its overhang is outside of this. */
  within: Rect
  /** As far as its roof goes, where that is cut to an outline that is not a plain rectangle: nothing of the slope past there is built. */
  cover?: Region[]
}
export interface Rect {
  x0: number
  y0: number
  x1: number
  y1: number
}
/**
 * One roof of a building. The main roof sits on the top storey; a porch, an
 * extension or a wing that sticks out from it has a roof of its own.
 */
export interface RoofPart {
  /** Good for as long as the building is not changed. */
  key: string
  /** The room it is over, or the biggest of them. */
  name: string
  /** What it is called: by its storey, and by which of them it is where that has more than one. */
  title: string
  /** The rooms it is over, as they are spoken of. */
  over: string
  levelId: string
  main: boolean
  /** Lower than the top storey, with the building carrying on up beside it. */
  lower: boolean
  /** Too small to be anything but a flat capping. */
  fixed: boolean
  /** The middle of its walls, on plan: what they go round, and the rectangle that is in. */
  area: Region
  rect: Rect
  at: Vec2
  /** The room that it is the own roof of, and goes over nothing else than. */
  room?: ID
  /** It is glass that stands up out of a flat roof: which of them that is. */
  lantern?: number
  /** The one roof over the whole of an outline, and not one of several over parts of it; and whether that outline could have been given several. */
  all: boolean
  several: boolean
  /** Height of the top of its walls, and of its highest point. */
  base: number
  top: number
  /** The roof it has, and whether that was chosen for it or worked out. */
  roof: Roof
  own: boolean
  /** What it is covered with: what was chosen for it, or else the same as the main one, where that is as steep or as flat as this is, and is no glass. */
  cover?: ID
  /** Whether there is a wall beside it for a lean-to to fall away from. */
  leans: boolean
  /** What is built higher up beside a lower roof, on plan: nothing of the roof goes in there. */
  beside: Region[]
  /** The rooms of its storey, on plan: no overhang comes down into them. */
  rooms: Region[]
  /** The pitch it is built at, in degrees, where that is less than was asked for: held down to stay under the windows of the storey above. */
  held?: number
}
export interface RoofForm {
  kind: RoofKind
  /** The storey the main roof sits on, or would. */
  levelId: string
  /** Height of the top of that storey's walls. */
  base: number
  /** The highest point of the roof. */
  top: number
  faces: RoofFace[]
  /** Those of them that an attic can be under: all but those over a room with a roof of its own, which come after them. */
  over: RoofFace[]
  /** Flat coverings: a flat main roof, and any other part that has been given one. */
  flats: { region: Region; h: number; part: number; levelId: string }[]
  /** Windows in the slopes, and dormers. */
  holes: RoofHole[]
  /** Outer face of the walls the main roof sits on. */
  rect: Rect
  /** Every roof the building has, the main one first if it has one, and those of single rooms last. */
  parts: RoofPart[]
}

/** Thickness the roof covering is drawn with. */
export const ROOF_THICK = 0.09
export const FLAT_THICK = 0.2
/** How far the glass in the middle of a flat one is up from that, on a kerb of its own; and how steep it is, degrees. */
const KERB = 0.12
const LANTERN_PITCH = 25

/** The storey that carries the roof: the highest one with rooms, or failing that with anything drawn. */
export function roofLevel(b: Building): Level | undefined {
  const down = b.levels.filter((l) => !l.attic).sort((p, q) => q.elevation - p.elevation)
  return down.find((l) => enclosedRooms(plainly(l)).length > 0) ?? down.find((l) => enclosedRooms(l).length > 0) ?? down.find((l) => (l.walls ?? []).length > 0)
}

const rectRegion = (r: Rect): Region => [
  [
    { x: r.x0, y: r.y0 },
    { x: r.x1, y: r.y0 },
    { x: r.x1, y: r.y1 },
    { x: r.x0, y: r.y1 },
  ],
]
const rectArea = (r: Rect) => (r.x1 - r.x0) * (r.y1 - r.y0)
/** Less than this across is a ledge, or a wall not quite in line, and no roof. */
const NARROW = 0.45
const tooNarrow = (r: Rect) => Math.min(r.x1 - r.x0, r.y1 - r.y0) < NARROW
const inRect = (q: Vec2, r: Rect, slack = 0) => q.x >= r.x0 - slack && q.x <= r.x1 + slack && q.y >= r.y0 - slack && q.y <= r.y1 + slack

/**
 * An area split into the rectangles a roof can be put over: the biggest that fits
 * first, then the biggest that fits in what is left, and so on. An area that is
 * all but a rectangle, or has walls at an angle, is left whole.
 */
export function roofRects(region: Region): { rect: Rect; whole: boolean }[] {
  const outline = region[0]
  const bb = bbox(outline)
  const all = { rect: { x0: bb.minX, y0: bb.minY, x1: bb.maxX, y1: bb.maxY }, whole: true }
  const square = region.every((ring) => ring.every((a, i) => {
    const c = ring[(i + 1) % ring.length]
    return Math.min(Math.abs(a.x - c.x), Math.abs(a.y - c.y)) < 0.02
  }))
  if (!square) return [all]
  const lines = (vals: number[]) => {
    const out: number[] = []
    for (const x of [...vals].sort((p, q) => p - q)) if (!out.length || x - out[out.length - 1] > 0.02) out.push(x)
    return out
  }
  const xs = lines(region.flatMap((ring) => ring.map((q) => q.x)))
  const ys = lines(region.flatMap((ring) => ring.map((q) => q.y)))
  const nx = xs.length - 1
  const ny = ys.length - 1
  if (nx < 1 || ny < 1 || nx > 60 || ny > 60) return [all]
  /** A bay, a chimney breast, or a wall that is a few centimetres out of line, however long, is not worth a roof of its own. */
  const worth = (r: { rect: Rect }) => rectArea(r.rect) >= 0.5 && Math.min(r.rect.x1 - r.rect.x0, r.rect.y1 - r.rect.y0) >= NARROW
  const inside: boolean[][] = []
  for (let j = 0; j < ny; j++) {
    inside.push([])
    for (let i = 0; i < nx; i++) inside[j].push(inRegions({ x: (xs[i] + xs[i + 1]) / 2, y: (ys[j] + ys[j + 1]) / 2 }, [region]))
  }
  const biggest = (): { i0: number; i1: number; j0: number; j1: number; area: number } | null => {
    let best: { i0: number; i1: number; j0: number; j1: number; area: number } | null = null
    for (let i0 = 0; i0 < nx; i0++) {
      const ok: boolean[] = new Array(ny).fill(true)
      for (let i1 = i0; i1 < nx; i1++) {
        const w = xs[i1 + 1] - xs[i0]
        let from = -1
        for (let j = 0; j <= ny; j++) {
          if (j < ny) ok[j] = ok[j] && inside[j][i1]
          if (j < ny && ok[j]) {
            if (from < 0) from = j
          } else if (from >= 0) {
            const area = w * (ys[j] - ys[from])
            if (!best || area > best.area + 1e-6) best = { i0, i1, j0: from, j1: j - 1, area }
            from = -1
          }
        }
      }
    }
    return best
  }
  const out: { rect: Rect; whole: boolean }[] = []
  for (let n = 0; n < 12; n++) {
    const r = biggest()
    if (!r || r.area < 0.05) break
    out.push({ rect: { x0: xs[r.i0], y0: ys[r.j0], x1: xs[r.i1 + 1], y1: ys[r.j1 + 1] }, whole: false })
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) inside[j][i] = false
  }
  return out.filter(worth).length > 1 ? out : [all]
}

/** Whether a storey has a roof for each part of its outline. Where nobody has said, only if a part of it was given a roof of its own before there was the choice. */
export const eachPart = (b: Building, levelId: string): boolean => b.roofEach?.[levelId] ?? (b.roofParts ?? []).some((x) => x.levelId === levelId && !x.all)

/** Have one roof over the whole of a storey, or a roof for each part of its outline. */
export function setRoofEach(b: Building, levelId: string, each: boolean) {
  b.roofEach = { ...b.roofEach, [levelId]: each }
}

/** A storey whose roof could be one over all of it or one for each part of it. */
export interface RoofChoice {
  level: Level
  each: boolean
  /** Whether anybody has said which. */
  said: boolean
  /** All of it that wants a roof. */
  areas: Region[]
  /** What it would have a roof for each of: where that is, and the rooms there. */
  parts: { rect: Rect; over: string }[]
}
export function roofChoices(b: Building): RoofChoice[] {
  const lv = roofLevel(b)
  if (!lv) return []
  return b.levels.flatMap((l) => {
    if (l.attic || l.elevation > lv.elevation) return []
    const areas = l.id === lv.id ? builtArea(plainly(l)) : uncovered(b, plainly(l))
    const parts = areas.flatMap((region) => {
      const rects = roofRects(region).filter((r) => !tooNarrow(r.rect))
      return rects.length > 1 ? rects.map((r) => ({ rect: r.rect, over: roomsUnder(l, (q) => inRect(q, r.rect)) })) : []
    })
    return parts.length ? [{ level: l, each: eachPart(b, l.id), said: b.roofEach?.[l.id] !== undefined, areas, parts }] : []
  })
}

/** One of several, and one that is somebody's, is not "the". */
const theOf = (name: string) => (/\d$|['’]s\b/.test(name) ? '' : 'the ')
/** The rooms with their middle over a part of a storey, the biggest first, as they are spoken of: "the Kitchen and Utility", "Bedroom 2 and Bathroom". */
function roomsUnder(l: Level, within: (q: Vec2) => boolean): string {
  const names = enclosedRooms(l)
    .filter((r) => within(clearMiddle(r.poly, [])))
    .sort((p, q) => Math.abs(polyArea(q.poly)) - Math.abs(polyArea(p.poly)))
    .map((r) => r.name)
  const [some, more] = [names.slice(0, names.length === 3 ? 3 : 2), names.length > 3 ? names.length - 2 : 0]
  if (!some.length) return ''
  const the = theOf(some[0])
  if (more) return `${the}${some.join(', ')} and ${more} more rooms`
  return `${the}${some.length > 1 ? `${some.slice(0, -1).join(', ')} and ${some[some.length - 1]}` : some[0]}`
}

type Which = Pick<RoofPart, 'levelId' | 'rect' | 'at' | 'area' | 'all' | 'several' | 'room'>
/** The roof chosen for a part of a building, if one has been. */
function chosen(b: Building, x: Omit<Which, 'at'>): number {
  const list = b.roofParts ?? []
  const mine = (all: boolean) => {
    const at = (within: (q: Vec2) => boolean) => list.findIndex((p) => p.levelId === x.levelId && !!p.all === all && within(p.at))
    const i = at((q) => inRegions(q, [x.area]))
    return i >= 0 ? i : at((q) => inRect(q, x.rect))
  }
  const i = mine(x.all)
  // one picked for an outline that could only have had the one, before that was put down
  return i >= 0 || !x.all || x.several ? i : mine(false)
}

/** Give a part of a building a roof of its own, or (with null) go back to the one worked out for it. */
export function setPartRoof(b: Building, part: Which, roof: Roof | null) {
  if (part.room) {
    const r = b.levels.find((l) => l.id === part.levelId)?.rooms.find((x) => x.id === part.room)
    if (r && roof) r.roof = roof
    else if (r) delete r.roof
    return
  }
  if (!part.all) setRoofEach(b, part.levelId, true)
  // settings for storeys that have gone are of no use to anyone
  b.roofParts = (b.roofParts ?? []).filter((x) => b.levels.some((l) => l.id === x.levelId))
  const i = chosen(b, part)
  if (i >= 0) b.roofParts.splice(i, 1)
  if (roof) b.roofParts.push({ levelId: part.levelId, at: { x: part.at.x, y: part.at.y }, roof, ...(part.all && { all: true }) })
  if (!b.roofParts.length) delete b.roofParts
}

/** What a part is given when nothing has been chosen for it. */
function partDefault(main: Roof, lower: boolean, rect: Rect): Roof {
  if (main.kind === 'flat') return { kind: 'flat', pitch: 15, overhang: main.overhang }
  const small = Math.min(rect.x1 - rect.x0, rect.y1 - rect.y0) < 3
  const overhang = Math.min(main.overhang, small ? 0.15 : 0.3)
  // against a higher wall, a lean-to falling away from it; level with the main roof, a smaller copy of it
  if (lower) return { kind: 'mono', pitch: 15, overhang }
  return { kind: main.kind === 'hip' ? 'hip' : 'gable', pitch: main.pitch, overhang }
}

/** Sides of a rectangle on plan: 0 is its y0 edge, 1 its x1 edge, 2 its y1 edge and 3 its x0 edge. */
interface Side {
  len: number
  /** How much of it has more building beside it, and how much has a higher wall, out of 1. */
  joined: number
  tall: number
  /** The stretches along it (x for sides 0 and 2, y for 1 and 3) with building beside them. */
  cuts: [number, number][]
}

function lookAlong(rect: Rect, k: number, same: Region[], above: Region[]): Side {
  const flat = k === 0 || k === 2
  const lo = flat ? rect.x0 : rect.y0
  const hi = flat ? rect.x1 : rect.y1
  const len = hi - lo
  const n = Math.max(4, Math.ceil(len / 0.1))
  const step = len / n
  const d = 0.25
  let joined = 0
  let tall = 0
  const cuts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const s = lo + (i + 0.5) * step
    const q = flat ? { x: s, y: k === 0 ? rect.y0 - d : rect.y1 + d } : { x: k === 3 ? rect.x0 - d : rect.x1 + d, y: s }
    const up = inRegions(q, above)
    const on = up || inRegions(q, same)
    if (up) tall++
    if (!on) continue
    joined++
    const last = cuts[cuts.length - 1]
    if (last && s - step / 2 - last[1] < 1e-6) last[1] = s + step / 2
    else cuts.push([s - step / 2, s + step / 2])
  }
  return { len, joined: joined / n, tall: tall / n, cuts }
}

/** What is left of a stretch once the cut lengths are taken out of it. */
function leftOf(from: number, to: number, cuts: [number, number][]): [number, number][] {
  let out: [number, number][] = [[from, to]]
  for (const [a, c] of cuts) out = out.flatMap(([p, q]) => (c <= p || a >= q ? [[p, q]] : [[p, Math.min(q, a)], [Math.max(p, c), q]]) as [number, number][])
  return out.filter(([p, q]) => q - p > 0.05)
}

/** How a part that is already built slopes, for the next one to run into. */
interface Built {
  levelId: string
  rect: Rect
  /** The outer faces of its walls. */
  edge: Rect
  kind: RoofKind
  t: number
  alongX: boolean
  /** The high side of a lean-to. */
  hs: number
  /** Half its span for a ridged roof, the whole of it for a lean-to. */
  run: number
}

const forms = new WeakMap<Building, { form: RoofForm | null }>()
/** The roof of a building as it is built. */
export function roofForm(b: Building): RoofForm | null {
  return kept(forms, b, () => ({ form: deriveForm(b) })).form
}

/** A piece of a building that wants a roof. */
interface Piece {
  level: Level
  rect: Rect
  region: Region
  whole: boolean
  lower: boolean
  several: boolean
  size: number
  /** The room, where it has a roof of its own. */
  room?: Room
}

/** Every piece of it that goes by the roof of the building, the main one first: the top storey, and whatever is uncovered lower down. One that is not a plain rectangle is split into those that are only where that was asked for. */
function piecesOf(b: Building, lv: Level): Piece[] {
  const print = builtArea(plainly(lv))
  const pts: Vec2[] = print.length ? print.flatMap((reg) => reg[0]) : (lv.walls ?? []).flatMap((w) => [w.a, w.b])
  if (pts.length < 2) return []
  const bb = bbox(pts)
  if (bb.maxX - bb.minX < 0.25 || bb.maxY - bb.minY < 0.25) return []
  const pieces: Piece[] = []
  const split = (level: Level, regions: Region[], lower: boolean) => {
    const each = eachPart(b, level.id)
    for (const region of regions) {
      const rects = roofRects(region)
      const own = bbox(region[0])
      const several = rects.length > 1
      if (several && !each) pieces.push({ level, rect: { x0: own.minX, y0: own.minY, x1: own.maxX, y1: own.maxY }, region, whole: true, lower, several, size: regionArea([region]) })
      else for (const r of rects) pieces.push({ level, rect: r.rect, region: r.whole ? region : rectRegion(r.rect), whole: r.whole, lower, several, size: r.whole ? regionArea([region]) : rectArea(r.rect) })
    }
  }
  if (print.length) split(lv, print, false)
  else {
    const all = { x0: bb.minX, y0: bb.minY, x1: bb.maxX, y1: bb.maxY }
    pieces.push({ level: lv, rect: all, region: rectRegion(all), whole: true, lower: false, several: false, size: rectArea(all) })
  }
  const tops = pieces.sort((p, q) => q.size - p.size)
  const lowers: Piece[] = []
  for (const l of b.levels) {
    if (l.id === lv.id || l.attic || l.elevation > lv.elevation) continue
    const n = pieces.length
    split(l, uncovered(b, plainly(l)), true)
    lowers.push(...pieces.splice(n))
  }
  lowers.sort((p, q) => q.size - p.size)
  // the main one first; then any that stand on their own, so that whatever joins two of them runs into both; then the rest, the biggest first
  const alone = (x: Piece) => x.whole || [0, 1, 2, 3].every((k) => lookAlong(x.rect, k, tops.flatMap((y) => (y === x ? [] : [y.region])), []).joined <= 0.5)
  const [first, ...more] = tops
  const single = new Set(more.filter(alone))
  const order = [first, ...more.filter((x) => single.has(x)), ...more.filter((x) => !single.has(x)), ...lowers]
  return rectArea(order[0].rect) < 0.25 ? [] : order
}

/** Each room that has a roof of its own. They are there whether or not a roof has been chosen for the building. */
const roomPieces = (b: Building, lv: Level): Piece[] =>
  b.levels.flatMap((level) =>
    level.attic
      ? []
      : roofedRooms(level).flatMap((room): Piece[] => {
          const o = bbox(room.poly)
          const size = Math.abs(polyArea(room.poly))
          return size < 0.25 ? [] : [{ level, rect: { x0: o.minX, y0: o.minY, x1: o.maxX, y1: o.maxY }, region: [room.poly], whole: true, lower: level.id !== lv.id, several: false, size, room }]
        }),
  )

function deriveForm(b: Building): RoofForm | null {
  const roof = b.roof
  const lv = roofLevel(b) ?? b.levels.find((l) => roofedRooms(l).length > 0)
  if (!lv) return null
  const order = [...(roof ? piecesOf(b, lv) : []), ...roomPieces(b, lv)]
  if (!order.length) return null

  const form: RoofForm = { kind: roof?.kind ?? 'flat', levelId: lv.id, base: lv.elevation + lv.height, top: lv.elevation + lv.height, faces: [], over: [], flats: [], holes: [], rect: order[0].rect, parts: [] }
  const built: Built[] = []
  const lanterns: { on: number; ring: Vec2[] }[] = []
  let loft = -1

  order.forEach((piece, index) => {
    const { level, rect, room } = piece
    const main = index === 0 && !room
    if (room && loft < 0) loft = form.faces.length
    // glass stops where it was told to, and the roof goes on top of it
    const H = level.elevation + (room?.make?.tall ?? level.height)
    /** One roof right across an outline that is not a plain rectangle, and cut to it. */
    const spans = piece.whole && (piece.region.length > 1 || rectArea(rect) - piece.size > 0.01)
    const at = spans ? clearMiddle(piece.region[0], piece.region.slice(1)) : { x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2 }
    const round = piece.region.reduce((s, ring) => s + ring.reduce((t, q, i) => t + dist(q, ring[(i + 1) % ring.length]), 0), 0)
    const fixed = !main && !room && (piece.size < 0.5 || (piece.lower && (piece.size * 2) / round < NARROW))
    const pick = main || room ? -1 : chosen(b, { levelId: level.id, area: piece.region, rect, all: piece.whole, several: piece.several })
    const own = !!room || (pick >= 0 && !fixed)
    const r: Roof = room ? room.roof! : main ? roof! : fixed ? { kind: 'flat', pitch: 15, overhang: 0.05 } : own ? b.roofParts![pick].roof : partDefault(roof!, piece.lower, rect)
    // out to the face of the outside walls, facing included; or of the frame of the glass, or the posts
    const out = room && (room.make || room.open) ? 0.05 : Math.max(0.05, ...levelWalls(level).filter((w) => w.shared === 1).map((w) => w.thickness / 2)) + 0.014
    const asked = overhangAsBuilt(r.overhang ?? 0.3)
    // a slope comes down as it goes out: one that goes a long way out stops before it gets to the ground
    const o = r.kind === 'flat' ? asked : Math.min(asked, Math.max(1.5, (H - 0.1) / steepness(r)))
    const up = levelAbove(b, level)
    const same = levelFootprint(level)
    const above = up && piece.lower ? levelFootprint(up) : []
    // it is built against what is there already, and takes no notice of what is to join it later, bar leaving its eaves off there
    const house = room ? levelFootprint(plainly(level)) : []
    const before = room && !roof ? house : order.slice(0, index).flatMap((x) => (x.level === level ? [x.region] : []))
    const sides = [0, 1, 2, 3].map((k) => lookAlong(rect, k, before, above))
    const eaveCuts = [0, 1, 2, 3].map((k) => lookAlong(rect, k, same, above).cuts)
    const joined = sides.map((s) => s.joined > 0.5)
    const tall = sides.map((s) => s.tall > 0.5)
    // the side it is built against, if it is: a higher wall for choice, then the longest
    let against = -1
    sides.forEach((s, k) => {
      if (!joined[k]) return
      const score = (tall[k] ? 1000 : 0) + s.len * s.joined
      if (against < 0 || score > (tall[against] ? 1000 : 0) + sides[against].len * sides[against].joined) against = k
    })
    // the outer faces: out past the wall where it is an outside wall, on its middle where the building carries on
    const edge = { x0: rect.x0 - (joined[3] ? 0 : out), x1: rect.x1 + (joined[1] ? 0 : out), y0: rect.y0 - (joined[0] ? 0 : out), y1: rect.y1 + (joined[2] ? 0 : out) }
    if (main) form.rect = edge
    /**
     * How steep it can be: no higher at the top than the eaves of the storey beside it, and nowhere over the
     * sill of a window that looks out over it. `run` is how far up the slope it gets in front of a stretch of
     * one of its sides, and `full` how far it goes in all; it always gets to rise a little.
     */
    const held = (t: number, full: number, eaves: boolean, run: (k: number, from: number, to: number) => number): number => {
      if (!up) return t
      let most = t
      sides.forEach((side, k) => {
        if (!side.tall) return
        if (eaves) most = Math.min(most, Math.max(0.3, up.elevation + up.height - H) / full)
        const flat = k === 0 || k === 2
        const line = [rect.y0, rect.x1, rect.y1, rect.x0][k]
        const [lo, hi] = flat ? [rect.x0 - o, rect.x1 + o] : [rect.y0 - o, rect.y1 + o]
        for (const w of up.openings) {
          const [off, s] = flat ? [w.y, w.x] : [w.x, w.y]
          if (Math.abs(off - line) > 0.4 || s + w.width / 2 < lo || s - w.width / 2 > hi) continue
          const r = Math.min(full, run(k, s - w.width / 2, s + w.width / 2))
          if (r > 0.01) most = Math.min(most, Math.max(0.3 / full, (up.elevation + w.sill - 0.1 - H) / r))
        }
      })
      return most
    }

    const name = room?.name ?? enclosedRooms(level).find((rm) => pointInPoly(at, rm.poly))?.name ?? level.name
    const over = room ? `${theOf(name)}${name}` : roomsUnder(plainly(level), (q) => (spans ? inRegions(q, [piece.region]) : inRect(q, rect)))
    const covering = r.cover ?? (roof && !clearRoof(roof) && (r.kind === 'flat') === (roof.kind === 'flat') ? roof.cover : undefined)
    const part: RoofPart = { key: `${level.id}:${index}`, name, title: '', over, ...(room && { room: room.id }), levelId: level.id, main, lower: piece.lower, fixed, area: piece.region, rect, at, all: piece.whole, several: piece.several, base: H, top: H, roof: r, own, ...(covering && { cover: covering }), leans: against >= 0, beside: above, rooms: same }
    form.parts.push(part)

    if (r.kind === 'flat') {
      // a rectangle is taken out past its outside walls only; an awkward outline is grown all round
      const grown = piece.whole
        ? roofed(piece.region, piece.lower && !room ? Math.min(0.15, out + o) : out + o)
        : [rectRegion({ x0: rect.x0 - (joined[3] ? 0 : out + o), x1: rect.x1 + (joined[1] ? 0 : out + o), y0: rect.y0 - (joined[0] ? 0 : out + o), y1: rect.y1 + (joined[2] ? 0 : out + o) })]
      const beside = [...above, ...house]
      const ring = r.lantern && lanternIn(piece.region)
      const off = ring ? [...beside, [ring]] : beside
      for (const region of off.length ? subtract(grown, off) : grown) form.flats.push({ region, h: H, part: index, levelId: level.id })
      if (ring) lanterns.push({ on: index, ring })
      part.top = H + FLAT_THICK
      form.top = Math.max(form.top, part.top)
      built.push({ levelId: level.id, rect, edge, kind: 'flat', t: 0, alongX: true, hs: -1, run: 0 })
      return
    }

    let t = steepness(r)
    const turn = (((r.turn ?? 0) % 4) + 4) % 4
    const W = edge.x1 - edge.x0
    const D = edge.y1 - edge.y0
    // u runs along the ridge (or the eaves of a lean-to), v across the slope
    let alongX: boolean
    let hs = -1
    if (against < 0) {
      alongX = r.kind === 'hip' ? W >= D : W >= D !== (turn % 2 === 1)
      if (r.kind === 'mono') hs = alongX ? (turn >= 2 ? 0 : 2) : turn >= 2 ? 3 : 1
    } else if (r.kind === 'mono') {
      // falls away from the wall it is built against
      hs = (against + turn) % 4
      alongX = hs === 0 || hs === 2
    } else {
      // the ridge runs out from the wall it is built against
      alongX = (against === 1 || against === 3) !== (r.kind === 'gable' && turn % 2 === 1)
    }
    const [u0, u1, v0, v1] = alongX ? [edge.x0, edge.x1, edge.y0, edge.y1] : [edge.y0, edge.y1, edge.x0, edge.x1]
    // which side of the rectangle each end and each eaves is
    const [sU0, sU1, sV0, sV1] = alongX ? [3, 1, 0, 2] : [0, 2, 3, 1]
    const vm = (v0 + v1) / 2
    const pt = (u: number, v: number, h: number): RoofPt => (alongX ? { x: u, y: v, h } : { x: v, y: u, h })
    let within: Rect = edge
    let cover: Region[] | undefined
    const slope = (...q: RoofPt[]) => form.faces.push({ pts: q, kind: 'slope', levelId: level.id, part: index, within, ...(cover && { cover }) })
    const wall = (...q: RoofPt[]) => form.faces.push({ pts: q, kind: 'wall', levelId: level.id, part: index, within, ...(cover && { cover }) })
    // the roof next door, where this one runs into it: how steeply it climbs away from the side they share, how far it goes on climbing, and how much sooner it began
    const nextDoor = (k: number): { t: number; run: number; early: number } => {
      const none = { t: 0, run: 0, early: 0 }
      const mid = k === 0 ? { x: at.x, y: rect.y0 - 0.3 } : k === 2 ? { x: at.x, y: rect.y1 + 0.3 } : k === 1 ? { x: rect.x1 + 0.3, y: at.y } : { x: rect.x0 - 0.3, y: at.y }
      const n = built.find((x) => x.levelId === level.id && inRect(mid, x.rect))
      if (!n || n.kind === 'flat') return none
      const theirs = (k + 2) % 4
      const early = Math.abs([n.edge.y0, n.edge.x1, n.edge.y1, n.edge.x0][theirs] - [rect.y0, rect.x1, rect.y1, rect.x0][k])
      const eaves = n.alongX ? theirs === 0 || theirs === 2 : theirs === 1 || theirs === 3
      if (n.kind === 'mono') return theirs === (n.hs + 2) % 4 ? { t: n.t, run: n.run, early } : none
      return eaves || n.kind === 'hip' ? { t: n.t, run: n.run, early } : none
    }
    /** The overhang along one eaves, left off wherever the building carries on beside it. */
    const eaves = (side: number, from: number, to: number, vIn: number, vOut: number, He: number, mitre0 = 0, mitre1 = 0) => {
      // stopping at the outer face of the wall that comes out to meet it
      for (const [a, c] of leftOf(from, to, eaveCuts[side].map(([p, q]) => [p - out, q + out] as [number, number]))) slope(pt(a - (a === from ? mitre0 : 0), vOut, He), pt(c + (c === to ? mitre1 : 0), vOut, He), pt(c, vIn, H), pt(a, vIn, H))
    }
    const cut = (side: number) => eaveCuts[side].length > 0

    /** As steep as it can be with its top no higher than the eaves of the storey beside it, and under the sill of every window that looks out over it. `rise` is how far up the slope a place is. */
    const under = (rise: (q: Vec2) => number, full: number): number => {
      if (!up) return t
      let least = Math.min(t, Math.max(0.3, up.elevation + up.height - H) / full)
      for (const w of up.openings) {
        const [c, n] = [Math.cos(w.angle), Math.sin(w.angle)]
        const reach = [-0.5, -0.25, 0, 0.25, 0.5].flatMap((k) => {
          const q = v(w.x + c * k * w.width, w.y + n * k * w.width)
          const over = [1, -1].map((side) => v(q.x - n * side * 0.3, q.y + c * side * 0.3)).filter((x) => inRegions(x, [piece.region]) && !inRegions(x, above))
          return over.length ? [Math.max(rise(q), ...over.map(rise))] : []
        })
        const far = Math.max(0, ...reach)
        if (far > 0.01) least = Math.min(least, Math.max(0.3 / full, (up.elevation + w.sill - 0.1 - H) / far))
      }
      return least
    }
    // a gable that comes out square from the roof beside it is run into that, as any other is
    const square = !spans && r.kind === 'gable' && against >= 0 && !tall[against]
    const sided =
      r.facets && !square
        ? faceted(piece.region, {
            H,
            out,
            over: o,
            kind: r.kind,
            turn,
            tall: above,
            level: room ? house : before,
            t,
            // up against the house on its own storey, a lean-to goes in under the eaves of that
            hold: (rise, full, low) => Math.min(above.length ? under(rise, full) : t, low ? Math.max(0.04, (level.elevation + level.height - 0.03 - H) / full) : Infinity),
          })
        : undefined
    if (sided) {
      t = sided.t
      within = sided.edge
      cover = sided.cover
      part.leans = !!sided.leans
      part.beside = [...above, ...house]
      if (main) form.rect = sided.edge
      for (const q of sided.slopes) slope(...q)
      for (const q of sided.walls) wall(...q)
      part.top = sided.top + ROOF_THICK
      built.push({ levelId: level.id, rect, edge, kind: 'flat', t: 0, alongX, hs: -1, run: 0 })
    } else if (spans) {
      const tallBy = tallSides(piece.region, above)
      const most = Math.max(...tallBy)
      // the wall it is built against: as for any other where it is all but a plain rectangle
      const back = !piece.several && against >= 0 ? against : most > 0.5 ? tallBy.indexOf(most) : -1
      part.leans = back >= 0
      const all = [0, 1, 2, 3]
      const long = W >= D
      let falls: number[]
      if (r.kind === 'hip') falls = all.filter((k) => tallBy[k] < 0.5)
      else if (r.kind === 'gable') falls = (back < 0 ? long : back === 1 || back === 3) !== (turn % 2 === 1) ? [0, 2] : [1, 3]
      else if (back < 0) falls = [long !== (turn % 2 === 1) ? (turn >= 2 ? 2 : 0) : turn >= 2 ? 1 : 3]
      // away from the higher wall; and where that goes round a corner, away from both sides of it, with a hip between them
      else falls = turn || !piece.several ? [(back + 2 + turn) % 4] : all.filter((k) => tallBy[k] < 0.5 && tallBy[(k + 2) % 4] >= Math.max(1, most * 0.35))
      if (!falls.length) falls = r.kind === 'hip' ? all : [(Math.max(0, back) + 2) % 4]
      const s = spanning(piece.region, {
        H,
        out,
        over: o,
        falls,
        above,
        t,
        hold: (rise, full) => (back < 0 ? t : under(rise, full)),
      })
      t = s.t
      within = s.edge
      cover = s.cover
      if (main) form.rect = s.edge
      for (const q of s.slopes) slope(...q)
      for (const q of s.walls) wall(...q)
      part.top = s.top + ROOF_THICK
      // nothing is built against it on its own storey: it has the whole of the outline to itself
      built.push({ levelId: level.id, rect, edge, kind: 'flat', t: 0, alongX, hs: -1, run: 0 })
    } else if (r.kind === 'mono') {
      const S = v1 - v0
      const lowAtV0 = hs === sV1
      // along its two sides it is only as high in front of a window as it has got to by there
      t = held(t, S, sides[hs].tall > 0, (k, from, to) => (k === sU0 || k === sU1 ? (lowAtV0 ? to - v0 : v1 - from) : S))
      const sLow = lowAtV0 ? sV0 : sV1
      const vLow = lowAtV0 ? v0 : v1
      const vHigh = lowAtV0 ? v1 : v0
      const dir = lowAtV0 ? 1 : -1
      const oLow = joined[sLow] ? 0 : o
      const oHigh = joined[hs] ? 0 : o
      const Ua = u0 - (joined[sU0] ? 0 : o)
      const Ub = u1 + (joined[sU1] ? 0 : o)
      const hi = H + S * t
      const Hh = H + (S + oHigh) * t
      const He = H - oLow * t
      if (cut(sLow) && oLow > 0) {
        slope(pt(Ua, vLow, H), pt(Ub, vLow, H), pt(Ub, vHigh + dir * oHigh, Hh), pt(Ua, vHigh + dir * oHigh, Hh))
        eaves(sLow, Ua, Ub, vLow, vLow - dir * oLow, He)
      } else slope(pt(Ua, vLow - dir * oLow, He), pt(Ub, vLow - dir * oLow, He), pt(Ub, vHigh + dir * oHigh, Hh), pt(Ua, vHigh + dir * oHigh, Hh))
      // the cheeks, and the wall under the high side where it is not built against one
      if (!tall[sU0]) wall(pt(u0, vLow, H), pt(u0, vHigh, H), pt(u0, vHigh, hi))
      if (!tall[sU1]) wall(pt(u1, vLow, H), pt(u1, vHigh, H), pt(u1, vHigh, hi))
      if (!tall[hs]) wall(pt(u0, vHigh, H), pt(u1, vHigh, H), pt(u1, vHigh, hi), pt(u0, vHigh, hi))
      part.top = Hh + ROOF_THICK
      built.push({ levelId: level.id, rect, edge, kind: 'mono', t, alongX, hs, run: S })
    } else {
      const half = (v1 - v0) / 2
      const L = u1 - u0
      const ends = [sU0, sU1].map((k) => ({ k, joined: joined[k], tall: tall[k], next: joined[k] && !tall[k] ? nextDoor(k) : { t: 0, run: 0, early: 0 } }))
      const oneEnd = ends[0].joined !== ends[1].joined
      if (r.kind === 'hip' && oneEnd && half > L) {
        // wider than it is deep: one slope down the front and a hip at either side, all rising to the wall behind
        t = held(t, L, true, (k, from, to) => (k === sU0 || k === sU1 ? (from < vm && to > vm ? half : half - Math.min(Math.abs(from - vm), Math.abs(to - vm))) : L))
        const back = ends[0].joined ? u0 : u1
        const front = ends[0].joined ? u1 : u0
        const dir = ends[0].joined ? 1 : -1
        const Hh = H + L * t
        const He = H - o * t
        slope(pt(front + dir * o, v0 - o, He), pt(front + dir * o, v1 + o, He), pt(back, v1 - L, Hh), pt(back, v0 + L, Hh))
        slope(pt(back, v0 - o, He), pt(front + dir * o, v0 - o, He), pt(back, v0 + L, Hh))
        slope(pt(back, v1 + o, He), pt(front + dir * o, v1 + o, He), pt(back, v1 - L, Hh))
        if (!ends.some((e) => e.tall)) wall(pt(back, v0, H), pt(back, v1, H), pt(back, v1 - L, Hh), pt(back, v0 + L, Hh))
        part.top = Hh + ROOF_THICK
        built.push({ levelId: level.id, rect, edge, kind: 'hip', t, alongX, hs: -1, run: L })
      } else {
        t = held(t, half, true, (k, from, to) => ((k === sU0 || k === sU1) && (from > vm || to < vm) ? half - Math.min(Math.abs(from - vm), Math.abs(to - vm)) : half))
        const rise = half * t
        const Hr = H + rise
        const He = H - o * t
        const hip = r.kind === 'hip'
        // each end: where the covering stops, where the ridge stops, and whether a wall or a hip closes it
        const end = ends.map((e, i) => {
          const sign = i === 0 ? -1 : 1
          const u = i === 0 ? u0 : u1
          // a hip comes in by half the width; two that would pass each other meet in the middle
          const run = Math.min(half, ends[1 - i].joined ? L : L / 2)
          if (!e.joined) return { u, cover: u + sign * o, ridge: hip ? u - sign * run : u + sign * o, free: true, close: !hip }
          // run on into the roof next door until the ridge meets its slope, which starts from the top of the storey
          const into = e.next.t > 0 ? Math.max(0, Math.min((rise - (level.elevation + level.height - H)) / e.next.t, e.next.run) - e.next.early) + 0.02 : 0
          return { u, cover: u + sign * into, ridge: u + sign * into, free: false, close: !e.tall && e.next.t <= 0 }
        })
        const [a, c] = end
        const [w0, w1] = [a.free ? a.u : a.cover, c.free ? c.u : c.cover]
        within = alongX ? { x0: w0, x1: w1, y0: v0, y1: v1 } : { x0: v0, x1: v1, y0: w0, y1: w1 }
        ;[
          { side: sV0, vIn: v0, vOut: v0 - o },
          { side: sV1, vIn: v1, vOut: v1 + o },
        ].forEach(({ side, vIn, vOut }) => {
          const m0 = hip && a.free ? o : 0
          const m1 = hip && c.free ? o : 0
          if (joined[side]) {
            // built against something along this eaves: no overhang on it at all
            slope(pt(hip ? (a.free ? a.u : a.cover) : a.cover, vIn, H), pt(hip ? (c.free ? c.u : c.cover) : c.cover, vIn, H), pt(c.ridge, vm, Hr), pt(a.ridge, vm, Hr))
          } else if ((cut(side) || a.cover !== (a.free ? a.cover : a.u) || c.cover !== (c.free ? c.cover : c.u)) && o > 0) {
            // where it runs on into the roof next door there are no eaves: they would hang down into the room below
            slope(pt(hip && a.free ? a.u : a.cover, vIn, H), pt(hip && c.free ? c.u : c.cover, vIn, H), pt(c.ridge, vm, Hr), pt(a.ridge, vm, Hr))
            eaves(side, a.free && !hip ? a.cover : a.u, c.free && !hip ? c.cover : c.u, vIn, vOut, He, m0, m1)
          } else slope(pt(a.cover, vOut, He), pt(c.cover, vOut, He), pt(c.ridge, vm, Hr), pt(a.ridge, vm, Hr))
        })
        end.forEach((e, i) => {
          if (hip && e.free) {
            const sign = i === 0 ? -1 : 1
            slope(pt(e.u + sign * o, v0 - o, He), pt(e.u + sign * o, v1 + o, He), pt(e.ridge, vm, Hr))
          } else if (e.close) wall(pt(e.u, v0, H), pt(e.u, v1, H), pt(e.u, vm, Hr))
          // wide enough to stand up over the ridge of the roof it runs into: the end that shows above that is closed too
          else if (!e.free && !ends[i].tall && rise > ends[i].next.t * ends[i].next.run + 0.05) wall(pt(e.cover, v0, H), pt(e.cover, v1, H), pt(e.cover, vm, Hr))
        })
        part.top = Hr + ROOF_THICK
        built.push({ levelId: level.id, rect, edge, kind: r.kind, t, alongX, hs: -1, run: half })
      }
    }
    if (t < steepness(r) - 1e-6) part.held = Math.round((Math.atan(t) * 180) / Math.PI)
    form.top = Math.max(form.top, part.top)
  })
  if (form.parts[0]?.main) form.base = form.parts[0].base
  form.over = loft < 0 && !lanterns.length ? form.faces : form.faces.slice(0, loft < 0 ? undefined : loft)
  for (const { on, ring } of lanterns) {
    const host = form.parts[on]
    const base = host.base + FLAT_THICK + KERB
    const t = Math.tan((LANTERN_PITCH * Math.PI) / 180)
    const s = faceted([ring], { H: base, out: 0.04, over: 0.04, kind: 'hip', turn: 0, tall: [], level: [], t, hold: () => t })
    if (!s) continue
    const top = s.top + ROOF_THICK
    const cover = 'glass-clear'
    form.parts.push({ ...host, key: `${host.key}:lantern`, title: `${host.name} lantern`, lantern: on, main: false, fixed: true, area: [ring], base, top, cover, roof: { kind: 'hip', pitch: LANTERN_PITCH, overhang: 0.04, cover }, leans: false, beside: [] })
    for (const pts of s.slopes) form.faces.push({ pts, kind: 'slope', levelId: host.levelId, part: form.parts.length - 1, within: s.edge, cover: s.cover })
    host.top = Math.max(host.top, top)
    form.top = Math.max(form.top, top)
  }
  const listed = form.parts.filter((x) => !x.fixed && !x.room)
  for (const x of form.parts) if (x.room && x.lantern === undefined) x.title = `${x.name} roof`
  for (const x of listed) {
    const mates = listed.filter((q) => q.levelId === x.levelId)
    x.title = `${b.levels.find((l) => l.id === x.levelId)!.name} roof${mates.length > 1 ? ` ${mates.indexOf(x) + 1} of ${mates.length}` : ''}`
  }
  for (const l of b.levels)
    for (const w of (l.attic && l.roofWindows) || []) {
      const h = roofHole(form.over, l, l.attic!.over ?? form.levelId, w)
      if (h) form.holes.push(h)
    }
  return form
}

/** The four sides of a rectangle, as lines each with the rectangle on its positive side. */
const sidesOf = (r: Rect): ((q: Vec2) => number)[] => [(q) => q.x - r.x0, (q) => r.x1 - q.x, (q) => q.y - r.y0, (q) => r.y1 - q.y]
/** An outline on plan with whatever is out under the overhang of a roof, past the walls it stands on, left off. */
export const noOverhang = (f: RoofFace, poly: Vec2[]): Vec2[] => sidesOf(f.within).reduce((q, line) => (q.length ? sideOf(q, line) : q), poly)
/** What a slope covers on plan inside its own walls, overhang left out, as lines each with that on its positive side. */
function solidOf(f: RoofFace): ((q: Vec2) => number)[] {
  const turn = Math.sign(polyArea(f.pts))
  return [
    ...f.pts.map((a, i) => {
      const c = f.pts[(i + 1) % f.pts.length]
      return (q: Vec2) => turn * ((c.x - a.x) * (q.y - a.y) - (c.y - a.y) * (q.x - a.x))
    }),
    ...sidesOf(f.within),
  ]
}
/**
 * The other slopes a face may run in under: those of the other roofs of its storey. One that is cut to its outline has none of them against it.
 * The roof of a conservatory or a porch is put up against a house that is finished: the tiles of that go on under it, and the end of it stays shut behind it, or anybody in there would look up into the loft.
 */
const others = (form: RoofForm, f: RoofFace) =>
  f.cover ? [] : form.faces.filter((g) => g.kind === 'slope' && g.levelId === f.levelId && g.part !== f.part && !g.cover && (!form.parts[g.part].room || !!form.parts[f.part].room))

/** Where a slope is out of sight under another roof of the same storey, as outlines on plan; and the valleys along the edges of that. */
export function buried(form: RoofForm, f: RoofFace): { under: Vec2[][]; valleys: [Vec2, Vec2][] } {
  const under: Vec2[][] = []
  const valleys: [Vec2, Vec2][] = []
  const own = planeOf(f)
  if (own)
    for (const g of others(form, f)) {
      const plane = planeOf(g)
      if (!plane) continue
      const both = solidOf(g).reduce((poly, line) => (poly.length ? sideOf(poly, line) : poly), f.pts.map((q) => v(q.x, q.y)))
      if (both.length < 3 || Math.abs(polyArea(both)) < 1e-4) continue
      const over = (q: Vec2) => plane.at(q) - own.at(q)
      const most = Math.max(...both.map(over))
      // two that lie in the same plane: one of them is enough
      if (most < 0.001 && (Math.min(...both.map(over)) < -0.001 || form.faces.indexOf(g) > form.faces.indexOf(f))) continue
      const poly = most < 0.001 ? both : sideOf(both, over)
      if (poly.length < 3 || Math.abs(polyArea(poly)) < 1e-4) continue
      under.push(poly)
      if (most >= 0.001) poly.forEach((q, i) => {
        const r = poly[(i + 1) % poly.length]
        if (dist(q, r) > 0.05 && Math.abs(over(q)) < 1e-4 && Math.abs(over(r)) < 1e-4) valleys.push([q, r])
      })
    }
  return { under, valleys }
}

/** What there is to see of a slope, on plan: less what is let into it, what runs in under another roof, and anywhere a taller part of the building stands. */
export function slopeShown(form: RoofForm, face: number): Region[] {
  const f = form.faces[face]
  const plan = f.pts.map((q) => v(q.x, q.y))
  const whole = cutOut(plan, [...form.holes.filter((x) => x.face === face).map((x) => x.foot), ...buried(form, f).under])
  const left = f.cover ? overlap(whole, f.cover) : whole
  const { beside, rooms, base } = form.parts[f.part]
  const plane = planeOf(f)
  // an overhang goes no further than the wall of the room next door: it is lower there than the ceiling
  const low = plane ? sideOf(plan, (q) => base - 0.005 - plane.at(q)) : []
  const gone = [...beside, ...(low.length > 2 && Math.abs(polyArea(low)) > 1e-3 ? overlap([[low]], rooms) : [])]
  return gone.length ? subtract(left, gone) : left
}

/**
 * The same for the wall under the end of a roof, looked at square on: along it from its first corner, and up.
 * One roof running into the end of another leaves the way open between them.
 */
export function endShown(form: RoofForm, face: number, openings: Vec2[][] = []): Region[] {
  const f = form.faces[face]
  const [a, b] = f.pts
  const L = dist(a, b)
  if (L < 0.01) return []
  const at = (s: number) => v(a.x + ((b.x - a.x) * s) / L, a.y + ((b.y - a.y) * s) / L)
  const foot = Math.min(...f.pts.map((q) => q.h)) - 1
  const cuts = [...openings]
  for (const g of others(form, f)) {
    const plane = planeOf(g)
    if (!plane) continue
    let [s0, s1] = [0, L]
    for (const line of solidOf(g)) {
      const [p, q] = [line(at(s0)), line(at(s1))]
      if (p < 0 && q < 0) s1 = s0
      else if (p < 0) s0 += ((s1 - s0) * p) / (p - q)
      else if (q < 0) s1 = s0 + ((s1 - s0) * p) / (p - q)
    }
    if (s1 - s0 > 0.01) cuts.push([v(s0, foot), v(s1, foot), v(s1, plane.at(at(s1))), v(s0, plane.at(at(s0)))])
  }
  const { beside } = form.parts[f.part]
  if (beside.length) {
    const top = Math.max(...f.pts.map((q) => q.h)) + 1
    const n = Math.max(1, Math.ceil(L / 0.02))
    let from = -1
    for (let i = 0; i <= n; i++) {
      const is = i < n && inRegions(at(((i + 0.5) * L) / n), beside)
      if (is && from < 0) from = i
      if (is || from < 0) continue
      cuts.push([v((from * L) / n, foot), v((i * L) / n, foot), v((i * L) / n, top), v((from * L) / n, top)])
      from = -1
    }
  }
  return cutOut(f.pts.map((q) => v((q.x - a.x) * ((b.x - a.x) / L) + (q.y - a.y) * ((b.y - a.y) / L), q.h)), cuts)
}

/** The roof over a room, where it is not the main one. */
export function roofOver(b: Building, levelId: string, poly: Vec2[]): RoofPart | undefined {
  if (poly.length < 3) return undefined
  const mid = clearMiddle(poly, [])
  return roofForm(b)?.parts.find((x) => !x.main && !x.fixed && x.levelId === levelId && inRegions(mid, [x.area]))
}

/** A few words for the roof a part has. */
export function partSummary(part: RoofPart): string {
  const name = part.roof.kind === 'mono' ? 'Lean-to' : (ROOF_KINDS.find((k) => k.id === part.roof.kind)?.label ?? 'Roof')
  return part.roof.kind === 'flat' ? name : `${name} · ${part.held ?? Math.round(part.roof.pitch)}°`
}

/** One line to describe the roof of a building by, or all of them where it has several. */
export function roofSummary(b: Building): string {
  const r = b.roof
  const name = (kind: RoofKind) => ROOF_KINDS.find((k) => k.id === kind)?.label ?? 'Roof'
  const all = roofForm(b)?.parts.filter((x) => !x.fixed) ?? []
  if (!r) return all.length ? `No main roof · ${all.length > 1 ? `${all.length} others` : `one over ${all[0].over}`}` : 'No roof'
  if (all.length > 1) return `${all.length} roofs · ${[...new Set(all.map((x) => name(x.roof.kind).toLowerCase()))].join(', ')}`
  return r.kind === 'flat' ? `${name(r.kind)} roof` : `${name(r.kind)} roof · ${Math.round(r.pitch)}°`
}
