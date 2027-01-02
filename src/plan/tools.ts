// The tools of the drawing: what a tap or a drag does with whatever is in hand — a wall, a room, a cable, a socket — and, with
// nothing in hand, how what is there already is picked and moved. They are the same whether the building is drawn on as a plan or
// stood up in 3D and walked round: each view says where on the site it is being pointed at, and what is there.

import { useEffect, useMemo, useRef, useState } from 'react'
import { cablePath, drawnAsRun, highOn, routeCorners, tailPath } from '../elec/routes'
import {
  add,
  closestOnSeg,
  crossesItself,
  dist,
  dot,
  fromSite,
  levelAbove,
  levelBelow,
  levelPoints,
  levelWalls,
  mul,
  nearestWall,
  norm,
  polyArea,
  rectPoly,
  roomsAt,
  round,
  shapeTurns,
  snapAlong,
  snapV,
  soundOutline,
  stairCount,
  stairLayout,
  stairRise,
  stairSteps,
  stairTo,
  sub,
  theStorey,
  toSite,
  v,
} from '../geom/geom'
import { pulledCut, wellOf } from '../geom/stairs'
import { floorType } from '../geom/voids'
import { holding } from '../geom/glass'
import { addRoofWindow, placeInSlope } from '../model/attic'
import { assignCircuit } from '../model/auto'
import { carryAll, goesWith, holdWalls, moveWalls, reshapeRoom, takeHold, type Carried, type Grasp, type Held } from '../model/carry'
import { kindName, pointKind } from '../model/catalog'
import { faceAt } from '../model/faces'
import { GROUND_KIND, addGround } from '../model/ground'
import { insertCorner, legsOf, removeCorner, sameRun } from '../model/legs'
import { addSwitchTo, canSwitch, canTakeGang, isSwitch, removeSwitchFrom, toggleLight } from '../model/lighting'
import { MARK_H, aboutHit, onCable, setNotePlace, setObsPlace, shiftItem, spotBeside } from '../model/notes'
import { inHand } from '../model/doorway'
import { clearOfOpenings, fitOpening, openingAt } from '../model/openings'
import { archOver, nextOpening, restyle, retype, wayThrough } from '../model/setin'
import { operateAt } from '../model/operate'
import { shoot } from '../features/explaining'
import { addArea, addLevel, addOpening, addRoom, addStair, addWall, carryUp, enclosureAt, findOpening, findRoom, getLevel, sameNode, seatStair, syncSpaces, uid, uniqueRoomName, usualGoing } from '../model/ops'
import { headOver, placedIn3D, sideOf, type Hit3D } from '../model/place'
import { addCableCorners, cancelCable, dropBlankNote, finishCable, joinTail, nextLeg, placeAsset, placeBoard, placeItem, placeMark, placeWish, resumeTail, settleOutside, siteOf, startCable, undoCableCorner } from '../model/placing'
import { ASSET_TYPE, addRoad } from '../model/site'
import { getPutting, justPut, putting, type Putting } from '../model/atHand'
import type { Pointed } from '../model/putting'
import { onSide } from '../model/fabric'
import { backedTo, pillarAt, pillarBy, underBeam } from '../model/fixings'
import { restsAt, under } from '../model/stand'
import { readOnly, useProject, useStore, useUi, type Tool } from '../model/store'
import type { About, Building, Cable, Ground, ID, Leg, Level, NodeRef, Observation, Placed, Project, Road, Room, RoomType, Stair, Vec2 } from '../model/types'
import { usualHeight } from '../model/usual'
import { endsOf, glassRoom, pulled } from '../model/conservatory'
import { bring, leafOf, partInHand, putUp, refit } from '../model/putup'
import { changeWish } from '../model/quotefor'
import { OTHER, isMine, wishesOf } from '../model/wishes'
import { Mouse } from './Follow'
import { symSize } from './marks'
import { typedLength } from './NextWall'
import { useStepBack } from './stepBack'

/** Tools that a finger, or the button of the mouse, draws with. In 3D it then takes two fingers, or the other button, to turn the view. */
export const DRAGGED = new Set<Tool>(['wall', 'room', 'stairs', 'area', 'label'])

/** Tools that go round the outside of something a corner at a time: a room, or an area with no walls. */
export const outlining = (t: Tool) => t === 'poly' || t === 'area'

/** Somewhere that is being pointed at, by whatever view it is pointed at in. */
export interface Spot {
  /** On the screen, in dots from the top left corner of the view. */
  x: number
  y: number
  /** On the site, seen from above. */
  site: Vec2
  /** What is there: `point:<id>`, `room:<id>`, `edge:<room>:<side>` and so on. */
  hit: string | null
  /** In 3D, the wall, floor or ceiling it is on, and how high up. */
  on?: Hit3D | null
  /** In 3D, how high over the site what is there is, where that is not on any of those: a cable. */
  high?: number
  /** In 3D, the part of the building that is there, for a note about it. */
  about?: About
}

/** The view the drawing is being done in. */
export interface Surface {
  /** How many dots there are to the metre, round about where it is being pointed at. */
  k(): number
  /** Where a place on the site is on the screen, unless it is out of sight. `high`: how high over the site it is, in 3D. */
  screen(q: Vec2, high?: number): Vec2 | undefined
  /** The item right beside somewhere: what a tap that has just missed it was meant for. `not` is left out. */
  near(at: Spot, not?: string): string | null
  /** Work on another storey from now on, without the view going anywhere. */
  goTo(buildingId: ID, levelId: ID): void
  /** Something has been built here that is more than what was tapped: have all of it in sight. */
  whole?(pts: Vec2[]): void
  /** The building stands up in 3D, looked at from outside or walked round. */
  solid?: '3d' | 'walk'
}

/** What is being done with a finger, or with the button of the mouse held down. */
type Gesture =
  | { kind: 'rect'; a: Vec2 }
  | { kind: 'measure'; a: Vec2 }
  | { kind: 'vertex'; roomId: ID; i: number; grab: Vec2; held: Grasp; sx: number; sy: number; moved: boolean }
  | { kind: 'edge'; roomId: ID; i: number; start: Vec2; held: Grasp; sx: number; sy: number; moved: boolean; glass?: { l: Level; r: Room } }
  | { kind: 'room'; roomId: ID; start: Vec2; carried: Carried; sx: number; sy: number; moved: boolean }
  | { kind: 'item'; t: 'point' | 'board' | 'asset' | 'obs' | 'note' | 'wish' | 'opening' | 'stair' | 'roofwin'; id: ID; sx: number; sy: number; moved: boolean; grab?: Vec2; h?: number; from?: Project }
  | { kind: 'wall'; a: Vec2; fresh: boolean; sx: number; sy: number; moved: boolean }
  | { kind: 'stairs'; a: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'zone'; a: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'wend'; held: Held; anchors: Vec2[]; grab: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'wallmove'; id: ID; start: Vec2; a: Vec2; b: Vec2; held: Held; sx: number; sy: number; moved: boolean }
  /** A side of the opening over some stairs: `well` is the outline of it as it was. */
  | { kind: 'well'; id: ID; i: number; well: Vec2[]; start: Vec2; sx: number; sy: number; moved: boolean }
  /** The drawing being traced over, or one of the two crosses its size is set by. */
  | { kind: 'under'; start: Vec2; at: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'mark'; i: number; grab: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'building'; id: ID; start: Vec2; origin: Vec2; sx: number; sy: number; moved: boolean }
  /** A corner of a road, path or garden surface; `insert` makes a new one there once it is dragged. */
  | { kind: 'rvertex'; roadId: ID; i: number; garden?: boolean; insert?: boolean; grab: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'gmove'; id: ID; start: Vec2; pts: Vec2[]; sx: number; sy: number; moved: boolean }
  /** A corner of a cable; `run` is its corners and stretches as they were when the drag began, and `last` the last change it made. */
  | { kind: 'via'; cableId: ID; i: number; insert: boolean; run?: Pick<Cable, 'via' | 'legs'>; last?: (d: Project) => void; sx: number; sy: number; moved: boolean }
  /** Drawing a cable's run freehand: `start` is the item it sets off from when no cable was under way. */
  | { kind: 'draw'; start?: NodeRef; pts: Vec2[]; sx: number; sy: number; moved: boolean; tapHit: string | null }

/** Walls in hand, and the rooms that go with them. */
const movingWith = (h: Held) => new Set([...h.walls, ...h.beside].map((x) => x.id))

interface SnapOpt {
  /** Rooms and walls that are on the move themselves, and so are no guide. */
  except?: Set<ID>
  /** Drawn walls are among them: the outlines of the spaces that follow those are no guide either. */
  walls?: boolean
  /** Line up square with these when nothing closer is found. */
  anchors?: Vec2[]
}

/** Every drag is one change to the job, told apart from the one before it by its number. */
let drags = 0

/** One and the same for every job without a garden, so that nothing is worked out again for it. */
const NOTHING_LAID: Ground[] = []
/** Equipment that is over people’s heads, and as often as not over a door. The plan does not say how high anything goes. */
const OVERHEAD = new Set(['alarm', 'emergency-pack'])

export type Tools = ReturnType<typeof usePlanTools>

