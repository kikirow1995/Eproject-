import { Activity, ChevronLeft, ChevronRight, CornerDownLeft, Footprints, LocateFixed, Play, Plus, X } from 'lucide-react'
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { calcAll, pointExpectations, type CircuitResult, type PointExpectation } from '../elec/calc'
import { orderedNodes, type GEdge } from '../elec/network'
import { readBack, type ReadBack } from '../elec/readings'
import { findLevel, nodeName, worldPos } from '../elec/routes'
import { type Put, roomNameAt } from '../geom/geom'
import { coreLetters, worked } from '../model/lighting'
import { circuitRef } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Board, ID, NodeRef, Point, Project } from '../model/types'
import { ItemIcon } from '../plan/symbols'
import type { Pose } from '../three/viewer'
import { useFloating } from '../ui/floating'
import { fmtOhm } from '../ui/kit'
import { placeOn, toTests } from './onPlan'
import './circuits.css'

export function roomNameOf(p: Project, it: Put & { buildingId: ID; levelId: ID }): string {
  const loc = findLevel(p, it.buildingId, it.levelId)
  return roomNameAt(loc?.l, it) ?? loc?.l.name ?? ''
}

/** The circuits of every board, in the order of their ways, to choose from in a list. */
export const CircuitOptions = memo(function CircuitOptions() {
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
})

/** One place that a circuit goes to: the board it comes from, each of its points, or the board that a sub-main ends at. */
interface Stop {
  ref: NodeRef
  it: Board | Point
  name: string
  exp?: PointExpectation
  depth: number
  /** The cable it is reached by. */
  edge?: GEdge
}

/** Where a circuit goes, in the order it is wired, and the cables that close a loop. */
function runOf(p: Project, r: CircuitResult): { stops: Stop[]; closing: GEdge[] } {
  const g = r.graph
  const exp = pointExpectations(p, r)
  const { order, closing } = orderedNodes(g)
  const stops = order.flatMap((o): Stop[] => {
    const ref = g.refs[o.node]
    const it = ref.t === 'b' ? p.boards.find((b) => b.id === ref.id) : p.points.find((x) => x.id === ref.id)
    return it ? [{ ref, it, name: nodeName(p, ref), exp: exp.get(g.keys[o.node]), depth: o.depth, edge: g.edges[o.viaEdge] }] : []
  })
  return { stops, closing: closing.map((i) => g.edges[i]) }
}

/** What a stop ought to read, under the names the readings go by. */
function expectAt(r: CircuitResult, s: Stop, home: boolean): [string, number][] {
  if (home) return r.circuit.kind === 'ring' && r.ring ? [['r1', r.ring.r1], ['rn', r.ring.rn], ['r2', r.ring.r2]] : []
  return s.exp?.connected ? [['R1+R2', s.exp.r1r2], ['Zs', s.exp.zs]] : []
}

/** `plain`: what was read and no more, for a customer. */
function Read({ list, plain }: { list: ReadBack[]; plain: boolean }) {
  if (!list.length) return null
  return (
    <div className="dg-figs dg-read">
      <span>Read</span>
      {list.map((x) => (
        <span key={x.label}>
          {x.label} <b style={{ color: plain ? undefined : x.bad ? 'var(--bad)' : /\d/.test(x.text) ? 'var(--ok)' : undefined }}>{x.text}</b>
          {x.expect !== undefined && !plain && `, not ${fmtOhm(x.expect)}`}
        </span>
      ))}
    </div>
  )
}

/**
 * One circuit as a run from its board: every place it goes to, with the cable to it, what it should read and what it did. `on` is
 * the one being looked at, and `near` the one that whoever is walking has come up to.
 */
