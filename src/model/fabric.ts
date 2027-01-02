// The parts of a building that are put in one at a time and can be of any size: pillars and posts to hold up what is over them, beams, a
// section of a wall in another brick or standing out from the rest as a frame, and a piece of ceiling left open to the joists.
//
// Each is kept with the furniture, as something out of the library (shelf/structure.ts), so that it is moved, turned, copied, sized and
// found as that is. What is said here is what tells them from furniture: they are always there to be seen, they are drawn in real brick,
// stone or wood (three/pieces.ts), and they have rules of their own for where they go (fabricplace.ts). It is known by the id alone, and
// so before the library has come.

import type { Asset, ID, Level, Placed, Project, Vec2 } from './types'

export type Built = 'pillar' | 'beam' | 'section' | 'open'
export interface Fabric {
  built: Built
  /** How it is drawn: a block, something round, a length of rolled steel, or sawn wood. */
  form: 'block' | 'round' | 'steel' | 'wood'
}

export const FABRIC: Readonly<Record<ID, Fabric | undefined>> = {
  'pillar-square': { built: 'pillar', form: 'block' },
  'pillar-round': { built: 'pillar', form: 'round' },
  'pillar-steel': { built: 'pillar', form: 'steel' },
  'post-timber': { built: 'pillar', form: 'wood' },
  'beam-timber': { built: 'beam', form: 'wood' },
  'beam-steel': { built: 'beam', form: 'steel' },
  'beam-plastered': { built: 'beam', form: 'block' },
  'wall-section': { built: 'section', form: 'block' },
  'wall-frame': { built: 'section', form: 'block' },
  'open-ceiling': { built: 'open', form: 'wood' },
}
/** The colour of each that has one of its own, where nothing has been chosen for it. The rest go by what is round them. */
export const OWN_TONE: Readonly<Record<ID, string | undefined>> = { 'pillar-round': '#e9e6de', 'pillar-steel': '#6f7780', 'post-timber': '#a5743f', 'beam-timber': '#a5743f', 'beam-steel': '#6f7780', 'open-ceiling': '#a5743f' }
/** The letters that the numbers of them start with. */
export const FABRIC_CODES = ['PLR', 'BEM', 'WLS', 'OCL'] as const

/** What part of the building something is, or nothing where it is furniture or equipment. */
export const fabricOf = (a: { lib?: ID } | undefined): Fabric | undefined => (a?.lib && Object.hasOwn(FABRIC, a.lib) ? FABRIC[a.lib] : undefined)
export const isBuilt = (a: { lib?: ID } | undefined, as: Built): boolean => fabricOf(a)?.built === as

/** Whether it can be faced in brick, stone, render, tiles or anything else there is: all but joists. */
export const takesFinish = (a: { lib?: ID } | undefined): boolean => !!fabricOf(a) && !isBuilt(a, 'open')

/** How far a section has to stand out for it to be a wall of its own: for a socket to be let into it, and for there to be something to walk into. */
export const STANDS_OUT = 0.045
/** What is flush with a wall is this thick all the same, or the facing of the wall would be in front of it. */
export const FLUSH = 0.02
/** Half a brick, and a brick, with the joint. */
export const HALF_BRICK = 0.103
export const BRICK = 0.215

/** Every outline that is left open in the ceiling of a storey. */
export const openIn = (assets: readonly Asset[], l: Pick<Level, 'id'>): Vec2[][] =>
  assets.flatMap((a) => {
    if (a.levelId !== l.id || !isBuilt(a, 'open')) return []
    const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
    return [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: a.x + (i * a.w * c - j * a.d * s) / 2, y: a.y + (i * a.w * s + j * a.d * c) / 2 }))]
  })

// ───────────────────────── What is fixed to them ─────────────────────────

/** How far it is from the middle of something to the face of it that looks a certain way. `round`: it is the same all the way round. */
export function halfOut(a: Pick<Asset, 'w' | 'd' | 'angle' | 'lib'>, way: number): number {
  if (fabricOf(a)?.form === 'round') return a.w / 2
  const t = way - a.angle
  const [c, s] = [Math.abs(Math.cos(t)), Math.abs(Math.sin(t))]
  return Math.min(c > 1e-6 ? a.w / 2 / c : Infinity, s > 1e-6 ? a.d / 2 / s : Infinity)
}

