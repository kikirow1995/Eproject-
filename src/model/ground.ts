// The garden and the grounds: lawns, patios, decking, gravel, beds, ponds and
// garden steps — each at its own height, level or sloping — and the fences,
// hedges and walls that run round them.

import { difference, union } from 'polyclip-ts'
import { bbox, buildingFootprint, pointInPoly, polyArea, toSite, v } from '../geom/geom'
import { shaped } from '../geom/regions'
import { plural, uid } from './ops'
import type { Ground, GroundKind, ID, Project, Vec2 } from './types'

export interface GroundKindInfo {
  id: GroundKind
  label: string
  /** Runs along a line (a fence, a hedge, a wall) rather than covering a shape. */
  line?: boolean
  /** The height a new one is given: above the ground for a surface, how tall for a fence, hedge or wall. */
  level: number
  /** How thick a line is drawn, metres. */
  thick?: number
  /** Colour on plan and, near enough, in 3D. */
  color: string
  hint: string
}

export const GROUND_KINDS: GroundKindInfo[] = [
  { id: 'lawn', label: 'Lawn', level: 0, color: '#7fae62', hint: 'Grass. Give it a height to make a raised or sunken lawn, or a far-side height to make a bank.' },
  { id: 'patio', label: 'Patio', level: 0, color: '#c8c2b4', hint: 'Stone or concrete slabs.' },
  { id: 'decking', label: 'Decking', level: 0.3, color: '#b08a5c', hint: 'Timber boards, usually raised a step or two.' },
  { id: 'paving', label: 'Block paving', level: 0, color: '#b9856a', hint: 'A drive or a path in blocks.' },
  { id: 'gravel', label: 'Gravel', level: 0, color: '#cfc6ad', hint: 'Gravel or chippings.' },
  { id: 'bed', label: 'Planting bed', level: 0.15, color: '#7a5a3c', hint: 'A flower or vegetable bed. Raise it for a raised bed.' },
  { id: 'pond', label: 'Pond', level: -0.15, color: '#5f9fc4', hint: 'Water. Its height is the water level.' },
  { id: 'steps', label: 'Garden steps', level: 0, color: '#a9a69c', hint: 'A flight between two heights. Set the height at each end and which way it climbs.' },
  { id: 'fence', label: 'Fence', line: true, level: 1.8, thick: 0.06, color: '#8a6a44', hint: 'Tap along the boundary. Height is how tall it stands.' },
  { id: 'hedge', label: 'Hedge', line: true, level: 1.5, thick: 0.6, color: '#4f7f43', hint: 'Tap along its line.' },
  { id: 'gwall', label: 'Garden wall', line: true, level: 0.9, thick: 0.22, color: '#9a8f86', hint: 'A brick or stone wall. Tap along its line.' },
]
export const GROUND_KIND = Object.fromEntries(GROUND_KINDS.map((k) => [k.id, k])) as Record<GroundKind, GroundKindInfo>

export const isLine = (g: Pick<Ground, 'kind'>): boolean => !!GROUND_KIND[g.kind]?.line
export const isArea = (g: Pick<Ground, 'kind' | 'pts'>): boolean => !isLine(g) && g.pts.length >= 3

/** Add a piece of garden. Surfaces drawn later lie over those drawn earlier. */
export function addGround(p: Project, kind: GroundKind, pts: Vec2[], opts: Partial<Ground> = {}): Ground {
  const k = GROUND_KIND[kind]
  p.ground ??= []
  const n = p.ground.filter((g) => g.kind === kind).length + 1
  const g: Ground = { id: uid(), name: n > 1 ? `${k.label} ${n}` : k.label, kind, pts: pts.map((q) => v(q.x, q.y)), level: k.level, ...opts }
  if (kind === 'steps' && g.to === undefined) g.to = g.level + 0.5
  p.ground.push(g)
  return g
}

export function removeGround(p: Project, id: ID) {
  if (p.ground) p.ground = p.ground.filter((g) => g.id !== id)
}

/** What is laid out in a garden or round a site, to be said in a line: "3 surfaces", "2 fences and walls", "1 road or path". */
export function laidOut(p: Project): string[] {
  const lines = (p.ground ?? []).filter(isLine).length
  const flat = (p.ground?.length ?? 0) - lines
  const roads = p.roads?.length ?? 0
  return [...(flat ? [plural(flat, 'surface')] : []), ...(lines ? [plural(lines, 'fence or wall', 'fences and walls')] : []), ...(roads ? [plural(roads, 'road or path', 'roads and paths')] : [])]
}

/** The lowest a piece of ground gets. */
export const lowOf = (g: Ground) => (isLine(g) ? 0 : Math.min(g.level, g.to ?? g.level))

