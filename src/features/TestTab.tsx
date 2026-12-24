import { Activity, ArrowLeftRight, Calculator, ChevronDown, ChevronRight, Eye, Footprints, ListChecks, SearchCheck, Unplug } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { IR_MIN_MOHM, isOpen, low } from '../elec/bs7671'
import { calcAll, judgeZs, locateFault, measuredZdb, pointToPoint, type CircuitResult, type PointExpectation } from '../elec/calc'
import { orderedNodes } from '../elec/network'
import { calcR1R2, calcZs, confirmCircuits, expectations, expectedCount, findingKey, findings, ifBroken, isExpected, legRows, over, putReading, reworkZs, takeCalcR1R2, takeCalcZs, testSteps, zsStale, type TestStep } from '../elec/readings'
import { nodeKey, nodeName } from '../elec/routes'
import { pointKind } from '../model/catalog'
import { coreLetters } from '../model/lighting'
import { circuitRef } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Board, Cable, Circuit, ID, LegTest, NodeRef, Point, PointTest, Project, ReadingKey } from '../model/types'
import { KindIcon } from '../plan/symbols'
import { Empty, fmtOhm, Seg, useIsPhone } from '../ui/kit'
import { CircuitOptions, roomNameOf } from './Diagram'
import { GuidedTest } from './GuidedTest'
import { Cell, ExpectedTag, limitOhm, ReadingInput, type ReadingValue, setReading, setTest, setTick, Tick } from './Reading'
import { CompanyStrip } from '../ui/Company'
import { FaultsButton } from './Faults'
import { twice } from '../ui/lazy'
import type { AcrossStart } from '../certs/AcrossSheet'
import { isAway } from '../model/away'
import { Heed, RidButton } from '../ui/Heed'
import { UndoRedo } from '../ui/Undo'

const AcrossSheet = lazy(() => twice(() => import('../certs/AcrossSheet')))

type View = NonNullable<ReturnType<typeof useUi>['testView']>

const setPointTest = (id: ID, fn: (t: PointTest) => void, key: string) =>
  useStore.getState().mutate((d) => {
    const pt = d.points.find((x) => x.id === id)
    if (pt) fn(pt.test)
  }, `pt${key}${id}`)
const setPointReading = (id: ID, key: ReadingKey, v: ReadingValue) => setPointTest(id, (t) => putReading(t, key, v), key)

const setLegTest = (id: ID, fn: (t: LegTest) => void, key: string) =>
  useStore.getState().mutate((d) => {
    const k = d.cables.find((x) => x.id === id)
    if (!k) return
    k.test ??= {}
    fn(k.test)
    // nothing left in it: nothing kept
    if (Object.values(k.test).every((v) => v === undefined || v === '')) delete k.test
  }, `lt${key}${id}`)

const figure = (v: ReadingValue) => (typeof v === 'number' ? v : undefined)

const VOLTS = [250, 500, 1000]

/** What the insulation was tested at. `mixed`: the circuits of a board are not all the same. */
export function Volts(props: { value: number | undefined; onChange: (v: number | undefined) => void; label: string; mixed?: boolean; className?: string }) {
  const ro = useStore(readOnly)
  if (ro) return <span className={`cell-ro ${props.value ? '' : 'none'}`}>{props.mixed ? 'mixed' : props.value ? `${props.value} V` : '—'}</span>
  return (
    <select className={props.className ?? 'cell'} aria-label={props.label} title={props.label} value={props.mixed ? 'mixed' : String(props.value ?? '')} onChange={(e) => props.onChange(Number(e.target.value) || undefined)}>
      {props.mixed && (
        <option value="mixed" disabled>
          Mixed
        </option>
      )}
      <option value="">—</option>
      {[...VOLTS, ...(props.value && !VOLTS.includes(props.value) ? [props.value] : [])].map((v) => (
        <option key={v} value={v}>
          {v} V
        </option>
      ))}
    </select>
  )
}

function Remark({ c }: { c: Circuit }) {
  const ro = useStore(readOnly)
  if (ro) return <span className="small">{c.test.remarks}</span>
  return <input className="cell words" aria-label={`Remarks on ${c.name}`} value={c.test.remarks ?? ''} placeholder="Remarks" onChange={(e) => setTest(c.id, (t) => (e.target.value ? void (t.remarks = e.target.value) : void delete t.remarks), 'rem')} />
}

