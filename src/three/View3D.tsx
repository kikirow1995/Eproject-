import { ArrowDown, ArrowUp, BrickWall, Camera, Ellipsis, Footprints, Ghost, Lightbulb, MapPinCheck, Navigation, Network, Plug, Ruler, Trees, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { placedIn3D } from '../model/place'
import { placeBoard, placeItem } from '../model/placing'
import { useProject, useStore, useUi, type Target } from '../model/store'
import type { ID, Selection } from '../model/types'
import { DiagramHud } from '../features/Diagram'
import { OperateHud } from '../features/Operate'
import { operateAt, setIsOn, setOperate, workingOf } from '../model/operate'
import { RoofIcon } from '../features/Roof'
import { openWall } from './BackToWalk'
import { MiniMap } from './MiniMap'
import { PictureSheet } from './PictureSheet'
import { ShowRound } from './ShowRound'
import { Viewer, type Measured, type Pose, type WallSpot } from './viewer'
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
  const [pose, setPose] = useState<Pose | null>(null)
  const [failed, setFailed] = useState(false)
  /** What was being looked for, once it has been reached. */
  const [here, setHere] = useState<string>()
  const [look, setLook] = useState<Selection>(null)
  const [aiming, setAiming] = useState(false)
  const [wall, setWall] = useState<WallSpot>()
  const [more, setMore] = useState(false)
  const [round, setRound] = useState(false)
  const [picture, setPicture] = useState<Blob>()
  const [measuring, setMeasuring] = useState(false)
  const [measured, setMeasured] = useState<Measured | null>(null)
  const [hint, setHint] = useState(!walked)
  const walk = ui.mode === 'walk'
  /** The item tray is open: taps in the view put things down. */
  const placing = ui.tool === 'point' || ui.tool === 'board'
  /** The job's own switches being worked: what is on. */
  const work = useMemo(() => {
    if (!ui.operate) return undefined
    const { lit, spin } = workingOf(p, ui.sw, ui.off)
    return { lit, spin, pressed: new Set(p.switching.filter((g) => setIsOn(g, ui.sw)).flatMap((g) => g.switches)), day: !!ui.day }
  }, [p, ui.operate, ui.sw, ui.off, ui.day])

  useEffect(() => {
    try {
      const vw = new Viewer(host.current!, {
        onPick: (sel) => {
          if (useStore.getState().ui.operate) return operateAt(sel && 'id' in sel ? { t: sel.t, id: sel.id } : null)
          select(sel)
          if (sel && (sel.t === 'point' || sel.t === 'board' || sel.t === 'asset' || sel.t === 'obs')) {
            const st = useStore.getState()
            const pt = sel.t === 'point' ? st.project?.points.find((x) => x.id === sel.id) : undefined
            if (pt?.circuitId && st.ui.diagram) st.setUi({ activeCircuitId: pt.circuitId })
          }
        },
        onPose: setPose,
        onLevel: (buildingId, levelId) => useStore.getState().setUi({ buildingId, levelId }),
        onArrive: (t) => {
          const st = useStore.getState()
          if (st.project) setHere(targetName(st.project, t))
          // found: nothing left to point at
          if (st.ui.target?.t === t.t && st.ui.target.id === t.id) st.setUi({ target: undefined })
        },
        onLook: setLook,
        onAim: setAiming,
        onMeasure: setMeasured,
        onWall: setWall,
        onPlace: (hit) => {
          const st = useStore.getState()
          if (!st.project) return
          if (!hit) return st.toast('Tap a wall, the floor or the ceiling inside a building.')
          const board = st.ui.tool === 'board'
          const at = placedIn3D(st.project, board ? 'board' : st.ui.placeKind, hit)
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
      ;(window as unknown as { __viewer?: Viewer }).__viewer = vw
      return () => {
        vw.dispose()
        viewer.current = null
      }
    } catch {
      setFailed(true)
    }
  }, [select])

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
  }, [p, walk, ui.layers, ui.hidden, ui.solo, ui.selection, ui.target, ui.highlightCables, ui.buildingId, ui.levelId, ui.ghost, theme, placing, work, measuring])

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.shot?.nonce, walk])

  const building = p.buildings.find((b) => b.id === (pose?.buildingId ?? ui.buildingId)) ?? p.buildings[0]
  const levels = useMemo(() => [...building.levels].sort((a, b) => a.elevation - b.elevation), [building])
  const curLevel = levels.find((l) => l.id === (walk ? pose?.levelId ?? ui.levelId : ui.levelId)) ?? levels[0]
  const li = levels.indexOf(curLevel)
  // the view goes along with whatever storey is picked, here or in the bar at the top
  const goLevel = (d: number) => {
    const nl = levels[li + d]
    if (nl) setUi({ levelId: nl.id, buildingId: building.id })
  }

  // what is said for a moment and then taken away
  useEffect(() => {
    if (!here) return
    const t = setTimeout(() => setHere(undefined), 4500)
    return () => clearTimeout(t)
  }, [here])
  useEffect(() => {
    if (!wall) return
    const t = setTimeout(() => setWall(undefined), 6000)
    return () => clearTimeout(t)
  }, [wall])
  useEffect(() => {
    setMore(false)
    setWall(undefined)
    setHere(undefined)
    if (!walk) setRound(false)
  }, [walk])
  // the line of help goes once somebody has got about
  const set = useRef<Pose | null>(null)
  useEffect(() => {
    if (!pose || walked) return
    set.current ??= pose
    if (Math.hypot(pose.x - set.current.x, pose.z - set.current.z) < 1.5) return
    walked = true
    const t = setTimeout(() => setHint(false), 1500)
    return () => clearTimeout(t)
  }, [pose])

  /** The room being stood in. */
  const placeName = () => pose && roomAt(building, curLevel, pose)?.name
  const takePicture = () =>
    void viewer.current?.picture().then((b) => {
      if (b) setPicture(b)
      else useStore.getState().toast('The picture could not be taken. Try again.')
    })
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
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const joyMove = (e: React.PointerEvent) => {
    const r = joy.current!.getBoundingClientRect()
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
    const l = Math.hypot(x, y)
    if (l > 1) {
      x /= l
      y /= l
    }
    setKnob({ x, y })
    if (viewer.current) viewer.current.joy = { x: x * 0.9, y: -y }
  }
  const joyEnd = () => {
    setKnob({ x: 0, y: 0 })
    if (viewer.current) viewer.current.joy = { x: 0, y: 0 }
  }
  // the walk was left with a thumb still on the stick: it is not to be found pushed over the next time
  useEffect(() => setKnob({ x: 0, y: 0 }), [walk])

  const tw = ui.target ? placeOf(p, ui.target)?.pos : undefined
  const seen = walk && !placing && !measuring ? sayWhat(p, look) : undefined

  if (failed)
    return (
      <div className="canvas-fill row center">
        <div className="empty">
          <b>3D view is not available on this device</b>
          <span>WebGL could not be started. The 2D plan and every other part of the app still work.</span>
        </div>
      </div>
    )

  return (
    <div className={`canvas-fill view3d ${walk ? 'walk' : ''}`}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {walk && <div className="crosshair" />}
      {seen && <div className="look-at">{seen}</div>}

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
            <div className="knob" style={{ transform: `translate(${knob.x * 34}px, ${knob.y * 34}px)` }} />
          </div>
          {curLevel && <MiniMap p={p} b={building} l={curLevel} pose={pose} target={tw} low={!!ui.target || !!here || measuring} onGo={(x, z) => viewer.current?.moveTo(x, z)} />}
        </>
      )}

      {wall && walk && !aiming && !placing && !measuring && !round && (
        <button className="btn float wall-chip" onClick={() => behind(wall)}>
          <BrickWall size={16} /> What’s behind this wall
        </button>
      )}
      {round && walk && <ShowRound at={pose} onGo={goTo} onClose={() => setRound(false)} />}
      {picture && <PictureSheet blob={picture} where={walk ? [placeName(), curLevel?.name].filter(Boolean).join(', ') : ui.layers.allLevels ? building.name : `${building.name}, ${curLevel?.name}`} onClose={() => setPicture(undefined)} />}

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
            onClick={() => setLayers({ allLevels: !ui.layers.allLevels })}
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
              {walk && <MoreRow icon={<BrickWall size={17} />} label="What’s behind this wall" onClick={() => behind()} />}
              <MoreRow icon={<Ruler size={17} />} label="Tape measure" on={measuring} onClick={() => measure(!measuring)} />
              {walk ? (
                <>
                  <MoreRow icon={<Footprints size={17} />} label="Show someone round" on={round} onClick={() => (setMore(false), setRound(!round))} />
                  <MoreRow icon={<Ghost size={17} />} label="Walk through walls" on={ui.ghost} onClick={() => (setMore(false), setUi({ ghost: !ui.ghost }))} />
                </>
              ) : null}
              <MoreRow icon={<Network size={17} />} label="Wiring diagram" on={ui.diagram} onClick={() => (setMore(false), setUi({ diagram: !ui.diagram }))} />
            </div>
        )}
      </div>

      {ui.diagram && <DiagramHud pose={walk ? pose : null} />}
      {ui.operate && <OperateHud />}

      {walk && hint && !more && !ui.target && !ui.selection && !here && !ui.diagram && !placing && !ui.operate && !measuring && !round && (
        <div className="float hint walk-hint">{coarse() ? 'Drag to look round. Push the stick to walk, or tap the floor and then the ring to go there.' : 'Arrow keys to walk. Drag to look round. Click the floor, then the ring, to go there. Walk onto stairs to climb them.'}</div>
      )}
      {walk && aiming && !hint && <div className="float hint walk-hint">Tap the ring to go there</div>}
    </div>
  )
}

const coarse = () => window.matchMedia('(pointer: coarse)').matches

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
