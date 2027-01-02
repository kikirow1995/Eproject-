// The plan: the building drawn from above, with everything in it, to look at and to draw on. This is the drawing itself and
// how it is moved about and zoomed; what a tap or a drag does with the tool in hand is in tools.ts, which 3D shares.

import { Maximize, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CABLE_TYPE } from '../elec/bs7671'
import { cableSize, ownSize } from '../elec/cables'
import { routeIssues, routeOf, tailPath, voidBand } from '../elec/routes'
import { atticLines, headTags } from '../geom/attic'
import { doorOpen } from '../geom/doors'
import { bbox, buildingFootprint, centroid, dist, fromSite, levelAbove, levelPoints, levelWalls, pointInPoly, snapV, stairCount, stairLayout, stairRise, toSite, v } from '../geom/geom'
import { wallsDrawn } from '../geom/glass'
import { enclosedRooms } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { kept } from '../geom/still'
import { wellOf } from '../geom/stairs'
import { ceilingJoists, floorType, roomJoists } from '../geom/voids'
import { FAN_SWEEP, pointKind } from '../model/catalog'
import { marksOver, sideOut } from '../model/doormarks'
import { levelAsItStands, useDoors } from '../model/doorway'
import { faceAt, frame } from '../model/faces'
import { cableMakeup, isSwitch, switchLetters, switchWays, tiedTo } from '../model/lighting'
import { NOTE_KIND, noteAt } from '../model/notes'
import { setIsOn, workingOf } from '../model/operate'
import { chainTail, sameNode } from '../model/ops'
import { fabricOf } from '../model/fabric'
import { isLinked, showsAsset, withFurniture } from '../model/site'
import { footprint, hangs } from '../model/stand'
import { useHints, useStore } from '../model/store'
import { traceCorners } from '../model/trace'
import type { Board, Building, ID, Level, NodeRef, Point, Vec2 } from '../model/types'
import { useShelfFor } from '../features/useShelf'
import { menuUp, useMenu } from '../features/things'
import { useSize } from '../ui/kit'
import { clearPlace, glide, roomLeft, shifted, whatIsOver, whenSettled, type MadeRoom, type View } from './clear'
import { DrawBars } from './DrawBars'
import { OtherBuilding, Roads, Rooms, StairMark, standsAt, Walls, wordsUp } from './Fabric'
import { Overhead } from './Glass'
import { Follow } from './Follow'
import { GardenDefs, GardenLayer } from './GardenLayer'
import { Handles, OutdoorHandles } from './Handles'
import { LitFabric, LitLine, LitMarks, onPlan, seenOf } from './LitMarks'
import { LookRing } from './LookRing'
import { guardTap, hitUnder, itemNear } from './hit'
import { flatInk } from './ink'
import { AssetItem, BoardItem, CableLine, NoteMark, PointItem, WishItem, type DrawnCable } from './Items'
import { OTHER, wishesOf } from '../model/wishes'
import { boardOff, faceOut, offWall, symSize, turnOf } from './marks'
import { KIT_NAMED_FROM, bandOf, blotsOf, kitOnScreen, kitSides, letterSides, onScreen, scalesOf } from './names'
import { PointerSet, isMouseWheel } from './pointers'
import { areaOf, drawnArea, holds, reaches, zoomWaits, type Area } from './reach'
import { RoomNames } from './RoomNames'
import { BoardSymbol, ObsSymbol, PointSymbol } from './symbols'
import { TurnThing } from './ThingMarks'
import { BuiltParts } from './Built'
import { PickedThing, Things, thingsOn } from './Things'
import { usePlanTools } from './tools'
import { Drawing } from './Tracing'
import { useScene } from '../features/scene'
import { beCamera } from '../features/camera'
import { useLights } from '../features/spotlight'
import { snapPlan } from './snap'
import { useTints } from './tints'

/** What a hand on the plan is doing: moving the drawing about, zooming it with two fingers, or using the tool in hand. */
type Hand =
  | { kind: 'pan'; sx: number; sy: number; view: View; moved: boolean; tapHit?: string | null }
  | { kind: 'pinch'; ids: [number, number]; d0: number; mx: number; my: number; view: View }
  | { kind: 'tool' }

/** The last jump to something found, and the last request to fit the screen, that were acted on — and where the plan was when it was last left. */
let jumped: object | undefined
let fittedFor: number | undefined
let lastView: { key: string; view: View } = { key: '', view: { cx: 0, cy: 0, k: 60 } }

/** What has a side of the drawing to itself for as long as it is up: the menu of furniture, and what is said and done in the scene of a job. */
const BESIDE = '.things:not([data-moved]), .scene-panel, .scene-bar'

/** As far out as the plan can be zoomed, in dots to the metre: a site a mile across still fits a phone. */
const MIN_K = 0.25
const MAX_K = 400
const clampK = (k: number) => Math.max(MIN_K, Math.min(MAX_K, k))

const deg = (r: number) => (r * 180) / Math.PI
/** Where the ground floor of a building reaches to, on the site. */
const outlines = new WeakMap<Building, Vec2[]>()
const outlineOf = (b: Building) => kept(outlines, b, () => levelPoints(b.levels[0], b).map((q) => toSite(b, q)))