/** The box, or the tick, for one test of a circuit. */
function StepBox({ r, step }: { r: CircuitResult; step: TestStep }) {
  const c = r.circuit
  const t = c.test
  const key = step.key
  if (key === 'polarity' || key === 'rcdButton' || key === 'afddButton') return <Tick label={step.label} value={t[key]} onChange={(v) => setTick(c.id, key, v)} />
  const kind = step.kind === 'tick' ? 'ohm' : step.kind
  const want = kind === 'ir' ? `≥ ${step.limit}` : key === 'zs' || kind === 'ms' ? `≤ ${kind === 'ms' ? step.limit : limitOhm(step.limit)}` : fmtOhm(step.expected)
  const title = key === 'zs' ? `${step.expected === undefined ? '' : `Expected about ${fmtOhm(step.expected)} Ω; `}limit ${limitOhm(step.limit)} Ω measured` : step.expected !== undefined ? `Expected about ${fmtOhm(step.expected)} Ω${key === 'r1r2' ? ' at the furthest point' : ''}` : undefined
  return (
    <>
      <Cell kind={kind} label={`${step.label}, ${c.name}`} value={t[key]} mark={t.marks?.[key]} placeholder={want} title={title} expected={step.carried} state={step.bad ? 'bad' : 'ok'} onChange={(v) => setReading(c.id, key, v)} />
      {step.carried && <ExpectedTag />}
      {((key === 'zs' && t.zsCalc) || (key === 'r1r2' && t.rrCalc)) && !step.carried && <span className="tiny calc-mark">worked out</span>}
    </>
  )
}

const unit = (s: TestStep) => (s.kind === 'ohm' ? ' Ω' : s.kind === 'ir' ? ' MΩ' : s.kind === 'ms' ? ' ms' : '')

/** What is common to the tests of one board: its Zdb, the insulation test voltage, and working out the Zs that are missing. */
function BoardTests({ b, cs, onGuide, onAcross }: { b: Board; cs: Circuit[]; onGuide: () => void; onAcross: () => void }) {
  const p = useProject()
  const res = calcAll(p)
  const { mutate, toast } = useStore.getState()
  const steps = cs.flatMap((c) => testSteps(res.get(c.id)!).filter((s) => !s.extra))
  const done = steps.filter((s) => s.done).length
  const volts = new Set(cs.map((c) => c.test.irVolts))
  // none yet, or one that was worked out from a Zdb that has changed since
  const want = cs.filter((c) => zsStale(p, c) || (c.test.zs === undefined && !c.test.marks?.zs && c.test.r1r2 !== undefined && !isOpen(c.test.r1r2)))
  const old = want.filter((c) => c.test.zs !== undefined).length
  const rings = cs.filter((c) => c.test.r1r2 === undefined && !c.test.marks?.r1r2 && c.test.r2only === undefined && calcR1R2(c) !== undefined)
  const zdb = measuredZdb(p, b)
  const carried = expectedCount(p, cs)
  return (
    <>
      <div className="row wrap">
        <span className="chip accent">DB</span>
        <h2 className="ellipsis">{b.name}</h2>
        <span className="small muted">
          {done} of {steps.length} done
        </span>
        <span className="grow" />
        <button className="btn primary" data-edit onClick={onGuide}>
          <ListChecks size={16} /> {done === 0 ? 'Start testing' : done < steps.length ? 'Carry on testing' : 'Go through the tests'}
        </button>
      </div>
      <div className="test-board">
        <label>
          <span>Zdb Ω</span>
          <Cell
            label={`Zdb measured at ${b.name}`}
            title="Measured at this board. Zs can be worked out from it."
            marks={false}
            value={b.zdb}
            placeholder={zdb === undefined ? 'measured' : fmtOhm(zdb)}
            onChange={(v) =>
              mutate((d) => {
                const x = d.boards.find((q) => q.id === b.id)
                if (!x) return
                x.zdb = figure(v)
                reworkZs(d, b.id)
              }, `bz${b.id}`)
            }
          />
        </label>
        <label>
          <span>Insulation tested at</span>
          <Volts
            label={`Insulation test voltage for every circuit on ${b.name}`}
            value={volts.size === 1 ? [...volts][0] : undefined}
            mixed={volts.size > 1}
            onChange={(v) =>
              mutate((d) => {
                for (const c of d.circuits) if (c.boardId === b.id) c.test.irVolts = v
              })
            }
          />
        </label>
        {rings.length > 0 && (
          <button
            className="btn sm"
            data-edit
            title="R1+R2 = (r1 + r2) ÷ 4, for every ring that has r1 and r2 and no R1+R2 yet"
            onClick={() => {
              mutate((d) => rings.forEach((c) => takeCalcR1R2(d, d.circuits.find((x) => x.id === c.id)!)))
              toast(`R1+R2 worked out for ${rings.length === 1 ? rings[0].name : `${rings.length} rings`}. ${rings.length === 1 ? 'It' : 'Each one'} says so in its remarks.`)
            }}
          >
            <Calculator size={15} /> R1+R2 from the ring{rings.length === 1 ? '' : 's'}
          </button>
        )}
        {want.length > 0 && (
          <button
            className="btn sm"
            data-edit
            title="Zs = Zdb + R1+R2, for every circuit that has R1+R2 and no Zs yet"
            onClick={() => {
              if (zdb === undefined) return toast('Type in the Zdb you measured at this board first')
              mutate((d) => want.forEach((c) => takeCalcZs(d, d.circuits.find((x) => x.id === c.id)!)))
              toast(`Zs worked out for ${want.length} circuit${want.length === 1 ? '' : 's'}. Each one says so in its remarks.`)
            }}
          >
            <Calculator size={15} /> Work out {want.length} {old === want.length ? 'Zs again' : old ? 'Zs' : 'missing Zs'}
          </button>
        )}
        <button className="btn sm" data-edit data-tour="across" onClick={onAcross} title="Expected figures to test results, test results to a certificate, or back the other way">
          <ArrowLeftRight size={15} /> Carry readings across
        </button>
      </div>
      <Carried n={carried} ids={cs.map((c) => c.id)} />
    </>
  )
}

