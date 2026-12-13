import { Activity, ArrowLeftRight, ChevronDown, ChevronRight, Eye, Footprints, SearchCheck } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { IR_MIN_MOHM, RCD_MAX_MS } from '../elec/bs7671'
import { calcAll, checkRing, locateFault, pointExpectations, pointToPoint, type CircuitResult } from '../elec/calc'
import { orderedNodes } from '../elec/network'
import { nodeKey, nodeName } from '../elec/routes'
import { pointKind } from '../model/catalog'
import { circuitRef } from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { Circuit, CircuitTest, ID, NodeRef, PointTest, Project } from '../model/types'
import { KindIcon } from '../plan/symbols'
import { Empty, fmtOhm, NumInput, Seg, useIsPhone } from '../ui/kit'
import { roomNameOf } from './Diagram'

type View = 'schedule' | 'points' | 'p2p'

const setTest = (id: ID, fn: (t: CircuitTest) => void, key: string) =>
  useStore.getState().mutate((d) => {
    const c = d.circuits.find((x) => x.id === id)
    if (c) fn(c.test)
  }, `t${key}${id}`)

const setPointTest = (id: ID, fn: (t: PointTest) => void, key: string) =>
  useStore.getState().mutate((d) => {
    const pt = d.points.find((x) => x.id === id)
    if (pt) fn(pt.test)
  }, `pt${key}${id}`)

const high = (meas: number | undefined, exp: number) => meas !== undefined && (!isFinite(meas) || meas - exp > Math.max(0.05, exp * 0.25))

function Cell(props: { value: number | undefined; onChange: (v: number | undefined) => void; placeholder?: string; state?: 'ok' | 'bad' | ''; dp?: number; title?: string }) {
  return <NumInput className={`cell ${props.value === undefined ? '' : props.state ?? ''}`} value={props.value} dp={props.dp ?? 2} min={0} placeholder={props.placeholder} onChange={props.onChange} title={props.title} />
}

function Tick(props: { value: boolean | undefined; onChange: (v: boolean | undefined) => void; label: string }) {
  const v = props.value
  return (
    <button
      className="btn sm"
      aria-label={props.label}
      title={`${props.label}: ${v === undefined ? 'not recorded' : v ? 'satisfactory' : 'unsatisfactory'}`}
      style={{ width: 34, padding: 0, color: v === undefined ? 'var(--faint)' : v ? 'var(--ok)' : 'var(--bad)', borderColor: v === false ? 'var(--bad)' : undefined }}
      onClick={() => props.onChange(v === undefined ? true : v ? false : undefined)}
    >
      {v === undefined ? '–' : v ? '✓' : '✗'}
    </button>
  )
}

/** Plain-language findings for one circuit from everything recorded so far. */
function findings(p: Project, r: CircuitResult): { level: 'fail' | 'warn' | 'pass'; text: string }[] {
  const out: { level: 'fail' | 'warn' | 'pass'; text: string }[] = []
  const t = r.circuit.test
  for (const x of checkRing(r)) if (x.level !== 'pass') out.push(x)
  if (t.r1r2 !== undefined && high(t.r1r2, r.r1r2)) out.push({ level: 'warn', text: `R1+R2 ${fmtOhm(t.r1r2)} Ω is above the ${fmtOhm(r.r1r2)} Ω expected from the cable lengths.` })
  if (t.zs !== undefined && r.zsMaxMeasured !== undefined && t.zs > r.zsMaxMeasured) out.push({ level: 'fail', text: `Zs ${fmtOhm(t.zs)} Ω exceeds the ${fmtOhm(r.zsMaxMeasured)} Ω limit for a measured value.` })
  for (const [k, lbl] of [
    ['irLL', 'live–live'],
    ['irLE', 'live–earth'],
  ] as const) {
    const v = t[k]
    if (v !== undefined && v < IR_MIN_MOHM) out.push({ level: 'fail', text: `Insulation resistance ${lbl} ${v} MΩ is below the ${IR_MIN_MOHM} MΩ minimum.` })
    else if (v !== undefined && v < 2) out.push({ level: 'warn', text: `Insulation resistance ${lbl} ${v} MΩ is low — investigate.` })
  }
  if (t.rcdMs !== undefined && t.rcdMs > RCD_MAX_MS) out.push({ level: 'fail', text: `RCD took ${t.rcdMs} ms — the limit is ${RCD_MAX_MS} ms at IΔn.` })
  if (t.polarity === false) out.push({ level: 'fail', text: 'Polarity is recorded as incorrect.' })
  const f = locateFault(p, r)
  if (f.kind === 'open' || f.kind === 'high') out.push({ level: 'fail', text: f.text })
  return out
}

