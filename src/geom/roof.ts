// The shape of a building's roof, worked out from the storey it sits on.

import type { Building, Level, Roof, RoofKind, Vec2 } from '../model/types'
import { bbox, insetPoly, levelAbove, levelWalls, pointInPoly } from './geom'
import { enclosedRooms, inRegions, levelFootprint, regionArea, uncovered, type Region } from './regions'
import { roofHole, type RoofHole } from './roofwindows'
import { kept } from './still'

export const ROOF_KINDS: { id: RoofKind; label: string; sub: string }[] = [
  { id: 'gable', label: 'Gable', sub: 'Two slopes meeting at a ridge' },
  { id: 'hip', label: 'Hip', sub: 'Slopes on all four sides' },
  { id: 'mono', label: 'Lean-to', sub: 'One slope' },
  { id: 'flat', label: 'Flat', sub: 'Follows the outline' },
]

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
  name: string
  levelId: string
  main: boolean
  /** Lower than the top storey, with the building carrying on up beside it. */
  lower: boolean
  /** Too small to be anything but a flat capping. */
  fixed: boolean
  /** The middle of its walls, on plan. */
  rect: Rect
  at: Vec2
  /** Height of the top of its walls, and of its highest point. */
  base: number
  top: number
  /** The roof it has, and whether that was chosen for it or worked out. */
  roof: Roof
  own: boolean
  /** Whether there is a wall beside it for a lean-to to fall away from. */
  leans: boolean
  /** The pitch it is built at, in degrees, where that is less than was asked for: held down to stay under the windows of the storey above. */
  held?: number
}
export interface RoofForm {
  kind: RoofKind
  /** The storey the main roof sits on. */
  levelId: string
  /** Height of the top of that storey's walls. */
  base: number
  /** The highest point of the roof. */
  top: number
  faces: RoofFace[]
  /** Flat coverings: a flat main roof, and any other part that has been given one. */
  flats: { region: Region; h: number; main: boolean; levelId: string }[]
  /** Windows in the slopes, and dormers. */
  holes: RoofHole[]
  /** Outer face of the walls the main roof sits on. */
  rect: Rect
  /** Every roof the building has, the main one first. */
  parts: RoofPart[]
}

/** Thickness the roof covering is drawn with. */
export const ROOF_THICK = 0.09
export const FLAT_THICK = 0.2

/** The storey that carries the roof: the highest one with rooms, or failing that with anything drawn. */
export function roofLevel(b: Building): Level | undefined {
  const down = b.levels.filter((l) => !l.attic).sort((p, q) => q.elevation - p.elevation)
  return down.find((l) => enclosedRooms(l).length > 0) ?? down.find((l) => (l.walls ?? []).length > 0)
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
  const total = regionArea([region])
  const out: { rect: Rect; whole: boolean }[] = []
  for (let n = 0; n < 12; n++) {
    const r = biggest()
    if (!r || r.area < 0.05) break
    // a bay or a chimney breast is not worth a roof of its own: one roof covers the lot
    if (n === 0 && total - r.area < 0.5) return [all]
    out.push({ rect: { x0: xs[r.i0], y0: ys[r.j0], x1: xs[r.i1 + 1], y1: ys[r.j1 + 1] }, whole: false })
    for (let j = r.j0; j <= r.j1; j++) for (let i = r.i0; i <= r.i1; i++) inside[j][i] = false
  }
  return out.length ? out : [all]
}

/** The roof chosen for a part of a building, if one has been. */
function chosen(b: Building, levelId: string, rect: Rect): number {
  return (b.roofParts ?? []).findIndex((x) => x.levelId === levelId && inRect(x.at, rect))
}

