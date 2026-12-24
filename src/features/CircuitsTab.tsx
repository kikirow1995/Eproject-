import { CircuitBoard, Play, Plus, Zap } from 'lucide-react'
import { useRef, useState } from 'react'
import { CABLE_TYPE, STANDARD } from '../elec/bs7671'
import { boardDemand, boardZdb, calcAll, incomingRating, turnedDown, zeOf, type Demand } from '../elec/calc'
import { reworkZs } from '../elec/readings'
import { circuitRef, defaultSupply, sameWay, waysUsed } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Earthing, ID, Supply } from '../model/types'
import { Empty, fmtOhm, Modal, Num, Select, StatusChip, Text, Toggle, useIsPhone } from '../ui/kit'
import { CircuitEditor } from './CircuitEditor'
import { NewCircuitModal } from './NewCircuit'
import { limitOhm } from './Reading'
import { CompanyStrip } from '../ui/Company'
import { Heed } from '../ui/Heed'
import { UndoRedo } from '../ui/Undo'

const EARTHING: Earthing[] = ['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT', 'TN-C', 'IT']

export function SupplyModal({ onClose }: { onClose: () => void }) {
  const p = useProject()
  const s = p.supply
  const set = (fn: (x: Supply) => void, key?: string) => useStore.getState().mutate((d) => fn(d.supply), key)
  /** The Ze there was on the supplier's earth, and on an electrode, for as long as this is open: changed over and back again, it is there still. */
  const was = useRef<{ rod?: number; theirs?: number }>({})
  const setEarthing = (v: Earthing) => {
    const now = s.earthing === 'TT' ? 'rod' : 'theirs'
    const next = v === 'TT' ? 'rod' : 'theirs'
    if (now === next) return set((x) => void (x.earthing = v))
    was.current[now] = s.ze
    // one says nothing about the other: it is a different way back for a fault
    const start = defaultSupply().ze
    const ze = was.current[next] ?? start
    useStore.getState().mutate((d) => {
      d.supply.earthing = v
      d.supply.ze = ze
      reworkZs(d)
    })
    if (s.ze !== start && s.ze !== ze) useStore.getState().toastUndo(`The Ze of ${fmtOhm(s.ze)} Ω was for ${now === 'rod' ? 'your own electrode' : 'the supplier’s earth'}, so it has been ${ze === start ? 'taken off. Put in the one you measure now' : 'changed back'}`)
  }
  return (
    <Modal title="Supply characteristics and earthing" wide onClose={onClose}>
      <div className="col gap12">
        <div className="grid c3">
          <Select label="Earthing arrangement" value={s.earthing} onChange={setEarthing} options={EARTHING} />
          <Select
            label="Phases"
            value={s.phases}
            onChange={(v) => set((x) => void (x.phases = v as 1 | 3))}
            options={[
              { value: 1, label: 'Single-phase, 2-wire' },
              { value: 3, label: 'Three-phase, 4-wire' },
            ]}
          />
          <Num label="Nominal voltage U0" unit="V" value={s.u0} required onChange={(v) => set((x) => void (x.u0 = v!), 'su0')} />
          <Num label="External loop impedance Ze" unit="Ω" value={s.ze} dp={2} min={0} required onChange={(v) => useStore.getState().mutate((d) => (void (d.supply.ze = v!), reworkZs(d)), 'sze')} />
          <Num label="Prospective fault current Ipf" unit="kA" value={s.pfc} dp={2} min={0} required onChange={(v) => set((x) => void (x.pfc = v!), 'spfc')} />
          <Num label="Frequency" unit="Hz" value={s.frequency} required onChange={(v) => set((x) => void (x.frequency = v!), 'sf')} />
        </div>
        <div className="section-title">Supply protective device</div>
        <div className="grid c3">
          <Text label="BS (EN)" value={s.fuseBs} onChange={(v) => set((x) => void (x.fuseBs = v), 'sfb')} />
          <Text label="Type" value={s.fuseType} onChange={(v) => set((x) => void (x.fuseType = v), 'sft')} />
          <Num label="Rating" unit="A" value={s.fuseRating} required onChange={(v) => set((x) => void (x.fuseRating = v!), 'sfr')} />
        </div>
        <div className="section-title">Conductors and bonding</div>
        <div className="grid c3">
          <Num label="Meter tails" unit="mm²" value={s.tailsCsa} required onChange={(v) => set((x) => void (x.tailsCsa = v!), 'st')} />
          <Num label="Earthing conductor" unit="mm²" value={s.earthCsa} required onChange={(v) => set((x) => void (x.earthCsa = v!), 'se')} />
          <Num label="Main bonding" unit="mm²" value={s.bondCsa} required onChange={(v) => set((x) => void (x.bondCsa = v!), 'sb')} />
        </div>
        <div className="row wrap" style={{ gap: 16 }}>
          <Toggle label="Water" checked={s.bondWater} onChange={(v) => set((x) => void (x.bondWater = v))} />
          <Toggle label="Gas" checked={s.bondGas} onChange={(v) => set((x) => void (x.bondGas = v))} />
          <Toggle label="Oil" checked={s.bondOil} onChange={(v) => set((x) => void (x.bondOil = v))} />
          <Toggle label="Structural steel" checked={s.bondSteel} onChange={(v) => set((x) => void (x.bondSteel = v))} />
        </div>
        <Text label="Other bonded services" value={s.bondOther} onChange={(v) => set((x) => void (x.bondOther = v), 'sbo')} />
        {(s.earthing === 'TT' || s.earthing === 'IT') && (
          <div className="grid c2">
            <Text label="Earth electrode type" value={s.electrodeType} placeholder="e.g. Rod" onChange={(v) => set((x) => void (x.electrodeType = v), 'set')} />
            <Num label="Electrode resistance RA" unit="Ω" value={s.electrodeRa} dp={1} min={0} onChange={(v) => useStore.getState().mutate((d) => (void (d.supply.electrodeRa = v), reworkZs(d)), 'sra')} />
          </div>
        )}
        {s.earthing === 'TT' && (
          <Heed k="s:tt" level={zeOf(p).from === 'none' || (s.electrodeRa ?? 0) > 200 ? 'warn' : 'info'} title="Supply" text="What the Zs figures on a TT supply rest on.">
              {zeOf(p).from === 'none'
                ? 'On a TT supply the earth is your own electrode. Enter RA, or a measured Ze: until then the Zs figures are not to be relied on.'
                : zeOf(p).from === 'electrode'
                  ? 'RA is used as the loop impedance at the origin, until a measured Ze is entered.'
                  : 'The Ze entered is used for every Zs.'}
              {(s.electrodeRa ?? 0) > 200 ? ' Over 200 Ω an electrode may not stay steady as the ground dries out: test it again, or add to it (411.5.3).' : ''}
          </Heed>
        )}
        <div className="grid c2">
          <Text label="Distributor" value={s.dno} onChange={(v) => set((x) => void (x.dno = v), 'sdno')} />
          <Text label="MPAN" value={s.mpan} onChange={(v) => set((x) => void (x.mpan = v), 'smpan')} />
        </div>
        <Toggle label="Supply polarity confirmed" checked={s.polarityConfirmed} onChange={(v) => set((x) => void (x.polarityConfirmed = v))} />
        <p className="tiny faint">Ze and Ipf feed every Zs and fault-current check in the job, and are carried onto certificates.</p>
      </div>
    </Modal>
  )
}

