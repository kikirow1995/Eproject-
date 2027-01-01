import { Activity, ArrowLeftRight, ArrowUpToLine, Calculator, Check, ChevronDown, ChevronRight, CircuitBoard, Eye, FileText, Footprints, ListChecks, Network, Plus, SearchCheck, Unplug } from 'lucide-react'
import { lazy, memo, Suspense, useMemo, useState } from 'react'
import type { AcrossStart } from '../certs/AcrossSheet'
import { uncertified } from '../certs/covers'
import { IR_MIN_MOHM, isOpen, low } from '../elec/bs7671'
import { calcAll, locateFault, measuredZdb, pointToPoint, type CircuitResult, type PointExpectation } from '../elec/calc'
import { orderedNodes } from '../elec/network'
import { AT_POINT, calcR1R2, calcZs, confirmCircuits, expectations, expectedCount, findingKey, findings, fromPoints, ifBroken, isExpected, legRows, over, pointBad, putReading, recordReading, reworkZs, takeCalcR1R2, takeCalcZs, takeFromPoints, testSteps, zsStale, type AtPoint, type FromPoints, type TestStep } from '../elec/readings'
import { nodeKey, nodeName } from '../elec/routes'
import { isAway } from '../model/away'
import { pointKind } from '../model/catalog'
import { ROUTE_NAME } from '../model/legs'
import { coreLetters } from '../model/lighting'
import { circuitRef } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Board, Cable, Circuit, ID, LegTest, NodeRef, Point, PointTest, Project, ReadingKey } from '../model/types'
import { ItemIcon } from '../plan/symbols'
import { CompanyStrip } from '../ui/Company'
import { FineButton, Heed, RidButton, useAnswered } from '../ui/Heed'
import { checkedSaid } from './answer'
import { Empty, fmtOhm, Seg, useIsPhone, useScreen } from '../ui/kit'
import { twice } from '../ui/lazy'
import { UndoRedo } from '../ui/Undo'
import { BoardSheet } from './BoardEditor'
import { CircuitOptions, roomNameOf } from './Diagram'
import { FaultsButton } from './FaultsButton'
import { GuidedTest } from './GuidedTest'
import { NewCircuitModal } from './NewCircuit'
import { certFor, toCertificate } from './onCert'
import { placeOn, showCircuit, wireOn } from './onPlan'
import { Cell, ExpectedTag, limitOhm, ReadingInput, type ReadingValue, setReading, setTest, setTick, Tick } from './Reading'
import './circuits.css'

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

/** How a figure is shown: in green, or in red where it is out, for whoever is doing the job. A customer has the readings as they are, and not what the app makes of them. */
const shown = (bad: boolean | undefined) => (useStore.getState().project?.shared ? '' : bad ? 'bad' : 'ok')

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
      <Cell kind={kind} label={`${step.label}, ${c.name}`} value={t[key]} mark={t.marks?.[key]} placeholder={want} title={title} expected={step.carried} state={shown(step.bad)} onChange={(v) => setReading(c.id, key, v)} />
      {step.carried && <ExpectedTag />}
      {((key === 'zs' && t.zsCalc) || (key === 'r1r2' && t.rrCalc)) && !step.carried && <span className="tiny calc-mark">worked out</span>}
    </>
  )
}

const unit = (s: TestStep) => (s.kind === 'ohm' ? ' Ω' : s.kind === 'ir' ? ' MΩ' : s.kind === 'ms' ? ' ms' : '')

/** Put what was read at the points of these circuits in their own boxes, as one thing to undo. */
function takeUp(list: readonly { c: Circuit; got: FromPoints }[], said: string) {
  const { mutate, toastUndo } = useStore.getState()
  mutate((d) => list.forEach(({ c, got }) => takeFromPoints(d, c.id, got)))
  toastUndo(said)
}

/** Where a reading was taken: the item, and the room it is in. */
function pointWords(p: Project, id: ID): string {
  const pt = p.points.find((x) => x.id === id)
  if (!pt) return ''
  const [name, room] = [pt.label || pointKind(pt.kind).label, roomNameOf(p, pt)]
  return room && !name.toLowerCase().includes(room.toLowerCase()) ? `${name}, ${room}` : name
}

