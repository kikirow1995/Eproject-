// What is fixed to something that is no wall: a socket on a pillar, a board on the side of a machine, a lamp on a beam. It is held at the
// middle of that, as what is on a wall is held at the middle of the wall, and its face is so far out from there (`proud`). Where the
// pillar goes it goes as well. A section of a wall that stands out is that wall: what is on the wall there is on the front of it.

import { produce } from 'immer'
import { fabricOf, halfOut, isBuilt, offThing, onSide, takesFixings } from './fabric'
import { shiftItem } from './notes'
import { looksAlong, onThing } from './stand'
import { pointKind } from './catalog'
import type { Asset, Board, ID, Level, Placed, Point, Project, Vec2 } from './types'

const mm = (n: number) => Math.round(n * 1000) / 1000 + 0

/** Whether something goes up past a height. */
const reaches = (a: Asset, h: number) => h > a.h - 0.02 && h < a.h + a.ht + 0.02

/** A place on the side of something, for what is fixed to it. */
export const sidePlace = (a: Asset, at: Vec2, h: number, out?: Vec2): Placed => {
  const to = onSide(a, at, out)
  return { buildingId: a.buildingId, levelId: a.levelId, ...to, h, fixed: a.id, proud: mm(halfOut(a, to.angle)) }
}

/**
 * The pillar that is meant by a tap on the plan, for something that goes so high up: the one that it is on, or right by and nearer to than
 * to any wall (`wall`: how far off the face of that is). Where no wall is in reach it can be anything that stands there, a machine or a
 * worktop in the middle of the floor.
 */
export function pillarBy(p: Pick<Project, 'assets'>, l: Pick<Level, 'id'>, at: Vec2, h: number, wall: number | undefined, near = 0.25): Placed | undefined {
  let best: { a: Asset; far: number } | undefined
  for (const a of p.assets) {
    if (a.levelId !== l.id || !takesFixings(a) || !reaches(a, h)) continue
    const pillar = isBuilt(a, 'pillar')
    if (!pillar && (wall !== undefined || fabricOf(a))) continue
    const far = offThing(a, at)
    if (far > (pillar ? near : 0) || (wall !== undefined && far > 0 && far > wall - 0.01)) continue
    if (!best || far < best.far || (far === best.far && a.w * a.d < best.a.w * best.a.d)) best = { a, far }
  }
  return best && sidePlace(best.a, at, h)
}

/** The pillar itself, for what hangs on one: the one that a tap is on or right by, and nearer to than to the wall. */
export function pillarAt(p: Pick<Project, 'assets'>, l: Pick<Level, 'id'>, at: Vec2, wall: number): Asset | undefined {
  const to = pillarBy({ assets: p.assets.filter((a) => isBuilt(a, 'pillar')) }, l, at, 1, wall)
  return to && p.assets.find((a) => a.id === to.fixed)
}

/** How high what goes on the ceiling is, at a place: as high as the ceiling is there, or the underside of a beam that goes across it. */
export function underBeam(p: Pick<Project, 'assets'>, l: Pick<Level, 'id'>, at: Vec2, ceiling: number): number {
  const over = p.assets.filter((a) => a.levelId === l.id && isBuilt(a, 'beam') && a.h > 1.5 && a.h < ceiling && offThing(a, at) === 0)
  return Math.min(ceiling, ...over.map((a) => mm(a.h)))
}

/** The middle of the underside of a beam, as far along it as a place is. */
export function underOf(a: Asset, at: Vec2): Vec2 {
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  const along = Math.max(-a.w / 2, Math.min(a.w / 2, (at.x - a.x) * c + (at.y - a.y) * s))
  return { x: mm(a.x + c * along), y: mm(a.y + s * along) }
}

/** Equipment or a picture with its back to the side of a pillar: where its middle is, and how it is turned. */
export function backedTo(a: Asset, at: Vec2, d: number, out?: Vec2): { x: number; y: number; angle: number; fixed: ID } {
  const to = onSide(a, at, out)
  const far = halfOut(a, to.angle) + d / 2
  return { x: mm(to.x + Math.cos(to.angle) * far), y: mm(to.y + Math.sin(to.angle) * far), angle: to.angle - Math.PI / 2, fixed: a.id }
}

