import { Fragment, useEffect, useMemo, useState } from 'react'
import { CABLE_TYPE, CABLE_TYPES, MEASURED_ZS_FACTOR, OCPD_TYPE, OCPD_TYPES, R20, REF_METHODS, STANDARD, adiabaticCsa, ambientResistanceFactor, isOpen, lengthFrom, maxZs, maxZsRcd, tempFactor } from '../elec/bs7671'
import { calcCircuit, designCurrent, suggestSize } from '../elec/calc'
import { usualCpc } from '../elec/cables'
import { ringChecks, ringOf, ringSum } from '../elec/ring'
import { addBoard, addCircuit, newProject, normaliseCable } from '../model/ops'
import type { CableTypeId, Circuit, CircuitKind, Earthing, OcpdType, RefMethod } from '../model/types'
import { fmtOhm, Num, Seg, Select, StatusChip, Toggle } from '../ui/kit'
import { Issues, LengthFromReading, Working } from './CircuitEditor'
import { limitOhm } from './Reading'

type Tool = 'cable' | 'ring' | 'zs' | 'r' | 'adiabatic' | 'power'

interface Dev {
  type: OcpdType
  curve: 'B' | 'C' | 'D'
  rating: number
}
interface Sum {
  c: Partial<Circuit>
  dev: Dev
}

/** The sorts of circuit there are to size a cable for, each with what one usually starts as. */
type Sort = 'ring' | 'radial' | 'lighting' | 'one' | 'submain'
const SORT: Record<Sort, { label: string; kind: CircuitKind }> = {
  ring: { label: 'Ring main — sockets', kind: 'ring' },
  radial: { label: 'Radial — sockets', kind: 'radial' },
  lighting: { label: 'Lighting', kind: 'lighting' },
  one: { label: 'One appliance — shower, cooker, charger', kind: 'cooker' },
  submain: { label: 'Sub-main to another board', kind: 'distribution' },
}
const SORTS = Object.keys(SORT) as Sort[]
const common: Partial<Circuit> = { cable: 'te', method: 'C', ambient: 30, grouped: 1, insulationMm: 0, rcd: true }
const START: Record<Sort, Sum> = {
  // its design current follows from the device: 26 A behind 32 A
  ring: { c: { ...common, csa: 2.5, cpc: 1.5, lengthOverride: 60 }, dev: { type: 'MCB', curve: 'B', rating: 32 } },
  radial: { c: { ...common, csa: 2.5, cpc: 1.5, ib: 20, lengthOverride: 20 }, dev: { type: 'MCB', curve: 'B', rating: 20 } },
  lighting: { c: { ...common, csa: 1.5, cpc: 1, ib: 6, lengthOverride: 30 }, dev: { type: 'MCB', curve: 'B', rating: 6 } },
  one: { c: { ...common, csa: 6, cpc: 2.5, ib: 32, lengthOverride: 15 }, dev: { type: 'MCB', curve: 'B', rating: 32 } },
  submain: { c: { ...common, cable: 'swa90', csa: 16, cpc: 16, ib: 50, lengthOverride: 25, rcd: false }, dev: { type: 'BS88-2', curve: 'B', rating: 63 } },
}
/** What was typed in last, for as long as the app is open: going to look something up and back does not lose it. */
let left: { sort: Sort; sums: Record<Sort, Sum>; ze: number; earthing: Earthing } = { sort: 'ring', sums: START, ze: 0.35, earthing: 'TN-C-S (PME)' }

/** A device of another kind, at the rating nearest above the one it had. */
const devOf = (x: Dev, type: OcpdType): Dev => ({ ...x, type, rating: OCPD_TYPE[type].ratings.includes(x.rating) ? x.rating : (OCPD_TYPE[type].ratings.find((q) => q >= x.rating) ?? OCPD_TYPE[type].ratings[0]) })

