import { ArrowDown, ArrowUp, Ghost, Lightbulb, Navigation, Network, Plug, Trees, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { worldPos } from '../elec/routes'
import { bbox, levelPoints, stairCount, stairLayout, stairRise, toSite, v } from '../geom/geom'
import { ROOM_TYPE, pointKind } from '../model/catalog'
import { placedIn3D } from '../model/place'
import { placeBoard, placeItem } from '../model/placing'
import { useProject, useStore, useUi, type Target } from '../model/store'
import type { Project } from '../model/types'
import { DiagramHud } from '../features/Diagram'
import { OperateHud } from '../features/Operate'
import { operateAt, setIsOn, setOperate, workingOf } from '../model/operate'
import { RoofIcon } from '../features/Roof'
import { Viewer, type Pose } from './viewer'

export function targetName(p: Project, t: Target): string {
  if (t.t === 'point') {
    const pt = p.points.find((x) => x.id === t.id)
    return pt ? pt.label || pointKind(pt.kind).label : 'Point'
  }
  if (t.t === 'board') return p.boards.find((x) => x.id === t.id)?.name ?? 'Board'
  if (t.t === 'asset') return p.assets.find((x) => x.id === t.id)?.name ?? 'Asset'
  if (t.t === 'obs') {
    const o = p.observations.find((x) => x.id === t.id)
    return o ? `${o.code} observation` : 'Observation'
  }
  if (t.t === 'building') return p.buildings.find((x) => x.id === t.id)?.name ?? 'Building'
  if (t.t === 'cable') return 'Cable run'
  if (t.t === 'circuit') return p.circuits.find((x) => x.id === t.id)?.name ?? 'Circuit'
  if (t.t === 'ground') return (p.ground ?? []).find((x) => x.id === t.id)?.name ?? 'Garden'
  if (t.t === 'road') return (p.roads ?? []).find((x) => x.id === t.id)?.name ?? 'Road'
  if (t.t === 'level') {
    for (const b of p.buildings) for (const l of b.levels) if (l.id === t.id) return l.name
    return 'Level'
  }
  if (t.t === 'stair') {
    for (const b of p.buildings) for (const l of b.levels) for (const st of l.stairs ?? []) if (st.id === t.id) return st.name
    return 'Stairs'
  }
  for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) if (r.id === t.id) return r.name
  return 'Location'
}

