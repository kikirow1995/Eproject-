import { Copy, Eye, Network, Trash2, Wand2 } from 'lucide-react'
import { CABLE_TYPE, CABLE_TYPES, OCPD_TYPE, OCPD_TYPES, REF_METHOD, REF_METHODS, STANDARD } from '../elec/bs7671'
import { calcAll, checkRing, connectedLoadW, designCurrent, isBuried, suggestCsa, type CircuitResult } from '../elec/calc'
import { CIRCUIT_COLORS, CIRCUIT_KIND_LABEL } from '../model/catalog'
import { circuitRef, normaliseCable, nextWay, removeCircuit, sameWay, uid } from '../model/ops'
import { useProject, useStore } from '../model/store'
import { LightingMethod, RingOpen } from './Wiring'
import type { CableTypeId, Circuit, CircuitKind, ID, OcpdType, RcdType, RefMethod, RouteMode } from '../model/types'
import { confirmDialog, fmtOhm, Modal, Num, Select, StatusChip, Text, Toggle } from '../ui/kit'

const f1 = (n: number | undefined, dp = 1) => (n === undefined || !isFinite(n) ? '—' : n.toFixed(dp))

/** The calculation laid out the way you would write it on paper. */
export function Working({ r }: { r: CircuitResult }) {
  const c = r.circuit
  const cable = CABLE_TYPE[c.cable]
  // a ring shares its load between two legs: each needs 20 A of its cable, not the rating of the device
  const ring = c.kind === 'ring'
  const need = ring ? 20 : r.In
  const capOk = r.Iz !== undefined && need <= r.Iz + 1e-9 && r.Ib <= r.In + 1e-9
  const vdOk = r.vdPct === undefined || r.vdPct <= r.vdLimit
  const zsOk = r.zsMax === undefined || r.zsDesign <= r.zsMax
  const none = r.lengthSource === 'none'
  return (
    <div className="col gap12">
      <div className="work">
        <div className="row between">
          <b>Current-carrying capacity</b>
          <StatusChip status={capOk ? 'pass' : 'fail'} />
        </div>
        <div className="eq">
          {ring ? (
            <>
              I<sub>z</sub> {f1(r.Iz)} A ≥ 20 A <span className="muted">for each leg of a ring on I<sub>n</sub> {f1(r.In, 0)} A</span>
            </>
          ) : (
            <>
              I<sub>b</sub> {f1(r.Ib)} A ≤ I<sub>n</sub> {f1(r.In, 0)} A ≤ I<sub>z</sub> {f1(r.Iz)} A
            </>
          )}
        </div>
        <div className="tiny muted">
          I<sub>z</sub> = I<sub>t</sub> {f1(r.It, 1)} A (Table {cable.table}, method {c.method}) × C<sub>a</sub> {r.Ca.toFixed(2)} × C<sub>g</sub> {r.Cg.toFixed(2)} × C<sub>i</sub> {r.Ci.toFixed(2)}
          {r.Cf !== 1 ? ` × Cf ${r.Cf}` : ''}
        </div>
        <div className={`bar ${capOk ? (r.Iz && need / r.Iz > 0.9 ? 'warn' : '') : 'bad'}`}>
          <i style={{ width: `${Math.min(100, r.Iz ? (need / r.Iz) * 100 : 100)}%` }} />
        </div>
      </div>

      <div className="work">
        <div className="row between">
          <b>Voltage drop</b>
          <StatusChip status={r.vdPct === undefined ? 'warn' : vdOk ? 'pass' : 'fail'} label={r.vdPct === undefined ? 'No length' : undefined} />
        </div>
        <div className="eq">
          {f1(r.vd, 2)} V{r.vdUpPct > 0.005 && r.vdPct !== undefined ? ` = ${f1(r.vdPct - r.vdUpPct, 2)} %, and ${f1(r.vdUpPct, 2)} % before the board` : ''} = {f1(r.vdPct, 2)} % <span className="muted">(limit {r.vdLimit} %)</span>
        </div>
        <div className="tiny muted">
          {f1(r.mv, 2)} mV/A/m × I<sub>b</sub> {f1(r.Ib)} A × {f1(r.dropLength)} m ÷ 1000
          {c.kind === 'ring' ? ' — ring: effective length to the midpoint (quarter of the loop)' : ''}
          {r.dropLength > r.designLength + 0.05 && c.kind === 'lighting' ? ` — ${f1(r.designLength)} m to the furthest light, and its share of the way down to the switch and back` : ''} · length from {r.lengthSource === 'manual' ? 'your measurement' : r.lengthSource === 'model' ? 'the model' : 'nothing yet'}
        </div>
        <div className={`bar ${vdOk ? ((r.vdPct ?? 0) / r.vdLimit > 0.85 ? 'warn' : '') : 'bad'}`}>
          <i style={{ width: `${Math.min(100, ((r.vdPct ?? 0) / r.vdLimit) * 100)}%` }} />
        </div>
      </div>

      <div className="work">
        <div className="row between">
          <b>Earth fault loop impedance</b>
          <StatusChip status={none ? 'warn' : zsOk ? 'pass' : 'fail'} label={none ? 'No length' : undefined} />
        </div>
        <div className="eq">
          Z<sub>s</sub> {fmtOhm(r.zsDesign)} Ω ≤ {fmtOhm(r.zsMax)} Ω <span className="muted">max for {r.time} s{r.zsByRcd ? ' (by RCD)' : ''}</span>
        </div>
        <div className="tiny muted">
          Z<sub>db</sub> {fmtOhm(r.zdbHot)} Ω ({r.zdbSource}{r.zdbHot > r.zdb + 0.005 ? `; ${fmtOhm(r.zdb)} Ω cold` : ''}) + (R1+R2) {fmtOhm(r.r1r2)} Ω × {cable.temp === 90 ? '1.28' : '1.20'} at {cable.temp} °C. Conductors {r.r1m.toFixed(2)} + {r.r2m.toFixed(2)} mΩ/m.
        </div>
        <dl className="kv" style={{ marginTop: 4 }}>
          <dt>Expect to measure R1+R2</dt>
          <dd>{fmtOhm(r.r1r2)} Ω</dd>
          <dt>Expect to measure Zs</dt>
          <dd>{fmtOhm(r.zsExpected)} Ω</dd>
          <dt>Measured Zs must not exceed</dt>
          <dd>{fmtOhm(r.zsMaxMeasured)} Ω</dd>
          {r.cpcMin !== undefined && (
            <>
              <dt>Minimum cpc (adiabatic)</dt>
              <dd>{r.cpcMin.toFixed(2)} mm²</dd>
            </>
          )}
        </dl>
      </div>

      {r.ring && (
        <div className="work">
          <b>Ring final continuity (expected)</b>
          <dl className="kv" style={{ marginTop: 4 }}>
            <dt>Loop length</dt>
            <dd>{r.ring.loop.toFixed(1)} m</dd>
            <dt>r1 / rn end to end</dt>
            <dd>{fmtOhm(r.ring.r1)} Ω</dd>
            <dt>r2 end to end</dt>
            <dd>{fmtOhm(r.ring.r2)} Ω</dd>
            <dt>L–N cross-connected at each socket</dt>
            <dd>{fmtOhm(r.ring.crossLN)} Ω</dd>
            <dt>L–cpc cross-connected (R1+R2)</dt>
            <dd>{fmtOhm(r.ring.crossLE)} Ω</dd>
          </dl>
          {checkRing(r).map((x, i) => (
            <div key={i} className={`issue ${x.level === 'pass' ? 'info' : x.level}`} style={{ marginTop: 6 }}>
              {x.text}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function Issues({ r }: { r: CircuitResult }) {
  if (r.issues.length === 0 && r.status === 'pass') return <div className="issue info">All design checks pass for this circuit.</div>
  return (
    <div className="col gap4">
      {r.issues.map((i, n) => (
        <div key={n} className={`issue ${i.level}`}>
          <div className="grow">{i.text}</div>
          {i.reg && <span className="reg">{i.reg}</span>}
        </div>
      ))}
    </div>
  )
}

const KINDS = Object.entries(CIRCUIT_KIND_LABEL).map(([value, label]) => ({ value: value as CircuitKind, label }))
const ROUTES: { value: RouteMode; label: string }[] = [
  { value: 'auto', label: 'Automatic — the usual void' },
  { value: 'ceiling', label: 'Ceiling void' },
  { value: 'floor', label: 'Under the floor' },
  { value: 'wall', label: 'In the wall' },
  { value: 'direct', label: 'On the surface' },
]

export function CircuitEditor({ id, onClose }: { id: ID; onClose: () => void }) {
  const p = useProject()
  const { mutate, setUi, toast } = useStore.getState()
  const c = p.circuits.find((x) => x.id === id)
  const r = calcAll(p).get(id)
  if (!c || !r) return null
  const board = p.boards.find((b) => b.id === c.boardId)
  const cable = CABLE_TYPE[c.cable]
  const dev = OCPD_TYPE[c.ocpd.type]
  const set = (fn: (x: Circuit) => void, key?: string) =>
    mutate((d) => {
      const x = d.circuits.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const points = p.points.filter((x) => x.circuitId === id).length
  const shared = sameWay(p, c)
  const autoIb = designCurrent(p, { ...c, ib: undefined })
  const load = connectedLoadW(p, c)

  return (
    <Modal
      wide
      title={
        <span className="row">
          <span className="swatch" style={{ background: c.color }} />
          <span className="ellipsis">
            {board?.name} · {circuitRef(p, c)}. {c.name}
          </span>
          <StatusChip status={r.status} />
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button
            className="btn danger"
            data-edit
            onClick={async () => {
              if (!(await confirmDialog('Delete this circuit?', `${points ? `Its ${points} point${points === 1 ? '' : 's'} and their cables` : 'Its cables'} will be removed too. You can undo this.`))) return
              onClose()
              mutate((d) => removeCircuit(d, id))
              useStore.getState().toastUndo(`${c.name} deleted`)
            }}
          >
            <Trash2 size={16} /> Delete
          </button>
          <button
            className="btn"
            data-edit
            onClick={() => {
              mutate((d) => {
                const src = d.circuits.find((q) => q.id === id)
                if (!src) return
                d.circuits.push({ ...src, id: uid(), way: nextWay(d, src.boardId), name: `${src.name} (copy)`, test: {}, ocpd: { ...src.ocpd }, color: CIRCUIT_COLORS[d.circuits.length % CIRCUIT_COLORS.length] })
              })
              toast('Circuit duplicated without its points')
            }}
          >
            <Copy size={16} /> Duplicate
          </button>
          <span className="grow" />
          <button
            className="btn"
            onClick={() => {
              setUi({ tab: 'model', diagram: true, activeCircuitId: id, solo: id })
              onClose()
            }}
          >
            <Network size={16} /> Diagram
          </button>
          <button
            className="btn primary"
            onClick={() => {
              setUi({ tab: 'model', activeCircuitId: id, solo: id })
              onClose()
            }}
          >
            <Eye size={16} /> Show in model
          </button>
        </>
      }
    >
      <div className="split">
        <div className="col gap12">
          <div className="section-title">Circuit</div>
          <div className="grid c2">
            <Text label="Description" value={c.name} onChange={(v) => set((x) => void (x.name = v), `cn${id}`)} className="span2" />
            <Select label="Type" value={c.kind} onChange={(v) => set((x) => void (x.kind = v))} options={KINDS} />
            <div className="grid c2" style={{ gap: 8 }}>
              <Num label="Way" value={c.way} min={1} required onChange={(v) => set((x) => void (x.way = Math.round(v!)))} />
              {board?.phases === 3 ? (
                <Select label="Phase" value={c.phase} onChange={(v) => set((x) => void (x.phase = v))} options={['L1', 'L2', 'L3', '3P']} />
              ) : (
                <div />
              )}
            </div>
          </div>
          {shared.length > 0 && (
            <div className="issue info">
              <div className="grow">
                Way {circuitRef(p, c)} is also the number of <b>{shared.map((x) => x.name).join(', ')}</b>.
              </div>
              <button className="btn sm" data-edit onClick={() => mutate((d) => void (d.circuits.find((x) => x.id === id)!.way = nextWay(d, c.boardId)))}>
                Use {nextWay(p, c.boardId)}
              </button>
            </div>
          )}
          <div className="row wrap" style={{ gap: 5 }}>
            {CIRCUIT_COLORS.map((col) => (
              <button
                key={col}
                aria-label={`Colour ${col}`}
                onClick={() => set((x) => void (x.color = col))}
                style={{ width: 24, height: 24, borderRadius: 7, background: col, border: c.color === col ? '2px solid var(--text)' : '2px solid transparent', cursor: 'pointer' }}
              />
            ))}
          </div>

          {c.kind === 'lighting' && (
            <>
              <div className="section-title">Lighting</div>
              <LightingMethod circuitId={id} />
            </>
          )}

          <div className="section-title">Protective device</div>
          <div className="grid c2">
            <Select
              label="Device"
              value={c.ocpd.type}
              className="span2"
              onChange={(v) =>
                set((x) => {
                  x.ocpd.type = v as OcpdType
                  const t = OCPD_TYPE[v as OcpdType]
                  if (!t.ratings.includes(x.ocpd.rating)) x.ocpd.rating = t.ratings.find((q) => q >= x.ocpd.rating) ?? t.ratings[t.ratings.length - 1]
                  if (v === 'RCBO') x.rcd = true
                })
              }
              options={OCPD_TYPES.map((o) => ({ value: o.id, label: `${o.label} — ${o.bs}` }))}
            />
            {dev.curves ? <Select label="Curve" value={c.ocpd.curve} onChange={(v) => set((x) => void (x.ocpd.curve = v))} options={['B', 'C', 'D']} /> : <div />}
            <Select label="Rating" value={c.ocpd.rating} onChange={(v) => set((x) => void (x.ocpd.rating = v))} options={dev.ratings.map((q) => ({ value: q, label: `${q} A` }))} />
            <Num label="Breaking capacity" unit="kA" value={c.ocpd.ka} min={0} required onChange={(v) => set((x) => void (x.ocpd.ka = v!))} />
            <div />
          </div>
          <div className="row wrap" style={{ gap: 14 }}>
            <Toggle label="RCD protected" checked={c.rcd} onChange={(v) => set((x) => void (x.rcd = v))} />
            <Toggle label="AFDD" checked={c.afdd} onChange={(v) => set((x) => void (x.afdd = v))} />
          </div>
          {c.rcd && (
            <div className="grid c2">
              <Select label="RCD type" value={c.rcdType} onChange={(v) => set((x) => void (x.rcdType = v as RcdType))} options={['AC', 'A', 'F', 'B']} />
              <Select label="IΔn" value={c.rcdIdn} onChange={(v) => set((x) => void (x.rcdIdn = v))} options={[10, 30, 100, 300, 500].map((q) => ({ value: q, label: `${q} mA` }))} />
            </div>
          )}

          <div className="section-title">Cable and installation method</div>
          <Select
            label="Cable"
            value={c.cable}
            onChange={(v) =>
              set((x) => {
                x.cable = v as CableTypeId
                normaliseCable(x)
              })
            }
            options={CABLE_TYPES.map((t) => ({ value: t.id, label: t.label }))}
            hint={`${cable.spec} · Table ${cable.table} · ${cable.temp} °C`}
          />
          <div className="grid c2">
            <Select
              label="Live conductors"
              value={c.csa}
              onChange={(v) =>
                set((x) => {
                  x.csa = v
                  normaliseCable(x)
                })
              }
              options={cable.sizes.map((s) => ({ value: s, label: `${s} mm²` }))}
            />
            {cable.cpc ? (
              <Select label="cpc (fixed by cable)" value={c.cpc} onChange={() => undefined} options={[{ value: c.cpc, label: `${c.cpc} mm²` }]} />
            ) : (
              <Select label="cpc" value={c.cpc} onChange={(v) => set((x) => void (x.cpc = v))} options={[1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95].map((s) => ({ value: s, label: `${s} mm²` }))} />
            )}
          </div>
          <Select
            label="Reference method"
            value={c.method}
            onChange={(v) => set((x) => void (x.method = v as RefMethod))}
            options={REF_METHODS.filter((m) => cable.methods.includes(m.id)).map((m) => ({ value: m.id, label: m.label }))}
            hint={REF_METHOD[c.method]?.detail}
          />
          <div className="row">
            <button
              className="btn sm"
              data-edit
              onClick={() => {
                const s = suggestCsa(p, c)
                if (s === undefined) toast('No standard size of this cable satisfies every check — change the method, device or cable type.')
                else if (s === c.csa) toast(`${c.csa} mm² is already the smallest size that passes`)
                else {
                  set((x) => {
                    x.csa = s
                    normaliseCable(x)
                  })
                  toast(`Cable set to ${s} mm²`)
                }
              }}
            >
              <Wand2 size={15} /> Auto-size cable
            </button>
            <span className="tiny faint">Smallest size that passes capacity, voltage drop and Zs.</span>
          </div>

          <div className="section-title">Design conditions</div>
          <div className="grid c2">
            <Num label="Design current Ib" unit="A" value={c.ib} dp={1} min={0} placeholder={`${autoIb.toFixed(0)} (auto)`} hint={load ? `Connected points ≈ ${(load / 1000).toFixed(1)} kW` : undefined} onChange={(v) => set((x) => void (x.ib = v), `ib${id}`)} />
            {isBuried(c) ? (
              <Num label="Ground temperature" unit="°C" value={c.groundTemp} placeholder="20 (usual)" hint="Of the soil round the buried cable" onChange={(v) => set((x) => void (x.groundTemp = v), `gnd${id}`)} />
            ) : (
              <Num label="Ambient temperature" unit="°C" value={c.ambient} required onChange={(v) => set((x) => void (x.ambient = v!), `amb${id}`)} />
            )}
            <Num label="Grouped circuits" value={c.grouped} min={1} required onChange={(v) => set((x) => void (x.grouped = Math.max(1, Math.round(v!))), `grp${id}`)} />
            <Num label="In thermal insulation" unit="mm" value={c.insulationMm} min={0} required hint="Length surrounded by insulation (0 = none)" onChange={(v) => set((x) => void (x.insulationMm = v!), `ins${id}`)} />
            <Select label="Cable route in model" value={c.route} onChange={(v) => set((x) => void (x.route = v))} options={ROUTES} />
            <Num label="Circuit length" unit="m" value={c.lengthOverride} dp={1} min={0} placeholder={`${r.totalLength.toFixed(1)} (model)`} hint="Leave empty to use the modelled route" onChange={(v) => set((x) => void (x.lengthOverride = v), `len${id}`)} />
            <Num label="Voltage drop limit" unit="%" value={c.maxVd} dp={1} min={0.5} placeholder={`${r.vdLimit} (default)`} onChange={(v) => set((x) => void (x.maxVd = v), `mvd${id}`)} />
          </div>
          <Text label="Notes" value={c.notes} area rows={2} onChange={(v) => set((x) => void (x.notes = v), `cnotes${id}`)} />
        </div>

        <div className="col gap12">
          <div className="section-title">Checks</div>
          <RingOpen circuitId={id} />
          <Issues r={r} />
          <div className="section-title">Working</div>
          <Working r={r} />
          <p className="tiny faint">
            Checked against {STANDARD} tables as built into this app. {points} point{points === 1 ? '' : 's'}, {r.totalLength.toFixed(1)} m of cable modelled. Always confirm the design against the current edition of the standard.
          </p>
        </div>
      </div>
    </Modal>
  )
}