export function usePlanTools(surface: Surface) {
  const p = useProject()
  const ui = useUi()
  const { mutate, propose, setUi, select, toast, toastWith } = useStore.getState()
  const { k } = surface
  const [draft, setDraft] = useState<{ t: 'rect' | 'measure' | 'wall' | 'stairs' | 'zone'; a: Vec2; b: Vec2 } | null>(null)
  const [poly, setPoly] = useState<Vec2[]>([])
  /** Places tapped on the drawing being traced over, to set its size by; and whether its size is being set again. */
  const [marks, setMarks] = useState<Vec2[]>([])
  const [resize, setResize] = useState(false)
  /** The length typed for the next wall. */
  const [nextLen, setNextLen] = useState('')
  const [mouse] = useState(() => new Mouse())
  /** A cable route being drawn freehand, in site plan coordinates. */
  const [trace, setTrace] = useState<Vec2[] | null>(null)
  /** A road, path or yard being drawn: its corners so far, in site plan coordinates. */
  const [roadPts, setRoadPts] = useState<Vec2[]>([])
  const gesture = useRef<Gesture | null>(null)
  const lastTap = useRef<{ hit: string; at: number } | null>(null)
  /** Something is being dragged: only what goes with it is drawn afresh, and the rest when it comes to rest. `was`: the job as it stood before. */
  const [held, setHeld] = useState<{ was: Project; walls: boolean } | null>(null)

  const building: Building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level: Level = building.levels.find((l) => l.id === ui.levelId) ?? building.levels[0]
  const below = useMemo(() => levelBelow(building, level), [building, level])
  const walls = useMemo(() => levelWalls(level), [level])
  const siteMode = ui.tool === 'site'
  const drawing = level.underlay
  /** The two places its size is worked out from are being chosen. */
  const sizing = !!drawing && (resize || !drawing.scaled)
  const grounds = useMemo(() => p.buildings.find((b) => b.grounds), [p.buildings])
  const onGrounds = !!building.grounds
  const roads = p.roads ?? []
  const gardens = p.ground ?? NOTHING_LAID
  /** Looking at what is over the ceiling, or under the floor, rather than at the room itself. */
  const voidView: 'ceiling' | 'floor' | null = !surface.solid && !siteMode && !onGrounds && (ui.face === 'ceiling' || ui.face === 'floor') ? ui.face : null
  /** Whether two places on the site are one and the same to a fingertip. */
  const beside = (a: Vec2, b: Vec2) => {
    const [p1, p2] = [surface.screen(a), surface.screen(b)]
    return !!p1 && !!p2 && Math.hypot(p1.x - p2.x, p1.y - p2.y) < 14
  }

  const itemOf = (proj: Project, n: NodeRef) => (n.t === 'b' ? proj.boards.find((x) => x.id === n.id) : proj.points.find((x) => x.id === n.id))
  /** A cable's two ends and the corners between, in the plan coordinates of its 'a' end's building. */
  const cableEnds = (proj: Project, cb: Cable): { home: Building; a: Vec2; b: Vec2 } | undefined => {
    const a = itemOf(proj, cb.a)
    const b = itemOf(proj, cb.b)
    const home = proj.buildings.find((x) => x.id === a?.buildingId)
    const far = proj.buildings.find((x) => x.id === b?.buildingId)
    if (!a || !b || !home || !far) return undefined
    return { home, a: v(a.x, a.y), b: fromSite(home, toSite(far, v(b.x, b.y))) }
  }
  /** Pull a point square with others nearby, so that runs stay parallel to the walls. */
  const square = (q: Vec2, to: Vec2[]): Vec2 => {
    const tol = 9 / k()
    let out = q
    for (const n of to) {
      if (Math.abs(out.x - n.x) < tol) out = v(n.x, out.y)
      if (Math.abs(out.y - n.y) < tol) out = v(out.x, n.y)
    }
    return out
  }
  // ── The cable being drawn ──
  const cd = ui.cableDraft
  /** Where the cable being drawn has got to, on the site. */
  const tipOf = (): Vec2 | undefined => (cd ? cd.pts[cd.pts.length - 1]?.at ?? siteOf(p, cd.from) : undefined)
  /** The cable being drawn, bend by bend through the building, as far as it has got: in 3D it is drawn, and taken hold of, there. `more`: as it would be with this corner as well. */
  const cableInHand = (more?: { at: Vec2; leg: Leg | null }) => {
    const home = cd && p.buildings.find((b) => b.id === itemOf(p, cd.from)?.buildingId)
    if (!cd || !home) return []
    const pts = more ? [...cd.pts, more] : cd.pts
    const path = tailPath(p, { id: 'draft', from: cd.from, pts: pts.map((q) => ({ at: fromSite(home, q.at), leg: q.leg })), end: more ? more.leg : nextLeg() })
    // with no corner yet it has not left the item
    return pts.length ? path : path.slice(0, 1)
  }
  /** From one run along a wall it goes on over the ceiling, unless the bar says that it is to go under the floor. */
  const overhead = (levelId: ID): Leg => ((pen) => (pen && pen.in !== 'wall' && pen.in !== 'direct' ? pen : { in: 'ceiling', levelId }))(nextLeg())
  /** How a stretch to somewhere out in a room is run: the way the bar says; and seen from the floor below, the ceiling is the ceiling. */
  const legOut = (on: Hit3D): Leg | null => {
    const pen = nextLeg()
    if (on.surface === 'ceiling') return { in: 'ceiling', levelId: on.levelId }
    if (surface.solid === 'walk' && floorType(building, level) !== 'solid') return { in: 'floor', levelId: on.levelId }
    return pen?.in === 'wall' ? overhead(on.levelId) : pen
  }
  /** How high over the site it would be run, at a place that is being pointed at. */
  const runHigh = (on: Hit3D) => {
    const b = p.buildings.find((x) => x.id === on.buildingId)
    return b && cableInHand({ at: toSite(b, on), leg: legOut(on) }).at(-1)?.y
  }
  /** How high over the site its end is. */
  const tipHigh = () => (surface.solid ? cableInHand().at(-1)?.y : undefined)
  /** A corner for the cable being drawn at a place on the site: on the grid, and square with where the run has got to. */
  const cornerAt = (site: Vec2): Vec2 => {
    const tip = tipOf()
    const from = tip ? [fromSite(building, tip)] : []
    let q = square(snapV(fromSite(building, site), 0.05), from)
    if (voidView) {
      // over a wall, the corner goes on the line of the wall: from there the run can be taken down (or up) it
      const nw = nearestWall(walls, q, Math.max(0.12, 9 / k()))
      if (nw) q = square(nw.pt, from)
    }
    return toSite(building, q)
  }
  /** Turn a line drawn freehand into corners: the wobble taken out, and runs that are nearly square made square. */
  const tidyTrace = (pts: Vec2[], from: Vec2): Vec2[] => {
    const tol = 7 / k()
    // Douglas–Peucker: keep only the points the line really turns at
    const keep = (a: number, b: number, out: number[]) => {
      let worst = 0
      let at = -1
      for (let i = a + 1; i < b; i++) {
        const d = closestOnSeg(pts[i], pts[a], pts[b]).d
        if (d > worst) {
          worst = d
          at = i
        }
      }
      if (at >= 0 && worst > tol) {
        keep(a, at, out)
        out.push(at)
        keep(at, b, out)
      }
    }
    const idx: number[] = []
    if (pts.length > 1) keep(0, pts.length - 1, idx)
    const rough = [...idx.map((i) => pts[i]), pts[pts.length - 1]].map((q) => fromSite(building, q))
    const out: Vec2[] = []
    let prev = fromSite(building, from)
    for (const q of rough) {
      const g = snapV(q, 0.05)
      const dx = Math.abs(q.x - prev.x)
      const dy = Math.abs(q.y - prev.y)
      // within about 14° of square to the building: make it square
      if (dx < dy * 0.25) g.x = prev.x
      else if (dy < dx * 0.25) g.y = prev.y
      if (dist(g, prev) < 0.12) continue
      // a corner that turns out to be in line with the two before it is no corner
      const before = out.length > 1 ? out[out.length - 2] : out.length === 1 ? fromSite(building, from) : undefined
      if (before && out.length && closestOnSeg(out[out.length - 1], before, g).d < 0.03) out.pop()
      out.push(g)
      prev = g
    }
    return out.map((q) => toSite(building, q))
  }

  useEffect(() => {
    setPoly([])
    setNextLen('')
    setMarks([])
    setResize(false)
    setDraft(null)
    setTrace(null)
    setRoadPts([])
    mouse.move(null)
  }, [ui.tool, ui.levelId, mouse])
  // a cable being drawn is kept from storey to storey, but not from tool to tool
  useEffect(() => {
    if (ui.tool !== 'connect' && useStore.getState().ui.cableDraft) cancelCable()
  }, [ui.tool])

  // ── Snapping ──
  const snap = (pt: Vec2, o: SnapOpt = {}): Vec2 => {
    const tol = 11 / k()
    // zoomed right in, the face of a wall is further than that from the middle of it, and is where anybody goes by
    const near = Math.max(tol, 0.17)
    const along = Math.max(tol * 0.8, 0.15)
    const levels = below ? [level, below] : [level]
    const segs: { a: Vec2; b: Vec2 }[] = []
    const corners: Vec2[] = []
    for (const l of levels) {
      for (const r of l.rooms) {
        if (o.except?.has(r.id)) continue
        // the outline of a space follows its walls: with some of those on the move it is no guide
        if (o.walls && l === level && r.source === 'walls') continue
        for (let i = 0; i < r.poly.length; i++) {
          corners.push(r.poly[i])
          segs.push({ a: r.poly[i], b: r.poly[(i + 1) % r.poly.length] })
        }
      }
      for (const w of l.walls ?? []) {
        if (o.except?.has(w.id)) continue
        corners.push(w.a, w.b)
        segs.push({ a: w.a, b: w.b })
      }
      for (const st of l.stairs ?? []) corners.push(...stairLayout(st, stairCount(st, stairRise(building, l, st))).outline)
    }
    let best: { p: Vec2; d: number } | null = null
    for (const q of corners) {
      const d = dist(pt, q)
      if (d < near && (!best || d < best.d)) best = { p: q, d }
    }
    if (best) return best.p
    let edge: { p: Vec2; d: number; a: Vec2; b: Vec2 } | null = null
    for (const sg of segs) {
      const c = closestOnSeg(pt, sg.a, sg.b)
      if (c.d < along && (!edge || c.d < edge.d)) edge = { p: c.pt, d: c.d, a: sg.a, b: sg.b }
    }
    if (edge) {
      // meeting a wall square-on from where the line started is what is nearly always wanted
      for (const an of o.anchors ?? []) {
        const dx = edge.b.x - edge.a.x
        const dy = edge.b.y - edge.a.y
        const cands: Vec2[] = []
        if (Math.abs(dx) > 1e-6) {
          const t = (an.x - edge.a.x) / dx
          if (t >= 0 && t <= 1) cands.push(v(an.x, edge.a.y + dy * t))
        }
        if (Math.abs(dy) > 1e-6) {
          const t = (an.y - edge.a.y) / dy
          if (t >= 0 && t <= 1) cands.push(v(edge.a.x + dx * t, an.y))
        }
        const hit = cands.find((c) => dist(c, pt) < tol)
        if (hit) return hit
      }
      return snapAlong(edge.p, edge.a, edge.b, 0.05)
    }
    const g = snapV(pt, 0.05)
    for (const an of o.anchors ?? []) {
      if (Math.abs(g.x - an.x) < tol) g.x = an.x
      if (Math.abs(g.y - an.y) < tol) g.y = an.y
    }
    return g
  }

  const wallPlace = (local: Vec2, high: number, max = 0.9, kind?: string): Placed => {
    const near = nearestWall(walls, local, max)
    const pillar = pillarBy(p, level, local, high, near ? Math.max(0, near.d - near.wall.thickness / 2) : undefined, Math.max(0.25, 14 / k()))
    if (pillar) return pillar
    // nothing is fixed to glass: it goes on the low wall under that, or on the nearest wall there is
    const { on: nw, h } = near?.wall.make ? holding(walls, near, local, high, level.height) : { on: near, h: high }
    if (nw) {
      // beside a door or a window, not in it
      const at = clearOfOpenings(level, nw.pt, h, kind)
      const out = sideOf(level, nw, kind, Math.max(nw.wall.thickness / 2, 12 / k()))
      return { buildingId: building.id, levelId: level.id, x: round(at.x, 0.01), y: round(at.y, 0.01), h, angle: Math.atan2(out.y, out.x) }
    }
    const g = snapV(local, 0.05)
    return { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h, angle: Math.PI / 2 }
  }

  const placeFor = (kind: string, local: Vec2): Placed => {
    const kd = pointKind(kind)
    if (kd.mount === 'wall') {
      const at = wallPlace(local, kd.h, undefined, kind)
      const h = usualHeight(p, at, kind, ui.placeH)
      // at another height it may be clear of a window that it would have been in
      return h === at.h ? at : wallPlace(local, h, undefined, kind)
    }
    const g = snapV(local, 0.05)
    return { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h: kd.mount === 'ceiling' ? underBeam(p, level, g, headOver(building, level, g)) : kd.h, angle: 0 }
  }
  /** Where the equipment in hand would stand for a tap at a place: with its back to the wall that is beside it, if there is one, and not in a doorway. `out`: the side of the wall that was tapped, and `h` how high up it goes. */
  const standFor = (at: Vec2, l: Level | undefined = level, near?: number, out?: Vec2, h?: number): { x: number; y: number; angle: number; fixed?: ID } => {
    const wall = l && !out ? nearestWall(l === level ? walls : levelWalls(l), at, 2) : undefined
    const pillar = l && !out ? pillarAt(p, l, at, wall ? Math.max(0, wall.d - wall.wall.thickness / 2) : Infinity) : undefined
    if (pillar) return backedTo(pillar, at, (ASSET_TYPE[ui.placeAsset] ?? ASSET_TYPE.other).d)
    const { x, y, angle } = l ? restsAt(l, at, ASSET_TYPE[ui.placeAsset] ?? ASSET_TYPE.other, { near, out, h: h ?? (OVERHEAD.has(ui.placeAsset) ? 9 : 0) }) : { ...snapV(at, 0.05), angle: 0 }
    return { x, y, angle }
  }
  /** The place that is meant for something out of the library, by a tap or by the mouse. `at` is in the plan of the building being worked on. */
  const libSpot = (m: Putting, at: Vec2, on: Omit<Pointed, 'site'>) =>
    surface.solid ? m.spotIn3D({ on: on.on, hit: on.hit, high: on.high, site: toSite(building, at) }) : { buildingId: building.id, levelId: level.id, x: at.x, y: at.y }
  /** It goes in where it was tapped, each tap another of them. */
  const putLib = (at: Spot) =>
    void getPutting().then(
      (m) => (surface.solid ? m.putIn3D(at, surface.goTo) : m.putThing({ buildingId: building.id, levelId: level.id, ...fromSite(building, at.site) })),
      () => toast('The furniture has not come yet. Check your signal, then tap again.'),
    )
  /** The height last spoken of, so that it is said once and not at every tap. */
  const spoken = useRef('')

  // ── Undo, part-way through drawing something ──
  /** Corners put down of what is being drawn. */
  const corners = ui.tool === 'wall' || outlining(ui.tool) ? poly.length : ui.tool === 'road' || ui.tool === 'ground' ? roadPts.length : ui.tool === 'connect' && cd ? cd.pts.length || (cd.joined ? 0 : 1) : 0
  /** Of the run of walls being drawn, which of its corners put a wall in. One tapped along a wall that was there already did not. */
  const laid = useRef<boolean[]>([])
  // with a run of walls the last corner is the last wall too: there Undo goes on to do its usual work
  useStepBack(corners, () => {
    if (ui.tool === 'connect') undoCableCorner()
    else if (ui.tool === 'road' || ui.tool === 'ground') setRoadPts(roadPts.slice(0, -1))
    else {
      setPoly(poly.slice(0, -1))
      if (ui.tool === 'wall' && poly.length > 1) {
        const { past, project } = useStore.getState()
        const at = (d?: Project | null) => d?.buildings.find((b) => b.id === building.id)?.levels.find((l) => l.id === level.id)?.walls
        // no wall went in with it, or the last thing done was not that wall: it is only the corner that goes
        return !laid.current[poly.length - 2] || at(past[past.length - 1]) === at(project)
      }
    }
    return true
  })

  // ── Walls, stairs and labels ──
  const lvOf = (d: Project) => getLevel(d, building.id, level.id)

  /** Add a wall to the run being drawn and carry on from its far end. */
  const commitWall = (a: Vec2, b: Vec2, chain: Vec2[]) => {
    if (dist(a, b) < 0.05) {
      // tapping the last corner again ends the run
      setPoly([])
      return
    }
    const had = new Set(level.rooms.map((r) => r.id))
    const was = useStore.getState().project
    let end = b
    let up = 0
    mutate((d) => {
      const w = addWall(d, building.id, level.id, a, b, ui.wallThickness || undefined)
      if (!w) return
      if (ui.wallMake) w.make = { ...ui.wallMake }
      // carried on to the wall in front of it, if it stopped a little short of that
      end = dist(w.a, a) < dist(w.b, a) ? { ...w.b } : { ...w.a }
      up = carryUp(d, building.id, level.id, w.id).length
    })
    const run = chain.length ? chain : [a]
    laid.current = [...laid.current.slice(0, run.length - 1), useStore.getState().project !== was]
    const closes = run.length >= 2 && dist(end, run[0]) < 0.012
    const made = useStore.getState().project?.buildings.find((x) => x.id === building.id)?.levels.find((x) => x.id === level.id)?.rooms.find((r) => !had.has(r.id))
    setNextLen('')
    // a run that has just closed something in is finished; otherwise carry on from its end
    setPoly(closes || made ? [] : [...run, end])
    if (made) toastWith(up ? `That closes in a new space, with the outside wall carried up from ${below ? theStorey(below) : 'below'}` : 'That closes in a new space', { label: 'Name it', run: () => setUi({ labelRoom: made.id }) })
  }

  /** Where the next wall ends, tapped at `q`: as far as was typed, if anything was — then a tap only says which way. */
  const wallEnd = (from: Vec2, q: Vec2): Vec2 => {
    const len = typedLength(nextLen)
    if (!len || dist(from, q) < 0.05) return q
    const d = norm(sub(q, from))
    // near enough square with the building is meant to be square
    const way = Math.abs(d.x) < 0.14 ? v(0, Math.sign(d.y)) : Math.abs(d.y) < 0.14 ? v(Math.sign(d.x), 0) : d
    return snapV(add(from, mul(way, len)), 0.001)
  }

  /** The staircase the stairs tool would put down: bottom step at `a`, climbing towards `b` (or up the screen). */
  const stairAtDrag = (a: Vec2, b?: Vec2): Omit<Stair, 'id' | 'name'> => {
    const n = stairSteps(stairRise(building, level))
    const shape = ui.stairShape ?? 'straight'
    let going = usualGoing(p)
    // a straight flight takes its length from the drag; a turning one only its direction
    if (b && shape === 'straight') going = Math.max(0.1, Math.min(10, round(dist(a, b) / Math.max(1, n - 1), 0.005)))
    return { x: round(a.x, 0.01), y: round(a.y, 0.01), angle: b ? Math.atan2(b.y - a.y, b.x - a.x) : -Math.PI / 2, width: 0.9, going, turns: shapeTurns(shape, n) }
  }

  const placeStair = (a: Vec2, b?: Vec2) => {
    if (level.attic) return toast('There is only the roof above an attic. To bring stairs up to it, put them in on the storey below.')
    const above = !!levelAbove(building, level)
    mutate((d) => {
      // stairs have to lead somewhere: with nothing above yet, the next storey goes on with them
      const added = above ? undefined : addLevel(d, building.id)
      const st = addStair(d, building.id, level.id, stairAtDrag(a, b))
      const lv = lvOf(d)
      if (!st) return
      // put down beside a wall: sit against it instead of astride it
      if (lv) seatStair(lv, st, stairCount(st, stairRise(building, level, st)))
      const to = added ?? stairTo(building, level, st)
      const name = to?.name ?? ''
      const loft = to?.attic ? (to.attic.over ? 'side' : 'main') : undefined
      setTimeout(() => {
        // the panel is not opened for it: a tap on the stairs does that
        setUi({ tool: 'select', selection: null })
        if (added) return useStore.getState().toastUndo(`Stairs placed, and an empty ${name.toLowerCase()} added for them to lead to`)
        toast(loft === 'main' ? 'Stairs placed, up to the attic. For another full storey instead, use Add storey in the list of storeys' : loft ? `Stairs placed, up to the ${name.toLowerCase()}` : 'Stairs placed — tap them to set the steps and turns', loft ? 5000 : undefined)
      })
    })
  }

  /** Let a window into the slope of the roof at a place, or build a dormer out of it. */
  const addToSlope = (kind: 'window' | 'dormer', at: Vec2) => {
    let made = false
    mutate((d) => {
      const b = d.buildings.find((x) => x.id === building.id)
      const l = lvOf(d)
      made = !!b && !!l && !!addRoofWindow(b, l, kind, at)
    })
    if (!made) toast(kind === 'dormer' ? 'There is not the height for a dormer there. Tap a steeper or a taller part of the roof.' : 'There is no slope there for a window. Tap inside the attic.')
    else if (ui.selection) select(null)
  }

  /** Name whatever space is at a position, making it a space first if walls close it in. */
  const labelAt = (local: Vec2) => {
    const inside = roomsAt(level, local)[0]
    if (inside) {
      setUi({ labelRoom: inside.id })
      return
    }
    const poly = enclosureAt(level, local)
    if (!poly) {
      toastWith('There are no walls round that.', { label: 'Mark out an area', run: () => setUi({ tool: 'area' }) })
      return
    }
    const id = uid()
    mutate((d) => {
      const l = lvOf(d)
      if (l) l.rooms.push({ id, name: uniqueRoomName(l, 'Space'), type: 'other', poly, source: 'walls' })
    })
    setUi({ labelRoom: id })
  }

  // ── In 3D, where a tap says how high as well as where ──
  /** Fits what is in hand — a board, or an electrical item — to the surface that was tapped. */
  const fitOn = (on?: Hit3D | null) => {
    if (!on) return toast('Tap a wall, the floor or the ceiling inside a building.')
    const board = ui.tool === 'board'
    const kind = board ? 'board' : ui.placeKind
    const to = placedIn3D(p, kind, on, board ? undefined : (q) => usualHeight(p, q, kind, ui.placeH))
    if ('error' in to) return toast(to.error)
    surface.goTo(on.buildingId, on.levelId)
    if (board) placeBoard(to)
    else if (ui.tool === 'wish') placeWish(kind, to)
    else placeItem(kind, to)
  }
  /** Where the equipment in hand goes that is pointed at a place on the building: on the floor, or against a wall. Higher up a wall than it is tall it is hung there. */
  const kitSpot = ({ buildingId, levelId, up, x, y, surface: at, out, fixed }: Hit3D) => {
    const { ht, d } = ASSET_TYPE[ui.placeAsset] ?? ASSET_TYPE.other
    const pillar = fixed && at === 'wall' ? p.assets.find((a) => a.id === fixed) : undefined
    if (pillar) return { buildingId, levelId, ...backedTo(pillar, v(x, y), d, out), h: up > ht ? round(up - ht / 2, 0.05) : Math.max(0, pillar.h) }
    const wall = at === 'wall'
    const h = at === 'ceiling' ? round(up - ht, 0.01) : wall && up > ht ? round(up - ht / 2, 0.05) : 0
    return { buildingId, levelId, ...standFor(v(x, y), getLevel(p, buildingId, levelId), wall ? 0.7 : undefined, wall ? out : undefined, h), h: Math.max(0, h) }
  }
  const standOn = (on?: Hit3D | null) => {
    if (!on) return toast('Tap the floor where it stands, or the wall it is on.')
    const to = kitSpot(on)
    surface.goTo(to.buildingId, to.levelId)
    placeAsset(ui.placeAsset, to)
  }
  /** The wall that two places are both on, if there is one, or else the corner where the wall of the one meets the wall of the other. */
  const wallBetween = (a: Vec2, b: Vec2): { round?: Vec2 } | undefined => {
    const on = (q: Vec2) => walls.filter((w) => closestOnSeg(q, w.a, w.b).d < w.thickness / 2 + 0.12)
    const [from, to] = [on(a), on(b)]
    if (from.some((w) => to.includes(w))) return {}
    for (const w of from) for (const x of to) for (const q of [w.a, w.b]) if (closestOnSeg(q, x.a, x.b).d < 0.03) return { round: q }
  }
  /**
   * A corner of the cable where it was tapped. On a wall it runs in that wall, at that height: along it, or round the corner,
   * from a place on the same wall or the next; and from anywhere else across the ceiling (or under the floor) and down (or up) it.
   * Out in the room it is run the way the bar says; and seen from the floor below, the ceiling is the ceiling.
   */
  const cornerOn = (on: Hit3D) => {
    const pen = nextLeg()
    const at = snapV(v(on.x, on.y), 0.05)
    const site = (q: Vec2) => toSite(building, q)
    const tip = tipOf()
    if (on.surface !== 'wall') {
      const into = legOut(on)
      addCableCorners([site(at)], into)
      if (into && into.in !== pen?.in) setUi({ cableRoute: into.in, cableH: undefined })
      return
    }
    const z = round(on.up, 0.05)
    const pillar = on.fixed ? p.assets.find((a) => a.id === on.fixed) : undefined
    const q = pillar ? onSide(pillar, at, on.out) : (nearestWall(walls, at, 0.6)?.pt ?? at)
    const way = tip && (!pen || pen.in === 'wall') ? wallBetween(fromSite(building, tip), q) : undefined
    const leg: Leg = { in: 'wall', levelId: on.levelId, h: z }
    if (way) addCableCorners([...(way.round ? [way.round] : []), q].map(site), leg)
    else addCableCorners([site(q)], overhead(on.levelId))
    setUi({ cableRoute: 'wall', cableH: z })
  }
  /** A run along a wall at another height than the item it ends at: along as far as that, and then straight up or down to it. */
  const levelWith = (n: NodeRef) => {
    const pen = nextLeg()
    const it = itemOf(p, n)
    const tip = tipOf()
    if (!cd?.pts.length || pen?.in !== 'wall' || !it || !tip || it.levelId !== level.id) return
    const to = v(it.x, it.y)
    if (Math.abs((pen.h ?? it.h) - it.h) < 0.03 || dist(fromSite(building, tip), to) < 0.05) return
    if (wallBetween(fromSite(building, tip), to)) addCableCorners([toSite(building, to)], pen)
  }

  // ── Actions on tap ──
  /** The last place tapped, on the site, and when. */
  const tapped = useRef<{ at: Vec2; when: number } | null>(null)
  const tapAt = (at: Spot) => {
    const { hit, site } = at
    const local = fromSite(building, site)
    tapped.current = { at: site, when: performance.now() }
    const [ht, hid] = (hit ?? '').split(':')
    if (ui.operate) return operateAt(ht ? { t: ht, id: hid } : null)
    if (ui.pickWall) {
      // choosing a wall to look at: the one tapped, seen from the side it was tapped on
      const w = faceAt(level, local)
      if (!w) return toast('Tap a wall — on the side you want to see it from.')
      setUi({ face: 'wall', elev: w, pickWall: false, tool: 'select', selection: null })
      return
    }
    switch (ui.tool) {
      case 'area':
      case 'poly': {
        const pt = snap(local, { anchors: poly.slice(-1) })
        if (poly.length >= 3 && beside(toSite(building, pt), toSite(building, poly[0]))) finishPoly()
        else setPoly([...poly, pt])
        return
      }
      case 'trace':
        if (sizing && marks.length < 2) setMarks([...marks, local])
        return
      case 'conservatory':
      case 'part': {
        const made = putUp(site, at.on, surface.solid ? undefined : { buildingId: building.id, levelId: level.id })
        const now = made && useStore.getState().project!
        const own = now && made.t === 'building' ? now.buildings.find((b) => b.id === made.id) : undefined
        const put = now && made.t === 'room' ? findRoom(now, made.id) : undefined
        if (own) surface.whole?.(levelPoints(own.levels[0], own).map((q) => toSite(own, q)))
        if (put) surface.whole?.(put.r.poly.map((q) => toSite(put.b, q)))
        return
      }
      case 'rooflight':
      case 'dormer':
        return addToSlope(ui.tool === 'dormer' ? 'dormer' : 'window', local)
      case 'door':
      case 'garage':
      case 'window': {
        const nw = nearestWall(walls, local, level.attic ? 0.4 : 0.8)
        // in an attic, away from the end walls, a window is one in the slope
        if (!nw && level.attic && ui.tool === 'window') return addToSlope('window', local)
        if (!nw) return toast('Tap on a wall to add it there.')
        if (ui.placeArch) {
          const as = ui.placeArch
          const size = ui.placeLooks?.archway
          const on = openingAt(level, nw.pt, 1.2)
          const at = { x: round(nw.pt.x, 0.01), y: round(nw.pt.y, 0.01), angle: Math.atan2(nw.dir.y, nw.dir.x) }
          mutate((d) => {
            const f = on && findOpening(d, on.id)
            const l = d.buildings.find((b) => b.id === building.id)?.levels.find((x) => x.id === level.id)
            if (f) archOver(f.l, f.o, as)
            else if (l) addOpening(d, building.id, level.id, wayThrough(l, at, as, { width: size?.w, height: size?.ht }))
          })
          if (ui.selection) select(null)
          return
        }
        const part = partInHand()
        const { kind, style, made, alone } = leafOf(part) ?? inHand(ui)!
        const there = openingAt(level, nw.pt, 1.2)
        if (there && part) {
          // one off the shelf goes in place of whatever is there, a door for a door or a window for a window
          return mutate((d) => {
            const f = findOpening(d, there.id)
            if (!f) return
            refit(f.l, f.o, leafOf(part)!)
            bring(d, part)
          })
        }
        if (there?.kind === 'gap' && kind === 'door') {
          // an opening with nothing in it yet has the door hung in it
          return mutate((d) => {
            const f = findOpening(d, there.id)
            if (!f) return
            retype(f.l, f.o, 'door')
            if (style) restyle(f.l, f.o, style)
          })
        }
        if (there) return toast(`There is ${there.kind === 'gap' ? 'an opening' : `a ${there.kind}`} there already. Tap the wall beside it — or tap it with Select to change it.`)
        const at = { x: round(nw.pt.x, 0.01), y: round(nw.pt.y, 0.01), angle: Math.atan2(nw.dir.y, nw.dir.x) }
        mutate((d) => {
          addOpening(d, building.id, level.id, nextOpening(p, level, at, kind, style, made, alone))
          if (part) bring(d, part)
        })
        // more can be fitted straight away: its panel opens when it is tapped with Select
        if (ui.selection) select(null)
        return
      }
      case 'board': {
        if (ht === 'point' || ht === 'board') return select({ t: ht, id: hid })
        const outside = surface.solid ? grounds && at.on?.buildingId === grounds.id : onGrounds
        if (surface.solid && !outside) return fitOn(at.on)
        if (outside && grounds) {
          // out of doors a board stands on its own: a feeder pillar
          const n = p.boards.filter((b) => b.kind === 'feeder-pillar').length + 1
          surface.goTo(grounds.id, grounds.levels[0].id)
          placeBoard({ buildingId: grounds.id, levelId: grounds.levels[0].id, ...snapV(fromSite(grounds, site), 0.05), h: 0.6, angle: 0 }, { kind: 'feeder-pillar', name: `Feeder pillar FP${n}`, ways: 6, phases: 3 })
        } else placeBoard(wallPlace(local, 1.6, 1.2))
        return
      }
      case 'ground': {
        const to = snapV(site, 0.1)
        const kind = ui.groundKind ?? 'lawn'
        const line = !!GROUND_KIND[kind].line
        const last = roadPts[roadPts.length - 1]
        const first = roadPts[0]
        const need = line ? 2 : 3
        // tapping the last corner again — or, for a surface, the first — finishes it
        if (roadPts.length >= need && ((last && beside(to, last)) || (!line && first && beside(to, first)))) return finishGround()
        if (last && dist(to, last) < 0.08) return
        setRoadPts([...roadPts, last ? square(to, [last]) : to])
        return
      }
      case 'road': {
        const to = snapV(site, 0.25)
        const kind = ui.roadKind ?? 'road'
        const last = roadPts[roadPts.length - 1]
        const first = roadPts[0]
        const need = kind === 'parking' ? 3 : 2
        // tapping the last corner again — or, for a yard, the first — finishes it
        if (roadPts.length >= need && ((last && beside(to, last)) || (kind === 'parking' && first && beside(to, first)))) return finishRoad()
        if (last && dist(to, last) < 0.2) return
        setRoadPts([...roadPts, last ? square(to, [last]) : to])
        return
      }
      case 'point': {
        if (ht === 'point' || ht === 'board') {
          // wiring by hand onto a chosen circuit: the next item spurs off whatever is tapped
          if (!ui.autoWire && ui.activeCircuitId && p.circuits.some((c) => c.id === ui.activeCircuitId)) {
            setUi({ chainFrom: { t: ht === 'board' ? 'b' : 'p', id: hid } })
            toast('Next item will connect from here.')
          } else select({ t: ht, id: hid })
          return
        }
        const kind = ui.placeKind
        if (surface.solid) return fitOn(at.on)
        const to = placeFor(kind, local)
        // the line at the top has said how high these go as a rule
        const other = pointKind(kind).mount === 'wall' && Math.abs(to.h - (ui.placeH?.kind === kind ? ui.placeH.h : pointKind(kind).h)) > 0.004
        const say = other ? `${kindName(kind)} at ${Math.round(to.h * 1000)} mm up` : ''
        if (placeItem(kind, to, say !== spoken.current ? say : undefined)) spoken.current = say
        return
      }
      case 'wish': {
        // something a customer would like: one of theirs is picked, to be changed; anything else goes where it was tapped
        if (ht === 'wish') return select({ t: 'wish', id: hid })
        if (ui.placeKind !== OTHER) return surface.solid ? fitOn(at.on) : placeWish(ui.placeKind, placeFor(ui.placeKind, local))
        const it = ht === 'point' ? p.points.find((x) => x.id === hid) : ht === 'board' ? p.boards.find((x) => x.id === hid) : ht === 'asset' ? p.assets.find((x) => x.id === hid) : undefined
        if (it) {
          surface.goTo(it.buildingId, it.levelId)
          return placeWish(OTHER, { buildingId: it.buildingId, levelId: it.levelId, x: it.x, y: it.y, h: it.h, angle: it.angle }, { t: ht as 'point' | 'board' | 'asset', id: hid })
        }
        if (!surface.solid) return placeWish(OTHER, { buildingId: building.id, levelId: level.id, ...snapV(local, 0.05), h: MARK_H, angle: 0 })
        if (!at.on) return toast('Tap where you would like it: a wall, the floor or the ceiling.')
        surface.goTo(at.on.buildingId, at.on.levelId)
        return placeWish(OTHER, { buildingId: at.on.buildingId, levelId: at.on.levelId, ...snapV(v(at.on.x, at.on.y), 0.05), h: round(at.on.up, 0.05), angle: 0 })
      }
      case 'explain': {
        // what was tapped, or what is right beside that: a picture is taken of the view as it is, with a ring round the place
        const near = !hit || ht === 'room' || ht === 'wall' ? besideTap(at) : undefined
        const on = near ? { t: near.t as About['t'], id: near.id } : (at.about ?? aboutHit(hit, surface.solid ? undefined : (voidView ?? undefined)))
        const spot = surface.solid
          ? at.on && { buildingId: at.on.buildingId, levelId: at.on.levelId, x: at.on.x, y: at.on.y, h: Math.round(at.on.up * 1000) / 1000 }
          : { buildingId: building.id, levelId: level.id, x: local.x, y: local.y, ...(voidView && { h: voidView === 'floor' ? 0 : headOver(building, level, local) }) }
        return void shoot({ on, hit, at: spot || undefined, x: at.x, y: at.y })
      }
      case 'asset':
        if (ui.placeLib) return putLib(at)
        if (surface.solid) return standOn(at.on)
        return placeAsset(ui.placeAsset, { buildingId: building.id, levelId: level.id, ...standFor(local), h: 0 })
      case 'obs':
      case 'note': {
        // it is about the item tapped, or the one tapped right beside: its mark goes next to that, not over it
        const on: Observation['on'] = ht === 'point' || ht === 'board' || ht === 'asset' ? { t: ht, id: hid } : besideTap(at)
        const it = on && (on.t === 'point' ? p.points : on.t === 'board' ? p.boards : p.assets).find((x) => x.id === on.id && x.levelId === level.id)
        const run = ui.tool === 'note' && ht === 'cable' && !it ? onCable(p, hid, { x: at.site.x, z: at.site.y, y: at.high }, surface.solid ? undefined : { levelId: level.id }) : undefined
        if (run) {
          if (surface.solid) surface.goTo(run.buildingId, run.levelId)
          return placeMark('note', run, { t: 'cable', id: hid })
        }
        if (!on || !it) {
          // a note is about the part of the building that was tapped: a wall, a window, the ceiling
          const part = ui.tool === 'note' ? (at.about ?? aboutHit(at.hit, voidView ?? undefined)) : undefined
          if (!surface.solid) return placeMark(ui.tool, { buildingId: building.id, levelId: level.id, ...snapV(local, 0.05), ...(voidView && { h: voidView === 'floor' ? 0.05 : headOver(building, level, local) - 0.05 }) }, part)
          if (!at.on) return toast('Tap the place it is about: a wall, the floor or something on them.')
          const { buildingId, levelId, x, y, up } = at.on
          surface.goTo(buildingId, levelId)
          return placeMark(ui.tool, { buildingId, levelId, ...snapV(v(x, y), 0.05), h: up }, part)
        }
        const onWall = on.t === 'board' ? !onGrounds : 'kind' in it && pointKind(it.kind ?? '')?.mount === 'wall'
        const to = spotBeside(p, it, onWall, Math.min(0.7, Math.max(0.35, (onWall ? 2.9 : 2.4) * symSize(k()))))
        return placeMark(ui.tool, { buildingId: building.id, levelId: level.id, ...to, h: it.h }, on)
      }
      case 'connect': {
        const cd = ui.cableDraft
        // a tap right beside an item means the item: a cable taken to it ends there, not at a corner next to it
        const near = ht === 'point' || ht === 'board' || ht === 'tail' ? null : nearItem(at, cd?.from)
        if (near) {
          if (!cd) return startCable(near)
          if (surface.solid) levelWith(near)
          return void finishCable(near)
        }
        if (ht === 'tail') {
          // a loose end: pick it up — or, with a cable in hand, join the two
          if (!cd) resumeTail(hid)
          else if (cd.tailId !== hid) joinTail(hid)
          return
        }
        if (ht !== 'point' && ht !== 'board') {
          if (!cd) return toast('Tap the item the cable starts at — or a loose end to carry it on.')
          // a corner on the way
          if (at.on) cornerOn(at.on)
          else addCableCorners([cornerAt(site)])
          return
        }
        const node: NodeRef = { t: ht === 'board' ? 'b' : 'p', id: hid }
        if (!cd) return startCable(node)
        if (surface.solid) levelWith(node)
        finishCable(node)
        return
      }
      case 'site': {
        if (ht === 'building') {
          // the view stays as it is, with the others in it to go by
          surface.goTo(hid, p.buildings.find((b) => b.id === hid)?.levels[0]?.id ?? ui.levelId)
          select({ t: 'building', id: hid })
        } else if (ht === 'road') select({ t: 'road', id: hid })
        else if (ht === 'ground') select({ t: 'ground', id: hid })
        else select(null)
        return
      }
      default: {
        if (ui.pickGroup) {
          // choosing what a switch works: taps add and take away lights, and other switches
          const g = p.switching.find((x) => x.id === ui.pickGroup)
          const pt = ht === 'point' ? p.points.find((x) => x.id === hid) : undefined
          if (!g) return setUi({ pickGroup: undefined })
          if (!pt || !(canSwitch(pt.kind) || isSwitch(pt.kind))) return toast('Tap a light, a fan or another switch — then Done.')
          const cid = p.points.find((x) => x.id === g.switches[0])?.circuitId
          if (!pt.circuitId || pt.circuitId !== cid) {
            // it comes over to this circuit: that is what choosing it says
            if (!cid) return
            mutate((d) => {
              assignCircuit(d, pt.id, cid)
              if (isSwitch(pt.kind)) addSwitchTo(d, g.id, pt.id)
              else if (!d.switching.find((x) => x.id === g.id)?.lights.includes(pt.id)) toggleLight(d, g.id, pt.id)
            })
            return toast(`Moved on to ${p.circuits.find((x) => x.id === cid)?.name ?? 'this circuit'}`)
          }
          if (canSwitch(pt.kind)) mutate((d) => toggleLight(d, g.id, pt.id))
          else if (g.switches.includes(pt.id)) {
            if (g.switches.length < 2) return toast('A set needs at least one switch.')
            mutate((d) => removeSwitchFrom(d, g.id, pt.id))
          } else if (!canTakeGang(p, pt)) toast('That switch has no gang free for another set.')
          else mutate((d) => addSwitchTo(d, g.id, pt.id))
          return
        }
        if (!hit) return select(null)
        if (ht === 'tail') return select({ t: 'tail', id: hid })
        if (ht === 'room' || ht === 'point' || ht === 'board' || ht === 'asset' || ht === 'obs' || ht === 'note' || ht === 'wish' || ht === 'opening' || ht === 'cable' || ht === 'wall' || ht === 'stair' || ht === 'roofwin') {
          const now = Date.now()
          if (ht === 'room' && lastTap.current?.hit === hit && now - lastTap.current.at < 420) {
            // a second tap on a space opens its name
            lastTap.current = null
            setUi({ labelRoom: hid })
            return
          }
          lastTap.current = { hit: hit!, at: now }
          // something of another building — a column outside, a board indoors: go to where it is, without moving the plan
          const it = ht === 'point' ? p.points.find((x) => x.id === hid) : ht === 'board' ? p.boards.find((x) => x.id === hid) : undefined
          if (it && (it.buildingId !== building.id || it.levelId !== level.id)) surface.goTo(it.buildingId, it.levelId)
          select({ t: ht, id: hid } as never)
        } else if (ht === 'road') {
          select({ t: 'road', id: hid })
        } else if (ht === 'ground') {
          select({ t: 'ground', id: hid })
        } else if (ht === 'other') {
          const b = p.buildings.find((x) => x.id === hid)
          if (b) setUi({ buildingId: b.id, levelId: b.levels[0].id, selection: null })
        }
      }
    }
  }

  const finishRoad = () => {
    const kind = ui.roadKind ?? 'road'
    if (roadPts.length < (kind === 'parking' ? 3 : 2)) return
    const pts = roadPts
    mutate((d) => void addRoad(d, kind, pts))
    if (ui.selection) select(null)
    setRoadPts([])
  }

  const finishGround = () => {
    const kind = ui.groundKind ?? 'lawn'
    const line = !!GROUND_KIND[kind].line
    if (roadPts.length < (line ? 2 : 3)) return
    const pts = roadPts
    const level = ui.groundLevel
    mutate((d) => void addGround(d, kind, pts, level === undefined ? {} : { level, ...(kind === 'steps' ? { to: level + 0.5 } : {}) }))
    if (ui.selection) select(null)
    setRoadPts([])
    toast(`${GROUND_KIND[kind].label} drawn — tap it with Select to set its height`)
  }

  /** Mark out an area with no walls of its own, and ask what it is called. */
  const markOut = (pts: Vec2[]) => {
    let id: ID | undefined
    mutate((d) => void (id = addArea(d, building.id, level.id, pts)?.id))
    if (ui.selection) select(null)
    setPoly([])
    setUi({ labelRoom: id })
  }

  /** A room of the kind that is chosen for the next one. A conservatory is of glass: nobody means an extension of brick by that, and its walls can be made solid afterwards. */
  const drawRoom = (pts: Vec2[]) =>
    mutate((d) => {
      const r = addRoom(d, building.id, level.id, pts, ui.roomType as RoomType)
      const l = lvOf(d)
      if (l) syncSpaces(l)
      if (l && r?.type === 'conservatory') glassRoom(d, d.buildings.find((b) => b.id === building.id)!, l, r)
    })

  const finishPoly = () => {
    if (poly.length < 3) return
    const area = ui.tool === 'area'
    if (crossesItself(poly)) return toast(`Two of those ${area ? 'sides' : 'walls'} cross over each other. Press Undo to go back a corner, and tap it again.`)
    if (Math.abs(polyArea(poly)) < 0.1) return toast('There is no room inside those corners yet. Tap another corner.')
    const pts = polyArea(poly) < 0 ? [...poly].reverse() : poly
    if (area) return markOut(pts)
    drawRoom(pts)
    if (ui.selection) select(null)
    setPoly([])
  }

  /** Whether anything is drawn at the mouse: the plan is only drawn again for a move of it when something is. */
  const usesHover = () => ui.pickWall || (ui.tool === 'connect' ? !!ui.cableDraft : ['point', 'board', 'asset', 'wish', 'road', 'ground', 'wall', 'poly', 'area'].includes(ui.tool))

  /** The item a tap landed right beside, for something that is to be about it. */
  const besideTap = (at: Spot): Observation['on'] => {
    const n = nearItem(at)
    return n && { t: n.t === 'b' ? 'board' : 'point', id: n.id }
  }
  /** The item right beside a place on the screen, if there is one: what a tap that just misses it was meant for. */
  const nearItem = (at: Spot, not?: NodeRef): NodeRef | undefined => {
    const [t, id] = surface.near(at, not && `${not.t === 'b' ? 'board' : 'point'}:${not.id}`)?.split(':') ?? []
    return id ? { t: t === 'board' ? 'b' : 'p', id } : undefined
  }

  // ── What is selected, and can be taken hold of ──
  const sel = ui.selection
  const selRoom = sel?.t === 'room' ? level.rooms.find((r) => r.id === sel.id) : undefined
  /** Where that is a conservatory, the sides of it to take hold of: the rest of it keeps its shape by them. */
  const glassEnds = selRoom && ui.tool === 'select' ? endsOf(level, selRoom) : undefined
  const selWall = sel?.t === 'wall' ? (level.walls ?? []).find((w) => w.id === sel.id) : undefined
  const selCable = sel?.t === 'cable' && ui.tool === 'select' ? p.cables.find((c) => c.id === sel.id) : undefined
  /** The run of that cable across the site, its two ends and the corners between them; and how high it is at a place it passes. */
  const selRun = (() => {
    const ends = selCable && cableEnds(p, selCable)
    if (!selCable || !ends) return undefined
    const circuit = p.circuits.find((q) => q.id === selCable.circuitId)
    const mids = (selCable.manual ? selCable.via : routeCorners(p, selCable, circuit)).map((q) => toSite(ends.home, q))
    return { mids, all: [toSite(ends.home, ends.a), ...mids, toSite(ends.home, ends.b)], color: circuit?.color, high: (q: Vec2) => highOn(cablePath(p, selCable, circuit), q) }
  })()
  const selRoad: Road | undefined = sel?.t === 'road' ? roads.find((r) => r.id === sel.id) : undefined
  const selGround: Ground | undefined = sel?.t === 'ground' ? gardens.find((r) => r.id === sel.id) : undefined
  /** The opening in the floor above for the stairs that are selected, whether they go up from this storey or come up to it. */
  const selWell = (() => {
    if (sel?.t !== 'stair' || siteMode) return undefined
    for (const l of [level, below]) {
      const st = l?.stairs?.find((q) => q.id === sel.id)
      const well = l && st && stairTo(building, l, st) ? wellOf(building, l, st) : undefined
      if (l && st && well) return { st, well, high: l.elevation + stairRise(building, l, st), lay: stairLayout(st, stairCount(st, stairRise(building, l, st))) }
    }
  })()
  /** Where the next wall starts, part-way through a run of them. */
  const chainEnd = ui.tool === 'wall' ? poly[poly.length - 1] : undefined
  /** The last corner put down of whatever is being drawn, on the site. */
  const lastPoly = ui.tool === 'wall' || outlining(ui.tool) ? poly[poly.length - 1] : undefined
  const newest = lastPoly ? toSite(building, lastPoly) : ui.tool === 'road' || ui.tool === 'ground' ? roadPts[roadPts.length - 1] : cd?.pts.length ? tipOf() : undefined
  // a note that nothing was ever written on goes, once it is left
  const noteId = sel?.t === 'note' ? sel.id : undefined
  const wasNote = useRef<ID>(undefined)
  useEffect(() => {
    if (wasNote.current && wasNote.current !== noteId) dropBlankNote(wasNote.current)
    wasNote.current = noteId
  }, [noteId])

  // ── Dragging ──
  const dragKey = useRef('')
  /**
   * Drop whatever is half done: the pointer has gone without finishing it. Nothing is placed, and what was being
   * dragged goes back to where it was — unless it was only the letting go that was missed, when it stays where it got to.
   */
  const drop = (keep = false) => {
    if (!keep && gesture.current) useStore.getState().takeBack(dragKey.current)
    gesture.current = null
    setDraft(null)
    setTrace(null)
    setHeld(null)
    if (surface.solid) mouse.move(null)
  }
  /** In 3D, how far something can be from the height it is at and still be meant to stay at it: a hand does not slide along a wall dead level. */
  const slack = () => Math.max(0.12, 16 / k())
  /** Something on a wall, slid along to where the pointer is on this wall or another. */
  const slid = (kind: string, h: number, on?: Hit3D | null) => {
    if (!on) return undefined
    const to = placedIn3D(p, kind, on, () => h, slack())
    return 'error' in to ? undefined : to
  }

  /** A finger, or the button of the mouse, has gone down. Says whether that takes hold of something, or begins to draw it: if not, a drag is the view’s own, to move about by, and a tap goes to `tapAt`. */
  const down = (at: Spot, firm: boolean): boolean => {
    dragKey.current = `drag:${++drags}`
    // choosing a wall to look at — or a copy that cannot be changed: a tap picks, a drag moves the view, whatever tool is in hand
    const { x, y, site, hit } = at
    const [ht, hid, hx] = (hit ?? '').split(':')
    const local = fromSite(building, site)
    /** `firm`: a drag moves the view, wherever it begins — but for what has been chosen first with a tap. */
    const leave = (t: string) => firm && !(ui.selection && 'id' in ui.selection && ui.selection.t === t && ui.selection.id === hid)
    // what a customer would like is theirs to move about until it has been sent
    const wish = ht === 'wish' && (ui.tool === 'select' || ui.tool === 'wish') ? wishesOf(p).find((q) => q.id === hid) : undefined
    if (ui.operate || ui.pickWall || ui.tool === 'explain' || (readOnly(useStore.getState()) && !wish)) return false
    if (wish) {
      if (!isMine(p, wish, ui.wishFor) || wish.buildingId !== building.id || wish.levelId !== level.id || leave('wish')) return false
      select({ t: 'wish', id: hid })
      gesture.current = { kind: 'item', t: 'wish', id: hid, sx: x, sy: y, moved: false }
      return true
    }
    if (ui.tool === 'room') {
      const a = snap(local)
      gesture.current = { kind: 'rect', a }
      setDraft({ t: 'rect', a, b: a })
      return true
    }
    if (ui.tool === 'trace') {
      const i = marks.findIndex((q) => dist(q, local) < 24 / k())
      if (sizing && i >= 0) gesture.current = { kind: 'mark', i, grab: sub(local, marks[i]), sx: x, sy: y, moved: false }
      else if (!sizing && drawing?.loose) gesture.current = { kind: 'under', start: local, at: v(drawing.x, drawing.y), sx: x, sy: y, moved: false }
      else return false
      return true
    }
    if (ui.tool === 'measure') {
      const a = snap(local)
      gesture.current = { kind: 'measure', a }
      setDraft({ t: 'measure', a, b: a })
      return true
    }
    if (ui.tool === 'wall') {
      const last = poly[poly.length - 1]
      gesture.current = { kind: 'wall', a: last ?? snap(local), fresh: !last, sx: x, sy: y, moved: false }
      return true
    }
    if (ui.tool === 'stairs') {
      gesture.current = { kind: 'stairs', a: snap(local), sx: x, sy: y, moved: false }
      return true
    }
    if (ui.tool === 'label' || ui.tool === 'area') {
      gesture.current = { kind: 'zone', a: snap(local), sx: x, sy: y, moved: false }
      return true
    }
    if (ui.tool === 'site') {
      if (ht === 'rv') {
        const q = roads.find((r) => r.id === hid)?.pts[Number(hx)]
        gesture.current = { kind: 'rvertex', roadId: hid, i: Number(hx), grab: q ? sub(site, q) : v(0, 0), sx: x, sy: y, moved: false }
        return true
      }
      if (ht === 'building' && !leave('building')) {
        const b = p.buildings.find((q) => q.id === hid)!
        gesture.current = { kind: 'building', id: hid, start: site, origin: b.origin, sx: x, sy: y, moved: false }
        return true
      }
      return false
    }
    if (ui.tool === 'connect') {
      // press on the item a cable starts at, or on the end of the one being drawn, and drag to draw its run
      const onItem: NodeRef | undefined = ht === 'point' || ht === 'board' ? { t: ht === 'board' ? 'b' : 'p', id: hid } : cd || ht === 'tail' ? undefined : nearItem(at)
      const tip = tipOf()
      const seen = tip && surface.screen(tip, tipHigh())
      const atTip = !!seen && Math.hypot(seen.x - x, seen.y - y) < 26
      if ((onItem && !cd) || atTip) {
        gesture.current = { kind: 'draw', start: cd ? undefined : onItem, pts: [], sx: x, sy: y, moved: false, tapHit: hit }
        return true
      }
    }
    if (ui.tool === 'asset' && ui.placeLib) {
      // what has just been put in is moved to where it is wanted, with the next of them still in hand: whatever else is drawn over it there
      const newest = justPut()
      const kit = newest?.levelId === level.id && (hit === `asset:${newest.id}` || under(newest, local, firm ? 12 / k() : 0)) ? newest : firm || ht !== 'asset' ? undefined : p.assets.find((q) => q.id === hid && q.lib && q.levelId === level.id)
      if (!kit) return false
      gesture.current = { kind: 'item', t: 'asset', id: kit.id, sx: x, sy: y, moved: false, grab: sub(local, v(kit.x, kit.y)), from: p }
      return true
    }
    if (ui.tool === 'select' && ui.pickGroup) return false
    if (ui.tool === 'select') {
      if (ht === 'via' || ht === 'mid') {
        gesture.current = { kind: 'via', cableId: hid, i: Number(hx), insert: ht === 'mid', sx: x, sy: y, moved: false }
        return true
      }
      if (ht === 'vertex') {
        const r = level.rooms.find((q) => q.id === hid)
        const q = r?.poly[Number(hx)]
        if (r && q) gesture.current = { kind: 'vertex', roomId: hid, i: Number(hx), grab: sub(local, q), held: takeHold(p, building, level, r, [(Number(hx) + r.poly.length - 1) % r.poly.length, Number(hx)], Number(hx)), sx: x, sy: y, moved: false }
        return true
      }
      if (ht === 'gv' || ht === 'gm' || ht === 'rv' || ht === 'rm') {
        const garden = ht[0] === 'g'
        // a handle half-way along a stretch makes a new corner there, once it is dragged
        const insert = ht[1] === 'm'
        const i = Number(hx) + (insert ? 1 : 0)
        const q = insert ? undefined : (garden ? gardens : roads).find((r) => r.id === hid)?.pts[i]
        gesture.current = { kind: 'rvertex', roadId: hid, i, garden, insert, grab: q ? sub(site, q) : v(0, 0), sx: x, sy: y, moved: false }
        return true
      }
      if (ht === 'ground' && ui.selection?.t === 'ground' && ui.selection.id === hid) {
        const g0 = gardens.find((q) => q.id === hid)
        if (g0) {
          gesture.current = { kind: 'gmove', id: hid, start: site, pts: g0.pts, sx: x, sy: y, moved: false }
          return true
        }
      }
      if (ht === 'edge') {
        const now = Date.now()
        if (lastTap.current && lastTap.current.hit === hit && now - lastTap.current.at < 380) {
          // double tap on an edge handle inserts a corner
          const i = Number(hx)
          mutate((d) => {
            const r = d.buildings.find((b) => b.id === building.id)?.levels.find((l) => l.id === level.id)?.rooms.find((q) => q.id === hid)
            if (!r) return
            const a = r.poly[i]
            const b = r.poly[(i + 1) % r.poly.length]
            r.poly.splice(i + 1, 0, snapV(v((a.x + b.x) / 2, (a.y + b.y) / 2), 0.05))
          })
          lastTap.current = null
          return true
        }
        lastTap.current = { hit: hit!, at: now }
        const r = level.rooms.find((q) => q.id === hid)
        const glass = r && r === selRoom && glassEnds?.sides.includes(Number(hx)) ? { l: level, r } : undefined
        const sides = glass ? glass.r.poly.flatMap((_, i) => (i === glassEnds!.base ? [] : [i])) : [Number(hx)]
        if (r) gesture.current = { kind: 'edge', roomId: hid, i: Number(hx), start: local, held: takeHold(p, building, level, r, sides), sx: x, sy: y, moved: false, glass }
        return true
      }
      if (ht === 'wend') {
        const w = (level.walls ?? []).find((q) => q.id === hid)
        if (w) {
          const at = w[hx === 'b' ? 'b' : 'a']
          const held = holdWalls(p, level, [at])
          const ends = held.corners[0].ends
          gesture.current = {
            kind: 'wend',
            held,
            anchors: held.walls.filter((q) => ends.some((x) => x.id === q.id)).map((q) => (dist(q.a, at) < 0.012 ? q.b : q.a)),
            grab: sub(local, at),
            sx: x,
            sy: y,
            moved: false,
          }
        }
        return true
      }
      if (ht === 'wall' && ui.selection?.t === 'wall' && ui.selection.id === hid) {
        const w = (level.walls ?? []).find((q) => q.id === hid)
        if (w) {
          gesture.current = { kind: 'wallmove', id: hid, start: local, a: w.a, b: w.b, held: holdWalls(p, level, [w.a, w.b], true), sx: x, sy: y, moved: false }
          return true
        }
      }
      if (ht === 'well' && selWell) {
        gesture.current = { kind: 'well', id: hid, i: Number(hx), well: selWell.well, start: local, sx: x, sy: y, moved: false }
        return true
      }
      // stairs that come up from the storey below are picked here by a tap, and moved down there
      if (['roofwin', 'stair', 'point', 'board', 'asset', 'obs', 'note', 'opening'].includes(ht) && (leave(ht) || (ht === 'stair' && !level.stairs?.some((q) => q.id === hid)))) return false
      if (ht === 'roofwin') {
        const w = (level.roofWindows ?? []).find((q) => q.id === hid)
        select({ t: 'roofwin', id: hid })
        gesture.current = { kind: 'item', t: 'roofwin', id: hid, sx: x, sy: y, moved: false, grab: w ? sub(local, v(w.x, w.y)) : undefined }
        return true
      }
      if (ht === 'stair') {
        const st = (level.stairs ?? []).find((q) => q.id === hid)
        select({ t: 'stair', id: hid })
        gesture.current = { kind: 'item', t: 'stair', id: hid, sx: x, sy: y, moved: false, grab: st ? sub(local, v(st.x, st.y)) : undefined }
        return true
      }
      if (ht === 'point' || ht === 'board' || ht === 'asset' || ht === 'obs' || ht === 'note' || ht === 'opening') {
        const it = ht === 'point' ? p.points.find((q) => q.id === hid) : ht === 'board' ? p.boards.find((q) => q.id === hid) : undefined
        // shown for context from another building: a tap goes to it, a drag moves the view
        if (it && (it.buildingId !== building.id || it.levelId !== level.id)) return false
        select({ t: ht, id: hid } as never)
        const kit = ht === 'asset' ? p.assets.find((q) => q.id === hid) : undefined
        // what it is moved with is fetched the first time that something is taken hold of
        if (kit) putting()
        gesture.current = { kind: 'item', t: ht, id: hid, sx: x, sy: y, moved: false, grab: kit && sub(local, v(kit.x, kit.y)), from: kit && p }
        return true
      }
      if (ht === 'room' && ui.selection?.t === 'room' && ui.selection.id === hid) {
        const r = level.rooms.find((q) => q.id === hid)
        // a space traced from its walls is moved by moving the walls
        if (r && r.source !== 'walls') {
          gesture.current = { kind: 'room', roomId: hid, start: local, carried: goesWith(p, building, level, r), moved: false, sx: x, sy: y }
          return true
        }
      }
    }
    return false
  }

  /** It has moved, with something in hand. */
  const move = (at: Spot) => {
    const g = gesture.current
    if (!g) return
    const { x, y, site } = at
    // a press that has only wavered is still a tap: nothing is moved until it has gone a little way
    let begins = false
    if ('moved' in g && !g.moved) {
      if (Math.hypot(x - g.sx, y - g.sy) < (g.kind === 'draw' ? 8 : 6)) return
      g.moved = begins = true
      const walls = ['vertex', 'edge', 'room', 'wend', 'wallmove', 'building'].includes(g.kind)
      if (walls || g.kind === 'item' || g.kind === 'via') setHeld({ was: p, walls })
    }
    const local = fromSite(building, site)
    switch (g.kind) {
      case 'rect':
        setDraft({ t: 'rect', a: g.a, b: snap(local) })
        return
      case 'measure':
        setDraft({ t: 'measure', a: g.a, b: snap(local) })
        return
      case 'wall':
      case 'stairs':
        setDraft({ t: g.kind, a: g.a, b: g.kind === 'wall' ? wallEnd(g.a, snap(local, { anchors: [g.a] })) : snap(local, { anchors: [g.a] }) })
        return
      case 'zone':
        // once it is being gone round a corner at a time, a finger that slides is still after the next corner
        if (!poly.length) setDraft({ t: 'zone', a: g.a, b: snap(local) })
        return
      case 'wend': {
        const np = snap(sub(local, g.grab), { except: movingWith(g.held), walls: true, anchors: g.anchors })
        // pushed right up to its other end there would be no wall left
        if (g.anchors.some((q) => dist(q, np) < 0.05)) return
        mutate(
          (d) => {
            const l = lvOf(d)
            if (!l) return
            syncSpaces(l, moveWalls(d, l, g.held, [np]))
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'wallmove': {
        const first = snap(add(g.a, sub(local, g.start)), { except: movingWith(g.held), walls: true })
        const delta = sub(first, g.a)
        mutate(
          (d) => {
            const l = lvOf(d)
            if (!l) return
            syncSpaces(l, moveWalls(d, l, g.held, [first, add(g.b, delta)], true))
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'vertex': {
        const np = snap(sub(local, g.grab), { except: g.held.moving, walls: g.held.walls.walls.length > 0 })
        const was = g.held.c.poly
        const poly = was.map((q, i) => (i === g.i ? np : q))
        // not turned inside out, nor flattened to nothing: it stops at the last place it was still a room
        if (!soundOutline(poly, was) && soundOutline(was, was)) return
        mutate(
          (d) => {
            const l = lvOf(d)
            const r = l?.rooms.find((q) => q.id === g.roomId)
            if (!l || !r) return
            const went = reshapeRoom(d, l, g.held, poly)
            if (!r.source) syncSpaces(l, went)
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'edge': {
        const was = g.held.c.poly
        const a = was[g.i]
        const b = was[(g.i + 1) % was.length]
        const dir = norm(sub(b, a))
        const n = v(-dir.y, dir.x)
        const raw = (local.x - g.start.x) * n.x + (local.y - g.start.y) * n.y
        // snap the moved edge to nearby parallel geometry via its first vertex
        const target = snap(add(a, mul(n, raw)), { except: g.held.moving, walls: g.held.walls.walls.length > 0 })
        const off = round((target.x - a.x) * n.x + (target.y - a.y) * n.y, 0.01)
        const poly = g.glass ? pulled(g.glass.l, g.glass.r, g.i, mul(n, off)) : was.map((q, i) => (i === g.i || i === (g.i + 1) % was.length ? add(q, mul(n, off)) : q))
        if (!soundOutline(poly, was) && soundOutline(was, was)) return
        mutate(
          (d) => {
            const l = lvOf(d)
            const r = l?.rooms.find((q) => q.id === g.roomId)
            if (!l || !r) return
            const went = reshapeRoom(d, l, g.held, poly)
            if (!r.source) syncSpaces(l, went)
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'room': {
        const raw = sub(local, g.start)
        // snap by the first vertex
        const was = g.carried.poly
        const first = snap(add(was[0], raw), { except: new Set([g.roomId, ...g.carried.inside.map((x) => x.id)]) })
        const delta = sub(first, was[0])
        mutate(
          (d) => {
            const l = lvOf(d)
            const r = l?.rooms.find((q) => q.id === g.roomId)
            if (!l || !r) return
            r.poly = was.map((q) => add(q, delta))
            carryAll(d, l, g.carried, delta)
            if (!r.source) syncSpaces(l)
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'item': {
        const own = g.t === 'asset' ? putting() : undefined
        if (own) return own.dragThing(g.id, dragKey.current, { at: local, grab: g.grab, on: at.on }, g.from)
        // a mark goes across the plan; and in 3D over whatever it is held against, as high up as it is held there
        const markTo = at.on ? { buildingId: at.on.buildingId, levelId: at.on.levelId, ...snapV(v(at.on.x, at.on.y), 0.05), h: round(at.on.up, 0.05) } : snapV(local, 0.05)
        // (`propose` is as good as `mutate`, and lets a customer move what they would like)
        propose((d) => {
          if (g.t === 'wish') {
            changeWish(d, g.id, (w) => {
              if (w.kind === OTHER) return void Object.assign(w, markTo)
              const onWall = pointKind(w.kind).mount === 'wall'
              const to = !onWall ? placeFor(w.kind, local) : surface.solid && !onGrounds ? slid(w.kind, w.h, at.on) : wallPlace(local, w.h, undefined, w.kind)
              if (to) Object.assign(w, { x: to.x, y: to.y, h: to.h, angle: to.angle })
            })
          } else if (g.t === 'point') {
            const pt = d.points.find((q) => q.id === g.id)
            if (!pt) return
            const onWall = pointKind(pt.kind).mount === 'wall'
            // slid along past some glass it is lower there, and as high as it was on the other side of that
            const h = (g.h ??= pt.h)
            const to = !onWall ? placeFor(pt.kind, local) : surface.solid && !onGrounds ? slid(pt.kind, pt.h, at.on) : wallPlace(local, h, undefined, pt.kind)
            if (!to) return
            shiftItem(d, 'point', pt, to)
            if (onWall) Object.assign(pt, { angle: to.angle, h: to.h, fixed: to.fixed, proud: to.proud })
            pt.buildingId = building.id
            pt.levelId = level.id
          } else if (g.t === 'board') {
            const b = d.boards.find((q) => q.id === g.id)
            if (!b) return
            const free = b.kind === 'feeder-pillar' || onGrounds
            const to = free ? { ...snapV(local, 0.05), angle: b.angle, h: b.h } : surface.solid ? slid('board', b.h, at.on) : wallPlace(local, b.h, 1.2, b.kind)
            if (!to) return
            shiftItem(d, 'board', b, to)
            Object.assign(b, { angle: to.angle, h: to.h, fixed: 'fixed' in to ? to.fixed : undefined, proud: 'proud' in to ? to.proud : undefined })
          } else if (g.t === 'asset') {
            const a = d.assets.find((q) => q.id === g.id)
            if (a) shiftItem(d, 'asset', a, snapV(sub(local, g.grab ?? v(0, 0)), 0.05))
          } else if (g.t === 'obs') {
            const o = d.observations.find((q) => q.id === g.id)
            if (o) setObsPlace(d, o, markTo)
          } else if (g.t === 'note') {
            const n = d.notebook?.find((q) => q.id === g.id)
            if (n) setNotePlace(d, n, markTo, at.on?.surface ?? voidView ?? undefined)
          } else if (g.t === 'stair') {
            const st = (lvOf(d)?.stairs ?? []).find((q) => q.id === g.id)
            if (!st) return
            const c = snapV(sub(local, g.grab ?? v(0, 0)), 0.05)
            st.x = c.x
            st.y = c.y
          } else if (g.t === 'roofwin') {
            const lv = lvOf(d)
            const w = (lv?.roofWindows ?? []).find((q) => q.id === g.id)
            if (!w || !lv) return
            const to = placeInSlope(building, level, { ...w, ...snapV(sub(local, g.grab ?? v(0, 0)), 0.05) })
            if (!to) return
            w.x = to.x
            w.y = to.y
          } else if (g.t === 'opening') {
            const lv = d.buildings.find((bb) => bb.id === building.id)?.levels.find((l) => l.id === level.id)
            const o = lv?.openings.find((q) => q.id === g.id)
            const nw = surface.solid && !at.on ? null : nearestWall(walls, at.on ? v(at.on.x, at.on.y) : local, 1.2)
            if (!o || !nw) return
            // a door stands on the floor: only a window goes up and down
            const sill = at.on && o.kind === 'window' ? round(at.on.up - o.height / 2, 0.05) : o.sill
            if (Math.abs(sill - o.sill) > slack()) o.sill = Math.max(0, Math.min(level.height - o.height, sill))
            // still hinged on the side it was, when it is only slid along
            const turned = Math.cos(o.angle) * nw.dir.x + Math.sin(o.angle) * nw.dir.y < -0.01
            const angle = Math.atan2(turned ? -nw.dir.y : nw.dir.y, turned ? -nw.dir.x : nw.dir.x)
            Object.assign(o, fitOpening(level, { ...o, x: round(nw.pt.x, 0.01), y: round(nw.pt.y, 0.01), angle }))
          }
        }, dragKey.current, true)
        return
      }
      case 'draw': {
        if (begins && g.start) startCable(g.start)
        // in 3D the stretch in hand follows the finger, over walls and ceilings, and goes down where it is let go
        if (surface.solid) return mouse.move(local, at.on)
        const q = site
        const last = g.pts[g.pts.length - 1]
        if (!last || dist(last, q) > 4 / k()) {
          g.pts.push(q)
          setTrace([...g.pts])
        }
        return
      }
      case 'via': {
        // the store, not this render: several moves can arrive before the next one
        const cur = useStore.getState().project
        const cb = cur?.cables.find((q) => q.id === g.cableId)
        const ends = cur && cb ? cableEnds(cur, cb) : undefined
        if (!cur || !cb || !ends) return
        // a cable still on its automatic route starts from that route's corners, with every stretch where it is now
        const run = (g.run ??= cb.manual ? cb : drawnAsRun(cur, cb, cur.circuits.find((q) => q.id === cb.circuitId)))
        const at = snapV(fromSite(ends.home, site), 0.05)
        const via = [...run.via]
        if (g.insert) via.splice(g.i, 0, at)
        if (g.i >= via.length) return
        const all = [ends.a, ...via, ends.b]
        const to = square(at, [all[g.i], all[g.i + 2]])
        g.last = (d) => {
          const x2 = d.cables.find((q) => q.id === g.cableId)
          if (!x2) return
          if (!x2.manual) {
            x2.manual = true
            x2.via = [...run.via]
            if (run.legs) x2.legs = [...run.legs]
            else delete x2.legs
          }
          if (g.insert) insertCorner(x2, g.i, to)
          if (g.i < x2.via.length) x2.via[g.i] = to
        }
        mutate(g.last, dragKey.current, true)
        return
      }
      case 'rvertex': {
        const at = snapV(sub(site, g.grab), g.garden ? 0.1 : 0.25)
        mutate(
          (d) => {
            const r = (g.garden ? d.ground : d.roads)?.find((q) => q.id === g.roadId)
            if (!r) return
            if (g.insert) r.pts.splice(g.i, 0, at)
            else if (r.pts[g.i]) r.pts[g.i] = at
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'gmove': {
        const s = site
        const dx = Math.round((s.x - g.start.x) / 0.1) * 0.1
        const dy = Math.round((s.y - g.start.y) / 0.1) * 0.1
        mutate((d) => {
          const r = d.ground?.find((q) => q.id === g.id)
          if (r) r.pts = g.pts.map((q) => v(q.x + dx, q.y + dy))
        }, dragKey.current, true)
        return
      }
      case 'well': {
        const [a, b] = [g.well[g.i], g.well[(g.i + 1) % g.well.length]]
        const dir = norm(sub(b, a))
        const out = polyArea(g.well) > 0 ? v(dir.y, -dir.x) : v(-dir.y, dir.x)
        const to = snap(add(a, mul(out, dot(sub(local, g.start), out))))
        const by = round(dot(sub(to, a), out), 0.01)
        mutate(
          (d) => {
            for (const bd of d.buildings)
              for (const l of bd.levels) {
                const st = l.stairs?.find((q) => q.id === g.id)
                if (st) st.cut = pulledCut(bd, l, st, g.well, g.i, by) ?? st.cut
              }
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'mark': {
        const to = sub(local, g.grab)
        setMarks((m) => m.map((q, i) => (i === g.i ? to : q)))
        return
      }
      case 'under': {
        const to = add(g.at, sub(local, g.start))
        mutate(
          (d) => {
            const u = lvOf(d)?.underlay
            if (u) Object.assign(u, { x: round(to.x, 0.001), y: round(to.y, 0.001) })
          },
          dragKey.current,
          true,
        )
        return
      }
      case 'building': {
        const s = site
        const o = snapV(add(g.origin, sub(s, g.start)), 0.1)
        mutate((d) => {
          const b = d.buildings.find((q) => q.id === g.id)
          if (b) b.origin = o
        }, dragKey.current, true)
        return
      }
    }
  }

  /** It has been let go of. */
  const up = (at: Spot) => {
    const g = gesture.current
    if (!g) return
    gesture.current = null
    setHeld(null)
    const { site } = at
    if (g.kind === 'draw') {
      setTrace(null)
      if (!g.moved) return tapAt({ ...at, hit: g.tapHit })
      if (surface.solid) {
        mouse.move(null)
        return tapAt(at)
      }
      const now = useStore.getState()
      const draft = now.ui.cableDraft
      const from = draft && now.project ? draft.pts[draft.pts.length - 1]?.at ?? siteOf(now.project, draft.from) : undefined
      if (!draft || !from) return
      // let go over an item: the cable ends there
      const [ut, uid2] = (at.hit ?? '').split(':')
      const end: NodeRef | undefined = ut === 'point' || ut === 'board' ? { t: ut === 'board' ? 'b' : 'p', id: uid2 } : nearItem(at, draft.from)
      const stop = end && !sameNode(end, draft.from) ? end : undefined
      let corners = tidyTrace([...g.pts, site], from)
      if (stop) {
        // the last point of the line is the item itself, not a corner beside it
        const there = now.project ? siteOf(now.project, stop) : undefined
        while (corners.length && there && dist(corners[corners.length - 1], there) < Math.max(0.3, 16 / k())) corners = corners.slice(0, -1)
      }
      addCableCorners(corners)
      if (stop) finishCable(stop)
      return
    }
    if (g.kind === 'via') {
      const cur = useStore.getState().project
      const cb = cur?.cables.find((q) => q.id === g.cableId)
      const ends = cur && cb ? cableEnds(cur, cb) : undefined
      if (!cur || !cb || !ends) return
      if (!g.moved) {
        // a second tap on a corner takes it out
        const hit = `via:${g.cableId}:${g.i}`
        const now = Date.now()
        if (!g.insert && cb.manual && lastTap.current?.hit === hit && now - lastTap.current.at < 450) {
          lastTap.current = null
          mutate((d) => {
            const x2 = d.cables.find((q) => q.id === g.cableId)
            if (x2) removeCorner(x2, g.i)
          })
          toast('Corner removed')
        } else {
          lastTap.current = { hit, at: now }
          toast(g.insert || !cb.manual ? 'Drag a handle to bend the cable where you want it.' : 'Drag to move this corner. Tap it twice to remove it.')
        }
        return
      }
      // a corner pulled back into line with its neighbours is no longer a corner — unless it is where the cable goes from one place or height to another
      const all = [ends.a, ...cb.via, ends.b]
      const q = cb.via[g.i]
      const legs = legsOf(cb)
      if (q && closestOnSeg(q, all[g.i], all[g.i + 2]).d < 0.08 && sameRun(legs[g.i], legs[g.i + 1]))
        mutate(
          (d) => {
            g.last?.(d)
            const x2 = d.cables.find((k2) => k2.id === g.cableId)
            if (x2) removeCorner(x2, g.i)
          },
          dragKey.current,
          true,
        )
      settleOutside(g.cableId, dragKey.current)
      return
    }
    if (g.kind === 'rect') {
      const b = snap(fromSite(building, site))
      setDraft(null)
      if (Math.abs(b.x - g.a.x) < 0.3 || Math.abs(b.y - g.a.y) < 0.3) {
        if (dist(b, g.a) < 0.05) toast('Drag to draw a room.')
        return
      }
      drawRoom(rectPoly(g.a, b))
      if (ui.selection) select(null)
      return
    }
    if (g.kind === 'wall') {
      setDraft(null)
      const last = poly[poly.length - 1]
      const pt = snap(fromSite(building, site), { anchors: last ? [last] : g.moved ? [g.a] : [] })
      if (!g.moved && g.fresh) {
        setPoly([pt])
        return
      }
      commitWall(g.a, wallEnd(g.a, pt), poly)
      return
    }
    if (g.kind === 'stairs') {
      setDraft(null)
      if (!g.moved) return placeStair(snapV(fromSite(building, site), 0.05))
      const b = snap(fromSite(building, site), { anchors: [g.a] })
      if (dist(g.a, b) < 0.4) return placeStair(g.a)
      placeStair(g.a, b)
      return
    }
    if (g.kind === 'zone') {
      setDraft(null)
      if (ui.tool === 'area' && (!g.moved || poly.length)) return tapAt(at)
      if (!g.moved) return labelAt(fromSite(building, site))
      const b = snap(fromSite(building, site))
      if (Math.abs(b.x - g.a.x) < 0.3 || Math.abs(b.y - g.a.y) < 0.3) return
      markOut(rectPoly(g.a, b))
      return
    }
    if (g.kind === 'wallmove' && !g.moved) return
    if (g.kind === 'room' && !g.moved) {
      // a tap on the room already chosen: the second of a double tap opens its name
      tapAt({ ...at, hit: `room:${g.roomId}` })
      return
    }
    if (g.kind === 'building' && !g.moved) {
      tapAt({ ...at, hit: `building:${g.id}` })
      return
    }
    if (g.kind === 'gmove' && !g.moved) {
      tapAt({ ...at, hit: `ground:${g.id}` })
      return
    }
    // a tap on what has just been put in is for the next of them: a lamp goes on the table
    if (g.kind === 'item' && !g.moved && ui.tool === 'asset') tapAt(at)
  }

  return {
    p,
    ui,
    building,
    level,
    below,
    walls,
    siteMode,
    drawing,
    sizing,
    setResize,
    grounds,
    onGrounds,
    roads,
    gardens,
    voidView,
    draft,
    poly,
    setPoly,
    marks,
    setMarks,
    nextLen,
    setNextLen,
    mouse,
    trace,
    roadPts,
    setRoadPts,
    held,
    tapped,
    snap,
    wallPlace,
    placeFor,
    standFor,
    kitSpot,
    libSpot,
    slid,
    cornerAt,
    tipOf,
    cableInHand,
    runHigh,
    cableEnds,
    wallEnd,
    stairAtDrag,
    commitWall,
    finishRoad,
    finishGround,
    finishPoly,
    usesHover,
    sel,
    selRoom,
    glassEnds,
    selWall,
    selCable,
    selRun,
    selRoad,
    selGround,
    selWell,
    chainEnd,
    newest,
    down,
    move,
    up,
    drop,
    tapAt,
  }
}
