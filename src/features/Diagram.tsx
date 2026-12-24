import { CornerDownLeft, LocateFixed, Navigation, Play, X } from 'lucide-react'
import { useMemo } from 'react'
import { isOpen, readingText } from '../elec/bs7671'
import { calcAll, pointExpectations } from '../elec/calc'
import { orderedNodes } from '../elec/network'
import { isExpected, over } from '../elec/readings'
import { findLevel, worldPos } from '../elec/routes'
import { roomForItem } from '../geom/geom'
import { pointKind } from '../model/catalog'
import { coreLetters, worked } from '../model/lighting'
import { circuitRef } from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { ID, Project } from '../model/types'
import { KindIcon } from '../plan/symbols'
import type { Pose } from '../three/viewer'
import { useFloating } from '../ui/floating'
import { fmtOhm } from '../ui/kit'

export function roomNameOf(p: Project, it: { buildingId: ID; levelId: ID; x: number; y: number; angle: number }): string {
  const loc = findLevel(p, it.buildingId, it.levelId)
  return roomForItem(loc?.l, it)?.name ?? loc?.l.name ?? ''
}

/** The circuits of every board, in the order of their ways, to choose from in a list. */
export function CircuitOptions() {
  const p = useProject()
  return p.boards.map((b) => (
    <optgroup key={b.id} label={b.name}>
      {p.circuits
        .filter((c) => c.boardId === b.id)
        .sort((a, c) => a.way - c.way)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {circuitRef(p, c)}. {c.name}
          </option>
        ))}
    </optgroup>
  ))
}

/**
 * Wiring diagram of one circuit as an ordered run from the board: every
 * point with its cable length, expected R1+R2 and Zs, and any reading taken.
 */
export function CircuitDiagram(props: { circuitId: ID; pose?: Pose | null; dense?: boolean }) {
  const p = useProject()
  const ui = useUi()
  const { setUi, goTo } = useStore.getState()
  const res = calcAll(p).get(props.circuitId)
  const data = useMemo(() => {
    if (!res) return null
    return { ...orderedNodes(res.graph), exp: pointExpectations(p, res) }
  }, [p, res])
  if (!res || !data) return <div className="muted small">Choose a circuit to see its wiring diagram.</div>
  const g = res.graph
  const c = res.circuit
  const board = res.board

  // nearest node to the viewer, for "you are here"
  let here = -1
  if (props.pose) {
    let best = 2.8
    for (const o of data.order) {
      const ref = g.refs[o.node]
      const it = ref.t === 'b' ? p.boards.find((b) => b.id === ref.id) : p.points.find((x) => x.id === ref.id)
      if (!it || it.levelId !== props.pose.levelId) continue
      const w = worldPos(p, it)
      const d = Math.hypot(w.x - props.pose.x, w.z - props.pose.z)
      if (d < best) {
        best = d
        here = o.node
      }
    }
  }

  const style = { ['--c' as string]: c.color }
  return (
    <div className="col gap4" style={style}>
      {data.order.map((o) => {
        const ref = g.refs[o.node]
        const isBoard = ref.t === 'b'
        const pt = isBoard ? undefined : p.points.find((x) => x.id === ref.id)
        const bd = isBoard ? p.boards.find((b) => b.id === ref.id) : undefined
        const it = pt ?? bd
        if (!it) return null
        const e = data.exp.get(g.keys[o.node])
        const edge = o.viaEdge >= 0 ? g.edges[o.viaEdge] : undefined
        const on = (ui.target?.id === ref.id) || (ui.selection && 'id' in ui.selection && ui.selection.id === ref.id)
        const meas = pt?.test.r1r2
        const bad = isOpen(meas) || (!!e && over(res, meas, e.r1r2))
        const target = { t: isBoard ? ('board' as const) : ('point' as const), id: ref.id }
        return (
          <div key={g.keys[o.node]} style={{ marginLeft: o.depth * 14 }}>
            {edge && (
              <div className="dg-seg mono">
                {edge.cable.role !== 'feed' || edge.cable.uses ? `${coreLetters(p, edge.cable)} · ` : ''}
                {(edge.length * res.stretch).toFixed(1)} m
              </div>
            )}
            <div
              className={`dg-node ${on ? 'on' : ''} ${here === o.node ? 'here' : ''}`}
              onClick={() => setUi({ target, selection: target, highlightCables: edge ? [edge.cable.id] : [] })}
            >
              <div className="dg-rail" />
              {isBoard ? (
                <span className="chip accent">DB</span>
              ) : (
                <KindIcon kind={pt!.kind} color={c.color} size={24} />
              )}
              <div className="grow">
                <div className="ellipsis bold" style={{ fontSize: 13 }}>
                  {isBoard ? bd!.name : pt!.label || pointKind(pt!.kind).label}
                  {here === o.node && <span className="chip blue" style={{ marginLeft: 6, height: 18 }}>near you</span>}
                </div>
                <div className="tiny muted ellipsis">
                  {roomNameOf(p, it)}
                  {!isBoard && isFinite(o.dist) ? ` · ${(o.dist * res.stretch).toFixed(1)} m from board` : ''}
                  {isBoard && o.node === g.board ? (res.upMissing?.z ? ' · Zdb — (sub-main not wired)' : ` · Zdb ${res.zdb.toFixed(2)} Ω`) : ''}
                </div>
              </div>
              {!isBoard && e && (
                <div className="mono tiny" style={{ textAlign: 'right', lineHeight: 1.25 }}>
                  {e.connected ? (
                    <>
                      <div>
                        R1+R2 <b>{fmtOhm(e.r1r2)}</b>
                      </div>
                      <div className="muted">Zs {fmtOhm(e.zs)}</div>
                      {meas !== undefined && !isExpected(pt!.test, 'r1r2') && <div style={{ color: bad ? 'var(--bad)' : 'var(--ok)' }}>meas {readingText('ohm', meas)}</div>}
                    </>
                  ) : (
                    <span className="chip warn">not wired</span>
                  )}
                </div>
              )}
              <button
                className="icon-btn sm"
                title="Teleport here"
                onClick={(ev) => {
                  ev.stopPropagation()
                  goTo(target, true)
                }}
              >
                <Navigation size={15} />
              </button>
            </div>
          </div>
        )
      })}
      {data.closing.map((ei) => {
        const e = g.edges[ei]
        return (
          <div key={ei} className="dg-seg mono row" style={{ paddingLeft: 10, gap: 6, minHeight: 26 }}>
            <CornerDownLeft size={13} /> {c.kind === 'ring' ? 'ring returns to board' : 'loop closes'} · {(e.length * res.stretch).toFixed(1)} m
          </div>
        )
      })}
      {data.order.length <= 1 && (
        <div className="muted small" style={{ padding: 8 }}>
          No points on this circuit yet. Choose the circuit and place accessories on the plan — they are wired automatically in the order you place them.
        </div>
      )}
      {!props.dense && board && (
        <div className="tiny faint row" style={{ padding: '6px 4px' }}>
          <LocateFixed size={12} /> Circuit {circuitRef(p, c)} from {board.name}. Values at 20 °C from {Math.abs(res.stretch - 1) > 0.005 ? 'the length typed in for the circuit' : 'the cable lengths drawn'}.
        </div>
      )}
    </div>
  )
}