/** What can go in a circuit's boxes in one press: what was read at its points, or what follows from the readings there are already. */
function offers(p: Project, c: Circuit): { key: 'r1r2' | 'zs' | 'polarity'; short: string; words: string; take: () => void }[] {
  const { mutate } = useStore.getState()
  const got = fromPoints(p, c)
  const out: ReturnType<typeof offers> = []
  for (const [key, name, calc] of [['r1r2', 'R1+R2', calcR1R2(c)], ['zs', 'Zs', calcZs(p, c)]] as const) {
    const high = got[key]
    const free = c.test[key] === undefined && !c.test.marks?.[key]
    if (high) {
      const v = fmtOhm(high.v)
      out.push({ key, short: `Use ${v}`, words: `${name} ${v} Ω, the highest at the points: ${pointWords(p, high.at)}`, take: () => takeUp([{ c, got: { [key]: high } }], `${name} ${v} Ω, from ${pointWords(p, high.at)}`) })
    } else if (calc !== undefined && (key === 'r1r2' ? free && c.test.r2only === undefined : free || zsStale(p, c)))
      out.push({
        key,
        short: '',
        words: `${name} from ${key === 'r1r2' ? '(r1 + r2) ÷ 4' : 'Zdb + R1+R2'}: ${fmtOhm(calc)} Ω`,
        take: () =>
          mutate((d) => {
            const x = d.circuits.find((q) => q.id === c.id)
            if (x) (key === 'r1r2' ? takeCalcR1R2 : takeCalcZs)(d, x)
          }),
      })
  }
  if (got.polarity) out.push({ key: 'polarity', short: '', words: 'Polarity confirmed: it is right at every point', take: () => takeUp([{ c, got: { polarity: true } }], `Polarity ticked for ${c.name}`) })
  return out
}

/** What is common to the tests of one board: its Zdb, the insulation test voltage, and what can be filled in from what is there. `done`: every board is, so the certificate is next. */
function BoardTests({ b, cs, done: allDone, onGuide, onAcross, onOpen }: { b: Board; cs: Circuit[]; done: boolean; onGuide: () => void; onAcross: () => void; onOpen: () => void }) {
  const p = useProject()
  const phone = useIsPhone()
  const res = calcAll(p)
  const { mutate, toast, toastUndo } = useStore.getState()
  const steps = cs.flatMap((c) => testSteps(res.get(c.id)!).filter((s) => !s.extra))
  const done = steps.filter((s) => s.done).length
  const volts = new Set(cs.map((c) => c.test.irVolts))
  const read = cs.map((c) => ({ c, got: fromPoints(p, c) })).filter((x) => Object.keys(x.got).length)
  const n = read.reduce((sum, x) => sum + Object.keys(x.got).length, 0)
  const has = (c: Circuit, key: 'r1r2' | 'zs') => read.some((x) => x.c === c && x.got[key])
  // none yet, or one that was worked out from a Zdb that has changed since
  const want = cs.filter((c) => !has(c, 'zs') && (zsStale(p, c) || (c.test.zs === undefined && !c.test.marks?.zs && c.test.r1r2 !== undefined && !isOpen(c.test.r1r2))))
  const old = want.filter((c) => c.test.zs !== undefined).length
  const rings = cs.filter((c) => !has(c, 'r1r2') && c.test.r1r2 === undefined && !c.test.marks?.r1r2 && c.test.r2only === undefined && calcR1R2(c) !== undefined)
  const zdb = measuredZdb(p, b)
  const carried = expectedCount(p, cs)
  // with only the one, and a button for it under its own box, there is no need of another here
  const all = n > 1 || (n === 1 && (phone || !!read[0].got.polarity))
  return (
    <>
      <div className="board-head">
        <button type="button" className="board-name" onClick={onOpen} title="The board itself: what is in it, and what is read at it">
          <h2 className="ellipsis">{b.name}</h2>
          <ChevronRight size={18} />
        </button>
        <span className="small muted board-facts">
          {done} of {steps.length} done
        </span>
        {allDone && (
          <button className="btn primary" data-edit onClick={() => toCertificate(cs.map((c) => c.id))}>
            <FileText size={16} /> Fill in the certificate
          </button>
        )}
        {done < steps.length && (
          <button className="btn primary" data-edit onClick={onGuide}>
            <ListChecks size={16} /> {done === 0 ? 'Start testing' : 'Carry on testing'}
          </button>
        )}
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
        {all && (
          <button className="btn sm" data-edit title="The highest R1+R2 and Zs read at the points of each circuit, and polarity where it is right at every one of them. Only into boxes that are empty." onClick={() => takeUp(read, `${n} ${n === 1 ? 'reading' : 'readings'} taken from the points`)}>
            <ArrowUpToLine size={15} /> Take {n} from the points
          </button>
        )}
        {rings.length > 0 && (
          <button
            className="btn sm"
            data-edit
            title="R1+R2 = (r1 + r2) ÷ 4, for every ring that has r1 and r2 and no R1+R2 yet"
            onClick={() => {
              mutate((d) => rings.forEach((c) => takeCalcR1R2(d, d.circuits.find((x) => x.id === c.id)!)))
              toastUndo(`R1+R2 worked out for ${rings.length === 1 ? rings[0].name : `${rings.length} rings`}. ${rings.length === 1 ? 'It' : 'Each one'} says so in its remarks.`)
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
              toastUndo(`Zs worked out for ${want.length} circuit${want.length === 1 ? '' : 's'}. Each one says so in its remarks.`)
            }}
          >
            <Calculator size={15} /> Work out {want.length} {old === want.length ? 'Zs again' : old ? 'Zs' : 'missing Zs'}
          </button>
        )}
        {done === steps.length && (
          <button className="btn sm" data-edit onClick={onGuide}>
            <ListChecks size={15} /> Go through the tests
          </button>
        )}
        <button className="btn sm" data-edit data-tour="across" onClick={onAcross} title="Expected figures to test results, test results to a certificate, or back the other way">
          <ArrowLeftRight size={15} /> {phone ? 'Carry across' : 'Carry readings across'}
        </button>
      </div>
      <Carried n={carried} ids={cs.map((c) => c.id)} />
    </>
  )
}

