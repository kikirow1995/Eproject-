import { ArrowDown, ArrowUp, BrickWall, Camera, Ellipsis, Footprints, Ghost, Lightbulb, MapPinCheck, Navigation, Network, PaintRoller, Plug, Ruler, Trees, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { placedIn3D } from '../model/place'
import { placeBoard, placeItem } from '../model/placing'
import { chooseLayers, useProject, useStore, useUi, type Target } from '../model/store'
import type { ID, Project } from '../model/types'
import { usualHeight } from '../model/usual'
import { DiagramHud } from '../features/Diagram'
import { OperateHud } from '../features/Operate'
import { groupsOfSwitch } from '../model/lighting'
import { isPressed, operateAt, setOperate, workingOf } from '../model/operate'
import { RoofIcon } from '../features/Roof'
import { openWall } from './BackToWalk'
import { MiniMap } from './MiniMap'
import { PictureSheet } from './PictureSheet'
import { ShowRound } from './ShowRound'
import { openView } from './keep'
import { showRound } from './round'
import type { Measured, Viewer, WallSpot } from './viewer'
import { remember, type Stood } from './walk'
import { useWalking } from './walking'
import { placeOf, roomAt, sayWhat, targetName } from './where'
import './three.css'

/** The last camera position taken from the store. */
let lastShot = 0
/** The last place gone to because it was asked for from outside: once is enough, however often the view is opened again. */
let lastGo: { nonce: number; target?: Target; project: ID } | undefined
/** Somebody who has walked about once knows how it is done. */
let walked = false

export function View3D() {
  const p = useProject()
  const ui = useUi()
  const theme = useStore((s) => s.settings.theme)
  const { setUi, select, setLayers } = useStore.getState()
  const host = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer | null>(null)
  const [failed, setFailed] = useState(false)
  /** How many times it has been asked for again after it could not be had. */
  const [tries, setTries] = useState(0)
  /** What was being looked for, once it has been reached. */
  const [here, setHere] = useState<string>()
  const [aiming, setAiming] = useState(false)
  /** A floor that has been tapped from outside, to be walked on. */
  const [spot, setSpot] = useState<Stood>()
  const [wall, setWall] = useState<WallSpot>()
  const [more, setMore] = useState(false)
  const [picture, setPicture] = useState<{ blob: Blob; where: string }>()
  const [measuring, setMeasuring] = useState(false)
  const [measured, setMeasured] = useState<Measured | null>(null)
  const [hint, setHint] = useState(!walked)
  const walk = ui.mode === 'walk'
  const round = walk && !!ui.round
  /** The item tray is open: taps in the view put things down. */
  const placing = ui.tool === 'point' || ui.tool === 'board'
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
        onPick: (sel) => {
          if (useStore.getState().ui.operate) return operateAt(sel && 'id' in sel ? { t: sel.t, id: sel.id } : null)
          select(sel)
          if (sel && (sel.t === 'point' || sel.t === 'board' || sel.t === 'asset' || sel.t === 'obs')) {
            const st = useStore.getState()
            const pt = sel.t === 'point' ? st.project?.points.find((x) => x.id === sel.id) : undefined
            if (pt?.circuitId && st.ui.diagram) st.setUi({ activeCircuitId: pt.circuitId })
          }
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
        onWall: setWall,
        onFloor: (at, go) => (at && go ? walkIn(at) : setSpot(at)),
        onLost: () => setFailed(true),
        onPlace: (hit) => {
          const st = useStore.getState()
          if (!st.project) return
          if (!hit) return st.toast('Tap a wall, the floor or the ceiling inside a building.')
          const board = st.ui.tool === 'board'
          const { placeKind: kind, placeH } = st.ui
          const at = placedIn3D(st.project, board ? 'board' : kind, hit, (q) => usualHeight(st.project!, q, kind, placeH))
          if ('error' in at) return st.toast(at.error)
          // the view stays as it is, whichever storey the item went on
          if (st.ui.mode === '3d' && (hit.levelId !== st.ui.levelId || hit.buildingId !== st.ui.buildingId)) {
            vw.stay(hit.levelId)
            st.setUi({ buildingId: hit.buildingId, levelId: hit.levelId })
          }
          if (board) placeBoard(at)
          else placeItem(st.ui.placeKind, at)
        },
      })
      vw.markerEl = marker.current
      viewer.current = vw
      return () => {
        close()
        viewer.current = null
      }
    } catch {
      setFailed(true)
    }
  }, [select, walkIn, p.id, tries])

  const goAsked = !!ui.target && ui.teleportNonce > 0 && !(lastGo?.nonce === ui.teleportNonce && lastGo.target === ui.target && lastGo.project === p.id)
  const shotAsked = !!ui.shot && ui.shot.nonce !== lastShot
  useEffect(() => {
    viewer.current?.update(p, {
      mode: walk ? 'walk' : '3d',
      layers: ui.layers,
      hidden: ui.hidden,
      solo: ui.solo,
      selection: ui.selection,
      target: ui.target,
      highlightCables: ui.highlightCables,
      buildingId: ui.buildingId,
      levelId: ui.levelId,
      ghost: ui.ghost,
      theme,
      placing,
      work,
      measuring,
      hold: goAsked || shotAsked,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries, p, walk, ui.layers, ui.hidden, ui.solo, ui.selection, ui.target, ui.highlightCables, ui.buildingId, ui.levelId, ui.ghost, theme, placing, work, measuring])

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

  // a camera position asked for from outside (the guided demo): taken once, not again each time the view is opened
  useEffect(() => {
    if (!ui.shot || ui.shot.nonce === lastShot) return
    const { nonce, from, to } = ui.shot
    setTimeout(() => (lastShot = nonce))
    viewer.current?.shot(from, to)
    setHere(undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.shot?.nonce, walk])

  const onB = useWalking((s) => (walk && s.pose?.buildingId) || ui.buildingId)
  const onL = useWalking((s) => (walk && s.pose?.levelId) || ui.levelId)
  const building = p.buildings.find((b) => b.id === onB) ?? p.buildings[0]
  const levels = useMemo(() => [...building.levels].sort((a, b) => a.elevation - b.elevation), [building])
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
    if (!wall) return
    const t = setTimeout(() => setWall(undefined), 6000)
    return () => clearTimeout(t)
  }, [wall])
  useEffect(() => {
    setMore(false)
    setWall(undefined)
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
    setWall(undefined)
    if (!w) return useStore.getState().toast('Stand facing a wall first.')
    if (!openWall(w)) useStore.getState().toast('That wall has no drawing of its own: it is not the side of a room.')
  }
  const measure = (on: boolean) => {
    setMore(false)
    setMeasuring(on)
    if (on) setUi({ tool: 'select', selection: null, operate: false, diagram: false })
  }
  const goTo = useCallback((t: Target) => viewer.current?.teleport(t), [])
  // the tape is put away by picking up anything else
  useEffect(() => {
    if (placing || ui.operate || ui.selection) setMeasuring(false)
  }, [placing, ui.operate, ui.selection])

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

  const tw = ui.target ? placeOf(p, ui.target)?.pos : undefined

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

  return (
    <div className={`canvas-fill view3d ${walk ? 'walk' : ''}`}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {walk && <div className="crosshair" />}
      {walk && !placing && !measuring && !ui.layers.plain && <LookAt p={p} />}

      {/* marker that follows the target on screen */}
      <div
        ref={marker}
        style={{ position: 'absolute', left: 0, top: 0, display: 'none', pointerEvents: 'none', zIndex: 8, flexDirection: 'column', alignItems: 'center', gap: 2 }}
      >
        <span className="chip accent" style={{ background: 'var(--accent)', color: 'var(--accent-ink)', boxShadow: '0 4px 14px rgba(0,0,0,.4)' }}>
          <Navigation size={11} /> <span data-dist>0 m</span>
        </span>
      </div>

      {here && !ui.target && (
        <div className="float hud-top" role="status">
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
      {ui.target && !measuring && (
        <div className="float hud-top">
          <Navigation size={16} color="var(--accent)" />
          <div className="grow ellipsis">
            <b>{targetName(p, ui.target)}</b>
          </div>
          <button className="btn sm primary" onClick={() => viewer.current?.teleport(ui.target!)}>
            Go
          </button>
          <button className="icon-btn sm" onClick={() => setUi({ target: undefined, highlightCables: [] })} aria-label="Clear target">
            <X size={16} />
          </button>
        </div>
      )}

      {walk && (
        <>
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
          {curLevel && <MiniMap p={p} b={building} l={curLevel} target={tw} low={!!ui.target || !!here || measuring} onGo={(x, z) => viewer.current?.moveTo(x, z)} />}
        </>
      )}

      {wall && walk && !aiming && !placing && !measuring && !round && (
        <button className="btn float wall-chip" onClick={() => behind(wall)}>
          <BrickWall size={16} /> What’s behind this wall
        </button>
      )}
      {spot && !walk && !placing && !measuring && !ui.operate && !ui.selection && (
        <button className="btn primary float wall-chip" onClick={() => walkIn(spot)}>
          <Footprints size={16} /> Walk here
        </button>
      )}
      {round && <ShowRound onGo={goTo} onClose={() => showRound(false)} />}
      {picture && <PictureSheet {...picture} onClose={() => setPicture(undefined)} />}

      {more && <div className="hud-scrim" onClick={() => setMore(false)} />}
      <div className="float hud-actions">
        {p.points.some((x) => x.circuitId) && (
          <button className={`icon-btn ${ui.operate ? 'on' : ''}`} onClick={() => setOperate(!ui.operate)} title="Work the switches and see the lights come on" aria-label="Work the switches" aria-pressed={!!ui.operate} data-tour="operate">
            <Lightbulb size={18} />
          </button>
        )}
        <button
          className={`tool ${placing ? 'on' : ''}`}
          onClick={() => setUi(placing ? { tool: 'select' } : { tool: 'point', selection: null, diagram: false })}
          title="Add sockets, lights, switches and other items by tapping where they go"
          aria-label="Add electrical items"
          aria-pressed={placing}
          data-edit
        >
          <Plug size={19} />
          Add
        </button>
        {(walk || !ui.layers.allLevels) && levels.length > 1 && (
          <>
            <button className="icon-btn" disabled={li >= levels.length - 1} onClick={() => goLevel(1)} title="Go up a level" aria-label="Go up a level">
              <ArrowUp size={18} />
            </button>
            <button className="icon-btn" disabled={li <= 0} onClick={() => goLevel(-1)} title="Go down a level" aria-label="Go down a level">
              <ArrowDown size={18} />
            </button>
          </>
        )}
        {walk && (
          <button className="icon-btn" onClick={() => viewer.current?.goOutside()} title="Step outside and look back at the building" aria-label="Step outside">
            <Trees size={18} />
          </button>
        )}
        {!walk && (
          <button
            className={`icon-btn ${ui.layers.allLevels ? 'on' : ''}`}
            onClick={() => chooseLayers({ allLevels: !ui.layers.allLevels })}
            title={ui.layers.allLevels ? 'Cut away to the level being worked on' : 'Show the whole building, roof and all'}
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
              <MoreRow icon={<PaintRoller size={17} />} label="As it will look" on={ui.layers.plain} onClick={() => (setMore(false), setLayers({ plain: !ui.layers.plain }))} />
              {walk && <MoreRow icon={<BrickWall size={17} />} label="What’s behind this wall" onClick={() => behind()} />}
              <MoreRow icon={<Ruler size={17} />} label="Tape measure" on={measuring} onClick={() => measure(!measuring)} />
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

      {walk && hint && !more && !ui.target && !ui.selection && !here && !ui.diagram && !placing && !ui.operate && !measuring && !round && (
        <div className="float hint walk-hint">{coarse() ? 'Drag to look round. Push the stick to walk, or tap the floor and then the ring to go there.' : 'Arrow keys to walk. Drag to look round. Click the floor, then the ring, to go there. Walk onto stairs to climb them.'}</div>
      )}
      {walk && aiming && !hint && <div className="float hint walk-hint">Tap the ring to go there</div>}
    </div>
  )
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
