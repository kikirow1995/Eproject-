// The tools of the plan at work in the 3D view: what a place on the screen comes to for each of them, and what something in hand is
// moved along — the floor, the wall it is on, the slope of a roof. What the tools then do is the same as on the plan, in plan/tools.ts.

import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { atticOf } from '../geom/attic'
import { add, centroid, fromSite, lerp, mul, sideAtticOver, toSite, v } from '../geom/geom'
import { roofForm } from '../geom/roof'
import { justPut } from '../model/atHand'
import { pointKind } from '../model/catalog'
import { groundHeight } from '../model/ground'
import { aboutHit } from '../model/notes'
import type { Hit3D } from '../model/place'
import { ARROWS, nudge, paceOf } from '../model/placing'
import { groundsOf } from '../model/site'
import { looksAlong, under } from '../model/stand'
import { readOnly, useStore, type Tool } from '../model/store'
import type { ID, Vec2, Vec3 } from '../model/types'
import { OTHER } from '../model/wishes'
import { specOf } from '../plan/Things'
import { DRAGGED, usePlanTools, type Spot, type Surface, type Tools } from '../plan/tools'
import { dialogOpen } from '../ui/kit'
import { wallAlong } from './parts'
import type { Found, Hands, Viewer } from './viewer'
import { useWalking } from './walking'
import { homeOf, picked, placeOf } from './where'

/** Tools that draw on the floor. From outside, the walls are seen through while one of them is in use, and what is over that storey is off. */
export const ON_FLOOR = new Set<Tool>(['wall', 'room', 'poly', 'stairs', 'area', 'label', 'trace'])
/** Tools for the slope of a roof, which has to be on show. */
export const ON_ROOF = new Set<Tool>(['rooflight', 'dormer'])
/** And those that go into a wall. */
const IN_WALL = new Set<Tool>(['door', 'garage', 'window'])

/** What is small enough to be taken hold of by any part of it, once it has been picked. */
const SMALL = new Set(['point', 'board', 'asset', 'obs', 'note', 'wish'])
/** Which of the things tapped mean something to each tool. */
const MEANT: Partial<Record<Tool, RegExp>> = {
  point: /^(point|board):/,
  board: /^(point|board):/,
  obs: /^(point|board|asset):/,
  note: /^(point|board|asset|cable):/,
  wish: /^(point|board|asset|wish):/,
  connect: /^(point|board|tail):/,
  select: /^point:/,
  asset: /^asset:/,
}

/** What something in hand is moved along: the flat at a height, the floor with its foot so far from the finger, a wall, a slope, or whatever surface it is held over. `small`: it is this, which stands on tables. */
type Way = { on: 'flat'; high: number } | { on: 'foot'; high: number; by: Vec2; small?: ID } | { on: 'floor' | 'slope' | 'face' | 'run' } | { on: 'wall'; own: Vec2 }

/** How high over the site the floor being worked on is at a place: out of doors, the ground. */
export const floorOf = (t: Tools) => (q: Vec2) => (t.onGrounds ? groundHeight(t.p, q) : t.level.elevation)

/** Work on a storey from now on, with the view staying as it is. */
export function goTo(vw: Viewer, buildingId: ID, levelId: ID): void {
  const { ui, setUi } = useStore.getState()
  if (ui.buildingId === buildingId && ui.levelId === levelId) return
  vw.stay(levelId)
  setUi({ buildingId, levelId })
}