interface TestCell {
  label: string
  short: string
  title?: string
  tick?: boolean
  el: ReactNode | null
}

/** Every reading recorded against a circuit, in schedule order. `el: null` means not applicable. */
function testCells(c: Circuit, r: CircuitResult): TestCell[] {
  const t = c.test
  const ring = c.kind === 'ring'
  return [
    { label: 'Ring r1 (line)', short: 'r1', title: 'Ring end-to-end, line', el: ring ? <Cell value={t.r1} placeholder={fmtOhm(r.ring?.r1)} onChange={(v) => setTest(c.id, (x) => void (x.r1 = v), 'r1')} state={r.ring && high(t.r1, r.ring.r1) ? 'bad' : 'ok'} /> : null },
    { label: 'Ring rn (neutral)', short: 'rn', title: 'Ring end-to-end, neutral', el: ring ? <Cell value={t.rn} placeholder={fmtOhm(r.ring?.rn)} onChange={(v) => setTest(c.id, (x) => void (x.rn = v), 'rn')} state={t.r1 !== undefined && t.rn !== undefined && Math.abs(t.r1 - t.rn) > 0.05 ? 'bad' : 'ok'} /> : null },
    { label: 'Ring r2 (cpc)', short: 'r2', title: 'Ring end-to-end, cpc', el: ring ? <Cell value={t.r2} placeholder={fmtOhm(r.ring?.r2)} onChange={(v) => setTest(c.id, (x) => void (x.r2 = v), 'r2')} state={r.ring && high(t.r2, r.ring.r2) ? 'bad' : 'ok'} /> : null },
    { label: 'R1+R2 Ω', short: 'R1+R2 Ω', el: <Cell value={t.r1r2} placeholder={fmtOhm(r.r1r2)} onChange={(v) => setTest(c.id, (x) => void (x.r1r2 = v), 'rr')} state={high(t.r1r2, r.r1r2) ? 'bad' : 'ok'} title={`Expected about ${fmtOhm(r.r1r2)} Ω at the furthest point`} /> },
    { label: 'Insulation L–L MΩ', short: 'IR L–L MΩ', el: <Cell value={t.irLL} dp={1} placeholder="≥ 1" onChange={(v) => setTest(c.id, (x) => void (x.irLL = v), 'ill')} state={t.irLL !== undefined && t.irLL < IR_MIN_MOHM ? 'bad' : 'ok'} /> },
    { label: 'Insulation L–E MΩ', short: 'IR L–E MΩ', el: <Cell value={t.irLE} dp={1} placeholder="≥ 1" onChange={(v) => setTest(c.id, (x) => void (x.irLE = v), 'ile')} state={t.irLE !== undefined && t.irLE < IR_MIN_MOHM ? 'bad' : 'ok'} /> },
    { label: 'Polarity', short: 'Pol.', tick: true, el: <Tick label="Polarity" value={t.polarity} onChange={(v) => setTest(c.id, (x) => void (x.polarity = v), 'pol')} /> },
    { label: 'Zs Ω', short: 'Zs Ω', el: <Cell value={t.zs} placeholder={`≤ ${fmtOhm(r.zsMaxMeasured)}`} onChange={(v) => setTest(c.id, (x) => void (x.zs = v), 'zs')} state={t.zs !== undefined && r.zsMaxMeasured !== undefined && t.zs > r.zsMaxMeasured ? 'bad' : 'ok'} title={`Expected about ${fmtOhm(r.zsExpected)} Ω; limit ${fmtOhm(r.zsMaxMeasured)} Ω measured`} /> },
    { label: 'RCD time ms', short: 'RCD ms', el: c.rcd ? <Cell value={t.rcdMs} dp={0} placeholder={`≤ ${RCD_MAX_MS}`} onChange={(v) => setTest(c.id, (x) => void (x.rcdMs = v), 'rcd')} state={t.rcdMs !== undefined && t.rcdMs > RCD_MAX_MS ? 'bad' : 'ok'} /> : null },
    { label: 'RCD button', short: 'Btn', title: 'RCD test button', tick: true, el: c.rcd ? <Tick label="RCD test button" value={t.rcdButton} onChange={(v) => setTest(c.id, (x) => void (x.rcdButton = v), 'rb')} /> : null },
    { label: 'AFDD button', short: 'AFDD', title: 'AFDD test button', tick: true, el: c.afdd ? <Tick label="AFDD test button" value={t.afddButton} onChange={(v) => setTest(c.id, (x) => void (x.afddButton = v), 'ab')} /> : null },
  ]
}

