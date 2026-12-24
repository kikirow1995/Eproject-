import { Maximize, Minus, Plus } from 'lucide-react'
import { guardTap, hitUnder, itemNear } from './hit'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CABLE_TYPE } from '../elec/bs7671'
import { cableSize, ownSize } from '../elec/cables'
import { nodeName, routeCorners, routeIssues, routeOf, tailPath, voidBand } from '../elec/routes'
import {
  add,
  bbox,
  centroid,
  closestOnSeg,
  crossesItself,
  dist,
  fromSite,
  lerp,
  levelPoints,
  levelWalls,
  mul,
  levelAbove,
  levelBelow,
  nearestWall,
  norm,
  pointInPoly,
  polyArea,
  rectPoly,
  round,
  snapV,
  soundOutline,
  shapeTurns,
  stairCount,
  stairLayout,
  stairRise,
  stairTo,
  stairSteps,
  sub,
  toSite,
  v,
  type WallSeg,
  throughWall,
} from '../geom/geom'
import { enclosedRooms, floorArea } from '../geom/regions'
import { ceilingJoists, floorType, roomJoists } from '../geom/voids'
import { atticLines, headTags } from '../geom/attic'
import { roofForm } from '../geom/roof'
import { addRoofWindow, placeInSlope } from '../model/attic'
import { headOver } from '../model/place'
import { traceCorners } from '../model/trace'
import { ASSET_CATEGORY, FAN_SWEEP, ROOM_TYPE, pointKind } from '../model/catalog'
import { faceAt, frame } from '../model/faces'
import { insertCorner, legsOf, removeCorner, sameRun } from '../model/legs'
import { carryAll, goesWith, holdWalls, moveWalls, reshapeRoom, takeHold, type Carried, type Grasp, type Held } from '../model/carry'
import { clearOfOpenings, fitOpening, openingAt } from '../model/openings'
import { addSwitchTo, cableMakeup, canSwitch, canTakeGang, groupLetter, groupOfFan, groupOfLight, groupsOfSwitch, isCeilingFan, isSwitch, removeSwitchFrom, switchLetters, toggleLight, worked } from '../model/lighting'
import {
  addObservation,
  addOpening,
  addRoom,
  addLevelLike,
  addStair,
  addWall,
  chainTail,
  enclosureAt,
  getLevel,
  sameNode,
  seatStair,
  syncSpaces,
  uid,
  uniqueRoomName,
} from '../model/ops'
import { readOnly, useHints, useProject, useStore, useUi } from '../model/store'
import type { Board, Building, Cable, Ground, ID, Leg, Level, NodeRef, Placed, Point, Project, Road, RoomType, Stair, Vec2 } from '../model/types'
import { useSize } from '../ui/kit'
import { operateAt, setIsOn, workingOf } from '../model/operate'
import { assignCircuit } from '../model/auto'
import { addCableCorners, cancelCable, finishCable, joinTail, leaveCable, nextLeg, openRingAt, placeBoard, placeItem, resumeTail, ringToBoard, settleOutside, siteOf, startCable, undoCableCorner } from '../model/placing'
import { ROAD_KIND, addAssetOfType, addRoad, isLinked } from '../model/site'
import { GROUND_KIND, addGround, groundSize } from '../model/ground'
import { GardenDefs, GardenDraft, GardenHandles, GardenLayer } from './GardenLayer'
import { NextWall, typedLength } from './NextWall'
import { clearPlace, glide, shifted, whatIsOver, whenSettled, type MadeRoom, type View } from './clear'
import { PointerSet, isMouseWheel } from './pointers'
import { useStepBack } from './stepBack'
import { Drawing, TraceBar } from './Tracing'
import { AssetSymbol, BoardSymbol, ObsSymbol, PointSymbol } from './symbols'

type Gesture =
  | { kind: 'pan'; sx: number; sy: number; view: View; moved: boolean; tapHit?: string | null }
  | { kind: 'pinch'; ids: [number, number]; d0: number; mx: number; my: number; view: View }
  | { kind: 'rect'; a: Vec2 }
  | { kind: 'measure'; a: Vec2 }
  | { kind: 'vertex'; roomId: ID; i: number; grab: Vec2; held: Grasp; sx: number; sy: number; moved: boolean }
  | { kind: 'edge'; roomId: ID; i: number; start: Vec2; held: Grasp; sx: number; sy: number; moved: boolean }
  | { kind: 'room'; roomId: ID; start: Vec2; carried: Carried; sx: number; sy: number; moved: boolean }
  | { kind: 'item'; t: 'point' | 'board' | 'asset' | 'obs' | 'opening' | 'stair' | 'roofwin'; id: ID; sx: number; sy: number; moved: boolean; grab?: Vec2 }
  | { kind: 'wall'; a: Vec2; fresh: boolean; sx: number; sy: number; moved: boolean }
  | { kind: 'stairs'; a: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'zone'; a: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'wend'; held: Held; anchors: Vec2[]; grab: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'wallmove'; id: ID; start: Vec2; a: Vec2; b: Vec2; held: Held; sx: number; sy: number; moved: boolean }
  /** The drawing being traced over, or one of the two crosses its size is set by. */
  | { kind: 'under'; start: Vec2; at: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'mark'; i: number; grab: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'building'; id: ID; start: Vec2; origin: Vec2; sx: number; sy: number; moved: boolean }
  /** A corner of a road, path or garden surface; `insert` makes a new one there once it is dragged. */
  | { kind: 'rvertex'; roadId: ID; i: number; garden?: boolean; insert?: boolean; grab: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'gmove'; id: ID; start: Vec2; pts: Vec2[]; sx: number; sy: number; moved: boolean }
  /** A corner of a cable; `via` is its corners as they were when the drag began, and `last` the last change it made. */
  | { kind: 'via'; cableId: ID; i: number; insert: boolean; via?: Vec2[]; last?: (d: Project) => void; sx: number; sy: number; moved: boolean }
  /** Drawing a cable's run freehand: `start` is the item it sets off from when no cable was under way. */
  | { kind: 'draw'; start?: NodeRef; pts: Vec2[]; sx: number; sy: number; moved: boolean; tapHit: string | null }

/** A cable as it is drawn on the plan. */
interface DrawnCable {
  id: ID
  d: string
  /** The parts of it in the ceiling or under the floor that is being looked at. */
  dIn: string
  risers: { at: Vec2; up: boolean }[]
  color: string
  role: Cable['role']
  cores: number
  tag: string
  circuitId: ID
  issue?: 'fail' | 'warn'
  mid: Vec2
}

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

/** The last jump to something found, and the last request to fit the screen, that were acted on — and where the plan was when it was last left. */
let jumped: object | undefined
let fittedFor: number | undefined
let lastView: { key: string; view: View } = { key: '', view: { cx: 0, cy: 0, k: 60 } }

/** Every drag is one change to the job, told apart from the one before it by its number. */
let drags = 0

/** As far out as the plan can be zoomed, in dots to the metre: a site a mile across still fits a phone. */
const MIN_K = 0.25
const MAX_K = 400
const clampK = (k: number) => Math.max(MIN_K, Math.min(MAX_K, k))

const deg = (r: number) => (r * 180) / Math.PI
const roadLength = (pts: Vec2[]) => pts.reduce((n, q, i) => (i ? n + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0), 0)
/** The colour a stretch of a hand-drawn run is shown in, by where it is run. */
const legColor = (leg: Leg | null | undefined) => (leg ? `var(--leg-${leg.in})` : 'var(--accent)')

const symSize = (k: number) => Math.max(0.14, 10 / k)