/** The tools, with the view to work in. `drawn` is told each time the view has been drawn from somewhere else. */
export function useHands(vw: Viewer, walk: boolean, drawn: RefObject<() => void>): Tools {
  /** Round about where it is being pointed at, for telling how many dots a metre is there. */
  const about = useRef<{ site: Vec2; high: number }>({ site: v(0, 0), high: 0 })
  const now = useRef<Tools>(null!)
  const surface = useMemo<Surface>(
    () => ({
      k: () => vw.scale(about.current.site, about.current.high),
      screen: (q, high = floorOf(now.current)(q)) => vw.pen(() => 0).at(q, high),
      near: (spot, not) => vw.near(spot.x, spot.y, not),
      // at once: what is done next is done on that storey
      goTo: (buildingId, levelId) => flushSync(() => goTo(vw, buildingId, levelId)),
      solid: walk ? 'walk' : '3d',
    }),
    [vw, walk],
  )
  const t = usePlanTools(surface)
  now.current = t

  useEffect(() => {
    let way: Way = { on: 'floor' }
    let last: Spot | undefined
    /** Where a handle was pressed that moves the whole of something, for as long as it has not gone anywhere: that is a tap on whatever is there. */
    let poked: Vec2 | undefined

    /** The building whose roof has been tapped, with the attic under that slope of it, if there is one, and the storey that is under it. */
    const underRoof = (hit: string) => {
      const { p } = now.current
      const [kind, id, i] = hit.split(':')
      // a window or a dormer that is in it already belongs to the attic it lets into
      const own = kind === 'roof' ? { buildingId: id, levelId: undefined } : homeOf(p, picked(hit))
      const b = p.buildings.find((q) => q.id === own?.buildingId)
      if (!b) return undefined
      const part = roofForm(b)?.parts[Number(i)]
      const under = b.levels.find((l) => l.id === (part?.levelId ?? own?.levelId))
      return { b, under, attic: part?.room ? undefined : part?.lower && under ? sideAtticOver(b, under) : atticOf(b) }
    }
    /** What the mark of a note or a fault goes on: a wall, a floor or a ceiling; and a roof as well, which is part of whatever is under it. */
    const markOn = (f: Found): Hit3D | null => {
      const home = !f.on && f.at && /^roof/.test(f.hit ?? '') ? underRoof(f.hit!) : undefined
      const l = home && (home.attic ?? home.under)
      if (!home || !l) return f.on
      const at = fromSite(home.b, v(f.at!.x, f.at!.z))
      return { buildingId: home.b.id, levelId: l.id, x: at.x, y: at.y, up: f.at!.y - l.elevation, surface: 'floor' }
    }

    /**
     * Where the cable in hand would be taken to. Seen from outside, what is being pointed at out in a room is somewhere at the
     * height that it runs at there, and not the floor that is seen beyond that.
     */
    const onRun = (x: number, y: number, on: Hit3D | null): Hit3D | null => {
      const { p, runHigh } = now.current
      const b = walk || on?.surface !== 'floor' ? undefined : p.buildings.find((q) => q.id === on.buildingId)
      const l = b?.levels.find((q) => q.id === on!.levelId)
      if (!on || !b || !l || b.grounds) return on
      const high = runHigh(on)
      const q = high === undefined ? undefined : vw.flat(x, y, high)
      return q ? { ...on, ...fromSite(b, q), up: high! - l.elevation } : on
    }

    /** Where on top of something it is being pointed at, for what stands on tables: the nearest of those there are, and none that is further off than `floor`, the floor or the foot of a wall that is seen there. */
    const topAt = (x: number, y: number, not: ID, floor: Vec2 | undefined): Vec3 | undefined => {
      const { p, building: b, level: l } = now.current
      const { from, way } = vw.line(x, y)
      let best: Vec3 | undefined
      let far = floor ? Math.hypot(floor.x - from.x, floor.y - from.z) : Infinity
      if (way.y < 0)
        for (const a of p.assets) {
          if (a.levelId !== l.id || a.id === not || !specOf(p, a)?.top) continue
          const high = floorOf(now.current)(toSite(b, v(a.x, a.y))) + a.h + a.ht
          const k = (high - from.y) / way.y
          const q = v(from.x + way.x * k, from.z + way.z * k)
          const off = k > 0 ? Math.hypot(q.x - from.x, q.y - from.z) : Infinity
          if (off < far && under(a, fromSite(b, q))) [best, far] = [{ x: q.x, y: high, z: q.y }, off]
        }
      return best
    }

    /** Where a place on the view is, for something that goes along a floor, a wall or a slope: nowhere, when it is over none of it. */
    const along = (x: number, y: number, w: Way): Omit<Spot, 'hit'> | undefined => {
      const { building: b, level: l, onGrounds } = now.current
      const say = (q: Vec3 | undefined, on: Hit3D | null = null) => {
        if (!q) return undefined
        about.current = { site: v(q.x, q.z), high: q.y }
        return { x, y, site: about.current.site, on }
      }
      const flat = (high: number, q = vw.flat(x, y, high)) => say(q && { x: q.x, y: high, z: q.y })
      switch (w.on) {
        case 'flat':
          return flat(w.high)
        case 'foot': {
          const [fx, fy] = [x - w.by.x, y - w.by.y]
          const floor = walk ? vw.foot(fx, fy, l.id, w.high) : vw.flat(fx, fy, w.high)
          const top = w.small ? topAt(fx, fy, w.small, floor) : undefined
          return top ? say(top) : say(floor && { x: floor.x, y: w.high, z: floor.y })
        }
        case 'floor':
          return onGrounds ? say(vw.find(x, y).at) : flat(l.elevation, walk ? vw.foot(x, y, l.id, l.elevation) : undefined)
        case 'slope':
          return say(vw.slope(x, y))
        case 'wall': {
          const on = wallAlong(b, l, vw.line(x, y), w.own)
          if (!on) return undefined
          // from now on it is this wall that it keeps to
          w.own = v(on.x, on.y)
          const q = toSite(b, w.own)
          return say({ x: q.x, y: l.elevation + on.up, z: q.y }, on)
        }
        case 'run': {
          const f = vw.find(x, y, { solid: true })
          return f.at && say(f.at, onRun(x, y, f.on))
        }
        case 'face': {
          const f = vw.find(x, y, { solid: true })
          const on = markOn(f)
          return on ? say(f.at, on) : undefined
        }
      }
    }

    /** What a thing goes along when it is moved. */
    const wayOf = (hit: string): Way => {
      const { p, building: b, level: l, onGrounds, selWell, selRun, gardens, roads } = now.current
      const [ht, id, i] = hit.split(':')
      const flat = (high = l.elevation): Way => ({ on: 'flat', high })
      const ground = (q: Vec2 | undefined) => flat(q && groundHeight(p, q))
      // an item is slid about at the height it is at
      const held = () => flat(placeOf(p, { t: ht as 'point' | 'board' | 'asset', id })?.pos.y)
      switch (ht) {
        case 'opening': {
          const o = l.openings.find((q) => q.id === id)
          return o ? { on: 'wall', own: v(o.x, o.y) } : flat()
        }
        case 'point':
        case 'board': {
          const it = ht === 'point' ? p.points.find((q) => q.id === id) : p.boards.find((q) => q.id === id)
          const onWall = it && !onGrounds && (ht === 'point' ? pointKind(it.kind).mount === 'wall' : it.kind !== 'feeder-pillar')
          return onWall ? { on: 'wall', own: v(it.x, it.y) } : held()
        }
        case 'asset': {
          // what hangs on a wall is slid along the face of that
          const a = p.assets.find((q) => q.id === id)
          return a && !onGrounds && specOf(p, a)?.stands === 'wall' ? { on: 'wall', own: add(a, mul(looksAlong(a), -a.d / 2)) } : held()
        }
        case 'wish': {
          const w = p.wishes?.find((q) => q.id === id)
          if (!w || w.kind === OTHER) return { on: 'face' }
          return !onGrounds && pointKind(w.kind).mount === 'wall' ? { on: 'wall', own: v(w.x, w.y) } : flat(placeOf(p, { t: 'wish', id })?.pos.y)
        }
        case 'obs':
        case 'note':
          return { on: 'face' }
        case 'roofwin':
          return { on: 'slope' }
        case 'well':
          return flat(selWell?.high)
        case 'via':
          return flat(selRun?.mids[Number(i)] && selRun.high(selRun.mids[Number(i)]))
        case 'mid': {
          const [q, r] = selRun?.all.slice(Number(i)) ?? []
          return flat(selRun && q && r && selRun.high(lerp(q, r, 0.5)))
        }
        case 'gv':
        case 'gm':
        case 'rv':
        case 'rm':
          return ground((ht[0] === 'g' ? gardens : roads).find((q) => q.id === id)?.pts[Number(i)])
        case 'ground':
          return ground(centroid(gardens.find((q) => q.id === id)?.pts ?? [v(0, 0)]))
        case 'building':
          return ground(toSite(b, v(0, 0)))
        default:
          // rooms, walls and stairs are moved about on their floor, and taken hold of down there
          return flat()
      }
    }
    /**
     * The same for what has been taken hold of there. On foot a thing is seen from the side, and it is moved by its foot: the level that
     * its middle is at is as good as edge on. And what stands on tables is taken from one to another, and down to the floor between them.
     */
    const heldBy = (hit: string, x: number, y: number): Way => {
      const w = wayOf(hit)
      const { p, building: b } = now.current
      const a = w.on === 'flat' && hit.startsWith('asset:') ? p.assets.find((q) => q.id === hit.slice(6)) : undefined
      const stands = a && specOf(p, a)?.stands
      if (!a || (stands !== 'top' && (!walk || stands === 'ceiling'))) return w
      const at = toSite(b, v(a.x, a.y))
      const floor = floorOf(now.current)(at)
      const foot = surface.screen(at, floor + a.h)
      return foot ? { on: 'foot', by: v(x - foot.x, y - foot.y), ...(stands === 'top' ? { high: floor, small: a.id } : { high: floor + a.h }) } : w
    }
    /** Whatever part of a building a place comes to, to the Site tool it is that building. */
    const whole = (hit: string | null) => {
      if (!hit || /^(road|ground|building|rv):/.test(hit)) return hit
      const { p } = now.current
      const id = hit.startsWith('roof:') ? hit.split(':')[1] : homeOf(p, picked(hit))?.buildingId
      const b = p.buildings.find((q) => q.id === id)
      return b && !b.grounds ? `building:${b.id}` : null
    }
    /** What a place comes to for the tool in hand, if that is anything to it. */
    const meant = (f: Found, tool: Tool) => (f.hit && MEANT[tool]?.test(f.hit) && (f.right || f.hit.startsWith('wish:') || (tool !== 'point' && tool !== 'board' && tool !== 'wish')) ? f.hit : null)
    /** On foot, what is drawn goes on the storey that is stood on. */
    const stood = () => {
      const pose = walk ? useWalking.getState().pose : null
      if (pose && !now.current.poly.length) surface.goTo(pose.buildingId, pose.levelId)
    }
    const siteOf = (q: Vec3) => (about.current = { site: v(q.x, q.z), high: q.y }).site
    /** Where on the ground is being pointed at: at the foot of a wall that is in the way, and where it is hidden by a roof, under that. */
    const outdoors = (x: number, y: number) => {
      const f = vw.find(x, y, { solid: true })
      if (f.at && !/^roof/.test(f.hit ?? '')) return siteOf(f.at)
      const q = vw.flat(x, y, 0)
      return q && siteOf({ x: q.x, y: 0, z: q.y })
    }
    /** A place on the open ground, where nothing has been drawn: on the grounds where there are any, and otherwise by the building that is open. */
    const openGround = (x: number, y: number, seen?: Vec3 | null): Hit3D | null => {
      const { p, building, level } = now.current
      const q = vw.flat(x, y, 0)
      const spot = seen ?? (q && { x: q.x, y: 0, z: q.y })
      if (!spot) return null
      const g = groundsOf(p)
      const at = fromSite(g ?? building, siteOf(spot))
      return { buildingId: (g ?? building).id, levelId: (g?.levels[0] ?? level).id, x: at.x, y: at.y, up: Math.max(0, spot.y - (g?.levels[0] ?? level).elevation), surface: 'floor' }
    }
    /** A window or a dormer in the slope that has been tapped: it belongs to the attic under that. */
    const inSlope = (x: number, y: number, hit: string) => {
      const at = vw.slope(x, y)
      const home = underRoof(hit)
      if (!home || !at) return
      if (!home.attic) return useStore.getState().toast('There is no attic under that roof to let a window into. Add one first: tap the roof with Select.')
      surface.goTo(home.b.id, home.attic.id)
      now.current.tapAt({ x, y, site: siteOf(at), hit: null })
    }

    const hands: Hands = {
      down(x, y, handle) {
        const { ui } = now.current
        const { tool, selection: sel } = ui
        poked = undefined
        // in a copy that is only to look at, the one thing to take hold of is what its customer would like
        if (ui.operate || (readOnly(useStore.getState()) && sel?.t !== 'wish')) return false
        const take = (hit: string | null, w: Way) => {
          const s = along(x, y, w)
          if (!s) return false
          way = w
          last = { ...s, hit }
          return now.current.down(last, true)
        }
        if (handle) {
          const hit = handle.replace(/^hold:/, '')
          if (!take(hit, heldBy(hit, x, y))) return false
          if (hit !== handle) poked = v(x, y)
          return true
        }
        if (ON_FLOOR.has(tool)) {
          stood()
          return take(null, { on: 'floor' })
        }
        if (tool === 'connect') {
          const f = vw.find(x, y, { wide: 15, solid: true, tails: true })
          if (!f.at) return false
          way = { on: 'run' }
          last = { x, y, site: siteOf(f.at), hit: meant(f, tool), on: onRun(x, y, f.on) }
          return now.current.down(last, true)
        }
        if (tool === 'site') {
          const hit = whole(vw.find(x, y, { solid: true }).hit)
          return !!hit && take(hit, wayOf(hit))
        }
        if (tool === 'asset' && ui.placeLib) {
          // the last that was put in can be moved with the next in hand. If it goes nowhere it was a tap on what is there
          const { hit } = vw.find(x, y)
          if (!hit || hit !== `asset:${justPut()?.id}` || !take(hit, heldBy(hit, x, y))) return false
          poked = v(x, y)
          return true
        }
        if ((tool !== 'select' && !(tool === 'wish' && sel?.t === 'wish')) || ui.pickGroup || !sel || !SMALL.has(sel.t)) return false
        const { hit } = vw.find(x, y)
        return hit === `${sel.t}:${sel.id}` && take(hit, heldBy(hit, x, y))
      },
      move(x, y) {
        if (poked && Math.hypot(x - poked.x, y - poked.y) < 6) return
        poked = undefined
        const s = along(x, y, way)
        if (s) now.current.move((last = { ...s, hit: null }))
      },
      up(x, y) {
        if (poked) {
          // nothing was moved: it was a tap on what the handle is over
          poked = undefined
          now.current.drop()
          return vw.poke(x, y)
        }
        const { tool } = now.current.ui
        if (tool === 'connect') {
          const f = vw.find(x, y, { wide: 15, solid: true, tails: true })
          if (!f.at) return now.current.drop(true)
          const hit = meant(f, tool)
          const on = hit ? homeOf(now.current.p, picked(hit)) : f.on
          if (on) surface.goTo(on.buildingId, on.levelId)
          return now.current.up({ x, y, site: siteOf(f.at), hit, on: onRun(x, y, f.on) })
        }
        const s = along(x, y, way) ?? last
        if (s) now.current.up({ ...s, hit: null })
      },
      drop(keep) {
        poked = undefined
        now.current.drop(keep)
      },
      hover(x, y) {
        const { mouse, usesHover, ui, building } = now.current
        if (x === undefined || y === undefined || !usesHover()) return mouse.move(null)
        if (ON_FLOOR.has(ui.tool)) {
          const s = along(x, y, { on: 'floor' })
          return mouse.move(s ? fromSite(building, s.site) : null)
        }
        if (ui.tool === 'road' || ui.tool === 'ground') {
          const q = outdoors(x, y)
          return mouse.move(q ? fromSite(building, q) : null)
        }
        const f = vw.find(x, y, { solid: true })
        mouse.move(f.at ? fromSite(building, siteOf(f.at)) : null, ui.tool === 'connect' ? onRun(x, y, f.on) : f.on, f.hit, f.at?.y)
      },
      tap(x, y, wide) {
        const { ui, p } = now.current
        const { tool } = ui
        // with nothing in hand a tap picks something, or is somewhere to go: the view sees to that
        if (ui.operate || (readOnly(useStore.getState()) && tool !== 'wish' && tool !== 'explain') || (tool === 'select' && !ui.pickGroup)) return false
        if (tool === 'explain') {
          // whatever is seen there is what is meant, as with nothing in hand
          const f = vw.find(x, y, { wide, names: true })
          const mark = markOn(f) ?? (ui.lighting === 'place' ? openGround(x, y, f.at) : null)
          now.current.tapAt({ x, y, site: f.at ? siteOf(f.at) : v(0, 0), hit: f.hit, on: mark, about: aboutHit(f.hit, mark?.surface) })
          return true
        }
        if (ON_FLOOR.has(tool)) {
          stood()
          const s = along(x, y, { on: 'floor' })
          if (s) now.current.tapAt({ ...s, hit: null })
          return true
        }
        if (tool === 'road' || tool === 'ground') {
          const site = outdoors(x, y)
          if (site) now.current.tapAt({ x, y, site, hit: null })
          return true
        }
        let f = vw.find(x, y, { wide, solid: true, tails: tool === 'connect' })
        // cables are in nobody's way, but a note can be about one of them
        if (tool === 'note' && !meant(f, tool)) {
          const run = vw.find(x, y, { wide })
          if (run.hit?.startsWith('cable:')) f = run
        }
        if (tool === 'conservatory' || tool === 'part') f = vw.wallFirst(x, y, f)
        // a door off the shelf goes in the doorway that is tapped, though the one there stands open and what is seen is the room beyond it
        if (ui.placePart && (tool === 'door' || tool === 'garage')) f = vw.doorway(x, y, f) ?? f
        if (tool === 'site') {
          now.current.tapAt({ x, y, site: f.at ? siteOf(f.at) : v(0, 0), hit: whole(f.hit) })
          return true
        }
        if (!f.at) return true
        const slope = /^roof(win)?:/.test(f.hit ?? '')
        if (ON_ROOF.has(tool) || (tool === 'window' && slope)) {
          if (slope) inSlope(x, y, f.hit!)
          else if (f.on && ON_ROOF.has(tool)) now.current.tapAt({ x, y, site: siteOf(f.at), hit: null, on: f.on })
          else useStore.getState().toast('Tap the slope of the roof where it goes.')
          return true
        }
        const hit = meant(f, tool)
        // each thing goes on the storey it is tapped on, in whichever building; and what it is to do with is on its own
        const on = hit ? homeOf(p, picked(hit)) : IN_WALL.has(tool) ? (f.glass ?? f.on) : tool === 'connect' ? f.on : undefined
        if (on) surface.goTo(on.buildingId, on.levelId)
        if (IN_WALL.has(tool) && !f.on) useStore.getState().toast('Tap on a wall to add it there.')
        else {
          const mark = tool === 'obs' || tool === 'note' ? markOn(f) : undefined
          now.current.tapAt({ x, y, site: siteOf(f.at), hit, on: mark ?? (tool === 'connect' ? onRun(x, y, f.on) : tool === 'obs' || tool === 'note' ? null : IN_WALL.has(tool) ? (f.glass ?? f.on) : f.on), high: f.at.y, about: mark ? aboutHit(f.hit, mark.surface) : undefined })
        }
        return true
      },
      drawn: () => drawn.current(),
    }
    vw.hands = hands
    return () => {
      if (vw.hands === hands) vw.hands = null
    }
  }, [vw, walk, surface, drawn])

  const { tool } = t.ui
  useEffect(() => vw.drawing(DRAGGED.has(tool)), [vw, tool])

  // the arrow keys move what is selected, as they do on the plan. On foot they are for walking with
  useEffect(() => {
    if (walk) return
    const onKey = (e: KeyboardEvent) => {
      const way = ARROWS[e.key]
      const el = e.target as HTMLElement | null
      if (!way || e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, textarea, select, .inspector') || dialogOpen()) return
      const { ui } = useStore.getState()
      const to = vw.turned(...way)
      if (ui.tool === 'select' && !ui.operate && nudge(to.x, to.y, paceOf(e))) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [vw, walk])
  return t
}