/** How many of the readings that apply to a circuit have been recorded. */
function recorded(c: Circuit): { done: number; total: number } {
  const t = c.test
  const vals: unknown[] = [t.r1r2, t.irLL, t.irLE, t.polarity, t.zs]
  if (c.kind === 'ring') vals.push(t.r1, t.rn, t.r2)
  if (c.rcd) vals.push(t.rcdMs, t.rcdButton)
  if (c.afdd) vals.push(t.afddButton)
  return { done: vals.filter((v) => v !== undefined).length, total: vals.length }
}

function Schedule() {
  const p = useProject()
  const res = calcAll(p)
  const phone = useIsPhone()
  const [open, setOpen] = useState<ID | null>(null)
  const { setUi } = useStore.getState()
  const na = <span className="faint">n/a</span>
  return (
    <div className="col gap16">
      {p.boards.map((b) => {
        const cs = p.circuits.filter((c) => c.boardId === b.id).sort((a, c) => a.way - c.way)
        if (!cs.length) return null
        const notes = cs.flatMap((c) => findings(p, res.get(c.id)!).map((f) => ({ c, f })))
        const head = testCells(cs[0], res.get(cs[0].id)!)
        return (
          <div key={b.id} className="col">
            <div className="row">
              <span className="chip accent">DB</span>
              <h2>{b.name}</h2>
            </div>
            {phone ? (
              <div className="col gap4">
                {cs.map((c) => {
                  const r = res.get(c.id)!
                  const isOpen = open === c.id
                  const rec = recorded(c)
                  const bad = findings(p, r).some((f) => f.level === 'fail')
                  return (
                    <div key={c.id} className="card tight" style={{ borderLeft: `3px solid ${c.color}` }}>
                      <button className="row" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', padding: 0, textAlign: 'left', minHeight: 36 }} onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
                        {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        <b className="grow ellipsis">
                          {circuitRef(p, c)}. {c.name}
                        </b>
                        <span className={`chip ${bad ? 'bad' : rec.done === rec.total ? 'ok' : ''}`}>
                          {rec.done}/{rec.total}
                        </span>
                      </button>
                      {isOpen && (
                        <>
                          <div className="grid c3" style={{ marginTop: 8, gap: 8 }}>
                            {testCells(c, r)
                              .filter((x) => x.el)
                              .map((x) => (
                                <div key={x.short} className="field">
                                  <label>{x.label}</label>
                                  {x.el}
                                </div>
                              ))}
                          </div>
                          <div className="row" style={{ marginTop: 8 }}>
                            <button className="btn sm" onClick={() => setUi({ activeCircuitId: c.id })}>
                              Point readings
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Circuit</th>
                      {head.map((h) => (
                        <th key={h.short} className={h.tick ? '' : 'num'} title={h.title}>
                          {h.short}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cs.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <button className="row btn ghost sm" style={{ padding: '0 4px', maxWidth: 210 }} onClick={() => setUi({ activeCircuitId: c.id })} title="Open point readings for this circuit" onDoubleClick={() => setUi({ circuitDetail: c.id, tab: 'circuits' })}>
                            <span className="swatch" style={{ background: c.color }} />
                            <span className="ellipsis">
                              {circuitRef(p, c)}. {c.name}
                            </span>
                          </button>
                        </td>
                        {testCells(c, res.get(c.id)!).map((x) => (
                          <td key={x.short} className={x.tick ? '' : 'num'}>
                            {x.el ?? na}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {notes.length > 0 && (
              <div className="col gap4">
                {notes.map(({ c, f }, i) => (
                  <div key={i} className={`issue ${f.level === 'pass' ? 'info' : f.level}`}>
                    <span className="swatch" style={{ background: c.color, marginTop: 2 }} />
                    <div className="grow">
                      <b>{c.name}:</b> {f.text}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
      <p className="tiny faint">Grey figures in empty boxes are what the model expects — they are a guide for fault-finding, never a substitute for a measured reading. Only values you type are carried onto certificates.</p>
    </div>
  )
}

function CircuitPicker({ value, onChange }: { value: ID | undefined; onChange: (id: ID) => void }) {
  const p = useProject()
  return (
    <select className="input" style={{ maxWidth: 340 }} value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label="Circuit">
      {p.boards.map((b) => (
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
      ))}
    </select>
  )
}

function showInModel(c: Circuit, cableIds: ID[], pointId?: ID, walk?: boolean) {
  const st = useStore.getState()
  if (pointId) st.goTo({ t: 'point', id: pointId }, walk)
  st.setUi({ tab: 'model', solo: c.id, activeCircuitId: c.id, highlightCables: cableIds, layers: { ...st.ui.layers, cables: true } })
}

function Points({ circuitId }: { circuitId: ID }) {
  const p = useProject()
  const phone = useIsPhone()
  const r = calcAll(p).get(circuitId)
  const data = useMemo(() => (r ? { ...orderedNodes(r.graph), exp: pointExpectations(p, r) } : null), [p, r])
  if (!r || !data) return null
  const c = r.circuit
  const fault = locateFault(p, r)
  const ring = c.kind === 'ring'
  const rows = data.order.map((o) => ({ o, ref: r.graph.refs[o.node] })).filter((x) => x.ref.t === 'p')
  return (
    <div className="col gap12">
      <div className={`issue ${fault.kind === 'ok' ? 'info' : fault.kind === 'nodata' ? 'info' : 'fail'}`} style={{ alignItems: 'center' }}>
        <SearchCheck size={18} style={{ flex: '0 0 auto' }} />
        <div className="grow">
          <b>Fault finder: </b>
          {fault.text}
        </div>
        {fault.cableIds.length > 0 && (
          <>
            <button className="btn sm" onClick={() => showInModel(c, fault.cableIds, fault.pointIds[0])}>
              <Eye size={14} /> Show
            </button>
            <button className="btn sm" onClick={() => showInModel(c, fault.cableIds, fault.pointIds[0], true)}>
              <Footprints size={14} /> Walk
            </button>
          </>
        )}
      </div>
      {phone ? (
        <div className="col gap4">
          {rows.map(({ o, ref }) => {
            const pt = p.points.find((x) => x.id === ref.id)
            const e = data.exp.get(nodeKey(ref))
            if (!pt || !e) return null
            return (
              <div key={pt.id} className="card tight col gap4" style={{ marginLeft: Math.min(o.depth, 2) * 10, borderColor: fault.pointIds.includes(pt.id) ? 'var(--bad)' : undefined }}>
                <div className="row">
                  <KindIcon kind={pt.kind} color={c.color} size={20} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="bold ellipsis">{pt.label || pointKind(pt.kind).label}</div>
                    <div className="tiny muted ellipsis">
                      {roomNameOf(p, pt)}
                      {e.connected ? ` · ${e.routeLength.toFixed(1)} m from the board` : ' · not wired'}
                    </div>
                  </div>
                  <Tick label="Polarity" value={pt.test.polarity} onChange={(v) => setPointTest(pt.id, (x) => void (x.polarity = v), 'p')} />
                  <button className="icon-btn sm" title="Walk to this point" aria-label="Walk to this point" onClick={() => useStore.getState().goTo({ t: 'point', id: pt.id }, true)}>
                    <Footprints size={15} />
                  </button>
                </div>
                <div className={`grid ${ring ? 'c3' : 'c2'}`} style={{ gap: 8 }}>
                  <div className="field">
                    <label>R1+R2 · expect {e.connected ? fmtOhm(e.r1r2) : '—'}</label>
                    <Cell value={pt.test.r1r2} onChange={(v) => setPointTest(pt.id, (x) => void (x.r1r2 = v), 'r')} state={e.connected && high(pt.test.r1r2, e.r1r2) ? 'bad' : 'ok'} />
                  </div>
                  <div className="field">
                    <label>Zs · expect {e.connected ? fmtOhm(e.zs) : '—'}</label>
                    <Cell value={pt.test.zs} onChange={(v) => setPointTest(pt.id, (x) => void (x.zs = v), 'z')} state={pt.test.zs !== undefined && r.zsMaxMeasured !== undefined && pt.test.zs > r.zsMaxMeasured ? 'bad' : 'ok'} />
                  </div>
                  {ring && (
                    <div className="field">
                      <label>Ring L–cpc</label>
                      <Cell value={pt.test.ringLE} placeholder={fmtOhm(e.ringLE)} onChange={(v) => setPointTest(pt.id, (x) => void (x.ringLE = v), 'le')} state={e.ringLE !== undefined && high(pt.test.ringLE, e.ringLE) ? 'bad' : 'ok'} />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Point (in wiring order)</th>
                <th className="num">From board</th>
                <th className="num">Expected R1+R2</th>
                <th className="num">Measured</th>
                <th className="num">Expected Zs</th>
                <th className="num">Measured</th>
                {ring && <th className="num">Ring L–cpc</th>}
                <th>Pol.</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ o, ref }) => {
                const pt = p.points.find((x) => x.id === ref.id)
                const e = data.exp.get(nodeKey(ref))
                if (!pt || !e) return null
                return (
                  <tr key={pt.id} style={fault.pointIds.includes(pt.id) ? { background: 'var(--bad-soft)' } : undefined}>
                    <td>
                      <span className="row" style={{ paddingLeft: o.depth * 12 }}>
                        <KindIcon kind={pt.kind} color={c.color} size={20} />
                        <span>
                          <span className="bold">{pt.label || pointKind(pt.kind).label}</span>
                          <span className="tiny muted"> · {roomNameOf(p, pt)}</span>
                        </span>
                      </span>
                    </td>
                    <td className="num">{e.connected ? `${e.routeLength.toFixed(1)} m` : '—'}</td>
                    <td className="num">{e.connected ? fmtOhm(e.r1r2) : 'not wired'}</td>
                    <td className="num">
                      <Cell value={pt.test.r1r2} onChange={(v) => setPointTest(pt.id, (x) => void (x.r1r2 = v), 'r')} state={e.connected && high(pt.test.r1r2, e.r1r2) ? 'bad' : 'ok'} />
                    </td>
                    <td className="num">{e.connected ? fmtOhm(e.zs) : '—'}</td>
                    <td className="num">
                      <Cell value={pt.test.zs} onChange={(v) => setPointTest(pt.id, (x) => void (x.zs = v), 'z')} state={pt.test.zs !== undefined && r.zsMaxMeasured !== undefined && pt.test.zs > r.zsMaxMeasured ? 'bad' : 'ok'} />
                    </td>
                    {ring && (
                      <td className="num">
                        <Cell value={pt.test.ringLE} placeholder={fmtOhm(e.ringLE)} onChange={(v) => setPointTest(pt.id, (x) => void (x.ringLE = v), 'le')} state={e.ringLE !== undefined && high(pt.test.ringLE, e.ringLE) ? 'bad' : 'ok'} />
                      </td>
                    )}
                    <td>
                      <Tick label="Polarity" value={pt.test.polarity} onChange={(v) => setPointTest(pt.id, (x) => void (x.polarity = v), 'p')} />
                    </td>
                    <td>
                      <button className="icon-btn sm" title="Walk to this point" onClick={() => useStore.getState().goTo({ t: 'point', id: pt.id }, true)}>
                        <Footprints size={15} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {rows.length === 0 && <div className="muted small">This circuit has no points yet. Add them on the plan with the Electrics tool.</div>}
      <p className="tiny faint">
        Record R1+R2 at each point as you test. The fault finder compares the readings along the run with the cable lengths in the model and points to the stretch where they first part company. Zs limit for this circuit: {fmtOhm(r.zsMaxMeasured)} Ω measured.
      </p>
    </div>
  )
}

function P2P({ circuitId }: { circuitId: ID }) {
  const p = useProject()
  const r = calcAll(p).get(circuitId)
  const nodes = useMemo(() => (r ? orderedNodes(r.graph).order.map((o) => r.graph.refs[o.node]) : []), [r])
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [meas, setMeas] = useState<number | undefined>()
  const [cond, setCond] = useState<'loopLE' | 'line' | 'neutral' | 'cpc' | 'loopLN'>('loopLE')
  if (!r) return null
  const c = r.circuit
  const find = (k: string): NodeRef | undefined => nodes.find((n) => nodeKey(n) === k)
  const na = find(a) ?? nodes[0]
  const nb = find(b) ?? nodes[nodes.length - 1]
  if (!na || !nb || nodes.length < 2) return <div className="muted small">This circuit needs at least one wired point before point-to-point readings can be worked out.</div>
  const x = pointToPoint(r, na, nb)
  const cables = x.edges.map((ei) => r.graph.edges[ei].cable.id)
  const sel = (value: string, onChange: (v: string) => void, label: string) => (
    <div className="field grow" style={{ minWidth: 160 }}>
      <label>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {nodes.map((n) => (
          <option key={nodeKey(n)} value={nodeKey(n)}>
            {nodeName(p, n)}
            {n.t === 'p' ? ` — ${roomNameOf(p, p.points.find((q) => q.id === n.id)!)}` : ''}
          </option>
        ))}
      </select>
    </div>
  )
  const expected = x[cond]
  const diff = meas !== undefined && isFinite(expected) ? meas - expected : undefined
  const LABEL = { loopLE: 'Line + cpc (R1+R2 between the two)', line: 'Line conductor only', neutral: 'Neutral conductor only', cpc: 'cpc only', loopLN: 'Line + neutral loop' }
  return (
    <div className="col gap12">
      <div className="row wrap" style={{ alignItems: 'flex-end', gap: 10 }}>
        {sel(nodeKey(na), setA, 'From')}
        <ArrowLeftRight size={18} style={{ marginBottom: 10, color: 'var(--faint)' }} />
        {sel(nodeKey(nb), setB, 'To')}
      </div>
      {!x.connected ? (
        <div className="issue warn">These two are not joined by cable in the model.</div>
      ) : (
        <>
          <div className="grid cards">
            {(['line', 'neutral', 'cpc', 'loopLE', 'loopLN'] as const).map((k) => (
              <button key={k} className={`card tight click ${cond === k ? 'sel' : ''}`} style={{ textAlign: 'left' }} onClick={() => setCond(k)}>
                <div className="tiny muted">{LABEL[k]}</div>
                <div style={{ fontSize: 22, fontWeight: 700 }} className="mono">
                  {fmtOhm(x[k], 3)} Ω
                </div>
              </button>
            ))}
            <div className="card tight">
              <div className="tiny muted">Cable between them</div>
              <div style={{ fontSize: 22, fontWeight: 700 }} className="mono">
                {x.routeLength.toFixed(1)} m
              </div>
              {Math.abs(x.routeLength - x.effLength) > 0.05 && <div className="tiny muted">parallel paths make it behave like {x.effLength.toFixed(1)} m</div>}
            </div>
          </div>
          <div className="card col">
            <div className="row wrap" style={{ alignItems: 'flex-end' }}>
              <div className="field" style={{ width: 170 }}>
                <label>Your reading — {LABEL[cond].toLowerCase()}</label>
                <div className="with-unit">
                  <NumInput value={meas} dp={3} min={0} onChange={setMeas} />
                  <span className="unit">Ω</span>
                </div>
              </div>
              <button className="btn" onClick={() => showInModel(c, cables, nb.t === 'p' ? nb.id : na.t === 'p' ? na.id : undefined)}>
                <Eye size={16} /> Show this run
              </button>
              <button className="btn" onClick={() => showInModel(c, cables, nb.t === 'p' ? nb.id : na.t === 'p' ? na.id : undefined, true)}>
                <Footprints size={16} /> Walk the run
              </button>
            </div>
            {diff !== undefined &&
              (!isFinite(meas!) || diff > Math.max(0.05, expected * 0.25) ? (
                <div className="issue fail">
                  {(diff as number).toFixed(2)} Ω higher than the {fmtOhm(expected, 3)} Ω expected. The extra resistance is somewhere on the {x.edges.length} cable leg{x.edges.length === 1 ? '' : 's'} between these two points — halve the run and test again to close in on it.
                </div>
              ) : diff < -Math.max(0.05, expected * 0.3) ? (
                <div className="issue warn">Lower than expected — the actual route is shorter than the model, or there is a parallel path (an interconnection or a bridged ring).</div>
              ) : (
                <div className="issue info">Within tolerance of the {fmtOhm(expected, 3)} Ω expected for this run.</div>
              ))}
            <div className="tiny faint">
              Readings at 20 °C for {c.csa}/{c.cpc} mm² conductors ({r.r1m.toFixed(2)} and {r.r2m.toFixed(2)} mΩ/m). Null your test leads first.
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function TestTab() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const view: View = ui.testView ?? 'schedule'
  const setView = (v: View) => setUi({ testView: v })
  const cid = p.circuits.some((c) => c.id === ui.activeCircuitId) ? ui.activeCircuitId! : p.circuits[0]?.id
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis desk-only">Test and fault-find</div>
        <span className="grow desk-only" />
        <Seg<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'schedule', label: 'Schedule' },
            { value: 'points', label: 'Point readings' },
            { value: 'p2p', label: 'Point to point' },
          ]}
        />
        <span className="grow" />
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          {p.circuits.length === 0 ? (
            <div className="card">
              <Empty icon={<Activity size={26} />} title="Nothing to test yet" text="Add circuits and wire some points. Expected R1+R2 and Zs then appear for every point, ready to compare with your readings." />
            </div>
          ) : view === 'schedule' ? (
            <Schedule />
          ) : (
            <>
              <div className="row wrap">
                <span className="swatch" style={{ background: p.circuits.find((c) => c.id === cid)?.color }} />
                <CircuitPicker value={cid} onChange={(id) => setUi({ activeCircuitId: id })} />
              </div>
              {cid && (view === 'points' ? <Points circuitId={cid} /> : <P2P key={cid} circuitId={cid} />)}
            </>
          )}
        </div>
      </div>
    </>
  )
}
