// What is laid out of doors, as the AI lays it and changes it: lawns, patios and decks, drives, roads and paths, fences and walls, each at its
// own height, level or sloping. A road or a path lies on the ground as that is, and has no height to give it. One that is given a height or
// a slope is made into a piece of the ground (see roadbed.ts), as its panel does, and the AI is told what it goes by then.

import { bbox, v } from '../geom/geom'
import { addGround, GROUND_KIND, heightWords, isLine, slopes } from '../model/ground'
import { inWords } from '../model/ops'
import { orderGround, roadToGround, setGroundKind } from '../model/roadbed'
import { addRoad, ensureGrounds, ROAD_KIND } from '../model/site'
import type { Ground, GroundKind, ID, Project, Road } from '../model/types'
import { asNow, type Boxes, type Told } from './boxes'
import { finishTo } from './finishes'
import { highSaid, outlineOf, roadLine, sideOf, spotOf, text, type PlanGround, type Side } from './plan'
import { refsOf } from './refs'

const WAYS: readonly Side[] = ['top', 'right', 'bottom', 'left']
const isRoad = (k: string): k is Road['kind'] => Object.hasOwn(ROAD_KIND, k)

/** How high each end of a surface is, in words and by the names that change has for it. Nothing of one that is level with the ground. */
export function heightSaid(g: Ground): string {
  const m = (n: number) => Math.round(n * 1000) / 1000
  if (isLine(g)) return `, ${m(g.level)} m tall`
  if (slopes(g)) return `, from level ${m(g.level)} to slope_to ${m(g.to!)} towards ${WAYS[(((g.dir ?? 0) % 4) + 4) % 4]}`
  return g.level ? `, level ${m(g.level)} (${heightWords(g.level)})` : ''
}

const RING = 'it goes round in a ring, which cannot have a height: draw it as two that meet'

export function layOutside(p: Project, list: PlanGround[], out: { made: string[]; look: string[] }, mine?: unknown) {
  if (!list.length) return
  ensureGrounds(p)
  const names = list.map((g) => {
    const climb = { ...(g.to !== undefined ? { to: g.to } : {}), ...(g.towards ? { dir: WAYS.indexOf(g.towards) } : {}) }
    let made: Ground | Road
    let t: 'ground' | 'road' = 'ground'
    if (isRoad(g.kind)) {
      const r = addRoad(p, g.kind, g.pts)
      if (g.width) r.width = g.width
      if (g.name) r.name = g.name
      const up = g.level || g.to !== undefined ? roadToGround(p, r.id, { level: g.level ?? 0, ...climb }) : undefined
      if (!up && (g.level || g.to !== undefined)) out.look.push(`${r.name} is level with the ground: ${RING}.`)
      if (!up) t = 'road'
      made = up ?? r
    } else made = addGround(p, g.kind, g.pts, { ...(g.level !== undefined ? { level: g.level } : {}), ...climb, ...(g.name ? { name: g.name } : {}) })
    if (g.notes) made.notes = g.notes
    const got = g.finish ? finishTo(p, { t, id: made.id }, g.finish, mine) : {}
    if (got.no) out.look.push(`${made.name}: ${got.no}.`)
    return `${made.name}${got.said ? ` ${got.said}` : ''}${t === 'ground' ? heightSaid(made as Ground) : ''}`
  })
  out.made.push(`Outside: ${inWords(names)}`)
}