/** One cable on the plan. Drawn again only when something about it has changed, not for every move of the mouse. */
const CableLine = memo(function CableLine({ c, k, selected, lit, inVoid, work }: { c: DrawnCable; k: number; selected: boolean; lit: boolean; inVoid: boolean; work?: 'hot' | 'dead' }) {
  const px = (n: number) => n / k
  // a switch drop is dashed, a switched feed dash-dotted, and anything with three cores is a double line
  const dash = c.role === 'switch' ? '5 4' : c.role === 'switched' ? '9 3 2 3' : undefined
  const w = (selected ? 3 : 2) + (c.cores > 2 ? 2.6 : 0)
  return (
    <g data-hit={`cable:${c.id}`} style={{ cursor: 'pointer' }} opacity={work === 'dead' ? 0.22 : undefined}>
      {work === 'hot' && <path d={c.d} className="op-hot" strokeWidth={w + 4.5} vectorEffect="non-scaling-stroke" />}
      {(selected || lit) && <path d={c.d} stroke={lit ? 'var(--bad)' : '#fff'} strokeWidth={w + 5} opacity={0.55} vectorEffect="non-scaling-stroke" />}
      {inVoid ? (
        <>
          {/* what is not in this space is only hinted at; what is in it is drawn in full */}
          <path d={c.d} stroke={c.color} strokeWidth={1.2} strokeDasharray="2 5" vectorEffect="non-scaling-stroke" opacity={0.4} />
          {c.dIn && <path d={c.dIn} stroke={c.color} strokeWidth={w + 0.6} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />}
        </>
      ) : (
        <path d={c.d} stroke={c.color} strokeWidth={w} strokeDasharray={dash} vectorEffect="non-scaling-stroke" opacity={0.92} />
      )}
      {c.cores > 2 && <path d={inVoid ? c.dIn || 'M0 0' : c.d} stroke="var(--plan-bg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
      <path d={c.d} stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" />
      {c.tag && k > 55 && (
        <text x={c.mid.x} y={c.mid.y - px(6)} textAnchor="middle" fontSize={px(9)} className="plan-cable-tag" fill={c.color}>
          {c.tag}
        </text>
      )}
      {c.issue && (
        <g transform={`translate(${c.mid.x} ${c.mid.y}) scale(${px(1)})`}>
          <path d="M 0 -9 L 9 7 L -9 7 Z" fill={c.issue === 'fail' ? 'var(--bad)' : 'var(--warn)'} stroke="var(--plan-bg)" strokeWidth={1.5} strokeLinejoin="round" />
          <text x={0} y={5} textAnchor="middle" fontSize={11} fontWeight={900} fill="#111">
            !
          </text>
        </g>
      )}
    </g>
  )
})

/** One item on the plan, drawn again only when something about it has changed. */
const PointItem = memo(function PointItem(props: {
  pt: Point
  k: number
  color: string
  dim: boolean
  selected: boolean
  /** A cable is being drawn from it, or the next item will be wired from it. */
  from: boolean
  target: boolean
  /** Works, or is worked by, what is selected. */
  tied: boolean
  letter?: string
  labels: boolean
  inVoid: boolean
  /** While the switches are being worked: whether it is on, off or without a supply; a switch is there to be pressed. */
  work?: 'on' | 'off' | 'dead' | 'press' | 'pressed'
  spin?: boolean
}) {
  const { pt, k, color, dim, selected, from, inVoid, work } = props
  const px = (n: number) => n / k
  const sym = symSize(k)
  const wallM = pointKind(pt.kind).mount === 'wall'
  const ox = wallM ? Math.cos(pt.angle) * sym * 1.05 : 0
  const oy = wallM ? Math.sin(pt.angle) * sym * 1.05 : 0
  const rotates = pt.kind.startsWith('socket') || pt.kind === 'commando' || pt.kind.includes('light') || pt.kind === 'floodlight'
  return (
    <g data-hit={`point:${pt.id}`} transform={`translate(${pt.x + ox} ${pt.y + oy})`} style={{ cursor: 'pointer' }} opacity={work === 'dead' ? 0.35 : undefined}>
      {(work === 'press' || work === 'pressed') && <circle r={sym * 1.4} className={`op-ring ${work === 'pressed' ? 'on' : ''}`} vectorEffect="non-scaling-stroke" />}
      {work === 'on' && !props.spin && <circle r={sym * 1.5} className="op-lit" />}
      {(selected || from || props.target) && (
        <circle r={sym * 1.9} fill={from ? 'var(--accent-soft)' : 'var(--blue-soft)'} stroke={from ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeDasharray={selected ? undefined : '4 3'} />
      )}
      {!selected && props.tied && <circle r={sym * 1.7} fill="var(--tie-soft)" stroke="var(--tie)" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      {/* a ceiling fan: the sweep of its blades, to size */}
      {isCeilingFan(pt.kind) && <circle r={FAN_SWEEP} fill="none" stroke={color} strokeWidth={1} strokeDasharray="5 4" opacity={dim ? 0.2 : 0.55} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
      {/* from the ceiling, or from under the floor, what is on the walls is further off: drawn fainter */}
      <g transform={`rotate(${wallM && rotates ? deg(pt.angle) - 90 : 0}) scale(${sym})`} opacity={inVoid && wallM ? 0.62 : 1}>
        <g className={props.spin ? 'op-spin' : undefined}>
          <PointSymbol kind={pt.kind} color={color} selected={selected} dim={dim} />
        </g>
      </g>
      <circle r={px(work ? 19 : 15)} fill="transparent" />
      {props.letter && (
        <text x={sym * 1.25} y={sym * 1.5} fontSize={px(11.5)} className="plan-sw-letter">
          {props.letter}
        </text>
      )}
      {props.labels && k > 78 && pt.label && !dim && !inVoid && (
        <text x={0} y={sym * 2.1} textAnchor="middle" fontSize={px(9.5)} className="plan-pt-label">
          {pt.label}
        </text>
      )}
      {/* seen from the ceiling or from under the floor, something on a wall is a drop: how far up the wall it is */}
      {inVoid && wallM && k > 38 && !dim && (
        <text x={0} y={sym * 2.1} textAnchor="middle" fontSize={px(9.5)} className="plan-pt-label plan-drop-tag">
          {Math.round(pt.h * 1000)} up
        </text>
      )}
    </g>
  )
})

export function PlanView() {
  const p = useProject()
  const ui = useUi()
  const hints = useHints()
  const { mutate, setUi, select, toast } = useStore.getState()
  const [ref, size] = useSize<HTMLDivElement>()
  const [view, setViewState] = useState<View>({ cx: 4.5, cy: 3.5, k: 60 })
  /** The view as it will be once this frame is drawn: several moves can arrive between two frames. */
  const viewRef = useRef<View>(view)
  /** The drawing is gliding from one place to another: anything else that moves it takes over. */
  const glideRef = useRef(0)
  /** Moved to make room for the details of something: once they are put away it goes back, unless a hand has moved it since. */
  const madeRoom = useRef<MadeRoom | null>(null)
  const setView = useCallback((next: View | ((vw: View) => View)) => {
    cancelAnimationFrame(glideRef.current)
    const nv = typeof next === 'function' ? next(viewRef.current) : next
    viewRef.current = nv
    setViewState(nv)
  }, [])
  /**
   * Moving the plan about does not draw it again: the drawing that is there is slid across, and only when the hand
   * lifts (or the trackpad rests) is the view set down. A big site then moves as freely as an empty room.
   */
  const sceneRef = useRef<SVGGElement>(null)
  const gridRef = useRef<SVGRectElement>(null)
  const slideTimer = useRef(0)
  const landView = useCallback(() => {
    cancelAnimationFrame(glideRef.current)
    window.clearTimeout(slideTimer.current)
    slideTimer.current = 0
    setViewState(viewRef.current)
  }, [])
  const slide = useCallback((nv: View, restMs?: number, steady = false) => {
    viewRef.current = nv
    const sz = sizeRef.current
    sceneRef.current?.setAttribute('transform', `translate(${sz.w / 2 - nv.cx * nv.k} ${sz.h / 2 - nv.cy * nv.k}) scale(${nv.k})`)
    gridRef.current?.setAttribute('x', String(nv.cx - sz.w / nv.k))
    gridRef.current?.setAttribute('y', String(nv.cy - sz.h / nv.k))
    // `steady`: set down every so often on the way, not only at the end
    if (steady && slideTimer.current) return
    window.clearTimeout(slideTimer.current)
    slideTimer.current = 0
    if (restMs !== undefined)
      slideTimer.current = window.setTimeout(() => {
        slideTimer.current = 0
        setViewState(viewRef.current)
      }, restMs)
  }, [])
  /** Zooming slides the drawing in the same way: lettering and symbols come back to their proper size a few times a second. */
  const zoomTo = useCallback((nv: View) => slide(nv, 90, true), [slide])
  useEffect(
    () => () => {
      cancelAnimationFrame(glideRef.current)
      window.clearTimeout(slideTimer.current)
    },
    [],
  )
  const [draft, setDraft] = useState<{ t: 'rect' | 'measure' | 'wall' | 'stairs' | 'zone'; a: Vec2; b: Vec2 } | null>(null)
  const [poly, setPoly] = useState<Vec2[]>([])
  /** Places tapped on the drawing being traced over, to set its size by; and whether its size is being set again. */
  const [marks, setMarks] = useState<Vec2[]>([])
  const [resize, setResize] = useState(false)
  /** The length typed for the next wall. */
  const [nextLen, setNextLen] = useState('')
  const [hover, setHover] = useState<Vec2 | null>(null)
  /** A cable route being drawn freehand, in site plan coordinates. */
  const [trace, setTrace] = useState<Vec2[] | null>(null)
  /** A road, path or yard being drawn: its corners so far, in site plan coordinates. */
  const [roadPts, setRoadPts] = useState<Vec2[]>([])
  /** Set when a tap on the plan itself changes building: the view stays where it is. */
  const keepView = useRef(false)
  const ptrs = useRef(new PointerSet())
  const gesture = useRef<Gesture | null>(null)
  /** The pointer that a one-finger gesture belongs to. */
  const active = useRef<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const sizeRef = useRef(size)
  sizeRef.current = size
  const lastTap = useRef<{ hit: string; at: number } | null>(null)
  /** Walls or rooms are being dragged. */
  const [reshaping, setReshaping] = useState(false)

  const building: Building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level: Level = building.levels.find((l) => l.id === ui.levelId) ?? building.levels[0]
  const below = useMemo(() => levelBelow(building, level), [building, level])
  const walls = useMemo(() => levelWalls(level), [level])
  const attic = useMemo(() => (level.attic ? atticLines(building, level, 1.5) : null), [building, level])
  const siteMode = ui.tool === 'site'
  const drawing = level.underlay
  /** The two places its size is worked out from are being chosen. */
  const sizing = !!drawing && (resize || !drawing.scaled)
  const grounds = useMemo(() => p.buildings.find((b) => b.grounds), [p.buildings])
  const onGrounds = !!building.grounds
  const roads = p.roads ?? []
  const gardens = p.ground ?? []
  /** Looking at what is over the ceiling, or under the floor, rather than at the room itself. */
  const voidView: 'ceiling' | 'floor' | null = !siteMode && !onGrounds && (ui.face === 'ceiling' || ui.face === 'floor') ? ui.face : null

  // ── View helpers ──
  const toSiteXY = useCallback(
    // from the view as it stands this instant, which while the plan is being slid is ahead of the one last drawn
    (sx: number, sy: number): Vec2 => {
      const vw = viewRef.current
      return { x: (sx - size.w / 2) / vw.k + vw.cx, y: (sy - size.h / 2) / vw.k + vw.cy }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size, view],
  )
  const toLocal = useCallback((sx: number, sy: number): Vec2 => fromSite(building, toSiteXY(sx, sy)), [building, toSiteXY])
  const evXY = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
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
    const tol = 9 / view.k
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
  /** A corner for the cable being drawn at a place on the site: on the grid, and square with where the run has got to. */
  const cornerAt = (site: Vec2): Vec2 => {
    const tip = tipOf()
    const from = tip ? [fromSite(building, tip)] : []
    let q = square(snapV(fromSite(building, site), 0.05), from)
    if (voidView) {
      // over a wall, the corner goes on the line of the wall: from there the run can be taken down (or up) it
      const nw = nearestWall(walls, q, Math.max(0.12, 9 / view.k))
      if (nw) q = square(nw.pt, from)
    }
    return toSite(building, q)
  }
  /** Turn a line drawn freehand into corners: the wobble taken out, and runs that are nearly square made square. */
  const tidyTrace = (pts: Vec2[], from: Vec2): Vec2[] => {
    const tol = 7 / view.k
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

  const fit = useCallback(() => {
    if (!size.w || !size.h) return
    const pts: Vec2[] = []
    // the grounds are the whole site: every building, the roads and whatever stands out of doors
    const wide = siteMode || onGrounds
    // the project as it is this instant: Fit is also pressed long after this was last worked out
    const now = useStore.getState().project ?? p
    const use = wide ? now.buildings : [now.buildings.find((b) => b.id === building.id) ?? building]
    for (const b of use) {
      const lv = b.id === building.id ? (b.levels.find((l) => l.id === level.id) ?? level) : b.levels[0]
      for (const q of levelPoints(lv, b)) pts.push(toSite(b, q))
    }
    if (wide) {
      for (const r of now.roads ?? []) pts.push(...r.pts)
      for (const g of now.ground ?? []) pts.push(...g.pts)
      if (grounds) for (const it of [...now.points, ...now.boards]) if (it.buildingId === grounds.id) pts.push(toSite(grounds, v(it.x, it.y)))
    }
    // a drawing to be traced over, while that is what is being worked on, or there is nothing else
    const under = wide ? undefined : (now.buildings.find((b) => b.id === building.id) ?? building).levels.find((l) => l.id === level.id)?.underlay
    if (under && !under.hidden && (pts.length === 0 || useStore.getState().ui.tool === 'trace')) pts.push(...traceCorners(under).map((q) => toSite(building, q)))
    if (pts.length === 0) {
      setView({ cx: building.origin.x + 5, cy: building.origin.y + 4, k: Math.min(size.w, size.h) / 12 })
      return
    }
    const bb = bbox(pts)
    if (onGrounds && p.kind !== 'site' && !(now.ground ?? []).length) {
      // a garden is drawn round the house: before there is one, leave room on every side to draw it in
      bb.minX -= 5
      bb.maxX += 5
      bb.minY -= 5
      bb.maxY += 5
    }
    let pad = size.w < 700 ? 60 : 110
    let padY = pad
    // indoors the top of the screen holds the switch between plan, ceiling, floor and wall, with a line of help under it
    let top = wide ? 0 : size.w < 700 ? 56 : 30
    // The tools, the tray of items and the panel of what is selected lie over the drawing — on a phone, upright
    // or on its side, over a good part of it. The drawing is fitted into what they leave clear.
    let below = 0
    let left = 0
    let right = 0
    const host = svgRef.current?.closest('.workspace')
    if (host) {
      const tight = size.w < 760 || size.h < 480
      const box = host.getBoundingClientRect()
      for (const el of host.querySelectorAll(`.dock, .tray, .wirebar, .inspector${tight ? ', .facebar, .float.hint' : ''}${size.w >= 760 && size.h < 480 ? ', .levelpills' : ''}`)) {
        const r = el.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) continue
        if (el.matches('.levelpills')) left = Math.max(left, r.right - box.left)
        else if (r.width > box.width * 0.5 || el.matches('.facebar, .hint, .tray')) {
          // right across: at the top or along the bottom
          if (r.top - box.top < box.height * 0.3) top = Math.max(top, r.bottom - box.top)
          else below = Math.max(below, box.bottom - r.top)
        } else if (r.left - box.left < box.width * 0.2) left = Math.max(left, r.right - box.left)
        else if (box.right - r.right < box.width * 0.2) right = Math.max(right, box.right - r.left)
      }
      top = Math.min(top, size.h * 0.3)
      below = Math.max(0, Math.min(below, size.h * 0.62))
      left = Math.min(left, size.w * 0.35)
      right = Math.min(right, size.w * 0.45)
      pad = tight ? (size.w < 760 ? 44 : 30) : 60
      padY = size.h < 420 ? 12 : tight ? 24 : below ? 44 : 80
    }
    const k = Math.max(MIN_K, Math.min(140, Math.min((size.w - pad * 2 - left - right) / Math.max(1, bb.maxX - bb.minX), (size.h - padY * 2 - top - below) / Math.max(1, bb.maxY - bb.minY))))
    setView({ cx: (bb.minX + bb.maxX) / 2 + (right - left) / 2 / k, cy: (bb.minY + bb.maxY) / 2 + (below - top) / 2 / k, k })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, building.id, level.id, siteMode])

  // Fit once for each building looked at. Not again when the screen changes size (a panel opening, the
  // keyboard coming up, a phone turning): the plan stays where it was put.
  const fitted = useRef('')
  useEffect(() => {
    if (!size.w || !size.h) return
    const key = `${p.id}:${building.id}:${siteMode}`
    if (fitted.current === key) return
    const back = !fitted.current && lastView.key === key ? lastView.view : undefined
    fitted.current = key
    if (keepView.current) {
      keepView.current = false
      return
    }
    // back from 3D or another screen: the plan is as it was left
    if (back) setView(back)
    else fit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w > 0 && size.h > 0, p.id, building.id, siteMode])

  useEffect(
    () => () => {
      if (fitted.current) lastView = { key: fitted.current, view: viewRef.current }
    },
    [],
  )

  useEffect(() => {
    if (!size.w || !size.h || ui.fitNonce === fittedFor) return
    fittedFor = ui.fitNonce
    if (ui.fitNonce) fit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.fitNonce, size.w > 0 && size.h > 0])

  useEffect(() => {
    // each jump is made once: coming back to the plan later does not make it again
    if (!ui.focus || !size.w || ui.focus === jumped) return
    jumped = ui.focus
    const s = toSite(building, ui.focus.p)
    setView((vw) => ({ cx: s.x, cy: s.y, k: Math.max(vw.k, 70) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.focus?.nonce, size.w > 0])

  useEffect(() => {
    setPoly([])
    setNextLen('')
    setMarks([])
    setResize(false)
    setDraft(null)
    setTrace(null)
    setRoadPts([])
    setHover(null)
  }, [ui.tool, ui.levelId])
  // a cable being drawn is kept from storey to storey, but not from tool to tool
  useEffect(() => {
    if (ui.tool !== 'connect' && useStore.getState().ui.cableDraft) cancelCable()
  }, [ui.tool])


  // ── Snapping ──
  const snap = useCallback(
    (pt: Vec2, o: SnapOpt = {}): Vec2 => {
      const tol = 11 / view.k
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
        if (d < tol && (!best || d < best.d)) best = { p: q, d }
      }
      if (best) return best.p
      let edge: { p: Vec2; d: number; a: Vec2; b: Vec2 } | null = null
      for (const sg of segs) {
        const c = closestOnSeg(pt, sg.a, sg.b)
        if (c.d < tol * 0.8 && (!edge || c.d < edge.d)) edge = { p: c.pt, d: c.d, a: sg.a, b: sg.b }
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
        return edge.p
      }
      const g = snapV(pt, 0.05)
      for (const an of o.anchors ?? []) {
        if (Math.abs(g.x - an.x) < tol) g.x = an.x
        if (Math.abs(g.y - an.y) < tol) g.y = an.y
      }
      return g
    },
    [view.k, level, below],
  )

  const wallPlace = useCallback(
    (local: Vec2, h: number, max = 0.9, kind?: string): Placed => {
      const nw = nearestWall(walls, local, max)
      if (nw) {
        // beside a door or a window, not in it
        const at = clearOfOpenings(level, nw.pt, h, kind)
        return { buildingId: building.id, levelId: level.id, x: round(at.x, 0.01), y: round(at.y, 0.01), h, angle: Math.atan2(nw.normal.y, nw.normal.x) }
      }
      const g = snapV(local, 0.05)
      return { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h, angle: Math.PI / 2 }
    },
    [walls, building.id, level],
  )

  const placeFor = useCallback(
    (kind: string, local: Vec2): Placed => {
      const k = pointKind(kind)
      if (k.mount === 'wall') return wallPlace(local, k.h, undefined, kind)
      const g = snapV(local, 0.05)
      return { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h: k.mount === 'ceiling' ? headOver(building, level, g) : k.h, angle: 0 }
    },
    [wallPlace, building, level],
  )

  // ── Undo, part-way through drawing something ──
  /** Corners put down of what is being drawn. */
  const corners = ui.tool === 'wall' || ui.tool === 'poly' ? poly.length : ui.tool === 'road' || ui.tool === 'ground' ? roadPts.length : ui.tool === 'connect' && cd ? cd.pts.length || (cd.joined ? 0 : 1) : 0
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
    const before = level.rooms.length
    const was = useStore.getState().project
    mutate((d) => void addWall(d, building.id, level.id, a, b, ui.wallThickness || undefined))
    const run = chain.length ? chain : [a]
    laid.current = [...laid.current.slice(0, run.length - 1), useStore.getState().project !== was]
    const closes = run.length >= 2 && dist(b, run[0]) < 0.012
    const after = useStore.getState().project?.buildings.find((x) => x.id === building.id)?.levels.find((x) => x.id === level.id)?.rooms.length ?? before
    setNextLen('')
    // a run that has just closed something in is finished; otherwise carry on from its end
    setPoly(closes || after > before ? [] : [...run, b])
    if (after > before) toast('Closed in — tap Label to name the new space')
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
    let going = 0.22
    // a straight flight takes its length from the drag; a turning one only its direction
    if (b && shape === 'straight') going = Math.max(0.1, Math.min(10, round(dist(a, b) / Math.max(1, n - 1), 0.005)))
    return { x: round(a.x, 0.01), y: round(a.y, 0.01), angle: b ? Math.atan2(b.y - a.y, b.x - a.x) : -Math.PI / 2, width: 0.9, going, turns: shapeTurns(shape, n) }
  }

  const placeStair = (a: Vec2, b?: Vec2) => {
    if (level.attic) return toast('There is only the roof above an attic. To bring stairs up to it, put them in on the storey below.')
    const above = !!levelAbove(building, level)
    mutate((d) => {
      // stairs have to lead somewhere: with nothing above yet, the next storey goes on with them
      const added = above ? undefined : addLevelLike(d, building.id, level.id)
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
        toast(!above ? `Stairs placed, and ${name} added above for them to lead to. Tap the stairs to change them` : loft === 'main' ? 'Stairs placed, up to the attic. For another full storey instead, use Add level in the list of levels' : loft ? `Stairs placed, up to the ${name.toLowerCase()}` : 'Stairs placed — tap them to set the steps and turns', !above || loft ? 5000 : undefined)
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
    const inside = level.rooms.filter((r) => pointInPoly(local, r.poly)).sort((a, b) => Number(!!a.open) - Number(!!b.open) || Math.abs(polyArea(a.poly)) - Math.abs(polyArea(b.poly)))[0]
    if (inside) {
      setUi({ labelRoom: inside.id })
      return
    }
    const poly = enclosureAt(level, local)
    if (!poly) {
      toast('Nothing closes this area in. Drag a box to label an open area.')
      return
    }
    const id = uid()
    mutate((d) => {
      const l = lvOf(d)
      if (l) l.rooms.push({ id, name: uniqueRoomName(l, 'Space'), type: 'other', poly, source: 'walls' })
    })
    setUi({ labelRoom: id })
  }

  // ── Actions on tap ──
  /** The last place tapped, on the site, and when. */
  const tapped = useRef<{ at: Vec2; when: number } | null>(null)
  const tapAt = (sx: number, sy: number, hit: string | null) => {
    const local = toLocal(sx, sy)
    tapped.current = { at: toSiteXY(sx, sy), when: performance.now() }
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
      case 'poly': {
        const pt = snap(local, { anchors: poly.slice(-1) })
        if (poly.length >= 3 && dist(pt, poly[0]) < 14 / view.k) finishPoly()
        else setPoly([...poly, pt])
        return
      }
      case 'trace':
        if (sizing && marks.length < 2) setMarks([...marks, local])
        return
      case 'rooflight':
      case 'dormer':
        return addToSlope(ui.tool === 'dormer' ? 'dormer' : 'window', local)
      case 'door':
      case 'window': {
        const nw = nearestWall(walls, local, level.attic ? 0.4 : 0.8)
        // in an attic, away from the end walls, a window is one in the slope
        if (!nw && level.attic && ui.tool === 'window') return addToSlope('window', local)
        if (!nw) return toast('Tap on a wall to add it there.')
        const kind = ui.tool
        const there = openingAt(level, nw.pt, 1.2)
        if (there) return toast(`There is ${there.kind === 'gap' ? 'an opening' : `a ${there.kind}`} there already. Tap the wall beside it — or tap it with Select to change it.`)
        const o = {
          kind,
          x: round(nw.pt.x, 0.01),
          y: round(nw.pt.y, 0.01),
          angle: Math.atan2(nw.dir.y, nw.dir.x),
          width: kind === 'door' ? 0.76 : 1.2,
          height: Math.min(kind === 'door' ? 2.0 : 1.2, level.height - 0.05),
          sill: kind === 'door' ? 0 : Math.max(0, Math.min(0.9, level.height - 1.25)),
        }
        mutate((d) => void addOpening(d, building.id, level.id, { ...o, ...fitOpening(level, o) }))
        // more can be fitted straight away: its panel opens when it is tapped with Select
        if (ui.selection) select(null)
        return
      }
      case 'board': {
        if (ht === 'point' || ht === 'board') return select({ t: ht, id: hid })
        if (onGrounds) {
          // out of doors a board stands on its own: a feeder pillar
          const g = snapV(local, 0.05)
          const n = p.boards.filter((b) => b.kind === 'feeder-pillar').length + 1
          placeBoard({ buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h: 0.6, angle: 0 }, { kind: 'feeder-pillar', name: `Feeder pillar FP${n}`, ways: 6, phases: 3 })
        } else placeBoard(wallPlace(local, 1.6, 1.2))
        return
      }
      case 'ground': {
        const at = snapV(toSiteXY(sx, sy), 0.1)
        const kind = ui.groundKind ?? 'lawn'
        const line = !!GROUND_KIND[kind].line
        const last = roadPts[roadPts.length - 1]
        const first = roadPts[0]
        const need = line ? 2 : 3
        // tapping the last corner again — or, for a surface, the first — finishes it
        if (roadPts.length >= need && ((last && dist(at, last) < 14 / view.k) || (!line && first && dist(at, first) < 14 / view.k))) return finishGround()
        if (last && dist(at, last) < 0.08) return
        setRoadPts([...roadPts, last ? square(at, [last]) : at])
        return
      }
      case 'road': {
        const at = snapV(toSiteXY(sx, sy), 0.25)
        const kind = ui.roadKind ?? 'road'
        const last = roadPts[roadPts.length - 1]
        const first = roadPts[0]
        const need = kind === 'parking' ? 3 : 2
        // tapping the last corner again — or, for a yard, the first — finishes it
        if (roadPts.length >= need && ((last && dist(at, last) < 14 / view.k) || (kind === 'parking' && first && dist(at, first) < 14 / view.k))) return finishRoad()
        if (last && dist(at, last) < 0.2) return
        setRoadPts([...roadPts, last ? square(at, [last]) : at])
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
        placeItem(ui.placeKind, placeFor(ui.placeKind, local))
        return
      }
      case 'asset': {
        const g = snapV(local, 0.05)
        mutate((d) => {
          // coded for the building it is put in: UA-FAP-001
          addAssetOfType(d, { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h: 0, angle: 0 }, ui.placeAsset)
        })
        if (ui.selection) select(null)
        toast('Asset placed — tap it with Select to fill in its details')
        return
      }
      case 'obs': {
        const g = snapV(local, 0.05)
        mutate((d) => {
          const id = addObservation(d, { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h: 1.2, code: 'C3' }).id
          setTimeout(() => {
            select({ t: 'obs', id })
            setUi({ tool: 'select' })
          })
        })
        return
      }
      case 'connect': {
        const cd = ui.cableDraft
        // a tap right beside an item means the item: a cable taken to it ends there, not at a corner next to it
        const near = ht === 'point' || ht === 'board' || ht === 'tail' ? null : nearItem(sx, sy, cd?.from)
        if (near) return cd ? void finishCable(near) : startCable(near)
        if (ht === 'tail') {
          // a loose end: pick it up — or, with a cable in hand, join the two
          if (!cd) resumeTail(hid)
          else if (cd.tailId !== hid) joinTail(hid)
          return
        }
        if (ht !== 'point' && ht !== 'board') {
          if (!cd) return toast('Tap the item the cable starts at — or a loose end to carry it on.')
          // a corner on the way
          addCableCorners([cornerAt(toSiteXY(sx, sy))])
          return
        }
        const node: NodeRef = { t: ht === 'board' ? 'b' : 'p', id: hid }
        if (!cd) return startCable(node)
        finishCable(node)
        return
      }
      case 'site': {
        if (ht === 'building') {
          select({ t: 'building', id: hid })
          setUi({ buildingId: hid, levelId: p.buildings.find((b) => b.id === hid)?.levels[0]?.id ?? ui.levelId })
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
        if (ht === 'room' || ht === 'point' || ht === 'board' || ht === 'asset' || ht === 'obs' || ht === 'opening' || ht === 'cable' || ht === 'wall' || ht === 'stair' || ht === 'roofwin') {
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
          if (it && (it.buildingId !== building.id || it.levelId !== level.id)) {
            keepView.current = it.buildingId !== building.id
            setUi({ buildingId: it.buildingId, levelId: it.levelId, selection: { t: ht, id: hid } as never })
          } else select({ t: ht, id: hid } as never)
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
    toast(`${GROUND_KIND[kind].label} laid — tap it with Select to set its height`)
  }

  const finishPoly = () => {
    if (poly.length < 3) return
    if (crossesItself(poly)) return toast('Two of those walls cross over each other. Press Undo to go back a corner, and tap it again.')
    if (Math.abs(polyArea(poly)) < 0.1) return toast('There is no room inside those corners yet. Tap another corner.')
    const pts = polyArea(poly) < 0 ? [...poly].reverse() : poly
    mutate((d) => {
      addRoom(d, building.id, level.id, pts, ui.roomType as RoomType)
      const l = lvOf(d)
      if (l) syncSpaces(l)
    })
    if (ui.selection) select(null)
    setPoly([])
  }

  /** Whether anything is drawn at the mouse: the plan is only drawn again for a move of it when something is. */
  const usesHover = () => ui.pickWall || (ui.tool === 'connect' ? !!ui.cableDraft : ['point', 'board', 'road', 'ground', 'wall', 'poly'].includes(ui.tool))

  // ── Pointer handling ──
  /** The item right beside a place on the screen, if there is one: what a tap that just misses it was meant for. */
  const nearItem = (sx: number, sy: number, not?: NodeRef): NodeRef | undefined => {
    const r = svgRef.current?.getBoundingClientRect()
    const [t, id] = (r ? itemNear(svgRef.current, sx + r.left, sy + r.top, not && `${not.t === 'b' ? 'board' : 'point'}:${not.id}`) : null)?.split(':') ?? []
    return id ? { t: t === 'board' ? 'b' : 'p', id } : undefined
  }

  const hitOf = (e: React.PointerEvent): string | null => {
    if (ui.tool !== 'site') return hitUnder(e)
    // laying out the site: whatever is in a building — a room, a door, a socket — is the building
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      const g = el.closest?.('[data-hit^="building:"], [data-hit^="road:"], [data-hit^="ground:"], [data-hit^="rv:"]')
      if (g && svgRef.current?.contains(g)) return g.getAttribute('data-hit')
    }
    return null
  }

  /**
   * Drop whatever is half done: the pointer has gone without finishing it. Nothing is placed, and what was being
   * dragged goes back to where it was — unless it was only the letting go that was missed, when it stays where it got to.
   */
  const dragKey = useRef('')
  const abandon = (keep = false) => {
    if (!keep && gesture.current) useStore.getState().takeBack(dragKey.current)
    gesture.current = null
    active.current = null
    setDraft(null)
    setTrace(null)
    setReshaping(false)
    landView()
  }
  /** After a pointer has gone: a pinch carries on as a one-finger move, anything else of that pointer's is dropped. */
  const settle = (goneId?: number, keep = false) => {
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch') {
      const a = ptrs.current.get(g.ids[0])
      const b = ptrs.current.get(g.ids[1])
      if (a && b) return
      const rest = a ?? b
      if (rest) {
        // the finger that stays carries on moving the plan, and is not taken for a tap when it lifts
        gesture.current = { kind: 'pan', sx: rest.x, sy: rest.y, view: viewRef.current, moved: true }
        active.current = rest.id
        landView()
      } else abandon(keep)
      return
    }
    if (active.current === null || !ptrs.current.has(active.current) || goneId === active.current) abandon(keep)
  }
  const settleRef = useRef(settle)
  settleRef.current = settle

  const onDown = (e: React.PointerEvent) => {
    if (ptrs.current.palm(e.pointerType, performance.now())) return
    try {
      ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    } catch {
      // the pointer has already gone: carry on without holding it
    }
    // a hand on the drawing stops it where it is
    landView()
    const { x, y } = evXY(e)
    ptrs.current.down(e.pointerId, e.pointerType, e.isPrimary, x, y, performance.now())
    const fingers = ptrs.current.touches()
    if (e.pointerType === 'touch' && fingers.length >= 2) {
      // two fingers move and zoom the plan, whatever tool is in hand
      const [a, b] = fingers.slice(-2)
      // what the first finger had begun to drag before the second came down goes back
      if (gesture.current && gesture.current.kind !== 'pinch') abandon()
      gesture.current = { kind: 'pinch', ids: [a.id, b.id], d0: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, view: viewRef.current }
      active.current = null
      return
    }
    active.current = e.pointerId
    dragKey.current = `drag:${++drags}`
    const hit = hitOf(e)
    const [ht, hid, hx] = (hit ?? '').split(':')
    const local = toLocal(x, y)
    if (e.button === 1 || e.button === 2) {
      gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: true }
      return
    }
    if (ui.operate || ui.pickWall || readOnly(useStore.getState())) {
      // choosing a wall to look at — or a copy that cannot be changed: a tap picks, a drag moves the plan, whatever tool is in hand
      gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: hit }
      return
    }
    if (ui.tool === 'room') {
      const a = snap(local)
      gesture.current = { kind: 'rect', a }
      setDraft({ t: 'rect', a, b: a })
      return
    }
    if (ui.tool === 'trace') {
      const i = marks.findIndex((q) => dist(q, local) < 24 / view.k)
      if (sizing && i >= 0) gesture.current = { kind: 'mark', i, grab: sub(local, marks[i]), sx: x, sy: y, moved: false }
      else if (!sizing && drawing?.loose) gesture.current = { kind: 'under', start: local, at: v(drawing.x, drawing.y), sx: x, sy: y, moved: false }
      else gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: null }
      return
    }
    if (ui.tool === 'measure') {
      const a = snap(local)
      gesture.current = { kind: 'measure', a }
      setDraft({ t: 'measure', a, b: a })
      return
    }
    if (ui.tool === 'wall') {
      const last = poly[poly.length - 1]
      gesture.current = { kind: 'wall', a: last ?? snap(local), fresh: !last, sx: x, sy: y, moved: false }
      return
    }
    if (ui.tool === 'stairs') {
      gesture.current = { kind: 'stairs', a: snap(local), sx: x, sy: y, moved: false }
      return
    }
    if (ui.tool === 'label') {
      gesture.current = { kind: 'zone', a: snap(local), sx: x, sy: y, moved: false }
      return
    }
    /** With a finger, a drag moves the plan, wherever it begins — but for what has been chosen first with a tap. */
    const leave = (t: string) => e.pointerType === 'touch' && !(ui.selection && 'id' in ui.selection && ui.selection.t === t && ui.selection.id === hid)
    if (ui.tool === 'site') {
      if (ht === 'rv') {
        const q = roads.find((r) => r.id === hid)?.pts[Number(hx)]
        gesture.current = { kind: 'rvertex', roadId: hid, i: Number(hx), grab: q ? sub(toSiteXY(x, y), q) : v(0, 0), sx: x, sy: y, moved: false }
        return
      }
      if (ht === 'building' && !leave('building')) {
        const b = p.buildings.find((q) => q.id === hid)!
        gesture.current = { kind: 'building', id: hid, start: toSiteXY(x, y), origin: b.origin, sx: x, sy: y, moved: false }
        return
      }
      gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: hit }
      return
    }
    if (ui.tool === 'connect') {
      // press on the item a cable starts at, or on the end of the one being drawn, and drag to draw its run
      const onItem: NodeRef | undefined = ht === 'point' || ht === 'board' ? { t: ht === 'board' ? 'b' : 'p', id: hid } : cd || ht === 'tail' ? undefined : nearItem(x, y)
      const tip = tipOf()
      const tipPx = tip ? { x: (tip.x - view.cx) * view.k + size.w / 2, y: (tip.y - view.cy) * view.k + size.h / 2 } : undefined
      const atTip = !!tipPx && Math.hypot(tipPx.x - x, tipPx.y - y) < 26
      if ((onItem && !cd) || atTip) {
        gesture.current = { kind: 'draw', start: cd ? undefined : onItem, pts: [], sx: x, sy: y, moved: false, tapHit: hit }
        return
      }
    }
    if (ui.tool === 'select' && ui.pickGroup) {
      gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: hit }
      return
    }
    if (ui.tool === 'select') {
      if (ht === 'via' || ht === 'mid') {
        gesture.current = { kind: 'via', cableId: hid, i: Number(hx), insert: ht === 'mid', sx: x, sy: y, moved: false }
        return
      }
      if (ht === 'vertex') {
        const r = level.rooms.find((q) => q.id === hid)
        const q = r?.poly[Number(hx)]
        if (r && q) gesture.current = { kind: 'vertex', roomId: hid, i: Number(hx), grab: sub(local, q), held: takeHold(p, building, level, r, [(Number(hx) + r.poly.length - 1) % r.poly.length, Number(hx)], Number(hx)), sx: x, sy: y, moved: false }
        return
      }
      if (ht === 'gv' || ht === 'gm' || ht === 'rv' || ht === 'rm') {
        const garden = ht[0] === 'g'
        // a handle half-way along a stretch makes a new corner there, once it is dragged
        const insert = ht[1] === 'm'
        const i = Number(hx) + (insert ? 1 : 0)
        const q = insert ? undefined : (garden ? gardens : roads).find((r) => r.id === hid)?.pts[i]
        gesture.current = { kind: 'rvertex', roadId: hid, i, garden, insert, grab: q ? sub(toSiteXY(x, y), q) : v(0, 0), sx: x, sy: y, moved: false }
        return
      }
      if (ht === 'ground' && ui.selection?.t === 'ground' && ui.selection.id === hid) {
        const g0 = gardens.find((q) => q.id === hid)
        if (g0) {
          gesture.current = { kind: 'gmove', id: hid, start: toSiteXY(x, y), pts: g0.pts, sx: x, sy: y, moved: false }
          return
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
          return
        }
        lastTap.current = { hit: hit!, at: now }
        const r = level.rooms.find((q) => q.id === hid)
        if (r) gesture.current = { kind: 'edge', roomId: hid, i: Number(hx), start: local, held: takeHold(p, building, level, r, [Number(hx)]), sx: x, sy: y, moved: false }
        return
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
        return
      }
      if (ht === 'wall' && ui.selection?.t === 'wall' && ui.selection.id === hid) {
        const w = (level.walls ?? []).find((q) => q.id === hid)
        if (w) {
          gesture.current = { kind: 'wallmove', id: hid, start: local, a: w.a, b: w.b, held: holdWalls(p, level, [w.a, w.b], true), sx: x, sy: y, moved: false }
          return
        }
      }
      if (['roofwin', 'stair', 'point', 'board', 'asset', 'obs', 'opening'].includes(ht) && leave(ht)) {
        gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: hit }
        return
      }
      if (ht === 'roofwin') {
        const w = (level.roofWindows ?? []).find((q) => q.id === hid)
        select({ t: 'roofwin', id: hid })
        gesture.current = { kind: 'item', t: 'roofwin', id: hid, sx: x, sy: y, moved: false, grab: w ? sub(local, v(w.x, w.y)) : undefined }
        return
      }
      if (ht === 'stair') {
        const st = (level.stairs ?? []).find((q) => q.id === hid)
        select({ t: 'stair', id: hid })
        gesture.current = { kind: 'item', t: 'stair', id: hid, sx: x, sy: y, moved: false, grab: st ? sub(local, v(st.x, st.y)) : undefined }
        return
      }
      if (ht === 'point' || ht === 'board' || ht === 'asset' || ht === 'obs' || ht === 'opening') {
        const it = ht === 'point' ? p.points.find((q) => q.id === hid) : ht === 'board' ? p.boards.find((q) => q.id === hid) : undefined
        if (it && (it.buildingId !== building.id || it.levelId !== level.id)) {
          // shown for context from another building: a tap goes to it, a drag moves the plan
          gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: hit }
          return
        }
        select({ t: ht, id: hid } as never)
        gesture.current = { kind: 'item', t: ht, id: hid, sx: x, sy: y, moved: false }
        return
      }
      if (ht === 'room' && ui.selection?.t === 'room' && ui.selection.id === hid) {
        const r = level.rooms.find((q) => q.id === hid)
        // a space traced from its walls is moved by moving the walls
        if (r && r.source !== 'walls') {
          gesture.current = { kind: 'room', roomId: hid, start: local, carried: goesWith(p, building, level, r), moved: false, sx: x, sy: y }
          return
        }
      }
    }
    gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: hit }
  }

  const onMove = (e: React.PointerEvent) => {
    const { x, y } = evXY(e)
    if (e.pointerType === 'pen') ptrs.current.penSeen(performance.now())
    ptrs.current.move(e.pointerId, x, y, performance.now())
    const g = gesture.current
    if (!g) {
      if (e.pointerType === 'mouse' && usesHover()) setHover(toLocal(x, y))
      return
    }
    if (g.kind !== 'pinch') {
      // only the pointer that began a gesture carries it on
      if (e.pointerId !== active.current) return
      // a mouse button let go where the plan was not told: stop, rather than drag on with nothing held
      if (e.pointerType === 'mouse' && e.buttons === 0) return abandon(true)
    }
    // a press that has only wavered is still a tap: nothing is moved until it has gone a little way
    let begins = false
    if ('moved' in g && !g.moved) {
      if (Math.hypot(x - g.sx, y - g.sy) < (g.kind === 'draw' ? 8 : 6)) return
      g.moved = begins = true
      // while walls are on the move only the cables that go with them are drawn afresh: the rest are when they come to rest
      if (g.kind === 'vertex' || g.kind === 'edge' || g.kind === 'room' || g.kind === 'wend' || g.kind === 'wallmove' || g.kind === 'building') setReshaping(true)
    }
    const local = toLocal(x, y)
    switch (g.kind) {
      case 'pinch': {
        const a = ptrs.current.get(g.ids[0])
        const b = ptrs.current.get(g.ids[1])
        if (!a || !b) return
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        const mx = (a.x + b.x) / 2
        const my = (a.y + b.y) / 2
        const k = clampK((g.view.k * d) / Math.max(1, g.d0))
        // keep the site point under the original midpoint under the current midpoint
        const wx = (g.mx - size.w / 2) / g.view.k + g.view.cx
        const wy = (g.my - size.h / 2) / g.view.k + g.view.cy
        zoomTo({ k, cx: wx - (mx - size.w / 2) / k, cy: wy - (my - size.h / 2) / k })
        return
      }
      case 'pan': {
        slide({ ...g.view, cx: g.view.cx - (x - g.sx) / g.view.k, cy: g.view.cy - (y - g.sy) / g.view.k })
        return
      }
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
        setDraft({ t: 'zone', a: g.a, b: snap(local) })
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
        const poly = was.map((q, i) => (i === g.i || i === (g.i + 1) % was.length ? add(q, mul(n, off)) : q))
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
        mutate((d) => {
          if (g.t === 'point') {
            const pt = d.points.find((q) => q.id === g.id)
            if (!pt) return
            const at = pointKind(pt.kind).mount === 'wall' ? wallPlace(local, pt.h, undefined, pt.kind) : placeFor(pt.kind, local)
            pt.x = at.x
            pt.y = at.y
            if (pointKind(pt.kind).mount === 'wall') pt.angle = at.angle
            pt.buildingId = building.id
            pt.levelId = level.id
          } else if (g.t === 'board') {
            const b = d.boards.find((q) => q.id === g.id)
            if (!b) return
            if (b.kind === 'feeder-pillar' || onGrounds) {
              const s = snapV(local, 0.05)
              b.x = s.x
              b.y = s.y
              return
            }
            const at = wallPlace(local, b.h, 1.2)
            b.x = at.x
            b.y = at.y
            b.angle = at.angle
          } else if (g.t === 'asset') {
            const a = d.assets.find((q) => q.id === g.id)
            if (!a) return
            const s = snapV(local, 0.05)
            a.x = s.x
            a.y = s.y
          } else if (g.t === 'obs') {
            const o = d.observations.find((q) => q.id === g.id)
            if (!o) return
            const s = snapV(local, 0.05)
            o.x = s.x
            o.y = s.y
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
            const nw = nearestWall(walls, local, 1.2)
            if (!o || !nw) return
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
        const q = toSiteXY(x, y)
        const last = g.pts[g.pts.length - 1]
        if (!last || dist(last, q) > 4 / view.k) {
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
        // a cable still on its automatic route starts from that route's corners
        g.via ??= cb.manual ? cb.via : routeCorners(cur, cb, cur.circuits.find((q) => q.id === cb.circuitId))
        const at = snapV(fromSite(ends.home, toSiteXY(x, y)), 0.05)
        const via = [...g.via]
        if (g.insert) via.splice(g.i, 0, at)
        if (g.i >= via.length) return
        const all = [ends.a, ...via, ends.b]
        const to = square(at, [all[g.i], all[g.i + 2]])
        g.last = (d) => {
          const x2 = d.cables.find((q) => q.id === g.cableId)
          if (!x2) return
          if (!x2.manual) {
            x2.manual = true
            x2.via = [...via]
            delete x2.legs
          } else if (g.insert) insertCorner(x2, g.i, to)
          if (g.i < x2.via.length) x2.via[g.i] = to
        }
        mutate(g.last, dragKey.current, true)
        return
      }
      case 'rvertex': {
        const at = snapV(sub(toSiteXY(x, y), g.grab), g.garden ? 0.1 : 0.25)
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
        const s = toSiteXY(x, y)
        const dx = Math.round((s.x - g.start.x) / 0.1) * 0.1
        const dy = Math.round((s.y - g.start.y) / 0.1) * 0.1
        mutate((d) => {
          const r = d.ground?.find((q) => q.id === g.id)
          if (r) r.pts = g.pts.map((q) => v(q.x + dx, q.y + dy))
        }, dragKey.current, true)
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
        const s = toSiteXY(x, y)
        const o = snapV(add(g.origin, sub(s, g.start)), 0.1)
        mutate((d) => {
          const b = d.buildings.find((q) => q.id === g.id)
          if (b) b.origin = o
        }, dragKey.current, true)
        return
      }
    }
  }

  /** A pointer taken away by the system (a swipe of its own, a call coming in): nothing is tapped or placed. */
  const onCancel = (e: React.PointerEvent) => {
    ptrs.current.up(e.pointerId)
    settle(e.pointerId)
  }

  const onUp = (e: React.PointerEvent) => {
    // a palm left out when it came down is left out when it goes
    if (!ptrs.current.has(e.pointerId)) return
    const { x, y } = evXY(e)
    ptrs.current.up(e.pointerId)
    guardTap(e, e.currentTarget)
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch') return settle(e.pointerId)
    if (e.pointerId !== active.current) return
    gesture.current = null
    active.current = null
    setReshaping(false)
    if (g.kind === 'pan') {
      if (!g.moved) tapAt(x, y, g.tapHit ?? null)
      else landView()
      return
    }
    if (g.kind === 'draw') {
      setTrace(null)
      if (!g.moved) return tapAt(x, y, g.tapHit)
      const now = useStore.getState()
      const draft = now.ui.cableDraft
      const from = draft && now.project ? draft.pts[draft.pts.length - 1]?.at ?? siteOf(now.project, draft.from) : undefined
      if (!draft || !from) return
      // let go over an item: the cable ends there
      const under = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-hit]')?.getAttribute('data-hit') ?? ''
      const [ut, uid2] = under.split(':')
      const end: NodeRef | undefined = ut === 'point' || ut === 'board' ? { t: ut === 'board' ? 'b' : 'p', id: uid2 } : nearItem(x, y, draft.from)
      const stop = end && !sameNode(end, draft.from) ? end : undefined
      let corners = tidyTrace([...g.pts, toSiteXY(x, y)], from)
      if (stop) {
        // the last point of the line is the item itself, not a corner beside it
        const there = now.project ? siteOf(now.project, stop) : undefined
        while (corners.length && there && dist(corners[corners.length - 1], there) < Math.max(0.3, 16 / view.k)) corners = corners.slice(0, -1)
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
      const b = snap(toLocal(x, y))
      setDraft(null)
      if (Math.abs(b.x - g.a.x) < 0.3 || Math.abs(b.y - g.a.y) < 0.3) {
        if (dist(b, g.a) < 0.05) toast('Drag to draw a room.')
        return
      }
      mutate((d) => {
        addRoom(d, building.id, level.id, rectPoly(g.a, b), ui.roomType as RoomType)
        const l = lvOf(d)
        if (l) syncSpaces(l)
      })
      if (ui.selection) select(null)
      return
    }
    if (g.kind === 'wall') {
      setDraft(null)
      const last = poly[poly.length - 1]
      const pt = snap(toLocal(x, y), { anchors: last ? [last] : g.moved ? [g.a] : [] })
      if (!g.moved && g.fresh) {
        setPoly([pt])
        return
      }
      commitWall(g.a, wallEnd(g.a, pt), poly)
      return
    }
    if (g.kind === 'stairs') {
      setDraft(null)
      if (!g.moved) return placeStair(snapV(toLocal(x, y), 0.05))
      const b = snap(toLocal(x, y), { anchors: [g.a] })
      if (dist(g.a, b) < 0.4) return placeStair(g.a)
      placeStair(g.a, b)
      return
    }
    if (g.kind === 'zone') {
      setDraft(null)
      if (!g.moved) return labelAt(toLocal(x, y))
      const b = snap(toLocal(x, y))
      if (Math.abs(b.x - g.a.x) < 0.3 || Math.abs(b.y - g.a.y) < 0.3) return
      const id = uid()
      mutate((d) => {
        const l = lvOf(d)
        if (l) l.rooms.push({ id, name: uniqueRoomName(l, 'Area'), type: 'other', poly: rectPoly(g.a, b), source: 'zone' })
      })
      setUi({ labelRoom: id })
      return
    }
    if (g.kind === 'wallmove' && !g.moved) return
    if (g.kind === 'room' && !g.moved) {
      // a tap on the room already chosen: the second of a double tap opens its name
      tapAt(x, y, `room:${g.roomId}`)
      return
    }
    if (g.kind === 'building' && !g.moved) {
      tapAt(x, y, `building:${g.id}`)
      return
    }
    if (g.kind === 'gmove' && !g.moved) {
      tapAt(x, y, `ground:${g.id}`)
      return
    }
  }

  // Keeping count of fingers honest, the wheel, and the trackpad. These are listened for directly: React's
  // own wheel and touch listeners cannot stop the page from scrolling or zooming, and a pointer that
  // lifts off the plan, or is taken by the system, may never be reported to the plan itself.
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const zoomAt = (x: number, y: number, to: number) => {
      const vw = viewRef.current
      const sz = sizeRef.current
      const k = clampK(to)
      const wx = (x - sz.w / 2) / vw.k + vw.cx
      const wy = (y - sz.h / 2) / vw.k + vw.cy
      zoomTo({ k, cx: wx - (x - sz.w / 2) / k, cy: wy - (y - sz.h / 2) / k })
    }
    const at = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      cancelAnimationFrame(glideRef.current)
      const { x, y } = at(e)
      const unit = e.deltaMode === 1 ? 33 : 1
      const mouse = isMouseWheel(e as WheelEvent & { wheelDeltaY?: number })
      if (mouse) zoomAt(x, y, viewRef.current.k * Math.exp(-e.deltaY * unit * 0.0015))
      // a pinch on a trackpad arrives as a wheel with Ctrl held
      else if (e.ctrlKey || e.metaKey) zoomAt(x, y, viewRef.current.k * Math.exp(-e.deltaY * 0.01))
      // two fingers on a trackpad move the plan
      else {
        const vw = viewRef.current
        slide({ ...vw, cx: vw.cx + (e.deltaX * unit) / vw.k, cy: vw.cy + (e.deltaY * unit) / vw.k }, 120)
      }
    }
    // Safari reports a trackpad pinch as a gesture of its own
    let k0 = 0
    type GestureEvent = Event & { scale: number; clientX: number; clientY: number }
    const gStart = (e: Event) => {
      e.preventDefault()
      k0 = viewRef.current.k
    }
    const gChange = (e: Event) => {
      e.preventDefault()
      const ge = e as GestureEvent
      // fingers on a touch screen are followed as pointers: this is for the trackpad only
      if (ptrs.current.touches().length || !k0) return
      const { x, y } = at(ge)
      zoomAt(x, y, k0 * ge.scale)
    }
    const gone = (e: PointerEvent) => {
      if (!ptrs.current.has(e.pointerId)) return
      ptrs.current.up(e.pointerId)
      settleRef.current(e.pointerId, e.type === 'pointerup')
    }
    const reset = () => {
      ptrs.current.clear()
      settleRef.current()
    }
    const hidden = () => {
      if (document.hidden) reset()
    }
    const touches = (e: TouchEvent) => {
      // a touch event always lists every finger on the screen: more on the books than that were never seen to lift
      if (ptrs.current.reconcileTouches(e.touches.length)) settleRef.current(undefined, e.type !== 'touchcancel')
    }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('gesturestart', gStart, { passive: false })
    el.addEventListener('gesturechange', gChange, { passive: false })
    window.addEventListener('pointerup', gone)
    window.addEventListener('pointercancel', gone)
    window.addEventListener('blur', reset)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('touchstart', touches, { passive: true })
    window.addEventListener('touchend', touches, { passive: true })
    window.addEventListener('touchcancel', touches, { passive: true })
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('gesturestart', gStart)
      el.removeEventListener('gesturechange', gChange)
      window.removeEventListener('pointerup', gone)
      window.removeEventListener('pointercancel', gone)
      window.removeEventListener('blur', reset)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('touchstart', touches)
      window.removeEventListener('touchend', touches)
      window.removeEventListener('touchcancel', touches)
    }
  }, [zoomTo, slide])

  const zoomBy = (f: number) => setView((vw) => ({ ...vw, k: clampK(vw.k * f) }))

  // ── Derived drawing data ──
  const k = view.k
  const px = (n: number) => n / k
  const sym = symSize(k)
  const sel = ui.selection
  const hiddenCircuit = (id?: ID) => !!id && (ui.solo ? ui.solo !== id : !!ui.hidden[id])
  const colors = useMemo(() => new Map(p.circuits.map((c) => [c.id, c.color])), [p.circuits])
  // the job's own switches being worked: what is on, and what is dead
  const working = useMemo(() => (ui.operate ? workingOf(p, ui.sw, ui.off) : undefined), [p, ui.operate, ui.sw, ui.off])
  const switchedOn = useMemo(() => new Set(ui.operate ? p.switching.filter((g) => setIsOn(g, ui.sw)).flatMap((g) => g.switches) : []), [p.switching, ui.operate, ui.sw])
  const workOf = (pt: Point) => {
    if (!working) return undefined
    if (isSwitch(pt.kind)) return switchedOn.has(pt.id) ? 'pressed' : 'press'
    if (working.lit.has(pt.id) || working.spin.has(pt.id)) return 'on'
    return pt.circuitId && working.dead.has(pt.circuitId) ? 'dead' : 'off'
  }
  const circuitColor = (id?: ID) => (id && colors.get(id)) || '#9aa7b8'
  const levelIds = new Set([level.id])
  const selRoad: Road | undefined = sel?.t === 'road' ? roads.find((r) => r.id === sel.id) : undefined
  const selGround: Ground | undefined = sel?.t === 'ground' ? gardens.find((r) => r.id === sel.id) : undefined
  /** Out of doors the garden can be tapped; indoors it is only there to be seen. */
  const gardenLive = (onGrounds || siteMode) && !voidView
  const extra = useMemo(() => {
    const out: { b: Building; points: Point[]; boards: Board[] }[] = []
    if (building.grounds) {
      // from outside, every building's boards can be seen and cabled to
      for (const b of p.buildings) {
        if (b.grounds) continue
        const boards = p.boards.filter((x) => x.buildingId === b.id)
        if (boards.length) out.push({ b, points: [], boards })
      }
    } else if (grounds) {
      const points = p.points.filter((x) => x.buildingId === grounds.id)
      const boards = p.boards.filter((x) => x.buildingId === grounds.id)
      if (points.length || boards.length) out.push({ b: grounds, points, boards })
    }
    return out
  }, [p.buildings, p.points, p.boards, building.grounds, grounds])

  // The runs at an accessory are set side by side — wide enough apart to tell them from one another at this zoom.
  const spread = k > 160 ? 0.06 : k > 110 ? 0.09 : k > 75 ? 0.13 : k > 50 ? 0.19 : 0.27
  const drawnBefore = useRef(new Map<ID, { of: unknown[]; look: unknown[]; drawn: DrawnCable }>())
  /** What is wired to what, and what each thing is: with no change in that, a cable has the cores it had. */
  const wired = useMemo(() => p.points.map((x) => `${x.id}${x.kind}${x.circuitId}`).join() + p.cables.map((c) => `${c.id}${c.a.id}${c.b.id}${c.role}${c.circuitId}`).join(), [p.points, p.cables])
  const cables = useMemo(() => {
    if (!ui.layers.cables) return []
    const out: DrawnCable[] = []
    const band = voidView ? voidBand(building, level, voidView) : undefined
    const circuits = new Map(p.circuits.map((q) => [q.id, q]))
    const nodes = new Map<string, Point | Board>()
    for (const q of p.points) nodes.set(`p${q.id}`, q)
    for (const q of p.boards) nodes.set(`b${q.id}`, q)
    const origin = new Map(p.buildings.map((q) => [q.id, q.origin]))
    const before = drawnBefore.current
    const after: typeof before = new Map()
    drawnBefore.current = after
    for (const c of p.cables) {
      const circuit = circuits.get(c.circuitId)
      const a = nodes.get(c.a.t + c.a.id)
      const b = nodes.get(c.b.t + c.b.id)
      if (!a || !b || !circuit) continue
      // one that only crosses this storey on its way between two others is on its plan too
      if (!siteMode && a.levelId !== level.id && b.levelId !== level.id && !c.legs?.some((l) => l?.levelId === level.id)) continue
      const of = [c, a, b, circuit, origin.get(a.buildingId), origin.get(b.buildingId), level.id, siteMode, spread, voidView, hints, p.away]
      const was = before.get(c.id)
      if (reshaping && was && was.of.every((x, i) => x === of[i])) {
        after.set(c.id, was)
        out.push(was.drawn)
        continue
      }
      const r = routeOf(p, c, circuit, spread)
      // nothing that shows has changed: it is drawn as it was
      const look = [r, c, circuit, wired, p.switching, level.id, siteMode, voidView, band?.[0], band?.[1], hints, p.away]
      if (was && was.look.every((x, i) => x === look[i])) {
        after.set(c.id, { of, look, drawn: was.drawn })
        out.push(was.drawn)
        continue
      }
      // collapse vertical runs (identical plan position)
      const pts: Vec2[] = []
      for (const q of r.path) {
        const s = v(q.x, q.z)
        if (!pts.length || dist(pts[pts.length - 1], s) > 0.005) pts.push(s)
      }
      if (pts.length < 2) continue
      // half way along, for a tag
      let total = 0
      for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i])
      let run = total / 2
      let mid = pts[0]
      for (let i = 1; i < pts.length; i++) {
        const L = dist(pts[i - 1], pts[i])
        if (run <= L) {
          mid = L > 0 ? v(pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * run) / L, pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * run) / L) : pts[i]
          break
        }
        run -= L
      }
      const said = hints ? routeIssues(p, c.id, r.issues) : []
      const issue = said.some((i) => i.level === 'fail') ? 'fail' : said.some((i) => i.level === 'warn') ? 'warn' : undefined
      // looking at a ceiling or under a floor: the parts of the run that are in that space, and where it comes into it
      let dIn = ''
      const risers: { at: Vec2; up: boolean }[] = []
      if (band) {
        const inBand = (y: number) => y >= band[0] && y <= band[1]
        let open = false
        for (let i = 1; i < r.path.length; i++) {
          const a = r.path[i - 1]
          const b = r.path[i]
          const within = inBand(a.y) && inBand(b.y)
          if (within && Math.hypot(b.x - a.x, b.z - a.z) > 0.004) {
            dIn += `${open ? 'L' : `M${a.x.toFixed(3)} ${a.z.toFixed(3)} L`}${b.x.toFixed(3)} ${b.z.toFixed(3)} `
            open = true
          } else open = false
          // one end in the space and the other out of it: this is where the run comes up into it, or drops out
          if (inBand(a.y) !== inBand(b.y)) {
            const inn = inBand(a.y) ? a : b
            const far = inBand(a.y) ? b : a
            risers.push({ at: v(inn.x, inn.z), up: far.y > band[1] })
          }
        }
      }
      const made = cableMakeup(p, c)
      // what it says beside it: only what is not the ordinary twin and earth of its circuit
      const tag = [c.spec?.name || (made.cores !== 2 ? made.short : ''), ownSize(circuit, c) ? `${CABLE_TYPE[cableSize(circuit, c).type].short} ${cableSize(circuit, c).csa}` : ''].filter(Boolean).join(' · ')
      const drawn: DrawnCable = { id: c.id, d: 'M' + pts.map((q) => `${q.x.toFixed(3)} ${q.y.toFixed(3)}`).join(' L'), dIn, risers, color: circuit.color, role: c.role, cores: made.cores, tag, circuitId: circuit.id, issue, mid }
      after.set(c.id, { of, look, drawn })
      out.push(drawn)
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.cables, p.points, p.boards, p.circuits, p.buildings, level.id, ui.layers.cables, siteMode, spread, voidView, hints, reshaping])

  // Runs left part-way: each drawn to where it was left, with its loose end marked.
  const tails = useMemo(() => {
    const band = voidView ? voidBand(building, level, voidView) : undefined
    return (p.tails ?? []).flatMap((t) => {
      const it = t.from.t === 'b' ? p.boards.find((q) => q.id === t.from.id) : p.points.find((q) => q.id === t.from.id)
      const path = tailPath(p, t)
      if (!it || path.length < 1) return []
      // shown on the storey it starts on, and on any it has been taken to
      const here = siteMode || it.levelId === level.id || t.end?.levelId === level.id || t.pts.some((q) => q.leg?.levelId === level.id)
      if (!here) return []
      const last = path[path.length - 1]
      return [{ t, d: 'M' + path.map((q) => `${q.x.toFixed(3)} ${q.z.toFixed(3)}`).join(' L'), end: v(last.x, last.z), inView: !band || (last.y >= band[0] && last.y <= band[1]), where: t.end?.in ?? 'ceiling' }]
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.tails, p.points, p.boards, p.buildings, level.id, siteMode, voidView])

  // The letter each light and switch goes by, and what is tied to whatever is selected.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const letters = useMemo(() => switchLetters(p), [p.switching, p.points])
  const tied = useMemo(() => {
    const groups = ui.pickGroup ? (p.switching ?? []).filter((g) => g.id === ui.pickGroup) : sel?.t === 'point' ? [...groupsOfSwitch(p, sel.id), ...[groupOfLight(p, sel.id), groupOfFan(p, sel.id)].filter((g) => !!g)] : []
    const ids = new Set<ID>()
    const arcs: { a: Vec2; b: Vec2; key: string }[] = []
    const at = (id: ID) => {
      const pt = p.points.find((x) => x.id === id)
      return pt && pt.levelId === level.id && pt.buildingId === building.id ? v(pt.x, pt.y) : undefined
    }
    for (const g of new Set(groups)) {
      for (const id of [...worked(g), ...g.switches]) ids.add(id)
      for (const s of g.switches) {
        const a = at(s)
        if (!a) continue
        for (const l of worked(g)) {
          const b = at(l)
          if (b) arcs.push({ a, b, key: `${g.id}:${s}:${l}` })
        }
      }
    }
    return { ids, arcs }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.switching, p.points, sel, ui.pickGroup, level.id, building.id])

  const selCable = sel?.t === 'cable' && ui.tool === 'select' ? p.cables.find((c) => c.id === sel.id) : undefined
  // looking at a ceiling or under a floor always shows the joists of that space
  const joistSide = voidView ?? ui.joistSide
  const joistLevel = joistSide === 'ceiling' ? levelAbove(building, level) : level

  const selRoom = sel?.t === 'room' ? level.rooms.find((r) => r.id === sel.id) : undefined
  const bT = (b: Building) => `translate(${b.origin.x} ${b.origin.y}) rotate(${b.rotation})`
  const gridStep = k > 45 ? 0.5 : k > 14 ? 1 : k > 4 ? 5 : k > 1 ? 25 : 100
  const chainNode = ui.tool === 'point' && !ui.autoWire && ui.activeCircuitId ? ui.chainFrom ?? chainTail(p, ui.activeCircuitId) : undefined
  const isChain = (n: NodeRef) => !!chainNode && sameNode(chainNode, n)
  const isConn = (n: NodeRef) => !!cd && ui.tool === 'connect' && sameNode(cd.from, n)
  const hl = new Set(ui.highlightCables)

  const drawRooms = (lv: Level, active: boolean, ghost = false) => (
    <g opacity={ghost ? 0.4 : active ? 1 : 0.45}>
      {lv.rooms.map((r) => {
        const pts = r.poly.map((q) => `${q.x},${q.y}`).join(' ')
        const isSel = active && ((sel?.t === 'room' && sel.id === r.id) || ui.labelRoom === r.id)
        const tgt = active && ui.target?.t === 'room' && ui.target.id === r.id
        return (
          <polygon
            key={r.id}
            data-hit={active && !ghost ? `room:${r.id}` : undefined}
            points={pts}
            fill={ghost ? 'none' : ROOM_TYPE[r.type]?.color ?? '#bbb'}
            fillOpacity={ghost ? 0 : isSel ? 0.42 : r.open || r.source === 'zone' ? 0.16 : 0.24}
            stroke={ghost ? 'var(--faint)' : isSel || tgt ? 'var(--accent)' : r.open || r.source === 'zone' ? 'var(--faint)' : 'none'}
            strokeWidth={isSel || tgt ? 2.5 : 1}
            strokeDasharray={ghost || r.open || r.source === 'zone' ? '5 4' : undefined}
            vectorEffect="non-scaling-stroke"
          />
        )
      })}
    </g>
  )

  /** While the switches are being worked the rooms are in the dark, but for the light of the lamps that are on — which stays inside its room. */
  const drawGlow = (lv: Level) => {
    const rooms = enclosedRooms(lv)
    const lamps = p.points.filter((x) => x.levelId === lv.id && working!.lit.has(x.id))
    const inside = (x: Point) => {
      const wall = pointKind(x.kind).mount === 'wall'
      const at = wall ? { x: x.x + Math.cos(x.angle) * 0.3, y: x.y + Math.sin(x.angle) * 0.3 } : x
      return rooms.find((r) => pointInPoly(at, r.poly))
    }
    const by = new Map<string, Point[]>()
    const out: Point[] = []
    for (const x of lamps) {
      const r = inside(x)
      if (!r) out.push(x)
      else if (by.has(r.id)) by.get(r.id)!.push(x)
      else by.set(r.id, [x])
    }
    return (
      <g pointerEvents="none">
        {rooms.map((r) => {
          const pts = r.poly.map((q) => `${q.x},${q.y}`).join(' ')
          const on = by.get(r.id)
          return (
            <g key={r.id}>
              <polygon points={pts} className={on ? 'op-room lit' : 'op-room'} />
              {on && (
                <>
                  <clipPath id={`op-${r.id}`}>
                    <polygon points={pts} />
                  </clipPath>
                  <g clipPath={`url(#op-${r.id})`}>
                    {on.map((x) => (
                      <circle key={x.id} cx={x.x} cy={x.y} r={pointKind(x.kind).mount === 'wall' ? 2 : 2.8} fill="url(#op-glow)" opacity={on.length > 4 ? 0.6 : 1} />
                    ))}
                  </g>
                </>
              )}
            </g>
          )
        })}
        {out.map((x) => (
          <circle key={x.id} cx={x.x + (pointKind(x.kind).mount === 'wall' ? Math.cos(x.angle) * 0.6 : 0)} cy={x.y + (pointKind(x.kind).mount === 'wall' ? Math.sin(x.angle) * 0.6 : 0)} r={2.4} fill="url(#op-glow)" />
        ))}
      </g>
    )
  }

  const drawWalls = (ws: WallSeg[], lv: Level) => (
    <g>
      {ws.map((w, i) => (
        <line key={i} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="var(--plan-wall)" strokeWidth={Math.max(w.thickness, px(2))} strokeLinecap="square" />
      ))}
      {lv === level &&
        ui.tool === 'select' &&
        (lv.walls ?? []).map((w) => (
          <line key={w.id} data-hit={`wall:${w.id}`} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="transparent" strokeWidth={Math.max(0.3, px(16))} strokeLinecap="butt" style={{ cursor: 'pointer' }} />
        ))}
      {lv.openings.map((o) => {
        const isSel = sel?.t === 'opening' && sel.id === o.id
        const hw = o.width / 2
        const t = Math.max(0.26, px(4), throughWall(ws, o) + 0.01)
        return (
          <g key={o.id} transform={`translate(${o.x} ${o.y}) rotate(${deg(o.angle)})`} data-hit={`opening:${o.id}`} style={{ cursor: 'pointer' }}>
            <rect x={-hw} y={-t / 2} width={o.width} height={t} fill="var(--plan-bg)" />
            {o.kind === 'window' && (
              <>
                <rect x={-hw} y={-t / 2} width={o.width} height={t} fill="var(--blue-soft)" stroke={isSel ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <line x1={-hw} y1={0} x2={hw} y2={0} stroke={isSel ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              </>
            )}
            {o.kind === 'door' && (
              <g transform={o.hinge || o.swing ? `scale(${o.hinge ? -1 : 1} ${o.swing ? -1 : 1})` : undefined}>
                <path d={`M ${-hw} 0 L ${-hw} ${o.width} A ${o.width} ${o.width} 0 0 0 ${hw} 0`} fill="none" stroke={isSel ? 'var(--accent)' : 'var(--muted)'} strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
                <line x1={-hw} y1={0} x2={-hw} y2={o.width} stroke={isSel ? 'var(--accent)' : 'var(--plan-wall)'} strokeWidth={2} vectorEffect="non-scaling-stroke" />
              </g>
            )}
            {o.kind === 'gap' && <line x1={-hw} y1={0} x2={hw} y2={0} stroke={isSel ? 'var(--accent)' : 'var(--faint)'} strokeWidth={1.2} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
            <rect x={-hw} y={-px(12)} width={o.width} height={px(24)} fill="transparent" />
          </g>
        )
      })}
    </g>
  )

  /** Plan symbol for a staircase: every step, landing and winder, a line of travel with its arrow, and UP or DN. */
  const drawStair = (st: Stair, lv: Level, down = false) => {
    const isSel = !down && sel?.t === 'stair' && sel.id === st.id
    const tgt = !down && ui.target?.t === 'stair' && ui.target.id === st.id
    const lay = stairLayout(st, stairCount(st, stairRise(building, lv, st)))
    const line = isSel || tgt ? 'var(--accent)' : 'var(--muted)'
    const pts = (poly: Vec2[]) => poly.map((q) => `${q.x},${q.y}`).join(' ')
    // start the line of travel a little way onto the bottom step
    const path = [...lay.path]
    if (path.length > 1) path[0] = add(path[0], mul(norm(sub(path[1], path[0])), Math.min(0.12, dist(path[0], path[1]) / 3)))
    if (down) path.reverse()
    const tip = path[path.length - 1]
    const from = path[path.length - 2] ?? tip
    const ad = norm(sub(tip, from))
    const an = v(-ad.y, ad.x)
    const ah = Math.min(0.2, st.width * 0.28)
    const head = [tip, add(sub(tip, mul(ad, ah)), mul(an, ah * 0.5)), sub(sub(tip, mul(ad, ah)), mul(an, ah * 0.5))]
    const start = path[0]
    return (
      <g key={(down ? 'dn' : 'up') + st.id} opacity={down ? 0.75 : 1}>
        <g data-hit={down ? undefined : `stair:${st.id}`} style={{ cursor: down ? undefined : 'pointer' }}>
          <polygon points={pts(lay.outline)} fill="var(--plan-bg)" fillOpacity={down ? 0.5 : 0.92} stroke="none" />
          {lay.treads.map((t, i) => (
            <polygon
              key={i}
              points={pts(t.poly)}
              fill={t.kind === 'landing' && !down ? 'var(--accent-soft)' : 'none'}
              fillOpacity={0.5}
              stroke="var(--faint)"
              strokeWidth={1}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polygon
            points={pts(lay.outline)}
            fill="none"
            stroke={line}
            strokeWidth={isSel || tgt ? 2.5 : 1.4}
            strokeDasharray={down ? '5 4' : undefined}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <polyline points={pts(path)} fill="none" stroke={line} strokeWidth={1.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <polygon points={pts(head)} fill={line} />
          <circle cx={start.x} cy={start.y} r={Math.min(0.05, st.width * 0.08)} fill={line} />
        </g>
        {/* step numbers while it is being edited, so "one step, then the turn" can be checked at a glance */}
        {isSel &&
          st.going * k > 9 &&
          lay.treads.map((t, i) => {
            const c = centroid(t.poly)
            return (
              <text key={i} x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central" fontSize={px(9)} className="plan-dim" pointerEvents="none" style={{ fill: 'var(--muted)' }}>
                {t.kind === 'landing' && t.i === lay.treads[i - 1]?.i ? '' : t.i}
              </text>
            )
          })}
        {k > 22 && (
          <text x={start.x} y={start.y} dy={-px(6)} textAnchor="middle" fontSize={px(9.5)} className="plan-dim" pointerEvents="none">
            {down ? 'DN' : 'UP'}
          </text>
        )}
      </g>
    )
  }

  const selWall = sel?.t === 'wall' ? (level.walls ?? []).find((w) => w.id === sel.id) : undefined
  const chainEnd = ui.tool === 'wall' ? poly[poly.length - 1] : undefined
  /** Slides the drawing, if it has to be, for a place on the site to be clear of whatever lies over it. */
  const bringClear = (q: Vec2 | undefined, forNow = false) => {
    const svg = svgRef.current
    if (!q || !svg || gesture.current) return
    const box = svg.getBoundingClientRect()
    const vw = viewRef.current
    const at = { x: (q.x - vw.cx) * vw.k + box.width / 2, y: (q.y - vw.cy) * vw.k + box.height / 2 }
    const to = clearPlace(at, box.width, box.height, whatIsOver(svg))
    if (!to) return
    const nv = shifted(vw, at, to)
    if (forNow) madeRoom.current = { from: madeRoom.current?.to === vw ? madeRoom.current.from : vw, to: nv }
    glide(glideRef, vw, nv, slide, landView)
  }
  // The bar that comes up when a drawing is begun must not lie over the corner that began it, which is the one to come
  // back to. Nor is a wall whose length was typed to end where it cannot be seen.
  const newest = chainEnd ?? (ui.tool === 'poly' ? poly[poly.length - 1] : undefined)
  const lastDown = newest ? toSite(building, newest) : ui.tool === 'road' || ui.tool === 'ground' ? roadPts[roadPts.length - 1] : cd?.pts.length ? tipOf() : undefined
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => bringClear(lastDown), [lastDown?.x, lastDown?.y])
  // nor do the details of something that has been picked lie over the thing itself
  const pickedId = sel && 'id' in sel ? `${sel.t}:${sel.id}` : ''
  useEffect(() => {
    if (!pickedId || !sel) {
      const was = madeRoom.current
      madeRoom.current = null
      if (was && viewRef.current === was.to && !gesture.current) glide(glideRef, was.to, was.from, slide, landView)
      return
    }
    return whenSettled(() => {
      const now = useStore.getState().project
      const id = pickedId.slice(sel.t.length + 1)
      const it = now && (sel.t === 'point' ? now.points : sel.t === 'board' ? now.boards : sel.t === 'asset' ? now.assets : sel.t === 'obs' ? now.observations : []).find((x) => x.id === id)
      if (it?.x !== undefined && it.y !== undefined && it.levelId === level.id) return bringClear(toSite(building, v(it.x, it.y)), true)
      const on = sel.t === 'opening' ? level.openings.find((x) => x.id === id) : sel.t === 'stair' ? (level.stairs ?? []).find((x) => x.id === id) : undefined
      if (on) return bringClear(toSite(building, v(on.x, on.y)), true)
      // a cable, a wall or a room is not in any one place: where it was tapped is the part being looked at
      const tap = tapped.current
      if (tap && performance.now() - tap.when < 700) bringClear(tap.at, true)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedId])
  const rubber = chainEnd && !draft && hover ? wallEnd(chainEnd, snap(hover, { anchors: [chainEnd] })) : undefined
  const lenTag = (a: Vec2, b: Vec2, color = 'var(--accent)') => {
    const L = dist(a, b)
    if (L * k < 30) return null
    const dir = norm(sub(b, a))
    return (
      <text x={(a.x + b.x) / 2 - dir.y * px(14)} y={(a.y + b.y) / 2 + dir.x * px(14)} textAnchor="middle" dominantBaseline="middle" fontSize={px(12.5)} className="plan-dim" style={{ fill: color }}>
        {L.toFixed(2)} m
      </text>
    )
  }

  /** The middle of each room, and how near the nearest item is to it. */
  const middles = useMemo(() => {
    const its = [...p.points, ...p.assets].filter((it) => it.levelId === level.id)
    return new Map(
      level.rooms.map((r) => {
        const c = centroid(r.poly)
        return [r.id, { c, near: its.reduce((m, it) => Math.min(m, Math.hypot(it.x - c.x, it.y - c.y)), Infinity) }]
      }),
    )
  }, [level, p.points, p.assets])
  const fontRoom = px(Math.max(10, Math.min(14, k * 0.22)))

  return (
    <div
      ref={ref}
      className={`canvas-fill ${voidView ? `plan-void ${voidView}` : ''}`}
      style={{ cursor: ui.pickWall ? 'pointer' : ui.tool === 'select' || ui.tool === 'site' ? 'default' : 'crosshair' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        ref={svgRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onLostPointerCapture={(e) => {
          // capture lost with the pointer still on the books: its "up" went somewhere else
          if (!ptrs.current.has(e.pointerId)) return
          ptrs.current.up(e.pointerId)
          settle(e.pointerId, true)
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <pattern id="grid-minor" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
            <path d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`} fill="none" stroke="var(--plan-grid)" strokeWidth={px(1)} />
          </pattern>
          <pattern id="grid-major" width={gridStep * 5} height={gridStep * 5} patternUnits="userSpaceOnUse">
            <rect width={gridStep * 5} height={gridStep * 5} fill="url(#grid-minor)" />
            <path d={`M ${gridStep * 5} 0 L 0 0 0 ${gridStep * 5}`} fill="none" stroke="var(--plan-grid-major)" strokeWidth={px(1)} />
          </pattern>
          {working && (
            <radialGradient id="op-glow">
              <stop offset="0" stopColor="#ffd257" stopOpacity={0.95} />
              <stop offset="0.35" stopColor="#ffcf57" stopOpacity={0.5} />
              <stop offset="1" stopColor="#ffcf57" stopOpacity={0} />
            </radialGradient>
          )}
          {/* joists at 400 mm centres, either way, and a stipple for a solid floor */}
          <pattern id="joists-x" width={0.4} height={0.4} patternUnits="userSpaceOnUse">
            <line x1={0} y1={0.2} x2={0.4} y2={0.2} stroke="var(--plan-joist)" strokeWidth={Math.max(0.047, px(1.2))} />
          </pattern>
          <pattern id="joists-y" width={0.4} height={0.4} patternUnits="userSpaceOnUse">
            <line x1={0.2} y1={0} x2={0.2} y2={0.4} stroke="var(--plan-joist)" strokeWidth={Math.max(0.047, px(1.2))} />
          </pattern>
          <GardenDefs />
          <pattern id="floor-solid" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
            <circle cx={0.12} cy={0.12} r={Math.max(0.02, px(0.9))} fill="var(--plan-joist)" />
            <circle cx={0.37} cy={0.37} r={Math.max(0.02, px(0.9))} fill="var(--plan-joist)" />
          </pattern>
        </defs>
        <g ref={sceneRef} transform={`translate(${size.w / 2 - view.cx * k} ${size.h / 2 - view.cy * k}) scale(${k})`} style={{ ['--px' as string]: 1 / k }}>
          <rect ref={gridRef} x={view.cx - size.w / k} y={view.cy - size.h / k} width={(size.w / k) * 2} height={(size.h / k) * 2} fill="url(#grid-major)" />

          {/* The garden, under everything else */}
          {!voidView && <GardenLayer list={gardens} selId={selGround?.id} hit={gardenLive && ui.tool !== 'ground' && ui.tool !== 'road'} px={px} k={k} labels={ui.layers.labels} dim={!gardenLive} />}

          {/* Roads, paths and yards */}
          {roads.length > 0 && (
            <g className="plan-roads">
              {roads.map((r) => {
                const area = r.kind === 'parking'
                const hitRoad = onGrounds || siteMode ? `road:${r.id}` : undefined
                const isSel = sel?.t === 'road' && sel.id === r.id
                const d = r.pts.map((q, i) => `${i ? 'L' : 'M'} ${q.x} ${q.y}`).join(' ') + (area ? ' Z' : '')
                const mid = area ? centroid(r.pts) : r.pts.length > 1 ? lerp(r.pts[Math.floor((r.pts.length - 1) / 2)], r.pts[Math.floor((r.pts.length - 1) / 2) + 1], 0.5) : r.pts[0]
                return (
                  <g key={r.id} data-hit={hitRoad} style={hitRoad ? { cursor: 'pointer' } : { pointerEvents: 'none' }}>
                    {area ? (
                      <path d={d} className={`plan-road yard ${isSel ? 'sel' : ''}`} strokeWidth={px(isSel ? 2.5 : 1.2)} />
                    ) : (
                      <>
                        {isSel && <path d={d} fill="none" stroke="var(--accent)" strokeWidth={r.width + px(6)} strokeLinejoin="round" strokeLinecap="butt" opacity={0.7} />}
                        <path d={d} fill="none" className={`plan-road ${r.kind}`} strokeWidth={Math.max(r.width, px(3))} strokeLinejoin="round" strokeLinecap="butt" />
                        {r.kind === 'road' && r.width * k > 14 && <path d={d} fill="none" className="plan-road-mark" strokeWidth={px(1.4)} strokeDasharray={`${2} ${3}`} />}
                      </>
                    )}
                    {ui.layers.labels && mid && (
                      <text x={mid.x} y={mid.y + px(4)} textAnchor="middle" fontSize={px(11)} className="plan-road-label">
                        {r.width * k > 60 || area ? r.name : (r.code ?? r.name)}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          )}

          {/* Other buildings for context */}
          {p.buildings
            .filter((b) => b.id !== building.id)
            .map((b) => (
              <g key={b.id} transform={bT(b)} data-hit={siteMode ? `building:${b.id}` : `other:${b.id}`} style={{ cursor: 'pointer' }}>
                {drawRooms(b.levels[0], false)}
                <g opacity={0.45}>{drawWalls(levelWalls(b.levels[0]), { ...b.levels[0], openings: [] })}</g>
                {(() => {
                  const pts = levelPoints(b.levels[0], b)
                  if (!pts.length) return null
                  const bb = bbox(pts)
                  return (
                    <text x={(bb.minX + bb.maxX) / 2} y={bb.minY - px(8)} textAnchor="middle" fontSize={px(12)} className="plan-room-sub" style={{ fontWeight: 700 }}>
                      {b.name}
                    </text>
                  )
                })()}
              </g>
            ))}

          {/* Active building */}
          <g transform={bT(building)} data-hit={siteMode ? `building:${building.id}` : undefined}>
            {drawing && !drawing.hidden && !siteMode && !voidView && <Drawing u={drawing} />}
            {below && !siteMode && drawRooms(below, false, true)}
            {drawRooms(level, true)}
            {working && !siteMode && drawGlow(level)}
            {/* an attic: where the slopes of the roof meet, and how far out there is headroom */}
            {attic && (
              <g pointerEvents="none">
                {attic.ridges.map(([a, b], i) => (
                  <line key={`r${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="plan-ridge" vectorEffect="non-scaling-stroke" />
                ))}
                {attic.head.map(([a, b], i) => (
                  <line key={`h${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="plan-headroom" vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            )}
            {/* windows in the slopes, and dormers */}
            {(level.roofWindows ?? []).map((w) => {
              const h = roofForm(building)?.holes.find((x) => x.id === w.id)
              const on = sel?.t === 'roofwin' && sel.id === w.id
              const line = on ? 'var(--accent)' : 'var(--blue)'
              // the roof has been changed since, and there is nowhere for it now
              if (!h)
                return (
                  <rect key={w.id} data-hit={`roofwin:${w.id}`} x={w.x - w.width / 2} y={w.y - 0.3} width={w.width} height={0.6} fill="transparent" stroke={on ? 'var(--accent)' : 'var(--warn)'} strokeDasharray="4 4" strokeWidth={1.5} vectorEffect="non-scaling-stroke">
                    <title>There is no room in the roof for this now</title>
                  </rect>
                )
              const [a, b] = h.foot
              const mid = centroid(h.foot)
              return (
                <g key={w.id} data-hit={`roofwin:${w.id}`} style={{ cursor: 'pointer' }}>
                  <polygon points={h.foot.map((q) => `${q.x},${q.y}`).join(' ')} fill={w.kind === 'dormer' ? 'var(--panel-2)' : 'var(--blue-soft)'} fillOpacity={w.kind === 'dormer' ? 0.7 : 1} stroke={on ? 'var(--accent)' : w.kind === 'dormer' ? 'var(--plan-wall)' : line} strokeWidth={on ? 2 : 1.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  {w.kind === 'dormer' ? (
                    <>
                      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={line} strokeWidth={4} vectorEffect="non-scaling-stroke" />
                      {h.ridge > h.eaves + 0.01 && <line x1={h.at.x} y1={h.at.y} x2={h.foot[3].x} y2={h.foot[3].y} className="plan-ridge" vectorEffect="non-scaling-stroke" />}
                    </>
                  ) : (
                    <line x1={(h.foot[0].x + h.foot[3].x) / 2} y1={(h.foot[0].y + h.foot[3].y) / 2} x2={(h.foot[1].x + h.foot[2].x) / 2} y2={(h.foot[1].y + h.foot[2].y) / 2} stroke={line} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
                  )}
                  {/* never less than a fingertip across */}
                  <circle cx={mid.x} cy={mid.y} r={px(14)} fill="transparent" />
                  {w.kind === 'dormer' && k > 34 && ui.layers.labels && (
                    <text x={mid.x} y={mid.y} textAnchor="middle" fontSize={px(9.5)} className="plan-headroom-tag" pointerEvents="none">
                      Dormer
                    </text>
                  )}
                </g>
              )
            })}
            {(ui.layers.structure || voidView) &&
              !siteMode &&
              (() => {
                // under this floor: its own joists. Over this ceiling: those of the floor above, or the ceiling joists under a roof.
                const lv = joistLevel ?? level
                const solid = joistLevel ? floorType(building, lv) === 'solid' : false
                return (
                  <g pointerEvents="none" opacity={0.75}>
                    {enclosedRooms(lv).map((r) => {
                      const dir = joistLevel ? roomJoists(lv, r) : ceilingJoists(level)
                      return <polygon key={r.id} points={r.poly.map((q) => `${q.x},${q.y}`).join(' ')} fill={`url(#${solid ? 'floor-solid' : `joists-${dir}`})`} />
                    })}
                  </g>
                )
              })()}
            {!siteMode && below && (below.stairs ?? []).map((st) => drawStair(st, below, true))}
            {drawWalls(walls, level)}
            {attic &&
              headTags(attic.head, px(84), px(11), roofForm(building)?.holes.filter((h) => level.roofWindows?.some((w) => w.id === h.id)).map((h) => h.foot)).map(({ at: q, up }, i) => (
                <text key={`ht${i}`} transform={`translate(${q.x} ${q.y})${up ? ' rotate(-90)' : ''}`} textAnchor="middle" fontSize={px(9.5)} className="plan-headroom-tag" pointerEvents="none">
                  1.5 m headroom
                </text>
              ))}
            {(level.stairs ?? []).map((st) => drawStair(st, level))}
            {ui.layers.labels &&
              level.rooms.map((r) => {
                const c0 = middles.get(r.id)?.c ?? centroid(r.poly)
                // A ceiling light usually sits dead centre: lift the name clear of it.
                const crowded = (middles.get(r.id)?.near ?? Infinity) < Math.max(0.45, fontRoom * 1.6)
                const c = crowded ? { x: c0.x, y: c0.y - Math.max(0.55, fontRoom * 2.7) } : c0
                return (
                  <g key={r.id}>
                    <text x={c.x} y={c.y} textAnchor="middle" fontSize={fontRoom} className="plan-room-label">
                      {r.name}
                    </text>
                    {k > 26 && (
                      <text x={c.x} y={c.y + fontRoom * 1.25} textAnchor="middle" fontSize={fontRoom * 0.8} className="plan-room-sub">
                        {floorArea(level, r).toFixed(1)} m²
                      </text>
                    )}
                  </g>
                )
              })}
            {siteMode && sel?.t === 'building' && sel.id === building.id && (() => {
              const pts = levelPoints(level, building)
              if (!pts.length) return null
              const bb = bbox(pts)
              return <rect x={bb.minX - 0.4} y={bb.minY - 0.4} width={bb.maxX - bb.minX + 0.8} height={bb.maxY - bb.minY + 0.8} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" rx={0.2} />
            })()}
          </g>

          {/* Cables (site coordinates) */}
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            {cables.map((c) => (hiddenCircuit(c.circuitId) ? null : <CableLine key={c.id} c={c} k={k} selected={sel?.t === 'cable' && sel.id === c.id} lit={!working && hl.has(c.id)} inVoid={!!voidView} work={working?.hot.has(c.id) ? 'hot' : working?.dead.has(c.circuitId) ? 'dead' : undefined} />))}
            {/* where each run comes into the space being looked at: up a wall from the room, or down from the storey above */}
            {voidView &&
              cables.map((c) =>
                hiddenCircuit(c.circuitId)
                  ? null
                  : c.risers.map((r, i) => (
                      <g key={`${c.id}:${i}`} transform={`translate(${r.at.x} ${r.at.y})`} pointerEvents="none">
                        <circle r={px(5.5)} fill={r.up ? 'var(--plan-bg)' : c.color} stroke={r.up ? c.color : 'var(--plan-bg)'} strokeWidth={r.up ? 2.2 : 1.5} vectorEffect="non-scaling-stroke" />
                        {!r.up && <circle r={px(1.8)} fill="var(--plan-bg)" />}
                      </g>
                    )),
              )}
            {/* runs left part-way, each with its loose end to pick up again */}
            {tails.map(({ t, d, end, inView, where }) => {
              const isSel = sel?.t === 'tail' && sel.id === t.id
              const mine = cd?.tailId === t.id
              if (mine) return null
              return (
                <g key={t.id}>
                  <path d={d} className="plan-tail" vectorEffect="non-scaling-stroke" opacity={inView ? 1 : 0.55} pointerEvents="none" />
                  <g data-hit={`tail:${t.id}`} transform={`translate(${end.x} ${end.y})`} style={{ cursor: 'pointer' }} opacity={inView ? 1 : 0.6}>
                    <circle r={px(isSel ? 10 : 8)} className={`plan-tail-end ${isSel ? 'sel' : ''}`} vectorEffect="non-scaling-stroke" />
                    <circle r={px(2.6)} className="plan-tail-dot" />
                    <circle r={px(17)} fill="transparent" />
                    {k > 34 && (
                      <text x={px(13)} y={px(4)} fontSize={px(10.5)} className="plan-pt-label" style={{ textAnchor: 'start' }}>
                        Loose end · {where === 'ceiling' ? 'in the ceiling' : where === 'floor' ? 'under the floor' : `${Math.round((t.end?.h ?? 0.45) * 1000)} mm up the wall`}
                      </text>
                    )}
                  </g>
                </g>
              )
            })}
          </g>

          {/* What belongs to another building but matters here: the columns and pillars outside, or — from outside — each building's boards */}
          {extra.map((x) => (
            <g key={x.b.id} transform={bT(x.b)} opacity={0.92}>
              {ui.layers.points &&
                x.points.map((pt) => {
                  const dim = hiddenCircuit(pt.circuitId)
                  const node: NodeRef = { t: 'p', id: pt.id }
                  return (
                    <g key={pt.id} data-hit={`point:${pt.id}`} transform={`translate(${pt.x} ${pt.y})`} style={{ cursor: 'pointer' }}>
                      {(isChain(node) || isConn(node)) && <circle r={sym * 1.9} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                      {working?.lit.has(pt.id) && <circle r={3} fill="url(#op-glow)" pointerEvents="none" />}
                      <g transform={`scale(${sym})`} opacity={workOf(pt) === 'dead' ? 0.35 : undefined}>
                        <PointSymbol kind={pt.kind} color={pt.circuitId ? circuitColor(pt.circuitId) : '#9aa7b8'} dim={dim} />
                      </g>
                      <circle r={px(15)} fill="transparent" />
                      {ui.layers.labels && k > 30 && pt.label && !dim && (
                        <text x={0} y={sym * 2.1} textAnchor="middle" fontSize={px(9.5)} className="plan-pt-label">
                          {pt.label}
                        </text>
                      )}
                    </g>
                  )
                })}
              {x.boards.map((b) => {
                const node: NodeRef = { t: 'b', id: b.id }
                const pillar = b.kind === 'feeder-pillar'
                const ox = pillar ? 0 : Math.cos(b.angle) * sym
                const oy = pillar ? 0 : Math.sin(b.angle) * sym
                return (
                  <g key={b.id} data-hit={`board:${b.id}`} transform={`translate(${b.x + ox} ${b.y + oy})`} style={{ cursor: 'pointer' }}>
                    {(isChain(node) || isConn(node)) && <circle r={sym * 2.1} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                    <g transform={`rotate(${pillar ? 0 : deg(b.angle) - 90}) scale(${sym})`}>
                      <BoardSymbol pillar={pillar} />
                    </g>
                    <circle r={px(16)} fill="transparent" />
                    {ui.layers.labels && k > 14 && (
                      <text x={0} y={sym * 2.2} textAnchor="middle" fontSize={px(10)} className="plan-pt-label" style={{ fontWeight: 800 }}>
                        {b.name}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          ))}

          {/* A road being drawn, and the corners of the one selected */}
          {ui.tool === 'road' && roadPts.length > 0 && (() => {
            const kind = ui.roadKind ?? 'road'
            const tip = hover ? snapV(toSite(building, hover), 0.25) : undefined
            const pts = tip ? [...roadPts, tip] : roadPts
            const d = pts.map((q, i) => `${i ? 'L' : 'M'} ${q.x} ${q.y}`).join(' ')
            return (
              <g pointerEvents="none">
                {kind === 'parking' ? (
                  <path d={`${d} Z`} className="plan-road yard" opacity={0.7} strokeWidth={px(1.5)} />
                ) : (
                  <path d={d} fill="none" className={`plan-road ${kind}`} opacity={0.7} strokeWidth={ROAD_KIND[kind].width} strokeLinejoin="round" />
                )}
                <path d={d} fill="none" stroke="var(--accent)" strokeWidth={px(2)} strokeDasharray={`${px(6)} ${px(4)}`} />
                {roadPts.map((q, i) => (
                  <circle key={i} cx={q.x} cy={q.y} r={px(5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={px(1.5)} />
                ))}
              </g>
            )
          })()}
          {ui.tool === 'ground' && roadPts.length > 0 && <GardenDraft kind={ui.groundKind ?? 'lawn'} pts={roadPts} tip={hover ? snapV(toSite(building, hover), 0.1) : undefined} px={px} />}
          {selGround && ui.tool === 'select' && gardenLive && <GardenHandles g={selGround} px={px} />}
          {selRoad && (ui.tool === 'select' || siteMode) && (
            <g>
              {selRoad.pts.map((q, i) => {
                const n = selRoad.pts[(i + 1) % selRoad.pts.length]
                const hasNext = selRoad.kind === 'parking' || i < selRoad.pts.length - 1
                return (
                  <g key={i}>
                    {hasNext && !siteMode && (
                      <g data-hit={`rm:${selRoad.id}:${i}`} style={{ cursor: 'copy' }}>
                        <circle cx={(q.x + n.x) / 2} cy={(q.y + n.y) / 2} r={px(14)} fill="transparent" />
                        <circle cx={(q.x + n.x) / 2} cy={(q.y + n.y) / 2} r={px(4.5)} fill="var(--plan-bg)" stroke="var(--accent)" strokeWidth={px(1.5)} />
                      </g>
                    )}
                    <g data-hit={`rv:${selRoad.id}:${i}`} style={{ cursor: 'move' }}>
                      <circle cx={q.x} cy={q.y} r={px(16)} fill="transparent" />
                      <circle cx={q.x} cy={q.y} r={px(6.5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={px(1.5)} />
                    </g>
                  </g>
                )
              })}
            </g>
          )}

          {/* Choosing a wall to look at: the one a tap would pick, and the side it would be seen from */}
          {ui.pickWall &&
            hover &&
            (() => {
              const w = faceAt(level, hover)
              if (!w) return null
              const f = frame(w)
              const m = v((f.a.x + f.b.x) / 2, (f.a.y + f.b.y) / 2)
              const eye = v(m.x + f.n.x * px(34), m.y + f.n.y * px(34))
              const tip = v(m.x + f.n.x * px(9), m.y + f.n.y * px(9))
              return (
                <g transform={bT(building)} pointerEvents="none">
                  <line x1={f.a.x} y1={f.a.y} x2={f.b.x} y2={f.b.y} stroke="var(--accent)" strokeWidth={6} strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity={0.85} />
                  <line x1={eye.x} y1={eye.y} x2={tip.x} y2={tip.y} stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  <circle cx={eye.x} cy={eye.y} r={px(6)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                </g>
              )
            })()}

          {/* Items of the active level */}
          <g transform={bT(building)}>
            {ui.layers.assets &&
              p.assets
                .filter((a) => levelIds.has(a.levelId) && !isLinked(a))
                .map((a) => {
                  const isSel = sel?.t === 'asset' && sel.id === a.id
                  const cat = ASSET_CATEGORY[a.category]
                  return (
                    <g key={a.id} data-hit={`asset:${a.id}`} transform={`translate(${a.x} ${a.y})`} style={{ cursor: 'pointer' }}>
                      <rect x={-a.w / 2} y={-a.d / 2} width={a.w} height={a.d} fill={cat.color} fillOpacity={0.18} stroke={cat.color} strokeWidth={1} vectorEffect="non-scaling-stroke" rx={0.03} />
                      <g transform={`scale(${sym * 0.95})`}>
                        <AssetSymbol color={cat.color} selected={isSel} letter={cat.label[0]} />
                      </g>
                      <circle r={px(15)} fill="transparent" />
                      {ui.layers.labels && k > 55 && (
                        <text x={0} y={sym * 1.9} textAnchor="middle" fontSize={px(10)} className="plan-pt-label">
                          {a.name}
                        </text>
                      )}
                    </g>
                  )
                })}
            {ui.layers.points &&
              p.points
                .filter((pt) => levelIds.has(pt.levelId))
                .map((pt) => {
                  const node: NodeRef = { t: 'p', id: pt.id }
                  const dim = hiddenCircuit(pt.circuitId)
                  return (
                    <PointItem
                      key={pt.id}
                      pt={pt}
                      k={k}
                      color={pt.circuitId ? circuitColor(pt.circuitId) : '#9aa7b8'}
                      dim={dim}
                      selected={sel?.t === 'point' && sel.id === pt.id}
                      from={isChain(node) || isConn(node)}
                      target={ui.target?.t === 'point' && ui.target.id === pt.id}
                      tied={tied.ids.has(pt.id)}
                      letter={ui.layers.switching && k > 24 && !dim ? letters.get(pt.id) : undefined}
                      labels={ui.layers.labels}
                      inVoid={!!voidView}
                      work={workOf(pt)}
                      spin={working?.spin.has(pt.id)}
                    />
                  )
                })}
            {p.boards
              .filter((b) => levelIds.has(b.levelId))
              .map((b) => {
                const node: NodeRef = { t: 'b', id: b.id }
                const isSel = sel?.t === 'board' && sel.id === b.id
                const pillar = b.kind === 'feeder-pillar'
                const ox = pillar ? 0 : Math.cos(b.angle) * sym * 1.0
                const oy = pillar ? 0 : Math.sin(b.angle) * sym * 1.0
                return (
                  <g key={b.id} data-hit={`board:${b.id}`} transform={`translate(${b.x + ox} ${b.y + oy})`} style={{ cursor: 'pointer' }}>
                    {(isSel || isChain(node) || isConn(node)) && <circle r={sym * 2.1} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                    <g transform={`rotate(${pillar ? 0 : deg(b.angle) - 90}) scale(${sym})`}>
                      <BoardSymbol selected={isSel} pillar={pillar} />
                    </g>
                    <circle r={px(16)} fill="transparent" />
                    {ui.layers.labels && k > 40 && (
                      <text x={0} y={sym * 2.2} textAnchor="middle" fontSize={px(10)} className="plan-pt-label" style={{ fontWeight: 800 }}>
                        {b.name}
                      </text>
                    )}
                  </g>
                )
              })}
            {(ui.tool === 'point' || ui.tool === 'board') &&
              hover &&
              (() => {
                // where the held item would land if the mouse were clicked now
                const board = ui.tool === 'board'
                const pillar = board && onGrounds
                const at = pillar ? { ...snapV(hover, 0.05), angle: 0 } : board ? wallPlace(hover, 1.6, 1.2) : placeFor(ui.placeKind, hover)
                const wallM = !pillar && (board || pointKind(ui.placeKind).mount === 'wall')
                const kd = ui.placeKind
                const rotates = board || kd.startsWith('socket') || kd === 'commando' || kd.includes('light') || kd === 'floodlight'
                return (
                  <g pointerEvents="none" opacity={0.6} transform={`translate(${at.x + (wallM ? Math.cos(at.angle) * sym * 1.05 : 0)} ${at.y + (wallM ? Math.sin(at.angle) * sym * 1.05 : 0)})`}>
                    <circle r={sym * 1.9} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                    <g transform={`rotate(${wallM && rotates ? deg(at.angle) - 90 : 0}) scale(${sym})`}>{board ? <BoardSymbol pillar={pillar} /> : <PointSymbol kind={kd} color="var(--accent)" />}</g>
                  </g>
                )
              })()}
            {ui.layers.obs &&
              p.observations
                .filter((o) => o.levelId && levelIds.has(o.levelId) && o.x !== undefined && !o.resolved)
                .map((o) => (
                  <g key={o.id} data-hit={`obs:${o.id}`} transform={`translate(${o.x} ${o.y}) scale(${sym * 1.15})`} style={{ cursor: 'pointer' }}>
                    <ObsSymbol code={o.code} selected={sel?.t === 'obs' && sel.id === o.id} />
                  </g>
                ))}

            {/* Selected room handles and dimensions */}
            {selRoom && ui.tool === 'select' && (
              <g>
                {selRoom.poly.map((a, i) => {
                  const b = selRoom.poly[(i + 1) % selRoom.poly.length]
                  const m = v((a.x + b.x) / 2, (a.y + b.y) / 2)
                  const dir = norm(sub(b, a))
                  const n = v(-dir.y, dir.x)
                  const c = centroid(selRoom.poly)
                  const outward = (m.x - c.x) * n.x + (m.y - c.y) * n.y > 0 ? 1 : -1
                  const L = dist(a, b)
                  return (
                    <g key={i}>
                      {ui.layers.dims && L * k > 44 && (
                        <text x={m.x + n.x * outward * px(16)} y={m.y + n.y * outward * px(16)} textAnchor="middle" dominantBaseline="middle" fontSize={px(11)} className="plan-dim">
                          {L.toFixed(2)}
                        </text>
                      )}
                      {selRoom.source !== 'walls' && (
                        <>
                          <rect
                            data-hit={`edge:${selRoom.id}:${i}`}
                            x={m.x - px(7)}
                            y={m.y - px(7)}
                            width={px(14)}
                            height={px(14)}
                            rx={px(3)}
                            fill="var(--plan-bg)"
                            stroke="var(--accent)"
                            strokeWidth={2}
                            vectorEffect="non-scaling-stroke"
                            style={{ cursor: 'move' }}
                          />
                          <circle data-hit={`edge:${selRoom.id}:${i}`} cx={m.x} cy={m.y} r={px(16)} fill="transparent" style={{ cursor: 'move' }} />
                        </>
                      )}
                    </g>
                  )
                })}
                {selRoom.source !== 'walls' &&
                  selRoom.poly.map((q, i) => (
                    <g key={`v${i}`}>
                      <circle cx={q.x} cy={q.y} r={px(6.5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                      <circle data-hit={`vertex:${selRoom.id}:${i}`} cx={q.x} cy={q.y} r={px(16)} fill="transparent" style={{ cursor: 'grab' }} />
                    </g>
                  ))}
              </g>
            )}

            {/* What works what: a line from each switch to each light it switches */}
            {tied.arcs.length > 0 && (
              <g pointerEvents="none" fill="none">
                {tied.arcs.map((arc) => {
                  const mx = (arc.a.x + arc.b.x) / 2
                  const my = (arc.a.y + arc.b.y) / 2
                  // bowed to one side, as on a lighting layout
                  const cx = mx - (arc.b.y - arc.a.y) * 0.16
                  const cy = my + (arc.b.x - arc.a.x) * 0.16
                  return <path key={arc.key} d={`M ${arc.a.x} ${arc.a.y} Q ${cx} ${cy} ${arc.b.x} ${arc.b.y}`} stroke="var(--tie)" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                })}
              </g>
            )}

            {/* Selected wall: its length and a handle on each end */}
            {selWall && ui.tool === 'select' && (
              <g>
                <line x1={selWall.a.x} y1={selWall.a.y} x2={selWall.b.x} y2={selWall.b.y} stroke="var(--accent)" strokeWidth={3} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                {ui.layers.dims && lenTag(selWall.a, selWall.b)}
                {(['a', 'b'] as const).map((end) => (
                  <g key={end}>
                    <circle cx={selWall[end].x} cy={selWall[end].y} r={px(6.5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    <circle data-hit={`wend:${selWall.id}:${end}`} cx={selWall[end].x} cy={selWall[end].y} r={px(16)} fill="transparent" style={{ cursor: 'grab' }} />
                  </g>
                ))}
              </g>
            )}

            {/* The two places the size of the drawing is set by */}
            {ui.tool === 'trace' && sizing && marks.length > 0 && (
              <g pointerEvents="none">
                {marks.length === 2 && <line x1={marks[0].x} y1={marks[0].y} x2={marks[1].x} y2={marks[1].y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
                {marks.map((q, i) => (
                  <g key={i} transform={`translate(${q.x} ${q.y}) scale(${px(1)})`} stroke="var(--accent)" strokeWidth={2} fill="none">
                    <circle r={13} fill="var(--accent-soft)" />
                    <path d="M -20 0 H 20 M 0 -20 V 20" />
                  </g>
                ))}
              </g>
            )}

            {/* Drafts */}
            {draft?.t === 'rect' && (
              <g pointerEvents="none">
                <rect x={Math.min(draft.a.x, draft.b.x)} y={Math.min(draft.a.y, draft.b.y)} width={Math.abs(draft.b.x - draft.a.x)} height={Math.abs(draft.b.y - draft.a.y)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                <text x={(draft.a.x + draft.b.x) / 2} y={(draft.a.y + draft.b.y) / 2} textAnchor="middle" dominantBaseline="middle" fontSize={px(13)} className="plan-dim">
                  {Math.abs(draft.b.x - draft.a.x).toFixed(2)} × {Math.abs(draft.b.y - draft.a.y).toFixed(2)} m
                </text>
              </g>
            )}
            {draft?.t === 'measure' && (
              <g pointerEvents="none">
                <line x1={draft.a.x} y1={draft.a.y} x2={draft.b.x} y2={draft.b.y} stroke="var(--blue)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
                <circle cx={draft.a.x} cy={draft.a.y} r={px(4)} fill="var(--blue)" />
                <circle cx={draft.b.x} cy={draft.b.y} r={px(4)} fill="var(--blue)" />
                <text x={(draft.a.x + draft.b.x) / 2} y={(draft.a.y + draft.b.y) / 2 - px(10)} textAnchor="middle" fontSize={px(14)} className="plan-dim">
                  {dist(draft.a, draft.b).toFixed(2)} m
                </text>
              </g>
            )}
            {draft?.t === 'zone' && (
              <g pointerEvents="none">
                <rect x={Math.min(draft.a.x, draft.b.x)} y={Math.min(draft.a.y, draft.b.y)} width={Math.abs(draft.b.x - draft.a.x)} height={Math.abs(draft.b.y - draft.a.y)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
                <text x={(draft.a.x + draft.b.x) / 2} y={(draft.a.y + draft.b.y) / 2} textAnchor="middle" dominantBaseline="middle" fontSize={px(13)} className="plan-dim">
                  {Math.abs(draft.b.x - draft.a.x).toFixed(2)} × {Math.abs(draft.b.y - draft.a.y).toFixed(2)} m
                </text>
              </g>
            )}
            {draft?.t === 'stairs' && dist(draft.a, draft.b) > 0.05 && (
              <g pointerEvents="none">
                {(() => {
                  const ghost = stairLayout({ id: '', name: '', ...stairAtDrag(draft.a, dist(draft.a, draft.b) < 0.4 ? undefined : draft.b) }, stairSteps(stairRise(building, level)))
                  return (
                    <>
                      <polygon points={ghost.outline.map((q) => `${q.x},${q.y}`).join(' ')} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                      <polyline points={ghost.path.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                    </>
                  )
                })()}
                <circle cx={draft.a.x} cy={draft.a.y} r={px(4.5)} fill="var(--accent)" />
              </g>
            )}
            {ui.tool === 'wall' && (
              <g pointerEvents="none">
                {poly.length > 1 && <polyline points={poly.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth={3} vectorEffect="non-scaling-stroke" />}
                {draft?.t === 'wall' && (
                  <>
                    <line x1={draft.a.x} y1={draft.a.y} x2={draft.b.x} y2={draft.b.y} stroke="var(--accent)" strokeWidth={3} vectorEffect="non-scaling-stroke" />
                    {lenTag(draft.a, draft.b)}
                    <circle cx={draft.a.x} cy={draft.a.y} r={px(5)} fill="var(--accent)" />
                    <circle cx={draft.b.x} cy={draft.b.y} r={px(5)} fill="var(--plan-bg)" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  </>
                )}
                {chainEnd && rubber && (
                  <>
                    <line x1={chainEnd.x} y1={chainEnd.y} x2={rubber.x} y2={rubber.y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
                    {lenTag(chainEnd, rubber)}
                  </>
                )}
                {poly.map((q, i) => (
                  <circle key={i} cx={q.x} cy={q.y} r={px(i === poly.length - 1 ? 6 : 4)} fill={i === poly.length - 1 ? 'var(--plan-bg)' : 'var(--accent)'} stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                ))}
                {!chainEnd && !draft && hover && (() => {
                  const q = snap(hover)
                  return <circle cx={q.x} cy={q.y} r={px(5)} fill="none" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                })()}
              </g>
            )}
            {ui.tool === 'poly' && poly.length > 0 && (
              <g pointerEvents="none">
                <polyline points={[...poly, ...(hover ? [snap(hover, { anchors: poly.slice(-1) })] : [])].map((q) => `${q.x},${q.y}`).join(' ')} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                {poly.map((q, i) => (
                  <circle key={i} cx={q.x} cy={q.y} r={px(i === 0 ? 7 : 4.5)} fill={i === 0 ? 'var(--plan-bg)' : 'var(--accent)'} stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            )}
          </g>

          {/* A cable being drawn: from where it starts, round the corners put down so far, each stretch in the colour of where it runs */}
          {ui.tool === 'connect' &&
            cd &&
            (() => {
              const start = siteOf(p, cd.from)
              if (!start) return null
              const pts = [start, ...cd.pts.map((q) => q.at)]
              const tip = pts[pts.length - 1]
              const next = nextLeg()
              const ahead = trace ?? (hover ? [cornerAt(toSite(building, hover))] : [])
              // looking at a ceiling or under a floor: the place the run came into that space from the wall below (or above)
              const inHere = (l: Leg | null | undefined) => (l ? l.in === voidView : voidView === 'ceiling')
              let rise = -1
              if (voidView && inHere(next)) {
                rise = cd.pts.length
                while (rise > 0 && inHere(cd.pts[rise - 1].leg)) rise--
                const from = cd.from.t === 'p' ? p.points.find((q) => q.id === cd.from.id) : undefined
                // a light on the ceiling is in the ceiling already
                if (rise === 0 && from && pointKind(from.kind).mount === voidView) rise = -1
              }
              const riseAt = rise >= 0 ? pts[rise] : undefined
              return (
                <g fill="none" strokeLinejoin="round" strokeLinecap="round">
                  {cd.pts.map((q, i) => (
                    <line key={i} x1={pts[i].x} y1={pts[i].y} x2={q.at.x} y2={q.at.y} stroke={legColor(q.leg)} strokeWidth={3.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  ))}
                  {ahead.length > 0 && <polyline points={[tip, ...ahead].map((q) => `${q.x},${q.y}`).join(' ')} stroke={legColor(next)} strokeWidth={trace ? 3.5 : 2.5} strokeDasharray={trace ? undefined : '6 4'} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
                  {cd.pts.map((q, i) => (
                    <circle key={`c${i}`} cx={q.at.x} cy={q.at.y} r={px(4.5)} fill="var(--plan-bg)" stroke={legColor(q.leg)} strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  ))}
                  {/* the end of the run so far: press here and drag to draw on from it */}
                  {!trace && (
                    <g style={{ cursor: 'crosshair' }}>
                      <circle cx={tip.x} cy={tip.y} r={px(11)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
                      <circle cx={tip.x} cy={tip.y} r={px(3.5)} fill="var(--accent)" />
                    </g>
                  )}
                  {riseAt && (
                    <g pointerEvents="none">
                      <circle cx={riseAt.x} cy={riseAt.y} r={px(7)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                      <circle cx={riseAt.x} cy={riseAt.y} r={px(2.4)} fill="var(--plan-bg)" />
                      <text x={riseAt.x + px(13)} y={riseAt.y - px(10)} fontSize={px(11.5)} className="plan-pt-label" style={{ textAnchor: 'start', fontWeight: 800 }}>
                        {voidView === 'ceiling' ? 'Comes up here' : 'Comes down here'}
                      </text>
                    </g>
                  )}
                </g>
              )
            })()}

          {/* The selected cable: a handle on every corner, and one between to pull a new corner out of */}
          {selCable &&
            !siteMode &&
            (() => {
              const drawn = cables.find((c) => c.id === selCable.id)
              const ends = cableEnds(p, selCable)
              if (!drawn || !ends) return null
              const circuit = p.circuits.find((q) => q.id === selCable.circuitId)
              const mids = (selCable.manual ? selCable.via : routeCorners(p, selCable, circuit)).map((q) => toSite(ends.home, q))
              const all = [toSite(ends.home, ends.a), ...mids, toSite(ends.home, ends.b)]
              const legs = selCable.manual ? legsOf(selCable) : []
              return (
                <g>
                  {/* each stretch of a hand-drawn run in the colour of where it is run, and numbered as in the panel */}
                  {selCable.manual &&
                    all.slice(0, -1).map((a, i) => {
                      const b = all[i + 1]
                      const m = v((a.x + b.x) / 2, (a.y + b.y) / 2)
                      const dir = norm(sub(b, a))
                      return (
                        <g key={`l${i}`} pointerEvents="none">
                          {legs[i] && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={legColor(legs[i])} strokeWidth={7} opacity={0.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
                          {all.length > 2 && dist(a, b) > 60 / k && (
                            <text x={m.x - dir.y * px(15)} y={m.y + dir.x * px(15)} textAnchor="middle" dominantBaseline="central" fontSize={px(10.5)} className="plan-leg-no">
                              {i + 1}
                            </text>
                          )}
                        </g>
                      )
                    })}
                  {all.slice(0, -1).map((a, i) => {
                    const b = all[i + 1]
                    if (dist(a, b) < 44 / k) return null
                    const m = v((a.x + b.x) / 2, (a.y + b.y) / 2)
                    return (
                      <g key={`m${i}`}>
                        <circle cx={m.x} cy={m.y} r={px(5)} fill="var(--plan-bg)" stroke={drawn.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                        <circle data-hit={`mid:${selCable.id}:${i}`} cx={m.x} cy={m.y} r={px(15)} fill="transparent" style={{ cursor: 'grab' }} />
                      </g>
                    )
                  })}
                  {mids.map((q, i) => (
                    <g key={`c${i}`}>
                      <rect x={q.x - px(6)} y={q.y - px(6)} width={px(12)} height={px(12)} rx={px(2.5)} fill={selCable.manual ? 'var(--accent)' : drawn.color} stroke="var(--plan-bg)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                      <circle data-hit={`via:${selCable.id}:${i}`} cx={q.x} cy={q.y} r={px(16)} fill="transparent" style={{ cursor: 'grab' }} />
                    </g>
                  ))}
                </g>
              )
            })()}
        </g>
        {/* Scale bar */}
        <g transform={`translate(${size.w - 150} ${size.h - 22})`} pointerEvents="none" className="desk-only">
          {(() => {
            const m = k > 80 ? 1 : k > 30 ? 2 : k > 12 ? 5 : k > 5 ? 10 : k > 2 ? 25 : k > 1 ? 50 : 200
            return (
              <g opacity={0.7} transform={`translate(${-m * k - 70} 0)`}>
                <line x1={0} y1={0} x2={m * k} y2={0} stroke="var(--muted)" strokeWidth={2} />
                <line x1={0} y1={-4} x2={0} y2={4} stroke="var(--muted)" strokeWidth={2} />
                <line x1={m * k} y1={-4} x2={m * k} y2={4} stroke="var(--muted)" strokeWidth={2} />
                <text x={(m * k) / 2} y={-7} textAnchor="middle" fontSize={11} fill="var(--muted)" fontWeight={700}>
                  {m} m
                </text>
              </g>
            )
          })()}
        </g>
      </svg>

      {ui.tool === 'connect' && cd && !ui.pickWall && (
        <div className="float pick-bar draw-bar cable-bar" role="group" aria-label="The cable being drawn">
          <span>
            {cd.pts.length ? 'Tap on, or where it ends.' : cd.joined ? `Connected to ${nodeName(p, cd.from)}. To carry on from there, tap the next item.` : 'Tap each corner, or drag from the dot. Tap where it ends.'}
          </span>
          {(() => {
            const ring = openRingAt(p, cd.from)
            return ring ? (
              <button className="btn primary sm" onClick={() => ringToBoard(ring)}>
                Back to the board
              </button>
            ) : null
          })()}
          {!siteMode &&
            !onGrounds &&
            (() => {
              // the run has reached a wall: it can be looked at square-on, and the cable taken down or up it
              const tip = tipOf()
              const w = tip && cd.pts.length ? faceAt(level, fromSite(building, tip), 0.2) : undefined
              return w ? (
                <button className="btn primary sm" onClick={() => setUi({ face: 'wall', elev: w, selection: null })}>
                  Look at this wall
                </button>
              ) : null
            })()}
          {/* with nothing drawn since the last item there is no end to leave: that cable is in */}
          {cd.pts.length > 0 && (
            <button className="btn sm" onClick={() => leaveCable()} title="Leave the run where it has got to. It stays on the drawing as a loose end, to carry on or to join to another.">
              <span className="long">Leave as a loose end</span>
              <span className="short">Loose end</span>
            </button>
          )}
          {cd.pts.length > 0 && (
            <button className="btn sm" onClick={undoCableCorner}>
              Undo<span className="long"> corner</span>
            </button>
          )}
          <button className={`btn sm ${cd.joined && !cd.pts.length ? 'primary' : ''}`} onClick={cancelCable}>
            {cd.joined && !cd.pts.length ? 'Done' : 'Cancel'}
          </button>
        </div>
      )}
      {ui.pickWall && (
        <div className="float pick-bar" role="status">
          <span>Tap the wall you want to look at — on the side you want to see it from.</span>
          <button className="btn sm" onClick={() => setUi({ pickWall: false })}>
            Cancel
          </button>
        </div>
      )}
      {ui.pickGroup && (
        <div className="float pick-bar" role="status">
          <span>
            Tap the lights that switch <b>{groupLetter(p, ui.pickGroup)}</b> works. Tap another switch to make it two-way.
          </span>
          <button className="btn primary sm" onClick={() => setUi({ pickGroup: undefined })}>
            Done
          </button>
        </div>
      )}
      {ui.layers.structure && !siteMode && !voidView && !ui.pickGroup && !ui.pickWall && ui.tool === 'select' && (
        <div className="float joist-bar" role="group" aria-label="Which joists to show">
          <span className="tiny muted">Joists</span>
          <button className={`chip ${ui.joistSide === 'floor' ? 'on' : ''}`} onClick={() => setUi({ joistSide: 'floor' })}>
            Under this floor
          </button>
          <button className={`chip ${ui.joistSide === 'ceiling' ? 'on' : ''}`} onClick={() => setUi({ joistSide: 'ceiling' })}>
            Over this ceiling
          </button>
        </div>
      )}
      {ui.tool === 'ground' && roadPts.length > 0 && (() => {
        const gk = GROUND_KIND[ui.groundKind ?? 'lawn']
        const need = gk.line ? 2 : 3
        return (
          <div className="float pick-bar draw-bar" role="status">
            <span>
              {roadPts.length < need
                ? gk.line
                  ? 'Tap where it runs to next.'
                  : `Tap each corner of the ${gk.label.toLowerCase()}.`
                : gk.line
                  ? `${groundSize({ kind: gk.id, pts: roadPts } as Ground).toFixed(1)} m so far — tap on, or Finish.`
                  : `${roadPts.length} corners — tap the first one again, or Finish.`}
            </span>
            {roadPts.length >= need && (
              <button className="btn primary sm" data-tour="garden-finish" onClick={finishGround}>
                Finish
              </button>
            )}
            <button className="btn sm" onClick={() => setRoadPts(roadPts.slice(0, -1))}>
              Undo corner
            </button>
            <button className="btn sm ghost" onClick={() => setRoadPts([])}>
              Cancel
            </button>
          </div>
        )
      })()}
      {ui.tool === 'road' && roadPts.length > 0 && (
        <div className="float pick-bar draw-bar" role="status">
          <span>
            {(ui.roadKind ?? 'road') === 'parking'
              ? roadPts.length < 3
                ? 'Tap each corner of the yard or car park.'
                : `${roadPts.length} corners — tap the first one again, or Finish.`
              : roadPts.length < 2
                ? 'Tap where it goes next.'
                : `${roadLength(roadPts).toFixed(0)} m so far — tap on, or Finish.`}
          </span>
          {roadPts.length >= ((ui.roadKind ?? 'road') === 'parking' ? 3 : 2) && (
            <button className="btn primary sm" onClick={finishRoad}>
              Finish
            </button>
          )}
          <button className="btn sm" onClick={() => setRoadPts(roadPts.slice(0, -1))}>
            Undo corner
          </button>
          <button className="btn sm ghost" onClick={() => setRoadPts([])}>
            Cancel
          </button>
        </div>
      )}
      {ui.tool === 'trace' && <TraceBar key={level.id} building={building} level={level} marks={marks} setMarks={setMarks} sizing={sizing} setSizing={setResize} />}
      {ui.tool === 'wall' && chainEnd && (
        <NextWall
          walls={poly.length - 1}
          text={nextLen}
          onText={setNextLen}
          turned={building.rotation}
          onGo={(by) => commitWall(chainEnd, snapV(add(chainEnd, by), 0.001), poly)}
          onFinish={() => setPoly([])}
          onBack={() => useStore.getState().undo()}
        />
      )}
      {ui.tool === 'poly' && poly.length > 0 && (
        <div className="float pick-bar draw-bar" role="status">
          <span>{poly.length < 3 ? 'Tap each corner of the room.' : `${poly.length} corners — tap the first one again, or Finish.`}</span>
          {poly.length >= 3 && (
            <button className="btn primary sm" onClick={finishPoly}>
              Finish room
            </button>
          )}
          <button className="btn sm" onClick={() => setPoly(poly.slice(0, -1))}>
            Undo corner
          </button>
          <button className="btn sm ghost" onClick={() => setPoly([])}>
            Cancel
          </button>
        </div>
      )}

      <div className="float zoombar">
        <button className="icon-btn sm" onClick={() => zoomBy(1.3)} aria-label="Zoom in">
          <Plus size={17} />
        </button>
        <button className="icon-btn sm" onClick={() => zoomBy(1 / 1.3)} aria-label="Zoom out">
          <Minus size={17} />
        </button>
        <button className="icon-btn sm" onClick={fit} aria-label="Fit to screen">
          <Maximize size={15} />
        </button>
      </div>
    </div>
  )
}
