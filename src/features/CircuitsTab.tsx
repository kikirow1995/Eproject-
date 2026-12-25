import { ChevronRight, CircuitBoard, Play, Plus } from 'lucide-react'
import { useState } from 'react'
import { CABLE_TYPE, deviceShort, STANDARD } from '../elec/bs7671'
import { boardDemand, boardZdb, calcAll, incomingRating, turnedDown, type Demand } from '../elec/calc'
import { isAway } from '../model/away'
import { circuitRef, sameWay, waysUsed } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import { boardSaid } from '../model/supply'
import type { Board, ID } from '../model/types'
import { mainWords, wayRef, waysOf, type Way } from '../model/ways'
import { Empty, fmtOhm, StatusChip, useIsPhone } from '../ui/kit'
import { BoardSheet } from './BoardEditor'
import { CircuitEditor } from './CircuitEditor'
import { NewCircuitModal } from './NewCircuit'
import { limitOhm } from './Reading'
import { SupplyCard, SupplyModal } from './Supply'
import { CompanyStrip } from '../ui/Company'
import { Heed } from '../ui/Heed'
import { FuseBoard } from './FuseBoard'
import { UndoRedo } from '../ui/Undo'
import './circuits.css'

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

/** How many spare ways are listed before the rest are only counted. */
const SPARE = 12

/** The ways of a board with nothing on them: pressing one starts a circuit there. */
function SpareWays({ b, onAdd }: { b: Board; onAdd: (w: Way) => void }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const [all, setAll] = useState(false)
  const spare = waysOf(p, b).filter((w) => !w.c)
  if (!spare.length) return null
  const shown = all || spare.length <= SPARE + 1 ? spare : spare.slice(0, SPARE)
  return (
    <div className="spare-ways">
      <span className="small muted">Spare</span>
      {shown.map((w) =>
        ro ? (
          <span key={wayRef(b, w)} className="small mono">
            {wayRef(b, w)}
          </span>
        ) : (
          <button key={wayRef(b, w)} className="btn sm mono" onClick={() => onAdd(w)} aria-label={`New circuit on way ${wayRef(b, w)}`} title={`New circuit on way ${wayRef(b, w)}`}>
            {wayRef(b, w)}
          </button>
        ),
      )}
      {shown.length < spare.length && (
        <button className="btn sm ghost" onClick={() => setAll(true)}>
          and {spare.length - shown.length} more
        </button>
      )}
    </div>
  )
}

export function CircuitsTab() {
  // somebody looking at a copy has the board as it is on their wall, and all of this behind it
  const copy = useStore((s) => !!s.project?.shared || !!s.ui.viewAs)
  const [figures, setFigures] = useState(false)
  return copy && !figures ? <FuseBoard onFigures={() => setFigures(true)} /> : <Circuits onPlain={copy ? () => setFigures(false) : undefined} />
}