/** The last camera position taken from the store. */
let lastShot = 0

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
        onPlace: (hit) => {
          const st = useStore.getState()
          if (!st.project) return
          if (!hit) return st.toast('Tap a wall, the floor or the ceiling inside a building.')
          const board = st.ui.tool === 'board'
          const at = placedIn3D(st.project, board ? 'board' : st.ui.placeKind, hit)
          if ('error' in at) return st.toast(at.error)
          if (hit.levelId !== st.ui.levelId || hit.buildingId !== st.ui.buildingId) st.setUi({ buildingId: hit.buildingId, levelId: hit.levelId })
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
    })
  }, [p, walk, ui.layers, ui.hidden, ui.solo, ui.selection, ui.target, ui.highlightCables, ui.buildingId, ui.levelId, ui.ghost, theme, placing, work])

  useEffect(() => {
    if (ui.target && ui.teleportNonce > 0) viewer.current?.teleport(ui.target)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.teleportNonce])

  // a camera position asked for from outside (the guided demo): taken once, not again each time the view is opened
  useEffect(() => {
    if (!ui.shot || ui.shot.nonce === lastShot) return
    lastShot = ui.shot.nonce
    viewer.current?.shot(ui.shot.from, ui.shot.to)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.shot?.nonce, walk])

  const building = p.buildings.find((b) => b.id === (pose?.buildingId ?? ui.buildingId)) ?? p.buildings[0]
  const levels = useMemo(() => [...building.levels].sort((a, b) => a.elevation - b.elevation), [building])
  const curLevel = levels.find((l) => l.id === (walk ? pose?.levelId ?? ui.levelId : ui.levelId)) ?? levels[0]
  const li = levels.indexOf(curLevel)
  const goLevel = (d: number) => {
    const nl = levels[li + d]
    if (!nl) return
    setUi({ levelId: nl.id, buildingId: building.id })
    viewer.current?.setLevel(building.id, nl.id)
  }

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

  // minimap
  const mini = useMemo(() => {
    let pts = levelPoints(curLevel, building).map((q) => toSite(building, q))
    // out on the grounds the map is of the whole site: its roads and every building
    if (building.grounds)
      pts = [
        ...pts,
        ...p.points.filter((x) => x.buildingId === building.id).map((x) => toSite(building, x)),
        ...(p.roads ?? []).flatMap((r) => r.pts),
        ...p.buildings.filter((b) => !b.grounds).flatMap((b) => levelPoints(b.levels[0], b).map((q) => toSite(b, q))),
      ]
    const bb = bbox(pts.length ? pts : [toSite(building, v(0, 0)), toSite(building, v(8, 6))])
    const pad = building.grounds ? 4 : 1.2
    return { x: bb.minX - pad, y: bb.minY - pad, w: bb.maxX - bb.minX + pad * 2, h: bb.maxY - bb.minY + pad * 2 }
  }, [curLevel, building, p.roads, p.buildings, p.points])
  const tw = ui.target ? targetWorld(p, ui.target) : null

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
    <div className={`canvas-fill ${walk ? 'walk' : ''}`}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {walk && <div className="crosshair" />}

      {/* marker that follows the target on screen */}
      <div
        ref={marker}
        style={{ position: 'absolute', left: 0, top: 0, display: 'none', pointerEvents: 'none', zIndex: 8, flexDirection: 'column', alignItems: 'center', gap: 2 }}
      >
        <span className="chip accent" style={{ background: 'var(--accent)', color: 'var(--accent-ink)', boxShadow: '0 4px 14px rgba(0,0,0,.4)' }}>
          <Navigation size={11} /> <span data-dist>0 m</span>
        </span>
      </div>

      {ui.target && (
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
          <div className="float minimap" style={ui.target ? { top: 64 } : undefined}>
            <svg
              viewBox={`${mini.x} ${mini.y} ${mini.w} ${mini.h}`}
              preserveAspectRatio="xMidYMid meet"
              onClick={(e) => {
                const svg = e.currentTarget
                const pt = svg.createSVGPoint()
                pt.x = e.clientX
                pt.y = e.clientY
                const m = svg.getScreenCTM()
                if (!m) return
                const q = pt.matrixTransform(m.inverse())
                viewer.current?.moveTo(q.x, q.y)
              }}
            >
              {(p.roads ?? []).map((r) =>
                r.kind === 'parking' ? (
                  <polygon key={r.id} points={r.pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="var(--plan-yard)" />
                ) : (
                  <polyline
                    key={r.id}
                    points={r.pts.map((q) => `${q.x},${q.y}`).join(' ')}
                    fill="none"
                    stroke={r.kind === 'road' ? 'var(--plan-road)' : 'var(--plan-path)'}
                    strokeWidth={r.width}
                    strokeLinejoin="round"
                  />
                ),
              )}
              {p.buildings
                .filter((b) => b.id !== building.id && !b.grounds)
                .flatMap((b) =>
                  b.levels[0].rooms
                    .filter((r) => !r.open && r.source !== 'zone')
                    .map((r) => (
                      <polygon
                        key={r.id}
                        points={r.poly.map((q) => toSite(b, q)).map((q) => `${q.x},${q.y}`).join(' ')}
                        fill="var(--muted)"
                        fillOpacity={0.22}
                        stroke="var(--plan-wall)"
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                      />
                    )),
                )}
              {curLevel.rooms.map((r) => (
                <polygon
                  key={r.id}
                  points={r.poly.map((q) => toSite(building, q)).map((q) => `${q.x},${q.y}`).join(' ')}
                  fill={ROOM_TYPE[r.type]?.color ?? '#999'}
                  fillOpacity={0.35}
                  stroke="var(--plan-wall)"
                  strokeWidth={r.open || r.source === 'zone' ? 0.5 : 1.5}
                  strokeDasharray={r.open || r.source === 'zone' ? '3 3' : undefined}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {(curLevel.walls ?? []).map((w) => {
                const a = toSite(building, w.a)
                const b = toSite(building, w.b)
                return <line key={w.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--plan-wall)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              })}
              {(curLevel.stairs ?? []).map((st) => (
                <polygon
                  key={st.id}
                  points={stairLayout(st, stairCount(st, stairRise(building, curLevel, st))).outline.map((q) => toSite(building, q)).map((q) => `${q.x},${q.y}`).join(' ')}
                  fill="var(--plan-bg)"
                  fillOpacity={0.6}
                  stroke="var(--muted)"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {tw && <circle cx={tw.x} cy={tw.z} r={mini.w * 0.03} fill="var(--accent)" stroke="#000" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
              {pose && (
                <g transform={`translate(${pose.x} ${pose.z}) rotate(${(-pose.yaw * 180) / Math.PI}) scale(${mini.w * 0.045})`}>
                  <path d="M 0 1.6 L 1 -1 L 0 -0.4 L -1 -1 Z" fill="var(--blue)" stroke="#fff" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                </g>
              )}
            </svg>
            <div className="tiny bold" style={{ position: 'absolute', left: 8, bottom: 5, textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>
              {curLevel.name}
            </div>
          </div>
        </>
      )}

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
        {walk && levels.length > 1 && (
          <>
            <button className="icon-btn" disabled={li >= levels.length - 1} onClick={() => goLevel(1)} title="Go up a level">
              <ArrowUp size={18} />
            </button>
            <button className="icon-btn" disabled={li <= 0} onClick={() => goLevel(-1)} title="Go down a level">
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
        {walk && (
          <button className={`icon-btn ${ui.ghost ? 'on' : ''}`} onClick={() => setUi({ ghost: !ui.ghost })} title="Walk through walls">
            <Ghost size={18} />
          </button>
        )}
        <button className={`icon-btn ${ui.diagram ? 'on' : ''}`} onClick={() => setUi({ diagram: !ui.diagram })} title="Wiring diagram">
          <Network size={18} />
        </button>
      </div>

      {ui.diagram && <DiagramHud pose={walk ? pose : null} />}
      {ui.operate && <OperateHud />}

      {walk && !ui.target && !ui.diagram && !placing && !ui.operate && (
        <div className="float hint desk-only" style={{ top: 'auto', bottom: 14 }}>
          W A S D to walk · drag to look · double-click the floor to move there · walk onto stairs to climb, or out of a door to go outside
        </div>
      )}
    </div>
  )
}

function targetWorld(p: Project, t: Target): { x: number; z: number } | null {
  const it =
    t.t === 'point' ? p.points.find((x) => x.id === t.id) : t.t === 'board' ? p.boards.find((x) => x.id === t.id) : t.t === 'asset' ? p.assets.find((x) => x.id === t.id) : undefined
  if (it) {
    const w = worldPos(p, it)
    return { x: w.x, z: w.z }
  }
  if (t.t === 'obs') {
    const o = p.observations.find((x) => x.id === t.id)
    if (o?.buildingId && o.levelId && o.x !== undefined && o.y !== undefined) {
      const w = worldPos(p, { buildingId: o.buildingId, levelId: o.levelId, x: o.x, y: o.y, h: 1, angle: 0 })
      return { x: w.x, z: w.z }
    }
  }
  return null
}
