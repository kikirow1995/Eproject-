// One wall, seen square-on from inside the room.
//
// Along the bottom is the floor, along the top the ceiling, and the wall is
// drawn to scale between them with its doors and windows. Everything fixed to
// it is where it really is — so a socket can be put at exactly the height
// wanted, and a cable drawn up, down and along the wall. A strip above the
// ceiling line and one below the floor stand for the joist spaces: a cable
// taken into one of them is picked up again in the ceiling or under-floor view.

import { guardTap, hitUnder, itemNear } from './hit'
import { ArrowDownToLine, ArrowUpToLine, ChevronLeft, ChevronRight, FlipHorizontal2, Maximize, Minus, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { nodeItem, nodeName, routeOf, tailPath } from '../elec/routes'
import { headAt, slopeBreaks } from '../geom/attic'
import { PAIR } from '../geom/doors'
import { fixesTo, glassAlong, headAlong } from '../geom/glass'
import { fromSite, toSite, v } from '../geom/geom'
import { floorType } from '../geom/voids'
import { kindName, pointKind } from '../model/catalog'
import { doorFace } from '../model/doormarks'
import { catOf } from '../model/assets'
import { getPutting, putting, usePutting } from '../model/atHand'
import { switchWays } from '../model/lighting'
import { MARK_H, NOTE_KIND, aboutAt, aboutHit, noteAt, setNotePlace, setObsPlace, shiftItem } from '../model/notes'
import { faceAngle, faceBehind, faceLooks, faceOf, faceOpenings, faceRuns, frame, fromFace, onFace, roomSides, toFace, type FaceRun, type Frame } from '../model/faces'
import { backing, besideDoors, byWall, keptOff, standBy } from '../model/stand'
import { addCableCorners, finishCable, joinTail, leaveCable, leavesItem, nextLeg, placeAsset, placeBoard, placeItem, placeMark, placeWish, resumeTail, startCable, undoCableCorner, cancelCable } from '../model/placing'
import { outline, underArch } from '../geom/arch'
import { fabricOf } from '../model/fabric'
import { ASSET_TYPE, isLinked, showsAsset } from '../model/site'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Asset, Board, ID, Looked, NodeRef, Opening, Point, Vec2 } from '../model/types'
import { changeWish } from '../model/quotefor'
import { OTHER, isMine, wishesOf } from '../model/wishes'
import { wallOn } from '../three/parts'
import { useShelfFor } from '../features/useShelf'
import { menuUp, useMenu } from '../features/things'
import { useSize } from '../ui/kit'
import { beCamera } from '../features/camera'
import { shoot } from '../features/explaining'
import { useScene } from '../features/scene'
import { useLights } from '../features/spotlight'
import { clearOfOpenings, fitOpening } from '../model/openings'
import { openingName } from '../model/openstyles'
import { GlassFace } from './Glass'
import { FaceMarks } from './OpeningMarks'
import { PointerSet, isMouseWheel } from './pointers'
import { useStepBack } from './stepBack'
import { clearPlace, glide, roomLeft, shifted, whatIsOver, whenSettled, type MadeRoom, type View } from './clear'
import { WallPlace, type Along } from './WallPlace'
import { LitLine, LitMarks, onWall, seenOf } from './LitMarks'
import { PLATE, plateOf } from './marks'
import { NoteMark, WishItem } from './Items'
import { snapPlan } from './snap'
import { AssetSymbol, BoardSymbol, ObsSymbol, PointSymbol } from './symbols'
import { BuiltOnWall } from './Built'
import { PickedThing, ThingByWall, specOf } from './Things'

/** Heights worth a line across the wall: where sockets and switches usually go. */
const GUIDES = [
  { z: 0.45, label: 'Sockets' },
  { z: 1.2, label: 'Switches' },
]
/** How far the strips for the joist spaces reach above the ceiling and below the floor. */
const VOID = 0.24
const snap = (n: number, step = 0.05) => Math.round(Math.round(n / step) * step * 1000) / 1000
const mm = (m: number) => `${Math.round(m * 1000)} mm`
/** With fewer dots to a metre than this, what is written round a wall would lie over what is on it. */
const SMALL = 62
/** Up is up: a drawing is measured downwards. */
const Y = (z: number) => -z

type Gesture =
  | { kind: 'pan'; sx: number; sy: number; view: View; moved: boolean; hit: string | null }
  | { kind: 'item'; sx: number; sy: number; moved: boolean; hit: string; ds: number; dz: number }
  | { kind: 'pinch'; d0: number; mx: number; my: number; view: View }

/** Every drag is one change to the job, told apart from the one before it by its number. */
let drags = 0