function Device({ dev, onChange, children }: { dev: Dev; onChange: (d: Dev) => void; children?: React.ReactNode }) {
  const d = OCPD_TYPE[dev.type]
  return (
    <>
      <Select label="Device" value={dev.type} className="span2" onChange={(v) => onChange(devOf(dev, v))} options={OCPD_TYPES.map((o) => ({ value: o.id, label: o.label }))} />
      {d.curves ? <Select label="Curve" value={dev.curve} onChange={(v) => onChange({ ...dev, curve: v })} options={['B', 'C', 'D']} /> : children ?? <div />}
      <Select label="Rating" value={dev.rating} onChange={(v) => onChange({ ...dev, rating: v })} options={d.ratings.map((q) => ({ value: q, label: `${q} A` }))} />
    </>
  )
}

function CableCalc() {
  const [form, setForm] = useState(left)
  useEffect(() => void (left = form), [form])
  const { sort, sums, ze, earthing } = form
  const { c, dev } = sums[sort]
  const ring = sort === 'ring'
  const { p, circuit } = useMemo(() => {
    const p = newProject('calc')
    p.supply.ze = ze
    p.supply.earthing = earthing
    const b0 = p.buildings[0]
    const board = addBoard(p, { buildingId: b0.id, levelId: b0.levels[0].id, x: 0, y: 0, h: 1.5, angle: 0 })
    const circuit = addCircuit(p, board.id, 'radial20', { ...c, kind: SORT[sort].kind, ocpd: { ...dev, ka: 6 } })
    if (c.ib === undefined) delete circuit.ib
    normaliseCable(circuit)
    return { p, circuit }
  }, [c, dev, ze, earthing, sort])
  const r = calcCircuit(p, circuit)
  const cable = CABLE_TYPE[circuit.cable]
  const put = (patch: Partial<Sum>) => setForm((f) => ({ ...f, sums: { ...f.sums, [f.sort]: { ...f.sums[f.sort], ...patch } } }))
  const up = (patch: Partial<Circuit>) => put({ c: { ...c, ...patch } })
  const best = suggestSize(p, circuit)
  // the earth that comes with a cable follows its type and size
  const cableUp = (patch: { cable?: CableTypeId; csa?: number }) => {
    const type = patch.cable ?? circuit.cable
    const csa = patch.csa ?? (CABLE_TYPE[type].sizes.includes(circuit.csa) ? circuit.csa : CABLE_TYPE[type].sizes.find((s) => s >= circuit.csa) ?? CABLE_TYPE[type].sizes[0])
    up({ cable: type, csa, cpc: usualCpc(type, csa) })
  }
  const usualIb = designCurrent(p, { ...circuit, ib: undefined })
  return (
    <div className="split">
      <div className="col gap12">
        <div className="grid c2">
          <Select label="Type of circuit" className="span2" value={sort} onChange={(v) => setForm((f) => ({ ...f, sort: v }))} options={SORTS.map((x) => ({ value: x, label: SORT[x].label }))} />
          <Num
            label="Design current Ib"
            unit="A"
            value={c.ib}
            min={0}
            required={!ring}
            placeholder={ring ? `${usualIb.toFixed(0)} (usual)` : undefined}
            hint={ring ? '20 A at the far socket, the rest spread round' : undefined}
            onChange={(v) => up({ ib: v })}
          />
          <Num label={ring ? 'Cable all the way round' : 'Length of run'} unit="m" value={c.lengthOverride} min={0} required hint={ring ? 'Out from the board and back to it' : undefined} onChange={(v) => up({ lengthOverride: v })} />
          {ring && <Num label="Longest spur off it" unit="m" value={c.spurLength} min={0} placeholder="none" className="span2" onChange={(v) => up({ spurLength: v })} />}
          <Device dev={dev} onChange={(d) => put({ dev: d })} />
          <Select label="Cable" className="span2" value={circuit.cable} onChange={(v) => cableUp({ cable: v as CableTypeId })} options={CABLE_TYPES.map((t) => ({ value: t.id, label: t.label }))} />
          <Select label="Size" value={circuit.csa} onChange={(v) => cableUp({ csa: v })} options={cable.sizes.map((s) => ({ value: s, label: `${s} mm²` }))} />
          {cable.cpc ? <Select label="cpc" value={circuit.cpc} onChange={() => undefined} options={[{ value: circuit.cpc, label: `${circuit.cpc} mm² (fixed)` }]} /> : <Select label="cpc" value={circuit.cpc} onChange={(v) => up({ cpc: v })} options={[1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50].map((s) => ({ value: s, label: `${s} mm²` }))} />}
          <Select label="Reference method" className="span2" value={circuit.method} onChange={(v) => up({ method: v as RefMethod })} options={REF_METHODS.filter((m) => cable.methods.includes(m.id)).map((m) => ({ value: m.id, label: m.label }))} />
          <Num label="Ambient" unit="°C" value={c.ambient} required onChange={(v) => up({ ambient: v })} />
          <Num label="Grouped circuits" value={c.grouped} min={1} required onChange={(v) => up({ grouped: Math.max(1, Math.round(v ?? 1)) })} />
          <Num label="In insulation" unit="mm" value={c.insulationMm} min={0} required onChange={(v) => up({ insulationMm: v })} />
          <Num label="Ze / Zdb" unit="Ω" value={ze} dp={2} min={0} required onChange={(v) => setForm((f) => ({ ...f, ze: v ?? 0 }))} />
          <Select label="Earthing" value={earthing} onChange={(v) => setForm((f) => ({ ...f, earthing: v }))} options={['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT'] as Earthing[]} />
        </div>
        <div className="row wrap" style={{ gap: 14 }}>
          <Toggle label="RCD protected" checked={!!c.rcd} onChange={(v) => up({ rcd: v })} />
          {(sort === 'one' || sort === 'submain') && <Toggle label="Three-phase" checked={c.phase === '3P'} onChange={(v) => up({ phase: v ? '3P' : 'L1' })} />}
        </div>
        {best && (best.csa !== circuit.csa || best.cpc !== circuit.cpc) && (
          <div className="issue info" style={{ alignItems: 'center' }}>
            <div className="grow">
              Smallest size of this cable that passes every check: {best.csa} mm² with a {best.cpc} mm² earth.
            </div>
            <button className="btn sm" onClick={() => up(best)}>
              Use it
            </button>
          </div>
        )}
      </div>
      <div className="col gap12">
        <Issues r={r} plain />
        <Working r={r} />
      </div>
    </div>
  )
}