/** Give a part of a building a roof of its own, or (with null) go back to the one worked out for it. */
export function setPartRoof(b: Building, part: Pick<RoofPart, 'levelId' | 'rect' | 'at'>, roof: Roof | null) {
  // settings for storeys that have gone are of no use to anyone
  const list = (b.roofParts ?? []).filter((x) => b.levels.some((l) => l.id === x.levelId))
  const i = list.findIndex((x) => x.levelId === part.levelId && inRect(x.at, part.rect))
  if (i >= 0) list.splice(i, 1)
  if (roof) list.push({ levelId: part.levelId, at: { x: part.at.x, y: part.at.y }, roof })
  if (list.length) b.roofParts = list
  else delete b.roofParts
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
  /** How much of it has more building beside it, and how much has a higher wall. */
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

function deriveForm(b: Building): RoofForm | null {
  const roof = b.roof
  const lv = roofLevel(b)
  if (!roof || !lv) return null
  const print = levelFootprint(lv)
  const pts: Vec2[] = print.length ? print.flatMap((reg) => reg[0]) : (lv.walls ?? []).flatMap((w) => [w.a, w.b])
  if (pts.length < 2) return null
  const bb = bbox(pts)
  if (bb.maxX - bb.minX < 0.25 || bb.maxY - bb.minY < 0.25) return null

  // every piece that wants a roof: the top storey, split where it is not a plain rectangle, and whatever is uncovered lower down
  interface Piece {
    level: Level
    rect: Rect
    region: Region
    whole: boolean
    lower: boolean
  }
  const pieces: Piece[] = []
  const split = (level: Level, regions: Region[], lower: boolean) => {
    for (const region of regions)
      for (const r of roofRects(region)) pieces.push({ level, rect: r.rect, region: r.whole ? region : rectRegion(r.rect), whole: r.whole, lower })
  }
  if (print.length) split(lv, print, false)
  else pieces.push({ level: lv, rect: { x0: bb.minX, y0: bb.minY, x1: bb.maxX, y1: bb.maxY }, region: rectRegion({ x0: bb.minX, y0: bb.minY, x1: bb.maxX, y1: bb.maxY }), whole: true, lower: false })
  const tops = pieces.sort((p, q) => rectArea(q.rect) - rectArea(p.rect))
  const lowers: Piece[] = []
  for (const l of b.levels) {
    if (l.id === lv.id || l.attic || l.elevation > lv.elevation) continue
    const n = pieces.length
    split(l, uncovered(b, l), true)
    lowers.push(...pieces.splice(n))
  }
  lowers.sort((p, q) => rectArea(q.rect) - rectArea(p.rect))
  const order = [...tops, ...lowers]
  if (rectArea(order[0].rect) < 0.25) return null

  const form: RoofForm = { kind: roof.kind, levelId: lv.id, base: lv.elevation + lv.height, top: lv.elevation + lv.height, faces: [], flats: [], holes: [], rect: order[0].rect, parts: [] }
  const built: Built[] = []
  const names = new Map<string, number>()

  order.forEach((piece, index) => {
    const main = index === 0
    const { level, rect } = piece
    const H = level.elevation + level.height
    const at = { x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2 }
    const fixed = !main && rectArea(rect) < 0.5
    const pick = main ? -1 : chosen(b, level.id, rect)
    const own = pick >= 0 && !fixed
    const r: Roof = main ? roof : fixed ? { kind: 'flat', pitch: 15, overhang: 0.05 } : own ? b.roofParts![pick].roof : partDefault(roof, piece.lower, rect)
    // out to the face of the outside walls, facing included
    const out = Math.max(0.05, ...levelWalls(level).filter((w) => w.shared === 1).map((w) => w.thickness / 2)) + 0.014
    const o = Math.max(0, Math.min(1.5, r.overhang ?? 0.3))
    const up = levelAbove(b, level)
    const same = levelFootprint(level)
    const above = up && piece.lower ? levelFootprint(up) : []
    const sides = [0, 1, 2, 3].map((k) => lookAlong(rect, k, main ? [] : same, above))
    // the main roof takes no notice of what joins it, bar leaving its eaves off there
    const eaveCuts = main ? [0, 1, 2, 3].map((k) => lookAlong(rect, k, same, above).cuts) : sides.map((s) => s.cuts)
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
    // how far it can rise: to the eaves of the storey beside it, or to the sill of any window that looks out over it
    let room = Infinity
    if (tall.some(Boolean) && up) {
      let lim = up.elevation + up.height
      tall.forEach((is, k) => {
        if (!is) return
        const flat = k === 0 || k === 2
        const line = [rect.y0, rect.x1, rect.y1, rect.x0][k]
        const [lo, hi] = flat ? [rect.x0 - o, rect.x1 + o] : [rect.y0 - o, rect.y1 + o]
        for (const w of up.openings) {
          const [off, s] = flat ? [w.y, w.x] : [w.x, w.y]
          if (Math.abs(off - line) < 0.4 && s + w.width / 2 > lo && s - w.width / 2 < hi) lim = Math.min(lim, up.elevation + w.sill - 0.1)
        }
      })
      room = Math.max(0.3, lim - H)
    }

    let name = 'Main roof'
    if (!main) {
      const under = enclosedRooms(level).find((rm) => pointInPoly(at, rm.poly))
      name = under?.name || (piece.lower ? 'Lower roof' : 'Side roof')
      const seen = (names.get(name) ?? 0) + 1
      names.set(name, seen)
      if (seen > 1) name = `${name} ${seen}`
    }
    const part: RoofPart = { key: `${level.id}:${index}`, name, levelId: level.id, main, lower: piece.lower, fixed, rect, at, base: H, top: H, roof: r, own, leans: against >= 0 }
    form.parts.push(part)

    if (r.kind === 'flat') {
      // a rectangle is taken out past its outside walls only; an awkward outline is grown all round
      const grown: Region = piece.whole
        ? grow(piece.region, piece.lower ? Math.min(0.15, out + o) : out + o)
        : rectRegion({ x0: rect.x0 - (joined[3] ? 0 : out + o), x1: rect.x1 + (joined[1] ? 0 : out + o), y0: rect.y0 - (joined[0] ? 0 : out + o), y1: rect.y1 + (joined[2] ? 0 : out + o) })
      form.flats.push({ region: grown, h: H, main, levelId: level.id })
      part.top = H + FLAT_THICK
      form.top = Math.max(form.top, part.top)
      built.push({ levelId: level.id, rect, kind: 'flat', t: 0, alongX: true, hs: -1, run: 0 })
      return
    }

    let t = Math.tan((Math.max(5, Math.min(75, r.pitch ?? 35)) * Math.PI) / 180)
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
    const slope = (...q: RoofPt[]) => form.faces.push({ pts: q, kind: 'slope', levelId: level.id })
    const wall = (...q: RoofPt[]) => form.faces.push({ pts: q, kind: 'wall', levelId: level.id })
    // the roof next door, where this one runs into it: how steeply it climbs away from the side they share, and how far
    const nextDoor = (k: number): { t: number; run: number } => {
      const mid = k === 0 ? { x: at.x, y: rect.y0 - 0.3 } : k === 2 ? { x: at.x, y: rect.y1 + 0.3 } : k === 1 ? { x: rect.x1 + 0.3, y: at.y } : { x: rect.x0 - 0.3, y: at.y }
      const n = built.find((x) => x.levelId === level.id && inRect(mid, x.rect))
      if (!n || n.kind === 'flat') return { t: 0, run: 0 }
      const theirs = (k + 2) % 4
      const eaves = n.alongX ? theirs === 0 || theirs === 2 : theirs === 1 || theirs === 3
      if (n.kind === 'mono') return theirs === (n.hs + 2) % 4 ? { t: n.t, run: n.run } : { t: 0, run: 0 }
      return eaves || n.kind === 'hip' ? { t: n.t, run: n.run } : { t: 0, run: 0 }
    }
    /** The overhang along one eaves, left off wherever the building carries on beside it. */
    const eaves = (side: number, from: number, to: number, vIn: number, vOut: number, He: number, mitre0 = 0, mitre1 = 0) => {
      // stopping at the outer face of the wall that comes out to meet it
      for (const [a, c] of leftOf(from, to, eaveCuts[side].map(([p, q]) => [p - out, q + out] as [number, number]))) slope(pt(a - (a === from ? mitre0 : 0), vOut, He), pt(c + (c === to ? mitre1 : 0), vOut, He), pt(c, vIn, H), pt(a, vIn, H))
    }
    const cut = (side: number) => eaveCuts[side].length > 0

    if (r.kind === 'mono') {
      const S = v1 - v0
      if (tall[hs]) t = Math.min(t, room / S)
      const lowAtV0 = hs === sV1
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
      built.push({ levelId: level.id, rect, kind: 'mono', t, alongX, hs, run: S })
    } else {
      const half = (v1 - v0) / 2
      const L = u1 - u0
      const ends = [sU0, sU1].map((k) => ({ k, joined: joined[k], tall: tall[k], next: joined[k] && !tall[k] ? nextDoor(k) : { t: 0, run: 0 } }))
      const oneEnd = ends[0].joined !== ends[1].joined
      if (r.kind === 'hip' && oneEnd && half > L) {
        // wider than it is deep: one slope down the front and a hip at either side, all rising to the wall behind
        if (tall.some(Boolean)) t = Math.min(t, room / L)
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
        built.push({ levelId: level.id, rect, kind: 'hip', t, alongX, hs: -1, run: L })
      } else {
        if (tall.some(Boolean)) t = Math.min(t, room / half)
        const rise = half * t
        const Hr = H + rise
        const He = H - o * t
        const hip = r.kind === 'hip'
        // each end: where the covering stops, where the ridge stops, and whether a wall or a hip closes it
        const end = ends.map((e, i) => {
          const sign = i === 0 ? -1 : 1
          const u = i === 0 ? u0 : u1
          if (!e.joined) return { u, cover: u + sign * o, ridge: hip ? (i === 0 ? Math.min(u0 + half, (u0 + u1) / 2) : Math.max(u1 - half, (u0 + u1) / 2)) : u + sign * o, free: true, close: !hip }
          // run on into the roof next door until the ridge meets its slope
          const into = e.next.t > 0 ? Math.min(rise / e.next.t, e.next.run) + 0.02 : 0
          return { u, cover: u + sign * into, ridge: u + sign * into, free: false, close: !e.tall && e.next.t <= 0 }
        })
        const [a, c] = end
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
        })
        part.top = Hr + ROOF_THICK
        built.push({ levelId: level.id, rect, kind: r.kind, t, alongX, hs: -1, run: half })
      }
    }
    const asked = Math.tan((Math.max(5, Math.min(75, r.pitch ?? 35)) * Math.PI) / 180)
    if (t < asked - 1e-6) part.held = Math.round((Math.atan(t) * 180) / Math.PI)
    form.top = Math.max(form.top, part.top)
  })
  if (form.parts[0]) form.base = form.parts[0].base
  for (const l of b.levels)
    for (const w of (l.attic && l.roofWindows) || []) {
      const h = roofHole(form.faces, l, l.attic!.over ?? form.levelId, w)
      if (h) form.holes.push(h)
    }
  return form
}