export function ElevationView() {
  const p = useProject()
  const ui = useUi()
  const { propose, setUi, select, toast } = useStore.getState()
  const building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level = building.levels.find((l) => l.id === ui.levelId) ?? building.levels[0]
  const wf = useMemo(() => faceOf(level, ui.elev), [level, ui.elev])
  const f = useMemo(() => frame(wf ?? { a: v(0, 0), b: v(4, 0) }), [wf])
  const H = level.height
  const L = f.L

  /** Where the wall is glass, and how high it is in a room that is open up to its roof. */
  const glass = useMemo(() => glassAlong(level, f.a, f.b), [level, f])
  const open = useMemo(() => headAlong(building, level, wf), [building, level, wf])
  /** Under a sloping roof the wall is only as high as the roof lets it be: how high it is at a place along it. */
  const headOn = useMemo(() => (s: number) => {
    if (!level.attic) return open ? open(s) : H
    // just in from the face, so that the wall at the eaves is judged by the room and not by the overhang
    const q = fromFace(f, Math.max(0, Math.min(L, s)))
    return Math.max(0, headAt(building, level, q))
  }, [building, level, f, H, L, open])
  /** The top edge of the wall, left to right, where it is not level. */
  const slope = useMemo(() => (level.attic || open ? slopeBreaks(v(0, 0), v(L, 0), (q) => headOn(q.x)).map((q) => ({ s: q.x, z: headOn(q.x) })) : null), [level.attic, open, L, headOn])
  /** The highest that there is of it: over the ceiling line, where a roof goes up from there. */
  const top = open && slope ? Math.max(...slope.map((q) => q.z)) : H
  const [ref, size] = useSize<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>({ cx: 2, cy: -1.2, k: 80 })
  const viewRef = useRef(view)
  viewRef.current = view
  /** The wall is gliding from one place to another: a hand on it stops it where it is. */
  const glideRef = useRef(0)
  /** Moved to make room for the details of something: once they are put away it goes back, unless a hand has moved it since. */
  const madeRoom = useRef<MadeRoom | null>(null)
  useEffect(() => () => cancelAnimationFrame(glideRef.current), [])
  const sizeRef = useRef(size)
  sizeRef.current = size
  const [hover, setHover] = useState<{ s: number; z: number } | null>(null)
  const ptrs = useRef(new PointerSet())
  const gesture = useRef<Gesture | null>(null)

  // a picture can be taken of it, for a scene of a job
  const shown = useRef<Extract<Looked, { mode: 'wall' }>>(undefined)
  shown.current = wf && { mode: 'wall', buildingId: building.id, levelId: level.id, wall: wf }
  const spare = () => roomLeft(sizeRef.current.w, sizeRef.current.h, svgRef.current ? whatIsOver(svgRef.current, '.scene-panel, .scene-bar') : [])
  const spareNow = useRef(spare)
  spareNow.current = spare
  useEffect(() => beCamera({ view: 'wall', size: () => sizeRef.current, take: () => (svgRef.current ? snapPlan(svgRef.current) : null), from: () => shown.current, spare: () => spareNow.current() }), [])

  // a cable being drawn is kept from view to view, but not from tool to tool
  useEffect(() => {
    if (ui.tool !== 'connect' && useStore.getState().ui.cableDraft) cancelCable()
  }, [ui.tool])

  const menu = menuUp(ui)
  const folded = useMenu((s) => s.folded)
  const words = useScene((s) => s.box)
  // Fit the wall to the screen whenever a different wall is looked at.
  const faceKey = wf ? `${wf.roomId ?? ''}:${wf.side ?? ''}:${wf.out ? 'o' : ''}:${wf.a.x.toFixed(2)},${wf.a.y.toFixed(2)},${wf.b.x.toFixed(2)},${wf.b.y.toFixed(2)}` : ''
  // on a narrow screen the wall fills the width: the heights are written just inside it rather than beside it
  const narrow = size.w < 760
  /** The view as Fit left it. Moved by hand since, the wall stays where it was put. */
  const asFitted = useRef<View | null>(null)
  const fit = () => {
    if (!size.w || !size.h || !svgRef.current) return
    // in what the tools, the wall's heading and the bar along the bottom leave of the screen, with room for the words above and below it
    const cabling = useStore.getState().ui.tool === 'connect'
    // the line of help goes once a cable is begun, and a bar comes up: the wall does not move under the finger that began it
    const r = roomLeft(size.w, size.h, whatIsOver(svgRef.current, cabling || ui.through ? '.float:not(.hint)' : '.float'))
    if (cabling && !useStore.getState().ui.cableDraft) r.bottom += size.h < 420 ? 84 : size.w < 700 ? 118 : 64
    const above = 24
    const under = 38
    const side = 16
    // and for the heights that are written beside it, clear of the tools
    const heights = narrow ? side : 64
    const across = size.w - r.left - r.right
    const big = (words: number) => Math.max(6, Math.min(260, Math.min((across - heights - side) / (L + 0.2), (size.h - r.top - r.bottom - words) / (top + VOID * 2))))
    // where the words of a job leave little of a phone, the wall has all of that, and what is written round it is left out
    const small = !!ui.through && big(above + under) < SMALL
    const k = small ? Math.min(SMALL - 0.1, big(16)) : big(above + under)
    // in the middle of what is left, unless that is too close to the tools
    const over = Math.max(0, heights - (across - (L + 0.2) * k) / 2)
    const nv = { cx: L / 2 + ((r.right - r.left) / 2 - over) / k, cy: -top / 2 + (r.bottom - r.top + (small ? 0 : under - above)) / 2 / k, k }
    const was = viewRef.current
    // what makes next to no difference is not worth moving everything for
    if (asFitted.current === was && Math.abs(nv.k / was.k - 1) < 0.05 && Math.hypot(nv.cx - was.cx, nv.cy - was.cy) * k < 12) return
    asFitted.current = nv
    setView(nv)
  }
  const fitted = useRef('')
  const fitNow = useRef(fit)
  fitNow.current = fit
  useLayoutEffect(() => {
    if (!size.w || !size.h) return
    if (fitted.current !== faceKey) {
      fitted.current = faceKey
      asFitted.current = null
      fit()
    }
    // another tool brings other bars with it, and a phone can be turned: until it is moved by hand the wall keeps to what is left.
    // Not while something is typed, with the keyboard over half of the screen
    return whenSettled(() => {
      if (asFitted.current === viewRef.current && !gesture.current && !document.activeElement?.matches('input, textarea')) fitNow.current()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceKey, size.w, size.h, L, top, ui.tool, !!ui.cableDraft, menu, folded, words, !!ui.through])

  // ── Screen ↔ wall ──
  const toWall = (sx: number, sy: number) => {
    const vw = viewRef.current
    const sz = sizeRef.current
    return { s: (sx - sz.w / 2) / vw.k + vw.cx, z: -((sy - sz.h / 2) / vw.k + vw.cy) }
  }
  const evXY = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const k = view.k
  const px = (n: number) => n / k
  const sym = Math.max(0.075, 10 / k)
  const noted = !ui.through || k >= SMALL

  // ── What is on the wall ──
  /** What the scene of a job points out is there whatever has been put out of sight; and where it is that alone, the rest is not, or is as faint as can be. */
  const lights = useLights()
  const alone = lights?.only
  const faint = (t: 'points' | 'boards' | 'assets', id: ID) => !!alone && !alone[t].has(id)
  const noCables = !ui.layers.cables && !lights?.cables.size
  const litAssets = lights?.assets
  const here = <T extends { levelId: ID; x: number; y: number; angle: number }>(list: T[]) =>
    list.filter((it) => it.levelId === level.id).flatMap((it) => {
      const side = onFace(f, it)
      return side ? [{ it, side, s: toFace(f, v(it.x, it.y)).s }] : []
    })
  const points = useMemo(() => here(p.points).filter((q) => pointKind(q.it.kind).mount === 'wall'), [p.points, f, level.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const boards = useMemo(() => here(p.boards).filter((q) => q.it.kind !== 'feeder-pillar'), [p.boards, f, level.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const shelf = useShelfFor(p)
  const { assets: equipment, furniture } = ui.layers
  const assets = useMemo(
    () =>
      p.assets
        .filter((a) => a.levelId === level.id && !isLinked(a) && (showsAsset(a, { assets: equipment, furniture }) || !!litAssets?.has(a.id)))
        .flatMap((a) => {
          const q = byWall(f, a)
          // anything standing against the wall, on the onlooker's side of it: what lies flat on the floor is only a line along the foot of it
          return q.off > -0.05 && q.off - q.deep / 2 < 0.45 && q.s + q.wide / 2 > 0.05 && q.s - q.wide / 2 < L - 0.05 && (a.ht > 0.05 || a.h > 0) ? [{ it: a, ...q, spec: specOf(p, a) }] : []
        })
        // what stands furthest out is in front of the rest
        .sort((a, b) => a.off + a.deep / 2 - b.off - b.deep / 2),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.assets, p.lib, shelf, f, level.id, L, equipment, furniture, litAssets],
  )
  /** Where something goes with its back to this wall and its middle so far along it, its foot `h` up: beside a door, and not in front of it. */
  const against = (s: number, h: number, a: { w: number; d: number }) => {
    const wall = backing(level, f, s, a.w) ?? { a: f.a, b: f.b, thickness: 0.1 }
    return standBy(wall, besideDoors(level, wall, s, a, h) ?? keptOff(level, wall, s, a.w), a.d)
  }
  /** A place on the wall for something out of the library, or on what stands before it. */
  const libSpot = (s: number, z: number, on?: { id: ID; off: number }) => {
    const q = fromFace(f, Math.max(0, Math.min(L, s)))
    return { buildingId: building.id, levelId: level.id, x: q.x + f.n.x * (on?.off ?? 0), y: q.y + f.n.y * (on?.off ?? 0), up: Math.max(0, z), surface: 'wall' as const, out: f.n, on: on?.id }
  }
  const lib = usePutting(ui.tool === 'asset' && !!ui.placeLib)
  // what a customer would like on it: something in their own words has no back to go against a wall, so goes by how near it is
  const wishes = wishesOf(p)
    .filter((w) => w.levelId === level.id && (w.kind === OTHER || pointKind(w.kind).mount === 'wall'))
    .flatMap((w) => {
      const q = toFace(f, v(w.x, w.y))
      return (w.kind === OTHER ? Math.abs(q.off) < 0.3 && q.s > -0.05 && q.s < L + 0.05 : onFace(f, w) === 'front') ? [{ w, s: q.s }] : []
    })
  /** Whether a mark that was put down somewhere is on this wall: it has no back to go against one, so goes by how near it is, in front of it. */
  const by = (q: Vec2) => {
    const at = toFace(f, q)
    return at.off > -0.12 && at.off < 0.3 && at.s > -0.05 && at.s < L + 0.05 ? at.s : undefined
  }
  const marks = !ui.layers.obs
    ? []
    : [
        ...p.observations.flatMap((o) => {
          const s = o.levelId === level.id && o.x !== undefined && o.y !== undefined && !o.resolved ? by(v(o.x, o.y)) : undefined
          return s === undefined ? [] : [{ hit: `obs:${o.id}`, s, z: o.h ?? MARK_H, code: o.code || '?', color: '' }]
        }),
        ...(p.notebook ?? []).flatMap((n) => {
          const at = n.done ? undefined : noteAt(p, n)
          const s = at?.levelId === level.id ? by(v(at.x, at.y)) : undefined
          return s === undefined ? [] : [{ hit: `note:${n.id}`, s, z: at!.h ?? MARK_H, code: '', color: NOTE_KIND[n.kind].color }]
        }),
      ]
  const openings = useMemo(() => faceOpenings(level, f), [level, f])
  const ways = useMemo(() => switchWays(p), [p.switching]) // eslint-disable-line react-hooks/exhaustive-deps
  const solidFloor = floorType(building, level) === 'solid'

  const hiddenCircuit = (id?: ID) => !!id && (ui.solo ? ui.solo !== id : !!ui.hidden[id])
  const spread = k > 220 ? 0.035 : k > 140 ? 0.05 : 0.07
  const cables = useMemo(() => {
    if (noCables) return []
    const out: { id: ID; color: string; circuitId: ID; role: string; runs: FaceRun[]; to: string }[] = []
    for (const c of p.cables) {
      const circuit = p.circuits.find((q) => q.id === c.circuitId)
      if (!circuit) continue
      const runs = faceRuns(routeOf(p, c, circuit, spread).path, building, level, f, undefined, open)
      if (runs.length) out.push({ id: c.id, color: circuit.color, circuitId: circuit.id, role: c.role, runs, to: circuit.name })
    }
    return out
  }, [p, building, level, f, open, noCables, spread])
  const lit = useMemo(
    () => lights && onWall(p, lights, k, Y, { points: points.filter((q) => q.side === 'front'), boards: boards.filter((q) => q.side === 'front'), assets, openings }, (q, levelId) => (levelId === level.id ? by(q) : undefined), Math.max(0.075, 10 / k)),
    [p, lights, k, points, boards, assets, openings, level.id, f], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const over = useMemo(() => (lit?.said.length ? spare() : undefined), [lit, size.w, size.h, words]) // eslint-disable-line react-hooks/exhaustive-deps
  const tails = useMemo(
    () =>
      (p.tails ?? []).flatMap((t) => {
        const path = tailPath(p, t)
        const runs = faceRuns(path, building, level, f, undefined, open)
        const last = path[path.length - 1]
        const q = last ? toFace(f, fromSite(building, v(last.x, last.z))) : undefined
        const end = q && Math.abs(q.off) <= 0.22 && q.s >= -0.06 && q.s <= L + 0.06 ? { s: q.s, z: Math.max(-VOID / 2, Math.min(H + VOID / 2, last.y - level.elevation)) } : undefined
        return runs.length || end ? [{ t, runs, end }] : []
      }),
    [p, building, level, f, open, L, H],
  )

  // ── The cable being drawn ──
  const cd = ui.cableDraft
  const draft = useMemo(() => {
    if (!cd) return null
    const it = nodeItem(p, cd.from)
    const home = p.buildings.find((b) => b.id === it?.buildingId)
    if (!it || !home) return null
    const pen = nextLeg()
    const path = tailPath(p, { id: 'draft', from: cd.from, pts: cd.pts.map((q) => ({ at: fromSite(home, q.at), leg: q.leg })), end: pen })
    const runs = faceRuns(path, building, level, f, undefined, open)
    // where the run has got to: the last corner, or the item it set off from
    const last = cd.pts[cd.pts.length - 1]
    const at = last ? fromSite(building, last.at) : fromSite(building, toSite(home, v(it.x, it.y)))
    const q = toFace(f, at)
    const onWall = Math.abs(q.off) <= 0.25 && q.s >= -0.1 && q.s <= L + 0.1 && (last ? true : it.levelId === level.id)
    const z = !pen || pen.in === 'ceiling' ? H : pen.in === 'floor' ? 0 : Math.max(0, Math.min(H, pen.h ?? it.h))
    return { runs, tip: onWall ? { s: Math.max(0, Math.min(L, q.s)), z } : null, pen, from: it }
  }, [cd, p, building, level, f, open, L, H, ui.cableRoute, ui.cableH]) // eslint-disable-line react-hooks/exhaustive-deps

  /** The run has set off up to the ceiling or down under the floor, with no corner yet. */
  const risen = !!cd && !cd.pts.length && leavesItem()
  /** The last cable has just been taken to an item, and nothing has been drawn since. */
  const landed = !!cd?.joined && !cd.pts.length && !risen
  useStepBack(cd && ui.tool === 'connect' ? cd.pts.length || (landed ? 0 : 1) : 0, () => {
    undoCableCorner()
    return true
  })

  /** Where a tap on the wall lands: on the 50 mm grid, and onto the height or line of what is already there if it is close. */
  const place = (s: number, z: number) => {
    let ss = Math.max(0, Math.min(L, snap(s)))
    // nothing is fixed to glass: it goes on the wall under that. A note or a cable can be about anything
    const most = ui.tool === 'point' || ui.tool === 'board' || (ui.tool === 'wish' && ui.placeKind !== OTHER) ? Math.min(headOn(ss), fixesTo(glass, ss)) : headOn(ss)
    let zz = Math.max(0, Math.min(most, snap(z)))
    const tol = 9 / k
    for (const g of GUIDES) if (Math.abs(z - g.z) < tol) zz = g.z
    for (const q of [...points, ...boards]) {
      if (q.side !== 'front') continue
      if (Math.abs(z - q.it.h) < tol) zz = q.it.h
      if (Math.abs(s - q.s) < tol) ss = q.s
    }
    return { s: ss, z: Math.min(zz, most) }
  }

  /**
   * The Cable tool's next step: from where the run has got to, to a place on
   * the wall, or (`band`) up into the ceiling or down under the floor there.
   * A run on the wall goes up or down first and then along at the new height;
   * one in the joists goes along in them and then comes down (or up) the wall.
   */
  const cableTo = (s: number, z: number, band: 'ceiling' | 'floor' | null) => {
    if (!draft) return
    const tip = draft.tip
    const pen = draft.pen
    const inVoid = !pen || pen.in === 'ceiling' || pen.in === 'floor'
    const at = toSite(building, fromFace(f, s))
    const across = !tip || Math.abs(s - tip.s) > 0.03
    if (!tip && !inVoid) return toast('This run is at another wall. Take it up to the ceiling (or under the floor) to bring it over to this one.', 4600)
    if (band) {
      if (band === 'ceiling' && open) return toast('There is no ceiling here to run it in: the room is open to its roof.')
      if (band === 'floor' && solidFloor) return toast('This is a solid floor: nothing can be run under it.')
      // along first, where it is now, then into the joists at the place tapped
      if (across) addCableCorners([at], inVoid ? (pen ?? { in: 'ceiling', levelId: level.id }) : { in: 'wall', levelId: level.id, h: tip!.z })
      setUi({ cableRoute: band, cableH: undefined })
      return
    }
    if (across) addCableCorners([at], inVoid ? (pen ?? { in: 'ceiling', levelId: level.id }) : { in: 'wall', levelId: level.id, h: z })
    setUi({ cableRoute: 'wall', cableH: z })
  }

  /** The last place tapped on the wall, and when. */
  const tapped = useRef<{ s: number; z: number; when: number } | null>(null)
  const tapAt = (x: number, y: number, on: string | null) => {
    const w = toWall(x, y)
    tapped.current = { ...w, when: performance.now() }
    let hit = on
    if (ui.tool === 'connect' && !/^(point|board|tail):/.test(on ?? '')) {
      // a tap right beside an item means the item: a cable taken to it ends there, not at a corner next to it
      const r = svgRef.current?.getBoundingClientRect()
      if (r) hit = itemNear(svgRef.current, x + r.left, y + r.top, cd && `${cd.from.t === 'b' ? 'board' : 'point'}:${cd.from.id}`) ?? on
    }
    const [ht, hid] = hit ? hit.split(':') : [null, '']
    const band: 'ceiling' | 'floor' | null = w.z > (slope ? headOn(w.s) + 0.03 : H - 0.02) ? 'ceiling' : w.z < 0.02 ? 'floor' : null
    const at = place(w.s, w.z)
    const placed = (s: number, h: number) => {
      const q = fromFace(f, s)
      return { buildingId: building.id, levelId: level.id, x: q.x, y: q.y, h, angle: faceAngle(f) }
    }
    // a door, window or gap is not wall: nothing can be fixed in one
    const inOpening = openings.find(({ o, s }) => Math.abs(at.s - s) < o.width / 2 && at.z > o.sill && at.z < Math.min(H, o.sill + o.height))
    const noWall = () => toast(`That is a ${inOpening!.o.kind === 'gap' ? 'gap in the wall' : inOpening!.o.kind} — tap the wall beside it.`, 3200)
    const allGlass = fixesTo(glass, at.s) <= 0
    const noFixing = () => toast('That is glass down to the floor. Tap a wall that is solid.', 3200)
    switch (ui.tool) {
      case 'point': {
        if (ht === 'point' || ht === 'board') return select({ t: ht, id: hid })
        const kd = pointKind(ui.placeKind)
        if (kd.mount !== 'wall') return toast(`${kindName(ui.placeKind)} goes on the ${kd.mount === 'ceiling' ? 'ceiling' : 'floor'}. Look at the ${kd.mount === 'ceiling' ? 'ceiling' : 'plan'} to put one in, or choose something that goes on a wall.`, 4600)
        if (w.s < -0.05 || w.s > L + 0.05 || w.z < -0.05 || w.z > headOn(w.s) + 0.05) return toast('Tap on the wall itself.')
        if (inOpening) return noWall()
        if (allGlass) return noFixing()
        placeItem(ui.placeKind, placed(at.s, at.z), `${kindName(ui.placeKind)} at ${mm(at.z)} up, ${at.s.toFixed(2)} m along`)
        return
      }
      case 'wish': {
        if (ht === 'wish') return select({ t: 'wish', id: hid })
        const own = ui.placeKind === OTHER
        const it = !own ? undefined : ht === 'point' ? p.points.find((q) => q.id === hid) : ht === 'board' ? p.boards.find((q) => q.id === hid) : ht === 'asset' ? p.assets.find((q) => q.id === hid) : undefined
        if (it) return placeWish(OTHER, { buildingId: it.buildingId, levelId: it.levelId, x: it.x, y: it.y, h: it.h, angle: it.angle }, { t: ht as 'point' | 'board' | 'asset', id: hid })
        const on = own ? 'wall' : pointKind(ui.placeKind).mount
        if (on !== 'wall') return toast(`${kindName(ui.placeKind)} goes on the ${on}. Go to the plan or 3D to show where.`)
        if (w.s < -0.05 || w.s > L + 0.05 || w.z < -0.05 || w.z > headOn(w.s) + 0.05) return toast('Tap on the wall itself.')
        if (inOpening && !own) return noWall()
        if (allGlass && !own) return noFixing()
        return placeWish(ui.placeKind, placed(at.s, at.z))
      }
      case 'board': {
        if (ht === 'point' || ht === 'board') return select({ t: ht, id: hid })
        if (w.s < -0.05 || w.s > L + 0.05) return toast('Tap on the wall itself.')
        if (inOpening) return noWall()
        if (allGlass) return noFixing()
        placeBoard(placed(at.s, Math.max(0.3, at.z)))
        return
      }
      case 'obs':
      case 'note': {
        if (ht === 'obs' || ht === 'note') return select({ t: ht, id: hid })
        const it = ht === 'point' ? p.points.find((q) => q.id === hid) : ht === 'board' ? p.boards.find((q) => q.id === hid) : ht === 'asset' ? p.assets.find((q) => q.id === hid) : undefined
        const to = fromFace(f, Math.max(0, Math.min(L, at.s)))
        // just off the face of the wall, so that it is on this side of it
        const spot = { buildingId: building.id, levelId: level.id, x: to.x + f.n.x * 0.04, y: to.y + f.n.y * 0.04, h: at.z }
        if (it) return placeMark(ui.tool, { ...spot, x: it.x + f.n.x * 0.04, y: it.y + f.n.y * 0.04, h: ht === 'asset' ? it.h + (it as Asset).ht / 2 : it.h }, { t: ht as 'point' | 'board' | 'asset', id: hid })
        if (ui.tool === 'obs') return placeMark('obs', spot)
        const wall = band ? undefined : ht === 'opening' || ht === 'cable' ? hit : wallOn(level, v(to.x + f.n.x * 0.1, to.y + f.n.y * 0.1), f.n)
        return placeMark('note', spot, aboutHit(wall, 'wall') ?? aboutAt(p, spot, band ?? 'wall'))
      }
      case 'explain': {
        const to = fromFace(f, Math.max(0, Math.min(L, w.s)))
        const wall = band ? undefined : (aboutHit(ht === 'tail' ? null : hit) ?? aboutHit(wallOn(level, v(to.x + f.n.x * 0.1, to.y + f.n.y * 0.1), f.n), 'wall'))
        const spot = { buildingId: building.id, levelId: level.id, x: to.x + f.n.x * 0.04, y: to.y + f.n.y * 0.04, h: Math.max(0, w.z) }
        return void shoot({ on: wall ?? aboutAt(p, spot, band ?? 'wall'), hit, at: spot, x, y })
      }
      case 'asset': {
        if (ui.placeLib) {
          // what stands on tables goes on the one that was tapped, as far out from the wall as the middle of that is
          const on = ht === 'asset' ? assets.find((q) => q.it.id === hid) : undefined
          const spot = libSpot(w.s, w.z, on && { id: hid, off: on.off })
          return void getPutting().then(
            (m) => m.putThing(spot),
            () => toast('The furniture has not come yet. Check your signal, then tap again.'),
          )
        }
        const t = ASSET_TYPE[ui.placeAsset] ?? ASSET_TYPE.other
        // stood against the wall, its middle at the height tapped
        const h = Math.max(0, snap(at.z - t.ht / 2))
        placeAsset(ui.placeAsset, { buildingId: building.id, levelId: level.id, ...against(at.s, h, t), h })
        return
      }
      case 'connect': {
        if (ht === 'tail') {
          if (!cd) return void resumeTail(hid)
          if (cd.tailId === hid) return
          joinTail(hid)
          return
        }
        if (ht === 'point' || ht === 'board') {
          const node: NodeRef = { t: ht === 'board' ? 'b' : 'p', id: hid }
          if (!cd) {
            startCable(node)
            setUi({ cableRoute: 'wall', cableH: undefined })
            return
          }
          // a run on the wall at another height: along at that height to under (or over) the item, then straight to it
          const it = ht === 'board' ? p.boards.find((q) => q.id === hid) : p.points.find((q) => q.id === hid)
          const tip = draft?.tip
          if (it && tip && draft?.pen?.in === 'wall') {
            const ts = toFace(f, v(it.x, it.y)).s
            if (Math.abs(tip.z - it.h) > 0.03 && Math.abs(ts - tip.s) > 0.03) addCableCorners([toSite(building, fromFace(f, ts))], { in: 'wall', levelId: level.id, h: tip.z })
          }
          finishCable(node)
          // the next cable sets off from this item, level with it
          setUi({ cableRoute: 'wall', cableH: undefined })
          return
        }
        if (!cd) return toast('Tap the item the cable starts at — or a loose end to carry it on.')
        cableTo(at.s, at.z, band)
        return
      }
      default: {
        if (ht === 'point' || ht === 'board' || ht === 'asset' || ht === 'wish' || ht === 'cable' || ht === 'opening' || ht === 'tail' || ht === 'obs' || ht === 'note') return select({ t: ht, id: hid } as never)
        select(null)
      }
    }
  }

  // ── Moving things about the wall ──
  /** Put something at a place on the wall — on the 50 mm grid while it is dragged, exactly there when it was typed. */
  const moveItem = (hit: string, s: number, z: number, key: string, exact = false) => {
    const [ht, hid] = hit.split(':')
    const snapped = (n: number) => (exact ? Math.round(n * 1000) / 1000 : snap(n))
    const q = fromFace(f, Math.max(0, Math.min(L, snapped(s))))
    const own = ht === 'asset' ? putting() : undefined
    const thing = own && !exact ? assets.find((x) => x.it.id === hid && x.it.lib) : undefined
    if (own && thing) {
      // out of the library it draws up to what it is beside, as on the plan, and what stands on the floor stays on that
      const to = fromFace(f, Math.max(0, Math.min(L, s)))
      const out = thing.spec?.stands === 'wall' ? 0 : thing.off
      return own.dragThing(hid, key, { at: { x: to.x + f.n.x * out, y: to.y + f.n.y * out }, on: { buildingId: building.id, levelId: level.id, ...to, up: Math.max(0, z), surface: 'wall', out: f.n } })
    }
    propose((d) => {
      if (ht === 'wish') {
        return changeWish(d, hid, (it) => {
          it.h = Math.max(0, Math.min(headOn(s), it.kind === OTHER ? Infinity : Math.max(0.1, fixesTo(glass, s)), snapped(z)))
          Object.assign(it, it.kind === OTHER ? { x: q.x, y: q.y } : clearOfOpenings(level, q, it.h, it.kind))
        })
      }
      if (ht === 'obs' || ht === 'note') {
        const to = { buildingId: building.id, levelId: level.id, x: q.x + f.n.x * 0.04, y: q.y + f.n.y * 0.04, h: Math.max(0, Math.min(headOn(s), snapped(z))) }
        const o = ht === 'obs' ? d.observations.find((x) => x.id === hid) : undefined
        const n = ht === 'note' ? d.notebook?.find((x) => x.id === hid) : undefined
        if (o) setObsPlace(d, o, to)
        if (n) setNotePlace(d, n, to, 'wall')
        return
      }
      if (ht === 'opening') {
        const o = d.buildings.find((x) => x.id === building.id)?.levels.find((x) => x.id === level.id)?.openings.find((x) => x.id === hid)
        if (!o) return
        // a door stands on the floor: only a window goes up and down
        const sill = o.kind === 'window' ? Math.max(0, Math.min(H - o.height, snapped(z - o.height / 2))) : o.sill
        const at = openings.find((x) => x.o.id === hid)
        // it is put by its edge, so that the gap to the corner is a round number
        const mid = exact ? q : fromFace(f, snap(s - o.width / 2) + o.width / 2)
        o.sill = sill
        if (at) Object.assign(o, fitOpening(level, { ...o, x: mid.x, y: mid.y }))
        return
      }
      if (ht === 'asset') {
        const a = d.assets.find((x) => x.id === hid)
        if (!a) return
        // along the wall and up and down it, and no nearer to it than it was: but not in it
        const { off, wide, deep } = byWall(f, a)
        const wall = backing(level, f, snapped(s), wide) ?? { a: f.a, b: f.b, thickness: 0.1 }
        const [to, out] = [fromFace(f, keptOff(level, wall, snapped(s), wide)), Math.max(off, (wall.thickness + deep) / 2)]
        // what stands on the floor stays on it for a hand that is not dead level
        const up = Math.max(0, Math.min(headOn(s) - a.ht, snapped(z - a.ht / 2)))
        const h = a.h || up > 0.15 || exact ? up : a.h
        const q2 = { x: to.x + f.n.x * out, y: to.y + f.n.y * out }
        if (own) return own.shiftThing(d, hid, q2, h)
        shiftItem(d, 'asset', a, q2)
        a.h = h
        return
      }
      const it: Point | Board | undefined = ht === 'board' ? d.boards.find((x) => x.id === hid) : d.points.find((x) => x.id === hid)
      if (!it) return
      it.h = Math.max(0, Math.min(headOn(s), Math.max(0.1, fixesTo(glass, s)), snapped(z)))
      // beside a door or a window, not in it
      shiftItem(d, ht === 'board' ? 'board' : 'point', it, clearOfOpenings(level, q, it.h, 'kind' in it ? it.kind : undefined))
    }, key, true)
  }

  const hitOf = (e: React.PointerEvent): string | null => hitUnder(e)

  const dragKey = useRef('')
  /** A drag given up part-way puts things back where they were. */
  const giveUp = () => {
    if (gesture.current?.kind === 'item' && gesture.current.moved) useStore.getState().takeBack(dragKey.current)
    gesture.current = null
  }

  const onDown = (e: React.PointerEvent) => {
    if (ptrs.current.palm(e.pointerType, performance.now())) return
    try {
      ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    } catch {
      /* a pointer that has already gone */
    }
    cancelAnimationFrame(glideRef.current)
    const { x, y } = evXY(e)
    ptrs.current.down(e.pointerId, e.pointerType, e.isPrimary, x, y, performance.now())
    const fingers = ptrs.current.all()
    if (fingers.length >= 2) {
      const [a, b] = fingers
      giveUp()
      gesture.current = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, view: viewRef.current }
      return
    }
    const hit = hitOf(e)
    const [ht, id] = (hit ?? '').split(':')
    dragKey.current = `wall:${++drags}`
    // with a finger, a drag moves the drawing unless it begins on what has been chosen first with a tap
    const chosen = !!ui.selection && ui.selection.t === ht && 'id' in ui.selection && ui.selection.id === id
    // in a copy that cannot be changed, a tap picks something out and a drag only moves the drawing
    const wish = ht === 'wish' ? wishes.find((q) => q.w.id === id) : undefined
    if ((ui.tool === 'select' || (wish && ui.tool === 'wish')) && hit && (e.pointerType !== 'touch' || chosen) && (wish ? isMine(p, wish.w, ui.wishFor) : !readOnly(useStore.getState()))) {
      const w = toWall(x, y)
      if (wish) {
        gesture.current = { kind: 'item', sx: x, sy: y, moved: false, hit, ds: wish.s - w.s, dz: wish.w.h - w.z }
        return
      }
      const mark = marks.find((q) => q.hit === hit)
      if (mark) {
        gesture.current = { kind: 'item', sx: x, sy: y, moved: false, hit, ds: mark.s - w.s, dz: mark.z - w.z }
        return
      }
      const op = ht === 'opening' ? openings.find((q) => q.o.id === id) : undefined
      if (op) {
        gesture.current = { kind: 'item', sx: x, sy: y, moved: false, hit, ds: op.s - w.s, dz: op.o.sill + op.o.height / 2 - w.z }
        return
      }
      const it = ht === 'asset' ? p.assets.find((q) => q.id === id) : ht === 'board' ? p.boards.find((q) => q.id === id) : ht === 'point' ? p.points.find((q) => q.id === id) : undefined
      if (it) {
        const s0 = toFace(f, v(it.x, it.y)).s
        const z0 = ht === 'asset' ? it.h + (it as Asset).ht / 2 : it.h
        gesture.current = { kind: 'item', sx: x, sy: y, moved: false, hit, ds: s0 - w.s, dz: z0 - w.z }
        return
      }
    }
    gesture.current = { kind: 'pan', sx: x, sy: y, view: viewRef.current, moved: false, hit }
  }

  const onMove = (e: React.PointerEvent) => {
    const { x, y } = evXY(e)
    if (e.pointerType === 'pen') ptrs.current.penSeen(performance.now())
    const g = gesture.current
    if (!ptrs.current.move(e.pointerId, x, y, performance.now()) || !g) {
      // where the mouse is matters only with something in hand: otherwise the wall is not drawn again for it
      if (e.pointerType === 'mouse' && ui.tool !== 'select') setHover(toWall(x, y))
      return
    }
    if (g.kind === 'pinch') {
      const [a, b] = ptrs.current.all()
      if (!a || !b) return
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      const kk = Math.max(14, Math.min(900, (g.view.k * d) / Math.max(1, g.d0)))
      const wx = (g.mx - size.w / 2) / g.view.k + g.view.cx
      const wy = (g.my - size.h / 2) / g.view.k + g.view.cy
      setView({ k: kk, cx: wx - (mx - size.w / 2) / kk, cy: wy - (my - size.h / 2) / kk })
      return
    }
    if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
    g.moved = true
    if (g.kind === 'pan') setView({ ...g.view, cx: g.view.cx - (x - g.sx) / g.view.k, cy: g.view.cy - (y - g.sy) / g.view.k })
    else {
      const w = toWall(x, y)
      moveItem(g.hit, w.s + g.ds, w.z + g.dz, dragKey.current)
      const [ht, hid] = g.hit.split(':')
      const cur = useStore.getState().ui.selection
      if (!cur || cur.t !== ht || cur.id !== hid) select({ t: ht, id: hid } as never)
    }
  }

  const end = (e: React.PointerEvent, tap: boolean) => {
    // a palm that was left out when it came down is left out when it goes
    if (!ptrs.current.has(e.pointerId)) return
    const { x, y } = evXY(e)
    ptrs.current.up(e.pointerId)
    guardTap(e, e.currentTarget)
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch') {
      // the finger that stays moves the wall, and is not taken for a tap when it lifts
      const rest = ptrs.current.all()[0]
      gesture.current = rest ? { kind: 'pan', sx: rest.x, sy: rest.y, view: viewRef.current, moved: true, hit: null } : null
      return
    }
    if (!tap) return giveUp()
    gesture.current = null
    if (!g.moved) tapAt(x, y, g.hit)
  }

  // The wheel and the trackpad, listened for directly so the page itself does not scroll or zoom.
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      const vw = viewRef.current
      const sz = sizeRef.current
      const unit = e.deltaMode === 1 ? 33 : 1
      const zoom = (to: number) => {
        const kk = Math.max(14, Math.min(900, to))
        const wx = (x - sz.w / 2) / vw.k + vw.cx
        const wy = (y - sz.h / 2) / vw.k + vw.cy
        setView({ k: kk, cx: wx - (x - sz.w / 2) / kk, cy: wy - (y - sz.h / 2) / kk })
      }
      if (isMouseWheel(e as WheelEvent & { wheelDeltaY?: number })) zoom(vw.k * Math.exp(-e.deltaY * unit * 0.0015))
      else if (e.ctrlKey || e.metaKey) zoom(vw.k * Math.exp(-e.deltaY * 0.01))
      else setView({ ...vw, cx: vw.cx + (e.deltaX * unit) / vw.k, cy: vw.cy + (e.deltaY * unit) / vw.k })
    }
    const lost = () => {
      ptrs.current.clear()
      if (gesture.current?.kind === 'item' && gesture.current.moved) useStore.getState().takeBack(dragKey.current)
      gesture.current = null
    }
    // something beside this is being used: a mouse may be let go over there, and nobody here is told. A finger stays down
    const beside = () => void (ptrs.current.all().some((q) => q.type === 'mouse') && lost())
    const hidden = () => void (document.hidden && lost())
    const touches = (e: TouchEvent) => void (ptrs.current.reconcileTouches(e.touches.length) && !ptrs.current.size && lost())
    el.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('blur', beside)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('touchstart', touches, { passive: true })
    return () => {
      el.removeEventListener('wheel', wheel)
      window.removeEventListener('blur', beside)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('touchstart', touches)
    }
  }, [])

  const sel = ui.selection
  const selItem = sel?.t === 'point' ? points.find((q) => q.it.id === sel.id) : sel?.t === 'board' ? boards.find((q) => q.it.id === sel.id) : undefined
  const selOpening = sel?.t === 'opening' ? openings.find((q) => q.o.id === sel.id) : undefined
  // the details of what has been picked, and the boxes for where it is, do not lie over the thing itself
  const pickedId = sel && 'id' in sel ? `${sel.t}:${sel.id}` : ''
  useEffect(() => {
    if (!pickedId) {
      const was = madeRoom.current
      madeRoom.current = null
      if (was && viewRef.current === was.to && !gesture.current) glide(glideRef, was.to, was.from, setView)
      return
    }
    return whenSettled(() => {
      const svg = svgRef.current
      const as = sel?.t === 'asset' ? assets.find((q) => q.it.id === sel.id) : undefined
      const q = selItem ? { s: selItem.s, z: selItem.it.h } : selOpening ? { s: selOpening.s, z: selOpening.o.sill + selOpening.o.height / 2 } : as ? { s: as.s, z: as.it.h + as.it.ht / 2 } : tapped.current && performance.now() - tapped.current.when < 700 ? tapped.current : undefined
      if (!q || !svg || gesture.current) return
      const vw = viewRef.current
      const at = { x: (q.s - vw.cx) * vw.k + size.w / 2, y: (-q.z - vw.cy) * vw.k + size.h / 2 }
      const to = clearPlace(at, size.w, size.h, whatIsOver(svg))
      if (!to) return
      const nv = shifted(vw, at, to)
      madeRoom.current = { from: madeRoom.current?.to === vw ? madeRoom.current.from : vw, to: nv }
      glide(glideRef, vw, nv, setView)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedId])

  if (!wf)
    return (
      <div className="canvas-fill row center">
        <div className="empty">
          <b>No wall chosen</b>
          <span>Go back to the plan and tap the wall you want to look at.</span>
          <button className="btn primary" onClick={() => setUi({ face: 'plan', pickWall: true, tool: 'select' })}>
            Choose a wall
          </button>
        </div>
      </div>
    )

  const tagX = narrow ? px(5) : -0.1 - px(6)
  // over the ceiling line it is in the strip there, except where the wall itself goes on up to a roof
  const line = (r: FaceRun) => 'M' + r.pts.map((q) => `${q.s.toFixed(3)} ${Y(Math.max(-VOID * 0.55, open ? q.z : Math.min(H + VOID * 0.55, q.z))).toFixed(3)}`).join(' L')
  const endMark = (q: { s: number; z: number }, how: 'up' | 'down' | 'out' | undefined, color: string, key: string) => {
    if (!how) return null
    const zz = how === 'up' ? (open ? q.z : H + VOID * 0.55) : how === 'down' ? -VOID * 0.55 : q.z
    if (how === 'out') return <circle key={key} cx={q.s} cy={Y(q.z)} r={px(3.5)} fill={color} stroke="var(--plan-bg)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    const dir = how === 'up' ? -1 : 1
    return (
      <g key={key} transform={`translate(${q.s} ${Y(zz)}) scale(${px(1)})`}>
        <path d={`M 0 ${dir * 9} L 5.5 ${dir * 1} L -5.5 ${dir * 1} Z`} fill={color} stroke="var(--plan-bg)" strokeWidth={1.2} />
      </g>
    )
  }
  /** Which side of a door its handle is, seen from here: the other one from its hinges. */
  const handleRight = (o: Opening) => Math.cos(o.angle) * f.d.x + Math.sin(o.angle) * f.d.y >= 0 !== !!o.hinge
  const placeTyped = (what: Along, n: number, visit: number) => {
    if (selOpening) {
      const { o, s } = selOpening
      moveItem(`opening:${o.id}`, what === 'left' ? n + o.width / 2 : what === 'right' ? L - n - o.width / 2 : s, (what === 'up' ? n : o.sill) + o.height / 2, `at${what}${o.id}:${visit}`, true)
    } else if (selItem && sel) moveItem(`${sel.t}:${selItem.it.id}`, what === 'left' ? n : what === 'right' ? L - n : selItem.s, what === 'up' ? n : selItem.it.h, `at${what}${selItem.it.id}:${visit}`, true)
  }
  const ghost = ui.tool === 'wish' || ui.tool === 'point' || ui.tool === 'board' || ui.tool === 'asset' ? hover && hover.s > -0.05 && hover.s < L + 0.05 && hover.z > -0.05 && hover.z < H + 0.05 ? place(hover.s, hover.z) : null : null
  // what the next tap of the Cable tool would draw
  const ahead = (() => {
    if (ui.tool !== 'connect' || !draft || !hover) return null
    const band = hover.z > H - 0.02 ? 'ceiling' : hover.z < 0.02 ? 'floor' : null
    const at = place(hover.s, hover.z)
    const pen = draft.pen
    const inVoid = !pen || pen.in === 'ceiling' || pen.in === 'floor'
    const voidZ = (w: 'ceiling' | 'floor') => (w === 'floor' ? -VOID * 0.55 : H + VOID * 0.55)
    const t = draft.tip
    const endZ = band ? voidZ(band) : at.z
    if (inVoid) {
      const z0 = voidZ(pen?.in === 'floor' ? 'floor' : 'ceiling')
      return [...(t ? [{ s: t.s, z: z0 }] : []), { s: at.s, z: z0 }, { s: at.s, z: endZ }]
    }
    if (!t) return null
    if (band) return [t, { s: at.s, z: t.z }, { s: at.s, z: endZ }]
    return [t, { s: t.s, z: at.z }, { s: at.s, z: at.z }]
  })()

  return (
    <div ref={ref} className="canvas-fill elev" style={{ cursor: ui.tool === 'select' ? 'default' : 'crosshair' }} onContextMenu={(e) => e.preventDefault()}>
      <svg
        ref={svgRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <pattern id="elev-joists" width={0.4} height={VOID} patternUnits="userSpaceOnUse">
            <rect x={0.17} y={0.03} width={0.06} height={VOID - 0.06} fill="var(--plan-joist)" />
          </pattern>
          <pattern id="elev-solid" width={0.16} height={0.16} patternUnits="userSpaceOnUse">
            <path d="M 0 0.16 L 0.16 0" stroke="var(--plan-joist)" strokeWidth={0.012} />
          </pattern>
        </defs>
        <g transform={`translate(${size.w / 2 - view.cx * k} ${size.h / 2 - view.cy * k}) scale(${k})`} style={{ ['--px' as string]: 1 / k }}>
          {/* the joist space over the ceiling, and what is under the floor */}
          {slope ? (
            <g data-hit="band:ceiling">
              <path d={`M ${slope.map((q) => `${q.s} ${Y(q.z)}`).join(' L ')} L ${[...slope].reverse().map((q) => `${q.s} ${Y(q.z + VOID * 0.7)}`).join(' L ')} Z`} className="elev-void" />
            </g>
          ) : (
            <g data-hit="band:ceiling">
              <rect x={-0.1} y={Y(H + VOID)} width={L + 0.2} height={VOID} className="elev-void" />
              <rect x={-0.1} y={Y(H + VOID)} width={L + 0.2} height={VOID} fill="url(#elev-joists)" opacity={0.5} />
            </g>
          )}
          <g data-hit="band:floor">
            <rect x={-0.1} y={Y(0)} width={L + 0.2} height={VOID} className="elev-void" />
            <rect x={-0.1} y={Y(0)} width={L + 0.2} height={VOID} fill={solidFloor ? 'url(#elev-solid)' : 'url(#elev-joists)'} opacity={0.5} />
          </g>
          {noted && <text x={L / 2} y={Y(top + VOID) - px(7)} textAnchor="middle" fontSize={px(11)} className="elev-note">
            {slope ? (Math.max(...slope.map((q) => q.z)) < 0.3 ? 'The roof comes down to the floor here: there is no wall to fix to' : `The roof · ${mm(Math.max(...slope.map((q) => q.z)))} at its highest`) : 'Above the ceiling'}
          </text>}
          {noted && <text x={L / 2} y={Y(-VOID) + px(15)} textAnchor="middle" fontSize={px(11)} className="elev-note">
            {solidFloor ? 'Solid floor — nothing can be run under it' : 'Under the floor'}
          </text>}

          {/* the wall itself, with the walls it meets at each end */}
          {slope ? (
            <path d={`M 0 ${Y(0)} L ${slope.map((q) => `${q.s} ${Y(q.z)}`).join(' L ')} L ${L} ${Y(0)} Z`} className="elev-wall" />
          ) : (
            <>
              <rect x={0} y={Y(H)} width={L} height={H} className="elev-wall" />
              <rect x={-0.1} y={Y(H)} width={0.1} height={H} className="elev-return" />
              <rect x={L} y={Y(H)} width={0.1} height={H} className="elev-return" />
            </>
          )}

          <GlassFace glass={glass} top={headOn} y={Y} />

          {/* the wall itself pointed out, or as much of it as this is */}
          {lights &&
            level.walls
              .filter((w) => lights.walls.has(w.id))
              .map((w) => {
                const [a, b] = [toFace(f, w.a), toFace(f, w.b)]
                const [s0, s1] = [Math.max(0, Math.min(a.s, b.s)), Math.min(L, Math.max(a.s, b.s))]
                return Math.abs(a.off) < 0.3 && Math.abs(b.off) < 0.3 && s1 - s0 > 0.05 ? <rect key={w.id} x={s0} y={Y(H)} width={s1 - s0} height={H} fill="#ff2d2d" fillOpacity={0.14} stroke="#ff2d2d" strokeWidth={3.5} vectorEffect="non-scaling-stroke" pointerEvents="none" /> : null
              })}

          {/* where a buried cable is expected: along the top, down the corners, and level with or above and below each accessory */}
          {!slope && (ui.tool === 'connect' || sel?.t === 'cable') && (
            <g className="elev-zone" pointerEvents="none">
              <rect x={0} y={Y(H)} width={L} height={0.15} />
              <rect x={0} y={Y(H)} width={0.15} height={H} />
              <rect x={L - 0.15} y={Y(H)} width={0.15} height={H} />
              {[...points, ...boards]
                .filter((q) => q.side === 'front')
                .map((q) => (
                  <g key={q.it.id}>
                    <rect x={q.s - 0.06} y={Y(H)} width={0.12} height={H} />
                    <rect x={0} y={Y(q.it.h + 0.06)} width={L} height={0.12} />
                  </g>
                ))}
            </g>
          )}

          {/* heights worth lining up with */}
          {noted && GUIDES.filter((g) => g.z < H).map((g) => (
            <g key={g.z} pointerEvents="none">
              <line x1={0} y1={Y(g.z)} x2={L} y2={Y(g.z)} className="elev-guide" vectorEffect="non-scaling-stroke" />
              <text x={tagX} y={Y(g.z) - (narrow ? px(7) : 0)} textAnchor={narrow ? 'start' : 'end'} dominantBaseline="central" fontSize={px(10.5)} className="elev-note">
                {mm(g.z)}
              </text>
            </g>
          ))}
          {!slope && noted && (
            <text x={tagX} y={Y(H) + (narrow ? px(9) : 0)} textAnchor={narrow ? 'start' : 'end'} dominantBaseline="central" fontSize={px(10.5)} className="elev-note">
              {mm(H)}
            </text>
          )}
          {!narrow && (
            <text x={tagX} y={Y(0)} textAnchor="end" dominantBaseline="central" fontSize={px(10.5)} className="elev-note">
              0
            </text>
          )}
          {/* a rule along the floor, a mark every half metre */}
          {Array.from({ length: Math.floor(L / 0.5) + 1 }, (_, i) => i * 0.5).map((s) => (
            <g key={s} pointerEvents="none">
              <line x1={s} y1={Y(0)} x2={s} y2={Y(0) + px(s % 1 === 0 ? 7 : 4)} stroke="var(--plan-wall)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              {s % 1 === 0 && k > 36 && (
                <text x={s} y={Y(-VOID) + px(30)} textAnchor="middle" fontSize={px(10)} className="elev-note">
                  {s} m
                </text>
              )}
            </g>
          ))}

          {/* doors, windows and gaps */}
          {openings.map(({ o, s }) => {
            const isSel = sel?.t === 'opening' && sel.id === o.id
            const x = s - o.width / 2
            const top = Math.min(H, o.sill + o.height)
            // under an arch it is as high as where that starts
            const face = doorFace(underArch(o), H, handleRight(o) === !!o.hinge)
            const [name, kind] = [openingName(o), o.kind === 'door' ? 'Door' : o.kind === 'window' ? 'Window' : 'Opening']
            return (
              <g key={o.id} data-hit={`opening:${o.id}`} style={{ cursor: 'pointer' }}>
                {o.arch ? (
                  <path d={`M${outline(o, s).map((q) => `${q.x} ${Y(Math.min(H, q.y))}`).join('L')}Z`} className={`elev-opening ${o.kind} ${isSel ? 'sel' : ''}`} vectorEffect="non-scaling-stroke" />
                ) : (
                  <rect x={x} y={Y(top)} width={o.width} height={top - o.sill} className={`elev-opening ${o.kind} ${isSel ? 'sel' : ''}`} vectorEffect="non-scaling-stroke" />
                )}
                {face && <FaceMarks face={face} at={(q) => ({ x: s + q.x, y: Y(q.y) })} />}
                {!face && o.kind === 'window' && (
                  <path d={`M ${s} ${Y(top)} L ${s} ${Y(o.sill)} M ${x} ${Y((top + o.sill) / 2)} L ${x + o.width} ${Y((top + o.sill) / 2)}`} className="elev-glazing" vectorEffect="non-scaling-stroke" />
                )}
                {!face && o.kind === 'door' && (o.width > PAIR ? [-0.08, 0.08] : [(handleRight(o) ? 1 : -1) * (o.width / 2 - 0.08)]).map((at) => <circle key={at} cx={s + at} cy={Y(1)} r={0.025} className="elev-knob" />)}
                {!face && o.kind === 'door' && o.width > PAIR && <path d={`M ${s} ${Y(top)} L ${s} ${Y(o.sill)}`} className="elev-glazing" vectorEffect="non-scaling-stroke" />}
                {k > 40 && (
                  <text x={s} y={Y(top) + px(14)} textAnchor="middle" fontSize={px(10)} className={`elev-note ${face ? 'on-face' : ''}`} strokeWidth={face ? px(3) : undefined}>
                    {face && name.length * px(5.6) < o.width ? name : kind}
                  </text>
                )}
              </g>
            )
          })}

          {/* the furniture, under the wiring of the wall that it is in front of */}
          <g pointerEvents={['select', 'asset', 'obs', 'note', 'explain', 'wish'].includes(ui.tool) ? undefined : 'none'}>
            {assets.map(({ it: a, spec, s, wide, square }) => fabricOf(a) ? <BuiltOnWall key={a.id} p={p} a={a} level={level} s={s} wide={wide} square={square} picked={sel?.t === 'asset' && sel.id === a.id} /> : a.lib && <ThingByWall key={a.id} a={a} spec={spec} s={s} wide={wide} square={square} k={k} named={ui.layers.labels} picked={sel?.t === 'asset' && sel.id === a.id} />)}
          </g>

          {/* cables in and on the wall */}
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            {cables.map((c) => {
              if (!lights?.cables.has(c.id) && (alone || !ui.layers.cables || hiddenCircuit(c.circuitId))) return null
              const isSel = sel?.t === 'cable' && sel.id === c.id
              const dash = c.role === 'switch' ? '5 4' : c.role === 'switched' ? '9 3 2 3' : undefined
              return (
                <g key={c.id} data-hit={`cable:${c.id}`} style={{ cursor: 'pointer' }}>
                  {c.runs.map((r, i) => (
                    <g key={i}>
                      {isSel && <path d={line(r)} stroke="#fff" strokeWidth={8} opacity={0.5} vectorEffect="non-scaling-stroke" />}
                      <path d={line(r)} stroke={c.color} strokeWidth={isSel ? 3.2 : 2.4} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
                      <path d={line(r)} stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" />
                      {lights?.cables.has(c.id) && <LitLine d={line(r)} />}
                      {endMark(r.pts[0], r.from, c.color, `a${i}`)}
                      {endMark(r.pts[r.pts.length - 1], r.to, c.color, `b${i}`)}
                    </g>
                  ))}
                </g>
              )
            })}
            {/* runs left part-way */}
            {(alone ? [] : tails).map(({ t, runs, end }) => {
              const isSel = sel?.t === 'tail' && sel.id === t.id
              return (
                <g key={t.id}>
                  {runs.map((r, i) => (
                    <path key={i} d={line(r)} className="plan-tail" vectorEffect="non-scaling-stroke" />
                  ))}
                  {end && (
                    <g data-hit={`tail:${t.id}`} transform={`translate(${end.s} ${Y(end.z)})`} style={{ cursor: 'pointer' }}>
                      <circle r={px(isSel ? 10 : 8)} className={`plan-tail-end ${isSel ? 'sel' : ''}`} vectorEffect="non-scaling-stroke" />
                      <circle r={px(2.6)} className="plan-tail-dot" />
                      <circle r={px(17)} fill="transparent" />
                    </g>
                  )}
                </g>
              )
            })}
            {/* the cable being drawn, and what the next tap would add */}
            {draft && (
              <g pointerEvents="none">
                {draft.runs.map((r, i) => (
                  <path key={i} d={line(r)} stroke="var(--accent)" strokeWidth={3} strokeDasharray="7 5" vectorEffect="non-scaling-stroke" />
                ))}
                {ahead && <path d={'M' + ahead.map((q) => `${q.s} ${Y(q.z)}`).join(' L')} stroke="var(--accent)" strokeWidth={1.6} strokeDasharray="3 4" opacity={0.85} vectorEffect="non-scaling-stroke" />}
                {draft.tip && (
                  <g transform={`translate(${draft.tip.s} ${Y(draft.pen?.in === 'ceiling' || !draft.pen ? H + VOID * 0.55 : draft.pen.in === 'floor' ? -VOID * 0.55 : draft.tip.z)})`}>
                    <circle r={px(8)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    <circle r={px(3)} fill="var(--accent)" />
                  </g>
                )}
              </g>
            )}
          </g>

          {/* things on the other side of this wall, for lining up back to back */}
          {[...points, ...boards]
            .filter((q) => q.side === 'back')
            .map((q) => (
              <g key={q.it.id} transform={`translate(${q.s} ${Y(q.it.h)})`} pointerEvents="none" opacity={0.45}>
                <circle r={sym * 1.15} fill="none" stroke="var(--plan-text)" strokeWidth={1.2} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
              </g>
            ))}

          {/* equipment standing against the wall */}
          {assets
            .filter(({ it }) => !it.lib && !faint('assets', it.id))
            .map(({ it: a, s, wide }) => {
              const isSel = sel?.t === 'asset' && sel.id === a.id
              const cat = catOf(a)
              return (
                <g key={a.id} data-hit={`asset:${a.id}`} style={{ cursor: 'pointer' }}>
                  <rect x={s - wide / 2} y={Y(a.h + a.ht)} width={wide} height={a.ht} rx={0.02} fill={cat.color} fillOpacity={isSel ? 0.34 : 0.2} stroke={cat.color} strokeWidth={isSel ? 2.4 : 1.2} vectorEffect="non-scaling-stroke" />
                  <g transform={`translate(${s} ${Y(a.h + a.ht / 2)}) scale(${Math.min(sym, wide / 2.4, a.ht / 2.4)})`}>
                    <AssetSymbol color={cat.color} selected={isSel} letter={cat.label[0]} />
                  </g>
                  {ui.layers.labels && k > 44 && (
                    <text x={s} y={Y(a.h) + px(13)} textAnchor="middle" fontSize={px(10)} className="plan-pt-label">
                      {a.name}
                    </text>
                  )}
                </g>
              )
            })}

          {/* accessories and boards on this wall */}
          {(ui.layers.points || !!lights?.points.size) &&
            points
              .filter((q) => q.side === 'front' && (ui.layers.points || lights!.points.has(q.it.id)))
              .map(({ it: pt, s }) => {
                const isSel = sel?.t === 'point' && sel.id === pt.id
                const isFrom = cd?.from.t === 'p' && cd.from.id === pt.id
                const color = pt.circuitId ? (p.circuits.find((c) => c.id === pt.circuitId)?.color ?? '#9aa7b8') : '#9aa7b8'
                const plate = plateOf(pt.kind)
                // an accessory is drawn on its plate, to size, from where that is more than the symbol
                const mark = plate ? Math.max(PLATE * 0.36, 10 / k) : sym
                const shown = PLATE * 0.45 > mark
                return (
                  <g key={pt.id} data-hit={`point:${pt.id}`} transform={`translate(${s} ${Y(pt.h)})`} style={{ cursor: 'pointer' }}>
                    {(isSel || isFrom) && <circle r={Math.max(mark * 1.9, shown ? plate! * 0.68 : 0)} fill={isFrom ? 'var(--accent-soft)' : 'var(--blue-soft)'} stroke={isFrom ? 'var(--accent)' : 'var(--blue)'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                    {/* its cables stop at the plate, seen or not */}
                    {plate && <rect x={-plate / 2} y={-PLATE / 2} width={plate} height={PLATE} rx={0.008} className="elev-plate" style={shown ? undefined : { stroke: 'none' }} vectorEffect="non-scaling-stroke" />}
                    <g transform={`scale(${mark})`}>
                      <PointSymbol kind={pt.kind} color={color} selected={isSel} dim={alone ? faint('points', pt.id) : hiddenCircuit(pt.circuitId) && !lights?.points.has(pt.id)} way={ways.get(pt.id)} />
                    </g>
                    <circle r={px(16)} fill="transparent" />
                    {ui.layers.labels && k > 60 && pt.label && (
                      <text x={0} y={mark * 2.1} textAnchor="middle" fontSize={px(9.5)} className="plan-pt-label">
                        {pt.label}
                      </text>
                    )}
                  </g>
                )
              })}
          {boards
            .filter((q) => q.side === 'front')
            .map(({ it: b, s }) => {
              const isSel = sel?.t === 'board' && sel.id === b.id
              const isFrom = cd?.from.t === 'b' && cd.from.id === b.id
              const bw = Math.min(0.9, 0.2 + b.ways * 0.018)
              return (
                <g key={b.id} data-hit={`board:${b.id}`} transform={`translate(${s} ${Y(b.h)})`} style={{ cursor: 'pointer' }} opacity={faint('boards', b.id) ? 0.3 : undefined}>
                  {(isSel || isFrom) && <rect x={-bw / 2 - px(6)} y={-0.14 - px(6)} width={bw + px(12)} height={0.28 + px(12)} rx={px(5)} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                  <rect x={-bw / 2} y={-0.14} width={bw} height={0.28} rx={0.015} className="elev-board" vectorEffect="non-scaling-stroke" />
                  <g transform={`scale(${Math.min(sym, 0.11)})`}>
                    <BoardSymbol selected={isSel} />
                  </g>
                  <rect x={-Math.max(bw / 2, px(16))} y={-Math.max(0.14, px(16))} width={Math.max(bw, px(32))} height={Math.max(0.28, px(32))} fill="transparent" />
                  {ui.layers.labels && k > 36 && (
                    <text x={0} y={0.14 + px(13)} textAnchor="middle" fontSize={px(10)} className="plan-pt-label" style={{ fontWeight: 800 }}>
                      {b.name}
                    </text>
                  )}
                </g>
              )
            })}

          {marks.map((m) => {
            const isSel = !!sel && 'id' in sel && `${sel.t}:${sel.id}` === m.hit
            return (
              <g key={m.hit} data-hit={m.hit} transform={`translate(${m.s} ${Y(m.z)})`} style={{ cursor: 'pointer' }}>
                <g transform={`scale(${sym * 1.1})`}>{m.color ? <NoteMark color={m.color} selected={isSel} /> : <ObsSymbol code={m.code} selected={isSel} />}</g>
                <circle r={px(15)} fill="transparent" />
              </g>
            )
          })}

          {wishes.map(({ w, s }) => (
            <WishItem key={w.id} w={{ ...w, x: s, y: Y(w.h) }} k={k} selected={sel?.t === 'wish' && sel.id === w.id} flat={sym} />
          ))}

          {assets
            .filter(({ it }) => it.lib && sel?.t === 'asset' && sel.id === it.id)
            .map(({ it: a, s, wide }) => (
              <PickedThing key={a.id} a={a} k={k} x={s} y={Y(a.h + a.ht / 2)} size={[wide, a.ht]} />
            ))}

          {/* how high, and how far along, whatever is selected is */}
          {selItem && selItem.side === 'front' && (
            <g pointerEvents="none" className="elev-dim">
              <line x1={selItem.s} y1={Y(0)} x2={selItem.s} y2={Y(selItem.it.h)} vectorEffect="non-scaling-stroke" />
              <line x1={0} y1={Y(selItem.it.h)} x2={selItem.s} y2={Y(selItem.it.h)} vectorEffect="non-scaling-stroke" />
              <text x={selItem.s + px(7)} y={Y(selItem.it.h / 2)} dominantBaseline="central" fontSize={px(11)}>
                {mm(selItem.it.h)} up
              </text>
              <text x={selItem.s / 2} y={Y(selItem.it.h) - px(6)} textAnchor="middle" fontSize={px(11)}>
                {selItem.s.toFixed(2)} m
              </text>
            </g>
          )}

          {lit && <LitMarks on={lit} k={k} see={over && seenOf(view, k, size, over)} cables={lights ? cables.filter((c) => lights.cables.has(c.id)).flatMap((c) => c.runs.map((r) => r.pts.map((q) => v(q.s, Y(q.z))))) : undefined} />}

          {/* where the next item would go */}
          {ghost && ui.tool === 'asset' && ui.placeLib && lib && hover && (() => {
            const to = lib.wouldLand(libSpot(hover.s, hover.z))
            if (!to) return null
            const { s, wide } = byWall(f, { ...to, w: to.body.w, d: to.body.d })
            const { ht } = to.body
            return <rect x={s - wide / 2} y={Y(to.h + ht)} width={wide} height={ht} rx={0.02} className="thing-to" vectorEffect="non-scaling-stroke" pointerEvents="none" />
          })()}
          {ghost && !(ui.tool === 'asset' && ui.placeLib) && (
            <g pointerEvents="none" opacity={0.75}>
              <line x1={0} y1={Y(ghost.z)} x2={L} y2={Y(ghost.z)} className="elev-guide live" vectorEffect="non-scaling-stroke" />
              <line x1={ghost.s} y1={Y(0)} x2={ghost.s} y2={Y(H)} className="elev-guide live" vectorEffect="non-scaling-stroke" />
              {ui.tool === 'asset' ? (
                (({ w, d, ht }) => {
                  const h = Math.max(0, snap(ghost.z - ht / 2))
                  return <rect x={toFace(f, against(ghost.s, h, { w, d })).s - w / 2} y={Y(h + ht)} width={w} height={ht} rx={0.02} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                })(ASSET_TYPE[ui.placeAsset] ?? ASSET_TYPE.other)
              ) : (
                <circle cx={ghost.s} cy={Y(ghost.z)} r={sym * 1.1} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              )}
              <text x={ghost.s + sym * 1.5} y={Y(ghost.z) - sym * 1.3} fontSize={px(11.5)} className="elev-read">
                {mm(ghost.z)} up · {ghost.s.toFixed(2)} m along
              </text>
            </g>
          )}
        </g>
      </svg>

      {ui.tool === 'select' && !readOnly(useStore.getState()) && (selOpening || (selItem && selItem.side === 'front')) && (
        <WallPlace
          key={selOpening?.o.id ?? selItem?.it.id}
          edges={!!selOpening}
          L={L}
          left={selOpening ? selOpening.s - selOpening.o.width / 2 : selItem!.s}
          right={selOpening ? L - selOpening.s - selOpening.o.width / 2 : L - selItem!.s}
          up={selOpening ? (selOpening.o.kind === 'window' ? selOpening.o.sill : undefined) : selItem!.it.h}
          onSet={placeTyped}
        />
      )}

      {/* the Cable tool: what has been drawn, and where to take it next */}
      {ui.tool === 'connect' && cd && (
        <div className="float elev-bar" role="group" aria-label="The cable being drawn">
          <span>
            {!draft
              ? ''
              : landed
                ? `Connected to ${nodeName(p, cd.from)}. To carry on from there, tap the next item, or where the cable goes next.`
              : draft.pen?.in === 'ceiling' || !draft.pen
                ? `Up in the ceiling${draft.tip ? '' : ', away from this wall'}. Tap the wall where it comes down — or look at the ceiling to run it across.`
                : draft.pen.in === 'floor'
                  ? `Under the floor${draft.tip ? '' : ', away from this wall'}. Tap the wall where it comes up — or look under the floor to run it across.`
                  : !draft.tip
                    ? 'This run is at another wall. Take it up to the ceiling to bring it over to this one.'
                    : `On the wall, ${mm(draft.tip.z)} up. Tap where it goes next, or the item it ends at.`}
          </span>
          {draft && draft.pen?.in !== 'ceiling' && draft.pen && (
            <button className="btn primary sm" onClick={() => setUi({ cableRoute: 'ceiling', cableH: undefined })}>
              <ArrowUpToLine size={15} /> <span className="long">Up to the ceiling</span>
              <span className="short">Ceiling</span>
            </button>
          )}
          {draft && draft.pen?.in !== 'floor' && !solidFloor && (
            <button className="btn sm" onClick={() => setUi({ cableRoute: 'floor', cableH: undefined })}>
              <ArrowDownToLine size={15} /> <span className="long">Under the floor</span>
              <span className="short">Floor</span>
            </button>
          )}
          {(draft?.pen?.in === 'ceiling' || draft?.pen?.in === 'floor' || !draft?.pen) && (
            <button className="btn primary sm" onClick={() => setUi({ face: draft?.pen?.in === 'floor' ? 'floor' : 'ceiling', cableRoute: draft?.pen?.in === 'floor' ? 'floor' : 'ceiling' })}>
              Look at the {draft?.pen?.in === 'floor' ? 'floor' : 'ceiling'}
            </button>
          )}
          {(cd.pts.length > 0 || risen) && (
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
          <button className={`btn sm ${landed ? 'primary' : 'ghost'}`} onClick={cancelCable}>
            {landed ? 'Done' : 'Cancel'}
          </button>
        </div>
      )}

      <div className="float zoombar">
        <button className="icon-btn sm" onClick={() => setView((vw) => ({ ...vw, k: Math.min(900, vw.k * 1.3) }))} aria-label="Zoom in">
          <Plus size={17} />
        </button>
        <button className="icon-btn sm" onClick={() => setView((vw) => ({ ...vw, k: Math.max(14, vw.k / 1.3) }))} aria-label="Zoom out">
          <Minus size={17} />
        </button>
        <button
          className="icon-btn sm"
          onClick={fit}
          aria-label="Fit the wall to the screen"
          title="Fit the wall to the screen"
        >
          <Maximize size={15} />
        </button>
      </div>
    </div>
  )
}

/** Which wall is being looked at, with the way round to the others of its room, its other side, and back to the plan to choose another. */
export function WallHead() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const building = p.buildings.find((b) => b.id === ui.buildingId) ?? p.buildings[0]
  const level = building?.levels.find((l) => l.id === ui.levelId) ?? building?.levels[0]
  const wf = level ? faceOf(level, ui.elev) : undefined
  if (!level || !wf) return null
  const f = frame(wf)
  const room = wf.roomId ? level.rooms.find((r) => r.id === wf.roomId) : undefined
  const sides = room ? roomSides(room) : []
  const turn = (by: number) => {
    if (!room || !sides.length || wf.side === undefined) return
    // round the outside of a room the walls come the other way about
    const i = (wf.side + (wf.out ? -by : by) + sides.length) % sides.length
    setUi({ elev: { ...sides[i], roomId: room.id, side: i, out: wf.out }, selection: null })
  }
  const many = sides.length > 1 && wf.side !== undefined
  const behind = faceBehind(level, wf)
  const behindRoom = behind?.roomId && !behind.out ? level.rooms.find((r) => r.id === behind.roomId) : undefined
  return (
    <div className="elev-head">
      {many && (
        <button className="icon-btn sm" onClick={() => turn(-1)} aria-label="Turn to the wall on the left" title="Turn to the wall on the left">
          <ChevronLeft size={18} />
        </button>
      )}
      <button className="elev-thumb" onClick={() => setUi({ face: 'plan', pickWall: true, selection: null })} aria-label="Choose another wall on the plan" title="Choose another wall on the plan">
        <RoomThumb poly={room?.poly} sides={sides} f={f} on={wf.out ? undefined : wf.side} />
      </button>
      <div className="elev-title">
        <b className="ellipsis">
          {room ? room.name : 'Wall'}
          {wf.out ? ' — from outside' : ''}
        </b>
        <span className="tiny muted ellipsis">
          {many ? `wall ${wf.side! + 1} of ${sides.length} · ` : ''}looking {faceLooks(f)} · {f.L.toFixed(2)} m
        </span>
      </div>
      {many && (
        <button className="icon-btn sm" onClick={() => turn(1)} aria-label="Turn to the wall on the right" title="Turn to the wall on the right">
          <ChevronRight size={18} />
        </button>
      )}
      {behind && (
        <button
          className="icon-btn sm elev-flip"
          onClick={() => setUi({ elev: behind, selection: null })}
          aria-label="See this wall from the other side"
          title={`The other side of this wall${behindRoom ? ` — ${behindRoom.name}` : behind.out ? ' — from outside' : ''}`}
        >
          <FlipHorizontal2 size={17} />
        </button>
      )}
    </div>
  )
}

/** The room from above, the size of a button, with the wall being looked at picked out and a dot where the onlooker stands. */
function RoomThumb({ poly, sides, f, on }: { poly?: Vec2[]; sides: { a: Vec2; b: Vec2 }[]; f: Frame; on?: number }) {
  const pts = poly?.length ? poly : [f.a, f.b]
  const xs = pts.map((q) => q.x)
  const ys = pts.map((q) => q.y)
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  const w = Math.max(...xs) - x0
  const h = Math.max(...ys) - y0
  const u = Math.max(w, h, 0.5)
  const pad = u * 0.3
  const m = v((f.a.x + f.b.x) / 2, (f.a.y + f.b.y) / 2)
  return (
    <svg viewBox={`${x0 - pad - (u - w) / 2} ${y0 - pad - (u - h) / 2} ${u + pad * 2} ${u + pad * 2}`} width="100%" height="100%" aria-hidden="true">
      {poly?.length ? <polygon points={poly.map((q) => `${q.x},${q.y}`).join(' ')} className="elev-mini-room" /> : null}
      {sides.map((sd, i) => (i === on ? null : <line key={i} x1={sd.a.x} y1={sd.a.y} x2={sd.b.x} y2={sd.b.y} className="elev-mini-wall" />))}
      <line x1={f.a.x} y1={f.a.y} x2={f.b.x} y2={f.b.y} className="elev-mini-wall on" />
      <circle cx={m.x + f.n.x * u * 0.22} cy={m.y + f.n.y * u * 0.22} r={u * 0.085} className="elev-mini-dot" />
    </svg>
  )
}