/** What something is fixed to that is no wall, where that is still there. */
export function fixedTo(p: Pick<Project, 'assets'>, it: Pick<Placed, 'fixed' | 'levelId'>): Asset | undefined {
  return it.fixed ? p.assets.find((a) => a.id === it.fixed && a.levelId === it.levelId) : undefined
}
/** Whether things can be fixed to the sides of something: it is there for good, and there is enough of it. */
export function takesFixings(a: Pick<Asset, 'lib' | 'w' | 'd' | 'ht' | 'pointId' | 'boardId'>): boolean {
  const f = fabricOf(a)
  if (f) return f.built === 'pillar' || (f.built === 'section' && a.d >= STANDS_OUT) || f.built === 'beam'
  return !a.pointId && !a.boardId && Math.min(a.w, a.d) >= 0.05 && a.ht >= 0.3
}

/**
 * Where on the side of something a socket or a board goes: on the middle of it, facing out of that side, as what is on a wall is on the
 * middle of the wall. `at`: a place on or by it. `out`: the way that the side looks which is meant, where that is known.
 */
export function onSide(a: Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle' | 'lib'>, at: { x: number; y: number }, out?: { x: number; y: number }): { x: number; y: number; angle: number } {
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  const mm = (n: number) => Math.round(n * 1000) / 1000 + 0
  const local = (x: number, y: number) => ({ x: x * c + y * s, y: y * c - x * s })
  const q = local(at.x - a.x, at.y - a.y)
  const way = out && local(out.x, out.y)
  if (fabricOf(a)?.form === 'round') {
    const n = way ?? q
    // a quarter of a quarter turn at a time, so that it looks straight out into the room where that is as good
    const turn = Math.round(Math.atan2(n.y, n.x) / (Math.PI / 8)) * (Math.PI / 8)
    return { x: mm(a.x), y: mm(a.y), angle: tidy(turn + a.angle) }
  }
  // the side that it is nearest to, as the thing is: out past it by the most, or in from it by the least
  const across = way ? Math.abs(way.x) > Math.abs(way.y) : Math.abs(q.x) - a.w / 2 > Math.abs(q.y) - a.d / 2
  const n = across ? { x: Math.sign((way ?? q).x) || 1, y: 0 } : { x: 0, y: Math.sign((way ?? q).y) || 1 }
  // along it, and in from the edge: in the middle, where it is no wider than what goes on it
  const along = across ? q.y : q.x
  const half = (across ? a.d : a.w) / 2
  const room = Math.max(0, half - 0.06)
  const to = half < 0.13 || Math.abs(along) < 0.04 ? 0 : Math.max(-room, Math.min(room, along))
  const [x, y] = across ? [0, to] : [to, 0]
  return { x: mm(a.x + x * c - y * s), y: mm(a.y + x * s + y * c), angle: tidy(Math.atan2(n.y, n.x) + a.angle) }
}
const tidy = (a: number) => {
  const t = a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI
  return Math.abs(t) < 1e-9 ? 0 : t <= -Math.PI + 1e-9 ? Math.PI : t
}

/** How far a place is from the ground that something takes up: nothing, where it is on that. */
export function offThing(a: Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle' | 'lib'>, q: Vec2): number {
  const [c, s, x, y] = [Math.cos(a.angle), Math.sin(a.angle), q.x - a.x, q.y - a.y]
  const at = { x: Math.abs(x * c + y * s), y: Math.abs(y * c - x * s) }
  if (fabricOf(a)?.form === 'round') return Math.max(0, Math.hypot(at.x, at.y) - a.w / 2)
  return Math.hypot(Math.max(0, at.x - a.w / 2), Math.max(0, at.y - a.d / 2))
}
/** Whether something is fixed to what goes right up to the ceiling over it, or near enough: its cable comes down the inside of that. */
export function downInside(p: Pick<Project, 'assets'>, l: Pick<Level, 'height'>, it: Pick<Placed, 'fixed' | 'levelId'>): boolean {
  const a = fixedTo(p, it)
  return !!a && a.h + a.ht > l.height - 0.3
}