export function PlanView() {
  const hints = useHints()
  const [ref, size] = useSize<HTMLDivElement>()
  const [view, setViewState] = useState<View>({ cx: 4.5, cy: 3.5, k: 60 })
  /** The view as it will be once this frame is drawn: several moves can arrive between two frames. */
  const viewRef = useRef<View>(view)
  /** The drawing is gliding from one place to another: anything else that moves it takes over. */
  const glideRef = useRef(0)
  /** Moved to make room for the details of something: once they are put away it goes back, unless a hand has moved it since. */
  const madeRoom = useRef<MadeRoom | null>(null)
  /** When it was last asked to be drawn again, and how long it then took to be on the screen, milliseconds. */
  const asked = useRef(0)
  const took = useRef(0)
  const redraw = useCallback(() => {
    asked.current = performance.now()
    setViewState(viewRef.current)
  }, [])
  useLayoutEffect(() => {
    const at = asked.current
    // the picture that comes of this has been made by the time that the one after it is begun
    if (at) requestAnimationFrame(() => setTimeout(() => (took.current = performance.now() - at)))
  }, [view])
  /**
   * Moving the plan about does not draw it again: the drawing that is there is slid across, and only when the hand
   * lifts (or the trackpad rests) is the view set down. A big site then moves as freely as an empty room.
   */
  const sceneRef = useRef<SVGGElement>(null)
  const gridRef = useRef<SVGRectElement>(null)
  const restTimer = useRef(0)
  const mostTimer = useRef(0)
  /** The part of the site that is in the drawing. */
  const area = useRef<Area | undefined>(undefined)
  const stopTimers = useCallback(() => {
    window.clearTimeout(restTimer.current)
    window.clearTimeout(mostTimer.current)
    restTimer.current = mostTimer.current = 0
  }, [])
  const setDown = useCallback(() => {
    stopTimers()
    redraw()
  }, [stopTimers, redraw])
  const landView = useCallback(() => {
    cancelAnimationFrame(glideRef.current)
    setDown()
  }, [setDown])
  /** `restMs`: set down once it has been still for so long. `mostMs`: and on the way, so long after it was first moved. */
  const slide = useCallback(
    (nv: View, restMs?: number, mostMs?: number) => {
      viewRef.current = nv
      const sz = sizeRef.current
      sceneRef.current?.setAttribute('transform', `translate(${sz.w / 2 - nv.cx * nv.k} ${sz.h / 2 - nv.cy * nv.k}) scale(${nv.k})`)
      for (const [name, to] of Object.entries({ x: nv.cx - sz.w / nv.k, y: nv.cy - sz.h / nv.k, width: (sz.w / nv.k) * 2, height: (sz.h / nv.k) * 2 })) gridRef.current?.setAttribute(name, String(to))
      const beyond = () => !!area.current && !holds(area.current, areaOf(viewRef.current, sz.w, sz.h))
      // further than anything has been drawn: that is put in before anybody sees it
      if (beyond())
        queueMicrotask(() => {
          if (beyond()) flushSync(setDown)
        })
      window.clearTimeout(restTimer.current)
      restTimer.current = restMs === undefined ? 0 : window.setTimeout(setDown, restMs)
      if (mostMs !== undefined && !mostTimer.current) mostTimer.current = window.setTimeout(setDown, mostMs)
    },
    [setDown],
  )
  const setView = useCallback(
    (next: View | ((vw: View) => View)) => {
      cancelAnimationFrame(glideRef.current)
      // slid there first: asked back to where it was last drawn before it had been set down anywhere else, there would be nothing for React to change
      slide(typeof next === 'function' ? next(viewRef.current) : next)
      setDown()
    },
    [slide, setDown],
  )
  /** Zooming slides the drawing in the same way: lettering and symbols come back to their proper size a few times a second, as far as the device can keep up with that. */
  const zoomTo = useCallback(
    (nv: View) => {
      const { rest, most } = zoomWaits(took.current)
      slide(nv, rest, most)
    },
    [slide],
  )
  useEffect(
    () => () => {
      cancelAnimationFrame(glideRef.current)
      stopTimers()
    },
    [stopTimers],
  )
  /** Set when a tap on the plan itself changes building: the view stays where it is. */
  const keepView = useRef(false)
  const ptrs = useRef(new PointerSet())
  const hand = useRef<Hand | null>(null)
  /** The pointer that a one-finger gesture belongs to. */
  const active = useRef<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const sizeRef = useRef(size)
  sizeRef.current = size

  /** Whether all of these are on the screen; and `clear` of what lies over the drawing. */
  const inSight = (pts: Vec2[], clear?: boolean) => {
    const vw = viewRef.current
    const [svg, toast] = [clear && svgRef.current, document.querySelector('.toast')?.getBoundingClientRect()]
    const box = svg && svg.getBoundingClientRect()
    const by = roomLeft(size.w, size.h, svg && box ? [...whatIsOver(svg), ...(toast ? [{ left: 0, right: size.w, top: toast.top - box.top, bottom: toast.bottom - box.top }] : [])] : [])
    return pts.every((q) => {
      const [x, y] = [(q.x - vw.cx) * vw.k + size.w / 2, (q.y - vw.cy) * vw.k + size.h / 2]
      return x > by.left && x < size.w - by.right && y > by.top && y < size.h - by.bottom
    })
  }

  // ── The tools, and what they are to know of this view ──
  const tools = usePlanTools({
    k: () => view.k,
    screen: (q) => {
      const vw = viewRef.current
      return { x: (q.x - vw.cx) * vw.k + size.w / 2, y: (q.y - vw.cy) * vw.k + size.h / 2 }
    },
    near: (at, not) => {
      const r = svgRef.current?.getBoundingClientRect()
      return r ? itemNear(svgRef.current, at.x + r.left, at.y + r.top, not) : null
    },
    goTo: (buildingId, levelId) => {
      // the plan stays where it is, though it is of another building now
      keepView.current = buildingId !== building.id
      useStore.getState().setUi({ buildingId, levelId })
    },
    // when the bar of the tool has gone, and what is said about it has come: neither is to lie over what has just been built
    whole: (pts) => void whenSettled(() => !inSight(pts, true) && fit()),
  })
  const { p, ui, building, level, below, siteMode, drawing, grounds, onGrounds, roads, gardens, voidView, held, sel, selRoom, selWell, selCable, selRoad, selGround } = tools
  const tints = useTints(p, ui.layers.finishes && ui.face === 'plan')
  const attic = useMemo(() => (level.attic ? atticLines(building, level, 1.5) : null), [building, level])
  /** Where the buildings stand, for the names in the garden to keep clear of. */
  const footprints = useMemo(() => p.buildings.flatMap((b) => (b.grounds ? [] : buildingFootprint(b).map((r) => r.map((q) => toSite(b, q))))), [p.buildings])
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
  const evXY = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  /** How far the drawing has been moved over, in dots, for the menu of furniture: that has a whole side of it for as long as it is up. */
  const leant = useRef(v(0, 0))
  const spare = () => roomLeft(size.w, size.h, whatIsOver(svgRef.current!, ui.through ? `${BESIDE}, .facebar` : BESIDE))
  const leanNow = () => {
    const r = spare()
    return v((r.left - r.right) / 2, (r.top - r.bottom) / 2)
  }

  /** What the scene of a job asked to be shown, and where that put the plan: it is there for as long as the plan has not been moved since. */
  const framed = useRef<{ f: NonNullable<typeof ui.focus>; to: View; by: number }>(undefined)
  /** Put a place in the middle of what is left of the screen, with so many metres of it to be seen. */
  const showThat = (f: NonNullable<typeof ui.focus>, slowly = false) => {
    const s = toSite(building, f.p)
    const r = spare()
    leant.current = v((r.left - r.right) / 2, (r.top - r.bottom) / 2)
    const k = f.w ? clampK(Math.min((size.w - r.left - r.right) / f.w, f.h ? (size.h - r.top - r.bottom) / f.h : Infinity)) : Math.max(viewRef.current.k, 70)
    const to = shifted({ cx: s.x, cy: s.y, k }, v(0, 0), leant.current)
    framed.current = f.w ? { f, to, by: performance.now() + 260 } : undefined
    cancelAnimationFrame(glideRef.current)
    if (slowly) glide(glideRef, viewRef.current, to, slide, () => landView?.())
    else setView(to)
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
      // a door that opens outwards is part of the drawing too, and so is a bay
      for (const o of lv.openings) for (const q of marksOver(o, 0.13, sideOut(levelWalls(lv), o)) ?? (o.kind === 'door' ? doorOpen(o) : [])) pts.push(toSite(b, q))
      // and what holds up the storey over it, which may stand outside of the walls
      for (const a of now.assets) if (a.levelId === lv.id && fabricOf(a)) pts.push(...footprint(a).map((q) => toSite(b, q)))
    }
    if (wide) {
      for (const r of now.roads ?? []) pts.push(...r.pts)
      for (const g of now.ground ?? []) pts.push(...g.pts)
      if (grounds) for (const it of [...now.points, ...now.boards]) if (it.buildingId === grounds.id) pts.push(toSite(grounds, v(it.x, it.y)))
      const { layers } = useStore.getState().ui
      if (grounds) for (const a of now.assets) if (a.buildingId === grounds.id && showsAsset(a, layers)) pts.push(...footprint(a).map((q) => toSite(grounds, q)))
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
    const scale = () => Math.max(MIN_K, Math.min(140, Math.min((size.w - pad * 2 - left - right) / Math.max(1, bb.maxX - bb.minX), (size.h - padY * 2 - top - below) / Math.max(1, bb.maxY - bb.minY))))
    const host = svgRef.current?.closest('.workspace')
    if (host) {
      const tight = size.w < 760 || size.h < 480
      const box = host.getBoundingClientRect()
      for (const el of [...host.querySelectorAll(`.dock, .things:not([data-moved]), .tray, .wirebar, .inspector, .facebar, .float.hint${size.w >= 760 && size.h < 480 ? ', .levelpills' : ''}`), ...document.querySelectorAll('.toast')]) {
        const r = el.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) continue
        if (el.matches('.levelpills')) left = Math.max(left, r.right - box.left)
        else if (r.width > box.width * 0.5 || el.matches('.facebar, .hint, .tray, .wirebar, .toast')) {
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
      padY = size.h < 420 ? 12 : tight ? 24 : below ? 30 : 60
      // An upright phone has a column of buttons down the right, and little on the left: the drawing stands beside them,
      // the same size, and not under them. The storeys are at the top on the left: a drawing that goes up as far as that
      // is made a little smaller to be clear of them too, where there is the width for it.
      if (size.w < 760 && size.h >= 480) {
        const columns = whatIsOver(svgRef.current!).filter((r) => r.right - r.left < 64)
        const more = Math.max(0, Math.min(10 - pad + Math.max(0, ...columns.filter((r) => r.right > size.w - 30).map((r) => size.w - r.left)), pad - 20))
        right += more
        left -= more
        const storeys = columns.find((r) => r.left < 30 && r.top < size.h / 2)
        const high = (size.h + top - below - (bb.maxY - bb.minY) * scale()) / 2
        if (storeys && size.w >= 380 && high < storeys.bottom + 8) left = storeys.right + 8 - pad
      }
    }
    const k = scale()
    setView({ cx: (bb.minX + bb.maxX) / 2 + (right - left) / 2 / k, cy: (bb.minY + bb.maxY) / 2 + (below - top) / 2 / k, k })
    leant.current = leanNow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, building.id, level.id, siteMode])

  // Fit once for each building looked at. Not again when the screen changes size (a panel opening, the
  // keyboard coming up, a phone turning): the plan stays where it was put.
  const fitted = useRef('')
  /** Nothing is drawn until it is known where: a big plan is not worked out for a view that nobody is to see. */
  const [placed, setPlaced] = useState(false)
  useEffect(() => {
    if (!size.w || !size.h) return
    const key = `${p.id}:${building.id}:${siteMode}`
    if (fitted.current === key) return
    const back = !fitted.current && lastView.key === key ? lastView.view : undefined
    fitted.current = key
    setPlaced(true)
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
      if (fitted.current) lastView = { key: fitted.current, view: shifted(viewRef.current, leant.current, v(0, 0)) }
    },
    [],
  )
  // what is in the middle goes to the middle of what the menu leaves, and back again when it is put away. And what is said of a job
  // has a part of it as well, wherever that has been put: for as long as a scene is looked at as it was made, all of it stays in what is left
  const menu = menuUp(ui)
  const folded = useMenu((s) => s.folded)
  const words = useScene((s) => s.box)
  const making = !!ui.through?.edit
  const begun = useRef(false)
  useEffect(
    () =>
      whenSettled(() => {
        if (!svgRef.current || !placed) return
        const first = making && !!words && !begun.current
        begun.current = making && !!words
        // where it was put, or still on its way there
        if (framed.current && (framed.current.to === viewRef.current || performance.now() < framed.current.by)) return showThat(framed.current.f, true)
        // a job has just been begun with the whole storey to be seen: it still is, as big as it can be in what the words of it leave
        const all = first ? levelPoints(level, building).map((q) => toSite(building, q)) : []
        if (all.length && inSight(all)) {
          const [b, r, k] = [bbox(all), spare(), viewRef.current.k]
          return showThat({ p: fromSite(building, v((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2)), w: Math.max((b.maxX - b.minX) * 1.06, (size.w - r.left - r.right) / k), h: (b.maxY - b.minY) * 1.06, nonce: 0 }, true)
        }
        const was = leant.current
        leant.current = leanNow()
        if (was.x !== leant.current.x || was.y !== leant.current.y) glide(glideRef, viewRef.current, shifted(viewRef.current, was, leant.current), slide, landView)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [menu, folded, words, making, placed, size.w, size.h],
  )

  useEffect(() => {
    if (!size.w || !size.h || ui.fitNonce === fittedFor) return
    fittedFor = ui.fitNonce
    if (ui.fitNonce) fit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.fitNonce, size.w > 0 && size.h > 0])

  // a conservatory goes against an outside wall, and what comes with it lies over some of them on a small screen: where all of the house was to be seen, it still is
  useEffect(() => {
    if (ui.tool !== 'conservatory' && ui.tool !== 'part') return
    return whenSettled(() => {
      const all = levelPoints(level, building).map((q) => toSite(building, q))
      if (inSight(all) && !inSight(all, true)) fit()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.tool])

  useEffect(() => {
    // each jump is made once: coming back to the plan later does not make it again
    if (!ui.focus || !size.w || ui.focus === jumped) return
    jumped = ui.focus
    showThat(ui.focus, !!ui.through && onShow.current === `${building.id} ${level.id}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.focus?.nonce, size.w > 0])
  const onShow = useRef('')
  useEffect(() => {
    onShow.current = `${building.id} ${level.id}`
  }, [building.id, level.id])

  // a picture can be taken of it, for a scene of a job
  const shown = useRef({ size, buildingId: building.id, levelId: level.id, face: ui.face, spare })
  shown.current = { size, buildingId: building.id, levelId: level.id, face: ui.face, spare }
  useEffect(
    () =>
      beCamera({
        view: 'plan',
        size: () => shown.current.size,
        take: () => (svgRef.current ? snapPlan(svgRef.current) : null),
        spare: () => shown.current.spare(),
        going: () => {
          const f = useStore.getState().ui.focus
          return (!!f && f !== jumped) || (!!framed.current && performance.now() < framed.current.by)
        },
        arrive: () => {
          const to = framed.current?.to
          if (!to || viewRef.current === to) return
          cancelAnimationFrame(glideRef.current)
          setView(to)
        },
        // what is in the middle of what is left of the screen, and how much of it there is to be seen there
        from: () => {
          const { size: s, face, spare: left, ...where } = shown.current
          const { cx, cy, k } = viewRef.current
          const b = useStore.getState().project?.buildings.find((x) => x.id === where.buildingId)
          const r = left()
          return b && { mode: '2d', ...where, ...(face === 'ceiling' || face === 'floor' ? { face } : {}), ...fromSite(b, v(cx + (r.left - r.right) / 2 / k, cy + (r.top - r.bottom) / 2 / k)), w: (s.w - r.left - r.right) / k, h: (s.h - r.top - r.bottom) / k }
        },
      }),
    [],
  )

  // ── Pointer handling ──
  const hitOf = (e: React.PointerEvent): string | null => {
    if (ui.tool !== 'site') return hitUnder(e)
    // laying out the site: whatever is in a building — a room, a door, a socket — is the building
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      const g = el.closest?.('[data-hit^="building:"], [data-hit^="road:"], [data-hit^="ground:"], [data-hit^="rv:"]')
      if (g && svgRef.current?.contains(g)) return g.getAttribute('data-hit')
    }
    return null
  }

  /** The pointer has gone without finishing what it had begun: `keep` where it was only the letting go that was missed. */
  const abandon = (keep = false) => {
    tools.drop(keep)
    hand.current = null
    active.current = null
    landView()
  }
  /** After a pointer has gone: a pinch carries on as a one-finger move, anything else of that pointer's is dropped. */
  const settle = (goneId?: number, keep = false) => {
    const g = hand.current
    if (!g) return
    if (g.kind === 'pinch') {
      const a = ptrs.current.get(g.ids[0])
      const b = ptrs.current.get(g.ids[1])
      if (a && b) return
      const rest = a ?? b
      if (rest) {
        // the finger that stays carries on moving the plan, and is not taken for a tap when it lifts
        hand.current = { kind: 'pan', sx: rest.x, sy: rest.y, view: viewRef.current, moved: true }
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
      if (hand.current && hand.current.kind !== 'pinch') abandon()
      hand.current = { kind: 'pinch', ids: [a.id, b.id], d0: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, view: viewRef.current }
      active.current = null
      return
    }
    active.current = e.pointerId
    if (e.button === 1 || e.button === 2) {
      hand.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: true }
      return
    }
    const hit = hitOf(e)
    // with a finger, a drag moves the plan, wherever it begins — but for what has been chosen first with a tap
    if (tools.down({ x, y, site: toSiteXY(x, y), hit }, e.pointerType === 'touch')) hand.current = { kind: 'tool' }
    else hand.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, tapHit: hit }
  }

  const onMove = (e: React.PointerEvent) => {
    const { x, y } = evXY(e)
    if (e.pointerType === 'pen') ptrs.current.penSeen(performance.now())
    ptrs.current.move(e.pointerId, x, y, performance.now())
    const g = hand.current
    if (!g) {
      if (e.pointerType === 'mouse' && tools.usesHover()) tools.mouse.move(fromSite(building, toSiteXY(x, y)))
      return
    }
    if (g.kind === 'pinch') {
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
    // only the pointer that began a gesture carries it on
    if (e.pointerId !== active.current) return
    // a mouse button let go where the plan was not told: stop, rather than drag on with nothing held
    if (e.pointerType === 'mouse' && e.buttons === 0) return abandon(true)
    if (g.kind === 'tool') return tools.move({ x, y, site: toSiteXY(x, y), hit: null })
    // a press that has only wavered is still a tap
    if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
    g.moved = true
    slide({ ...g.view, cx: g.view.cx - (x - g.sx) / g.view.k, cy: g.view.cy - (y - g.sy) / g.view.k })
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
    const g = hand.current
    if (!g) return
    if (g.kind === 'pinch') return settle(e.pointerId)
    if (e.pointerId !== active.current) return
    hand.current = null
    active.current = null
    if (g.kind === 'tool') tools.up({ x, y, site: toSiteXY(x, y), hit: document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-hit]')?.getAttribute('data-hit') ?? null })
    else if (g.moved) landView()
    else tools.tapAt({ x, y, site: toSiteXY(x, y), hit: g.tapHit ?? null })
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
    // zoomed in on the page itself, it is the page that two fingers are for
    const page = () => document.documentElement.classList.contains('zoomed')
    const gStart = (e: Event) => {
      if (page()) return
      e.preventDefault()
      k0 = viewRef.current.k
    }
    const gChange = (e: Event) => {
      if (page()) return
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
    // something beside this is being used: a mouse may be let go over there, and nobody here is told. A finger that is
    // down here stays down, and goes on with what it was doing
    const beside = () => {
      if (!ptrs.current.all().some((q) => q.type === 'mouse')) return
      ptrs.current.clear('mouse')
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
    window.addEventListener('blur', beside)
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
      window.removeEventListener('blur', beside)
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
  const reach = (area.current = drawnArea(area.current, view, size.w, size.h))
  /** Whether something in a building is near enough to what can be seen to be drawn. `words`: how many letters there are beside it, which reach further than it does itself. */
  const near = (b: Building, it: Vec2, words = 0, more = FAN_SWEEP) => reaches(reach, [toSite(b, it)], px(40 + 7 * words) + more)
  const ink = flatInk(k)
  const hiddenCircuit = (id?: ID) => !!id && (ui.solo ? ui.solo !== id : !!ui.hidden[id])
  /** What the scene of a job points out is there to be seen whatever has been put out of sight; and where it is that alone, the rest is not, or is as faint as can be. */
  const lights = useLights()
  const alone = lights?.only
  const shownCable = (c: { id: ID; circuitId: ID }) => !!lights?.cables.has(c.id) || (!alone && ui.layers.cables && !hiddenCircuit(c.circuitId))
  const faint = (t: 'points' | 'boards' | 'assets', id: ID) => !!alone && !alone[t].has(id)
  const noCables = !ui.layers.cables && !lights?.cables.size
  const colors = useMemo(() => new Map(p.circuits.map((c) => [c.id, c.color])), [p.circuits])
  const doors = useDoors()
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
  const beyond = useMemo(() => new Set(extra.flatMap((x) => [...x.points, ...x.boards].map((it) => it.id))), [extra])
  const lit = useMemo(() => (lights ? onPlan(p, lights, building, level, k, beyond) : undefined), [p, lights, building, level, k, beyond])
  // what is said beside them keeps to what can be seen
  const over = useMemo(() => (lit?.said.length && svgRef.current ? roomLeft(size.w, size.h, whatIsOver(svgRef.current, `${BESIDE}, .facebar`)) : undefined), [lit, size.w, size.h, words]) // eslint-disable-line react-hooks/exhaustive-deps

  // The runs at an accessory are set side by side — wide enough apart to tell them from one another at this zoom.
  const spread = k > 160 ? 0.06 : k > 110 ? 0.09 : k > 75 ? 0.13 : k > 50 ? 0.19 : 0.27
  const moving = !!held
  const drawnBefore = useRef(new Map<ID, { of: unknown[]; look: unknown[]; drawn: DrawnCable }>())
  /** What is wired to what, and what each thing is: with no change in that, a cable has the cores it had. */
  const wired = useMemo(() => p.points.map((x) => `${x.id}${x.kind}${x.circuitId}`).join() + p.cables.map((c) => `${c.id}${c.a.id}${c.b.id}${c.role}${c.circuitId}`).join(), [p.points, p.cables])
  const cables = useMemo(() => {
    if (noCables) return []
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
      if (moving && was && was.of.every((x, i) => x === of[i])) {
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
      const drawn: DrawnCable = { id: c.id, d: 'M' + pts.map((q) => `${q.x.toFixed(3)} ${q.y.toFixed(3)}`).join(' L'), pts, dIn, risers, color: circuit.color, role: c.role, cores: made.cores, tag, circuitId: circuit.id, issue, mid }
      after.set(c.id, { of, look, drawn })
      out.push(drawn)
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.cables, p.points, p.boards, p.circuits, p.buildings, level.id, noCables, siteMode, spread, voidView, hints, moving])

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

  // The letter each light and switch goes by, and what is tied to whatever is selected. Letters and names do not hop
  // from side to side while an item is dragged past them: they are set out again when it comes to rest.
  const rest = held && !held.walls ? held.was : p
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const letters = useMemo(() => switchLetters(rest), [rest.switching, rest.points])
  const zoomed = bandOf(k)
  const sides = useMemo(() => {
    const here = <T extends { levelId: ID }>(list: T[]) => (placed ? list.filter((x) => x.levelId === level.id) : [])
    return letterSides(level, here(rest.points), here(rest.boards), symSize(scalesOf(zoomed)[0]), onScreen(zoomed, letters))
  }, [rest.points, rest.boards, level, letters, zoomed, placed])
  // the furniture is drawn under everything, and no name has to keep clear of it
  const shelf = useShelfFor(p)
  const equipment = useMemo(() => rest.assets.filter((a) => !isLinked(a) && !withFurniture(a)), [rest.assets])
  const things = useMemo(() => {
    if (!ui.layers.furniture || voidView === 'floor') return []
    const all = thingsOn(p, level.id)
    // what hangs from the ceiling is seen up there as well
    return voidView ? all.filter(({ a, spec }) => spec?.stands === 'ceiling' || hangs(a, level)) : all
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.assets, p.lib, shelf, level, ui.layers.furniture, voidView])
  const kit = useMemo(() => {
    const here = <T extends { levelId: ID }>(list: T[]) => list.filter((x) => x.levelId === level.id)
    const named = placed ? kitOnScreen(zoomed) : undefined
    const all = named ? here(equipment) : []
    const sym = symSize(scalesOf(zoomed)[0])
    return named && all.length ? kitSides(level, all, blotsOf(building, level, here(rest.points), here(rest.boards), sym, { ...onScreen(zoomed, letters), sides }), sym, named) : new Map<ID, number>()
  }, [equipment, rest.points, rest.boards, building, level, letters, sides, zoomed, placed])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ways = useMemo(() => switchWays(p), [p.switching])
  const tied = useMemo(() => {
    const { ids, ties } = tiedTo(p, sel?.t === 'point' ? sel.id : undefined, ui.pickGroup)
    const at = (id: ID) => p.points.find((x) => x.id === id && x.levelId === level.id && x.buildingId === building.id)
    return { ids, arcs: ties.flatMap(([s, l]) => ((a, b) => (a && b ? [{ a, b, key: `${s}:${l}` }] : []))(at(s), at(l))) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.switching, p.points, sel, ui.pickGroup, level.id, building.id])

  // looking at a ceiling or under a floor always shows the joists of that space
  const joistSide = voidView ?? ui.joistSide
  const joistLevel = joistSide === 'ceiling' ? levelAbove(building, level) : level

  const targetId = (t: 'room' | 'stair' | 'point') => (ui.target?.t === t ? ui.target.id : undefined)
  const gridStep = k > 45 ? 0.5 : k > 14 ? 1 : k > 4 ? 5 : k > 1 ? 25 : 100
  const chainNode = ui.tool === 'point' && !ui.autoWire && ui.activeCircuitId ? ui.chainFrom ?? chainTail(p, ui.activeCircuitId) : undefined
  /** The next item will be wired from it, or a cable is being drawn from it. */
  const isFrom = (n: NodeRef) => (!!chainNode && sameNode(chainNode, n)) || (!!ui.cableDraft && ui.tool === 'connect' && sameNode(ui.cableDraft.from, n))
  const hl = new Set(ui.highlightCables)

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

  /** Slides the drawing, if it has to be, for a place on the site to be clear of whatever lies over it. */
  const bringClear = (q: Vec2 | undefined, forNow = false) => {
    const svg = svgRef.current
    if (!q || !svg || hand.current) return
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
  const lastDown = tools.newest
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => bringClear(lastDown), [lastDown?.x, lastDown?.y])
  // nor do the details of something that has been picked lie over the thing itself, also where the plan is brought to it once more
  const pickedId = sel && 'id' in sel ? `${sel.t}:${sel.id}` : ''
  useEffect(() => {
    if (!pickedId || !sel) {
      const was = madeRoom.current
      madeRoom.current = null
      if (was && viewRef.current === was.to && !hand.current) glide(glideRef, was.to, was.from, slide, landView)
      return
    }
    return whenSettled(() => {
      const now = useStore.getState().project
      const id = pickedId.slice(sel.t.length + 1)
      const note = sel.t === 'note' ? now?.notebook?.find((x) => x.id === id) : undefined
      const it = now && (note ? noteAt(now, note) : (sel.t === 'point' ? now.points : sel.t === 'board' ? now.boards : sel.t === 'asset' ? now.assets : sel.t === 'obs' ? now.observations : sel.t === 'wish' ? (now.wishes ?? []) : []).find((x) => x.id === id))
      if (it?.x !== undefined && it.y !== undefined && it.levelId === level.id) return bringClear(toSite(building, v(it.x, it.y)), true)
      const on = sel.t === 'opening' ? level.openings.find((x) => x.id === id) : undefined
      if (on) return bringClear(toSite(building, v(on.x, on.y)), true)
      // stairs are clear of a panel under them or to the right of them once this corner of them is
      if (sel.t === 'stair') {
        const st = (level.stairs ?? []).find((x) => x.id === id)
        const all = [...(st ? stairLayout(st, stairCount(st, stairRise(building, level, st))).outline : []), ...(selWell?.well ?? [])]
        if (all.length) return bringClear(toSite(building, v(bbox(all).maxX, bbox(all).maxY)), true)
      }
      // a cable, a wall or a room is not in any one place: where it was tapped is the part being looked at
      const tap = tools.tapped.current
      if (tap && performance.now() - tap.when < 700) bringClear(tap.at, true)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedId, ui.focus?.nonce])

  const className = `canvas-fill ${voidView ? `plan-void ${voidView}` : ''}`
  if (!placed)
    return (
      <div ref={ref} className={className}>
        <svg ref={svgRef} />
      </div>
    )
  return (
    <div
      ref={ref}
      className={className}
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
        onPointerLeave={() => tools.mouse.move(null)}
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
          {!voidView && <GardenLayer list={gardens} over={footprints} selId={selGround?.id} hit={gardenLive && ui.tool !== 'ground' && ui.tool !== 'road'} k={k} labels={ui.layers.labels} dim={!gardenLive} tints={tints} />}

          {roads.length > 0 && <Roads list={roads} live={onGrounds || siteMode} sel={selRoad?.id} k={k} labels={ui.layers.labels} tints={tints} />}

          {/* Other buildings for context */}
          {p.buildings
            .filter((b) => b.id !== building.id && reaches(reach, outlineOf(b), px(40 + 4 * b.name.length) + 0.5))
            .map((b) => (
              <OtherBuilding key={b.id} b={b} hit={siteMode ? `building:${b.id}` : `other:${b.id}`} k={k} />
            ))}

          {/* Active building */}
          <g transform={standsAt(building)} {...wordsUp(building)} data-hit={siteMode ? `building:${building.id}` : undefined}>
            {drawing && !drawing.hidden && !siteMode && !voidView && <Drawing u={drawing} />}
            {below && !siteMode && <Rooms level={below} as="below" />}
            <Rooms level={level} as="here" sel={selRoom?.id} naming={ui.labelRoom} target={targetId('room')} tints={tints} />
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
            {/* whatever is being drawn or put in goes through the furniture, to the room that it is in */}
            {things.length > 0 && (
              <g pointerEvents={ui.pickWall || !['select', 'asset', 'obs', 'note', 'explain', 'wish'].includes(ui.tool) ? 'none' : undefined}>
                <Things list={things} k={scalesOf(zoomed)[0]} named={ui.layers.labels} picked={sel?.t === 'asset' ? sel.id : undefined} shown={(a) => near(building, a, 0, Math.max(a.w, a.d))} />
              </g>
            )}
            {!siteMode &&
              below &&
              (below.stairs ?? []).map((st) => {
                const well = wellOf(building, below, st)
                return well && <StairMark key={st.id} st={st} rise={stairRise(building, below, st)} k={k} well={well} live={ui.tool === 'select'} sel={sel?.t === 'stair' && sel.id === st.id} />
              })}
            <Walls walls={wallsDrawn(level)} openings={levelAsItStands(level, doors).openings} pick={ui.tool === 'select' || ui.tool === 'note' || ui.tool === 'explain' ? level.walls : undefined} sel={sel?.t === 'opening' ? sel.id : undefined} k={k} />
            {!siteMode && voidView !== 'floor' && (
              <g pointerEvents={ui.pickWall || !['select', 'asset', 'obs', 'note', 'explain', 'wish', 'point', 'board'].includes(ui.tool) ? 'none' : undefined}>
                <BuiltParts p={p} level={level} k={k} picked={sel?.t === 'asset' ? sel.id : undefined} ceiling={voidView === 'ceiling'} />
              </g>
            )}
            <Overhead building={building} level={level} />
            {attic &&
              headTags(attic.head, px(84), px(11), roofForm(building)?.holes.filter((h) => level.roofWindows?.some((w) => w.id === h.id)).map((h) => h.foot)).map(({ at: q, up }, i) => (
                <text key={`ht${i}`} transform={`translate(${q.x} ${q.y})${up ? ' rotate(-90)' : ''}`} textAnchor="middle" fontSize={px(9.5)} className="plan-headroom-tag" pointerEvents="none">
                  1.5 m headroom
                </text>
              ))}
            {(level.stairs ?? []).map((st) => <StairMark key={st.id} st={st} rise={stairRise(building, level, st)} k={k} live sel={sel?.t === 'stair' && sel.id === st.id} target={targetId('stair') === st.id} />)}
          </g>

          {/* Cables (site coordinates) */}
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            {lights && <g transform={standsAt(building)}><LitFabric lights={lights} level={level} k={k} /></g>}
            {cables.map((c) => (!shownCable(c) || !(reaches(reach, c.pts, px(80)) || (sel?.t === 'cable' && sel.id === c.id) || hl.has(c.id)) ? null : <CableLine key={c.id} c={c} k={k} selected={sel?.t === 'cable' && sel.id === c.id} lit={!working && hl.has(c.id)} inVoid={!!voidView} work={working?.hot.has(c.id) ? 'hot' : working?.dead.has(c.circuitId) ? 'dead' : undefined} />))}
            {lights && cables.map((c) => lights.cables.has(c.id) && <LitLine key={c.id} d={voidView ? c.dIn : c.d} />)}
            {/* where each run comes into the space being looked at: up a wall from the room, or down from the storey above */}
            {voidView &&
              cables.map((c) =>
                !shownCable(c) || !reaches(reach, c.pts, px(80))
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
              // taken up again: it is drawn as the cable in hand
              if (alone || ui.cableDraft?.tailId === t.id) return null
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
            <g key={x.b.id} transform={standsAt(x.b)} {...wordsUp(x.b)} opacity={0.92}>
              {(ui.layers.points || !!lights?.points.size) &&
                x.points.map((pt) => {
                  if (!ui.layers.points && !lights!.points.has(pt.id)) return null
                  const dim = alone ? faint('points', pt.id) : hiddenCircuit(pt.circuitId) && !lights?.points.has(pt.id)
                  // the light of a lamp out there reaches three metres
                  if (!near(x.b, pt, pt.label?.length, 3)) return null
                  return (
                    <g key={pt.id} data-hit={`point:${pt.id}`} transform={`translate(${pt.x} ${pt.y})`} style={{ cursor: 'pointer' }}>
                      {isFrom({ t: 'p', id: pt.id }) && <circle r={sym * 1.9} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                      {working?.lit.has(pt.id) && <circle r={3} fill="url(#op-glow)" pointerEvents="none" />}
                      <g transform={`scale(${sym})`} opacity={workOf(pt) === 'dead' ? 0.35 : undefined}>
                        <PointSymbol kind={pt.kind} color={pt.circuitId ? circuitColor(pt.circuitId) : '#9aa7b8'} dim={dim} turn={turnOf(pt.kind, pt.angle)} way={ways.get(pt.id)} />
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
                if (!near(x.b, b, b.name.length)) return null
                const on = x.b.levels.find((l) => l.id === b.levelId)
                return <BoardItem key={b.id} b={b} k={k} out={on ? faceOut(on, b) : 0} from={isFrom({ t: 'b', id: b.id })} named={ui.layers.labels && k > 14} />
              })}
            </g>
          ))}

          {/* What is being laid out of doors, and the corners of what is selected there */}
          <OutdoorHandles t={tools} ink={ink} live={gardenLive} />

          {/* Choosing a wall to look at: the one a tap would pick, and the side it would be seen from */}
          {ui.pickWall && (
            <Follow mouse={tools.mouse}>
              {(at) => {
                const w = at && faceAt(level, at)
                if (!w) return null
                const f = frame(w)
                const m = v((f.a.x + f.b.x) / 2, (f.a.y + f.b.y) / 2)
                const eye = v(m.x + f.n.x * px(34), m.y + f.n.y * px(34))
                const tip = v(m.x + f.n.x * px(9), m.y + f.n.y * px(9))
                return (
                  <g transform={standsAt(building)} pointerEvents="none">
                    <line x1={f.a.x} y1={f.a.y} x2={f.b.x} y2={f.b.y} stroke="var(--accent)" strokeWidth={6} strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity={0.85} />
                    <line x1={eye.x} y1={eye.y} x2={tip.x} y2={tip.y} stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <circle cx={eye.x} cy={eye.y} r={px(6)} fill="var(--accent)" stroke="var(--plan-bg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                  </g>
                )
              }}
            </Follow>
          )}

          {/* Items of the active level */}
          <g transform={standsAt(building)} {...wordsUp(building)}>
            {(ui.layers.assets || ui.layers.furniture || !!lights?.assets.size) &&
              p.assets
                .filter((a) => levelIds.has(a.levelId) && !a.lib && !faint('assets', a.id) && (showsAsset(a, ui.layers) || (!!lights?.assets.has(a.id) && !isLinked(a))) && (!voidView || (voidView === 'ceiling' && hangs(a, level))) && ((sel?.t === 'asset' && sel.id === a.id) || near(building, a, a.name.length, Math.max(a.w, a.d))))
                .map((a) => <AssetItem key={a.id} a={a} k={k} selected={sel?.t === 'asset' && sel.id === a.id} named={ui.layers.labels && k > KIT_NAMED_FROM} side={kit.get(a.id)} />)}
            {(ui.layers.points || !!lights?.points.size) &&
              p.points
                .filter((pt) => levelIds.has(pt.levelId) && (ui.layers.points || lights!.points.has(pt.id)) && ((sel?.t === 'point' && sel.id === pt.id) || near(building, pt, pt.label?.length)))
                .map((pt) => {
                  const dim = alone ? faint('points', pt.id) : hiddenCircuit(pt.circuitId) && !lights?.points.has(pt.id)
                  return (
                    <PointItem
                      key={pt.id}
                      pt={pt}
                      k={k}
                      color={pt.circuitId ? circuitColor(pt.circuitId) : '#9aa7b8'}
                      dim={dim}
                      selected={sel?.t === 'point' && sel.id === pt.id}
                      from={isFrom({ t: 'p', id: pt.id })}
                      target={targetId('point') === pt.id}
                      tied={tied.ids.has(pt.id)}
                      letter={ui.layers.switching && k > 24 && !dim ? letters.get(pt.id) : undefined}
                      side={sides.get(pt.id)}
                      way={ways.get(pt.id)}
                      out={faceOut(level, pt)}
                      labels={ui.layers.labels}
                      inVoid={!!voidView}
                      work={workOf(pt)}
                      spin={working?.spin.has(pt.id)}
                    />
                  )
                })}
            {p.boards
              .filter((b) => levelIds.has(b.levelId) && ((sel?.t === 'board' && sel.id === b.id) || near(building, b, b.name.length)))
              .map((b) => <BoardItem key={b.id} b={b} k={k} dim={faint('boards', b.id)} out={faceOut(level, b)} selected={sel?.t === 'board' && sel.id === b.id} from={isFrom({ t: 'b', id: b.id })} named={ui.layers.labels && k > 40} />)}
            {ui.layers.labels && <RoomNames building={building} level={level} k={k} points={p.points} boards={p.boards} assets={equipment} cables={cables} letters={ui.layers.switching ? letters : undefined} sides={sides} kit={kit} still={moving} />}
            {p.assets.filter((a) => sel?.t === 'asset' && sel.id === a.id && a.levelId === level.id && (things.some((x) => x.a === a) || fabricOf(a))).map((a) => <PickedThing key={a.id} a={a} k={k} />)}
            {(ui.tool === 'point' || ui.tool === 'board' || (ui.tool === 'wish' && ui.placeKind !== OTHER)) && (
              <Follow mouse={tools.mouse}>
                {(under) => {
                  if (!under) return null
                  // where the held item would land if the mouse were clicked now
                  const board = ui.tool === 'board'
                  const pillar = board && onGrounds
                  const at = pillar ? { ...snapV(under, 0.05), angle: 0 } : board ? tools.wallPlace(under, 1.6, 1.2) : tools.placeFor(ui.placeKind, under)
                  const kd = ui.placeKind
                  const out = faceOut(level, at)
                  const off = board ? boardOff({ kind: pillar ? 'feeder-pillar' : undefined, angle: at.angle }, sym, out) : offWall(kd, at.angle, sym, out)
                  return (
                    <g pointerEvents="none" opacity={0.6} transform={`translate(${at.x + off.x} ${at.y + off.y})`}>
                      <circle r={sym * 1.9} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                      <g transform={`rotate(${board && !pillar ? deg(at.angle) - 90 : 0}) scale(${sym})`}>{board ? <BoardSymbol pillar={pillar} /> : <PointSymbol kind={kd} color="var(--accent)" turn={turnOf(kd, at.angle)} />}</g>
                    </g>
                  )
                }}
              </Follow>
            )}
            {ui.layers.obs &&
              p.observations
                .filter((o) => o.levelId && levelIds.has(o.levelId) && o.x !== undefined && !o.resolved && near(building, v(o.x, o.y ?? 0)))
                .map((o) => (
                  <g key={o.id} data-hit={`obs:${o.id}`} transform={`translate(${o.x} ${o.y}) scale(${sym * 1.15})`} style={{ cursor: 'pointer' }}>
                    <ObsSymbol code={o.code || '?'} selected={sel?.t === 'obs' && sel.id === o.id} />
                  </g>
                ))}
            {ui.layers.obs &&
              p.notebook?.map((n) => {
                const at = n.done ? undefined : noteAt(p, n)
                if (!at || !levelIds.has(at.levelId) || !near(building, at)) return null
                return (
                  <g key={n.id} data-hit={`note:${n.id}`} transform={`translate(${at.x} ${at.y}) scale(${sym * 1.05})`} style={{ cursor: 'pointer' }}>
                    <NoteMark color={NOTE_KIND[n.kind].color} selected={sel?.t === 'note' && sel.id === n.id} />
                  </g>
                )
              })}

            {wishesOf(p)
              .filter((w) => levelIds.has(w.levelId) && near(building, w))
              .map((w) => (
                <WishItem key={w.id} w={w} k={k} selected={sel?.t === 'wish' && sel.id === w.id} out={w.kind === OTHER ? 0 : faceOut(level, w)} />
              ))}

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

          </g>

          {/* What is in hand, and the handles on what is selected */}
          <Handles t={tools} ink={ink} cable={cables.some((c) => c.id === selCable?.id)} />
          {ui.looking?.at && <LookRing building={building} levelId={level.id} k={k} />}
          {lit && <LitMarks on={lit} k={k} see={over && seenOf(view, k, size, over)} cables={voidView || !lights ? undefined : cables.filter((c) => lights.cables.has(c.id)).map((c) => c.pts)} />}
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

      <DrawBars t={tools} flat />
      <TurnThing t={tools} at={(q) => ({ x: (q.x - view.cx) * k + size.w / 2, y: (q.y - view.cy) * k + size.h / 2 })} size={size} flat />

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
