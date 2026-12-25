// What the demos that build a house do it with: setting the screen, and putting rooms, doors and items where they go.

import { rectPoly, v } from '../geom/geom'
import { placeAuto } from '../model/auto'
import { addOpening, addRoom } from '../model/ops'
import { defaultLayers, type UI } from '../model/store'
import type { Placed, Project, RoomType } from '../model/types'
import { CLEAR, resolve, type Ctx, type Sel, type UiPatch } from './step'

export const N = Math.PI / 2 // faces down the plan
export const S = -Math.PI / 2 // faces up the plan
export const E = 0
export const W = Math.PI

export const hit = (kind: string, key: string): Sel => (c) => `[data-hit="${kind}:${c.id[key]}"]`

// ───────────────────────── Setting the screen ─────────────────────────

/** A clean screen on a storey of the house, with anything else asked for on top. */
export const scene =
  (level: 'g' | 'f' = 'g', extra: UiPatch = {}): UiPatch =>
  (c, p) => ({ ...CLEAR, layers: { ...defaultLayers }, buildingId: c.id.house, levelId: c.id[level], ...resolve(extra, c, p) })

export const on = (level: 'g' | 'f', extra: Partial<UI> = {}): UiPatch => (c) => ({ buildingId: c.id.house, levelId: c.id[level], ...extra })
export const pick = (t: NonNullable<UI['selection']>['t'], key: string, extra: Partial<UI> = {}): UiPatch => (c) => ({ tool: 'select', selection: { t, id: c.id[key] } as UI['selection'], ...extra })

// ───────────────────────── Making things ─────────────────────────

export const house = (p: Project, c: Ctx) => p.buildings.find((b) => b.id === c.id.house)!
export const level = (p: Project, c: Ctx, k: 'g' | 'f') => house(p, c).levels.find((l) => l.id === c.id[k])!

export function room(p: Project, c: Ctx, k: 'g' | 'f', key: string, x0: number, y0: number, x1: number, y1: number, type: RoomType, name: string) {
  c.id[key] = addRoom(p, c.id.house, c.id[k], rectPoly(v(x0, y0), v(x1, y1)), type, name)!.id
}
export function door(p: Project, c: Ctx, k: 'g' | 'f', key: string, x: number, y: number, angle: number, width = 0.76, height = 2.0) {
  c.id[key] = addOpening(p, c.id.house, c.id[k], { kind: 'door', x, y, angle, width, height, sill: 0 })!.id
}
export function win(p: Project, c: Ctx, k: 'g' | 'f', key: string, x: number, y: number, angle: number, width = 1.2, height = 1.2, sill = 0.9) {
  c.id[key] = addOpening(p, c.id.house, c.id[k], { kind: 'window', x, y, angle, width, height, sill })!.id
}
export const G = (c: Ctx, x: number, y: number, h: number, angle = 0): Placed => ({ buildingId: c.id.house, levelId: c.id.g, x, y, h, angle })
export const F = (c: Ctx, x: number, y: number, h: number, angle = 0): Placed => ({ buildingId: c.id.house, levelId: c.id.f, x, y, h, angle })

/** Put an item down and let it wire itself, as a tap with the Electrics tool does. */
export function put(p: Project, c: Ctx, key: string, kind: string, at: Placed, label: string) {
  const r = placeAuto(p, kind, at, { label })
  c.id[key] = r.pointId
  return r
}