/** Push the outline of an area outwards (its holes stay as they are). */
function grow(region: Region, d: number): Region {
  return [insetPoly(region[0], -d), ...region.slice(1)]
}

/** The roof over a room, where it is not the main one. */
export function roofOver(b: Building, levelId: string, poly: Vec2[]): RoofPart | undefined {
  if (poly.length < 3) return undefined
  const bb = bbox(poly)
  const mid = { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 }
  return roofForm(b)?.parts.find((x) => !x.main && !x.fixed && x.levelId === levelId && inRect(mid, x.rect))
}

/** A few words for the roof a part has. */
export function partSummary(part: RoofPart): string {
  const name = part.roof.kind === 'mono' ? 'Lean-to' : (ROOF_KINDS.find((k) => k.id === part.roof.kind)?.label ?? 'Roof')
  return part.roof.kind === 'flat' ? name : `${name} · ${part.held ?? Math.round(part.roof.pitch)}°`
}

/** One line to describe a roof by. */
export function roofSummary(b: Building): string {
  const r = b.roof
  if (!r) return 'No roof'
  const name = ROOF_KINDS.find((k) => k.id === r.kind)?.label ?? 'Roof'
  return r.kind === 'flat' ? `${name} roof` : `${name} roof · ${Math.round(r.pitch)}°`
}