/** Expected figures that are standing in for readings, and the one press that says they were measured. A customer has nothing to type over them, and each one says beside it that it is expected. */
function Carried({ n, ids }: { n: number; ids: ID[] }) {
  const { mutate, toastUndo, project } = useStore.getState()
  if (!n || project?.shared) return null
  return (
    <div className="issue warn lead-on">
      <div className="lead-say">
        <b>
          {n} figure{n === 1 ? ' here is' : 's here are'} expected, not measured.
        </b>{' '}
        Type over {n === 1 ? 'it' : 'each'} with what you read.
      </div>
      <div className="lead-btns" data-edit>
        <button
          className="btn sm"
          onClick={() => {
            mutate((d) => confirmCircuits(d, ids))
            toastUndo(`${n} figure${n === 1 ? '' : 's'} taken as measured`)
          }}
        >
          I measured {n === 1 ? 'it' : 'these'}
        </button>
      </div>
    </div>
  )
}

/** The columns there can be, in the order the tests are done. */
const COLUMNS = ['r1', 'rn', 'r2', 'r1r2', 'r2only', 'irLL', 'irLE', 'polarity', 'zs', 'rcdMs', 'rcdButton', 'afddButton'] as const
const toPoints = (id: ID) => useStore.getState().setUi({ activeCircuitId: id, testView: 'points' })
const IrVolts = ({ c }: { c: Circuit }) => <Volts label={`Insulation test voltage, ${c.name}`} value={c.test.irVolts} onChange={(v) => setTest(c.id, (t) => void (t.irVolts = v), 'irv')} />

/**
 * One circuit across the schedule. A circuit keeps its result for as long as nothing it goes by has changed, so a figure typed
 * on one of them draws that line again and no other. `cols`: the tests there are columns for, with commas between.
 */
const Line = memo(function Line({ r, no, cols }: { r: CircuitResult; no: string; cols: string }) {
  const p = useStore.getState().project!
  const c = r.circuit
  const steps = testSteps(r)
  const can = offers(p, c)
  return (
    <tr className={can.some((o) => o.short) ? 'with-up' : undefined}>
      <td>
        <button className="row btn ghost sm" style={{ padding: '0 4px', maxWidth: 190 }} onClick={() => toPoints(c.id)} title={`${c.name}: the readings at every point`}>
          <span className="swatch" style={{ background: c.color }} />
          <span className="ellipsis">
            {no}. {c.name}
          </span>
        </button>
      </td>
      {cols.split(',').flatMap((key) => {
        const x = steps.find((q) => q.key === key)
        const up = can.find((o) => o.key === key && o.short)
        return [
          ...(key === 'irLL'
            ? [
                <td key="v">
                  <IrVolts c={c} />
                </td>,
              ]
            : []),
          <td key={key} className={key === 'polarity' || key.endsWith('Button') ? '' : 'num'}>
            {x ? <StepBox r={r} step={x} /> : <span className="faint">n/a</span>}
            {up && (
              <button className="btn ghost take-up" data-edit title={up.words} onClick={up.take}>
                {up.short}
              </button>
            )}
          </td>,
        ]
      })}
      <td>
        <Remark c={c} />
      </td>
    </tr>
  )
})

