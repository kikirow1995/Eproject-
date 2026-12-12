import { Maximize, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { routeCorners, routeOf } from '../elec/routes'
import {
  add,
  bbox,
  centroid,
  closestOnSeg,
  dist,
  fromSite,
  levelPoints,
  levelWalls,
  mul,
  nearestWall,
  norm,
  pointInPoly,
  polyArea,
  rectPoly,
  round,
  snapV,
  shapeTurns,
  stairCount,
  stairLayout,
  stairRise,
  stairSteps,
  sub,
  toSite,
  v,
  type WallSeg,
} from '../geom/geom'
import { enclosedRooms } from '../geom/regions'
import { ceilingJoists, floorType, roomJoists } from '../geom/voids'
import { ASSET_CATEGORY, ROOM_TYPE, pointKind } from '../model/catalog'
import { addSwitchTo, cableMakeup, canTakeGang, groupLetter, groupOfLight, groupsOfSwitch, isLamp, isSwitch, removeSwitchFrom, roleFor, toggleLight } from '../model/lighting'
import {
  addAsset,
  addObservation,
  addOpening,
  addRoom,
  addLevelLike,
  addStair,
  addWall,
  chainTail,
  connect,
  enclosureAt,
  getLevel,
  hostedOn,
  jointAt,
  moveHosted,
  moveJoint,
  sameNode,
  seatStair,
  syncSpaces,
  uid,
  uniqueRoomName,
  type Hosted,
} from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { Building, Cable, ID, Level, NodeRef, Placed, Project, RoomType, Stair, Vec2 } from '../model/types'
import { useSize } from '../ui/kit'
import { placeBoard, placeItem, settleOutside } from '../model/placing'
import { AssetSymbol, BoardSymbol, ObsSymbol, PointSymbol } from './symbols'

interface View {
  cx: number
  cy: number
  k: number
}

type Gesture =
  | { kind: 'pan'; sx: number; sy: number; view: View; moved: boolean; tapHit?: string | null }
  | { kind: 'pinch'; d0: number; mx: number; my: number; view: View }
  | { kind: 'rect'; a: Vec2 }
  | { kind: 'measure'; a: Vec2 }
  | { kind: 'vertex'; roomId: ID; i: number }
  | { kind: 'edge'; roomId: ID; i: number; start: Vec2; poly: Vec2[] }
  | { kind: 'room'; roomId: ID; start: Vec2; poly: Vec2[]; moved: boolean; sx: number; sy: number }
  | { kind: 'item'; t: 'point' | 'board' | 'asset' | 'obs' | 'opening' | 'stair'; id: ID; sx: number; sy: number; moved: boolean; grab?: Vec2 }
  | { kind: 'wall'; a: Vec2; fresh: boolean; sx: number; sy: number; moved: boolean }
  | { kind: 'stairs'; a: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'zone'; a: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'wend'; joint: Joint; hosted: Hosted[]; anchors: Vec2[]; except: Set<ID> }
  | { kind: 'wallmove'; id: ID; start: Vec2; a: Vec2; b: Vec2; ja: Joint; jb: Joint; hosted: Hosted[]; except: Set<ID>; sx: number; sy: number; moved: boolean }
  | { kind: 'building'; id: ID; start: Vec2; origin: Vec2; sx: number; sy: number; moved: boolean }
  | { kind: 'via'; cableId: ID; i: number; insert: boolean; sx: number; sy: number; moved: boolean }

type Joint = { wallId: ID; end: 'a' | 'b' }[]

interface SnapOpt {
  exceptRoom?: ID
  /** Walls being moved: do not snap to themselves. */
  exceptWalls?: Set<ID>
  /** Line up square with these when nothing closer is found. */
  anchors?: Vec2[]
}

const deg = (r: number) => (r * 180) / Math.PI

export function PlanView() {
  const p = useProject()
  const ui = useUi()
  const { mutate, setUi, select, toast } = useStore.getState()
  const [ref, size] = useSize<HTMLDivElement>()
  const [view, setView] = useState<View>({ cx: 4.5, cy: 3.5, k: 60 })
  const [draft, setDraft] = useState<{ t: 'rect' | 'measure' | 'wall' | 'stairs' | 'zone'; a: Vec2; b: Vec2 } | null>(null)
  const [poly, setPoly] = useState<Vec2[]>([])
  const [hover, setHover] = useState<Vec2 | null>(null)
  const [connectFrom, setConnectFrom] = useState<NodeRef | null>(null)
  /** Corners tapped so far for the cable being drawn, in this building's plan coordinates. */
  const [corners, setCorners] = useState<Vec2[]>([])
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<Gesture | null>(null)
  const lastTap = useRef<{ hit: string; at: number } | null>(null)

  const building: Building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level: Level = building.levels.find((l) => l.id === ui.levelId) ?? building.levels[0]
  const below = useMemo(() => {
    const lower = building.levels.filter((l) => l.elevation < level.elevation).sort((a, b) => b.elevation - a.elevation)
    return lower[0]
  }, [building, level])
  const walls = useMemo(() => levelWalls(level), [level])
  const siteMode = ui.tool === 'site'

  // ── View helpers ──
  const toSiteXY = useCallback(
    (sx: number, sy: number): Vec2 => ({ x: (sx - size.w / 2) / view.k + view.cx, y: (sy - size.h / 2) / view.k + view.cy }),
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
  /** Ask how a cable is to be run if it has been taken out of doors and that is not settled. */
  const askIfOutside = (cableId: ID) => void settleOutside(cableId)

  const fit = useCallback(() => {
    if (!size.w || !size.h) return
    const pts: Vec2[] = []
    const use = siteMode ? p.buildings : [building]
    for (const b of use) {
      const lv = b.id === building.id ? level : b.levels[0]
      for (const q of levelPoints(lv, b)) pts.push(toSite(b, q))
    }
    if (pts.length === 0) {
      setView({ cx: building.origin.x + 5, cy: building.origin.y + 4, k: Math.min(size.w, size.h) / 12 })
      return
    }
    const bb = bbox(pts)
    const pad = size.w < 700 ? 60 : 110
    const k = Math.min((size.w - pad * 2) / Math.max(1, bb.maxX - bb.minX), (size.h - pad * 2) / Math.max(1, bb.maxY - bb.minY))
    setView({ cx: (bb.minX + bb.maxX) / 2, cy: (bb.minY + bb.maxY) / 2, k: Math.max(8, Math.min(140, k)) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, building.id, level.id, siteMode])

  useEffect(() => {
    fit()
  }, [fit])

  useEffect(() => {
    if (!ui.focus || !size.w) return
    const s = toSite(building, ui.focus.p)
    setView((vw) => ({ cx: s.x, cy: s.y, k: Math.max(vw.k, 70) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.focus?.nonce, size.w > 0])

  useEffect(() => {
    setPoly([])
    setDraft(null)
    setConnectFrom(null)
    setCorners([])
  }, [ui.tool, ui.levelId])


  // ── Snapping ──
  const snap = useCallback(
    (pt: Vec2, o: SnapOpt = {}): Vec2 => {
      const tol = 11 / view.k
      const levels = below ? [level, below] : [level]
      const segs: { a: Vec2; b: Vec2 }[] = []
      const corners: Vec2[] = []
      for (const l of levels) {
        for (const r of l.rooms) {
          if (r.id === o.exceptRoom) continue
          for (let i = 0; i < r.poly.length; i++) {
            corners.push(r.poly[i])
            segs.push({ a: r.poly[i], b: r.poly[(i + 1) % r.poly.length] })
          }
        }
        for (const w of l.walls ?? []) {
          if (o.exceptWalls?.has(w.id)) continue
          corners.push(w.a, w.b)
          segs.push({ a: w.a, b: w.b })
        }
        for (const st of l.stairs ?? []) corners.push(...stairLayout(st, stairCount(st, stairRise(building, l))).outline)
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
    (local: Vec2, h: number, max = 0.9): Placed => {
      const nw = nearestWall(walls, local, max)
      if (nw) return { buildingId: building.id, levelId: level.id, x: round(nw.pt.x, 0.01), y: round(nw.pt.y, 0.01), h, angle: Math.atan2(nw.normal.y, nw.normal.x) }
      const g = snapV(local, 0.05)
      return { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h, angle: Math.PI / 2 }
    },
    [walls, building.id, level.id],
  )

  const placeFor = useCallback(
    (kind: string, local: Vec2): Placed => {
      const k = pointKind(kind)
      if (k.mount === 'wall') return wallPlace(local, k.h)
      const g = snapV(local, 0.05)
      return { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h: k.mount === 'ceiling' ? level.height : k.h, angle: 0 }
    },
    [wallPlace, building.id, level.id, level.height],
  )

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
    mutate((d) => void addWall(d, building.id, level.id, a, b, ui.wallThickness || undefined))
    const run = chain.length ? chain : [a]
    const closes = run.length >= 2 && dist(b, run[0]) < 0.012
    const after = useStore.getState().project?.buildings.find((x) => x.id === building.id)?.levels.find((x) => x.id === level.id)?.rooms.length ?? before
    // a run that has just closed something in is finished; otherwise carry on from its end
    setPoly(closes || after > before ? [] : [...run, b])
    if (after > before) toast('Closed in — tap Label to name the new space')
  }

  /** The staircase the stairs tool would put down: bottom step at `a`, climbing towards `b` (or up the screen). */
  const stairAtDrag = (a: Vec2, b?: Vec2): Omit<Stair, 'id' | 'name'> => {
    const n = stairSteps(stairRise(building, level))
    const shape = ui.stairShape ?? 'straight'
    let going = 0.22
    // a straight flight takes its length from the drag; a turning one only its direction
    if (b && shape === 'straight') going = Math.max(0.15, Math.min(0.4, round(dist(a, b) / Math.max(1, n - 1), 0.005)))
    return { x: round(a.x, 0.01), y: round(a.y, 0.01), angle: b ? Math.atan2(b.y - a.y, b.x - a.x) : -Math.PI / 2, width: 0.9, going, turns: shapeTurns(shape, n) }
  }

  const placeStair = (a: Vec2, b?: Vec2) => {
    const above = building.levels.some((l) => l.elevation > level.elevation + 0.01)
    mutate((d) => {
      // stairs have to lead somewhere: with nothing above yet, the next storey goes on with them
      const added = above ? undefined : addLevelLike(d, building.id, level.id)
      const st = addStair(d, building.id, level.id, stairAtDrag(a, b))
      const lv = lvOf(d)
      if (!st) return
      // put down beside a wall: sit against it instead of astride it
      if (lv) seatStair(lv, st, stairCount(st, stairRise(building, level)))
      const id = st.id
      setTimeout(() => {
        select({ t: 'stair', id })
        setUi({ tool: 'select' })
        toast(added ? `Stairs placed, and ${added.name} added above for them to lead to` : 'Stairs placed — set the steps and turns in the panel', added ? 5000 : undefined)
      })
    })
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
  const tapAt = (sx: number, sy: number, hit: string | null) => {
    const local = toLocal(sx, sy)
    const [ht, hid] = (hit ?? '').split(':')
    switch (ui.tool) {
      case 'poly': {
        const pt = snap(local, { anchors: poly.slice(-1) })
        if (poly.length >= 3 && dist(pt, poly[0]) < 14 / view.k) finishPoly()
        else setPoly([...poly, pt])
        return
      }
      case 'door':
      case 'window': {
        const nw = nearestWall(walls, local, 0.8)
        if (!nw) return toast('Tap on a wall to add it there.')
        const kind = ui.tool
        mutate((d) => {
          const o = addOpening(d, building.id, level.id, {
            kind,
            x: round(nw.pt.x, 0.01),
            y: round(nw.pt.y, 0.01),
            angle: Math.atan2(nw.dir.y, nw.dir.x),
            width: kind === 'door' ? 0.76 : 1.2,
            height: kind === 'door' ? 2.0 : 1.2,
            sill: kind === 'door' ? 0 : 0.9,
          })
          if (o) {
            const id = o.id
            setTimeout(() => select({ t: 'opening', id }))
          }
        })
        return
      }
      case 'board': {
        if (ht === 'point' || ht === 'board') return select({ t: ht, id: hid })
        placeBoard(wallPlace(local, 1.6, 1.2))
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
        const cat = ASSET_CATEGORY[ui.placeAsset as keyof typeof ASSET_CATEGORY] ?? ASSET_CATEGORY.other
        const g = snapV(local, 0.05)
        mutate((d) => {
          const id = addAsset(d, { buildingId: building.id, levelId: level.id, x: g.x, y: g.y, h: 0, angle: 0 }, `New ${cat.label.toLowerCase()} asset`, cat.id).id
          setTimeout(() => {
            select({ t: 'asset', id })
            setUi({ tool: 'select' })
          })
        })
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
        if (ht !== 'point' && ht !== 'board') {
          if (!connectFrom) return toast('Tap the item the cable starts at.')
          // a corner on the way
          const start = itemOf(p, connectFrom)
          const from = corners.length ? corners[corners.length - 1] : start ? v(start.x, start.y) : undefined
          setCorners([...corners, square(snapV(local, 0.05), from ? [from] : [])])
          return
        }
        const node: NodeRef = { t: ht === 'board' ? 'b' : 'p', id: hid }
        if (!connectFrom) {
          setConnectFrom(node)
          setCorners([])
          return
        }
        if (sameNode(connectFrom, node)) {
          setConnectFrom(null)
          setCorners([])
          return
        }
        const pa = connectFrom.t === 'p' ? p.points.find((x) => x.id === connectFrom.id) : undefined
        const pb = node.t === 'p' ? p.points.find((x) => x.id === node.id) : undefined
        const circuitId = pa?.circuitId ?? pb?.circuitId ?? ui.activeCircuitId
        if (!circuitId) {
          toast('Choose a circuit first.')
          return
        }
        let drawn: ID | undefined
        let note = ''
        mutate((d) => {
          for (const id of [pa?.id, pb?.id]) {
            const pt = d.points.find((x) => x.id === id)
            if (pt && !pt.circuitId) pt.circuitId = circuitId
          }
          const there = d.cables.find((k) => k.circuitId === circuitId && ((sameNode(k.a, connectFrom) && sameNode(k.b, node)) || (sameNode(k.a, node) && sameNode(k.b, connectFrom))))
          let c = there
          if (!c) {
            const job = roleFor(d, circuitId, connectFrom, node)
            c = connect(d, circuitId, connectFrom, node, job.role)
            if (c && job.group) c.group = job.group
            if (c && ui.cableRoute !== 'auto') c.route = ui.cableRoute
          } else note = corners.length ? 'These two were already connected: the cable now follows the route you drew.' : 'Those two are already connected.'
          if (c && corners.length) {
            // corners are kept in the building of the cable's own first end
            const a = itemOf(d, c.a)
            const home = d.buildings.find((x) => x.id === a?.buildingId) ?? building
            const list = corners.map((q) => fromSite(home, toSite(building, q)))
            c.manual = true
            c.via = sameNode(c.a, connectFrom) ? list : list.reverse()
            drawn = c.id
          } else if (c && !there) drawn = c.id
        })
        if (drawn) {
          // say at once if it cannot be run where it was put
          const cur = useStore.getState().project
          const cb = cur?.cables.find((q) => q.id === drawn)
          const bad = cur && cb ? routeOf(cur, cb, cur.circuits.find((q) => q.id === cb.circuitId)).issues.find((i) => i.level === 'fail') : undefined
          if (bad) note = bad.text
        }
        if (note) toast(note)
        if (drawn) askIfOutside(drawn)
        setConnectFrom(node)
        setCorners([])
        return
      }
      case 'site': {
        if (ht === 'building') {
          select({ t: 'building', id: hid })
          setUi({ buildingId: hid, levelId: p.buildings.find((b) => b.id === hid)?.levels[0]?.id ?? ui.levelId })
        } else select(null)
        return
      }
      default: {
        if (ui.pickGroup) {
          // choosing what a switch works: taps add and take away lights, and other switches
          const g = p.switching.find((x) => x.id === ui.pickGroup)
          const pt = ht === 'point' ? p.points.find((x) => x.id === hid) : undefined
          if (!g) return setUi({ pickGroup: undefined })
          if (!pt || !(isLamp(pt.kind) || isSwitch(pt.kind))) return toast('Tap a light, a fan or another switch — then Done.')
          const cid = p.points.find((x) => x.id === g.switches[0])?.circuitId
          if (pt.circuitId !== cid) return toast('That one is on a different circuit. Put it on this circuit first.')
          if (isLamp(pt.kind)) mutate((d) => toggleLight(d, g.id, pt.id))
          else if (g.switches.includes(pt.id)) {
            if (g.switches.length < 2) return toast('A set needs at least one switch.')
            mutate((d) => removeSwitchFrom(d, g.id, pt.id))
          } else if (!canTakeGang(p, pt)) toast('That switch has no gang free for another set.')
          else mutate((d) => addSwitchTo(d, g.id, pt.id))
          return
        }
        if (!hit) return select(null)
        if (ht === 'room' || ht === 'point' || ht === 'board' || ht === 'asset' || ht === 'obs' || ht === 'opening' || ht === 'cable' || ht === 'wall' || ht === 'stair') {
          const now = Date.now()
          if (ht === 'room' && lastTap.current?.hit === hit && now - lastTap.current.at < 420) {
            // a second tap on a space opens its name
            lastTap.current = null
            setUi({ labelRoom: hid })
            return
          }
          lastTap.current = { hit: hit!, at: now }
          select({ t: ht, id: hid } as never)
        } else if (ht === 'other') {
          const b = p.buildings.find((x) => x.id === hid)
          if (b) setUi({ buildingId: b.id, levelId: b.levels[0].id, selection: null })
        }
      }
    }
  }

  const finishPoly = () => {
    if (poly.length < 3) return
    const pts = polyArea(poly) < 0 ? [...poly].reverse() : poly
    mutate((d) => {
      const id = addRoom(d, building.id, level.id, pts, ui.roomType as RoomType)?.id
      const l = lvOf(d)
      if (l) syncSpaces(l)
      if (id) setTimeout(() => select({ t: 'room', id }))
    })
    setPoly([])
  }

  // ── Pointer handling ──
  const hitOf = (e: React.PointerEvent) => (e.target as Element).closest?.('[data-hit]')?.getAttribute('data-hit') ?? null

  const onDown = (e: React.PointerEvent) => {
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    const { x, y } = evXY(e)
    ptrs.current.set(e.pointerId, { x, y })
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()]
      gesture.current = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, view }
      setDraft(null)
      return
    }
    const hit = hitOf(e)
    const [ht, hid, hx] = (hit ?? '').split(':')
    const local = toLocal(x, y)
    if (e.button === 1 || e.button === 2) {
      gesture.current = { kind: 'pan', sx: x, sy: y, view, moved: true }
      return
    }
    if (ui.tool === 'room') {
      const a = snap(local)
      gesture.current = { kind: 'rect', a }
      setDraft({ t: 'rect', a, b: a })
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
    if (ui.tool === 'site') {
      if (ht === 'building') {
        const b = p.buildings.find((q) => q.id === hid)!
        gesture.current = { kind: 'building', id: hid, start: toSiteXY(x, y), origin: b.origin, sx: x, sy: y, moved: false }
        return
      }
      gesture.current = { kind: 'pan', sx: x, sy: y, view, moved: false, tapHit: hit }
      return
    }
    if (ui.tool === 'select' && ui.pickGroup) {
      gesture.current = { kind: 'pan', sx: x, sy: y, view, moved: false, tapHit: hit }
      return
    }
    if (ui.tool === 'select') {
      if (ht === 'via' || ht === 'mid') {
        gesture.current = { kind: 'via', cableId: hid, i: Number(hx), insert: ht === 'mid', sx: x, sy: y, moved: false }
        return
      }
      if (ht === 'vertex') {
        gesture.current = { kind: 'vertex', roomId: hid, i: Number(hx) }
        return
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
        if (r) gesture.current = { kind: 'edge', roomId: hid, i: Number(hx), start: local, poly: r.poly }
        return
      }
      if (ht === 'wend') {
        const w = (level.walls ?? []).find((q) => q.id === hid)
        if (w) {
          const end = hx === 'b' ? 'b' : 'a'
          const joint = jointAt(level, w[end])
          const ids = joint.map((j) => j.wallId)
          const moving = (level.walls ?? []).filter((q) => ids.includes(q.id))
          gesture.current = {
            kind: 'wend',
            joint,
            hosted: hostedOn(p, level, ids),
            anchors: moving.map((q) => (dist(q.a, w[end]) < 0.012 ? q.b : q.a)),
            except: new Set(ids),
          }
        }
        return
      }
      if (ht === 'wall' && ui.selection?.t === 'wall' && ui.selection.id === hid) {
        const w = (level.walls ?? []).find((q) => q.id === hid)
        if (w) {
          const ja = jointAt(level, w.a)
          const jb = jointAt(level, w.b)
          const ids = [...new Set([...ja, ...jb].map((j) => j.wallId))]
          gesture.current = { kind: 'wallmove', id: hid, start: local, a: w.a, b: w.b, ja, jb, hosted: hostedOn(p, level, ids), except: new Set(ids), sx: x, sy: y, moved: false }
          return
        }
      }
      if (ht === 'stair') {
        const st = (level.stairs ?? []).find((q) => q.id === hid)
        select({ t: 'stair', id: hid })
        gesture.current = { kind: 'item', t: 'stair', id: hid, sx: x, sy: y, moved: false, grab: st ? sub(local, v(st.x, st.y)) : undefined }
        return
      }
      if (ht === 'point' || ht === 'board' || ht === 'asset' || ht === 'obs' || ht === 'opening') {
        select({ t: ht, id: hid } as never)
        gesture.current = { kind: 'item', t: ht, id: hid, sx: x, sy: y, moved: false }
        return
      }
      if (ht === 'room' && ui.selection?.t === 'room' && ui.selection.id === hid) {
        const r = level.rooms.find((q) => q.id === hid)
        // a space traced from its walls is moved by moving the walls
        if (r && r.source !== 'walls') {
          gesture.current = { kind: 'room', roomId: hid, start: local, poly: r.poly, moved: false, sx: x, sy: y }
          return
        }
      }
    }
    gesture.current = { kind: 'pan', sx: x, sy: y, view, moved: false, tapHit: hit }
  }

  const onMove = (e: React.PointerEvent) => {
    const { x, y } = evXY(e)
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, { x, y })
    const g = gesture.current
    if (!g) {
      if (e.pointerType === 'mouse') setHover(toLocal(x, y))
      return
    }
    const local = toLocal(x, y)
    switch (g.kind) {
      case 'pinch': {
        if (ptrs.current.size < 2) return
        const [a, b] = [...ptrs.current.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        const mx = (a.x + b.x) / 2
        const my = (a.y + b.y) / 2
        const k = Math.max(6, Math.min(400, (g.view.k * d) / Math.max(1, g.d0)))
        // keep the site point under the original midpoint under the current midpoint
        const wx = (g.mx - size.w / 2) / g.view.k + g.view.cx
        const wy = (g.my - size.h / 2) / g.view.k + g.view.cy
        setView({ k, cx: wx - (mx - size.w / 2) / k, cy: wy - (my - size.h / 2) / k })
        return
      }
      case 'pan': {
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        setView({ ...g.view, cx: g.view.cx - (x - g.sx) / g.view.k, cy: g.view.cy - (y - g.sy) / g.view.k })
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
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        setDraft({ t: g.kind, a: g.a, b: snap(local, { anchors: [g.a] }) })
        return
      case 'zone':
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        setDraft({ t: 'zone', a: g.a, b: snap(local) })
        return
      case 'wend': {
        const np = snap(local, { exceptWalls: g.except, anchors: g.anchors })
        mutate((d) => {
          const l = lvOf(d)
          if (!l) return
          moveJoint(l, g.joint, np)
          moveHosted(d, l, g.hosted)
          syncSpaces(l)
        }, `wend:${g.joint.map((j) => j.wallId + j.end).join()}`)
        return
      }
      case 'wallmove': {
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        const first = snap(add(g.a, sub(local, g.start)), { exceptWalls: g.except })
        const delta = sub(first, g.a)
        mutate((d) => {
          const l = lvOf(d)
          if (!l) return
          moveJoint(l, g.ja, add(g.a, delta))
          moveJoint(l, g.jb, add(g.b, delta))
          moveHosted(d, l, g.hosted)
          syncSpaces(l)
        }, `wallmove:${g.id}`)
        return
      }
      case 'vertex': {
        const np = snap(local, { exceptRoom: g.roomId })
        mutate((d) => {
          const r = d.buildings.find((b) => b.id === building.id)?.levels.find((l) => l.id === level.id)?.rooms.find((q) => q.id === g.roomId)
          if (r) r.poly[g.i] = np
          const l = lvOf(d)
          if (l && r && !r.source) syncSpaces(l)
        }, `vx:${g.roomId}:${g.i}`)
        return
      }
      case 'edge': {
        const a = g.poly[g.i]
        const b = g.poly[(g.i + 1) % g.poly.length]
        const dir = norm(sub(b, a))
        const n = v(-dir.y, dir.x)
        const raw = (local.x - g.start.x) * n.x + (local.y - g.start.y) * n.y
        // snap the moved edge to nearby parallel geometry via its first vertex
        const target = snap(add(a, mul(n, raw)), { exceptRoom: g.roomId })
        const off = round((target.x - a.x) * n.x + (target.y - a.y) * n.y, 0.01)
        mutate((d) => {
          const r = d.buildings.find((bb) => bb.id === building.id)?.levels.find((l) => l.id === level.id)?.rooms.find((q) => q.id === g.roomId)
          if (!r) return
          r.poly[g.i] = add(a, mul(n, off))
          r.poly[(g.i + 1) % r.poly.length] = add(b, mul(n, off))
          const l = lvOf(d)
          if (l && !r.source) syncSpaces(l)
        }, `edge:${g.roomId}:${g.i}`)
        return
      }
      case 'room': {
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        const raw = sub(local, g.start)
        // snap by the first vertex
        const first = snap(add(g.poly[0], raw), { exceptRoom: g.roomId })
        const delta = sub(first, g.poly[0])
        mutate((d) => {
          const r = d.buildings.find((bb) => bb.id === building.id)?.levels.find((l) => l.id === level.id)?.rooms.find((q) => q.id === g.roomId)
          if (r) r.poly = g.poly.map((q) => add(q, delta))
          const l = lvOf(d)
          if (l && r && !r.source) syncSpaces(l)
        }, `room:${g.roomId}`)
        return
      }
      case 'item': {
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        mutate((d) => {
          if (g.t === 'point') {
            const pt = d.points.find((q) => q.id === g.id)
            if (!pt) return
            const at = placeFor(pt.kind, local)
            pt.x = at.x
            pt.y = at.y
            if (pointKind(pt.kind).mount === 'wall') pt.angle = at.angle
            pt.buildingId = building.id
            pt.levelId = level.id
          } else if (g.t === 'board') {
            const b = d.boards.find((q) => q.id === g.id)
            if (!b) return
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
          } else if (g.t === 'opening') {
            const lv = d.buildings.find((bb) => bb.id === building.id)?.levels.find((l) => l.id === level.id)
            const o = lv?.openings.find((q) => q.id === g.id)
            const nw = nearestWall(walls, local, 1.2)
            if (!o || !nw) return
            o.x = round(nw.pt.x, 0.01)
            o.y = round(nw.pt.y, 0.01)
            o.angle = Math.atan2(nw.dir.y, nw.dir.x)
          }
        }, `move:${g.id}`)
        return
      }
      case 'via': {
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        // the store, not this render: several moves can arrive before the next one
        const cur = useStore.getState().project
        const cb = cur?.cables.find((q) => q.id === g.cableId)
        const ends = cur && cb ? cableEnds(cur, cb) : undefined
        if (!cur || !cb || !ends) return
        // a cable still on its automatic route starts from that route's corners
        const via = cb.manual ? [...cb.via] : routeCorners(cur, cb, cur.circuits.find((q) => q.id === cb.circuitId))
        const at = snapV(fromSite(ends.home, toSiteXY(x, y)), 0.05)
        if (g.insert) {
          via.splice(g.i, 0, at)
          g.insert = false
        }
        if (g.i >= via.length) return
        const all = [ends.a, ...via, ends.b]
        via[g.i] = square(at, [all[g.i], all[g.i + 2]])
        mutate((d) => {
          const x2 = d.cables.find((q) => q.id === g.cableId)
          if (!x2) return
          x2.manual = true
          x2.via = via
        }, `via:${g.cableId}`)
        return
      }
      case 'building': {
        if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
        g.moved = true
        const s = toSiteXY(x, y)
        const o = snapV(add(g.origin, sub(s, g.start)), 0.1)
        mutate((d) => {
          const b = d.buildings.find((q) => q.id === g.id)
          if (b) b.origin = o
        }, `bld:${g.id}`)
        return
      }
    }
  }

  const onUp = (e: React.PointerEvent) => {
    const { x, y } = evXY(e)
    ptrs.current.delete(e.pointerId)
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch') {
      if (ptrs.current.size === 0) gesture.current = null
      return
    }
    gesture.current = null
    if (g.kind === 'pan') {
      if (!g.moved) tapAt(x, y, g.tapHit ?? null)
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
            if (x2) x2.via = x2.via.filter((_, i) => i !== g.i)
          })
          toast('Corner removed')
        } else {
          lastTap.current = { hit, at: now }
          toast(g.insert || !cb.manual ? 'Drag a handle to bend the cable where you want it.' : 'Drag to move this corner. Tap it twice to remove it.')
        }
        return
      }
      // a corner pulled back into line with its neighbours is no longer a corner
      const all = [ends.a, ...cb.via, ends.b]
      const q = cb.via[g.i]
      if (q && closestOnSeg(q, all[g.i], all[g.i + 2]).d < 0.08)
        mutate((d) => {
          const x2 = d.cables.find((k2) => k2.id === g.cableId)
          if (x2) x2.via = x2.via.filter((_, i) => i !== g.i)
        }, `via:${g.cableId}`)
      askIfOutside(g.cableId)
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
        const id = addRoom(d, building.id, level.id, rectPoly(g.a, b), ui.roomType as RoomType)?.id
        const l = lvOf(d)
        if (l) syncSpaces(l)
        if (id) setTimeout(() => select({ t: 'room', id }))
      })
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
      commitWall(g.a, pt, poly)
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
    if (g.kind === 'building' && !g.moved) {
      tapAt(x, y, `building:${g.id}`)
      return
    }
    if (g.kind === 'item' && !g.moved && ui.tool === 'select') return
  }

  const onWheel = (e: React.WheelEvent) => {
    const { x, y } = evXY(e)
    const f = Math.exp(-e.deltaY * 0.0015)
    const k = Math.max(6, Math.min(400, view.k * f))
    const wx = (x - size.w / 2) / view.k + view.cx
    const wy = (y - size.h / 2) / view.k + view.cy
    setView({ k, cx: wx - (x - size.w / 2) / k, cy: wy - (y - size.h / 2) / k })
  }

  const zoomBy = (f: number) => setView((vw) => ({ ...vw, k: Math.max(6, Math.min(400, vw.k * f)) }))

  // ── Derived drawing data ──
  const k = view.k
  const px = (n: number) => n / k
  const sym = Math.max(0.14, 10 / k)
  const sel = ui.selection
  const hiddenCircuit = (id?: ID) => !!id && (ui.solo ? ui.solo !== id : !!ui.hidden[id])
  const circuitColor = (id?: ID) => p.circuits.find((c) => c.id === id)?.color ?? '#9aa7b8'
  const levelIds = new Set([level.id])

  // The runs at an accessory are set side by side — wide enough apart to tell them from one another at this zoom.
  const spread = k > 160 ? 0.06 : k > 110 ? 0.09 : k > 75 ? 0.13 : k > 50 ? 0.19 : 0.27
  const cables = useMemo(() => {
    if (!ui.layers.cables) return []
    const out: { id: ID; d: string; color: string; role: Cable['role']; cores: number; circuitId: ID; issue?: 'fail' | 'warn'; mid: Vec2; pts: Vec2[] }[] = []
    for (const c of p.cables) {
      const circuit = p.circuits.find((q) => q.id === c.circuitId)
      const a = c.a.t === 'b' ? p.boards.find((q) => q.id === c.a.id) : p.points.find((q) => q.id === c.a.id)
      const b = c.b.t === 'b' ? p.boards.find((q) => q.id === c.b.id) : p.points.find((q) => q.id === c.b.id)
      if (!a || !b || !circuit) continue
      if (!siteMode && a.levelId !== level.id && b.levelId !== level.id) continue
      const r = routeOf(p, c, circuit, spread)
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
      const issue = r.issues.some((i) => i.level === 'fail') ? 'fail' : r.issues.some((i) => i.level === 'warn') ? 'warn' : undefined
      out.push({ id: c.id, d: 'M' + pts.map((q) => `${q.x.toFixed(3)} ${q.y.toFixed(3)}`).join(' L'), color: circuit.color, role: c.role, cores: cableMakeup(p, c).cores, circuitId: circuit.id, issue, mid, pts })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.cables, p.points, p.boards, p.circuits, p.buildings, level.id, ui.layers.cables, siteMode, spread])

  // The letter each light and switch goes by, and what is tied to whatever is selected.
  const letters = useMemo(() => {
    const m = new Map<ID, string>()
    for (const g of p.switching ?? []) {
      if (!g.switches.length) continue
      const l = groupLetter(p, g)
      for (const id of g.lights) m.set(id, l)
      for (const id of g.switches) m.set(id, m.has(id) ? `${m.get(id)} ${l}` : l)
    }
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.switching, p.points])
  const tied = useMemo(() => {
    const groups = ui.pickGroup ? (p.switching ?? []).filter((g) => g.id === ui.pickGroup) : sel?.t === 'point' ? [...groupsOfSwitch(p, sel.id), ...(groupOfLight(p, sel.id) ? [groupOfLight(p, sel.id)!] : [])] : []
    const ids = new Set<ID>()
    const arcs: { a: Vec2; b: Vec2; key: string }[] = []
    const at = (id: ID) => {
      const pt = p.points.find((x) => x.id === id)
      return pt && pt.levelId === level.id && pt.buildingId === building.id ? v(pt.x, pt.y) : undefined
    }
    for (const g of new Set(groups)) {
      for (const id of [...g.lights, ...g.switches]) ids.add(id)
      for (const s of g.switches) {
        const a = at(s)
        if (!a) continue
        for (const l of g.lights) {
          const b = at(l)
          if (b) arcs.push({ a, b, key: `${g.id}:${s}:${l}` })
        }
      }
    }
    return { ids, arcs }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.switching, p.points, sel, ui.pickGroup, level.id, building.id])

  const selCable = sel?.t === 'cable' && ui.tool === 'select' ? p.cables.find((c) => c.id === sel.id) : undefined
  const joistLevel = ui.joistSide === 'ceiling' ? building.levels.filter((l) => l.elevation > level.elevation + 0.01).sort((a, b) => a.elevation - b.elevation)[0] : level

  const selRoom = sel?.t === 'room' ? level.rooms.find((r) => r.id === sel.id) : undefined
  const bT = (b: Building) => `translate(${b.origin.x} ${b.origin.y}) rotate(${b.rotation})`
  const gridStep = k > 45 ? 0.5 : k > 14 ? 1 : 5
  const chainNode = ui.tool === 'point' && !ui.autoWire && ui.activeCircuitId ? ui.chainFrom ?? chainTail(p, ui.activeCircuitId) : undefined
  const isChain = (n: NodeRef) => !!chainNode && sameNode(chainNode, n)
  const isConn = (n: NodeRef) => !!connectFrom && sameNode(connectFrom, n)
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
        const t = Math.max(0.26, px(4))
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
              <>
                <path d={`M ${-hw} 0 L ${-hw} ${o.width} A ${o.width} ${o.width} 0 0 0 ${hw} 0`} fill="none" stroke={isSel ? 'var(--accent)' : 'var(--muted)'} strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
                <line x1={-hw} y1={0} x2={-hw} y2={o.width} stroke={isSel ? 'var(--accent)' : 'var(--plan-wall)'} strokeWidth={2} vectorEffect="non-scaling-stroke" />
              </>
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
    const lay = stairLayout(st, stairCount(st, stairRise(building, lv)))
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
  const rubber = chainEnd && !draft && hover ? snap(hover, { anchors: [chainEnd] }) : undefined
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

  const fontRoom = px(Math.max(10, Math.min(14, k * 0.22)))

  return (
    <div
      ref={ref}
      className="canvas-fill"
      style={{ cursor: ui.tool === 'select' || ui.tool === 'site' ? 'default' : 'crosshair' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} onPointerLeave={() => setHover(null)}>
        <defs>
          <pattern id="grid-minor" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
            <path d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`} fill="none" stroke="var(--plan-grid)" strokeWidth={px(1)} />
          </pattern>
          <pattern id="grid-major" width={gridStep * 5} height={gridStep * 5} patternUnits="userSpaceOnUse">
            <rect width={gridStep * 5} height={gridStep * 5} fill="url(#grid-minor)" />
            <path d={`M ${gridStep * 5} 0 L 0 0 0 ${gridStep * 5}`} fill="none" stroke="var(--plan-grid-major)" strokeWidth={px(1)} />
          </pattern>
          {/* joists at 400 mm centres, either way, and a stipple for a solid floor */}
          <pattern id="joists-x" width={0.4} height={0.4} patternUnits="userSpaceOnUse">
            <line x1={0} y1={0.2} x2={0.4} y2={0.2} stroke="var(--plan-joist)" strokeWidth={Math.max(0.047, px(1.2))} />
          </pattern>
          <pattern id="joists-y" width={0.4} height={0.4} patternUnits="userSpaceOnUse">
            <line x1={0.2} y1={0} x2={0.2} y2={0.4} stroke="var(--plan-joist)" strokeWidth={Math.max(0.047, px(1.2))} />
          </pattern>
          <pattern id="floor-solid" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
            <circle cx={0.12} cy={0.12} r={Math.max(0.02, px(0.9))} fill="var(--plan-joist)" />
            <circle cx={0.37} cy={0.37} r={Math.max(0.02, px(0.9))} fill="var(--plan-joist)" />
          </pattern>
        </defs>
        <g transform={`translate(${size.w / 2 - view.cx * k} ${size.h / 2 - view.cy * k}) scale(${k})`} style={{ ['--px' as string]: 1 / k }}>
          <rect x={view.cx - size.w / k} y={view.cy - size.h / k} width={(size.w / k) * 2} height={(size.h / k) * 2} fill="url(#grid-major)" />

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
            {below && !siteMode && drawRooms(below, false, true)}
            {drawRooms(level, true)}
            {ui.layers.structure &&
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
            {(level.stairs ?? []).map((st) => drawStair(st, level))}
            {ui.layers.labels &&
              level.rooms.map((r) => {
                const c0 = centroid(r.poly)
                const area = Math.abs(polyArea(r.poly))
                // A ceiling light usually sits dead centre: lift the name clear of it.
                const crowded = [...p.points, ...p.assets].some((it) => it.levelId === level.id && Math.hypot(it.x - c0.x, it.y - c0.y) < Math.max(0.45, fontRoom * 1.6))
                const c = crowded ? { x: c0.x, y: c0.y - Math.max(0.55, fontRoom * 2.7) } : c0
                return (
                  <g key={r.id}>
                    <text x={c.x} y={c.y} textAnchor="middle" fontSize={fontRoom} className="plan-room-label">
                      {r.name}
                    </text>
                    {k > 26 && (
                      <text x={c.x} y={c.y + fontRoom * 1.25} textAnchor="middle" fontSize={fontRoom * 0.8} className="plan-room-sub">
                        {area.toFixed(1)} m²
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
            {cables.map((c) => {
              if (hiddenCircuit(c.circuitId)) return null
              const isSel = sel?.t === 'cable' && sel.id === c.id
              const isHl = hl.has(c.id)
              // a switch drop is dashed, a switched feed dash-dotted, and anything with three cores is a double line
              const dash = c.role === 'switch' ? '5 4' : c.role === 'switched' ? '9 3 2 3' : undefined
              const w = (isSel ? 3 : 2) + (c.cores === 3 ? 2.6 : 0)
              return (
                <g key={c.id} data-hit={`cable:${c.id}`} style={{ cursor: 'pointer' }}>
                  {(isSel || isHl) && <path d={c.d} stroke={isHl ? 'var(--bad)' : '#fff'} strokeWidth={w + 5} opacity={0.55} vectorEffect="non-scaling-stroke" />}
                  <path d={c.d} stroke={c.color} strokeWidth={w} strokeDasharray={dash} vectorEffect="non-scaling-stroke" opacity={0.92} />
                  {c.cores === 3 && <path d={c.d} stroke="var(--plan-bg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                  <path d={c.d} stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" />
                  {c.cores === 3 && k > 55 && (
                    <text x={c.mid.x} y={c.mid.y - px(6)} textAnchor="middle" fontSize={px(9)} className="plan-cable-tag" fill={c.color}>
                      3C+E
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
            })}
          </g>

          {/* Items of the active level */}
          <g transform={bT(building)}>
            {ui.layers.assets &&
              p.assets
                .filter((a) => levelIds.has(a.levelId))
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
                  const kind = pointKind(pt.kind)
                  const wallM = kind.mount === 'wall'
                  const ox = wallM ? Math.cos(pt.angle) * sym * 1.05 : 0
                  const oy = wallM ? Math.sin(pt.angle) * sym * 1.05 : 0
                  const node: NodeRef = { t: 'p', id: pt.id }
                  const isSel = sel?.t === 'point' && sel.id === pt.id
                  const dim = hiddenCircuit(pt.circuitId)
                  const rotates = pt.kind.startsWith('socket') || pt.kind === 'commando' || pt.kind.includes('light') || pt.kind === 'floodlight'
                  const tgt = ui.target?.t === 'point' && ui.target.id === pt.id
                  return (
                    <g key={pt.id} data-hit={`point:${pt.id}`} transform={`translate(${pt.x + ox} ${pt.y + oy})`} style={{ cursor: 'pointer' }}>
                      {(isSel || isChain(node) || isConn(node) || tgt) && (
                        <circle r={sym * 1.9} fill={isChain(node) || isConn(node) ? 'var(--accent-soft)' : 'var(--blue-soft)'} stroke={isChain(node) || isConn(node) ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeDasharray={isSel ? undefined : '4 3'} />
                      )}
                      {!isSel && tied.ids.has(pt.id) && <circle r={sym * 1.7} fill="var(--tie-soft)" stroke="var(--tie)" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
                      <g transform={`rotate(${wallM && rotates ? deg(pt.angle) - 90 : 0}) scale(${sym})`}>
                        <PointSymbol kind={pt.kind} color={pt.circuitId ? circuitColor(pt.circuitId) : '#9aa7b8'} selected={isSel} dim={dim} />
                      </g>
                      <circle r={px(15)} fill="transparent" />
                      {ui.layers.switching && k > 24 && !dim && letters.has(pt.id) && (
                        <text x={sym * 1.25} y={sym * 1.5} fontSize={px(11.5)} className="plan-sw-letter">
                          {letters.get(pt.id)}
                        </text>
                      )}
                      {ui.layers.labels && k > 78 && pt.label && !dim && (
                        <text x={0} y={sym * 2.1} textAnchor="middle" fontSize={px(9.5)} className="plan-pt-label">
                          {pt.label}
                        </text>
                      )}
                    </g>
                  )
                })}
            {p.boards
              .filter((b) => levelIds.has(b.levelId))
              .map((b) => {
                const node: NodeRef = { t: 'b', id: b.id }
                const isSel = sel?.t === 'board' && sel.id === b.id
                const ox = Math.cos(b.angle) * sym * 1.0
                const oy = Math.sin(b.angle) * sym * 1.0
                return (
                  <g key={b.id} data-hit={`board:${b.id}`} transform={`translate(${b.x + ox} ${b.y + oy})`} style={{ cursor: 'pointer' }}>
                    {(isSel || isChain(node) || isConn(node)) && <circle r={sym * 2.1} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                    <g transform={`rotate(${deg(b.angle) - 90}) scale(${sym})`}>
                      <BoardSymbol selected={isSel} />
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
                const at = board ? wallPlace(hover, 1.6, 1.2) : placeFor(ui.placeKind, hover)
                const wallM = board || pointKind(ui.placeKind).mount === 'wall'
                const kd = ui.placeKind
                const rotates = board || kd.startsWith('socket') || kd === 'commando' || kd.includes('light') || kd === 'floodlight'
                return (
                  <g pointerEvents="none" opacity={0.6} transform={`translate(${at.x + (wallM ? Math.cos(at.angle) * sym * 1.05 : 0)} ${at.y + (wallM ? Math.sin(at.angle) * sym * 1.05 : 0)})`}>
                    <circle r={sym * 1.9} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                    <g transform={`rotate(${wallM && rotates ? deg(at.angle) - 90 : 0}) scale(${sym})`}>{board ? <BoardSymbol /> : <PointSymbol kind={kd} color="var(--accent)" />}</g>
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

            {/* A cable being drawn: from where it starts, round the corners tapped so far */}
            {ui.tool === 'connect' &&
              connectFrom &&
              (() => {
                const start = itemOf(p, connectFrom)
                if (!start || start.buildingId !== building.id) return null
                const from = corners.length ? corners[corners.length - 1] : v(start.x, start.y)
                const tip = hover ? square(snapV(hover, 0.05), [from]) : undefined
                const line = [v(start.x, start.y), ...corners, ...(tip ? [tip] : [])]
                return (
                  <g pointerEvents="none">
                    <polyline points={line.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
                    {corners.map((q, i) => (
                      <circle key={i} cx={q.x} cy={q.y} r={px(5)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                    ))}
                  </g>
                )
              })()}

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
              return (
                <g>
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
            const m = k > 80 ? 1 : k > 30 ? 2 : k > 12 ? 5 : 10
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

      {ui.tool === 'connect' && connectFrom && (
        <button
          className="btn primary float"
          style={{ left: '50%', top: 54, transform: 'translateX(-50%)' }}
          onClick={() => {
            setConnectFrom(null)
            setCorners([])
          }}
        >
          {corners.length ? `Cancel this cable (${corners.length} corner${corners.length === 1 ? '' : 's'})` : 'Cancel this cable'}
        </button>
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
      {ui.layers.structure && !siteMode && !ui.pickGroup && ui.tool === 'select' && (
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
      {ui.tool === 'wall' && poly.length > 0 && (
        <button className="btn primary float" style={{ left: '50%', top: 54, transform: 'translateX(-50%)' }} onClick={() => setPoly([])}>
          {poly.length > 1 ? 'Finish this run' : 'Cancel start point'}
        </button>
      )}
      {ui.tool === 'poly' && poly.length >= 3 && (
        <button className="btn primary float" style={{ left: '50%', top: 54, transform: 'translateX(-50%)' }} onClick={finishPoly}>
          Finish room ({poly.length} corners)
        </button>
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