/** How far out the front of a section is that stands before the place that something is held at in a wall, where there is one. */
function overIt(sections: readonly Asset[], it: Placed): number | undefined {
  let out: number | undefined
  for (const a of sections) {
    if (a.levelId !== it.levelId || !reaches(a, it.h)) continue
    const way = looksAlong(a)
    const at = onThing(a, it)
    if (way.x * Math.cos(it.angle) + way.y * Math.sin(it.angle) < 0.9 || Math.abs(at.x) > a.w / 2 || at.y > a.d / 2 || at.y < -a.d / 2 - 0.3) continue
    // in the middle of a frame it is on the wall that the frame goes round
    const e = a.frame && a.frame < a.w / 2 - 0.01 ? a.frame : 0
    if (e && Math.abs(at.x) < a.w / 2 - e && it.h < a.h + a.ht - e && (a.h < 0.05 || it.h > a.h + e)) continue
    out = Math.max(out ?? 0, mm(a.d / 2 - at.y))
  }
  return out
}

type Kept = Placed & { id: ID }
type Kind = 'point' | 'board' | 'asset'
const kinds = (p: Project): [Kind, readonly Kept[]][] => [['point', p.points], ['board', p.boards], ['asset', p.assets]]

/** Whether it is the kind of thing that is fixed to the side of something. */
const onSides = (t: Kind, it: Kept) => (t === 'point' ? pointKind((it as Point).kind).mount === 'wall' : t === 'board' && (it as Board).kind !== 'feeder-pillar')

/** After any change: what is fixed to a pillar has gone where that went, and what has been taken off it, or is left when that goes, is fixed to it no more. */
export function settleFixed(next: Project, prev?: Project): Project {
  if (prev && next.assets === prev.assets && next.points === prev.points && next.boards === prev.boards) return next
  const sections = next.assets.filter((a) => isBuilt(a, 'section'))
  const due = kinds(next).flatMap(([t, list]) => list.filter((x) => x.fixed || x.proud !== undefined || (sections.length > 0 && onSides(t, x))).map((x) => ({ t, x })))
  if (!due.length) return next
  const was = prev && new Map(kinds(prev).flatMap(([, list]) => list.map((x) => [x.id, x] as const)))
  return produce(next, (d) => {
    for (const { t, x } of due) {
      const it = () => (t === 'point' ? d.points : t === 'board' ? d.boards : d.assets).find((y) => y.id === x.id)!
      const a = x.fixed ? next.assets.find((y) => y.id === x.fixed) : undefined
      if (!a) {
        if (x.fixed) delete it().fixed
        const out = onSides(t, x) ? overIt(sections, x) : undefined
        if (out === undefined ? x.proud !== undefined : x.proud !== out) {
          if (out === undefined) delete it().proud
          else it().proud = out
        }
        continue
      }
      const before = was?.get(x.id)
      const had = was?.get(a.id) as Asset | undefined
      const still = !!before && !!had && before.fixed === a.id && before.x === x.x && before.y === x.y && before.h === x.h && before.angle === x.angle && before.levelId === x.levelId
      let now: Placed = x
      const sized = !!had && (had.w !== a.w || had.d !== a.d)
      if (still && (had.x !== a.x || had.y !== a.y || had.h !== a.h || had.angle !== a.angle || had.levelId !== a.levelId)) {
        const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
        const q = onThing(had, x)
        const turned = x.angle + a.angle - had.angle
        now = { ...x, buildingId: a.buildingId, levelId: a.levelId, x: mm(a.x + q.x * c - q.y * s), y: mm(a.y + q.x * s + q.y * c), h: isBuilt(a, 'pillar') ? x.h : mm(x.h + a.h - had.h), angle: turned - Math.round(turned / (2 * Math.PI)) * 2 * Math.PI }
      }
      if (t === 'asset') {
        const own = now as Asset
        const out = { x: -Math.sin(own.angle), y: Math.cos(own.angle) }
        if (still && sized) now = { ...now, ...backedTo(a, now, own.d, out) }
        // taken somewhere else by itself, it is not on this one any more
        else if (a.levelId !== now.levelId || offThing(a, { x: now.x - (out.x * own.d) / 2, y: now.y - (out.y * own.d) / 2 }) > 0.03) {
          free(it())
          continue
        }
      } else {
        const to = onSide(a, now, { x: Math.cos(now.angle), y: Math.sin(now.angle) })
        if (a.levelId !== now.levelId || offThing(a, now) > 0.03) {
          free(it())
          continue
        }
        if (still && sized) now = { ...now, x: to.x, y: to.y }
        const proud = mm(halfOut(a, now.angle))
        if (proud !== x.proud) it().proud = proud
      }
      if (now === x) continue
      const live = it()
      shiftItem(d, t, live, now)
      Object.assign(live, { buildingId: now.buildingId, levelId: now.levelId, h: now.h, angle: now.angle })
    }
  })
}
function free(it: Placed) {
  delete it.fixed
  delete it.proud
}
