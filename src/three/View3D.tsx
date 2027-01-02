import { Armchair, ArrowDown, ArrowUp, BrickWall, Camera, ClipboardPlus, DoorOpen, Ellipsis, Eye, Footprints, Ghost, Lightbulb, MapPinCheck, Navigation, Network, PaintRoller, Pencil, Ruler, SwatchBook, Trees, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { bbox, goingUp, levelPoints } from '../geom/geom'
import { useRole } from '../account/state'
import { chooseLayers, readOnly, useProject, useStore, useUi, type Target, type UI } from '../model/store'
import type { ID, Project, Selection } from '../model/types'
import { DiagramHud } from '../features/Diagram'
import { dress } from '../features/dress'
import { OperateHud } from '../features/Operate'
import { beCamera } from '../features/camera'
import { mayMake, newJob } from '../features/explaining'
import { useScene } from '../features/scene'
import { useLights } from '../features/spotlight'
import { groupsOfSwitch } from '../model/lighting'
import { asItStands, tapDoor, useDoors } from '../model/doorway'
import { takesFinish } from '../model/fabric'
import { type FinishOn, keyOf } from '../model/finishing'
import { usesOf } from '../model/library'
import { isPressed, operateAt, setOperate, workingOf } from '../model/operate'
import { RoofIcon } from '../features/Roof'
import { useShelf, useShelfFor } from '../features/useShelf'
import { withFurniture } from '../model/site'
import { menuUp, useMenu } from '../features/things'
import { whatIsOver, whenSettled } from '../plan/clear'
import { useDrawing } from '../plan/Tracing'
import { SIDEWAYS, useIsPhone, useOver, useScreen } from '../ui/kit'
import { openWall } from './BackToWalk'
import { watchOver } from './beside'
import { Editing } from './Editing'
import { CalmView } from './Calm'
import { beginCalm, roomById, standOf, turnCalm } from './calm'
import { MiniMap } from './MiniMap'
import { PictureSheet } from './PictureSheet'
import { ShowRound } from './ShowRound'
import { ON_FLOOR, ON_ROOF, goTo } from './hands'
import { openView } from './keep'
import { showRound } from './round'
import { surfaceTapped } from './tapped'
import type { Found, Measured, Viewer, WallSpot } from './viewer'
import { groundLevel, remember, type Stood } from './walk'
import { useWalking } from './walking'
import { homeOf, picked, placeOf, roomAt, sayWhat, targetName } from './where'
import './three.css'

/** The last camera position taken from the store. */
let lastShot = 0
/** The last place gone to because it was asked for from outside: once is enough, however often the view is opened again. */
let lastGo: { nonce: number; target?: Target; project: ID } | undefined
/** Whether somewhere has been asked for that has not been gone to yet. */
const toGoTo = (u: UI, project: ID): boolean => !!u.target && u.teleportNonce > 0 && !(lastGo?.nonce === u.teleportNonce && lastGo.target === u.target && lastGo.project === project)
const toShow = (u: UI): boolean => !!u.shot && u.shot.nonce !== lastShot
const NONE = {}
/** Somebody who has walked about once knows how it is done. */
let walked = false

export function View3D() {
  const p = useProject()
  const ui = useUi()
  const theme = useStore((s) => s.settings.theme)
  const { setUi, setLayers } = useStore.getState()
  const host = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer | null>(null)
  /** The view, once it is there to be drawn on. It is the same one that is opened again, so each time has a number of its own. */
  const [open, setOpen] = useState<{ vw: Viewer; n: number }>()
  const [failed, setFailed] = useState(false)
  /** How many times it has been asked for again after it could not be had. */
  const [tries, setTries] = useState(0)
  /** What was being looked for, once it has been reached. */
  const [here, setHere] = useState<string>()
  const [aiming, setAiming] = useState(false)
  /** A floor that has been tapped from outside, to be walked on. */
  const [spot, setSpot] = useState<Stood>()
  /** What was tapped on foot: a wall that can be looked behind, and whatever can be changed about it, or about the floor or the ground there. */
  const [near, setNear] = useState<{ wall?: WallSpot; sel?: NonNullable<Selection> }>()
  /** The surface that was tapped, where on it, and what came to be selected with it. */
  const [surface, setSurface] = useState<{ on: FinishOn; at?: Found['at']; sel?: Selection }>()
  const [more, setMore] = useState(false)
  useOver(more ? () => setMore(false) : undefined)
  const [picture, setPicture] = useState<{ blob: Blob; where: string }>()
  const [measured, setMeasured] = useState<Measured | null>(null)
  const [hint, setHint] = useState(!walked)
  const walk = ui.mode === 'walk'
  const round = walk && !!ui.round
  /** It is only being looked at, and what the view is held to. */
  const { calm } = ui
  const calmly = useMemo(() => {
    const r = calm?.room ? roomById(p, calm.room)?.r : undefined
    return calm && { held: calm.as === 'rooms', room: calm.room, stand: r && standOf(r), nonce: calm.nonce }
  }, [calm, p])
  const ro = useStore(readOnly)
  const role = useRole()
  const measuring = ui.tool === 'measure'
  /** Nothing in hand: a tap picks something, or is somewhere to go. */
  const free = ui.tool === 'select'
  /** To draw on a floor the view is cut away to it, and the walls are seen through; and what goes into a roof needs the roof there. On foot it is all as it stands. */
  const forced = walk ? undefined : ON_FLOOR.has(ui.tool) ? 'floor' : ON_ROOF.has(ui.tool) ? 'roof' : undefined
  const layers = useMemo(() => (calm ? { ...ui.layers, plain: true, xray: false, structure: false, ceilings: true, outside: true, ...(calm.as === 'rooms' && { allLevels: !walk, roof: true }) } : forced === 'floor' ? { ...ui.layers, allLevels: false, xray: true } : forced === 'roof' ? { ...ui.layers, allLevels: true, roof: true } : ui.layers), [ui.layers, forced, calm, walk])
  /** The job's own switches being worked: what is on, and which way each gang has been pressed. */
  const work = useMemo(() => {
    if (!ui.operate) return undefined
    const { lit, spin } = workingOf(p, ui.sw, ui.off)
    const pressed = new Set([...new Set(p.switching.flatMap((g) => g.switches))].flatMap((id) => groupsOfSwitch(p, id).flatMap((g, i) => (isPressed(ui.sw, g.id, id) ? [`${id}:${i}`] : []))))
    return { lit, spin, pressed, day: !!ui.day }
  }, [p, ui.operate, ui.sw, ui.off, ui.day])

  /** Go in on foot and stand on the floor that was tapped. */
  const walkIn = useCallback((s: Stood) => {
    const st = useStore.getState()
    if (!st.project) return
    remember(st.project.id, s)
    st.setUi({ mode: 'walk', buildingId: s.buildingId, levelId: s.levelId, selection: null })
  }, [])

  useEffect(() => {
    try {
      const { viewer: vw, close } = openView(p.id, host.current!, {
        onTap: ({ x, y }, met) => {
          const st = useStore.getState()
          // with the finishes open it is the wall behind a switch that is meant, and the one that a window is in
          const choosing = st.ui.panel === 'finishes'
          const built = choosing && met.hit?.startsWith('asset:') && takesFinish(st.project?.assets.find((a) => `asset:${a.id}` === met.hit))
          const f = choosing && !built ? vw.find(x, y, { bare: true, solid: true }) : met
          const on = st.project && !readOnly(st) && !st.ui.operate && st.ui.tool === 'select' ? surfaceTapped(st.project, f, choosing) : undefined
          setSurface(on && { on, at: f.at })
          if (on && choosing) dress(on)
          return choosing
        },
        onDoor: (id) => void tapDoor(id),
        onPick: (sel) => {
          const st = useStore.getState()
          if (st.ui.operate) return operateAt(sel && 'id' in sel ? { t: sel.t, id: sel.id } : null)
          // on foot a door that is tapped opens or shuts. To change it is offered beside that
          if (sel?.t === 'opening' && st.ui.mode === 'walk' && tapDoor(sel.id)) {
            pick(vw, null)
            return setNear({ sel })
          }
          pick(vw, sel)
          setSurface((s) => s && { ...s, sel: useStore.getState().ui.selection })
          const pt = sel?.t === 'point' ? st.project?.points.find((x) => x.id === sel.id) : undefined
          if (pt?.circuitId && st.ui.diagram) st.setUi({ activeCircuitId: pt.circuitId })
        },
        onPose: (pose) => useWalking.setState({ pose }),
        onLevel: (buildingId, levelId) => useStore.getState().setUi({ buildingId, levelId }),
        onArrive: (t) => {
          const st = useStore.getState()
          if (st.project) setHere(targetName(st.project, t))
          // found: nothing left to point at
          if (st.ui.target?.t === t.t && st.ui.target.id === t.id) st.setUi({ target: undefined })
        },
        onLook: (look) => useWalking.setState({ look }),
        onAim: setAiming,
        onMeasure: setMeasured,
        onNear: (f) => setNear({ wall: f.wall, sel: f.hit ? picked(f.hit) : undefined }),
        onFloor: (at, go) => (at && go ? walkIn(at) : setSpot(at)),
        onLost: () => setFailed(true),
      })
      vw.markerEl = marker.current
      vw.atop = (what) => (host.current ? whatIsOver(host.current, what) : [])
      viewer.current = vw
      setOpen((o) => ({ vw, n: (o?.n ?? 0) + 1 }))
      return () => {
        close()
        viewer.current = null
      }
    } catch {
      setFailed(true)
    }
  }, [walkIn, p.id, tries])

  /** The floor that is being drawn on, with the drawing that is being traced over, if there is one. With nothing built over that yet, it is there whatever is in hand. */
  const own = ro ? undefined : p.buildings.find((b) => b.id === ui.buildingId)
  const storey = own?.levels.find((l) => l.id === ui.levelId)
  const under = storey?.underlay?.hidden ? undefined : storey?.underlay
  const on = ON_FLOOR.has(ui.tool) || (under && !storey?.rooms.length) ? own : undefined
  const src = useDrawing(under?.photoId)
  const floor = useMemo(() => {
    if (!on || !storey) return undefined
    const pts = levelPoints(storey, on)
    const bb = pts.length ? bbox(pts) : { minX: 0, minY: 0, maxX: 0, maxY: 0 }
    return { from: on.origin, turned: on.rotation, high: storey.elevation, mid: { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 }, under: under && src ? { u: under, src } : undefined }
  }, [on, storey, under, src])

  // it is drawn again when what the furniture looks like has come: until then each is a plain box of its size
  const shelf = useShelfFor(p)
  // what a customer would like has a mark of its own to find it by from above: on foot there is the way to it as well. What a scene is about is lit up
  const aim = ui.through || (!walk && ui.target?.t === 'wish') ? undefined : ui.target
  const goAsked = toGoTo(ui, p.id)
  const shotAsked = toShow(ui)
  const doors = useDoors()
  const seen = useMemo(() => asItStands(p, doors), [p, doors])
  const lights = useLights()
  useEffect(() => {
    viewer.current?.update(seen, {
      mode: walk ? 'walk' : '3d',
      layers,
      whole: ui.layers.allLevels || forced === 'roof',
      site: ui.tool === 'site',
      // what has been put out of sight of the wiring is fitted there all the same
      hidden: calm ? NONE : ui.hidden,
      solo: calm ? undefined : ui.solo,
      selection: ui.selection,
      target: aim,
      highlightCables: ui.highlightCables,
      buildingId: ui.buildingId,
      levelId: ui.levelId,
      ghost: ui.ghost,
      theme,
      work,
      measuring,
      floor,
      hold: goAsked || shotAsked,
      pins: calm ? undefined : ui.looking?.at,
      lights: calm ? undefined : lights,
      calm: calmly,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries, seen, shelf, walk, layers, ui.hidden, ui.solo, ui.selection, aim, ui.highlightCables, ui.buildingId, ui.levelId, ui.ghost, theme, work, measuring, floor, ui.tool === 'site', ui.looking?.at, lights, calmly])

  // somewhere asked for from outside — a search, an item's own panel: gone to once
  useEffect(() => {
    const t = ui.target
    if (!goAsked || !t) return
    // asked for on the plan some while ago, and another storey has been picked since: the view opens on that instead
    const at = placeOf(p, t)
    if (t.t === 'circuit' || !at?.levelId || at.levelId === useStore.getState().ui.levelId) viewer.current?.teleport(t)
    const taken = { nonce: ui.teleportNonce, target: t, project: p.id }
    // in a moment, rather than now: while the app is being worked on every view is opened twice over
    setTimeout(() => (lastGo = taken))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.teleportNonce, ui.target, p.id])

  // a camera position asked for from outside (the guided demo, a scene of a job): taken once, not again each time the view is opened.
  // From one scene to the next it is gone over to, for the eye to follow
  const shownIn = useRef<Viewer | null>(null)
  useEffect(() => {
    if (!ui.shot || ui.shot.nonce === lastShot) return
    const { nonce, from, to, w, h } = ui.shot
    setTimeout(() => (lastShot = nonce))
    // the words of a scene come up with it: what is clear of them is known once they are there
    if (ui.through) viewer.current?.leanFor()
    viewer.current?.shot(from, to, ui.through && shownIn.current === viewer.current ? 0.6 : undefined, { w, h })
    shownIn.current = viewer.current
    setHere(undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.shot?.nonce, walk])

  // a picture can be taken of it, for a scene of a job
  useEffect(
    () =>
      beCamera({
        view: walk ? 'walk' : '3d',
        size: () => ({ w: host.current?.clientWidth ?? 1, h: host.current?.clientHeight ?? 1 }),
        take: () => viewer.current?.picture() ?? null,
        arrive: () => viewer.current?.beThere(),
        going: () => {
          const { ui: u, project } = useStore.getState()
          return toShow(u) || (!!project && toGoTo(u, project.id)) || !!viewer.current?.going
        },
        spare: () => viewer.current?.spare() ?? { left: 0, top: 0, right: 0, bottom: 0 },
        from: () => {
          const { from, to } = viewer.current?.looking() ?? {}
          const { buildingId, levelId, layers: l } = useStore.getState().ui
          const pose = walk ? useWalking.getState().pose : undefined
          return from && to && { mode: walk ? 'walk' : '3d', eye: from, to, buildingId: pose?.buildingId ?? buildingId, levelId: pose?.levelId ?? levelId, ...(walk ? {} : viewer.current?.taken()), ...(!walk && l.allLevels ? { whole: true } : {}) }
        },
      }),
    [walk],
  )

  // the tools have changed, and so has what of the view they leave: a building that nobody has looked at any closer yet is kept in the middle of that
  const [phone, sideways] = [useIsPhone(), useScreen(SIDEWAYS)]
  useEffect(() => (walk ? undefined : whenSettled(() => viewer.current?.keepClear())), [walk, ui.tool, ui.dockGroup, ui.dockShut, ui.panel, phone, sideways])
  // the menu of finishes has a side of it to itself: the view goes to the middle of what that leaves, with what is being given another in sight
  const dressing = ui.panel === 'finishes'
  const wanted = useRef<Found['at']>(undefined)
  wanted.current = dressing && surface && ui.finishing && keyOf(surface.on) === keyOf(ui.finishing) ? surface.at : undefined
  useEffect(
    () =>
      watchOver(host.current, '.finishes', () => {
        const [vw, at] = [viewer.current, wanted.current]
        vw?.leanFor()
        if (!walk) vw?.keepClear()
        if (at) vw?.bringClear(at)
      }),
    [walk, dressing],
  )
  // the menu of furniture has a whole side of it: what is looked at goes to the middle of what that leaves, and back again
  const menu = menuUp(ui)
  const folded = useMenu((s) => s.folded)
  useEffect(() => {
    const el = host.current?.closest('.workspace')?.querySelector(':scope > .things')
    const tell = () => viewer.current?.leanFor()
    const ro = el && new ResizeObserver(tell)
    if (el) ro!.observe(el)
    const stop = whenSettled(tell)
    return () => {
      stop()
      ro?.disconnect()
    }
  }, [menu, folded, phone, sideways, walk])
  // what is said in the scene of a job has been put somewhere else on the view, or has gone from it
  const words = useScene((s) => s.box)
  const making = !!ui.through?.edit
  useEffect(() => whenSettled(() => viewer.current?.askAgain()), [words, making])
  // and what has been tapped is not to lie under its own details: the view is slid over as far as it takes, and back again afterwards
  const chosen = ui.panel === 'finishes' && ui.finishing ? keyOf(ui.finishing) : ui.selection ? `${ui.selection.t}:${ui.selection.id}` : ''
  useEffect(() => {
    if (walk) return
    if (!chosen) return viewer.current?.slideBack()
    return whenSettled(() => viewer.current?.clearTap())
  }, [walk, chosen])

  const onB = useWalking((s) => (walk && s.pose?.buildingId) || ui.buildingId)
  const onL = useWalking((s) => (walk && s.pose?.levelId) || ui.levelId)
  const building = p.buildings.find((b) => b.id === onB) ?? p.buildings[0]
  const levels = useMemo(() => [...building.levels].sort(goingUp), [building])
  const curLevel = levels.find((l) => l.id === onL) ?? levels[0]
  const li = levels.indexOf(curLevel)
  // the view goes along with whatever storey is picked, here or in the bar at the top
  const goLevel = (d: number) => {
    const nl = levels[li + d]
    if (nl) setUi({ levelId: nl.id, buildingId: building.id })
  }

  // what is said for a moment and then taken away: sooner by whoever has walked on, or been taken somewhere else
  useEffect(() => {
    if (!here) return
    const gone = () => setHere(undefined)
    const t = setTimeout(gone, 4500)
    const from = useWalking.getState().pose
    const stop = useWalking.subscribe(({ pose }) => {
      if (from && pose && (pose.levelId !== from.levelId || Math.hypot(pose.x - from.x, pose.z - from.z) > 3)) gone()
    })
    return () => {
      clearTimeout(t)
      stop()
    }
  }, [here])
  useEffect(() => {
    if (!near) return
    const t = setTimeout(() => setNear(undefined), 6000)
    return () => clearTimeout(t)
  }, [near])
  useEffect(() => {
    setMore(false)
    setNear(undefined)
    setSpot(undefined)
    setHere(undefined)
  }, [walk])
  // the line of help goes once somebody has got about
  useEffect(() => {
    if (walked) return
    let set: { x: number; z: number } | undefined
    let t: ReturnType<typeof setTimeout> | undefined
    const stop = useWalking.subscribe(({ pose }) => {
      if (!pose || walked) return
      set ??= pose
      if (Math.hypot(pose.x - set.x, pose.z - set.z) < 1.5) return
      walked = true
      t = setTimeout(() => setHint(false), 1500)
    })
    return () => {
      stop()
      clearTimeout(t)
    }
  }, [])

  /** The room that whoever is walking is in. */
  const standingIn = () => {
    const at = walk ? useWalking.getState().pose : null
    return at && curLevel ? roomAt(building, curLevel, at)?.id : undefined
  }
  const takePicture = () => {
    const at = useWalking.getState().pose
    // the room being stood in, or what is being looked at from outside
    const where = walk ? [at && roomAt(building, curLevel, at)?.name, curLevel?.name].filter(Boolean).join(', ') : ui.layers.allLevels ? building.name : `${building.name}, ${curLevel?.name}`
    void viewer.current?.picture().then((blob) => {
      if (blob) setPicture({ blob, where })
      else useStore.getState().toast('The picture could not be taken. Try again.')
    })
  }
  const behind = (w = viewer.current?.wallAhead()) => {
    setMore(false)
    setNear(undefined)
    if (!w) return useStore.getState().toast('Stand facing a wall first.')
    if (!openWall(w)) useStore.getState().toast('That wall has no drawing of its own: it is not the side of a room.')
  }
  const measure = (on: boolean) => {
    setMore(false)
    setUi(on ? { tool: 'measure', selection: null, operate: false, diagram: false } : { tool: 'select' })
  }
  const walkTo = useCallback((t: Target) => viewer.current?.teleport(t), [])

  // joystick
  const joy = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  /** Push the stick over, with its knob: from −1 to 1 each way. */
  const push = (x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`
    if (viewer.current) viewer.current.joy = { x: x * 0.9, y: -y }
  }
  const joyMove = (e: React.PointerEvent) => {
    const r = joy.current!.getBoundingClientRect()
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
    const l = Math.hypot(x, y)
    if (l > 1) {
      x /= l
      y /= l
    }
    push(x, y)
  }
  const joyEnd = () => push(0, 0)

  const stick = (
    <div
      ref={joy}
      className="joystick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        joyMove(e)
      }}
      onPointerMove={(e) => e.buttons && joyMove(e)}
      onPointerUp={joyEnd}
      onPointerCancel={joyEnd}
    >
      <div className="knob" ref={knob} />
    </div>
  )

  const tw = aim ? placeOf(p, aim)?.pos : undefined
  const finishes = surface && !ro && (walk || surface.sel === ui.selection) && (
    <button className="btn float" onClick={() => dress(surface.on)}>
      <SwatchBook size={16} /> Finishes
    </button>
  )

  if (failed)
    return (
      // a page of its own, and not the view made over: the dead picture would be left standing in that
      <div key="failed" className="canvas-fill row center">
        <div className="empty">
          <b>The 3D could not be started</b>
          <span>This device would not draw it just now. It can help to close other apps, or other pages that are open. The plan and everything else still work.</span>
          <div className="row center" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={() => (setFailed(false), setTries(tries + 1))}>
              Try again
            </button>
            <button className="btn" onClick={() => setUi({ mode: '2d' })}>
              Show the plan
            </button>
          </div>
        </div>
      </div>
    )

  // only looking: nothing over the view but the way back and the map. The view is the very same one, so it goes on from where it was
  const view = <div ref={host} style={{ position: 'absolute', inset: 0 }} />
  if (calm)
    return (
      <div className={`canvas-fill view3d ${walk ? 'walk' : ''}`}>
        {view}
        {curLevel && <CalmView p={p} calm={calm} walk={walk} b={building} l={curLevel} vw={open?.vw} stick={stick} />}
      </div>
    )
  return (
    <div className={`canvas-fill view3d ${walk ? 'walk' : ''}`}>
      {view}
      {walk && free && !dressing && !menu && <div className="crosshair" />}
      {walk && free && !dressing && !menu && !ui.layers.plain && <LookAt p={p} />}
      {open && <Editing key={open.n} vw={open.vw} walk={walk} />}

      {/* marker that follows the target on screen */}
      <div
        ref={marker}
        style={{ position: 'absolute', left: 0, top: 0, display: 'none', pointerEvents: 'none', zIndex: 8, flexDirection: 'column', alignItems: 'center', gap: 2 }}
      >
        <span className="chip accent" style={{ background: 'var(--accent)', color: 'var(--accent-ink)', boxShadow: '0 4px 14px rgba(0,0,0,.4)' }}>
          <Navigation size={11} /> <span data-dist>0 m</span>
        </span>
      </div>

      {/* on the way round what has been pointed out, the bar for that says what this is */}
      {here && !ui.target && !ui.looking && !ui.through && (
        <div className="float hud-top come" role="status">
          <MapPinCheck size={16} color="var(--ok)" />
          <div className="grow ellipsis">
            You are here: <b>{here}</b>
          </div>
          <button className="icon-btn sm" onClick={() => setHere(undefined)} aria-label="Close">
            <X size={16} />
          </button>
        </div>
      )}
      {measuring && <Tape m={measured} onAgain={() => viewer.current?.clearTape()} onDone={() => measure(false)} />}
      {aim && !measuring && !ui.looking && (
        <div className="float hud-top">
          <Navigation size={16} color="var(--accent)" />
          <div className="grow ellipsis">
            <b>{targetName(p, aim)}</b>
          </div>
          <button className="btn sm primary" onClick={() => viewer.current?.teleport(ui.target!)}>
            Go
          </button>
          <button className="icon-btn sm" onClick={() => setUi({ target: undefined, highlightCables: [] })} aria-label="Close">
            <X size={16} />
          </button>
        </div>
      )}

      {walk && (
        <>
          {stick}
          {curLevel && <MiniMap p={p} b={building} l={curLevel} target={tw} low={(!ui.looking && (!!ui.target || !!here)) || measuring} onGo={(x, z) => viewer.current?.moveTo(x, z)} />}
        </>
      )}

      {near && walk && free && !ui.selection && !ui.operate && !round && !dressing && (near.wall || near.sel || surface) && (
        <div className="near-chips">
          {near.wall && (
            <button className="btn float" onClick={() => behind(near.wall)}>
              <BrickWall size={16} /> What’s behind this wall
            </button>
          )}
          {near.sel && (
            <button
              className="btn float"
              onClick={() => {
                pick(open?.vw, near.sel!)
                setNear(undefined)
              }}
            >
              <Pencil size={16} /> {ro ? 'About' : 'Change'} {near.sel.t === 'wall' ? 'this wall' : near.sel.t === 'opening' ? 'this door' : targetName(p, near.sel as Target)}
            </button>
          )}
          {finishes}
        </div>
      )}
      {!walk && free && !ui.operate && !dressing && ((spot && (!ui.selection || ui.selection.t === 'room' || ui.selection.t === 'wall')) || finishes) && (
        <div className="near-chips">
          {spot && (!ui.selection || ui.selection.t === 'room' || ui.selection.t === 'wall') && (
            <button className="btn primary float" onClick={() => walkIn(spot)}>
              <Footprints size={16} /> Walk here
            </button>
          )}
          {finishes}
        </div>
      )}
      {round && <ShowRound onGo={walkTo} onClose={() => showRound(false)} />}
      {picture && <PictureSheet {...picture} onClose={() => setPicture(undefined)} />}

      {more && <div className="hud-scrim" onClick={() => setMore(false)} />}
      <div className="float hud-actions">
        {p.points.some((x) => x.circuitId) && (
          <button className={`icon-btn ${ui.operate ? 'on' : ''}`} onClick={() => setOperate(!ui.operate)} title="Work the switches and see the lights come on" aria-label="Work the switches" aria-pressed={!!ui.operate} data-tour="operate">
            <Lightbulb size={18} />
          </button>
        )}
        {(walk || !layers.allLevels) && levels.length > 1 && (
          <>
            <button className="icon-btn" disabled={li >= levels.length - 1} onClick={() => goLevel(1)} title="Go up a storey" aria-label="Go up a storey">
              <ArrowUp size={18} />
            </button>
            <button className="icon-btn" disabled={li <= 0} onClick={() => goLevel(-1)} title="Go down a storey" aria-label="Go down a storey">
              <ArrowDown size={18} />
            </button>
          </>
        )}
        {!ui.through && (
          <button className="icon-btn" onClick={beginCalm} title="Just look: everything but the view is put away, and only doors can be pressed" aria-label="Just look">
            <Eye size={18} />
          </button>
        )}
        {walk && (
          <button className="icon-btn" onClick={() => viewer.current?.goOutside()} title="Step outside and look back at the building" aria-label="Step outside">
            <Trees size={18} />
          </button>
        )}
        {!walk && !forced && (
          <button
            className={`icon-btn ${ui.layers.allLevels ? 'on' : ''}`}
            onClick={() => chooseLayers({ allLevels: !ui.layers.allLevels })}
            title={ui.layers.allLevels ? 'Cut away to the storey being worked on' : 'Show the whole building, roof and all'}
            aria-label="Whole building"
            aria-pressed={ui.layers.allLevels}
          >
            <RoofIcon size={18} />
          </button>
        )}
        <button className={`icon-btn ${more || measuring || round || (walk && ui.ghost) || ui.diagram ? 'on' : ''}`} onClick={() => setMore(!more)} title="More: a picture, the tape measure, what is in a wall" aria-label="More" aria-expanded={more} data-tour="more-3d">
          <Ellipsis size={18} />
        </button>
        {more && (
            <div className="float hud-more" role="menu">
              <MoreRow icon={<Camera size={17} />} label="Take a picture of this" onClick={() => (setMore(false), takePicture())} />
              {/* an electrician has a button of its own for it, and a customer with an account has theirs along the bottom */}
              {ro && !role && mayMake(p, ro, role) && <MoreRow icon={<ClipboardPlus size={17} />} label="New job" onClick={() => (setMore(false), void newJob())} />}
              <MoreRow icon={<PaintRoller size={17} />} label="As it will look" on={ui.layers.plain} onClick={() => (setMore(false), setLayers({ plain: !ui.layers.plain }))} />
              {p.assets.some(withFurniture) && <MoreRow icon={<Armchair size={17} />} label="Furniture" on={ui.layers.furniture} onClick={() => (setMore(false), chooseLayers({ furniture: !ui.layers.furniture }))} />}
              {!ui.through && <MoreRow icon={<DoorOpen size={17} />} label="Room by room" onClick={() => (setMore(false), beginCalm(), turnCalm('rooms', standingIn()))} />}
              {walk && <MoreRow icon={<BrickWall size={17} />} label="What’s behind this wall" onClick={() => behind()} />}
              {ro && <MoreRow icon={<Ruler size={17} />} label="Tape measure" on={measuring} onClick={() => measure(!measuring)} />}
              {walk ? (
                <>
                  <MoreRow icon={<Footprints size={17} />} label="Show someone round" on={round} onClick={() => (setMore(false), showRound(!round))} />
                  <MoreRow icon={<Ghost size={17} />} label="Walk through walls" on={ui.ghost} onClick={() => (setMore(false), setUi({ ghost: !ui.ghost }))} />
                </>
              ) : null}
              <MoreRow icon={<Network size={17} />} label="Wiring diagram" on={ui.diagram} onClick={() => (setMore(false), setUi({ diagram: !ui.diagram }))} />
            </div>
        )}
      </div>

      {ui.diagram && <Wiring walk={walk} />}
      {ui.operate && <OperateHud />}

      {walk && hint && !more && !ui.target && !ui.selection && !here && !ui.diagram && free && !ui.operate && !round && (
        <div className="float hint walk-hint">{coarse() ? 'Drag to look round. Push the stick to walk, or tap the floor and then the ring to go there.' : 'Arrow keys to walk. Drag to look round. Click the floor, then the ring, to go there. Walk onto stairs to climb them.'}</div>
      )}
      {walk && aiming && !hint && free && <div className="float hint walk-hint">Tap the ring to go there</div>}
    </div>
  )
}

/** Pick something, to be looked at or changed: that is done on the storey it is on, with the view staying as it is. */
function pick(vw: Viewer | undefined, sel: Selection) {
  const { project: p, ui, select } = useStore.getState()
  if (!p || !vw || readOnly(useStore.getState())) return select(sel)
  const pose = ui.mode === 'walk' ? useWalking.getState().pose : null
  const whole = sel?.t === 'roof' || sel?.t === 'building' ? p.buildings.find((b) => b.id === sel.id) : undefined
  // the whole of a building is on none of its storeys in particular; and with nothing picked it is back to where somebody walking is
  const home = !sel ? pose : whole ? (whole.id === ui.buildingId ? null : { buildingId: whole.id, levelId: groundLevel(whole).id }) : homeOf(p, sel)
  if (home) goTo(vw, home.buildingId, home.levelId)
  select(sel)
}

const coarse = () => window.matchMedia('(pointer: coarse)').matches

/** What is under the cross in the middle of the view. */
function LookAt({ p }: { p: Project }) {
  const look = useWalking((s) => s.look)
  const what = sayWhat(p, look)
  return what && <div className="look-at">{what}</div>
}

/** The wiring diagram, which follows whoever is walking. */
function Wiring({ walk }: { walk: boolean }) {
  const pose = useWalking((s) => s.pose)
  return <DiagramHud pose={walk ? pose : null} />
}

function MoreRow({ icon, label, on, onClick }: { icon: ReactNode; label: string; on?: boolean; onClick: () => void }) {
  return (
    <button className={`hud-row ${on ? 'on' : ''}`} role="menuitem" onClick={onClick} aria-pressed={on}>
      {icon}
      <span className="grow">{label}</span>
    </button>
  )
}

const m2 = (n: number) => `${n.toFixed(2)} m`
/** What the tape measure says, and what to do with it next. */
function Tape({ m, onAgain, onDone }: { m: Measured | null; onAgain: () => void; onDone: () => void }) {
  const off = (h: number) => (h < 0.02 ? 'on the floor' : `${m2(h)} off the floor`)
  return (
    <div className="float hud-top tape" role="status">
      <Ruler size={16} color="var(--accent)" />
      <div className="grow">
        {!m ? (
          'Tap where to measure from'
        ) : !m.to ? (
          <>
            Now tap the other end <span className="muted small">· this end is {off(m.from)}</span>
          </>
        ) : (
          <>
            <b>{m2(m.to.straight)}</b> straight
            <div className="small muted">
              {m2(m.to.along)} along · {Math.abs(m.to.up) < 0.005 ? 'level' : `${m2(Math.abs(m.to.up))} ${m.to.up > 0 ? 'up' : 'down'}`} · from {off(m.from)} to {off(m.to.high)}
            </div>
          </>
        )}
      </div>
      {m && (
        <button className="btn sm" onClick={onAgain}>
          Again
        </button>
      )}
      <button className="btn sm primary" onClick={onDone}>
        Done
      </button>
    </div>
  )
}