/** Something that is there already, by what is in its panel. */
export function changeOutside(p: Project, was: { t: 'ground' | 'road'; id: ID }, set: Boxes, given: Told, move: Told | undefined, said: string[], no: (why: string) => void, mine?: unknown) {
  const { id } = was
  let { t } = was
  const ground = () => p.ground?.find((q) => q.id === id)
  const road = () => p.roads?.find((q) => q.id === id)
  const it = () => (t === 'ground' ? ground() : road())!
  const before = asNow([t, it()])
  const now = said.length
  // by the words that there are for how high something is
  const up = (['level', 'height', 'elevation'] as const).find((k) => set.has(k))
  const level = up && highSaid(given[up])
  const flat = set.has('slope_to') && /^(none|no|off|flat|level|false)$/i.test(String(given.slope_to))
  const to = flat || !set.has('slope_to') ? undefined : highSaid(given.slope_to)
  const kind = text(given.kind)?.toLowerCase()
  const turned = !!kind && Object.hasOwn(GROUND_KIND, kind)

  if (t === 'road' && (turned || level || to !== undefined)) {
    if (roadToGround(p, id)) {
      t = 'ground'
      said.push(`made a piece of the ground, so that it can have a height, and it goes by ${refsOf(p)('ground', id)} now`)
    } else no(RING)
  }
  const g = () => (t === 'ground' ? ground()! : undefined)
  const r = () => (t === 'road' ? road()! : undefined)
  if (kind) {
    if (t === 'road' && isRoad(kind)) {
      set.take('kind')
      const x = r()!
      if (kind === 'parking' && x.pts.length < 3) no('a car park or yard needs at least three corners: give it a box or corners')
      else {
        x.kind = kind
        x.width ||= ROAD_KIND[kind].width
      }
    } else if (t === 'ground' && turned) {
      set.take('kind')
      if (!setGroundKind(g()!, kind as GroundKind)) no('a surface needs at least three corners: give it a box or corners')
    }
  }
  set.text('name', (k) => (it().name = k))
  set.text('notes', (k) => (k ? (it().notes = k) : delete it().notes))
  if (r()) set.text('code', (k) => (r()!.code = k.toUpperCase().slice(0, 6)))

  const x = g()
  // what is as high as the ground is so already, for a road
  if (up && level !== undefined && !(t === 'road' && level)) {
    const ok = !x || !isLine(x) || level >= 0.05
    if (ok) set.take(up)
    if (ok && x) x.level = level
  }
  if (x && !isLine(x)) {
    const way = sideOf(given.towards ?? given.climbs)
    if (way) {
      set.take(set.has('towards') ? 'towards' : 'climbs')
      x.dir = WAYS.indexOf(way)
    }
    if (flat) {
      set.take('slope_to')
      if (x.kind === 'steps') no('steps go from one height to another: give level and slope_to')
      else delete x.to
    } else if (to !== undefined) {
      set.take('slope_to')
      x.to = to
    }
    set.one('order', ['top', 'bottom'] as const, (k) => orderGround(p, id, k))
  } else if (flat) set.take('slope_to')

  const at = move && spotOf(move.at)
  if (at) {
    const bb = bbox(it().pts)
    it().pts = it().pts.map((q) => v(q.x + at.x - bb.minX, q.y + at.y - bb.minY))
  } else if (move) no('say where its top left corner goes, with at: [x, y]')
  // a road is the line that it runs along, and a box is only how somebody says where that is. A fence is one too, and goes round a box
  const line = (r() ? r()!.kind !== 'parking' : isLine(g()!) && set.has('line')) ? roadLine(given) : undefined
  const poly = line?.pts ?? (r() && r()!.kind !== 'parking' ? undefined : outlineOf(given))
  if (poly) {
    for (const k of ['box', 'corners', 'line']) set.take(k)
    it().pts = poly
    if (r() && line?.width) r()!.width = line.width
  }
  if (r() && r()!.kind !== 'parking') set.num('width', (k) => (r()!.width = k), 0.2, 60)
  const drawn = asNow([t, it()]) !== before
  if (set.has('finish')) {
    const got = finishTo(p, { t, id }, set.take('finish'), mine)
    if (got.said) said.push(got.said)
    if (got.no) no(got.no)
  }
  if (drawn && (up || to !== undefined || flat) && g()) said.push(heightSaid(g()!).replace(/^, /, '') || 'level with the ground')
  else if (drawn && said.length === now) said.push('changed')
}