/** The same on a phone: a card for each circuit, that opens on its boxes. */
const Card = memo(function Card({ r, no, open, onOpen }: { r: CircuitResult; no: string; open: boolean; onOpen: (id: ID | null) => void }) {
  const p = useStore.getState().project!
  const c = r.circuit
  const steps = testSteps(r)
  const total = steps.filter((x) => !x.extra)
  const done = total.filter((x) => x.done).length
  const bad = !p.shared && findings(p, r).some((f) => f.level === 'fail')
  return (
    <div className="card tight" style={{ borderLeft: `3px solid ${c.color}` }}>
      <button className="row" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => onOpen(open ? null : c.id)} aria-expanded={open}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <b className="grow ellipsis">
          {no}. {c.name}
        </b>
        <span className={`chip ${bad ? 'bad' : done === total.length ? 'ok' : ''}`}>
          {done}/{total.length}
        </span>
      </button>
      {open && (
        <>
          <div className="readings" style={{ marginTop: 8 }}>
            {steps.flatMap((x) => [
              ...(x.key === 'irLL'
                ? [
                    <div key="v" className="field">
                      <label>Tested at</label>
                      <IrVolts c={c} />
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
          <div className="col gap6" style={{ marginTop: 8 }}>
            {offers(p, c).map((o) => (
              <button key={o.key} className="btn offer" data-edit onClick={o.take}>
                {o.short || o.key === 'polarity' ? <ArrowUpToLine size={15} /> : <Calculator size={15} />} <span>{o.words}</span>
              </button>
            ))}
            <button className="btn" onClick={() => toPoints(c.id)}>
              Readings at every point
            </button>
          </div>
        </>
      )}
    </div>
  )
})

function Schedule({ onAcross }: { onAcross: (s: AcrossStart) => void }) {
  const p = useProject()
  const res = calcAll(p)
  const phone = useIsPhone()
  const [open, setOpen] = useState<ID | null>(null)
  const [board, setBoard] = useState<ID>()
  const { setUi } = useStore.getState()
  const guide = useUi().guideBoard
  const setGuide = (id?: ID) => setUi({ guideBoard: id })
  const tested = p.boards.map((b) => ({ b, cs: p.circuits.filter((c) => c.boardId === b.id).sort((a, c) => a.way - c.way) })).filter((x) => x.cs.length)
  // everything is written down, and there is a certificate to be filled in with it
  const ids = p.circuits.map((c) => c.id)
  const done = p.circuits.every((c) => testSteps(res.get(c.id)!).every((s) => s.done || s.extra)) && (!!certFor(p, ids) || uncertified(p).length > 0)
  return (
    <div className="col gap16">
      {tested.map(({ b, cs }, at) => {
        const notes = cs.flatMap((c) => findings(p, res.get(c.id)!).map((f) => ({ c, f }))).filter(({ c, f }) => !isAway(p, findingKey(c.id, f), `t:${f.code}`))
        // a column for every test that any circuit here has
        const all = cs.flatMap((c) => testSteps(res.get(c.id)!))
        const head = COLUMNS.flatMap((k) => all.find((x) => x.key === k) ?? [])
        const cols = head.map((h) => h.key).join(',')
        return (
          <div key={b.id} className="col">
            <BoardTests b={b} cs={cs} done={done && at === 0} onGuide={() => setGuide(b.id)} onAcross={() => onAcross({ circuit: p.boards.length > 1 ? b.id : undefined })} onOpen={() => setBoard(b.id)} />
            {phone ? (
              <div className="col gap4">
                {cs.map((c) => (
                  <Card key={c.id} r={res.get(c.id)!} no={circuitRef(p, c)} open={open === c.id} onOpen={setOpen} />
                ))}
              </div>
            ) : (
              <div className="table-wrap">
                <table className="tbl tests pin-first">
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
                      <Line key={c.id} r={res.get(c.id)!} no={circuitRef(p, c)} cols={cols} />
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
      {!p.shared && (
        <p className="tiny faint">
          Grey figures in empty boxes are what the cable lengths give, or the limit. They are a guide for finding faults, never a substitute for a reading. “{phone ? 'Carry across' : 'Carry readings across'}” writes them in as a start, marked as expected until you have measured them, and takes readings to a certificate or brings them back from one. Type what the tester shows: OL and &gt;999 are understood, and N/A or LIM where a test does not apply or cannot be done. A Zs worked out from Zdb and R1+R2 says so in the remarks.
        </p>
      )}
      {p.boards.some((b) => b.id === guide) && <GuidedTest key={guide} boardId={guide!} onClose={() => setGuide(undefined)} />}
      {board && <BoardSheet id={board} onClose={() => setBoard(undefined)} />}
    </div>
  )
}

/** Said under expected figures where the length of the circuit has been typed in. */
const scaled = (r: CircuitResult) => (Math.abs(r.stretch - 1) > 0.005 ? ` This circuit has a length typed in, so the lengths along it are taken as ${r.stretch > 1 ? 'longer' : 'shorter'} than drawn to match (× ${r.stretch.toFixed(2)}).` : '')

function CircuitPicker({ value, onChange }: { value: ID | undefined; onChange: (id: ID) => void }) {
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label="Circuit" data-free>
      <CircuitOptions />
    </select>
  )
}

function showInModel(c: Circuit, cableIds: ID[], pointId?: ID, walk?: boolean) {
  const st = useStore.getState()
  if (pointId) st.goTo({ t: 'point', id: pointId }, walk)
  st.jump({ tab: 'model', solo: c.id, activeCircuitId: c.id, highlightCables: cableIds, layers: { ...st.ui.layers, cables: true } })
}

/** A circuit with nothing on it to read yet, and the way to put that right. */
function Bare({ c, text }: { c: Circuit; text: string }) {
  const has = useProject().points.some((x) => x.circuitId === c.id)
  if (c.kind === 'distribution' && !has)
    return (
      <div className="card row wrap">
        <span className="small muted grow">This only feeds another board. What is read at the end of it goes on the schedule.</span>
        <button className="btn sm" onClick={() => useStore.getState().setUi({ testView: 'schedule' })}>
          <ListChecks size={15} /> To the schedule
        </button>
      </div>
    )
  return (
    <div className="card row wrap">
      <span className="small muted grow">{text}</span>
      <button className="btn sm" data-edit onClick={() => (has ? wireOn : placeOn)(c.id)}>
        <Plus size={15} /> {has ? 'Run its cables' : 'Place its points'}
      </button>
    </div>
  )
}

function Points({ circuitId, onAcross }: { circuitId: ID; onAcross: (s: AcrossStart) => void }) {
  const p = useProject()
  const phone = useIsPhone()
  const r = calcAll(p).get(circuitId)
  const data = useMemo(() => (r ? { ...orderedNodes(r.graph), exp: expectations(p, r) } : null), [p, r])
  const guide = useUi().guideBoard
  const fault = r && locateFault(p, r)
  const faultFine = useAnswered(`f:${circuitId}`, fault?.text ?? '')
  if (!r || !data || !fault) return null
  const c = r.circuit
  const byLength = fault.kind !== 'open' && !fault.apart
  const faultGone = isAway(p, `f:${c.id}`, `f:${fault.kind}`, byLength)
  const faultHere = fault.kind !== 'ok' && fault.kind !== 'nodata' && !faultGone
  const faultLine = { k: `f:${c.id}`, kind: `f:${fault.kind}`, title: `${circuitRef(p, c)}. ${c.name}`, text: fault.text, measured: byLength }
  const ring = c.kind === 'ring'
  const rows = data.order.flatMap((o) => (r.graph.refs[o.node].t === 'p' && !r.behind?.has(o.node) ? [{ o, ref: r.graph.refs[o.node] }] : []))
  const got = fromPoints(p, c)
  const up = [got.r1r2 && `R1+R2 ${fmtOhm(got.r1r2.v)} Ω`, got.zs && `Zs ${fmtOhm(got.zs.v)} Ω`, got.polarity && 'polarity'].filter(Boolean).join(', ')
  const read = rows.some(({ ref }) => {
    const t = p.points.find((x) => x.id === ref.id)?.test
    return !!t && (['r1r2', 'zs', 'ringLE'] as const).some((k) => t[k] !== undefined && !isExpected(t, k))
  })
  if (!rows.length) return <Bare c={c} text="This circuit has no points yet. Each one is listed here, with what it should read, as soon as it is on the plan." />
  const box = (pt: Point, e: PointExpectation, key: AtPoint) => {
    const v = pt.test[key]
    const carried = isExpected(pt.test, key)
    return (
      <>
        <Cell label={`${AT_POINT.find((x) => x.key === key)!.label} at ${pt.label || pointKind(pt.kind).label}`} value={v} mark={pt.test.marks?.[key]} expected={carried} placeholder={key === 'ringLN' || key === 'ringLE' ? fmtOhm(e[key]) : undefined} state={shown(pointBad(r, key, v, e))} onChange={(x) => setPointReading(pt.id, key, x)} />
        {carried && <ExpectedTag />}
      </>
    )
  }
  return (
    <div className="col gap12">
      <div className="row wrap" data-edit>
        {up && (
          <button className={`btn sm primary ${phone ? 'offer' : ''}`} title="The highest read here, and polarity where it is right at every point, into the circuit’s own boxes" onClick={() => takeUp([{ c, got }], `${up} on the schedule for ${c.name}`)}>
            <ArrowUpToLine size={15} /> To the schedule: {up}
          </button>
        )}
        <button className="btn sm" onClick={() => onAcross({ circuit: c.id, ...(read ? { from: { t: 'points' }, to: { t: 'tests' } } : {}) })}>
          <ArrowLeftRight size={15} /> Carry readings across
        </button>
        {guide && (
          <button className="btn sm" onClick={() => useStore.getState().setUi({ testView: 'schedule' })}>
            <ListChecks size={15} /> Back to guided testing
          </button>
        )}
      </div>
      <Carried n={expectedCount(p, [c])} ids={[c.id]} />
      {!p.shared && (
        <div className={`issue ${!faultHere ? 'info' : faultFine ? 'fine' : 'fail'} lead-on`}>
          <SearchCheck size={18} />
          <div className="lead-say">
            <b>Fault finder: </b>
            {faultGone ? 'what it found here has been put away.' : fault.text}
            {faultHere && faultFine && <span className="issue-said">{checkedSaid(faultFine)}</span>}
          </div>
          {(fault.cableIds.length > 0 || faultHere) && !faultGone && (
            <div className="lead-btns">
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
              {faultHere && <FineButton {...faultLine} level={fault.kind === 'low' ? 'warn' : 'fail'} fine={!!faultFine} />}
            </div>
          )}
          {faultHere && !faultFine && <RidButton {...faultLine} />}
        </div>
      )}
      {phone ? (
        <div className="col gap4">
          {rows.map(({ o, ref }) => {
            const pt = p.points.find((x) => x.id === ref.id)
            const e = data.exp.get(nodeKey(ref))
            if (!pt || !e) return null
            return (
              <div key={pt.id} className="card tight col gap4" style={{ marginLeft: Math.min(o.depth, 2) * 10, borderColor: !p.shared && fault.pointIds.includes(pt.id) ? 'var(--bad)' : undefined }}>
                <div className="row">
                  <ItemIcon p={p} pt={pt} color={c.color} size={20} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="bold two-lines">{pt.label || pointKind(pt.kind).label}</div>
                    <div className="tiny muted two-lines">
                      {roomNameOf(p, pt)}
                      {e.connected ? ` · ${e.routeLength.toFixed(1)} m from the board` : p.shared ? '' : ' · not wired'}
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
          <table className="tbl pin-first">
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
                  <tr key={pt.id} style={!p.shared && fault.pointIds.includes(pt.id) ? { background: 'var(--bad-soft)' } : undefined}>
                    <td>
                      <span className="row" style={{ paddingLeft: o.depth * 12 }}>
                        <ItemIcon p={p} pt={pt} color={c.color} size={20} />
                        <span>
                          <span className="bold">{pt.label || pointKind(pt.kind).label}</span>
                          <span className="tiny muted"> · {roomNameOf(p, pt)}</span>
                        </span>
                      </span>
                    </td>
                    <td className="num">{e.connected ? `${e.routeLength.toFixed(1)} m` : '—'}</td>
                    <td className="num">{e.connected ? fmtOhm(e.r1r2) : p.shared ? '—' : 'not wired'}</td>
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
      {r.behind && <p className="small muted">What is behind the fire alarm panel is not here: the panel feeds it, at 24 volts. It is tested with the alarm, on the alarm’s own certificate.</p>}
      <p className="tiny faint">
        Record R1+R2 at each point as you test. The fault finder compares the readings along the run with the cable lengths drawn, and points to the stretch where they first part company{ring ? '. Round a ring with its ends joined across it compares the sockets with each other' : ''}. Zs limit for this circuit: {limitOhm(r.zsMaxMeasured)} Ω measured.{scaled(r)}
      </p>
    </div>
  )
}

type Between = 'loopLE' | 'line' | 'neutral' | 'cpc' | 'loopLN'

/**
 * Where a reading taken between two places belongs: line and cpc from the board is the R1+R2 of the point at the other end, or
 * of a sub-main; and with a single cable between them it is that cable's own. Nowhere, for a stretch with several cables in it.
 */
function homeOf(p: Project, r: CircuitResult, a: NodeRef, b: NodeRef, what: Between, x: ReturnType<typeof pointToPoint>): { is: string; had?: number; keep: (d: Project, v: number) => void } | undefined {
  const c = r.circuit
  const board = (n: NodeRef) => n.t === 'b' && n.id === c.boardId
  const far = board(a) ? b : board(b) ? a : undefined
  if (what === 'loopLE' && far?.t === 'p') {
    const t = p.points.find((q) => q.id === far.id)?.test
    return {
      is: `R1+R2 at ${nodeName(p, far)}`,
      had: t && !isExpected(t, 'r1r2') ? t.r1r2 : undefined,
      keep: (d, v) => {
        const pt = d.points.find((q) => q.id === far.id)
        if (pt) putReading(pt.test, 'r1r2', v)
      },
    }
  }
  if (what === 'loopLE' && far) return { is: `the R1+R2 of ${c.name}`, had: isExpected(c.test, 'r1r2') ? undefined : c.test.r1r2, keep: (d, v) => recordReading(d, c.id, 'r1r2', v) }
  // with another way round, what is read is not the one cable alone
  const k = x.edges.length === 1 && Math.abs(x.routeLength - x.effLength) < 0.05 ? r.graph.edges[x.edges[0]].cable : undefined
  if (!k || what === 'loopLN') return undefined
  const key = what === 'line' ? 'r1' : what === 'neutral' ? 'rn' : 'r2'
  return {
    is: `the reading of the cable from ${nodeName(p, a)} to ${nodeName(p, b)}`,
    had: what === 'loopLE' ? k.measured : k.test?.[key],
    keep: (d, v) => {
      const to = d.cables.find((q) => q.id === k.id)
      if (!to) return
      if (what === 'loopLE') to.measured = v
      else (to.test ??= {})[key] = v
    },
  }
}

function P2P({ circuitId }: { circuitId: ID }) {
  const p = useProject()
  const r = calcAll(p).get(circuitId)
  const nodes = useMemo(() => (r ? orderedNodes(r.graph).order.map((o) => r.graph.refs[o.node]) : []), [r])
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [taken, setTaken] = useState<{ of: string; v?: number }>()
  const [cond, setCond] = useState<Between>('loopLE')
  if (!r) return null
  const c = r.circuit
  const find = (k: string): NodeRef | undefined => nodes.find((n) => nodeKey(n) === k)
  const na = find(a) ?? nodes[0]
  const nb = find(b) ?? nodes[nodes.length - 1]
  if (!na || !nb || nodes.length < 2) return <Bare c={c} text="This circuit needs at least one wired point before there is anything to read from one place to another." />
  const x = pointToPoint(r, na, nb)
  const cables = x.edges.map((ei) => r.graph.edges[ei].cable.id)
  const sel = (value: string, onChange: (v: string) => void, label: string) => (
    <div className="field">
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
  const home = homeOf(p, r, na, nb, cond, x)
  // a reading is of one conductor between two places: with any of them changed it is another reading
  const of = `${nodeKey(na)}|${nodeKey(nb)}|${cond}`
  const meas = taken?.of === of ? taken.v : home?.had
  const LABEL = { loopLE: 'Line + cpc (R1+R2)', line: 'Line', neutral: 'Neutral', cpc: 'cpc', loopLN: 'Line + neutral' }
  const SHORT = { loopLE: 'line and cpc together', line: 'line', neutral: 'neutral', cpc: 'cpc', loopLN: 'line and neutral together' }
  return (
    <div className="col gap12">
      <div className="ends">
        {sel(nodeKey(na), setA, 'From')}
        <button
          type="button"
          className="icon-btn"
          title="The other way round"
          aria-label="The other way round"
          onClick={() => {
            setA(nodeKey(nb))
            setB(nodeKey(na))
          }}
        >
          <ArrowLeftRight size={18} />
        </button>
        {sel(nodeKey(nb), setB, 'To')}
      </div>
      {!x.connected ? (
        <div className={`issue ${p.shared ? 'info' : 'warn'}`}>{p.shared ? 'There is nothing to read from one of these to the other.' : 'These two are not joined by cable on the drawing.'}</div>
      ) : (
        <>
          <div className="read-between">
            {(['loopLE', 'line', 'neutral', 'cpc', 'loopLN'] as const).map((k) => (
              <button key={k} className={`card tight click ${cond === k ? 'sel' : ''}`} style={{ textAlign: 'left' }} aria-pressed={cond === k} onClick={() => setCond(k)}>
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
              <div className="field" style={{ minWidth: 170 }}>
                <label>Your reading, {SHORT[cond]}</label>
                <div className="with-unit">
                  <ReadingInput key={of} label={`Your reading, ${SHORT[cond]}`} value={meas} dp={3} marks={false} onChange={(v) => setTaken({ of, v: typeof v === 'number' ? v : undefined })} />
                  <span className="unit">Ω</span>
                </div>
              </div>
              {home && meas !== undefined && meas !== home.had && (
                <button
                  className="btn primary"
                  data-edit
                  onClick={() => {
                    useStore.getState().mutate((d) => home.keep(d, meas))
                    useStore.getState().toastUndo(`Kept as ${home.is}`)
                  }}
                >
                  <Check size={16} /> Keep it as {home.is}
                </button>
              )}
              <button className="btn" onClick={() => showInModel(c, cables, nb.t === 'p' ? nb.id : na.t === 'p' ? na.id : undefined)}>
                <Eye size={16} /> Show this run
              </button>
              <button className="btn" onClick={() => showInModel(c, cables, nb.t === 'p' ? nb.id : na.t === 'p' ? na.id : undefined, true)}>
                <Footprints size={16} /> Walk the run
              </button>
            </div>
            {meas !== undefined &&
              !p.shared &&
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
              {home && home.had !== undefined && meas === home.had ? `Kept as ${home.is}. ` : ''}Readings at 20 °C for {c.csa}/{c.cpc} mm² conductors ({r.r1m.toFixed(2)} and {r.r2m.toFixed(2)} mΩ/m). Null your test leads first.{scaled(r)}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** What a leg is, in a few words: its cores where it is more than a supply, or where it is run. */
const legWords = (p: Project, k: Cable): string => ((k.role && k.role !== 'feed') || k.uses ? coreLetters(p, k) : k.outside ? 'out of doors' : k.route !== 'auto' ? ROUTE_NAME[k.route].toLowerCase() : k.manual ? 'drawn by hand' : '')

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
  if (!rows.length) return <Bare c={c} text="This circuit has no cables yet. Every one of them is listed here, with what it should read, once it is wired on the plan." />
  const broken = what ? ifBroken(p, r, what) : []
  const out = (row: (typeof rows)[number]) => !p.shared && (row.status === 'high' || row.status === 'open' || row.status === 'low-ir')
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
          state={shown(over(r, k.measured, row.r1r2))}
          onChange={(v) =>
            useStore.getState().mutate((d) => {
              const x = d.cables.find((q) => q.id === k.id)
              if (x) x.measured = figure(v)
            }, `lm${k.id}`)
          }
        />
      ),
      r1: <Cell label="Line, end to end" marks={false} value={t.r1} placeholder={fmtOhm(row.r1)} title={`Line, end to end — expect about ${fmtOhm(row.r1)} Ω`} state={shown(over(r, t.r1, row.r1))} onChange={(v) => setLegTest(k.id, (x) => void (x.r1 = figure(v)), 'a')} />,
      rn: <Cell label="Neutral, end to end" marks={false} value={t.rn} placeholder={fmtOhm(row.rn)} title={`Neutral, end to end — expect about ${fmtOhm(row.rn)} Ω`} state={shown(over(r, t.rn, row.rn))} onChange={(v) => setLegTest(k.id, (x) => void (x.rn = figure(v)), 'n')} />,
      r2: <Cell label="cpc, end to end" marks={false} value={t.r2} placeholder={fmtOhm(row.r2)} title={`cpc, end to end — expect about ${fmtOhm(row.r2)} Ω`} state={shown(over(r, t.r2, row.r2))} onChange={(v) => setLegTest(k.id, (x) => void (x.r2 = figure(v)), 'c')} />,
      ir: <Cell kind="ir" label="Insulation resistance of this leg" marks={false} value={t.ir} placeholder="≥ 1" title="Insulation resistance of this leg, MΩ" state={shown(t.ir !== undefined && t.ir < IR_MIN_MOHM)} onChange={(v) => setLegTest(k.id, (x) => void (x.ir = figure(v)), 'i')} />,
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
              <div key={row.cable.id} className="card tight col gap4" style={{ marginLeft: Math.min(row.depth, 2) * 10, borderColor: out(row) ? 'var(--bad)' : undefined }}>
                <div className="row">
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="bold">
                      {nodeName(p, row.from)} → {nodeName(p, row.to)}
                    </div>
                    <div className="tiny muted two-lines">{[`${row.length.toFixed(1)} m`, legWords(p, row.cable), row.closing ? 'closes the loop' : ''].filter(Boolean).join(' · ')}</div>
                  </div>
                  {!p.shared && STATUS[row.status]}
                  {acts(row)}
                </div>
                <div className="readings">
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
          <table className="tbl pin-first">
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
                  <tr key={row.cable.id} className={out(row) ? 'wrong' : undefined}>
                    <td>
                      <span style={{ paddingLeft: row.depth * 12 }}>
                        <span className="bold">
                          {nodeName(p, row.from)} → {nodeName(p, row.to)}
                        </span>
                        <span className="tiny muted">{[' ', legWords(p, row.cable), row.closing ? 'closes the loop' : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                    </td>
                    <td className="num">{row.length.toFixed(1)} m</td>
                    <td className="num">{x.loop}</td>
                    <td className="num">{x.r1}</td>
                    <td className="num">{x.rn}</td>
                    <td className="num">{x.r2}</td>
                    <td className="num">{x.ir}</td>
                    <td>{!p.shared && STATUS[row.status]}</td>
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
  // a phone on its side is wide, but the menu and the camera are at the sides of it
  const short = useScreen('(max-width: 760px)')
  const ro = useStore(readOnly)
  const { setUi, jump } = useStore.getState()
  const view: View = ui.testView ?? 'schedule'
  const setView = (v: View) => setUi({ testView: v, guideBoard: undefined })
  const cid = p.circuits.some((c) => c.id === ui.activeCircuitId) ? ui.activeCircuitId! : p.circuits[0]?.id
  const [across, setAcross] = useState<AcrossStart>()
  const [adding, setAdding] = useState(false)
  const none = p.circuits.length === 0
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis desk-only test-title">{p.shared ? 'Readings' : ro ? 'Readings and faults' : 'Test and fault-find'}</div>
        <span className="grow desk-only" />
        <Seg<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'schedule', label: 'Schedule' },
            { value: 'points', label: short ? 'Points' : 'Every point' },
            { value: 'legs', label: short ? 'Legs' : 'Every leg' },
            { value: 'p2p', label: short ? 'A to B' : 'Point to point' },
          ]}
        />
        <span className="grow" />
        <UndoRedo />
        {!p.shared && <FaultsButton />}
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          <CompanyStrip phone />
          {none ? (
            <div className="card">
              <Empty icon={<Activity size={26} />} title="Nothing to test yet" text="Add a circuit, and its readings go down here. With its points wired on the plan, what each should read is beside them.">
                <button className="btn primary" data-edit onClick={() => setAdding(true)}>
                  <Plus size={16} /> Add a circuit
                </button>
              </Empty>
            </div>
          ) : view === 'schedule' ? (
            <Schedule onAcross={setAcross} />
          ) : (
            <>
              <div className="row wrap">
                <div className="row test-pick">
                  <span className="swatch" style={{ background: p.circuits.find((c) => c.id === cid)?.color }} />
                  <CircuitPicker value={cid} onChange={(id) => setUi({ activeCircuitId: id })} />
                </div>
                {cid && (
                  <>
                    <button className="btn" title="Its device, its cable and the sums" onClick={() => jump({ tab: 'circuits', circuitDetail: cid })}>
                      <CircuitBoard size={16} /> Circuit details
                    </button>
                    <button className="btn" title="Every place it goes to in order, over the plan" onClick={() => showCircuit(cid, { diagram: true })}>
                      <Network size={16} /> Diagram
                    </button>
                  </>
                )}
              </div>
              {cid && (view === 'points' ? <Points circuitId={cid} onAcross={setAcross} /> : view === 'legs' ? <Legs key={cid} circuitId={cid} /> : <P2P key={cid} circuitId={cid} />)}
            </>
          )}
        </div>
      </div>
      {adding && <NewCircuitModal onClose={() => setAdding(false)} onCreated={(id) => jump({ tab: 'circuits', circuitDetail: id })} />}
      {across && (
        <Suspense>
          <AcrossSheet start={across} onClose={() => setAcross(undefined)} />
        </Suspense>
      )}
    </>
  )
}
