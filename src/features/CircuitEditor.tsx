import { Activity, Calculator, Copy, Eye, Link2, Network, Plus, Ruler, Trash2, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { CABLE_TYPE, CABLE_TYPES, OCPD_TYPE, OCPD_TYPES, REF_METHOD, REF_METHODS, STANDARD, isOpen, lengthFrom, noZs, readingText, setDevice } from '../elec/bs7671'
import { calcAll, checkRing, designCurrent, isBuried, issueKey, issueKind, r1r2Read, suggestSize, type CircuitResult } from '../elec/calc'
import { plateLoad } from '../elec/load'
import { onlyMeasured } from '../elec/readings'
import { nodeName } from '../elec/routes'
import { ToForm } from '../certs/ToForm'
import { CIRCUIT_COLORS, CIRCUIT_KIND_LABEL } from '../model/catalog'
import { deleteCircuit } from '../model/actions'
import { ROUTES } from '../model/legs'
import { circuitRef, duplicateCircuit, joinRingGap, moveCircuit, nextSlot, ringGap, sameWay, setCable, setCircuitKind } from '../model/ops'
import { useProject, useStore } from '../model/store'
import { nameByPlace, roomsServed } from '../model/ways'
import { NotesOn } from './NoteBits'
import { placeOn, showCircuit, toCircuit, toTests } from './onPlan'
import { PlateBoxes } from './Plate'
import { limitOhm } from './Reading'
import { calculateFor } from './tools/job'
import { LightingMethod, RingOffer, RingOpen } from './Wiring'
import type { CableTypeId, Circuit, CircuitKind, ID, OcpdType, RcdType, ReadingKey, RefMethod } from '../model/types'
import { CircuitChip, Heed, setNotToScale } from '../ui/Heed'
import { fmtOhm, Modal, Num, Select, StatusChip, Text, Toggle } from '../ui/kit'
import './circuits.css'

const f1 = (n: number | undefined, dp = 1) => (n === undefined || !isFinite(n) ? '—' : n.toFixed(dp))

/** The calculation laid out the way you would write it on paper. */
export function Working({ r }: { r: CircuitResult }) {
  const c = r.circuit
  const cable = CABLE_TYPE[c.cable]
  // a ring shares its load between two legs: each needs 20 A of its cable, not the rating of the device
  const ring = c.kind === 'ring' || !!r.looped
  const need = ring ? 20 : r.In
  // a customer has the working as it is, and not what the app makes of it
  const theirs = useStore((s) => !!s.project?.shared)
  const capOk = r.checks.capacity === 'pass'
  const vdOk = r.checks.vd !== 'fail'
  const none = r.lengthSource === 'none'
  // what has been read on it, beside what it was expected to read
  const got = onlyMeasured(c.test ?? {})
  const beside = (k: ReadingKey & ('r1r2' | 'zs' | 'r1' | 'rn' | 'r2')) => (got[k] === undefined ? null : <b> · {readingText('ohm', got[k])} Ω read</b>)
  return (
    <div className="col gap12">
      <div className="work">
        <div className="row between">
          <b>Current-carrying capacity</b>
          {!theirs && <StatusChip status={r.checks.capacity} />}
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
          {r.Cf !== 1 ? ` × Cf ${r.Cf} for a rewireable fuse` : ''}
          {r.Cc !== 1 ? ` × Cc ${r.Cc} for a cable in the ground` : ''}
        </div>
        {!theirs && (
          <div className={`bar ${capOk ? (r.Iz && need / r.Iz > 0.9 ? 'warn' : '') : 'bad'}`}>
            <i style={{ width: `${Math.min(100, r.Iz ? (need / r.Iz) * 100 : 100)}%` }} />
          </div>
        )}
      </div>

      <div className="work">
        <div className="row between">
          <b>Voltage drop</b>
          {!theirs && <StatusChip status={r.checks.vd} label={r.checks.vd === 'open' ? 'No length' : undefined} />}
        </div>
        <div className="eq">
          {f1(r.vd, 2)} V{r.vdUpPct > 0.005 && r.vdPct !== undefined ? ` = ${f1(r.vdPct - r.vdUpPct, 2)} %, and ${f1(r.vdUpPct, 2)} % before the board` : ''} = {f1(r.vdPct, 2)} % <span className="muted">(limit {r.vdLimit} %)</span>
        </div>
        <div className="tiny muted">
          {f1(r.mv, 2)} mV/A/m × I<sub>b</sub> {f1(r.Ib)} A × {f1(r.dropLength)} m ÷ 1000
          {ring ? ' — a ring is fed both ways, so its furthest point counts as a quarter of the way round' : ''}
          {r.ring?.spur ? `, with ${f1(r.ring.spur.m)} m of spur carrying ${f1(Math.min(r.ring.spur.amps, r.Ib), 0)} A` : ''}
          {r.dropLength > r.designLength + 0.05 && c.kind === 'lighting' ? ` — ${f1(r.designLength)} m to the furthest light, and its share of the way down to the switch and back` : ''} · length from {r.lengthSource === 'manual' ? 'your measurement' : r.lengthSource === 'model' ? 'the drawing' : 'nothing yet'}
          {r.upMissing?.drop ? (theirs ? '. The share of the sub-main to this board is not in it' : '. The sub-main to this board is not wired yet, so its share is left out') : ''}
        </div>
        {!theirs && (
          <div className={`bar ${vdOk ? ((r.vdPct ?? 0) / r.vdLimit > 0.85 ? 'warn' : '') : 'bad'}`}>
            <i style={{ width: `${Math.min(100, ((r.vdPct ?? 0) / r.vdLimit) * 100)}%` }} />
          </div>
        )}
      </div>

      <div className="work">
        <div className="row between">
          <b>Earth fault loop impedance</b>
          {!theirs && <StatusChip status={r.checks.zs} label={none ? 'No length' : r.zsMax === undefined ? 'Not checked' : undefined} />}
        </div>
        <div className="eq">
          Z<sub>s</sub> {none ? '—' : fmtOhm(r.zsDesign)} Ω {r.zsMax === undefined ? <span className="muted">with nothing to check it against: the maximum comes from the maker</span> : <>≤ {limitOhm(r.zsMax)} Ω <span className="muted">max for {r.within} s{r.zsByRcd ? ' (by RCD)' : ''}</span></>}
        </div>
        <div className="tiny muted">
          Z<sub>db</sub> {fmtOhm(r.zdbHot)} Ω ({r.zdbSource}{r.zdbHot > r.zdb + 0.005 ? `; ${fmtOhm(r.zdb)} Ω cold` : ''}) + (R1+R2) {fmtOhm(r.r1r2)} Ω × {cable.temp === 90 ? '1.28' : '1.20'} at {cable.temp} °C. Conductors {r.r1m.toFixed(2)} + {r.r2m.toFixed(2)} mΩ/m.
          {r.upMissing?.z ? (theirs ? ' The part of the sub-main to this board is not in Zdb.' : ' The sub-main to this board is not wired yet, so its part of Zdb is left out.') : ''}
        </div>
        <dl className="kv figs" style={{ marginTop: 4 }}>
          <dt>Expect to measure R1+R2</dt>
          <dd>
            {none ? '—' : fmtOhm(r1r2Read(r))} Ω{beside('r1r2')}
          </dd>
          <dt>Expect to measure Zs</dt>
          <dd>
            {none ? '—' : fmtOhm(r.zsExpected)} Ω{beside('zs')}
          </dd>
          <dt>Measured Zs must not exceed</dt>
          <dd>{limitOhm(r.zsMaxMeasured)} Ω</dd>
          {r.cpcMin !== undefined && (
            <>
              <dt>Minimum cpc (adiabatic)</dt>
              <dd>{r.cpcMin.toFixed(2)} mm²</dd>
            </>
          )}
          <dt>Fault current at the board, against the device</dt>
          <dd>
            {r.ipf.toFixed(1)} kA / {c.ocpd.ka ? `${c.ocpd.ka} kA` : '—'}
          </dd>
        </dl>
      </div>

      {r.ring && (
        <div className="work">
          <b>Ring final continuity (expected)</b>
          <dl className="kv figs" style={{ marginTop: 4 }}>
            <dt>Loop length</dt>
            <dd>{r.ring.loop.toFixed(1)} m</dd>
            <dt>r1 / rn end to end</dt>
            <dd>
              {fmtOhm(r.ring.r1)} Ω{beside('r1')}
            </dd>
            <dt>r2 end to end</dt>
            <dd>
              {fmtOhm(r.ring.r2)} Ω{beside('r2')}
            </dd>
            <dt>L–N cross-connected at each socket</dt>
            <dd>{fmtOhm(r.ring.crossLN)} Ω</dd>
            <dt>L–cpc cross-connected (R1+R2)</dt>
            <dd>{fmtOhm(r.ring.crossLE)} Ω</dd>
            {r.ring.spur && (
              <>
                <dt>The same at the end of its {f1(r.ring.spur.m)} m spur: L–N, L–cpc</dt>
                <dd>
                  {fmtOhm(r.ring.spur.ln)} Ω, {fmtOhm(r.ring.spur.le)} Ω
                </dd>
              </>
            )}
          </dl>
          {(theirs ? [] : checkRing(r)).map((x, i) => (
            <div key={i} className={`issue ${x.level === 'pass' ? 'info' : x.level}`} style={{ marginTop: 6 }}>
              {x.text}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** `plain`: a sum done on its own, that belongs to no job. */
export function Issues({ r, plain }: { r: CircuitResult; plain?: boolean }) {
  const p = useStore((s) => s.project)
  if (p?.shared && !plain) return null
  if (r.issues.length === 0 && r.status === 'pass') return <div className="issue info">{r.away.length ? `Nothing left to look at: ${r.away.length} thing${r.away.length === 1 ? '' : 's'} put away. ${r.away.length === 1 ? 'It is' : 'They are'} listed at the end of Notes.` : 'All design checks pass for this circuit.'}</div>
  return (
    <div className="col gap4">
      {r.issues.filter((i) => plain || i.code !== 'looped').map((i) => plain || !p ? (
        <div key={issueKey('', i)} className={`issue ${i.level}`}>
          <div className="grow">{i.text}</div>
          {i.reg && <span className="reg">{i.reg}</span>}
        </div>
      ) : (
        <Heed key={issueKey(r.circuit.id, i)} k={issueKey(r.circuit.id, i)} kind={issueKind(i)} measured={i.measured} level={i.level} reg={i.reg} title={`${circuitRef(p, r.circuit)}. ${r.circuit.name}`} text={i.text} />
      ))}
      {!plain && r.issues.some((i) => i.measured) && (
        <button type="button" className="btn sm scale-offer" onClick={() => setNotToScale(true)}>
          <Ruler size={15} /> Not drawn to scale? Stop checking the lengths on this drawing
        </button>
      )}
    </div>
  )
}

const KINDS = Object.entries(CIRCUIT_KIND_LABEL).map(([value, label]) => ({ value: value as CircuitKind, label }))

/** The length of a run from a reading taken on it. A ring is read end to end, or with its legs joined across, which reads a quarter of the way round. */
export function LengthFromReading({ c, onUse }: { c: Pick<Circuit, 'kind' | 'csa' | 'cpc'> & Partial<Pick<Circuit, 'test'>>; onUse?: (m: number) => void }) {
  const ring = c.kind === 'ring'
  // a length worked out from an expected figure would only say what is there already
  const t = onlyMeasured(c.test ?? {})
  const ways = ring
    ? [
        { id: 'r1', label: 'r1, line end to end', sizes: [c.csa], times: 1, had: t.r1 },
        { id: 'r2', label: 'r2, earth end to end', sizes: [c.cpc], times: 1, had: t.r2 },
        { id: 'r1r2', label: 'R1+R2 with the legs joined across', sizes: [c.csa, c.cpc], times: 4, had: t.r1r2 },
      ]
    : [
        { id: 'r1r2', label: 'R1+R2 at the far end', sizes: [c.csa, c.cpc], times: 1, had: t.r1r2 },
        { id: 'r2', label: 'R2 on its own', sizes: [c.cpc], times: 1, had: t.r2only },
      ]
  const [way, setWay] = useState(() => (ways.find((w) => w.had !== undefined && !isOpen(w.had)) ?? ways[0]).id)
  const [typed, setTyped] = useState<number>()
  const w = ways.find((x) => x.id === way) ?? ways[0]
  const had = isOpen(w.had) ? undefined : w.had
  const ohms = typed ?? had
  const m = ohms ? Math.round(lengthFrom(ohms, ...w.sizes) * w.times * 10) / 10 : undefined
  return (
    <div className="work col gap8">
      <div className="grid c2">
        <Select label="Reading" value={w.id} onChange={setWay} options={ways.map((x) => ({ value: x.id, label: x.label }))} />
        <Num label="Measured" unit="Ω" value={typed} dp={2} min={0} placeholder={had !== undefined ? `${had.toFixed(2)} recorded` : undefined} onChange={setTyped} />
      </div>
      <div className="row wrap">
        <span className="grow">
          About <b className="mono">{m === undefined ? '—' : `${m.toFixed(1)} m`}</b>
          {ring ? ' round the ring' : ''}
        </span>
        {onUse && (
          <button className="btn" data-edit disabled={!m} onClick={() => m && onUse(m)}>
            Use as circuit length
          </button>
        )}
      </div>
      <div className="tiny faint">
        For {w.sizes.join(' and ')} mm² copper at 20 °C, with the leads nulled. A cold cable reads a little less, a warm one a little more.
      </div>
    </div>
  )
}

export function CircuitEditor({ id, onClose }: { id: ID; onClose: () => void }) {
  const p = useProject()
  const { mutate, setUi, toast } = useStore.getState()
  const c = p.circuits.find((x) => x.id === id)
  const r = calcAll(p).get(id)
  const [fromReading, setFromReading] = useState(false)
  if (!c || !r) return null
  const board = p.boards.find((b) => b.id === c.boardId)
  const cable = CABLE_TYPE[c.cable]
  const dev = OCPD_TYPE[c.ocpd.type]
  const set = (fn: (x: Circuit) => void, key?: string) =>
    mutate((d) => {
      const x = d.circuits.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const mine = p.points.filter((x) => x.circuitId === id)
  const points = mine.length
  const fed = p.boards.filter((b) => b.fedBy === id)
  const rooms = roomsServed(p, c)
  const called = nameByPlace(p, c)
  const shared = sameWay(p, c)
  // what it comes to when nothing is typed in for it, and where that is from
  const autoIb = designCurrent(p, { ...c, ib: undefined })
  const plate = plateLoad(c, mine, p.supply.u0)
  // a board with nothing on it yet has nothing to go by
  const feeds = fed.some((b) => p.circuits.some((x) => x.boardId === b.id))
  const from = plate ? 'plate' : c.kind === 'ring' ? 'for a ring' : feeds ? 'what it feeds' : 'its device'
  const slot = nextSlot(p, c.boardId, c.phase)
  const gap = ringGap(p, id)
  // nothing in the tables for it: the maker's figure is what there is
  const needsZs = noZs(c.ocpd, r.time)
  const sockets = mine.some((x) => x.kind.startsWith('socket'))
  const go = (patch: Parameters<typeof toCircuit>[1]) => {
    toCircuit(id, patch)
    onClose()
  }
  const show = (patch?: Parameters<typeof toCircuit>[1]) => {
    showCircuit(id, patch)
    onClose()
  }
  const place = () => {
    placeOn(id)
    onClose()
  }

  return (
    <Modal
      wide
      title={
        <span className="row">
          <span className="swatch" style={{ background: c.color }} />
          <span className="two-lines">
            {circuitRef(p, c)}. {c.name}
            {p.boards.length > 1 && board ? ` · ${board.name}` : ''}
          </span>
          {!p.shared && <CircuitChip p={p} r={r} />}
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button
            className="btn danger foot-short"
            data-edit
            aria-label="Delete"
            onClick={() => void deleteCircuit(id, onClose)}
          >
            <Trash2 size={16} /> <span>Delete</span>
          </button>
          <button
            className="btn foot-short"
            data-edit
            aria-label="Copy"
            onClick={() => {
              let made: string | undefined
              mutate((d) => void (made = duplicateCircuit(d, id)?.id))
              if (made) setUi({ circuitDetail: made })
              useStore.getState().toastUndo('This is the copy. It has no points, readings, notes or typed length yet.')
            }}
          >
            <Copy size={16} /> <span>Copy</span>
          </button>
          <span className="grow" />
          <button className="btn foot-short" onClick={() => show({ diagram: true })}>
            <Network size={16} /> Diagram
          </button>
          <button
            className="btn foot-short"
            onClick={() => {
              toTests(id)
              onClose()
            }}
          >
            <Activity size={16} /> Test it
          </button>
          {points || c.kind === 'distribution' ? (
            <button className="btn primary" onClick={() => show()}>
              <Eye size={16} /> Show it on the drawing
            </button>
          ) : (
            <button className="btn primary" data-edit onClick={place}>
              <Plus size={16} /> Place its points
            </button>
          )}
        </>
      }
    >
      <div className="split">
        <div className="col gap12">
          <div className="section-title">Circuit</div>
          <div className="grid c2">
            <Text label="Description" value={c.name} onChange={(v) => set((x) => void (x.name = v), `cn${id}`)} className="span2" />
            {called && (
              <button type="button" className="btn sm ghost span2 say-name" data-edit onClick={() => set((x) => void (x.name = called))}>
                <Plus size={14} /> <span className="ellipsis">Call it “{called}”</span>
              </button>
            )}
            <Select label="Type" value={c.kind} onChange={(v) => mutate((d) => setCircuitKind(d, id, v))} options={KINDS} />
            {p.boards.length > 1 && (
              <Select
                label="Board it starts from"
                value={c.boardId}
                onChange={(v) => {
                  let no = ''
                  mutate((d) => void (no = moveCircuit(d, id, v)))
                  if (no) toast(no, 6000)
                  else useStore.getState().toastUndo(`${c.name} is now on ${p.boards.find((b) => b.id === v)?.name}`)
                }}
                options={p.boards.map((b) => ({ value: b.id, label: b.name }))}
              />
            )}
            <div className={board?.phases === 3 ? 'grid c2' : undefined} style={{ gap: 8 }}>
              <Num label="Way" value={c.way} min={1} required onChange={(v) => set((x) => void (x.way = Math.round(v!)))} />
              {board?.phases === 3 && <Select label="Phase" value={c.phase} onChange={(v) => set((x) => void (x.phase = v))} options={['L1', 'L2', 'L3', '3P']} />}
            </div>
            <div className="field colours">
              <label>Colour on the drawing</label>
              <div>
                {CIRCUIT_COLORS.map((col) => (
                  <button key={col} type="button" className="colour" aria-label={`Colour ${col}`} aria-pressed={c.color === col} style={{ background: col }} onClick={() => set((x) => void (x.color = col))} />
                ))}
              </div>
            </div>
          </div>
          {shared.length > 0 && !p.shared && (
            <div className="issue info lead-on">
              <div className="lead-say">
                Way {circuitRef(p, c)} is also the number of <b>{shared.map((x) => x.name).join(', ')}</b>.
              </div>
              <div className="lead-btns" data-edit>
                <button className="btn sm" onClick={() => set((x) => void Object.assign(x, slot))}>
                  Use {circuitRef(p, { ...c, ...slot })}
                </button>
              </div>
            </div>
          )}
          {c.kind === 'lighting' && (
            <>
              <div className="section-title">Lighting</div>
              <LightingMethod circuitId={id} />
            </>
          )}

          <div className="section-title">What is on it</div>
          {c.kind === 'distribution' && !points ? (
            fed.length ? (
              <div className="small">Feeds {fed.map((b) => b.name).join(' and ')}.</div>
            ) : (
              <div className="row wrap">
                <span className="small muted grow">It feeds no board yet. Put the board on the plan, tap it, and choose this circuit as what feeds it.</span>
                <button className="btn sm" data-edit onClick={() => go({ mode: '2d', face: 'plan', tool: 'board', solo: undefined })}>
                  <Plus size={15} /> Place the board
                </button>
              </div>
            )
          ) : (
            <div className="row wrap">
              <span className="small muted grow">{points ? `${points} point${points === 1 ? '' : 's'}${rooms.length ? `, in ${rooms.slice(0, 4).join(', ')}${rooms.length > 4 ? ` and ${rooms.length - 4} more` : ''}` : ''}.` : 'Nothing yet. Whatever is placed from here goes on this circuit.'}</span>
              {points > 0 && (
                <button className="btn sm" data-edit onClick={place}>
                  <Plus size={15} /> Place more
                </button>
              )}
            </div>
          )}
          <PlateBoxes circuitId={id} />
          {c.kind === 'cooker' && <Toggle label="Socket on the cooker switch" checked={!!c.cookerSocket} onChange={(v) => set((x) => (v ? void (x.cookerSocket = true) : void delete x.cookerSocket))} />}

          <div className="section-title">Protective device</div>
          <div className="grid c2">
            <Select
              label="Device"
              value={c.ocpd.type}
              className="span2"
              onChange={(v) =>
                set((x) => {
                  // its RCD comes with an RCBO, and goes with it
                  if (v === 'RCBO') x.rcd = true
                  else if (x.ocpd.type === 'RCBO') x.rcd = false
                  setDevice(x.ocpd, { type: v as OcpdType })
                })
              }
              options={OCPD_TYPES.map((o) => ({ value: o.id, label: o.label.includes(o.bs) ? o.label : `${o.label} — ${o.bs}` }))}
            />
            {dev.curves && <Select label="Type" value={c.ocpd.curve} onChange={(v) => set((x) => setDevice(x.ocpd, { curve: v }))} options={dev.curves} />}
            <Select label="Rating" value={c.ocpd.rating} onChange={(v) => set((x) => setDevice(x.ocpd, { rating: v }))} options={dev.ratings.map((q) => ({ value: q, label: `${q} A` }))} />
            <Num label="Breaking capacity" unit="kA" value={c.ocpd.ka || undefined} min={0} hint={c.ocpd.type === 'BS3871' ? 'The M number on the front of it: M6 is 6 kA' : undefined} onChange={(v) => set((x) => void (x.ocpd.ka = v ?? 0))} />
            {needsZs ? <Num label="Maker’s maximum Zs" unit="Ω" value={c.ocpd.maxZs} dp={3} min={0} hint="The tables have none for this device" onChange={(v) => set((x) => void (x.ocpd.maxZs = v), `mzs${id}`)} /> : null}
          </div>
          <div className="row wrap" style={{ gap: 14 }}>
            <Toggle label="RCD protected" checked={c.rcd} onChange={(v) => set((x) => void (x.rcd = v))} />
            <Toggle label="AFDD" checked={c.afdd} onChange={(v) => set((x) => void (x.afdd = v))} />
            {c.kind === 'ev' && <Toggle label="Load management fitted" checked={!!c.loadManaged} onChange={(v) => set((x) => (v ? void (x.loadManaged = true) : void delete x.loadManaged))} />}
          </div>
          {c.kind === 'ev' && <p className="tiny faint">Load management: the charger turns itself down when the house is busy, so it does not add to the demand above the supply. Its own cable and device are still sized for full power.</p>}
          {!c.rcd && r.rcd?.board && <p className="tiny faint">Covered by the RCD main switch of {board?.name}{r.rcd.idn ? ` (${r.rcd.idn} mA)` : ', which has no IΔn set yet'}.</p>}
          {r.rcd?.up && (
            <p className="tiny faint">
              Covered further up the supply, by {r.rcd.up.circuit ? `the RCD on ${r.rcd.up.board?.name ?? 'the board before'}, circuit ${circuitRef(p, r.rcd.up.circuit)}` : `the RCD main switch of ${r.rcd.up.board?.name ?? 'the board before'}`}
              {r.rcd.idn ? ` (${r.rcd.idn} mA)` : ', which has no IΔn set yet'}.
            </p>
          )}
          {sockets && !c.afdd && r.phases === 1 && r.In <= 32 && <p className="tiny faint">AFDDs are required for socket circuits like this one in high-rise homes, shared houses (HMOs), student blocks and care homes, and recommended anywhere else (421.1.7).</p>}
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
            onChange={(v) => set((x) => setCable(x, { cable: v as CableTypeId }))}
            options={CABLE_TYPES.map((t) => ({ value: t.id, label: t.label }))}
            hint={`${cable.spec} · Table ${cable.table} · ${cable.temp} °C`}
          />
          <div className="grid c2">
            <Select
              label="Live conductors"
              value={c.csa}
              onChange={(v) => set((x) => setCable(x, { csa: v }))}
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
                const s = suggestSize(p, c)
                if (!s) toast('No standard size of this cable satisfies every check — change the method, device or cable type.')
                else if (s.csa === c.csa && s.cpc === c.cpc) toast(`${c.csa}/${c.cpc} mm² is already the smallest size that passes`)
                else {
                  set((x) => setCable(x, s))
                  useStore.getState().toastUndo(`Cable set to ${s.csa} mm² with a ${s.cpc} mm² earth`)
                }
              }}
            >
              <Wand2 size={15} /> Auto-size cable
            </button>
            <span className="tiny faint">Smallest size that passes capacity, voltage drop and Zs.</span>
          </div>

          <div className="section-title">Design conditions</div>
          <div className="grid c2">
            <Num
              label="Design current Ib"
              unit="A"
              value={c.ib}
              dp={1}
              min={0}
              placeholder={`${f1(autoIb, Number.isInteger(autoIb) ? 0 : 1)} (${from})`}
              hint={
                c.ib !== undefined && (plate || feeds) && Math.abs(c.ib - autoIb) > 0.05 ? (
                  <span className="row wrap" style={{ gap: 6 }}>
                    What {plate ? 'is on it' : 'it feeds'} comes to {autoIb.toFixed(1)} A
                    <button type="button" className="btn sm" data-edit onClick={() => set((x) => void delete x.ib)}>
                      Go by that
                    </button>
                  </span>
                ) : undefined
              }
              onChange={(v) => set((x) => void (v ? (x.ib = v) : delete x.ib), `ib${id}`)}
            />
            {isBuried(c) ? (
              <Num label="Ground temperature" unit="°C" value={c.groundTemp} placeholder="20 (usual)" hint="Of the soil round the buried cable" onChange={(v) => set((x) => void (x.groundTemp = v), `gnd${id}`)} />
            ) : (
              <Num label="Ambient temperature" unit="°C" value={c.ambient} required onChange={(v) => set((x) => void (x.ambient = v!), `amb${id}`)} />
            )}
            <Num label="Grouped circuits" value={c.grouped} min={1} required onChange={(v) => set((x) => void (x.grouped = Math.max(1, Math.round(v!))), `grp${id}`)} />
            <Num label="In thermal insulation" unit="mm" value={c.insulationMm} min={0} required hint="Length surrounded by insulation (0 = none)" onChange={(v) => set((x) => void (x.insulationMm = v!), `ins${id}`)} />
            <Select label="Cable route" value={c.route} onChange={(v) => set((x) => void (x.route = v))} options={ROUTES} />
            <Num label="Circuit length" unit="m" value={c.lengthOverride} dp={1} min={0} placeholder={`${r.totalLength.toFixed(1)} (as drawn)`} hint={c.kind === 'ring' ? 'Once round the ring and back, without spurs. Leave it empty to go by the drawing' : 'Leave it empty to go by the drawing'} onChange={(v) => set((x) => void (x.lengthOverride = v), `len${id}`)} />
            {c.kind === 'ring' && c.lengthOverride !== undefined && (
              <Num label="Longest spur" unit="m" value={c.spurLength} dp={1} min={0} placeholder={r.ring?.spur && c.spurLength === undefined ? `${f1(r.ring.spur.m)} (as drawn)` : 'none'} hint="Off the ring, on its own" onChange={(v) => set((x) => (v ? void (x.spurLength = v) : void delete x.spurLength), `spr${id}`)} />
            )}
            <Num label="Voltage drop limit" unit="%" value={c.maxVd} dp={1} min={0.5} placeholder={`${r.vdLimit} (usual)`} onChange={(v) => set((x) => void (x.maxVd = v), `mvd${id}`)} />
          </div>
          <button className={`btn sm ${fromReading ? 'on' : ''}`} style={{ alignSelf: 'flex-start' }} data-edit aria-expanded={fromReading} onClick={() => setFromReading(!fromReading)}>
            <Ruler size={15} /> Length from a reading
          </button>
          {fromReading && (
            <LengthFromReading
              c={c}
              onUse={(m) => {
                set((x) => void (x.lengthOverride = m))
                setFromReading(false)
                useStore.getState().toastUndo(`Circuit length set to ${m.toFixed(1)} m`)
              }}
            />
          )}
          <NotesOn on={{ t: 'circuit', id }} />
          <ToForm formId="isolation" of={id} onGo={onClose}>
            Isolation record
          </ToForm>
        </div>

        <div className="col gap12">
          {/* a customer has the working, and nothing of what is made of it */}
          {!p.shared && <div className="section-title">Checks</div>}
          <RingOpen circuitId={id} />
          <RingOffer circuitId={id} />
          {gap && !p.shared && (
            <div className="card tight tie-card col gap6">
              <div className="small">
                <b>This ring has a gap in it.</b> Both its legs are at the board, but there is no cable between {nodeName(p, gap.a)} and {nodeName(p, gap.b)}.
              </div>
              <button className="btn sm primary" style={{ alignSelf: 'flex-start' }} data-edit onClick={() => mutate((d) => void joinRingGap(d, id))}>
                <Link2 size={15} /> Join the two ends
              </button>
            </div>
          )}
          <Issues r={r} />
          <div className="row between">
            <div className="section-title">Working</div>
            <button className="btn sm ghost" data-edit onClick={() => calculateFor(id)} title="Try other figures: nothing here changes until you say">
              <Calculator size={15} /> Calculator
            </button>
          </div>
          <Working r={r} />
          <p className="tiny faint">
            Checked against {STANDARD} tables as built into this app. {points} point{points === 1 ? '' : 's'}, {r.totalLength.toFixed(1)} m of cable drawn. Always confirm the design against the current edition of the standard.
          </p>
        </div>
      </div>
    </Modal>
  )
}