const SIZES = Object.keys(R20)
  .map(Number)
  .sort((a, b) => a - b)
const mm2 = SIZES.map((s) => ({ value: s, label: `${s} mm²` }))

/** A ring main on its own: from the cable in it, or from r1, rn and r2 as they were read. */
let leftRing: { csa: number; cpc: number; loop: number; spur?: number; amb: number; zdb: number; dev: Dev; r1?: number; rn?: number; r2?: number } = { csa: 2.5, cpc: 1.5, loop: 60, amb: 20, zdb: 0.35, dev: { type: 'MCB', curve: 'B', rating: 32 } }

function RingMain() {
  const [x, setX] = useState(leftRing)
  useEffect(() => void (leftRing = x), [x])
  const up = (patch: Partial<typeof x>) => setX((v) => ({ ...v, ...patch }))
  const at = ambientResistanceFactor(x.amb)
  const r1m = (R20[x.csa] ?? 0) * at
  const r2m = (R20[x.cpc] ?? 0) * at
  const ratio = r2m / (r1m || 1)
  const want = ringOf(x.loop, x.csa, x.cpc, x.spur, at)
  const read = x.r1 !== undefined || x.rn !== undefined || x.r2 !== undefined
  // what has not been read follows from what has
  const r1 = x.r1 ?? x.rn ?? (x.r2 !== undefined ? x.r2 / (ratio || 1) : want.r1)
  const t = { r1, rn: x.rn ?? r1, r2: x.r2 ?? (read ? r1 * ratio : want.r2) }
  const open = isOpen(t.r1) || isOpen(t.rn) || isOpen(t.r2)
  const s = ringSum(t, { m: x.spur ?? 0, r1m, r2m })
  const zs = x.zdb + s.spurLe
  const max = maxZs({ ...x.dev, ka: 6 }, 0.4)
  const lim = max === undefined ? undefined : max * MEASURED_ZS_FACTOR
  const f = (n: number) => (open ? '—' : fmtOhm(n))
  const both = `(${fmtOhm(t.r1)} + ${fmtOhm(t.rn)}) ÷ 4`
  const checks = ringChecks({ r1: x.r1, rn: x.rn ?? x.r1, r2: x.r2 }, x.csa, x.cpc).filter((q) => q.code !== 'ring-expect' && (q.code !== 'ring-agree' || x.rn !== undefined))
  return (
    <div className="split">
      <div className="col gap12">
        <div className="section-title">The ring</div>
        <div className="grid c2">
          <Num label="Cable all the way round" unit="m" value={x.loop} min={0} required hint="Out from the board and back to it" onChange={(v) => up({ loop: v ?? 0 })} />
          <Num label="Longest spur off it" unit="m" value={x.spur} min={0} placeholder="none" onChange={(v) => up({ spur: v })} />
          <Select label="Line and neutral" value={x.csa} onChange={(v) => up({ csa: v, cpc: usualCpc('te', v) })} options={mm2} />
          <Select label="Earth (cpc)" value={x.cpc} onChange={(v) => up({ cpc: v })} options={mm2} />
        </div>
        <div className="section-title">What you read, end to end</div>
        <div className="grid c3">
          <Num label="r1 line" unit="Ω" value={x.r1} dp={2} min={0} placeholder={fmtOhm(want.r1)} onChange={(v) => up({ r1: v })} />
          <Num label="rn neutral" unit="Ω" value={x.rn} dp={2} min={0} placeholder={fmtOhm(want.rn)} onChange={(v) => up({ rn: v })} />
          <Num label="r2 earth" unit="Ω" value={x.r2} dp={2} min={0} placeholder={fmtOhm(want.r2)} onChange={(v) => up({ r2: v })} />
        </div>
        <p className="tiny faint" style={{ marginTop: -4 }}>
          The grey figures are what {x.loop} m of {x.csa}/{x.cpc} mm² should read. Leave the boxes empty to go by the length.
        </p>
        <div className="section-title">What it is on</div>
        <div className="grid c2">
          <Device dev={x.dev} onChange={(dev) => up({ dev })} />
          <Num label="Ze / Zdb" unit="Ω" value={x.zdb} dp={2} min={0} required onChange={(v) => up({ zdb: v ?? 0 })} />
          <Num label="Temperature when tested" unit="°C" value={x.amb} required onChange={(v) => up({ amb: v ?? 20 })} />
        </div>
      </div>
      <div className="col gap12">
        <div className="work">
          <div className="row between">
            <b>At every socket, ends joined across</b>
            <span className="chip">{read ? 'from your readings' : 'from the length'}</span>
          </div>
          <dl className="kv figs" style={{ marginTop: 4 }}>
            <dt>Line to neutral: {both}</dt>
            <dd>{f(s.ln)} Ω</dd>
            <dt>
              Line to earth, which is R1+R2: ({fmtOhm(t.r1)} + {fmtOhm(t.r2)}) ÷ 4
            </dt>
            <dd>{f(s.le)} Ω</dd>
            {!!x.spur && (
              <>
                <dt>At the end of the {x.spur} m spur: line to neutral, line to earth</dt>
                <dd>
                  {f(s.spurLn)} Ω, {f(s.spurLe)} Ω
                </dd>
              </>
            )}
          </dl>
        </div>
        <div className="work">
          <div className="row between">
            <b>Zs at the furthest socket</b>
            <StatusChip status={open ? 'fail' : lim === undefined ? 'warn' : zs > lim ? 'fail' : 'pass'} label={open ? 'Open' : lim === undefined ? 'Not checked' : undefined} />
          </div>
          <div className="eq">
            Z<sub>s</sub> {f(zs)} Ω {lim === undefined ? <span className="muted">the tables have no maximum for this device</span> : <>≤ {limitOhm(lim)} Ω <span className="muted">measured</span></>}
          </div>
          <div className="tiny muted">
            Zdb {fmtOhm(x.zdb)} + (R1+R2) {f(s.spurLe)} Ω{lim === undefined ? '' : `. The limit is ${Math.round(MEASURED_ZS_FACTOR * 100)} % of the ${fmtOhm(max)} Ω in the tables, for a reading taken cold.`}
          </div>
        </div>
        {read && (
          <div className="work col gap6">
            <b>What the readings say</b>
            {checks.map((q) => (
              <div key={q.code} className={`issue ${q.level === 'pass' ? 'info' : q.level}`}>
                {q.text}
              </div>
            ))}
            {!checks.length && <div className="small muted">Type in r1 as well, to compare them.</div>}
            {!isOpen(t.r1) && r1m > 0 && (
              <div className="small">
                About <b className="mono">{(lengthFrom(t.r1, x.csa) / at).toFixed(0)} m</b> of {x.csa} mm² round the ring.
              </div>
            )}
          </div>
        )}
        <p className="tiny faint">
          A ring is fed both ways round, so its sockets read a quarter of the two conductors in series. For {x.csa}/{x.cpc} mm², r2 should be about {ratio.toFixed(2)} × r1. To check cable size and volt drop as well, use Cable size with “Ring main”.
        </p>
      </div>
    </div>
  )
}