/** What the chargers with load management come down to, in a line. */
function managedLine(d: Demand): string | undefined {
  const t = turnedDown(d)
  if (!t) return undefined
  const what = t.count > 1 ? 'Car chargers' : 'Car charger'
  // below 6 A a charger cannot run at all: it waits
  return t.to < 6 ? `${what} paused when everything else is on, to stay within the supply.` : `${what} turned down to ${Math.floor(t.to)} A${t.count > 1 ? ' between them' : ''} when everything else is on.`
}

/** The load on each phase of a three-phase board, to see how evenly it is shared. */
function PhaseLoad({ d, limit }: { d: Demand; limit?: number }) {
  const phases = ['L1', 'L2', 'L3'] as const
  const top = Math.max(limit ?? 0, ...phases.map((k) => d.perPhase[k]), 1)
  return (
    <div className="phase-load" title="After-diversity load on each phase">
      {phases.map((k) => [
        <b key={k}>{k}</b>,
        <div key={`${k}b`} className={`bar ${limit && d.perPhase[k] > limit + 0.5 ? 'warn' : ''}`}>
          <i style={{ width: `${(d.perPhase[k] / top) * 100}%` }} />
        </div>,
        <span key={`${k}a`} className="mono">
          {d.perPhase[k].toFixed(0)} A
        </span>,
      ])}
    </div>
  )
}