const Run = memo(function Run({ p, r, stops, closing, on, near, onGo }: { p: Project; r: CircuitResult; stops: Stop[]; closing: GEdge[]; on: number; near: number; onGo: (s: Stop) => void }) {
  const { setUi } = useStore.getState()
  const c = r.circuit
  const metres = (e: GEdge) => `${(e.length * r.stretch).toFixed(1)} m`
  // the one gone to is brought into the list, without moving anything outside it
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = box.current
    const row = list?.children[on]
    if (!list || !row) return
    const [a, b] = [list.getBoundingClientRect(), row.getBoundingClientRect()]
    if (b.top < a.top || b.bottom > a.bottom) list.scrollTop += ((b.top + b.bottom - a.top - a.bottom) / 2) * (list.offsetHeight / a.height || 1)
  }, [on])
  return (
    <div className="scroll float-fit dg-list" ref={box} style={{ ['--c' as string]: c.color }}>
      {stops.map((s, i) => {
        const home = s.ref.t === 'b' && s.ref.id === c.boardId
        const want = expectAt(r, s, home)
        const target = { t: s.ref.t === 'b' ? ('board' as const) : ('point' as const), id: s.ref.id }
        return (
          <div key={`${s.ref.t}:${s.ref.id}`} style={{ marginLeft: s.depth * 14 }}>
            {s.edge && (
              <div className="dg-seg mono">
                {s.edge.cable.role !== 'feed' || s.edge.cable.uses ? `${coreLetters(p, s.edge.cable)} · ` : ''}
                {metres(s.edge)}
              </div>
            )}
            <div className={`dg-node ${on === i ? 'on' : ''} ${near === i ? 'here' : ''}`} onClick={() => setUi({ target, selection: target, highlightCables: s.edge ? [s.edge.cable.id] : [] })}>
              <div className="dg-rail" />
              {s.ref.t === 'b' ? <span className="chip accent">DB</span> : <ItemIcon p={p} pt={s.it as Point} color={c.color} size={24} />}
              <div className="dg-what">
                <div className="dg-name">
                  <div className="bold">
                    {s.name}
                    {near === i && <span className="chip blue">near you</span>}
                  </div>
                  <div className="tiny muted two-lines">
                    {roomNameOf(p, s.it)}
                    {s.exp?.connected ? ` · ${s.exp.routeLength.toFixed(1)} m from board` : ''}
                    {home ? (r.upMissing?.z ? (p.shared ? '' : ' · Zdb — (sub-main not wired)') : ` · Zdb ${r.zdb.toFixed(2)} Ω`) : ''}
                  </div>
                </div>
                {want.length > 0 && (
                  <div className="dg-figs dg-want">
                    <span>Expect</span>
                    {want.map(([label, v]) => (
                      <span key={label}>
                        {label} {fmtOhm(v)}
                      </span>
                    ))}
                  </div>
                )}
                {s.exp && !s.exp.connected && !p.shared && <span className="chip warn">not wired</span>}
                <button
                  className="icon-btn sm"
                  title={`Walk to ${s.name}`}
                  aria-label={`Walk to ${s.name}`}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    onGo(s)
                  }}
                >
                  <Footprints size={15} />
                </button>
                <Read list={readBack(p, r, s.ref, s.exp)} plain={!!p.shared} />
                {home && c.kind === 'ring' && r.ring && (
                  <div className="dg-figs">
                    Ends joined across: L–N {fmtOhm(r.ring.crossLN)}, L–cpc {fmtOhm(r.ring.crossLE)} at each socket
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })}
      {closing.map((e) => (
        <div key={e.cable.id} className="dg-seg mono row" style={{ paddingLeft: 10, gap: 6, minHeight: 26 }}>
          <CornerDownLeft size={13} /> {c.kind === 'ring' ? 'ring returns to board' : 'loop closes'} · {metres(e)}
        </div>
      ))}
      {stops.length > 1 ? (
        <div className="tiny faint row dg-by">
          <LocateFixed size={12} /> {r.loose ? 'This drawing is not to scale, so what is expected is only a rough guide.' : `Expected at 20 °C, for ${Math.abs(r.stretch - 1) > 0.005 ? 'the length typed in for the circuit' : 'the cable drawn'}.`}
        </div>
      ) : c.kind === 'distribution' ? (
        <div className="muted small dg-none">{p.shared ? 'Nothing more of it is drawn.' : 'The board it feeds is not joined to it yet.'}</div>
      ) : (
        <div className="muted small dg-none col gap8">
          Nothing on this circuit yet. Its points are wired in the order you place them.
          <button className="btn sm" data-edit onClick={() => placeOn(c.id)}>
            <Plus size={15} /> Place its points
          </button>
        </div>
      )}
    </div>
  )
})

/** Within this of a stop, in metres, somebody walking is said to be near it. Further than `LEFT` from the last one gone to, they have walked away from it. */
const NEAR = 2.8
const LEFT = 3.2
const NOWHERE = { stops: [], closing: [] }

// the last stop gone to: kept here because going to one from the plan closes this panel and opens it again in the walk
let last: ID | undefined