function ZsTable() {
  const [type, setType] = useState<OcpdType>('MCB')
  const [u0, setU0] = useState(230)
  const d = OCPD_TYPE[type]
  const curves: ('B' | 'C' | 'D')[] = d.curves ? ['B', 'C', 'D'] : ['B']
  const [time, setTime] = useState<'0.4' | '5'>('0.4')
  return (
    <div className="col gap12">
      <div className="row wrap" style={{ alignItems: 'flex-end' }}>
        <div style={{ width: 280 }}>
          <Select label="Device" value={type} onChange={setType} options={OCPD_TYPES.filter((o) => o.id !== 'MCCB').map((o) => ({ value: o.id, label: `${o.label} — ${o.bs}` }))} />
        </div>
        <div style={{ width: 120 }}>
          <Num label="U0" unit="V" value={u0} required onChange={(v) => setU0(v ?? 230)} />
        </div>
        {d.curves && (
          <div className="field">
            <label>Disconnection</label>
            <Seg
              value={time}
              onChange={setTime}
              options={[
                { value: '0.4', label: '0.4 s' },
                { value: '5', label: '5 s' },
              ]}
            />
          </div>
        )}
      </div>
      <div className="work row wrap" style={{ gap: '4px 16px' }}>
        <b>By an RCD: 50 ÷ IΔn</b>
        {[10, 30, 100, 300, 500].map((mA) => (
          <span key={mA} className="small">
            {mA} mA <b className="mono">{maxZsRcd(mA)} Ω</b>
          </span>
        ))}
      </div>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th className="num">Rating</th>
              {curves.map((cv) =>
                d.curves ? (
                  <th key={cv} className="num" colSpan={2}>
                    Type {cv} — max / measured
                  </th>
                ) : (
                  <Fragment key="t">
                    <th className="num" colSpan={2}>
                      0.4 s — max / measured
                    </th>
                    <th className="num" colSpan={2}>
                      5 s — max / measured
                    </th>
                  </Fragment>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {d.ratings.map((rating) => (
              <tr key={rating}>
                <td className="num bold">{rating} A</td>
                {d.curves
                  ? curves.map((cv) => {
                      const z = maxZs({ type, curve: cv, rating, ka: 6 }, time === '5' ? 5 : 0.4, u0)
                      return (
                        <Fragment key={cv}>
                          <td className="num">{fmtOhm(z)}</td>
                          <td className="num muted">{fmtOhm(z === undefined ? undefined : z * MEASURED_ZS_FACTOR)}</td>
                        </Fragment>
                      )
                    })
                  : ([0.4, 5] as const).map((t) => {
                      const z = maxZs({ type, curve: 'B', rating, ka: 6 }, t, u0)
                      return (
                        <Fragment key={t}>
                          <td className="num">{fmtOhm(z)}</td>
                          <td className="num muted">{fmtOhm(z === undefined ? undefined : z * MEASURED_ZS_FACTOR)}</td>
                        </Fragment>
                      )
                    })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny faint">
        Maximum Zs in ohms at conductor operating temperature (Cmin 0.95), with the {Math.round(MEASURED_ZS_FACTOR * 100)} % figure to compare against a reading taken at ambient temperature. Types B and C trip at the same current for 0.4 s and 5 s; type D may take twice the Zs where 5 s is allowed. 0.4 s is for final circuits up to 32 A, and up to 63 A with sockets on them; 5 s is for sub-mains and other final circuits. On a TT supply it is 0.2 s and 1 s. RCD figures keep the touch voltage under 50 V, and are for the RCD only: an electrode over 200 Ω may not stay steady. Confirm against Tables 41.2–41.4 of {STANDARD}.
      </p>
    </div>
  )
}

function Resistance() {
  const [csa, setCsa] = useState(2.5)
  const [cpc, setCpc] = useState(1.5)
  const [len, setLen] = useState(25)
  const [amb, setAmb] = useState(20)
  const [ring, setRing] = useState(false)
  const k = ambientResistanceFactor(amb)
  const r1 = ((R20[csa] ?? 0) * len) / 1000
  const r2 = ((R20[cpc] ?? 0) * len) / 1000
  const hot = tempFactor(70)
  const all = ringOf(len, csa, cpc)
  return (
    <div className="col gap12" style={{ maxWidth: 640 }}>
      <Seg
        value={ring ? 'ring' : 'radial'}
        onChange={(v) => setRing(v === 'ring')}
        options={[
          { value: 'radial', label: 'Radial' },
          { value: 'ring', label: 'Ring main' },
        ]}
      />
      <div className="grid c2">
        <Select label="Line conductor" value={csa} onChange={setCsa} options={mm2} />
        <Select label="cpc" value={cpc} onChange={setCpc} options={mm2} />
        <Num label={ring ? 'Cable all the way round' : 'Length'} unit="m" value={len} min={0} required onChange={(v) => setLen(v ?? 0)} />
        <Num label="Temperature when tested" unit="°C" value={amb} required onChange={(v) => setAmb(v ?? 20)} />
      </div>
      {ring ? (
        <dl className="work kv figs">
          <dt>r1 (line, end to end)</dt>
          <dd>{fmtOhm(r1 * k, 3)} Ω</dd>
          <dt>rn (neutral, end to end)</dt>
          <dd>{fmtOhm(r1 * k, 3)} Ω</dd>
          <dt>r2 (cpc, end to end)</dt>
          <dd>{fmtOhm(r2 * k, 3)} Ω</dd>
          <dt>Line to neutral at the sockets: (r1 + rn) ÷ 4</dt>
          <dd>{fmtOhm(all.ln * k, 3)} Ω</dd>
          <dt>R1 + R2 at the sockets: (r1 + r2) ÷ 4</dt>
          <dd>{fmtOhm(all.le * k, 3)} Ω</dd>
          <dt>R1 + R2 at 70 °C operating temperature (× {hot})</dt>
          <dd>{fmtOhm(all.le * hot, 3)} Ω</dd>
        </dl>
      ) : (
        <dl className="work kv figs">
          <dt>R1 (line)</dt>
          <dd>{fmtOhm(r1 * k, 3)} Ω</dd>
          <dt>R2 (cpc)</dt>
          <dd>{fmtOhm(r2 * k, 3)} Ω</dd>
          <dt>R1 + R2</dt>
          <dd>{fmtOhm((r1 + r2) * k, 3)} Ω</dd>
          <dt>R1 + R2 at 70 °C operating temperature (× {hot})</dt>
          <dd>{fmtOhm((r1 + r2) * hot, 3)} Ω</dd>
        </dl>
      )}
      <p className="tiny faint">
        Copper at 20 °C: {R20[csa]} + {R20[cpc]} mΩ/m.
      </p>
      <div className="section-title">Length from a reading</div>
      <LengthFromReading key={String(ring)} c={{ kind: ring ? 'ring' : 'radial', csa, cpc }} />
    </div>
  )
}

function Adiabatic() {
  const [u0, setU0] = useState(230)
  const [zs, setZs] = useState(0.8)
  const [t, setT] = useState(0.1)
  const [k, setK] = useState(115)
  const i = zs > 0 ? u0 / zs : 0
  const s = adiabaticCsa(i, t, k)
  return (
    <div className="col gap12" style={{ maxWidth: 640 }}>
      <div className="grid c2">
        <Num label="U0" unit="V" value={u0} required onChange={(v) => setU0(v ?? 230)} />
        <Num label="Zs at the fault" unit="Ω" value={zs} dp={2} min={0.01} required onChange={(v) => setZs(v ?? 0.8)} />
        <Num label="Disconnection time" unit="s" value={t} dp={2} min={0.01} required onChange={(v) => setT(v ?? 0.1)} />
        <Select
          label="k (protective conductor)"
          value={k}
          onChange={setK}
          options={[
            { value: 115, label: '115 — copper, 70 °C thermoplastic, in cable' },
            { value: 143, label: '143 — copper, 70 °C, separate conductor' },
            { value: 100, label: '100 — copper, 90 °C thermoplastic, in cable' },
            { value: 143.1, label: '143 — copper, 90 °C thermosetting, in cable' },
            { value: 176, label: '176 — copper, 90 °C thermosetting, separate' },
            { value: 51, label: '51 — steel wire armour, 70 °C' },
            { value: 46, label: '46 — steel wire armour, 90 °C' },
          ]}
        />
      </div>
      <dl className="work kv figs">
        <dt>Fault current I = U0 / Zs</dt>
        <dd>{i.toFixed(0)} A</dd>
        <dt>Minimum S = √(I²t) / k</dt>
        <dd>{s.toFixed(2)} mm²</dd>
        <dt>Next standard size</dt>
        <dd>{[1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120].find((x) => x >= s) ?? '> 120'} mm²</dd>
      </dl>
      <p className="tiny faint">Regulation 543.1.3. Take the disconnection time from the device's time/current characteristic for the fault current shown.</p>
    </div>
  )
}

function Power() {
  const [kw, setKw] = useState(7.2)
  const [v, setV] = useState(230)
  const [pf, setPf] = useState(1)
  const [three, setThree] = useState(false)
  const i = (kw * 1000) / ((three ? 3 * v : v) * (pf || 1))
  return (
    <div className="col gap12" style={{ maxWidth: 640 }}>
      <div className="grid c2">
        <Num label="Load" unit="kW" value={kw} dp={2} min={0} required onChange={(x) => setKw(x ?? 0)} />
        <Num label="Voltage (line to neutral)" unit="V" value={v} required onChange={(x) => setV(x ?? 230)} />
        <Num label="Power factor" value={pf} dp={2} min={0.1} required onChange={(x) => setPf(x ?? 1)} />
      </div>
      <Toggle label="Three-phase balanced load" checked={three} onChange={setThree} />
      <dl className="work kv figs">
        <dt>Design current Ib</dt>
        <dd>{i.toFixed(1)} A {three ? 'per phase' : ''}</dd>
        <dt>Apparent power</dt>
        <dd>{(kw / (pf || 1)).toFixed(2)} kVA</dd>
      </dl>
    </div>
  )
}

export function ToolsScreen() {
  const [tool, setTool] = useState<Tool>('cable')
  return (
    <>
      <div className="topbar" style={{ overflowX: 'auto' }}>
        <div className="title desk-only">Calculators</div>
        <span className="grow desk-only" />
        <Seg<Tool>
          value={tool}
          onChange={setTool}
          options={[
            { value: 'cable', label: 'Cable size' },
            { value: 'ring', label: 'Ring main' },
            { value: 'zs', label: 'Max Zs' },
            { value: 'r', label: 'R1+R2' },
            { value: 'adiabatic', label: 'Adiabatic' },
            { value: 'power', label: 'kW ↔ A' },
          ]}
        />
        <span className="grow" />
      </div>
      <div className="page">
        <div className="page-inner">
          {tool === 'cable' && <CableCalc />}
          {tool === 'ring' && <RingMain />}
          {tool === 'zs' && <ZsTable />}
          {tool === 'r' && <Resistance />}
          {tool === 'adiabatic' && <Adiabatic />}
          {tool === 'power' && <Power />}
        </div>
      </div>
    </>
  )
}