function Circuits({ onPlain }: { /** Back to the board as a customer has it. */ onPlain?: () => void }) {
  const p = useProject()
  const ui = useUi()
  const { setUi } = useStore.getState()
  const phone = useIsPhone()
  const ro = useStore(readOnly)
  const res = calcAll(p)
  const [adding, setAdding] = useState<{ boardId?: ID; at?: Way } | null>(null)
  const [board, setBoard] = useState<ID>()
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
        {onPlain && (
          <button className="btn" onClick={onPlain}>
            Fuse board
          </button>
        )}
        <button className="btn" onClick={() => setUi({ labId: 'home' })} title="Diagrams you can switch on and watch working" data-tour="lab-open">
          <Play size={16} /> <span className="desk-only">Working diagrams</span>
          <span className="phone-only">Diagrams</span>
        </button>
        <button className="btn primary" data-edit onClick={() => setAdding({})}>
          <Plus size={16} /> Circuit
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          <CompanyStrip phone />
          <SupplyCard p={p} onOpen={() => setUi({ supplySheet: true })} />

          {p.boards.length === 0 && (
            <div className="card">
              <Empty icon={<CircuitBoard size={26} />} title="No boards yet" text="Place the consumer unit on the plan. Then tap sockets, lights and the rest into place with Electrics: each one goes onto the right circuit by itself, and the circuits appear here.">
                <button className="btn primary" data-edit onClick={() => useStore.getState().jump({ tab: 'model', mode: '2d', face: 'plan', tool: 'board' })}>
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
            // a meter or an isolator on its own only stands on the way to a board
            const holds = cs.length > 0 || (b.kind !== 'meter' && b.kind !== 'isolator')
            const facts = [
              holds ? `${ways.used} of ${ways.of} ways used` : '',
              // straight off the supply it is the Ze on the card above, unless it has been measured
              z.missing ? 'its sub-main is not wired yet' : z.source === 'origin' ? '' : `Zdb ${fmtOhm(z.z)} Ω ${z.source === 'measured' ? 'measured' : 'worked out'}`,
              // the main switch a new board starts with is nobody's word yet
              boardSaid(b) ? mainWords(b) : '',
              boardSaid(b) && b.spd ? `surge protection ${b.spdType}` : '',
            ].filter(Boolean)
            // the warning under it says the same, for as long as it has not been put away
            const told = over && !isAway(p, `b:demand:${b.id}`, 'b:demand')
            return (
              <div key={b.id} className="col gap8">
                <div className="board-head">
                  <button type="button" className="board-name" onClick={() => setBoard(b.id)} title="The board itself: what is in it, what is read at it, and the chart for its door">
                    <h2 className="ellipsis">{b.name}</h2>
                    <ChevronRight size={18} />
                  </button>
                  <span className="small muted board-facts">{facts.join(' · ')}</span>
                  {holds && !told && cs.length > 0 && (
                    <span className="chip" title={`Estimated maximum demand after diversity${b.phases === 3 ? ' on the busiest phase' : ''}, against the device that feeds this board`}>
                      Demand about {dem.diversified.toFixed(0)} A{b.phases === 3 ? ' a phase' : ''}{limit !== undefined ? ` of ${limit} A` : ''}
                    </span>
                  )}
                  {holds && (
                    <button className="btn sm board-add" data-edit onClick={() => setAdding({ boardId: b.id })}>
                      <Plus size={14} /> Add
                    </button>
                  )}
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
                {!holds ? null : cs.length === 0 ? (
                  <div className="card row wrap">
                    <span className="muted small grow">No circuits on this board yet. Put sockets, lights and the rest on the plan and they appear by themselves, or start one here.</span>
                    <button className="btn sm" data-edit onClick={() => useStore.getState().jump({ tab: 'model', mode: '2d', face: 'plan', tool: 'point', autoWire: true })}>
                      Go to the plan
                    </button>
                    <button className="btn sm" data-edit onClick={() => setAdding({ boardId: b.id })}>
                      <Plus size={14} /> First circuit
                    </button>
                  </div>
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
                            {deviceShort(c.ocpd)} · {CABLE_TYPE[c.cable].short} {c.csa}/{c.cpc} mm² · {c.method} · {r.lengthSource === 'none' ? 'no length' : `${r.totalLength.toFixed(0)} m`}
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
                                {deviceShort(c.ocpd)}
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
                {cs.length > 0 && <SpareWays b={b} onAdd={(at) => setAdding({ boardId: b.id, at })} />}
              </div>
            )
          })}
          {p.boards.length > 0 && <p className="tiny faint">Tap a circuit to {ro ? 'see its details' : 'edit it'} and see the working. Checks follow {STANDARD}; demand figures are estimates for guidance.</p>}
        </div>
      </div>
      {ui.circuitDetail && <CircuitEditor id={ui.circuitDetail} onClose={() => setUi({ circuitDetail: undefined })} />}
      {board && <BoardSheet id={board} onClose={() => setBoard(undefined)} />}
      {adding && <NewCircuitModal {...adding} onClose={() => setAdding(null)} onCreated={(id) => setUi({ circuitDetail: id })} />}
      {ui.supplySheet && <SupplyModal onClose={() => setUi({ supplySheet: undefined })} />}
    </>
  )
}