/** Whether a surface slopes or steps from one height to another. */
export const slopes = (g: Ground) => !isLine(g) && g.to !== undefined && Math.abs(g.to - g.level) > 1e-6

/** How many risers a flight of garden steps has: about 170 mm each. */
export const stepsIn = (g: Ground) => Math.max(1, Math.min(200, Math.round(Math.abs((g.to ?? g.level) - g.level) / 0.17)))

/** How far across a sloping surface a place is, 0 at the side it starts from and 1 at the side it climbs to. */
export function along(g: Ground, at: Vec2): number {
  const b = bbox(g.pts)
  const w = Math.max(1e-6, b.maxX - b.minX)
  const h = Math.max(1e-6, b.maxY - b.minY)
  const d = (((g.dir ?? 0) % 4) + 4) % 4
  const t = d === 0 ? (b.maxY - at.y) / h : d === 1 ? (at.x - b.minX) / w : d === 2 ? (at.y - b.minY) / h : (b.maxX - at.x) / w
  return Math.max(0, Math.min(1, t))
}

/** The height of a surface at a place on it. */
export function heightIn(g: Ground, at: Vec2): number {
  if (!slopes(g)) return g.level
  const rise = g.to! - g.level
  const t = along(g, at)
  if (g.kind !== 'steps') return g.level + rise * t
  const n = stepsIn(g)
  return g.level + (rise * Math.min(n, Math.floor(t * n + 1e-9) + 1)) / n
}

/** The surface that is uppermost at a place on the site, and how high the ground is there. */
export function groundAt(p: Pick<Project, 'ground'>, at: Vec2): { g: Ground; y: number } | undefined {
  const list = p.ground
  if (!list?.length) return undefined
  for (let i = list.length - 1; i >= 0; i--) {
    const g = list[i]
    if (isArea(g) && pointInPoly(at, g.pts)) return { g, y: heightIn(g, at) }
  }
  return undefined
}

/** How high the ground is at a place on the site: 0 where nothing has been laid. */
export const groundHeight = (p: Pick<Project, 'ground'>, at: Vec2): number => groundAt(p, at)?.y ?? 0

// ───────────────────────── What shows of each surface ─────────────────────────

type Ring = [number, number][]
/** One piece of a surface: its outline first, then any holes in it. */
export type Patch = Vec2[][]

const ring = (poly: Vec2[]): Ring => {
  const r = poly.map((q) => [q.x, q.y] as [number, number])
  if (r.length) r.push([r[0][0], r[0][1]])
  return r
}
const unring = (r: Ring): Vec2[] => {
  const out = r.map(([x, y]) => ({ x, y }))
  const a = out[0]
  const b = out[out.length - 1]
  if (out.length > 1 && Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) out.pop()
  return out
}
const patches = (geom: Ring[][]): Patch[] =>
  geom
    .map((poly) => poly.map(unring).filter((r) => r.length >= 3))
    .filter((reg) => reg.length > 0 && Math.abs(polyArea(reg[0])) > 0.005)
    .map((reg) => [reg[0], ...reg.slice(1).filter((h) => Math.abs(polyArea(h)) > 0.002)])

export interface GroundPiece {
  g: Ground
  /** The parts of it that show: what is left once later surfaces and buildings have been taken out. */
  patches: Patch[]
  /** A tread of a flight of steps: the height it is at. Undefined for anything else. */
  tread?: number
}

export interface GroundShown {
  pieces: GroundPiece[]
  /** The open ground that is left around them. */
  open: Patch[]
}

let known: { of: unknown[]; shown: GroundShown } | undefined

/**
 * Every surface cut down to the part of it that shows — later surfaces lie
 * over earlier ones, and buildings stand on all of them — with a flight of
 * steps split into its treads. Also the open ground that is left around them.
 *
 * It is worked out once: the very same answer is given for as long as the ground is what it was and the same rooms stand on it
 * in the same places, so that whoever has laid it can tell that nothing has to be laid again. A door made wider, a wall
 * upstairs or a new facing takes nothing out of a lawn.
 */
export function groundPieces(p: Project, span = 600): GroundShown {
  const of = [span, p.ground, ...p.buildings.flatMap((b) => (b.grounds ? [] : [b.origin.x, b.origin.y, b.rotation, ...buildingFootprint(b)]))]
  if (known && of.length === known.of.length && of.every((x, i) => Object.is(x, known!.of[i]))) return known.shown
  const shown = cutGround(p, span)
  // a job still being put together may change and be the same thing to look at
  known = of.every((x) => Object.isFrozen(x)) ? { of, shown } : undefined
  return shown
}