/** Floating wiring diagram you carry around the model. */
export function DiagramHud(props: { pose?: Pose | null }) {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const active = p.circuits.find((c) => c.id === ui.activeCircuitId)
  const f = useFloating('diagram')
  return (
    <div className={`float diagram-hud ${f.shut ? 'folded' : ''}`} ref={f.ref} role="region" aria-label="Wiring diagram">
      <div className="float-head" {...f.head}>
        {f.grip}
        <span className="swatch" style={{ background: active?.color ?? 'var(--line-2)' }} />
        <b className="grow ellipsis">{active ? active.name : 'Diagram'}</b>
        {f.tools}
        <button className="icon-btn sm" onClick={() => setUi({ diagram: false })} aria-label="Close diagram">
          <X size={16} />
        </button>
      </div>
      {!f.shut && (<>
      <div className="row float-row">
        <select className="input grow" style={{ height: 32, minWidth: 0 }} value={ui.activeCircuitId ?? ''} onChange={(e) => setUi({ activeCircuitId: e.target.value || undefined })} aria-label="Circuit">
          <option value="">Choose circuit…</option>
          <CircuitOptions />
        </select>
        {active && (
          <button className={`btn sm ${ui.solo === active.id ? 'on' : ''}`} title="Show only this circuit" onClick={() => setUi({ solo: ui.solo === active.id ? undefined : active.id })}>
            Solo
          </button>
        )}
        {active?.kind === 'lighting' && p.switching.some((g) => worked(g).some((id) => p.points.find((x) => x.id === id)?.circuitId === active.id)) && (
          <button className="btn sm" title="See this circuit drawn out and work its switches" onClick={() => useStore.getState().jump({ tab: 'circuits', labId: `live:${active.id}` })}>
            <Play size={13} /> Switch
          </button>
        )}
      </div>
      <div className="scroll float-fit" style={{ padding: 8 }}>
        {ui.activeCircuitId ? <CircuitDiagram circuitId={ui.activeCircuitId} pose={props.pose} dense /> : <div className="muted small">Pick a circuit to carry its wiring diagram with you.</div>}
      </div>
      </>)}
      {f.corner}
    </div>
  )
}
