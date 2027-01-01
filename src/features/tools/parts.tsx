// What the calculators are made of: the answer, the boxes they share, and where to go with it next.

import { ChevronRight, CirclePlus, CircuitBoard, Link2, SquarePen, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { CABLE_TYPE, CABLE_TYPES, OCPD_TYPE, OCPD_TYPES, REF_METHODS, noZs } from '../../elec/bs7671'
import { calcAll, isBuried } from '../../elec/calc'
import { sizeText, usualCpc } from '../../elec/cables'
import { count } from '../../model/included'
import { readOnly, useStore } from '../../model/store'
import type { Board, CableTypeId, Circuit, Project } from '../../model/types'
import { FindBox } from '../../ui/Arrange'
import { Fold, Modal, Num, Select, StatusChip, Toggle } from '../../ui/kit'
import { EARTHING, KIND_CHOICES, belongsTo, isLoad, letGo, setKind, takeBack, takeFrom, typeIn, typedOver, useFigures, type Boxes } from './figures'
import { addFrom, asItWouldBe, boardsFor, boxesFor, changeText, deviceText, fits, fromCircuit, hadBy, nameOf, openCircuit, putOn, typedOn, whatChanges, type Sum } from './job'
import './tools.css'

type Status = Parameters<typeof StatusChip>[0]['status']

// ───────────────────────── The page of one ─────────────────────────

/** What is asked for on one side and what it comes to on the other, or with the answer over it where there is no room for two. */
export function Calc({ answer, boxes, children }: { answer: ReactNode; boxes: ReactNode; children?: ReactNode }) {
  return (
    <div className="calc-two">
      <div className="calc-in">{boxes}</div>
      <div className="calc-out">
        <div className="calc-ans">{answer}</div>
        <div className="calc-rest">{children}</div>
      </div>
    </div>
  )
}

export interface Fact {
  label: ReactNode
  n: ReactNode
  unit?: string
  status?: Status
}

/** The answer in big figures, and what it means in words. */
export function Answer({ figs, facts, status, chip, children }: { figs: readonly Fact[]; facts?: readonly Fact[]; status?: Status; chip?: string; children?: ReactNode }) {
  return (
    <section className={`calc-answer ${status ?? ''}`} aria-live="polite">
      <div className="calc-figs">
        {figs.map((x, i) => (
          <div key={i}>
            <span className="tiny muted">{x.label}</span>
            <b className={x.status === 'fail' ? 'calc-bad' : undefined}>
              {x.n}
              {x.unit && <small>{x.unit}</small>}
            </b>
          </div>
        ))}
        {status && <StatusChip status={status} label={chip} />}
      </div>
      {!!facts?.length && (
        <div className="calc-facts">
          {facts.map((x, i) => (
            <span key={i} className={x.status === 'fail' ? 'calc-bad' : undefined}>
              {x.label}{' '}
              <b>
                {x.n}
                {x.unit && ` ${x.unit}`}
              </b>
            </span>
          ))}
        </div>
      )}
      {children && <div className="calc-say small muted">{children}</div>}
    </section>
  )
}

/** The sum set out, a line for each step of it. */
export function Sums({ title, rows, children }: { title?: ReactNode; rows: readonly (readonly [ReactNode, ReactNode] | false | undefined)[]; children?: ReactNode }) {
  return (
    <div className="work">
      {title && <b>{title}</b>}
      <dl className="kv figs calc-sums">
        {rows.map((x, i) =>
          x ? (
            <div key={i} className="calc-row">
              <dt>{x[0]}</dt>
              <dd>{x[1]}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {children}
    </div>
  )
}

export const Small = ({ children }: { children: ReactNode }) => <p className="tiny faint calc-small">{children}</p>

export const Steps = ({ children }: { children: ReactNode }) => <div className="do-list one calc-steps">{children}</div>
export function Step({ icon, label, say, onClick, on }: { icon: ReactNode; label: ReactNode; say?: ReactNode; onClick: () => void; on?: boolean }) {
  return (
    <button className={`do-item ${on ? 'on' : ''}`} onClick={onClick}>
      {icon}
      <span>
        {label}
        {say && <small>{say}</small>}
      </span>
      <ChevronRight size={16} />
    </button>
  )
}

// ───────────────────────── The boxes they share ─────────────────────────

type FigKey = 'kw' | 'amps' | 'length' | 'spur' | 'maxZs' | 'maxVd' | 'u0' | 'pf' | 'ze' | 'ipf' | 'before' | 'ambient' | 'ground' | 'grouped' | 'insulation' | 'cold'
const MAY_BE_BELOW: FigKey[] = ['ambient', 'ground', 'cold']

/** A figure they all go by: what has been typed or came from a circuit, and in grey what it is taken as until then. */
export function Fig({ s, at, dp = 2, none, hint, ...box }: { s: Sum; at: FigKey; label: ReactNode; unit?: string; dp?: number; none?: string; hint?: ReactNode; className?: string }) {
  const to = (n: number) => String(Number(n.toFixed(dp)))
  const v = s.v[at]
  const was = { ...s.had?.run, ...s.had?.place }[at as 'length']
  const f = s.f[at]
  return (
    <Num
      {...box}
      dp={dp}
      min={MAY_BE_BELOW.includes(at) ? undefined : 0}
      value={v}
      placeholder={none ?? (f === undefined ? undefined : to(f))}
      hint={was !== undefined && v !== undefined && to(was) !== to(v) ? `${to(was)} on the circuit` : hint}
      onChange={(x) => typeIn({ [at]: x }, s.f.kind)}
    />
  )
}

export const KindBox = ({ s }: { s: Sum }) => <Select label="What it is for" className="span2" value={s.f.kind} onChange={setKind} options={KIND_CHOICES} />

/** In kilowatts or in amps: the other one follows. */
export function LoadBoxes({ s }: { s: Sum }) {
  if (s.f.ring) return <Fig s={s} at="amps" label="Load it is worked out for" unit="A" dp={1} hint="20 A at the far socket, the rest spread round" />
  return (
    <>
      <Fig s={s} at="kw" label="Load" unit="kW" />
      <Fig s={s} at="amps" label={s.f.three ? 'or amps in each phase' : 'or in amps'} unit="A" dp={1} />
    </>
  )
}
export const PhaseToggle = ({ s }: { s: Sum }) => (isLoad(s.f.kind) ? <Toggle label="Three-phase" checked={s.f.three} onChange={(three) => typeIn({ three })} /> : null)

export const LengthBox = ({ s, className }: { s: Sum; className?: string }) => <Fig s={s} at="length" label={s.f.ring ? 'Cable all the way round' : 'Length of run'} unit="m" dp={1} className={className} hint={s.f.ring ? 'Out from the board and back to it' : undefined} />
export const SpurBox = ({ s, className }: { s: Sum; className?: string }) => (s.f.ring ? <Fig s={s} at="spur" label="Longest spur off it" unit="m" dp={1} none="none" className={className} /> : null)

/** `auto`: its rating may be left to the sum. */
export function DeviceBoxes({ s, auto = true }: { s: Sum; auto?: boolean }) {
  const { f, v } = s
  const d = OCPD_TYPE[f.type]
  const makers = noZs(f)
  const put = (x: Boxes) => typeIn(x, f.kind)
  const ratings = d.ratings.map((q) => ({ value: q, label: `${q} A` }))
  return (
    <>
      <Select label="Breaker or fuse" className="span2" value={f.type} onChange={(type) => put({ type })} options={OCPD_TYPES.map((o) => ({ value: o.id, label: o.label }))} />
      {d.curves && <Select label="Type" value={f.curve} onChange={(curve) => put({ curve })} options={d.curves} />}
      <Select
        label="Rating"
        className={d.curves || makers ? '' : 'span2'}
        value={v.rating || !auto ? f.rating : 0}
        onChange={(rating) => put({ rating })}
        options={auto ? [{ value: 0, label: `To suit: ${f.rating} A` }, ...ratings] : ratings}
      />
      {makers && <Fig s={s} at="maxZs" label="Maker’s highest Zs" unit="Ω" none="not given" className={d.curves ? 'span2' : ''} />}
    </>
  )
}

export function RcdBoxes({ s }: { s: Sum }) {
  const { f } = s
  return (
    <div className="row wrap calc-ticks">
      <Toggle label="RCD protected" checked={f.rcd} onChange={(rcd) => typeIn({ rcd }, f.kind)} />
      <PhaseToggle s={s} />
    </div>
  )
}

/** `auto`: its size may be left to the sum. `method`: how it is run matters to it. */
export function CableBoxes({ s, auto = true, method = true }: { s: Sum; auto?: boolean; method?: boolean }) {
  const { f } = s
  const cable = CABLE_TYPE[f.cable]
  const put = (x: Boxes) => typeIn(x, f.kind)
  const size = (csa: number, cpc = usualCpc(f.cable, csa)) => sizeText({ type: f.cable, csa, cpc })
  const sizes = cable.sizes.map((csa) => ({ value: csa, label: size(csa) }))
  const left = auto && s.auto
  const earths = cable.sizes.filter((x) => x <= f.csa)
  return (
    <>
      <Select label="Cable" className="span2" value={f.cable} onChange={(x) => put({ cable: x as CableTypeId })} options={CABLE_TYPES.map((t) => ({ value: t.id, label: t.label }))} />
      <Select
        label={cable.cpc ? 'Size, with its earth' : 'Size'}
        className={left || cable.cpc ? 'span2' : ''}
        value={left ? 0 : f.csa}
        onChange={(csa) => put({ csa })}
        options={auto ? [{ value: 0, label: `Smallest that will do: ${s.auto && !s.best ? 'none' : s.best ? size(s.best.csa, s.best.cpc) : 'none'}` }, ...sizes] : sizes}
      />
      {!left && !cable.cpc && <Select label="Earth" value={f.cpc} onChange={(cpc) => put({ csa: f.csa, cpc })} options={(earths.includes(f.cpc) ? earths : [...earths, f.cpc]).map((x) => ({ value: x, label: `${x} mm²` }))} />}
      {method && <Select label="How it is run" className="span2" value={f.method} onChange={(x) => put({ method: x })} options={REF_METHODS.filter((m) => cable.methods.includes(m.id)).map((m) => ({ value: m.id, label: m.label }))} />}
    </>
  )
}

/** What makes a cable carry less. */
export function Conditions({ s }: { s: Sum }) {
  const { f } = s
  const buried = isBuried(s.c)
  const say = [buried ? `ground at ${f.ground} °C` : `${f.ambient} °C`, f.grouped > 1 ? `${f.grouped} circuits together` : 'on its own', f.insulation ? `${f.insulation} mm in insulation` : 'none of it in insulation', `${f.maxVd} % volt drop allowed`]
  return (
    <Fold title="Where it runs" say={say.join(' · ')}>
      <div className="grid c2">
        {buried ? <Fig s={s} at="ground" label="Ground" unit="°C" /> : <Fig s={s} at="ambient" label="Air round it" unit="°C" />}
        <Fig s={s} at="grouped" label="Circuits together" dp={0} hint="With this one" />
        <Fig s={s} at="insulation" label="Length in insulation" unit="mm" dp={0} />
        <Fig s={s} at="maxVd" label="Volt drop allowed" unit="%" dp={1} />
      </div>
    </Fold>
  )
}

export const EarthingBox = ({ s, className }: { s: Sum; className?: string }) => <Select label="Earthing" className={className} value={s.f.earthing} onChange={(earthing) => typeIn({ earthing })} options={EARTHING} />

/** What comes before it. */
export function SupplyBoxes({ s }: { s: Sum }) {
  const { f } = s
  const say = [`Ze ${Number(f.ze.toFixed(2))} Ω`, f.earthing, `${f.u0} V`, f.before ? `${Number(f.before.toFixed(2))} % lost before it` : '']
  return (
    <Fold title="What it is fed from" say={say.filter(Boolean).join(' · ')}>
      <div className="grid c2">
        <Fig s={s} at="ze" label="Ze, or Zdb at its board" unit="Ω" />
        <EarthingBox s={s} />
        <Fig s={s} at="u0" label="Volts, line to neutral" unit="V" dp={0} />
        <Fig s={s} at="before" label="Volt drop before its board" unit="%" none="none" />
        <Fig s={s} at="ipf" label="Fault current there" unit="kA" none={f.ipf ? undefined : 'not known'} />
        <Fig s={s} at="pf" label="Power factor of the load" />
      </div>
    </Fold>
  )
}

export const Greys = ({ s }: { s?: Sum }) => <Small>{s?.had ? 'These are the circuit’s own figures. Type over any of them: nothing on the build changes until you say.' : 'Grey figures are what is usual. Type over the ones you know, or empty a box to go back to it.'}</Small>

// ───────────────────────── From the job, and back to it ─────────────────────────

/** Circuits to choose one from, under the boards they are on. */
export function PickCircuit({ p, title, circuits, say, onPick, onClose }: { p: Project; title: string; circuits: readonly Circuit[]; say: (c: Circuit) => string; onPick: (c: Circuit) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const boards = p.boards.map((b) => ({ b, on: circuits.filter((c) => c.boardId === b.id && words.every((w) => `${nameOf(p, c)} ${b.name}`.toLowerCase().includes(w))) })).filter((x) => x.on.length)
  return (
    <Modal title={title} onClose={onClose}>
      <div className="col gap12">
        {circuits.length > 8 && <FindBox value={q} onChange={setQ} placeholder="Find a circuit" label="Find a circuit" />}
        {boards.map(({ b, on }) => (
          <div key={b.id}>
            {p.boards.length > 1 && <div className="section-title">{b.name}</div>}
            <div className="do-list calc-picks">
              {on.map((c) => (
                <button key={c.id} className="do-item" onClick={() => (onClose(), onPick(c))}>
                  <span className="swatch" style={{ background: c.color }} />
                  <span>
                    {nameOf(p, c)}
                    <small>{say(c)}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
        {!boards.length && <div className="small muted">No circuit is called that.</div>}
      </div>
    </Modal>
  )
}

const isRing = (p: Project, c: Circuit) => c.kind === 'ring' || !!calcAll(p).get(c.id)?.looped
const aboutCircuit = (p: Project, c: Circuit): string => {
  const { run } = hadBy(p, c)
  return [deviceText(c.ocpd), `${sizeText({ type: c.cable, csa: c.csa, cpc: c.cpc })} ${CABLE_TYPE[c.cable].short}`, run.length === undefined ? 'no length yet' : `${run.length} m`].join(' · ')
}

/** The circuit the figures came from, or a way to take them from one. Not there without a job. `ring`: only rings will do, or only the others. */
export function FromRow({ ring }: { ring?: boolean }) {
  const from = useFigures((k) => k.from)
  const p = useStore((s) => s.project)
  const [picking, setPicking] = useState(false)
  const here = p?.id === from?.project ? p?.circuits.find((c) => c.id === from?.circuit) : undefined
  const linked = !!from && (!!here || p?.id !== from.project) && (ring === undefined || (from.had.kind === 'ring') === ring)
  const list = p?.circuits.filter((c) => ring === undefined || isRing(p, c) === ring) ?? []
  if (!linked && !list.length) return null
  return (
    <>
      {linked ? (
        <div className="calc-from">
          <Link2 size={16} />
          {here ? (
            <button className="calc-link ellipsis" onClick={() => openCircuit(here.id)} title="Open this circuit">
              {nameOf(p!, here)}
            </button>
          ) : (
            <span className="grow small">
              {from.name}
              <span className="muted">, from a build that is not open</span>
            </span>
          )}
          {!!list.length && (
            <button className="btn sm" onClick={() => setPicking(true)}>
              Another
            </button>
          )}
          <button className="icon-btn" onClick={letGo} aria-label="Keep the figures, and let go of the circuit" title="Keep the figures, and let go of the circuit">
            <X size={16} />
          </button>
        </div>
      ) : (
        <button className="btn calc-take" onClick={() => setPicking(true)}>
          <CircuitBoard size={16} /> {ring ? 'From a ring on this build' : 'From a circuit on this build'}
        </button>
      )}
      {picking && p && (
        <PickCircuit
          p={p}
          title={ring ? 'Which ring?' : 'Which circuit?'}
          circuits={list}
          say={(c) => aboutCircuit(p, c)}
          onClose={() => setPicking(false)}
          onPick={(c) => {
            const now = fromCircuit(p, c)
            const lost = typedOver(useFigures.getState(), now.had.kind)
            const back = takeBack()
            takeFrom(now)
            if (lost) useStore.getState().toastWith(`Filled in from ${nameOf(p, c)}`, { label: 'Undo', run: back })
          }}
        />
      )}
    </>
  )
}

/** Put what was worked out on the circuit it came from, or on another one. Says what that will change before it is pressed. `on`: it is what most would do next. */
export function UseOn({ s, anywhere = true, on = true }: { s: Sum; anywhere?: boolean; on?: boolean }) {
  const k = useFigures()
  const p = useStore((x) => x.project)
  const looking = useStore(readOnly)
  const [picking, setPicking] = useState(false)
  if (!p || looking || (s.auto && !s.best)) return null
  const changes = (c: Circuit) => whatChanges(c, asItWouldBe(c, s, boxesFor(k, s, c)), p.cables.some((x) => x.circuitId === c.id)).map(changeText)
  const put = (c: Circuit) => {
    const which = boxesFor(k, s, c)
    const st = useStore.getState()
    const changed = !!changes(c).length
    if (changed)
      st.mutate((d) => {
        const x = d.circuits.find((q) => q.id === c.id)
        if (x) putOn(x, s.f, which)
      })
    const now = useStore.getState().project!
    belongsTo(fromCircuit(now, now.circuits.find((x) => x.id === c.id)!), s.of?.id === c.id ? undefined : typedOn(s, which))
    if (changed) st.toastUndo(`Put on ${nameOf(p, c)}`)
  }
  const mine = s.of && fits(s.of, s.f) ? changes(s.of) : []
  const others = p.circuits.filter((c) => c.id !== s.of?.id && fits(c, s.f))
  if (s.of) return mine.length ? <Step on={on} icon={<SquarePen size={18} />} label={`Use on ${nameOf(p, s.of)}`} say={mine.join(', ')} onClick={() => put(s.of!)} /> : null
  if (!anywhere || !others.length) return null
  return (
    <>
      <Step icon={<SquarePen size={18} />} label="Use on a circuit" say="Its device, cable and size" onClick={() => setPicking(true)} />
      {picking && <PickCircuit p={p} title="Use on which circuit?" circuits={others} say={(c) => changes(c).join(', ') || 'It has all of this already'} onClose={() => setPicking(false)} onPick={put} />}
    </>
  )
}

export function PickBoard({ p, title, boards, onPick, onClose }: { p: Project; title: string; boards: readonly Board[]; onPick: (b: Board) => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="do-list">
        {boards.map((b) => (
          <button key={b.id} className="do-item" onClick={() => (onClose(), onPick(b))}>
            <CircuitBoard size={18} />
            <span>
              {b.name}
              <small>{[p.buildings.length > 1 ? p.buildings.find((x) => x.id === b.buildingId)?.name : '', count(p.circuits.filter((c) => c.boardId === b.id).length, 'circuit')].filter(Boolean).join(' · ')}</small>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

/** A circuit of its own on one of the job's boards. */
export function MakeIt({ s }: { s: Sum }) {
  const p = useStore((x) => x.project)
  const looking = useStore(readOnly)
  const [picking, setPicking] = useState(false)
  if (!p || looking || s.of || (s.auto && !s.best)) return null
  const boards = boardsFor(p, s.f)
  if (!boards.length) return null
  const make = (b: Board) => {
    let id = ''
    const st = useStore.getState()
    st.mutate((d) => void (id = addFrom(d, b.id, s).id))
    const now = useStore.getState().project!
    const c = now.circuits.find((x) => x.id === id)
    if (!c) return
    belongsTo(fromCircuit(now, c))
    st.toastUndo(`${nameOf(now, c)} is on ${b.name}`, { label: 'Open it', run: () => openCircuit(id) })
  }
  return (
    <>
      <Step icon={<CirclePlus size={18} />} label="Make it a new circuit" say={boards.length === 1 ? `On ${boards[0].name}` : 'On a board of this build'} onClick={() => (boards.length === 1 ? make(boards[0]) : setPicking(true))} />
      {picking && <PickBoard p={p} title="On which board?" boards={boards} onPick={make} onClose={() => setPicking(false)} />}
    </>
  )
}
