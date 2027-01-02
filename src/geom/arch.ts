// The tops of openings that are arches: one line over the head of a doorway, a window or a way through, which every drawing of it goes by.

import type { ArchShape, Opening, Vec2 } from '../model/types'

type Headed = Pick<Opening, 'width' | 'height' | 'arch'>

export const ARCHES: { id: ArchShape; label: string }[] = [
  { id: 'round', label: 'Round' },
  { id: 'low', label: 'Shallow' },
  { id: 'pointed', label: 'Pointed' },
]

/** How high an arch is from where it starts to curve, where nobody has said: half a circle for a round one, where there is the height for that. */
export const usualRise = (as: ArchShape, o: Pick<Opening, 'width' | 'height'>): number => {
  const most = o.height * 0.7
  const own = as === 'low' ? Math.min(0.35, o.width * 0.15) : as === 'round' ? o.width / 2 : o.width * 0.75
  return Math.round(Math.max(0.03, Math.min(most, own)) * 1000) / 1000
}
/** How much of an opening its arch takes up: none of it, where its top is square. */
export const riseOf = (o: Headed): number => (o.arch ? Math.max(0.02, Math.min(o.height - 0.02, o.arch.rise)) : 0)

/** The line over the top of an opening, from one side of it to the other: how far along from its middle, and how high over the bottom of it. */
export function headLine(o: Headed, steps = 28): Vec2[] {
  const half = o.width / 2
  const rise = riseOf(o)
  const from = o.height - rise
  if (!o.arch || rise <= 0) return [{ x: -half, y: o.height }, { x: half, y: o.height }]
  const at = (x: number): number => {
    const k = Math.min(1, Math.abs(x) / half)
    if (o.arch!.as === 'round') return rise * Math.sqrt(Math.max(0, 1 - k * k))
    if (o.arch!.as === 'low') {
      const R = (half * half + rise * rise) / (2 * rise)
      return Math.sqrt(Math.max(0, R * R - x * x)) - (R - rise)
    }
    // two curves, each of them about a place on the line that they start from
    const c = (rise * rise - half * half) / (2 * half)
    const R = c + half
    return Math.sqrt(Math.max(0, R * R - (Math.abs(x) + c) * (Math.abs(x) + c)))
  }
  // closer together where it is steep, at the sides
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = -half * Math.cos((i * Math.PI) / steps)
    return { x, y: from + Math.max(0, i === 0 || i === steps ? 0 : at(x)) }
  })
}
/** How high an opening is over a place along it, measured from its bottom. */
export function headOver(o: Headed, x: number): number {
  const line = headLine(o)
  for (let i = 1; i < line.length; i++) if (x <= line[i].x) return line[i - 1].y + ((line[i].y - line[i - 1].y) * (x - line[i - 1].x)) / (line[i].x - line[i - 1].x || 1)
  return line[line.length - 1].y
}
/** All round an opening, square-on: from the foot of it at one side, over the top, to the foot at the other. */
export function outline(o: Headed & Pick<Opening, 'sill'>, along = 0): Vec2[] {
  const half = o.width / 2
  return [{ x: along - half, y: o.sill }, ...headLine(o).map((q) => ({ x: along + q.x, y: o.sill + q.y })), { x: along + half, y: o.sill }]
}
/** The same over a stretch of it that is all there is to be seen there: how far along a wall, and how high. `t`: where along that its middle is. Nothing where its top is square. */
export function headAlong(o: Headed & Pick<Opening, 'sill'>, t: number, s0: number, s1: number): Vec2[] | undefined {
  if (!o.arch) return undefined
  const at = (x: number) => ({ x, y: o.sill + headOver(o, x - t) })
  return [at(s0), ...headLine(o).map((q) => ({ x: t + q.x, y: o.sill + q.y })).filter((q) => q.x > s0 + 1e-4 && q.x < s1 - 1e-4), at(s1)]
}
/** What is hung or let in under an arch: a door or a window as it would be with a square top, as high as where the arch starts. */
export const underArch = <T extends Headed>(o: T): T => {
  if (!o.arch) return o
  const { arch: _arch, ...rest } = o
  return { ...rest, height: Math.round((o.height - riseOf(o)) * 1000) / 1000 } as unknown as T
}