function cutGround(p: Project, span: number): GroundShown {
  const areas = (p.ground ?? []).filter(isArea)
  const boxed = (poly: Vec2[]) => ({ shape: [[ring(poly)]], box: bbox(poly) })
  const laid = areas.map((g) => boxed(g.pts))
  const feet = p.buildings.flatMap((b) => (b.grounds ? [] : buildingFootprint(b).filter((f) => f.length >= 3).map((f) => boxed(f.map((q) => toSite(b, q))))))
  const pieces: GroundPiece[] = []
  const laidAll: Ring[][][] = []
  for (let i = 0; i < areas.length; i++) {
    const g = areas[i]
    const { shape, box } = laid[i]
    const over = [...laid.slice(i + 1), ...feet]
    // Only what comes near it can take anything out of it, and on a site most things do not: they are left out before they cost
    // anything. With nothing near it is cut all the same, which puts right a shape that was drawn across itself.
    const near = over.filter(({ box: b }) => b.minX < box.maxX + 0.01 && box.minX < b.maxX + 0.01 && b.minY < box.maxY + 0.01 && box.minY < b.maxY + 0.01)
    let shown: Ring[][]
    try {
      shown = over.length ? shaped('cut', shape, ...near.map((q) => q.shape)) : shape
    } catch {
      shown = shape
    }
    if (shown.length) laidAll.push(shown)
    if (g.kind === 'steps' && slopes(g)) {
      // one flat tread at a time, each a strip across the flight
      const n = stepsIn(g)
      const b = bbox(g.pts)
      const d = (((g.dir ?? 0) % 4) + 4) % 4
      for (let k = 0; k < n; k++) {
        const t0 = k / n
        const t1 = (k + 1) / n
        const pad = 0.5
        let strip: Vec2[]
        if (d === 1 || d === 3) {
          const w = b.maxX - b.minX
          const x0 = d === 1 ? b.minX + w * t0 : b.maxX - w * t1
          const x1 = d === 1 ? b.minX + w * t1 : b.maxX - w * t0
          strip = [v(x0, b.minY - pad), v(x1, b.minY - pad), v(x1, b.maxY + pad), v(x0, b.maxY + pad)]
        } else {
          const h = b.maxY - b.minY
          const y0 = d === 2 ? b.minY + h * t0 : b.maxY - h * t1
          const y1 = d === 2 ? b.minY + h * t1 : b.maxY - h * t0
          strip = [v(b.minX - pad, y0), v(b.maxX + pad, y0), v(b.maxX + pad, y1), v(b.minX - pad, y1)]
        }
        let part: Ring[][] = []
        try {
          part = shaped('cross', shown, [[ring(strip)]])
        } catch {
          part = []
        }
        const ps = patches(part)
        if (ps.length) pieces.push({ g, patches: ps, tread: g.level + ((g.to! - g.level) * (k + 1)) / n })
      }
      continue
    }
    const ps = patches(shown)
    if (ps.length) pieces.push({ g, patches: ps })
  }
  // the open ground: everything that has had nothing laid on it
  let open: Patch[] = []
  if (areas.length) {
    const all = areas.flatMap((g) => g.pts)
    const bb = bbox(all)
    const cx = (bb.minX + bb.maxX) / 2
    const cy = (bb.minY + bb.maxY) / 2
    const far = [v(cx - span, cy - span), v(cx + span, cy - span), v(cx + span, cy + span), v(cx - span, cy + span)]
    try {
      // under a building the open ground carries on, as it does where nothing has been laid
      open = laidAll.length ? patches(difference([ring(far)], union(laidAll[0], ...laidAll.slice(1)))) : [[far]]
    } catch {
      open = []
    }
  }
  return { pieces, open }
}

/** How far down the sides of raised and sunken ground are carried, so that no gap shows under them. */
export function groundFloor(p: Pick<Project, 'ground'>): number {
  let low = 0
  for (const g of p.ground ?? []) if (!isLine(g)) low = Math.min(low, lowOf(g))
  return low - 0.4
}

/** Area of a surface on plan, m², or the length of a fence, hedge or wall, m. */
export function groundSize(g: Ground): number {
  if (!isLine(g)) return g.pts.length >= 3 ? Math.abs(polyArea(g.pts)) : 0
  let L = 0
  for (let i = 1; i < g.pts.length; i++) L += Math.hypot(g.pts[i].x - g.pts[i - 1].x, g.pts[i].y - g.pts[i - 1].y)
  return L
}

/** A height in words: "level with the ground", "300 mm up", "150 mm down". */
export function heightWords(m: number): string {
  const mm = Math.round(m * 1000)
  if (mm === 0) return 'level with the ground'
  const a = Math.abs(mm)
  const s = a >= 1000 ? `${(a / 1000).toFixed(2).replace(/0$/, '')} m` : `${a} mm`
  return `${s} ${mm > 0 ? 'up' : 'down'}`
}