/** Expected figures that are standing in for readings, and the one press that says they were measured. */
function Carried({ n, ids }: { n: number; ids: ID[] }) {
  const { mutate, toastUndo } = useStore.getState()
  if (!n) return null
  return (
    <div className="issue warn" style={{ alignItems: 'center' }}>
      <div className="grow">
        <b>
          {n} figure{n === 1 ? ' here is' : 's here are'} expected, not measured.
        </b>{' '}
        Type over {n === 1 ? 'it' : 'each'} with what you read.
      </div>
      <button
        className="btn sm"
        data-edit
        onClick={() => {
          mutate((d) => confirmCircuits(d, ids))
          toastUndo(`${n} figure${n === 1 ? '' : 's'} taken as measured`)
        }}
      >
        I measured {n === 1 ? 'it' : 'these'}
      </button>
    </div>
  )
}

function Schedule({ onAcross }: { onAcross: (s: AcrossStart) => void }) {
  const p = useProject()
  const res = calcAll(p)
  const phone = useIsPhone()
  const [open, setOpen] = useState<ID | null>(null)
  const { setUi, mutate } = useStore.getState()
  const guide = useUi().guideBoard
  const setGuide = (id?: ID) => setUi({ guideBoard: id })
  const na = <span className="faint">n/a</span>
  const volts = (c: Circuit) => <Volts label={`Insulation test voltage, ${c.name}`} value={c.test.irVolts} onChange={(v) => setTest(c.id, (t) => void (t.irVolts = v), 'irv')} />
  return (
    <div className="col gap16">
      {p.boards.map((b) => {
        const cs = p.circuits.filter((c) => c.boardId === b.id).sort((a, c) => a.way - c.way)
        if (!cs.length) return null
        const notes = cs.flatMap((c) => findings(p, res.get(c.id)!).map((f) => ({ c, f }))).filter(({ c, f }) => !isAway(p, findingKey(c.id, f), `t:${f.code}`))
        const steps = new Map(cs.map((c) => [c.id, testSteps(res.get(c.id)!)]))
        // a column for every test that any circuit here has, in the order they are done
        const all = [...steps.values()].flat()
        const head = (['r1', 'rn', 'r2', 'r1r2', 'r2only', 'irLL', 'irLE', 'polarity', 'zs', 'rcdMs', 'rcdButton', 'afddButton'] as const).flatMap((k) => all.find((x) => x.key === k) ?? [])
        return (
          <div key={b.id} className="col">
            <BoardTests b={b} cs={cs} onGuide={() => setGuide(b.id)} onAcross={() => onAcross({ circuit: p.boards.length > 1 ? b.id : undefined })} />
            {phone ? (
              <div className="col gap4">
                {cs.map((c) => {
                  const r = res.get(c.id)!
                  const isShown = open === c.id
                  const mine = steps.get(c.id)!
                  const total = mine.filter((x) => !x.extra)
                  const done = total.filter((x) => x.done).length
                  const bad = findings(p, r).some((f) => f.level === 'fail')
                  const zs = (c.test.zs === undefined && !c.test.marks?.zs) || zsStale(p, c) ? calcZs(p, c) : undefined
                  const rr = c.test.r1r2 === undefined && !c.test.marks?.r1r2 && c.test.r2only === undefined ? calcR1R2(c) : undefined
                  return (
                    <div key={c.id} className="card tight" style={{ borderLeft: `3px solid ${c.color}` }}>
                      <button className="row" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => setOpen(isShown ? null : c.id)} aria-expanded={isShown}>
                        {isShown ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        <b className="grow ellipsis">
                          {circuitRef(p, c)}. {c.name}
                        </b>
                        <span className={`chip ${bad ? 'bad' : done === total.length ? 'ok' : ''}`}>
                          {done}/{total.length}
                        </span>
                      </button>
                      {isShown && (
                        <>
                          <div className="grid c3" style={{ marginTop: 8, gap: 8 }}>
                            {mine.flatMap((x) => [
                              ...(x.key === 'irLL'
                                ? [
                                    <div key="v" className="field">
                                      <label>Tested at</label>
                                      {volts(c)}
                                    </div>,
                                  ]
                                : []),
                              <div key={x.key} className="field">
                                <label className="ellipsis">
                                  {x.label}
                                  {unit(x)}
                                </label>
                                <StepBox r={r} step={x} />
                              </div>,
                            ])}
                          </div>
                          <div className="field" style={{ marginTop: 8 }}>
                            <label>Remarks, for the certificate</label>
                            <Remark c={c} />
                          </div>
                          <div className="row wrap" style={{ marginTop: 8 }}>
                            {rr !== undefined && (
                              <button className="btn" data-edit onClick={() => mutate((d) => void takeCalcR1R2(d, d.circuits.find((x) => x.id === c.id)!))}>
                                <Calculator size={15} /> R1+R2 from (r1 + r2) ÷ 4: {fmtOhm(rr)} Ω
                              </button>
                            )}
                            {zs !== undefined && (
                              <button className="btn" data-edit onClick={() => mutate((d) => void takeCalcZs(d, d.circuits.find((x) => x.id === c.id)!))}>
                                <Calculator size={15} /> Zs from Zdb + R1+R2: {fmtOhm(zs)} Ω
                              </button>
                            )}
                            <button className="btn" onClick={() => setUi({ activeCircuitId: c.id, testView: 'points' })}>
                              Readings at every point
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
                <table className="tbl tests">
                  <thead>
                    <tr>
                      <th>Circuit</th>
                      {head.flatMap((h) => [
                        ...(h.key === 'irLL'
                          ? [
                              <th key="v" title="What the insulation was tested at">
                                IR at
                              </th>,
                            ]
                          : []),
                        <th key={h.key} className={h.kind === 'tick' ? '' : 'num'} title={h.label}>
                          {h.short}
                        </th>,
                      ])}
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cs.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <button className="row btn ghost sm" style={{ padding: '0 4px', maxWidth: 190 }} onClick={() => setUi({ activeCircuitId: c.id, testView: 'points' })} title={`${c.name}: the readings at every point`}>
                            <span className="swatch" style={{ background: c.color }} />
                            <span className="ellipsis">
                              {circuitRef(p, c)}. {c.name}
                            </span>
                          </button>
                        </td>
                        {head.flatMap((h) => {
                          const x = steps.get(c.id)!.find((q) => q.key === h.key)
                          return [
                            ...(h.key === 'irLL' ? [<td key="v">{volts(c)}</td>] : []),
                            <td key={h.key} className={h.kind === 'tick' ? '' : 'num'}>
                              {x ? <StepBox r={res.get(c.id)!} step={x} /> : na}
                            </td>,
                          ]
                        })}
                        <td>
                          <Remark c={c} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {notes.length > 0 && (
              <div className="col gap4">
                {notes.map(({ c, f }) => (
                  <Heed key={findingKey(c.id, f)} k={findingKey(c.id, f)} kind={`t:${f.code}`} level={f.level === 'pass' ? 'info' : f.level} title={`${circuitRef(p, c)}. ${c.name}`} text={f.text} lead={<span className="swatch" style={{ background: c.color, marginTop: 2 }} />}>
                    <b>{c.name}:</b> {f.text}
                  </Heed>
                ))}
              </div>
            )}
          </div>
        )
      })}
      <p className="tiny faint">
        Grey figures in empty boxes are what the cable lengths give, or the limit. They are a guide for finding faults, never a substitute for a reading. “Carry readings across” writes them in as a start, marked as expected until you have measured them, and takes readings to a certificate or brings them back from one. Type what the tester shows: OL and &gt;999 are understood, and N/A or LIM where a test does not apply or cannot be done. A Zs worked out from Zdb and R1+R2 says so in the remarks.
      </p>
      {p.boards.some((b) => b.id === guide) && <GuidedTest key={guide} boardId={guide!} onClose={() => setGuide(undefined)} />}
    </div>
  )
}

/** Said under expected figures where the length of the circuit has been typed in. */
const scaled = (r: CircuitResult) => (Math.abs(r.stretch - 1) > 0.005 ? ` This circuit has a length typed in, so the lengths along it are taken as ${r.stretch > 1 ? 'longer' : 'shorter'} than drawn to match (× ${r.stretch.toFixed(2)}).` : '')

function CircuitPicker({ value, onChange }: { value: ID | undefined; onChange: (id: ID) => void }) {
  return (
    <select className="input" style={{ maxWidth: 340 }} value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label="Circuit" data-free>
      <CircuitOptions />
    </select>
  )
}

function showInModel(c: Circuit, cableIds: ID[], pointId?: ID, walk?: boolean) {
  const st = useStore.getState()
  if (pointId) st.goTo({ t: 'point', id: pointId }, walk)
  st.jump({ tab: 'model', solo: c.id, activeCircuitId: c.id, highlightCables: cableIds, layers: { ...st.ui.layers, cables: true } })
}

function Points({ circuitId, onAcross }: { circuitId: ID; onAcross: (s: AcrossStart) => void }) {
  const p = useProject()
  const phone = useIsPhone()
  const r = calcAll(p).get(circuitId)
  const data = useMemo(() => (r ? { ...orderedNodes(r.graph), exp: expectations(p, r) } : null), [p, r])
  if (!r || !data) return null
  const c = r.circuit
  const fault = locateFault(p, r)
  const faultGone = isAway(p, `f:${c.id}`, `f:${fault.kind}`, fault.kind !== 'open')
  const ring = c.kind === 'ring'
  const rows = data.order.map((o) => ({ o, ref: r.graph.refs[o.node] })).filter((x) => x.ref.t === 'p')
  const box = (pt: Point, e: PointExpectation, key: 'r1r2' | 'zs' | 'ringLN' | 'ringLE') => {
    const v = pt.test[key]
    const exp = e[key]
    const bad = key === 'zs' ? judgeZs(r, v)?.level === 'fail' : isOpen(v) || (e.connected && exp !== undefined && over(r, v, exp))
    const carried = isExpected(pt.test, key)
    return (
      <>
        <Cell label={`${{ r1r2: 'R1+R2', zs: 'Zs', ringLN: 'Ring L–N', ringLE: 'Ring L–cpc' }[key]} at ${pt.label || pointKind(pt.kind).label}`} value={v} mark={pt.test.marks?.[key]} expected={carried} placeholder={key === 'ringLN' || key === 'ringLE' ? fmtOhm(exp) : undefined} state={bad ? 'bad' : 'ok'} onChange={(x) => setPointReading(pt.id, key, x)} />
        {carried && <ExpectedTag />}
      </>
    )
  }
  return (
    <div className="col gap12">
      <div className="row wrap" data-edit>
        <button className="btn sm" onClick={() => onAcross({ circuit: c.id })}>
          <ArrowLeftRight size={15} /> Expected to measured
        </button>
        <button className="btn sm" onClick={() => onAcross({ from: { t: 'points' }, to: { t: 'tests' }, circuit: c.id })}>
          <ArrowLeftRight size={15} /> Highest here to the schedule
        </button>
      </div>
      <Carried n={expectedCount(p, [c])} ids={[c.id]} />
      <div className={`issue ${fault.kind === 'ok' || fault.kind === 'nodata' || faultGone ? 'info' : 'fail'}`} style={{ alignItems: 'center' }}>
        <SearchCheck size={18} style={{ flex: '0 0 auto' }} />
        <div className="grow">
          <b>Fault finder: </b>
          {faultGone ? 'what it found here has been put away.' : fault.text}
        </div>
        {fault.cableIds.length > 0 && !faultGone && (
          <>
            <button className="btn sm" onClick={() => showInModel(c, fault.cableIds, fault.pointIds[0])}>
              <Eye size={14} /> Show
            </button>
            <button className="btn sm" onClick={() => showInModel(c, fault.cableIds, fault.pointIds[0], true)}>
              <Footprints size={14} /> Walk
            </button>
          </>
        )}
        {fault.kind !== 'ok' && fault.kind !== 'nodata' && !faultGone && <RidButton k={`f:${c.id}`} kind={`f:${fault.kind}`} title={`${circuitRef(p, c)}. ${c.name}`} text={fault.text} measured={fault.kind !== 'open'} />}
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
                <div className="grid c2" style={{ gap: 8 }}>
                  <div className="field">
                    <label>R1+R2 · expect {e.connected ? fmtOhm(e.r1r2) : '—'}</label>
                    {box(pt, e, 'r1r2')}
                  </div>
                  <div className="field">
                    <label>Zs · expect {e.connected ? fmtOhm(e.zs) : '—'}</label>
                    {box(pt, e, 'zs')}
                  </div>
                  {ring && (
                    <>
                      <div className="field">
                        <label>Ring L–N · expect {fmtOhm(e.ringLN)}</label>
                        {box(pt, e, 'ringLN')}
                      </div>
                      <div className="field">
                        <label>Ring L–cpc · expect {fmtOhm(e.ringLE)}</label>
                        {box(pt, e, 'ringLE')}
                      </div>
                    </>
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
                {ring && (
                  <>
                    <th className="num" title="Line and neutral of opposite legs joined at the board, read at each socket">
                      Ring L–N
                    </th>
                    <th className="num" title="Line and cpc of opposite legs joined at the board, read at each socket">
                      Ring L–cpc
                    </th>
                  </>
                )}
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
                    <td className="num">{box(pt, e, 'r1r2')}</td>
                    <td className="num">{e.connected ? fmtOhm(e.zs) : '—'}</td>
                    <td className="num">{box(pt, e, 'zs')}</td>
                    {ring && (
                      <>
                        <td className="num">{box(pt, e, 'ringLN')}</td>
                        <td className="num">{box(pt, e, 'ringLE')}</td>
                      </>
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
        Record R1+R2 at each point as you test. The fault finder compares the readings along the run with the cable lengths in the model and points to the stretch where they first part company. Zs limit for this circuit: {limitOhm(r.zsMaxMeasured)} Ω measured.{scaled(r)}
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
  const [taken, setTaken] = useState<{ of: string; v: number }>()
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
  // a reading is of one conductor between two places: with any of them changed it is another reading
  const of = `${nodeKey(na)}|${nodeKey(nb)}|${cond}`
  const meas = taken?.of === of ? taken.v : undefined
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
                  <ReadingInput key={of} label={`Your reading, ${LABEL[cond].toLowerCase()}`} value={meas} dp={3} marks={false} onChange={(v) => setTaken(typeof v === 'number' ? { of, v } : undefined)} />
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
            {meas !== undefined &&
              (isOpen(meas) ? (
                <div className="issue fail">
                  Open circuit: there is a break on the {x.edges.length} cable leg{x.edges.length === 1 ? '' : 's'} between these two points, or a conductor out of its terminal. Halve the run and test again to close in on it.
                </div>
              ) : over(r, meas, expected) ? (
                <div className="issue fail">
                  {(meas - expected).toFixed(2)} Ω higher than the {fmtOhm(expected, 3)} Ω expected. The extra resistance is somewhere on the {x.edges.length} cable leg{x.edges.length === 1 ? '' : 's'} between these two points — halve the run and test again to close in on it.
                </div>
              ) : r.loose ? (
                <div className="issue info">Written against {fmtOhm(expected, 3)} Ω from the drawing, which is not to scale.</div>
              ) : low(meas, expected) ? (
                <div className="issue warn">Lower than expected — the actual route is shorter than it was drawn, or there is a parallel path (an interconnection or a bridged ring).</div>
              ) : (
                <div className="issue info">Agrees with the {fmtOhm(expected, 3)} Ω expected for this run.</div>
              ))}
            <div className="tiny faint">
              Readings at 20 °C for {c.csa}/{c.cpc} mm² conductors ({r.r1m.toFixed(2)} and {r.r2m.toFixed(2)} mΩ/m). Null your test leads first.{scaled(r)}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const ROUTE_WORDS: Record<string, string> = { ceiling: 'above the ceiling', floor: 'under the floor', wall: 'in the wall', direct: 'straight across' }

/** What a leg is, in a few words: its cores where it is more than a supply, or where it is run. */
const legWords = (p: Project, k: Cable): string => ((k.role && k.role !== 'feed') || k.uses ? coreLetters(p, k) : k.outside ? 'out of doors' : k.route !== 'auto' ? ROUTE_WORDS[k.route] ?? '' : k.manual ? 'drawn by hand' : '')

/** Every cable of the circuit, one by one: what each should read on its own, and what it does. */
function Legs({ circuitId }: { circuitId: ID }) {
  const p = useProject()
  const phone = useIsPhone()
  const ro = useStore(readOnly)
  const r = calcAll(p).get(circuitId)
  const rows = useMemo(() => (r ? legRows(p, r) : []), [p, r])
  const [what, setWhat] = useState<ID>()
  if (!r) return null
  const c = r.circuit
  if (!rows.length) return <div className="muted small">This circuit has no cables yet. Wire its points on the plan and every leg is listed here.</div>
  const broken = what ? ifBroken(p, r, what) : []
  const STATUS = { none: null, ok: <span className="chip ok">agrees</span>, high: <span className="chip bad">high</span>, open: <span className="chip bad">open</span>, 'low-ir': <span className="chip bad">low IR</span> }
  const cells = (row: (typeof rows)[number]) => {
    const k = row.cable
    const t = k.test ?? {}
    return {
      loop: (
        <Cell
          label="Line and cpc together"
          marks={false}
          value={k.measured}
          placeholder={fmtOhm(row.r1r2)}
          title={`Line and cpc together, end to end — expect about ${fmtOhm(row.r1r2)} Ω`}
          state={over(r, k.measured, row.r1r2) ? 'bad' : 'ok'}
          onChange={(v) =>
            useStore.getState().mutate((d) => {
              const x = d.cables.find((q) => q.id === k.id)
              if (x) x.measured = figure(v)
            }, `lm${k.id}`)
          }
        />
      ),
      r1: <Cell label="Line, end to end" marks={false} value={t.r1} placeholder={fmtOhm(row.r1)} title={`Line, end to end — expect about ${fmtOhm(row.r1)} Ω`} state={over(r, t.r1, row.r1) ? 'bad' : 'ok'} onChange={(v) => setLegTest(k.id, (x) => void (x.r1 = figure(v)), 'a')} />,
      rn: <Cell label="Neutral, end to end" marks={false} value={t.rn} placeholder={fmtOhm(row.rn)} title={`Neutral, end to end — expect about ${fmtOhm(row.rn)} Ω`} state={over(r, t.rn, row.rn) ? 'bad' : 'ok'} onChange={(v) => setLegTest(k.id, (x) => void (x.rn = figure(v)), 'n')} />,
      r2: <Cell label="cpc, end to end" marks={false} value={t.r2} placeholder={fmtOhm(row.r2)} title={`cpc, end to end — expect about ${fmtOhm(row.r2)} Ω`} state={over(r, t.r2, row.r2) ? 'bad' : 'ok'} onChange={(v) => setLegTest(k.id, (x) => void (x.r2 = figure(v)), 'c')} />,
      ir: <Cell kind="ir" label="Insulation resistance of this leg" marks={false} value={t.ir} placeholder="≥ 1" title="Insulation resistance of this leg, MΩ" state={t.ir !== undefined && t.ir < IR_MIN_MOHM ? 'bad' : 'ok'} onChange={(v) => setLegTest(k.id, (x) => void (x.ir = figure(v)), 'i')} />,
    }
  }
  const acts = (row: (typeof rows)[number]) => (
    <>
      <button className={`icon-btn sm ${what === row.cable.id ? 'on' : ''}`} title="What would be read if this leg were broken?" aria-label="What if this leg were broken" onClick={() => setWhat(what === row.cable.id ? undefined : row.cable.id)}>
        <Unplug size={15} />
      </button>
      <button className="icon-btn sm" title="Show this leg on the plan" aria-label="Show this leg on the plan" onClick={() => showInModel(c, [row.cable.id], row.to.t === 'p' ? row.to.id : row.from.t === 'p' ? row.from.id : undefined)}>
        <Eye size={15} />
      </button>
      <button className="icon-btn sm" title="Walk to this leg" aria-label="Walk to this leg" onClick={() => showInModel(c, [row.cable.id], row.to.t === 'p' ? row.to.id : row.from.t === 'p' ? row.from.id : undefined, true)}>
        <Footprints size={15} />
      </button>
    </>
  )
  const whatIf = (row: (typeof rows)[number]) =>
    what === row.cable.id && (
      <div className="issue info" style={{ alignItems: 'flex-start' }}>
        <Unplug size={16} style={{ flex: '0 0 auto', marginTop: 2 }} />
        <div className="grow">
          <b>If this leg were broken: </b>
          {broken.length === 0 ? (
            'nothing on the circuit would read any differently — it is not the only way to anything.'
          ) : (
            <>
              {broken.filter((x) => !isFinite(x.after)).length > 0 && (
                <span>
                  {broken
                    .filter((x) => !isFinite(x.after))
                    .map((x) => x.name)
                    .join(', ')}{' '}
                  would be dead.{' '}
                </span>
              )}
              {broken
                .filter((x) => isFinite(x.after))
                .map((x) => (
                  <span key={nodeKey(x.ref)}>
                    {x.name} would read {fmtOhm(x.after)} Ω instead of {fmtOhm(x.before)} Ω.{' '}
                  </span>
                ))}
            </>
          )}
        </div>
      </div>
    )
  return (
    <div className="col gap12">
      {phone ? (
        <div className="col gap4">
          {rows.map((row) => {
            const x = cells(row)
            return (
              <div key={row.cable.id} className="card tight col gap4" style={{ marginLeft: Math.min(row.depth, 2) * 10, borderColor: row.status === 'high' || row.status === 'open' || row.status === 'low-ir' ? 'var(--bad)' : undefined }}>
                <div className="row">
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="bold ellipsis">
                      {nodeName(p, row.from)} → {nodeName(p, row.to)}
                    </div>
                    <div className="tiny muted ellipsis">{[`${row.length.toFixed(1)} m`, legWords(p, row.cable), row.closing ? 'closes the loop' : ''].filter(Boolean).join(' · ')}</div>
                  </div>
                  {STATUS[row.status]}
                  {acts(row)}
                </div>
                <div className="grid c3" style={{ gap: 8 }}>
                  <div className="field">
                    <label>L–cpc Ω</label>
                    {x.loop}
                  </div>
                  <div className="field">
                    <label>Line Ω</label>
                    {x.r1}
                  </div>
                  <div className="field">
                    <label>Neutral Ω</label>
                    {x.rn}
                  </div>
                  <div className="field">
                    <label>cpc Ω</label>
                    {x.r2}
                  </div>
                  <div className="field">
                    <label>IR MΩ</label>
                    {x.ir}
                  </div>
                </div>
                {whatIf(row)}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Leg (in wiring order)</th>
                <th className="num">Length</th>
                <th className="num" title="Line and cpc together, end to end">
                  L–cpc Ω
                </th>
                <th className="num">Line Ω</th>
                <th className="num">Neutral Ω</th>
                <th className="num">cpc Ω</th>
                <th className="num" title="Insulation resistance">
                  IR MΩ
                </th>
                <th />
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const x = cells(row)
                return [
                  <tr key={row.cable.id} style={row.status === 'high' || row.status === 'open' || row.status === 'low-ir' ? { background: 'var(--bad-soft)' } : undefined}>
                    <td>
                      <span className="row" style={{ paddingLeft: row.depth * 12 }}>
                        <span className="swatch" style={{ background: c.color }} />
                        <span>
                          <span className="bold">
                            {nodeName(p, row.from)} → {nodeName(p, row.to)}
                          </span>
                          <span className="tiny muted">{[' ', legWords(p, row.cable), row.closing ? 'closes the loop' : ''].filter(Boolean).join(' · ')}</span>
                        </span>
                      </span>
                    </td>
                    <td className="num">{row.length.toFixed(1)} m</td>
                    <td className="num">{x.loop}</td>
                    <td className="num">{x.r1}</td>
                    <td className="num">{x.rn}</td>
                    <td className="num">{x.r2}</td>
                    <td className="num">{x.ir}</td>
                    <td>{STATUS[row.status]}</td>
                    <td>
                      <span className="row" style={{ gap: 2 }}>
                        {acts(row)}
                      </span>
                    </td>
                  </tr>,
                  what === row.cable.id && (
                    <tr key={`${row.cable.id}:w`}>
                      <td colSpan={9} style={{ whiteSpace: 'normal' }}>
                        {whatIf(row)}
                      </td>
                    </tr>
                  ),
                ]
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="tiny faint">
        {ro ? 'Grey figures are what each leg should read for its length' : 'Grey figures in empty boxes are what each leg should read for its length'} in {c.csa}/{c.cpc} mm² ({r.r1m.toFixed(2)} and {r.r2m.toFixed(2)} mΩ/m at 20 °C). Disconnect a leg at both ends to read it on its own. The plug button shows what the rest of the circuit would read if that leg were broken — compare it with what you are getting.{scaled(r)}
      </p>
    </div>
  )
}

export function TestTab() {
  const p = useProject()
  const ui = useUi()
  const phone = useIsPhone()
  const ro = useStore(readOnly)
  const { setUi } = useStore.getState()
  const view: View = ui.testView ?? 'schedule'
  const setView = (v: View) => setUi({ testView: v })
  const cid = p.circuits.some((c) => c.id === ui.activeCircuitId) ? ui.activeCircuitId! : p.circuits[0]?.id
  const [across, setAcross] = useState<AcrossStart>()
  const none = p.circuits.length === 0
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis desk-only">{ro ? 'Readings and faults' : 'Test and fault-find'}</div>
        <span className="grow desk-only" />
        <Seg<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'schedule', label: 'Schedule' },
            { value: 'points', label: phone ? 'Points' : 'Every point' },
            { value: 'legs', label: phone ? 'Legs' : 'Every leg' },
            { value: 'p2p', label: phone ? 'A to B' : 'Point to point' },
          ]}
        />
        <span className="grow" />
        <UndoRedo />
        <FaultsButton />
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          <CompanyStrip phone />
          {none ? (
            <div className="card">
              <Empty icon={<Activity size={26} />} title="Nothing to test yet" text="Add circuits and wire some points. Expected R1+R2 and Zs then appear for every point, ready to compare with your readings." />
            </div>
          ) : view === 'schedule' ? (
            <Schedule onAcross={setAcross} />
          ) : (
            <>
              <div className="row wrap">
                <span className="swatch" style={{ background: p.circuits.find((c) => c.id === cid)?.color }} />
                <CircuitPicker value={cid} onChange={(id) => setUi({ activeCircuitId: id })} />
              </div>
              {cid && (view === 'points' ? <Points circuitId={cid} onAcross={setAcross} /> : view === 'legs' ? <Legs key={cid} circuitId={cid} /> : <P2P key={cid} circuitId={cid} />)}
            </>
          )}
        </div>
      </div>
      {across && (
        <Suspense>
          <AcrossSheet start={across} onClose={() => setAcross(undefined)} />
        </Suspense>
      )}
    </>
  )
}
