// The shape of a building's roof, worked out from the storey it sits on.

import type { Building, Level, Roof, RoofKind, Vec2 } from '../model/types'
import { bbox, insetPoly, levelWalls } from './geom'
import { enclosedRooms, levelFootprint, uncovered, type Region } from './regions'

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
  /** Flat coverings: a flat main roof, and anything lower down that has nothing built over it. */
  flats: { region: Region; h: number; main: boolean }[]
  /** Outer face of the walls the main roof sits on. */
  rect: { x0: number; y0: number; x1: number; y1: number }
}

/** Thickness the roof covering is drawn with. */
export const ROOF_THICK = 0.09
export const FLAT_THICK = 0.2

/** The storey that carries the roof: the highest one with rooms, or failing that with anything drawn. */
export function roofLevel(b: Building): Level | undefined {
  const down = [...b.levels].sort((p, q) => q.elevation - p.elevation)
  return down.find((l) => enclosedRooms(l).length > 0) ?? down.find((l) => (l.walls ?? []).length > 0)
}

export function roofForm(b: Building): RoofForm | null {
  const roof = b.roof
  const lv = roofLevel(b)
  if (!roof || !lv) return null
  const print = levelFootprint(lv)
  const pts: Vec2[] = print.length ? print.flatMap((reg) => reg[0]) : (lv.walls ?? []).flatMap((w) => [w.a, w.b])
  if (pts.length < 2) return null
  const bb = bbox(pts)
  // out to the face of the outside walls, facing included
  const out = Math.max(0.05, ...levelWalls(lv).filter((w) => w.shared === 1).map((w) => w.thickness / 2)) + 0.014
  const rect = { x0: bb.minX - out, y0: bb.minY - out, x1: bb.maxX + out, y1: bb.maxY + out }
  const W = rect.x1 - rect.x0
  const D = rect.y1 - rect.y0
  if (W < 0.5 || D < 0.5) return null
  const H = lv.elevation + lv.height
  const o = Math.max(0, Math.min(1.5, roof.overhang ?? 0.3))
  const form: RoofForm = { kind: roof.kind, levelId: lv.id, base: H, top: H, faces: [], flats: [], rect }

  // lower roofs: single-storey parts with nothing over them
  for (const l of b.levels) {
    if (l.id === lv.id || l.elevation > lv.elevation) continue
    for (const region of uncovered(b, l)) form.flats.push({ region: grow(region, 0.15), h: l.elevation + l.height, main: false })
  }

  if (roof.kind === 'flat') {
    const main: Region[] = print.length
      ? print
      : [
          [
            [
              { x: bb.minX, y: bb.minY },
              { x: bb.maxX, y: bb.minY },
              { x: bb.maxX, y: bb.maxY },
              { x: bb.minX, y: bb.maxY },
            ],
          ],
        ]
    for (const region of main) form.flats.push({ region: grow(region, out + o), h: H, main: true })
    form.top = H + FLAT_THICK
    return form
  }

  const t = Math.tan((Math.max(5, Math.min(60, roof.pitch ?? 35)) * Math.PI) / 180)
  const turn = (((roof.turn ?? 0) % 4) + 4) % 4
  // u runs along the ridge (or the eaves of a lean-to), v across the slope
  const alongX = roof.kind === 'hip' ? W >= D : W >= D !== (turn % 2 === 1)
  const flip = roof.kind === 'mono' && turn >= 2
  const [u0, u1, v0, v1] = alongX ? [rect.x0, rect.x1, rect.y0, rect.y1] : [rect.y0, rect.y1, rect.x0, rect.x1]
  const vm = (v0 + v1) / 2
  const at = (u: number, v: number, h: number): RoofPt => {
    const vv = flip ? v0 + v1 - v : v
    return alongX ? { x: u, y: vv, h } : { x: vv, y: u, h }
  }
  const U0 = u0 - o
  const U1 = u1 + o
  const V0 = v0 - o
  const V1 = v1 + o
  const He = H - o * t
  const slope = (...pts: RoofPt[]) => form.faces.push({ pts, kind: 'slope' })
  const wall = (...pts: RoofPt[]) => form.faces.push({ pts, kind: 'wall' })

  if (roof.kind === 'gable') {
    const Hr = H + ((v1 - v0) / 2) * t
    slope(at(U0, V0, He), at(U1, V0, He), at(U1, vm, Hr), at(U0, vm, Hr))
    slope(at(U0, V1, He), at(U1, V1, He), at(U1, vm, Hr), at(U0, vm, Hr))
    wall(at(u0, v0, H), at(u0, v1, H), at(u0, vm, Hr))
    wall(at(u1, v0, H), at(u1, v1, H), at(u1, vm, Hr))
    form.top = Hr + ROOF_THICK
  } else if (roof.kind === 'hip') {
    const half = (V1 - V0) / 2
    const Hr = He + half * t
    const r0 = Math.min(U0 + half, (U0 + U1) / 2)
    const r1 = Math.max(U1 - half, (U0 + U1) / 2)
    slope(at(U0, V0, He), at(U1, V0, He), at(r1, vm, Hr), at(r0, vm, Hr))
    slope(at(U0, V1, He), at(U1, V1, He), at(r1, vm, Hr), at(r0, vm, Hr))
    slope(at(U0, V0, He), at(U0, V1, He), at(r0, vm, Hr))
    slope(at(U1, V0, He), at(U1, V1, He), at(r1, vm, Hr))
    form.top = Hr + ROOF_THICK
  } else {
    const hi = H + (v1 - v0) * t
    const Hh = H + (V1 - v0) * t
    slope(at(U0, V0, He), at(U1, V0, He), at(U1, V1, Hh), at(U0, V1, Hh))
    wall(at(u0, v0, H), at(u0, v1, H), at(u0, v1, hi))
    wall(at(u1, v0, H), at(u1, v1, H), at(u1, v1, hi))
    wall(at(u0, v1, H), at(u1, v1, H), at(u1, v1, hi), at(u0, v1, hi))
    form.top = Hh + ROOF_THICK
  }
  return form
}

/** Push the outline of an area outwards (its holes stay as they are). */
function grow(region: Region, d: number): Region {
  return [insetPoly(region[0], -d), ...region.slice(1)]
}

/** One line to describe a roof by. */
export function roofSummary(b: Building): string {
  const r = b.roof
  if (!r) return 'No roof'
  const name = ROOF_KINDS.find((k) => k.id === r.kind)?.label ?? 'Roof'
  return r.kind === 'flat' ? `${name} roof` : `${name} roof · ${Math.round(r.pitch)}°`
}