export function CircuitsTab() {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const phone = useIsPhone()
  const ro = useStore(readOnly)
  const res = calcAll(p)
  const [adding, setAdding] = useState<ID | 'any' | null>(null)
  const [supply, setSupply] = useState(false)
  const fails = [...res.values()].filter((r) => r.status === 'fail').length
  const warns = [...res.values()].filter((r) => r.status === 'warn').length
  const bare = [...res.values()].filter((r) => r.status === 'open').length

  return (
    <>
      <div className="topbar">
        <div className="title grow ellipsis">Circuits</div>
        {p.circuits.length > 0 && (
          <span className="row desk-only" style={{ gap: 6 }}>
            {fails > 0 && <span className="chip bad">{fails} failing</span>}
            {warns > 0 && <span className="chip warn">{warns} to check</span>}
            {bare > 0 && <span className="chip">{bare} not wired yet</span>}
            {fails + warns + bare === 0 && <span className="chip ok">All checks pass</span>}
          </span>
        )}
        <UndoRedo />
        <button className="btn" onClick={() => setUi({ labId: 'home' })} title="Diagrams you can switch on and watch working" data-tour="lab-open">
          <Play size={16} /> <span className="desk-only">Working diagrams</span>
          <span className="phone-only">Diagrams</span>
        </button>
        <button className="btn primary" data-edit onClick={() => setAdding('any')}>
          <Plus size={16} /> Circuit
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          <CompanyStrip phone />
          <button className="card click row wrap" style={{ textAlign: 'left', gap: 18 }} onClick={() => setSupply(true)}>
            <div className="proj-ico">
              <Zap size={18} />
            </div>
            <div className="stat">
              <span className="tiny muted">Earthing</span>
              <b style={{ fontSize: 15 }}>{p.supply.earthing}</b>
            </div>
            <div className="stat">
              <span className="tiny muted">Supply</span>
              <b style={{ fontSize: 15 }}>
                {p.supply.phases === 3 ? '400/230 V 3-phase' : `${p.supply.u0} V 1-phase`}
              </b>
            </div>
            <div className="stat">
              <span className="tiny muted">{zeOf(p).from === 'electrode' ? 'RA (electrode)' : 'Ze'}</span>
              <b style={{ fontSize: 15 }}>{zeOf(p).from === 'none' ? 'not entered' : `${fmtOhm(zeOf(p).z)} Ω`}</b>
            </div>
            <div className="stat">
              <span className="tiny muted">Ipf</span>
              <b style={{ fontSize: 15 }}>{p.supply.pfc} kA</b>
            </div>
            <div className="stat">
              <span className="tiny muted">Main fuse</span>
              <b style={{ fontSize: 15 }}>{p.supply.fuseRating} A</b>
            </div>
          </button>

          {p.boards.length === 0 && (
            <div className="card">
              <Empty icon={<CircuitBoard size={26} />} title="No boards yet" text="Place the consumer unit on the plan. Then tap sockets, lights and the rest into place with Electrics: each one goes onto the right circuit by itself, and the circuits appear here.">
                <button className="btn primary" data-edit onClick={() => useStore.getState().jump({ tab: 'model', mode: '2d', tool: 'board' })}>
                  Place a board
                </button>
              </Empty>
            </div>
          )}

          {p.boards.map((b) => {
            const cs = p.circuits.filter((c) => c.boardId === b.id).sort((a, c) => a.way - c.way)
            const twice = [...new Set(cs.filter((c) => sameWay(p, c).length).map((c) => circuitRef(p, c)))]
            const z = boardZdb(p, b)
            const dem = boardDemand(p, b.id)
            const most = incomingRating(p, b.id)
            const limit = most !== undefined && isFinite(most) ? most : undefined
            const over = limit !== undefined && dem.diversified > limit + 0.5
            const ways = waysUsed(p, b)
            const managed = managedLine(dem)
            return (
              <div key={b.id} className="col gap8">
                <div className="row wrap">
                  <span className="chip accent">DB</span>
                  <h2 className="ellipsis" style={{ cursor: 'pointer' }} onClick={() => useStore.getState().goTo({ t: 'board', id: b.id })}>
                    {b.name}
                  </h2>
                  <span className="small muted">
                    {ways.used}/{ways.of} ways · Zdb {z.missing ? '— (sub-main not wired)' : `${fmtOhm(z.z)} Ω (${z.source})`} · {b.mainRating} A {b.mainType}
                    {b.spd ? ` · SPD ${b.spdType}` : ''}
                  </span>
                  <span className="grow" />
                  <span className={`chip ${over ? 'warn' : ''}`} title={`Estimated maximum demand after diversity${b.phases === 3 ? ' on the busiest phase' : ''}, against the device that feeds this board`}>
                    Demand ≈ {dem.diversified.toFixed(0)} A{b.phases === 3 ? ' a phase' : ''}{limit !== undefined ? ` of ${limit} A` : ''}
                  </span>
                  <button className="btn sm" data-edit onClick={() => setAdding(b.id)}>
                    <Plus size={14} /> Add
                  </button>
                </div>
                {b.phases === 3 && cs.length > 0 && <PhaseLoad d={dem} limit={limit} />}
                {over && (
                  <Heed k={`b:demand:${b.id}`} kind="b:demand" level="warn" title={b.name} text={`Estimated demand ${dem.diversified.toFixed(0)} A is above the ${limit} A that feeds this board.`}>
                      <b>Estimated demand {dem.diversified.toFixed(0)} A is above the {limit} A that feeds this board.</b> The estimate uses simple On-Site Guide style diversity, which is cautious. Assess the real load.
                      {dem.plainEv ? ' The car charger is counted in full: load management would bring this down. If it has it, switch it on in the charger’s circuit.' : ''}
                      {managed ? ` ${managed}` : ''}
                  </Heed>
                )}
                {!over && managed && (
                  <Heed k={`b:managed:${b.id}`} level="info" title={b.name} text={managed} />
                )}
                {ways.used > ways.of && (
                  <Heed k={`b:ways:${b.id}`} kind="b:ways" level="warn" title={b.name} text={`${ways.used} ways are used, and this board has ${ways.of}.`}>
                      <b>{ways.used} ways are used, and this board has {ways.of}.</b> {b.phases === 3 ? `That is ${b.ways} ways on each of three phases. ` : ''}Fit a bigger board, or put the number of ways right on it.
                  </Heed>
                )}
                {!b.spd && b.fedBy === 'origin' && cs.length > 0 && (
                  <Heed k={`b:spd:${b.id}`} kind="b:spd" level="info" reg="443.4.1" title={b.name} text="No surge protection (SPD) on this board. New work needs it unless the customer accepts the risk of damage: note down what was decided." />
                )}
                {twice.length > 0 && (
                  <Heed k={`b:twice:${b.id}`} level="info" title={b.name} text={`${twice.length === 1 ? `Way ${twice[0]} has` : `Ways ${twice.slice(0, -1).join(', ')} and ${twice[twice.length - 1]} have`} more than one circuit. Open a circuit to give it a number of its own.`} />
                )}
                {cs.length === 0 ? (
                  <div className="card muted small">No circuits on this board yet.</div>
                ) : phone ? (
                  <div className="col gap4">
                    {cs.map((c) => {
                      const r = res.get(c.id)!
                      return (
                        <button key={c.id} className="card tight click col gap4" style={{ textAlign: 'left', borderLeft: `3px solid ${c.color}` }} onClick={() => setUi({ circuitDetail: c.id })}>
                          <div className="row">
                            <b className="grow ellipsis">
                              {circuitRef(p, c)}. {c.name}
                            </b>
                            <StatusChip status={r.status} />
                          </div>
                          <div className="small muted">
                            {c.ocpd.type} {c.ocpd.curve}
                            {c.ocpd.rating} · {CABLE_TYPE[c.cable].short} {c.csa}/{c.cpc} mm² · {c.method} · {r.lengthSource === 'none' ? 'no length' : `${r.totalLength.toFixed(0)} m`}
                          </div>
                          <div className="small mono">
                            VD {r.vdPct !== undefined ? `${r.vdPct.toFixed(1)} %` : '—'} · Zs {r.lengthSource === 'none' ? '—' : fmtOhm(r.zsDesign)} / {limitOhm(r.zsMax)} Ω · Iz {r.Iz?.toFixed(0) ?? '—'} A
                          </div>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th>Way</th>
                          <th>Circuit</th>
                          <th>Device</th>
                          <th>Cable</th>
                          <th>Method</th>
                          <th className="num">Points</th>
                          <th className="num">Length</th>
                          <th className="num">Ib / In / Iz</th>
                          <th className="num">VD</th>
                          <th className="num">Zs / max</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cs.map((c) => {
                          const r = res.get(c.id)!
                          return (
                            <tr key={c.id} className="click" onClick={() => setUi({ circuitDetail: c.id })}>
                              <td className="mono">{circuitRef(p, c)}</td>
                              <td>
                                <span className="row">
                                  <span className="swatch" style={{ background: c.color }} />
                                  <b>{c.name}</b>
                                </span>
                              </td>
                              <td>
                                {c.ocpd.type} {OCPD_SHORT(c)}
                                {c.rcd && c.ocpd.type !== 'RCBO' ? ` + RCD` : ''}
                                {c.afdd ? ' + AFDD' : ''}
                              </td>
                              <td>
                                {CABLE_TYPE[c.cable].short} {c.csa}/{c.cpc}
                              </td>
                              <td>{c.method}</td>
                              <td className="num">{p.points.filter((x) => x.circuitId === c.id).length}</td>
                              <td className="num">{r.lengthSource === 'none' ? '—' : `${r.totalLength.toFixed(1)} m`}</td>
                              <td className="num">
                                {r.Ib.toFixed(0)} / {r.In} / {r.Iz?.toFixed(0) ?? '—'}
                              </td>
                              <td className="num" title={r.vdUpPct > 0.005 ? `${r.vdUpPct.toFixed(2)} % of this is lost before the board` : undefined} style={{ color: r.vdPct !== undefined && r.vdPct > r.vdLimit ? 'var(--bad)' : undefined }}>
                                {r.vdPct !== undefined ? `${r.vdPct.toFixed(2)} %` : '—'}
                              </td>
                              <td className="num" title={r.zsMax === undefined ? 'Not checked: the maximum comes from the maker' : undefined} style={{ color: r.checks.zs === 'fail' ? 'var(--bad)' : undefined }}>
                                {r.lengthSource === 'none' ? '—' : fmtOhm(r.zsDesign)} / {limitOhm(r.zsMax)}
                              </td>
                              <td>
                                <StatusChip status={r.status} />
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          })}
          {p.boards.length > 0 && <p className="tiny faint">Tap a circuit to {ro ? 'see its details' : 'edit it'} and see the working. Checks follow {STANDARD}; demand figures are estimates for guidance.</p>}
        </div>
      </div>
      {ui.circuitDetail && <CircuitEditor id={ui.circuitDetail} onClose={() => setUi({ circuitDetail: undefined })} />}
      {adding && <NewCircuitModal boardId={adding === 'any' ? undefined : adding} onClose={() => setAdding(null)} onCreated={(id) => setUi({ circuitDetail: id })} />}
      {supply && <SupplyModal onClose={() => setSupply(false)} />}
    </>
  )
}

const OCPD_SHORT = (c: { ocpd: { type: string; curve: string; rating: number } }) => (c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? `${c.ocpd.curve}${c.ocpd.rating}` : `${c.ocpd.rating} A`)