/** The wiring diagram of a circuit, over the drawing. It goes along with whoever is walking, and takes them from one stop to the next. */
export function DiagramHud({ pose }: { pose?: Pose | null }) {
  const p = useProject()
  const ui = useUi()
  const ro = useStore(readOnly)
  const { setUi, jump } = useStore.getState()
  const c = p.circuits.find((x) => x.id === ui.activeCircuitId)
  const r = c && calcAll(p).get(c.id)
  const { stops, closing } = useMemo(() => (r ? runOf(p, r) : NOWHERE), [p, r])
  const f = useFloating('diagram')
  const [been, setBeen] = useState(last)

  const go = useCallback((s: Stop) => {
    const st = useStore.getState()
    const open = !!st.ui.selection
    setBeen((last = s.ref.id))
    st.goTo({ t: s.ref.t === 'b' ? 'board' : 'point', id: s.ref.id }, true)
    // the panel of an item comes along where one is open, and does not open over the view where none is
    st.setUi({ highlightCables: s.edge ? [s.edge.cable.id] : [], ...(open ? {} : { selection: null }) })
  }, [])

  const find = (id: ID | undefined) => (id ? stops.findIndex((s) => s.ref.id === id) : -1)
  const away = stops.map((s) => {
    if (!pose || s.it.levelId !== pose.levelId) return Infinity
    const w = worldPos(p, s.it)
    return Math.hypot(w.x - pose.x, w.z - pose.z)
  })
  const least = Math.min(...away)
  const by = least < NEAR ? away.indexOf(least) : -1
  const before = find(been)
  const at = [find(ui.target?.id), find(ui.selection && 'id' in ui.selection ? ui.selection.id : undefined), pose && (by < 0 || away[before] < LEFT) ? before : -1].find((i) => i >= 0) ?? -1
  // standing where they were taken to, another one may be nearer: that is no matter
  const near = at >= 0 && away[at] < LEFT ? -1 : by
  const now = at >= 0 ? at : near
  const step = (by1: 1 | -1) => {
    const to = stops[now + by1]
    const words = to ? `${by1 > 0 ? 'On to' : 'Back to'} ${to.name}` : by1 > 0 ? 'This is the last' : 'This is the first'
    return (
      <button className="icon-btn" disabled={!to} onClick={() => go(to)} title={words} aria-label={words}>
        {by1 > 0 ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
      </button>
    )
  }
  const switched = c?.kind === 'lighting' && p.switching.some((g) => worked(g).some((id) => p.points.find((x) => x.id === id)?.circuitId === c.id))

  return (
    <div className={`float diagram-hud ${f.shut ? 'folded' : ''}`} ref={f.ref} role="region" aria-label="Wiring diagram">
      <div className="float-head" {...f.head}>
        {f.grip}
        <span className="swatch" style={{ background: c?.color ?? 'var(--line-2)' }} />
        <select className="input grow dg-pick" value={c?.id ?? ''} onChange={(e) => setUi({ activeCircuitId: e.target.value || undefined, highlightCables: [] })} aria-label="Circuit">
          <option value="">Choose a circuit…</option>
          <CircuitOptions />
        </select>
        {f.tools}
        <button className="icon-btn sm" onClick={() => setUi({ diagram: false, highlightCables: [] })} aria-label="Close diagram">
          <X size={16} />
        </button>
      </div>
      {c && (pose || !f.shut) && (
        <div className="row float-row dg-bar">
          {pose && step(-1)}
          {pose && step(1)}
          {f.shut ? (
            <span className="grow ellipsis small">
              {stops[now]?.name ?? 'Start at the board'}
              {now > 0 && <span className="muted"> · {now} of {stops.length - 1}</span>}
            </span>
          ) : (
            <>
              <button className={`btn sm ${ui.solo === c.id ? 'on' : ''}`} title="Show only this circuit" aria-pressed={ui.solo === c.id} onClick={() => setUi({ solo: ui.solo === c.id ? undefined : c.id })}>
                Only this
              </button>
              {switched && (
                <button className="btn sm" title="See this circuit drawn out and work its switches" aria-label="Work its switches" onClick={() => jump({ tab: 'circuits', labId: `live:${c.id}` })}>
                  <Play size={14} /> <span>Switch</span>
                </button>
              )}
              <button className="btn sm" title={ro ? 'What has been read on this circuit' : 'Write down what this circuit reads'} aria-label={ro ? 'Its readings' : 'Test it'} onClick={() => toTests(c.id)}>
                <Activity size={14} /> <span>{ro ? 'Readings' : 'Test it'}</span>
              </button>
            </>
          )}
        </div>
      )}
      {!f.shut && (r ? <Run key={c!.id} p={p} r={r} stops={stops} closing={closing} on={at} near={near} onGo={go} /> : <div className="muted small dg-none">Choose a circuit, and carry its wiring diagram with you.</div>)}
      {f.corner}
    </div>
  )
}
