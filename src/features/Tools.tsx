import { Fragment, useMemo, useState } from 'react'
import { CABLE_TYPE, CABLE_TYPES, MEASURED_ZS_FACTOR, OCPD_TYPE, OCPD_TYPES, R20, REF_METHODS, STANDARD, adiabaticCsa, ambientResistanceFactor, maxZs, maxZsRcd, tempFactor } from '../elec/bs7671'
import { calcCircuit, suggestSize } from '../elec/calc'
import { usualCpc } from '../elec/cables'
import { addBoard, addCircuit, newProject, normaliseCable } from '../model/ops'
import type { CableTypeId, Circuit, Earthing, OcpdType, RefMethod } from '../model/types'
import { fmtOhm, Num, Seg, Select, Toggle } from '../ui/kit'
import { Issues, LengthFromReading, Working } from './CircuitEditor'

type Tool = 'cable' | 'zs' | 'r' | 'adiabatic' | 'power'

function CableCalc() {
  const [c, setC] = useState<Partial<Circuit>>({ cable: 'te', csa: 2.5, cpc: 1.5, method: 'C', ambient: 30, grouped: 1, insulationMm: 0, ib: 20, lengthOverride: 20, rcd: true, kind: 'radial' })
  const [dev, setDev] = useState<{ type: OcpdType; curve: 'B' | 'C' | 'D'; rating: number }>({ type: 'MCB', curve: 'B', rating: 20 })
  const [ze, setZe] = useState(0.35)
  const [earthing, setEarthing] = useState<Earthing>('TN-C-S (PME)')
  const [lighting, setLighting] = useState(false)
  const { p, circuit } = useMemo(() => {
    const p = newProject('calc')
    p.supply.ze = ze
    p.supply.earthing = earthing
    const b0 = p.buildings[0]
    const board = addBoard(p, { buildingId: b0.id, levelId: b0.levels[0].id, x: 0, y: 0, h: 1.5, angle: 0 })
    const circuit = addCircuit(p, board.id, 'radial20', { ...c, kind: lighting ? 'lighting' : 'radial', ocpd: { ...dev, ka: 6 } })
    normaliseCable(circuit)
    return { p, circuit }
  }, [c, dev, ze, earthing, lighting])
  const r = calcCircuit(p, circuit)
  const cable = CABLE_TYPE[circuit.cable]
  const d = OCPD_TYPE[dev.type]
  const up = (patch: Partial<Circuit>) => setC((x) => ({ ...x, ...patch }))
  const best = suggestSize(p, circuit)
  // the earth that comes with a cable follows its type and size
  const cableUp = (patch: { cable?: CableTypeId; csa?: number }) => {
    const type = patch.cable ?? circuit.cable
    const csa = patch.csa ?? (CABLE_TYPE[type].sizes.includes(circuit.csa) ? circuit.csa : CABLE_TYPE[type].sizes.find((s) => s >= circuit.csa) ?? CABLE_TYPE[type].sizes[0])
    up({ cable: type, csa, cpc: usualCpc(type, csa) })
  }
  return (
    <div className="split">
      <div className="col gap12">
        <div className="grid c2">
          <Num label="Design current Ib" unit="A" value={c.ib} min={0} required onChange={(v) => up({ ib: v })} />
          <Num label="Length of run" unit="m" value={c.lengthOverride} min={0} required onChange={(v) => up({ lengthOverride: v })} />
          <Select label="Device" value={dev.type} className="span2" onChange={(v) => setDev((x) => ({ ...x, type: v, rating: OCPD_TYPE[v].ratings.includes(x.rating) ? x.rating : OCPD_TYPE[v].ratings.find((q) => q >= x.rating) ?? OCPD_TYPE[v].ratings[0] }))} options={OCPD_TYPES.map((o) => ({ value: o.id, label: o.label }))} />
          {d.curves ? <Select label="Curve" value={dev.curve} onChange={(v) => setDev((x) => ({ ...x, curve: v }))} options={['B', 'C', 'D']} /> : <div />}
          <Select label="Rating" value={dev.rating} onChange={(v) => setDev((x) => ({ ...x, rating: v }))} options={d.ratings.map((q) => ({ value: q, label: `${q} A` }))} />
          <Select label="Cable" className="span2" value={circuit.cable} onChange={(v) => cableUp({ cable: v as CableTypeId })} options={CABLE_TYPES.map((t) => ({ value: t.id, label: t.label }))} />
          <Select label="Size" value={circuit.csa} onChange={(v) => cableUp({ csa: v })} options={cable.sizes.map((s) => ({ value: s, label: `${s} mm²` }))} />
          {cable.cpc ? <Select label="cpc" value={circuit.cpc} onChange={() => undefined} options={[{ value: circuit.cpc, label: `${circuit.cpc} mm² (fixed)` }]} /> : <Select label="cpc" value={circuit.cpc} onChange={(v) => up({ cpc: v })} options={[1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50].map((s) => ({ value: s, label: `${s} mm²` }))} />}
          <Select label="Reference method" className="span2" value={circuit.method} onChange={(v) => up({ method: v as RefMethod })} options={REF_METHODS.filter((m) => cable.methods.includes(m.id)).map((m) => ({ value: m.id, label: m.label }))} />
          <Num label="Ambient" unit="°C" value={c.ambient} required onChange={(v) => up({ ambient: v })} />
          <Num label="Grouped circuits" value={c.grouped} min={1} required onChange={(v) => up({ grouped: Math.max(1, Math.round(v ?? 1)) })} />
          <Num label="In insulation" unit="mm" value={c.insulationMm} min={0} required onChange={(v) => up({ insulationMm: v })} />
          <Num label="Ze / Zdb" unit="Ω" value={ze} dp={2} min={0} required onChange={(v) => setZe(v ?? 0)} />
          <Select label="Earthing" value={earthing} onChange={setEarthing} options={['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT'] as Earthing[]} />
        </div>
        <div className="row wrap" style={{ gap: 14 }}>
          <Toggle label="Lighting circuit (3 % limit)" checked={lighting} onChange={setLighting} />
          <Toggle label="RCD protected" checked={!!c.rcd} onChange={(v) => up({ rcd: v })} />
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
  const sizes = Object.keys(R20)
    .map(Number)
    .sort((a, b) => a - b)
  const k = ambientResistanceFactor(amb)
  const r1 = ((R20[csa] ?? 0) * len) / 1000
  const r2 = ((R20[cpc] ?? 0) * len) / 1000
  return (
    <div className="col gap12" style={{ maxWidth: 640 }}>
      <div className="grid c2">
        <Select label="Line conductor" value={csa} onChange={setCsa} options={sizes.map((s) => ({ value: s, label: `${s} mm²` }))} />
        <Select label="cpc" value={cpc} onChange={setCpc} options={sizes.map((s) => ({ value: s, label: `${s} mm²` }))} />
        <Num label="Length" unit="m" value={len} min={0} required onChange={(v) => setLen(v ?? 0)} />
        <Num label="Temperature when tested" unit="°C" value={amb} required onChange={(v) => setAmb(v ?? 20)} />
      </div>
      <dl className="kv work">
        <dt>R1 (line)</dt>
        <dd>{fmtOhm(r1 * k, 3)} Ω</dd>
        <dt>R2 (cpc)</dt>
        <dd>{fmtOhm(r2 * k, 3)} Ω</dd>
        <dt>R1 + R2</dt>
        <dd>{fmtOhm((r1 + r2) * k, 3)} Ω</dd>
        <dt>R1 + R2 at 70 °C operating temperature (× {tempFactor(70)})</dt>
        <dd>{fmtOhm((r1 + r2) * tempFactor(70), 3)} Ω</dd>
      </dl>
      <p className="tiny faint">
        Copper at 20 °C: {R20[csa]} + {R20[cpc]} mΩ/m.
      </p>
      <div className="section-title">Length from a reading</div>
      <Seg
        value={ring ? 'ring' : 'radial'}
        onChange={(v) => setRing(v === 'ring')}
        options={[
          { value: 'radial', label: 'Radial' },
          { value: 'ring', label: 'Ring' },
        ]}
      />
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
      <dl className="kv work">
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
      <dl className="kv work">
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
          {tool === 'zs' && <ZsTable />}
          {tool === 'r' && <Resistance />}
          {tool === 'adiabatic' && <Adiabatic />}
          {tool === 'power' && <Power />}
        </div>
      </div>
    </>
  )
}
